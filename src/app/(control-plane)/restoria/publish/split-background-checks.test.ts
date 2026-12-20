import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { updateSiteDeploy } from "../lib/sites";
import { exampleHeroBackgrounds } from "../lib/split-hero-background";
import { CHECK_IDS, CHECK_SEVERITY, runPrePublishChecks, type PrePublishInput } from "./checks";
import { operationsWorkspace, provisionedSite, SLUG } from "./operations-fixture";
import type { PublishCommandRunner } from "./run-command";
import { prePublishInput, siteMissing, sitePrePublishChecks } from "./site-checks";

/*
 * The publish warning of the split hero's background photo (RS-HERO-SPLIT-BG): an engine whose `doctor-hero.ts` preset never names
 * `heroBackground` does not draw the stored `background` in the split layout, so the publish says so and goes ahead.
 */

const SITE_ENGINE = "e".repeat(40);
const PHOTO = "content/media/hero/hero.jpg";

type Section = Record<string, unknown>;

/** The provisioned site with `section` added to its home page (the document as stored, so the checks see it raw). */
function withSection(workspace: ReturnType<typeof operationsWorkspace>, section: Section, recordsEngine = true): void {
  provisionedSite(workspace);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.pages[0].sections.push(section);
  writeFileSync(file, JSON.stringify(document));
  if (recordsEngine) updateSiteDeploy(SLUG, { github: { engineSha: SITE_ENGINE } });
}

/** `git grep -q -F heroBackground <sha> -- src/lib/parts/presets/doctor-hero.ts` answers `grepExit`; every other command answers «not behind». */
function engine(grepExit: number, asked: string[][] = []): PublishCommandRunner {
  return async (command) => {
    asked.push([...command.args]);
    if (command.args[0] === "grep") return { stdout: "", stderr: "", exitCode: grepExit, timedOut: false };
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
}

const hero = (props: Record<string, unknown>): Section => ({ type: "doctor-hero", props: { layout: "split", ...props } });
const notDrawn = (lines: readonly string[]) => lines.filter((line) => line.includes("«Φωτογραφία φόντου», αλλά η μηχανή"));

test("the id exists and is a warning", () => {
  assert.ok(CHECK_IDS.includes("split_background_not_drawn"));
  assert.equal(CHECK_SEVERITY.split_background_not_drawn, "warning");
});

test("a split hero with a background warns on an engine that does not name heroBackground, never blocks, and is silent on a current one", async (t) => {
  withSection(operationsWorkspace(t), hero({ background: PHOTO }));
  const asked: string[][] = [];
  const older = await sitePrePublishChecks(SLUG, {}, engine(1, asked));
  assert.equal(notDrawn(older.warnings).length, 1, older.warnings.join("\n"));
  assert.deepEqual(notDrawn(older.blocking), []);
  assert.ok(asked.some((args) => args.join(" ") === `grep -q -F heroBackground ${SITE_ENGINE} -- src/lib/parts/presets/doctor-hero.ts`), "the probe is on the hero preset");
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(0))).warnings), []);
});

test("no background, an empty one or another layout: nothing is asked", async (t) => {
  for (const section of [hero({}), hero({ background: "" }), hero({ background: null }), hero({ layout: "centered", background: PHOTO })]) {
    withSection(operationsWorkspace(t), section);
    const asked: string[][] = [];
    assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(1, asked))).warnings), [], JSON.stringify(section));
    assert.ok(!asked.some((args) => args[0] === "grep" && args.includes("heroBackground")), "no probe");
  }
});

test("nothing is said when the publish brings its own engine, the answer is neither found nor not found, or git fails", async (t) => {
  withSection(operationsWorkspace(t), hero({ background: PHOTO }));
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, { bringsEngine: true }, engine(1))).warnings), []);
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(128))).warnings), []);
  const throwing: PublishCommandRunner = async (command) => {
    if (command.args[0] === "grep") throw new Error("git is gone");
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, throwing)).warnings), []);
});

test("without a recorded engine commit nothing is asked", async (t) => {
  withSection(operationsWorkspace(t), hero({ background: PHOTO }), false);
  const asked: string[][] = [];
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(1, asked))).warnings), []);
  assert.ok(!asked.some((args) => args[0] === "grep"));
});

test("the site's own missing list (no git) never carries it", (t) => {
  withSection(operationsWorkspace(t), hero({ background: PHOTO }));
  assert.deepEqual(siteMissing(SLUG).warnings.filter((finding) => finding.id === "split_background_not_drawn"), []);
});

/** The warning ids of the pure checks for the site (no git), with `section` on its home page. */
function stockWarnings(t: Parameters<typeof operationsWorkspace>[0], section: Section): { ids: string[]; items: readonly string[] } {
  withSection(operationsWorkspace(t), section, false);
  const report = runPrePublishChecks(prePublishInput(SLUG));
  const found = report.warnings.filter((finding) => finding.id === "split_stock_background");
  return { ids: [...report.warnings, ...report.blocking].map((finding) => finding.id), items: found.flatMap((finding) => finding.items) };
}

test("the example's stock photo in a split hero warns (never blocks) and names the hero's «Φωτογραφία φόντου»; a centred hero or the hero's own photo does not", (t) => {
  assert.ok(CHECK_IDS.includes("split_stock_background"));
  assert.equal(CHECK_SEVERITY.split_stock_background, "warning");
  stockWarnings(t, hero({}));
  const [stock] = exampleHeroBackgrounds(prePublishInput(SLUG).examples);
  assert.ok(stock, "the doctor example's hero has a stock background");
  const warned = stockWarnings(t, hero({ background: stock }));
  assert.equal(warned.ids.filter((id) => id === "split_stock_background").length, 1);
  assert.ok(warned.items.some((item) => item.includes("Φωτογραφία φόντου")), warned.items.join(" | "));
  assert.deepEqual(runPrePublishChecks(prePublishInput(SLUG)).blocking.filter((finding) => finding.id === "split_stock_background"), []);
  assert.ok(!stockWarnings(t, hero({ layout: "centered", background: stock })).ids.includes("split_stock_background"), "centred: not warned");
  assert.ok(!stockWarnings(t, hero({ layout: "full-bleed", background: stock })).ids.includes("split_stock_background"), "full-bleed: not warned");
  assert.ok(!stockWarnings(t, hero({ background: PHOTO })).ids.includes("split_stock_background"), "the hero's own photo: not warned");
  assert.ok(!stockWarnings(t, hero({})).ids.includes("split_stock_background"), "no background: not warned");
});

test("the pure check reads the flag only: no flag, no finding", (t) => {
  withSection(operationsWorkspace(t), hero({ background: PHOTO }));
  const input = prePublishInput(SLUG);
  const ids = (extra: Partial<PrePublishInput>) => runPrePublishChecks({ ...input, ...extra }).warnings.map((finding) => finding.id).filter((id) => id === "split_background_not_drawn");
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ engineLacksSplitBackground: false }), []);
  assert.deepEqual(ids({ engineLacksSplitBackground: true }), ["split_background_not_drawn"]);
});
