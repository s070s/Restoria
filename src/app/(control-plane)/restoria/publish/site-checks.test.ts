import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseClientPreset } from "../lib/client-preset";
import { findingsWithoutFields, groupMissingRows, missingCount, missingRows } from "../lib/missing-copy";
import { createSite, updateSiteDeploy } from "../lib/sites";
import { runPrePublishChecks, TEST_INDEXABLE_SENTENCE } from "./checks";
import type { PublishCommandRunner } from "./run-command";
import { operationsWorkspace, provisionedSite, SLUG } from "./operations-fixture";
import { findingFields, MAX_FIELD_LINKS, prePublishInput, sitePrePublishChecks, siteMissing } from "./site-checks";
import { ENGINE_BRANCH } from "./working-copy";
import { planRepoSeedCommands } from "../provisioning/repo-seed";

/**
 * WP5's checks fed from a real (temp) site folder, the way publishing runs them (plan 35 wave B integration).
 * No network call and no program is involved.
 */

test("the checks read the site's document, media, working-copy wrangler.jsonc and deploy block", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: "iatreio-dokimi.gr" });
  const mediaFolder = join(workspace.sites, SLUG, "content", "media");
  mkdirSync(mediaFolder, { recursive: true });
  writeFileSync(join(mediaFolder, "photo.jpg"), "not really a photo");

  const before = prePublishInput(SLUG);
  assert.equal(before.wranglerConfig, null, "no wrangler.jsonc in the working copy yet");
  assert.deepEqual([...before.mediaPaths], ["content/media/photo.jpg"]);
  assert.equal(before.domain, "iatreio-dokimi.gr");
  assert.ok(before.examples.length > 0, "the engine's example doctor is compared against");

  writeFileSync(join(workspace.repos, SLUG, "wrangler.jsonc"), '{ "name": "REPLACE-AT-PROVISIONING" }');
  assert.equal(prePublishInput(SLUG).wranglerConfig, '{ "name": "REPLACE-AT-PROVISIONING" }');
});

test("a site whose engine is behind the editor's engine gets a warning that names «Αναβάθμιση μηχανής…»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const siteEngine = "e".repeat(40);
  updateSiteDeploy(SLUG, { github: { engineSha: siteEngine } });
  const asked: string[][] = [];
  const behindBy = (count: string): PublishCommandRunner => async (command) => {
    asked.push([...command.args]);
    return { stdout: `${count}\n`, stderr: "", exitCode: 0, timedOut: false };
  };
  const behind = await sitePrePublishChecks(SLUG, {}, behindBy("3"));
  // Against `main`, the branch the first push and the upgrade bring (not HEAD: another branch would count its own commits).
  assert.deepEqual(asked[0], ["rev-list", "--count", `${siteEngine}..${ENGINE_BRANCH}`]);
  const line = behind.warnings.find((text) => text.includes("«Αναβάθμιση μηχανής…»"));
  assert.ok(line?.includes("3 αλλαγές πίσω"), String(line));
  assert.equal(behind.blocking.some((text) => text.includes("Αναβάθμιση μηχανής")), false, "only a warning");

  const current = await sitePrePublishChecks(SLUG, {}, behindBy("0"));
  assert.ok(!current.warnings.some((text) => text.includes("«Αναβάθμιση μηχανής…»")));
  const unknown = await sitePrePublishChecks(SLUG, {}, async () => ({ stdout: "", stderr: "bad revision", exitCode: 128, timedOut: false }));
  assert.ok(!unknown.warnings.some((text) => text.includes("«Αναβάθμιση μηχανής…»")), "an unknown distance never warns");

  // A resumed first publish that brings the engine's current main (plan 40): nothing to warn about, nothing asked.
  asked.length = 0;
  const brought = await sitePrePublishChecks(SLUG, { bringsEngine: true }, behindBy("3"));
  assert.ok(!brought.warnings.some((text) => text.includes("«Αναβάθμιση μηχανής…»")));
  assert.deepEqual(asked, []);
});

test("a site whose engine commit lacks Unageo's file is refused while it uses Unageo; an unknown commit says nothing (plan 40 F8)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.theme.fonts.heading = { family: "Unageo", source: "google", url: null, fallback: "sans-serif", weights: [] };
  writeFileSync(file, JSON.stringify(document));
  const siteEngine = "a".repeat(40);
  updateSiteDeploy(SLUG, { github: { engineSha: siteEngine } });
  const asked: string[][] = [];
  /** `git ls-tree` lists the font file (`carries`) or nothing; every other command answers «0» (not behind). */
  const engine = (carries: boolean): PublishCommandRunner => async (command) => {
    asked.push([...command.args]);
    const listed = command.args[0] === "ls-tree" && carries ? "public/fonts/unageo/unageo.woff2\n" : "";
    return { stdout: command.args[0] === "ls-tree" ? listed : "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
  const refused = (lines: readonly string[]) => lines.some((line) => line.includes("Η «Unageo» χρειάζεται νεότερη μηχανή"));

  const older = await sitePrePublishChecks(SLUG, {}, engine(false));
  assert.ok(refused(older.blocking), older.blocking.join("\n"));
  assert.ok(asked.some((args) => args.join(" ") === `ls-tree --name-only ${siteEngine} -- public/fonts/unageo/unageo.woff2`));
  assert.ok(!refused((await sitePrePublishChecks(SLUG, {}, engine(true))).blocking), "an engine with the file builds it");
  const unknown = await sitePrePublishChecks(SLUG, {}, async () => ({ stdout: "", stderr: "fatal: not a tree object", exitCode: 128, timedOut: false }));
  assert.ok(!refused(unknown.blocking), "a commit unknown here says nothing");
  asked.length = 0;
  assert.ok(!refused((await sitePrePublishChecks(SLUG, { bringsEngine: true }, engine(false))).blocking), "the push brings the engine");
  assert.deepEqual(asked, []);
});

test("a new site starts on the engine the check compares with: the first push fetches that same branch", () => {
  const commands = planRepoSeedCommands({ slug: SLUG, githubOrg: "org", engineRepoPath: "/engine", engineBranch: ENGINE_BRANCH, targetPath: "/copy" });
  const fetch = commands.find((command) => command.args[0] === "fetch");
  assert.deepEqual(fetch?.args, ["fetch", "/engine", ENGINE_BRANCH]);
});

test("a test publish of an indexable site is refused; once hidden, the example's details are only warnings", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.identity.noindex = false;
  document.contact.phone = "+30 210 123 4567";
  writeFileSync(file, JSON.stringify(document));
  const indexable = await sitePrePublishChecks(SLUG, { test: true });
  assert.ok(indexable.blocking.some((line) => line.startsWith(TEST_INDEXABLE_SENTENCE)));

  document.identity.noindex = true;
  writeFileSync(file, JSON.stringify(document));
  const normal = await sitePrePublishChecks(SLUG);
  const testRun = await sitePrePublishChecks(SLUG, { test: true });
  const example = (lines: readonly string[]) => lines.some((line) => line.startsWith("Ο ιστότοπος έχει ακόμη στοιχεία του ιατρού του παραδείγματος"));
  assert.ok(example(normal.blocking), "a normal publish refuses the example's phone");
  assert.ok(example(testRun.warnings) && !example(testRun.blocking), "a test publish only warns");
  assert.deepEqual(testRun.blocking, []);
});

test("RS-SCALE-06: with the working copy released, the checks still run and only the wrangler.jsonc placeholder check is left out", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const copy = join(workspace.repos, SLUG);
  writeFileSync(join(copy, "wrangler.jsonc"), '{ "name": "REPLACE-AT-PROVISIONING" }');
  assert.ok(runPrePublishChecks(prePublishInput(SLUG)).blocking.some((finding) => finding.id === "provisioning_placeholder"), "with a copy it blocks");
  rmSync(copy, { recursive: true, force: true });
  const input = prePublishInput(SLUG);
  assert.equal(input.wranglerConfig, null);
  assert.ok(!runPrePublishChecks(input).blocking.some((finding) => finding.id === "provisioning_placeholder"));
});

test("publishing gets each finding as one line: its sentence, then where", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  writeFileSync(join(workspace.repos, SLUG, "wrangler.jsonc"), '{ "name": "REPLACE-AT-PROVISIONING" }');

  const report = runPrePublishChecks(prePublishInput(SLUG));
  // The engine distance is unknown here (no engine commit recorded), so both see the same findings.
  const result = await sitePrePublishChecks(SLUG);
  const placeholder = report.blocking.find((finding) => finding.id === "provisioning_placeholder");
  assert.ok(placeholder, "the working copy's placeholder blocks the publish");
  assert.equal(result.blocking.length, report.blocking.length);
  assert.equal(result.warnings.length, report.warnings.length);
  const line = result.blocking.find((text) => text.startsWith(placeholder.message));
  assert.ok(line, "the finding's sentence starts its line");
  for (const item of placeholder.items) assert.ok(line.includes(item), `the line names ${item}`);
  assert.deepEqual(result.fields, findingFields(report.blocking));
  assert.deepEqual(result.warningFields, findingFields(report.warnings));
});

test("findingFields: every field the blocking findings name, once, at most MAX_FIELD_LINKS", () => {
  const link = (index: number) => ({ label: `Πεδίο ${index}`, path: ["contact", `field${index}`] });
  const many = Array.from({ length: MAX_FIELD_LINKS + 5 }, (_, index) => link(index));
  const finding = (links: { label: string; path: string[] }[]) => ({ id: "example_details" as const, severity: "blocking" as const, clientData: true, message: "x", items: [], links });
  const fields = findingFields([finding([link(1), link(2)]), finding([link(2)]), { ...finding([]), links: undefined }]);
  assert.deepEqual(fields, [link(1), link(2)]);
  assert.equal(findingFields([finding(many)]).length, MAX_FIELD_LINKS);
});

// ---------------------------------------------------------------------------------------------------------
// `example_leftovers` (RS-UX-FIX-04, UX-035) and «Τι λείπει πριν τη δημοσίευση» (UX-021)

const PRESET_SLUG = "dr-reviou";
const LEFTOVERS_SENTENCE = "Ο ιστότοπος κρατά ακόμη κείμενα ή στοιχεία του παραδείγματος";

/** A site made from a client file whose doctor is no urologist: the example's urology texts stay under her name. */
function anesthesiologistSite(): void {
  const parsed = parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { name: "Δρ. Σοφία Ρεβιού", specialty: "Αναισθησιολόγος" } });
  assert.ok(parsed.ok);
  createSite({ slug: PRESET_SLUG, displayName: "Δρ Ρεβιού", source: { kind: "preset", preset: parsed.preset } });
}

const startsWithLeftovers = (lines: readonly string[]) => lines.some((line) => line.startsWith(LEFTOVERS_SENTENCE));

test("a site made from a client file is refused while it holds the example's prose; a test publish only warns", async (t) => {
  operationsWorkspace(t);
  anesthesiologistSite();
  // `bringsEngine`: no git is asked, the engine's distance is not what is checked here.
  const normal = await sitePrePublishChecks(PRESET_SLUG, { bringsEngine: true });
  assert.ok(startsWithLeftovers(normal.blocking), "a real publish refuses it");
  const testRun = await sitePrePublishChecks(PRESET_SLUG, { bringsEngine: true, test: true });
  assert.ok(startsWithLeftovers(testRun.warnings) && !startsWithLeftovers(testRun.blocking), "a test publish only warns");
});

test("a site that is not made from a client file is never asked for leftovers, whatever its texts say", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  assert.equal(prePublishInput(SLUG).presetSite, undefined, "no preset block for a blank site");
  const result = await sitePrePublishChecks(SLUG, { bringsEngine: true });
  assert.ok(!startsWithLeftovers([...result.blocking, ...result.warnings]));
  assert.ok(!siteMissing(SLUG).blocking.some((finding) => finding.id === "example_leftovers"));
});

test("UXF-29 R-027: a plain example site (made from the example) holds the example's doctor, so a real publish is refused until it is replaced", async (t) => {
  operationsWorkspace(t);
  createSite({ slug: "paradeigma-1", displayName: "Παράδειγμα 1", source: { kind: "example", name: "doctor" } });
  assert.ok(prePublishInput("paradeigma-1").presetSite, "an example site is checked for what it still holds of the example");
  const result = await sitePrePublishChecks("paradeigma-1", { bringsEngine: true });
  assert.ok(startsWithLeftovers(result.blocking), "a real publish refuses it");
  const missing = siteMissing("paradeigma-1").blocking.find((finding) => finding.id === "example_leftovers");
  assert.ok(missing && missing.fields.length > 0, "«Τι λείπει» lists the rows");
});

test("UXF-29 review: a copy of an example site holds the same example doctor, so it is checked too", async (t) => {
  operationsWorkspace(t);
  createSite({ slug: "paradeigma-1", displayName: "Παράδειγμα 1", source: { kind: "example", name: "doctor" } });
  createSite({ slug: "paradeigma-1-copy", displayName: "Αντίγραφο", source: { kind: "duplicate", from: "paradeigma-1" } });
  assert.ok(prePublishInput("paradeigma-1-copy").presetSite, "the copy is checked for the example's leftovers");
  const result = await sitePrePublishChecks("paradeigma-1-copy", { bringsEngine: true });
  assert.ok(startsWithLeftovers(result.blocking), "a real publish refuses the copy");
  createSite({ slug: "kenos", displayName: "Κενός", source: { kind: "blank", vertical: "doctor" } });
  createSite({ slug: "kenos-copy", displayName: "Αντίγραφο κενού", source: { kind: "duplicate", from: "kenos" } });
  assert.equal(prePublishInput("kenos-copy").presetSite, undefined, "a copy of a blank site stays unchecked");
});

test("«Τι λείπει»: every row has its field to go to, the services are listed, and an edit makes its row go", (t) => {
  const workspace = operationsWorkspace(t);
  anesthesiologistSite();
  const found = siteMissing(PRESET_SLUG).blocking.find((finding) => finding.id === "example_leftovers");
  assert.ok(found, "the leftovers are in the list");
  assert.ok(found.fields.length > 0);
  for (const field of found.fields) assert.ok(field.path.length > 0, field.label);
  const labels = found.fields.map((field) => field.label);
  assert.ok(labels.includes("Υπηρεσίες"), "the empty services section is listed (UX-029)");
  assert.ok(labels.some((label) => label.startsWith("Ο ιατρός → ")), "the About page's urology text");
  const services = found.fields.find((field) => field.label === "Υπηρεσίες");
  assert.deepEqual(services?.path, ["practice", "services"]);
  assert.ok(missingCount(siteMissing(PRESET_SLUG)) >= found.fields.length, "the badge counts every row");

  // The Owner clears the insurance list the example had: its row is gone at the next look, nothing else changes.
  const file = join(workspace.sites, PRESET_SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  assert.ok(labels.includes("Ασφαλιστικά ταμεία"));
  document.practice.insurance = [];
  writeFileSync(file, JSON.stringify(document));
  const after = siteMissing(PRESET_SLUG).blocking.find((finding) => finding.id === "example_leftovers");
  assert.ok(after && !after.fields.some((field) => field.label === "Ασφαλιστικά ταμεία"));
  assert.equal(after.fields.length, found.fields.length - 1);
});

test("UXF-12 M1/L9: a real wizard site's list is grouped by real pages: no «Σελίδα:» heading is a field's label, the photos are on «Αρχική», the portrait on the page that draws it (the centred hero hides its own), and no row holds another", (t) => {
  operationsWorkspace(t);
  anesthesiologistSite();
  const report = siteMissing(PRESET_SLUG);
  const rows = missingRows(report.blocking);
  const groups = groupMissingRows(rows);
  const fieldLabels = new Set(rows.map((row) => row.label));
  const pageHeadings = groups.map((group) => group.heading).filter((heading) => heading.startsWith("Σελίδα: "));
  assert.ok(pageHeadings.length > 0, "the wizard's pages are listed");
  for (const heading of pageHeadings) assert.ok(!fieldLabels.has(heading.slice("Σελίδα: ".length)), `«${heading}» is named after a field`);
  assert.equal(new Set(groups.map((group) => group.key)).size, groups.length, "every group has its own key");
  const home = groups.find((group) => group.heading === "Σελίδα: Αρχική");
  assert.ok(home, "«Αρχική» is a group");
  const portrait = rows.filter((row) => row.path.join(".").endsWith("props.portrait"));
  assert.ok(portrait.length > 0, "the wizard site lists its portrait on the next page that draws it");
  for (const row of portrait) assert.ok(!home.rows.includes(row), `«${row.label}» is the centred hero's hidden portrait`);
  const photos = rows.filter((row) => row.path.join(".").endsWith("props.background"));
  assert.ok(photos.length > 0, "the wizard site lists its photos");
  for (const row of photos) assert.ok(home.rows.includes(row), `«${row.label}» is not in «Σελίδα: Αρχική»`);
  const keys = rows.map((row) => row.path.join("."));
  const holdsAnother = keys.filter((key) => keys.some((other) => other.startsWith(`${key}.`)));
  assert.deepEqual(holdsAnother, [], "a row whose field holds other listed rows is dropped for them");
  assert.equal(missingCount(report), rows.length + findingsWithoutFields(report.blocking).length);
});

test("CP-PUBLISH-05: «Τι λείπει» keeps each finding's items: the missing file is named, as the refused publish names it", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.identity.logo = "content/media/gone.jpg";
  writeFileSync(file, JSON.stringify(document));
  const found = siteMissing(SLUG).blocking.find((finding) => finding.id === "missing_media");
  assert.ok(found, "the missing file is in the list");
  assert.deepEqual(found.items, ["content/media/gone.jpg"]);
  assert.deepEqual(found.fields, [], "it names no field, so the items are all the dialog can show");
});

test("«Τι λείπει»: runs with no publishing key and no git, and writes nothing", (t) => {
  const workspace = operationsWorkspace(t, false);
  anesthesiologistSite();
  const file = join(workspace.sites, PRESET_SLUG, "content", "content.json");
  const before = readFileSync(file, "utf8");
  const missing = siteMissing(PRESET_SLUG);
  assert.ok(missing.blocking.length > 0);
  assert.equal(readFileSync(file, "utf8"), before);
});

test("UXF2-B5-A B5-01: an example site's list says a test publish would pass (only client data is left), and a hidden-off site's would not", (t) => {
  const workspace = operationsWorkspace(t);
  createSite({ slug: "paradeigma-1", displayName: "Παράδειγμα 1", source: { kind: "example", name: "doctor" } });
  const missing = siteMissing("paradeigma-1");
  assert.ok(missing.blocking.length > 0, "a real publish is stopped by the example's details");
  assert.equal(missing.test?.ready, true, "a test publish only turns those into warnings");
  assert.deepEqual(missing.test?.blocking, []);
  // The same site made open to Google: a test publish is refused while the site is indexable (`test_indexable`).
  const file = join(workspace.sites, "paradeigma-1", "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8")) as { identity: { noindex: boolean } };
  document.identity.noindex = false;
  writeFileSync(file, JSON.stringify(document));
  const indexable = siteMissing("paradeigma-1");
  assert.equal(indexable.test?.ready, false);
  assert.deepEqual(indexable.test?.blocking.map((finding) => finding.id), ["test_indexable"]);
});
