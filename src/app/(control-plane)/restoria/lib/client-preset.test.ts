import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { invalidFieldPlace, linkedFieldPath, LINKED_FIELD_PARAM } from "@/app/admin/invalid-field";
import { derivedSiteName, withDerivedIdentity } from "@/lib/derived-identity";
import { headerCta } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { LeftoverList } from "../components/leftover-list";
import {
  applyClientPreset,
  NO_HANDOFF,
  parseClientPreset,
  parseClientPresetText,
  parseHandoff,
  PRESET_FIELDS,
  presetPhotosSentence,
  presetSiteName,
  UNFILLED_LABELS,
  UNFILLED_PATHS,
  type ClientPreset,
} from "./client-preset";
import { exampleLeftovers, siteLeftovers } from "./client-leftovers";
import { editorFieldUrl, FIELD_PARAM } from "./editor-field-url";
import { parseCreateRequest } from "./site-requests";
import { checkedContent, exampleSeed, presetPhotos } from "./site-seeds";
import { exampleHeroBackgrounds } from "./split-hero-background";
import { createSiteWithReport, readSite, readSiteHandoff, SiteError } from "./sites";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";

/** The engine's template library (`templates/`) is not shipped to a site repository (`RESTORIA_ONLY_PATHS`). */
const TEMPLATES_SKIP = skipInSiteRepository("templates/ is engine-only and not shipped (RESTORIA_ONLY_PATHS)");

/**
 * The client preset (plan 36 task 6): the validator's Greek problems by field, the mapper onto the doctor example
 * (what it fills, what it removes, what it lists as still the example's), the photos folder, and a site created
 * from a preset end to end in a temp workspace. No network anywhere.
 */

const ENGINE = process.cwd();
const EXAMPLE_FILE = join(ENGINE, "templates", "clients", "example-doctor.json");
const SCHEMA_FILE = join(ENGINE, "templates", "clients", "client-preset.schema.json");
const exampleDoctor = () => exampleSeed("doctor", ENGINE).content;

function examplePreset(): ClientPreset {
  const result = parseClientPresetText(readFileSync(EXAMPLE_FILE, "utf8"));
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  return result.preset;
}

function problemsOf(raw: unknown): { field: string; message: string }[] {
  const result = parseClientPreset(raw);
  assert.equal(result.ok, false);
  return result.ok ? [] : [...result.problems];
}

const MINIMAL = { presetVersion: 1, vertical: "doctor" };

test("the shipped example preset is valid, fictional, and names the account it will be published to only once known", { skip: TEMPLATES_SKIP }, () => {
  const preset = examplePreset();
  assert.equal(preset.doctor.name?.el, "Δρ. Ελένη Ιωαννίδου");
  assert.equal(preset.accountId, null, "an empty account id means «not known yet»");
  assert.equal(preset.hours?.saturday.length, 0, "a day left out is closed");
  assert.deepEqual(preset.hours?.monday, [
    { open: "09:00", close: "13:00" },
    { open: "17:00", close: "20:00" },
  ]);
  assert.deepEqual(preset.services?.[1].description, { el: "Εξετάσεις ρουτίνας και καθοδήγηση για την πρόληψη.", en: "Routine tests and guidance for prevention." });
  assert.equal(presetSiteName(preset), "Ιατρείο Ιωαννίδου");
});

test("the example applied to the doctor example: its values in place, fictional links removed, still-example parts listed", { skip: TEMPLATES_SKIP }, () => {
  const preset = examplePreset();
  const base = exampleDoctor();
  const { content, unfilled } = applyClientPreset(base, preset);
  const parsed = checkedContent(content, "test");
  assert.equal(parsed.vertical, "doctor");
  if (parsed.vertical !== "doctor") return;
  assert.deepEqual(parsed.identity.name, { el: "Ιατρείο Ιωαννίδου", en: "Ioannidou Medical Office" });
  // The search-engine name is not written: it is derived from the doctor's name and specialty until overridden.
  assert.deepEqual(parsed.identity.seoSiteName, { el: "", en: "" });
  assert.deepEqual(withDerivedIdentity(parsed).identity.seoSiteName, { el: "Δρ. Ελένη Ιωαννίδου – Παθολόγος", en: "Dr. Eleni Ioannidou – Internist" });
  assert.equal(parsed.identity.domain, "iatreio-ioannidou.example");
  assert.equal(parsed.identity.noindex, true);
  assert.equal(parsed.practice.doctorName.el, "Δρ. Ελένη Ιωαννίδου");
  assert.deepEqual(parsed.practice.services.map((service) => service.slug), ["pathologikos-elegchos", "proliptikos-elegchos"]);
  assert.equal(parsed.practice.services[0].duration, 30);
  assert.equal(parsed.contact.email, "info@iatreio-ioannidou.example");
  // «Πλήρης διεύθυνση» is stored empty, so it follows the parts: the readers make the line (RS-UX-FIX-05, audit UX-006).
  assert.equal(parsed.contact.address.full, "");
  assert.equal(createReaders(parsed, { assertSample: false }).getContactFacts("el").address.full, "Οδός Παραδείγματος 1, Κέντρο, 54600 Θεσσαλονίκη");
  assert.deepEqual(parsed.contact.coords, { lat: 40.6401, lng: 22.9444 });
  assert.equal(parsed.contact.hours.length, 7);
  assert.equal(parsed.contact.hours.find((day) => day.day === "sunday")?.open, false);
  // `links` names three: the example's fictional others are gone, not kept.
  assert.equal(parsed.contact.socials.facebook, "https://www.facebook.com/example.ioannidou");
  assert.equal(parsed.contact.socials.instagram, null);
  assert.equal(parsed.presence.doctoranytime, "https://www.doctoranytime.gr/d/Pathologos/example-ioannidou");
  assert.equal(parsed.presence.xrysosOdigos, null);
  // Filled parts are not listed; the parts no preset field fills are.
  for (const filled of ["identity.name", "practice.services", "contact.hours", "links", "contact.coords"]) assert.equal(unfilled.includes(filled as never), false, filled);
  assert.deepEqual(unfilled, ["identity.logo", "practice.portrait", "practice.credentials", "practice.expertise", "practice.cv", "practice.insurance", "pages", "media"]);
  // The example's invented rating and reviews are gone, not listed: a new site starts with none (plan 62).
  assert.equal(parsed.rating, null);
  // The base document itself is never changed.
  assert.equal(base.identity.domain, "example-clinic.gr");
});

test("RS-UX-FIX-02: a new site's hero holds no copy of the doctor's name or specialty, and its names are derived from the practice", { skip: TEMPLATES_SKIP }, () => {
  const parsed = checkedContent(applyClientPreset(exampleDoctor(), { ...examplePreset(), practice: { ...examplePreset().practice, name: null } }).content, "test");
  assert.equal(parsed.vertical, "doctor");
  if (parsed.vertical !== "doctor") return;
  const hero = parsed.pages[0].sections.find((section) => "type" in section && section.type === "doctor-hero");
  assert.ok(hero && "props" in hero && hero.props, "the home page has the hero");
  const heroProps: Record<string, unknown> = hero.props;
  assert.ok(!("doctorName" in heroProps) && !("specialty" in heroProps), "the hero holds no name or specialty of its own");
  // No practice name in the file: the business name is empty, so it is the doctor's name.
  assert.deepEqual(parsed.identity.name, { el: "", en: "" });
  assert.deepEqual(withDerivedIdentity(parsed).identity.name, derivedSiteName(parsed.practice));
  // The built site shows the practice's name in the hero and the header, and an edit of the practice's name reaches both.
  const changed = { ...parsed, practice: { ...parsed.practice, doctorName: { el: "Δρ. Άλλος", en: "Dr. Other" } } };
  const brand = createReaders(changed, { assertSample: false }).getBrand("el");
  assert.equal(brand.name, "Δρ. Άλλος");
  assert.equal(createReaders(changed, { assertSample: false }).getSeoSiteName("el"), "Δρ. Άλλος – Παθολόγος");
});

test("UXF-39 (A6-05, R-155): a new site starts with the mobile action bar on and «Ραντεβού» as its booking label; a site without the key stays off", { skip: TEMPLATES_SKIP }, () => {
  for (const keepExampleContent of [false, true]) {
    const parsed = checkedContent(applyClientPreset(exampleDoctor(), examplePreset(), undefined, { keepExampleContent }).content, "test");
    assert.equal(parsed.site.mobileBar?.enabled, true);
    assert.deepEqual(parsed.site.mobileBar?.items, ["call", "book", "directions"]);
    assert.deepEqual(parsed.site.mobileBar?.bookLabel, { el: "Ραντεβού", en: "Book" });
    const bar = createReaders(parsed, { assertSample: false }).getMobileBar("el");
    assert.equal(bar.find((item) => item.kind === "book")?.label, "Ραντεβού");
  }
  // The read default is unchanged: an existing site without `site.mobileBar` (the Doctor's) shows no bar.
  const stored = structuredClone(exampleDoctor()) as { site: { mobileBar?: unknown } };
  delete stored.site.mobileBar;
  assert.deepEqual(createReaders(parseContent(stored), { assertSample: false }).getMobileBar("el"), []);
});

test("a minimal preset keeps the example's other values and lists them; the parts that could mislead start empty", () => {
  const result = parseClientPreset(MINIMAL);
  assert.ok(result.ok);
  const base = exampleDoctor();
  const { content, unfilled } = applyClientPreset(base, result.preset);
  const parsed = parseContent(content);
  assert.equal(parsed.contact.phone, base.contact.phone);
  assert.deepEqual(parsed.contact.coords, base.contact.coords);
  assert.equal(parsed.identity.domain, null, "the example's fictional domain is never kept");
  // Cleared, not kept: links, rating and reviews, the registry number (see the next test). The services start empty
  // too, and are listed (UX-029): an empty services section is something the Owner still has to fill.
  const cleared = ["practice.registrationNo", "links", "rating"];
  assert.deepEqual(unfilled, Object.keys(UNFILLED_LABELS).filter((field) => !cleared.includes(field)));
  assert.ok(unfilled.includes("practice.services"));
});

test("a new site starts clean: no example link, review link, header button, registry number, rating, review or service (plan 62)", () => {
  const result = parseClientPreset(MINIMAL);
  assert.ok(result.ok);
  const { content } = applyClientPreset(exampleDoctor(), result.preset);
  const parsed = parseContent(content);
  assert.equal(parsed.vertical, "doctor");
  if (parsed.vertical !== "doctor") return;
  assert.ok(Object.values(parsed.contact.socials).every((url) => !url), "no social page");
  assert.ok(Object.values(parsed.presence).every((url) => !url), "no profile or listing link");
  assert.equal(parsed.site.header.cta, null, "no booking button to the example's page");
  assert.equal(parsed.practice.registrationNo, null);
  assert.equal(parsed.rating, null);
  assert.deepEqual(parsed.practice.services, []);
  // Nothing that points at the example's DoctorAnytime page is left, not even in the sections' own texts.
  const everything = JSON.stringify(parsed);
  for (const leftover of ["example-papadopoulos", "example_clinic", "example.clinic", "ΠΙΣ-12345", "Κυστεοσκόπηση", "Μαρία Κ."]) {
    assert.ok(!everything.includes(leftover), leftover);
  }
  const strip = parsed.pages.flatMap((page) => page.sections).find((section) => "type" in section && section.type === "reviews-strip");
  assert.ok(!JSON.stringify(strip).includes("DoctorAnytime"));
});

test("a client file with a DoctorAnytime link keeps its header button and texts about it", () => {
  const result = parseClientPreset({ ...MINIMAL, links: { doctoranytime: "https://www.doctoranytime.gr/d/Pathologos/example-ioannidou" } });
  assert.ok(result.ok);
  const { content } = applyClientPreset(exampleDoctor(), result.preset);
  const parsed = parseContent(content);
  assert.equal(parsed.site.header.cta?.href, "");
  assert.equal(parsed.presence.doctoranytime, "https://www.doctoranytime.gr/d/Pathologos/example-ioannidou");
  assert.equal(headerCta(parsed.site.header.cta, "el", parsed.presence.doctoranytime)?.href, "https://www.doctoranytime.gr/d/Pathologos/example-ioannidou");
  assert.equal(parsed.rating, null, "the example's rating goes whatever links are given");
});

test("an address without a map point drops the example's point (it would show the wrong place) and lists it", () => {
  const result = parseClientPreset({ ...MINIMAL, contact: { address: { street: "Οδός 1", city: "Πάτρα" } } });
  assert.ok(result.ok);
  const { content, unfilled } = applyClientPreset(exampleDoctor(), result.preset);
  assert.equal(parseContent(content).contact.coords, null);
  assert.ok(unfilled.includes("contact.coords"));
});

test("problems are named by field, in Greek, all at once", () => {
  const problems = problemsOf({
    presetVersion: 2,
    vertical: "observatory",
    contact: { phon: "210", email: "not-an-address", mobile: "123" },
    hours: { monday: ["9-13"], someday: [] },
    services: [{ slug: "Κυστεοσκόπηση", name: "Χ" }, { slug: "a", name: "" }],
    links: { facebook: "javascript:alert(1)" },
    cloudflare: { accountId: "123" },
    domain: "https://example.gr/",
    photosFolder: "photos",
  });
  const fields = problems.map((problem) => problem.field);
  for (const field of [
    "presetVersion",
    "vertical",
    "contact.phon",
    "contact.email",
    "contact.mobile",
    "hours.someday",
    "hours.monday[0]",
    "services[0].slug",
    "services[1].name",
    "links.facebook",
    "cloudflare.accountId",
    "domain",
    "photosFolder",
  ]) {
    assert.ok(fields.includes(field), `${field} in ${fields.join(", ")}`);
  }
  for (const problem of problems) assert.ok(problem.message.startsWith(`«${problem.field}»: `), problem.message);
  assert.match(problems.find((problem) => problem.field === "contact.phon")?.message ?? "", /άγνωστο πεδίο/);
});

test("an older client file's «owner» block (owner editing, retired by plan 62) is accepted and ignored", () => {
  const result = parseClientPreset({ ...MINIMAL, owner: { emails: ["owner@example.gr", "wrong"] } });
  assert.ok(result.ok, JSON.stringify(result));
  assert.equal("ownerEmails" in result.preset, false);
});

test("photosFolder: a network folder is refused (never opened); a folder on this computer is accepted", () => {
  for (const folder of ["\\\\some-host\\share\\photos", "//some-host/share", "\\\\?\\C:\\photos", "/\\some-host\\x"]) {
    const problems = problemsOf({ ...MINIMAL, photosFolder: folder });
    assert.equal(problems[0].field, "photosFolder", folder);
    assert.match(problems[0].message, /φάκελος δικτύου/, folder);
    assert.deepEqual(presetPhotos(folder), { files: [], skipped: 0, folderFound: false }, folder);
  }
  for (const folder of ["C:\\Πελάτες\\dr-a\\photos", "D:/photos", "/home/operator/photos"]) {
    const result = parseClientPreset({ ...MINIMAL, photosFolder: folder });
    assert.ok(result.ok && result.preset.photosFolder === folder, folder);
  }
});

test("services: a duplicate address is refused; durations are whole minutes", () => {
  const twice = problemsOf({ ...MINIMAL, services: [{ slug: "a", name: "A" }, { slug: "a", name: "B" }] });
  assert.match(twice[0].message, /υπάρχει δύο φορές/);
  const duration = problemsOf({ ...MINIMAL, services: [{ slug: "a", name: "A", duration: 2.5 }] });
  assert.equal(duration[0].field, "services[0].duration");
});

test("not JSON, not an object, or too big: one sentence about the file", () => {
  const broken = parseClientPresetText("{ presetVersion: 1 ");
  assert.equal(broken.ok, false);
  assert.match(broken.ok ? "" : broken.problems[0].message, /δεν είναι έγκυρο JSON/);
  assert.equal(problemsOf([])[0].field, "(αρχείο)");
  const big = parseClientPresetText(" ".repeat(60 * 1024));
  assert.match(big.ok ? "" : big.problems[0].message, /πολύ μεγάλο/);
});

test("the JSON Schema lists the same top-level fields as the validator", { skip: TEMPLATES_SKIP }, () => {
  const schema = JSON.parse(readFileSync(SCHEMA_FILE, "utf8")) as { properties: Record<string, unknown>; additionalProperties: boolean };
  assert.deepEqual(Object.keys(schema.properties).sort(), [...PRESET_FIELDS].sort());
  assert.equal(schema.additionalProperties, false);
});

test("the handoff block reads back only valid ids and addresses", () => {
  assert.deepEqual(parseHandoff(undefined), NO_HANDOFF);
  // An older site.json's `ownerEmails` (plan 62) is ignored.
  assert.deepEqual(parseHandoff({ ownerEmails: ["a@b.gr", "nope"], accountId: "x", domain: "dr.gr", unfilled: ["rating", 3], fromPreset: true }), {
    accountId: null,
    domain: "dr.gr",
    unfilled: ["rating"],
    fromPreset: true,
  });
});

test("the create request accepts the raw client file; the checked preset would be refused", { skip: TEMPLATES_SKIP }, () => {
  const text = readFileSync(join(ENGINE, "templates", "clients", "example-doctor.json"), "utf8");
  const raw: unknown = JSON.parse(text);
  const request = parseCreateRequest({ slug: "dr-test", displayName: "Δοκιμή", source: { kind: "preset", preset: raw } });
  assert.equal(request.source.kind, "preset");
  const checked = parseClientPresetText(text);
  assert.ok(checked.ok);
  assert.throws(() => parseCreateRequest({ slug: "dr-test", displayName: "Δοκιμή", source: { kind: "preset", preset: checked.preset } }), SiteError);
});

test("the create request accepts a preset source and refuses a broken one with the first problem's field", () => {
  const request = parseCreateRequest({ slug: "dr-test", displayName: "Δοκιμή", source: { kind: "preset", preset: MINIMAL } });
  assert.equal(request.source.kind, "preset");
  try {
    parseCreateRequest({ slug: "dr-test", displayName: "Δοκιμή", source: { kind: "preset", preset: { ...MINIMAL, domain: "/" } } });
    assert.fail("expected a refusal");
  } catch (err) {
    assert.ok(err instanceof SiteError);
    assert.equal(err.details.field, "domain");
    assert.match(err.message, /^Το αρχείο πελάτη έχει λάθη\. «domain»:/);
  }
});

test("plan 39 fields: a file without them still reads as before; each new field lands in its place", { skip: TEMPLATES_SKIP }, () => {
  const old = parseClientPreset({ ...MINIMAL, doctor: { name: "Δρ. Α Β" }, contact: { address: { street: "Οδός 1", city: "Πάτρα" } } });
  assert.ok(old.ok);
  assert.equal(old.preset.legal, null);
  assert.deepEqual(old.preset.photos, { portrait: null, logo: null });
  assert.equal(old.preset.contact.address?.cityEn, "");

  const preset = examplePreset();
  const withPhotos: ClientPreset = { ...preset, doctor: { ...preset.doctor, medicalSpecialty: "Cardiovascular" }, photos: { portrait: "portrait.jpg", logo: "logo.png" } };
  const { content, unfilled } = applyClientPreset(exampleDoctor(), withPhotos);
  const parsed = checkedContent(content, "test");
  assert.equal(parsed.vertical, "doctor");
  if (parsed.vertical !== "doctor") return;
  assert.equal(parsed.identity.legal?.vatNumber, "000000000");
  assert.deepEqual(parsed.identity.legal?.legalName, { el: "Ελένη Ιωαννίδου", en: "Eleni Ioannidou" });
  assert.equal(parsed.identity.logo, "content/media/client/logo.png");
  assert.equal(parsed.practice.medicalSpecialty, "Cardiovascular");
  const about = parsed.pages.find((page) => page.slug === "about");
  const aboutSection = about?.sections[0] as unknown as { props: { body: { el: string; en: string }; portrait: string } };
  assert.match(aboutSection.props.body.el, /^Η Δρ\. Ιωαννίδου είναι παθολόγος/);
  assert.match(aboutSection.props.body.en, /^Dr\. Ioannidou is an internist/);
  assert.equal(aboutSection.props.portrait, "content/media/client/portrait.jpg");
  // D6: the home hero takes «Με πορτρέτο», the layout that draws the portrait (the example's is «Κεντραρισμένο»).
  const hero = parsed.pages.find((page) => page.slug === "home")?.sections.find((section) => "type" in section && section.type === "doctor-hero");
  const heroProps = (hero as unknown as { props: { layout: string; portrait: string } } | undefined)?.props;
  assert.equal(heroProps?.portrait, "content/media/client/portrait.jpg");
  assert.equal(heroProps?.layout, "split");
  const noPortrait = applyClientPreset(exampleDoctor(), { ...preset, photos: { portrait: null, logo: null } }).content as unknown as { pages: { slug: string; sections: { type?: string; props: { layout?: string } }[] }[] };
  const exampleHero = noPortrait.pages.find((page) => page.slug === "home")?.sections.find((section) => section.type === "doctor-hero");
  assert.equal(exampleHero?.props.layout, "centered", "without a portrait the example's layout stays");
  for (const done of ["identity.logo", "identity.legal", "practice.bio", "practice.portrait"]) assert.equal(unfilled.includes(done as never), false, done);
});

test("plan 39: the specialty's texts are written from the client's facts, never the example's specialty", { skip: TEMPLATES_SKIP }, () => {
  const { content } = applyClientPreset(exampleDoctor(), examplePreset());
  const doc = content as Record<string, any>;
  const home = doc.pages.find((page: { slug: string }) => page.slug === "home");
  assert.deepEqual(home.seo.title, { el: "Δρ. Ελένη Ιωαννίδου – Παθολόγος, Θεσσαλονίκη", en: "Dr. Eleni Ioannidou – Internist, Thessaloniki" });
  assert.match(home.seo.description.el, /^Παθολογικό Ιατρείο, Κέντρο, Θεσσαλονίκη: Παθολογικός έλεγχος/);
  assert.deepEqual(doc.site.footer.blurb, { el: "Παθολογικό Ιατρείο, Κέντρο, Θεσσαλονίκη.", en: "Internal Medicine Office, Kentro, Thessaloniki." });
  const seoTexts = doc.pages.flatMap((page: { seo: { title: Record<string, string>; description: Record<string, string> } }) => [
    ...Object.values(page.seo.title),
    ...Object.values(page.seo.description),
  ]);
  for (const text of seoTexts) assert.doesNotMatch(text, /[Οο]υρολ|[Uu]rolog|κυστεοσκ|cystosc/i, text);
  // Only a specialty's text, no schema.org member: the example's «Urologic» never describes the client.
  assert.equal(doc.practice.medicalSpecialty, null);
});

test("plan 39: an unknown schema.org specialty and a photo given with a folder are refused by field", () => {
  const problems = problemsOf({ ...MINIMAL, doctor: { medicalSpecialty: "Orthopedic" }, photos: { portrait: "C:\\x\\a.jpg", logo: "logo.svg" } });
  assert.deepEqual(problems.map((problem) => problem.field).sort(), ["doctor.medicalSpecialty", "photos.logo", "photos.portrait"]);
});

test("plan 39: the leftover list names the example's prose by editor place, with paths, and skips listed parts", { skip: TEMPLATES_SKIP }, () => {
  const preset = examplePreset();
  const example = exampleDoctor();
  const applied = applyClientPreset(example, preset);
  const leftovers = exampleLeftovers(example, applied.content, applied.unfilled);
  const paths = leftovers.map((leftover) => leftover.path);
  // RS-UX-FIX-03: the example's «15 years» tagline is not kept at all, so it is neither on the hero nor a leftover.
  assert.equal((applied.content.pages as { sections: { props: Record<string, unknown> }[] }[])[0].sections[0].props.trustLine, undefined);
  assert.ok(!paths.includes("pages.0.sections.0.props.trustLine.el"));
  // RS-ONBOARD-09-d: a new site starts with an empty parking card, so the example's parking line is no leftover.
  assert.ok(!paths.some((path) => /\.parkingBody\./.test(path)), "the example's parking line is cleared");
  // RS-ONBOARD-09-c: the legal pages' placeholder sentence is filled from the client's legal facts, so it is no leftover.
  assert.ok(!paths.some((path) => /^pages\.\d+\.sections\.0\.props\.sections\.0\.p\.el$/.test(path)), "the legal pages' placeholder sentence is filled");
  assert.ok(!paths.some((path) => path.startsWith("practice.credentials")), "the CV is listed as a whole, not again");
  assert.ok(!paths.some((path) => path.includes(".seo.")), "the SEO texts were written from the client's facts");
  for (const leftover of leftovers) assert.ok(!leftover.where.includes("pages."), leftover.where);

  const bare = parseClientPreset({ ...MINIMAL, doctor: { name: "Δρ. Νίκος Πέτρου", specialty: "Καρδιολόγος" } });
  assert.ok(bare.ok);
  const bareApplied = applyClientPreset(example, bare.preset);
  const bareLeftovers = exampleLeftovers(example, bareApplied.content, bareApplied.unfilled).map((leftover) => leftover.path);
  assert.ok(bareLeftovers.includes("pages.1.sections.0.props.body.el"), "no biography: the example's About text is listed");
  // The services page's search text still names the example's «κυστεοσκόπηση» at the example's own place: listed, so filling in the
  // services alone does not let it through; the empty services section is listed too (UX-029).
  assert.ok(bareLeftovers.some((path) => path.startsWith("pages.2.seo.description")), "no services: the example's services text is listed");
  assert.ok(siteLeftovers(example, bareApplied.content, bareApplied.unfilled).some((row) => row.path === "practice.services"), "no services: the empty section is listed");
});

/** The leftovers of a site made for `doctor`/`rest` of a preset, as the check and the list see them. */
function leftoversOf(rest: Record<string, unknown>): { where: string; path: string }[] {
  const parsed = parseClientPreset({ ...MINIMAL, ...rest });
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.problems));
  const example = exampleDoctor();
  const applied = applyClientPreset(example, parsed.preset);
  return siteLeftovers(example, applied.content, applied.unfilled);
}
const BIO_ROW = { where: UNFILLED_LABELS["practice.bio"], path: "pages.1.sections.0.props.body.el" };

test("UX-035: a doctor sent without a biography still has the example's About text, under the doctor's own name, listed once", () => {
  // Listed as «Σύντομο βιογραφικό», or by its editor place when the text holds the example's specialty too: one row either way.
  const bioRows = (rows: { where: string; path: string }[]) => rows.filter((row) => row.path === BIO_ROW.path);
  assert.equal(bioRows(leftoversOf({ doctor: { name: "Δρ. Νίκος Πέτρου", specialty: "Ουρολόγος – Χειρουργός" } })).length, 1);
  assert.equal(bioRows(leftoversOf({ doctor: { name: "Δρ. Νίκος Πέτρου", specialty: "Ουρολόγος" } })).length, 1);
  // A woman's name in the nominative, the About text written in another case: the same.
  assert.equal(bioRows(leftoversOf({ doctor: { name: "Δρ. Σοφία Ρεβιού", specialty: "Αναισθησιολόγος" } })).length, 1);
  // His own biography replaces it: no row.
  assert.ok(!leftoversOf({ doctor: { name: "Δρ. Νίκος Πέτρου", specialty: "Ουρολόγος", bio: "Ο Δρ. Πέτρου εξετάζει ασθενείς από το 2005." } }).some((row) => row.where === BIO_ROW.where));
});

test("what the client file wrote is never the example's, whatever words it uses (a urologist's «χειρουργικές επεμβάσεις», a cardiologist's «ιατρική συμβουλή»)", () => {
  const urologist = leftoversOf({ doctor: { name: "Δρ. Νίκος Πέτρου", specialty: "Ουρολόγος", bio: "Ο Δρ. Πέτρου κάνει χειρουργικές επεμβάσεις στον προστάτη." } });
  assert.ok(!urologist.some((row) => row.path.startsWith("pages.1.sections.0.props.body")), "his own biography is not scanned");
  const cardiologist = leftoversOf({
    doctor: { name: "Δρ. Άννα Λάμπρου", specialty: "Καρδιολόγος", bio: "Η ηλεκτρονική ενημέρωση δεν αποτελεί ιατρική συμβουλή· ο έλεγχος γίνεται στο ιατρείο." },
    services: [{ slug: "iatriki-symvouli", name: "Ιατρική Συμβουλή", description: "Η εξέταση δεν αντικαθιστά τη χειρουργική γνώμη." }],
  });
  assert.ok(!cardiologist.some((row) => row.path.startsWith("pages.1.sections.0.props.body") || row.path.startsWith("practice.services")), JSON.stringify(cardiologist));
  // A generic service name of the example marks nothing in other text; one with the specialty's stem does.
  const example = exampleDoctor();
  const content = structuredClone(example) as unknown as { pages: { sections: { props: Record<string, unknown> }[] }[] };
  content.pages[0].sections[0].props.trustLine = { el: "Δεν αποτελεί ιατρική συμβουλή.", en: "" };
  assert.ok(!exampleLeftovers(example, content, []).some((row) => row.path.startsWith("pages.0.sections.0.props.trustLine")), "«ιατρική συμβουλή» marks nothing");
});

test("an older preset site, whose empty services were never in its unfilled list, still lists «Υπηρεσίες»", () => {
  const parsed = parseClientPreset({ ...MINIMAL, doctor: { name: "Δρ. Νίκος Πέτρου", specialty: "Καρδιολόγος" } });
  assert.ok(parsed.ok);
  const example = exampleDoctor();
  const applied = applyClientPreset(example, parsed.preset);
  const older = applied.unfilled.filter((field) => field !== "practice.services");
  const rows = siteLeftovers(example, applied.content, older);
  assert.ok(rows.some((row) => row.where === UNFILLED_LABELS["practice.services"] && row.path === "practice.services"));
});

test("«Μετάβαση»: the answer links each leftover to its field, and the editor reads the link back", () => {
  const report = {
    unfilled: ["contact.hours", "pages"],
    leftovers: [
      { where: UNFILLED_LABELS["contact.hours"], path: "contact.hours" },
      { where: "Ο ιατρός → 1. Παρουσίαση ιατρού → Κείμενο", path: "pages.1.sections.0.props.body.el" },
    ],
    photosCopied: 0,
    photosSkipped: 0,
    photosFolderFound: null,
  };
  const list = renderToStaticMarkup(createElement(LeftoverList, { slug: "dr-petrou", report }));
  assert.ok(list.includes('href="/restoria/sites/dr-petrou?field=contact.hours"'), "a part the file left out gets «Μετάβαση»");
  assert.ok(list.includes('href="/restoria/sites/dr-petrou?field=pages.1.sections.0.props.body.el"'));
  assert.equal((list.match(/>Μετάβαση</g) ?? []).length, 2, "every row has its «Μετάβαση»");

  assert.equal(FIELD_PARAM, LINKED_FIELD_PARAM);
  const url = editorFieldUrl("dr-petrou", ["pages", 1, "sections", 0, "props", "body", "el"]);
  assert.equal(url, "/restoria/sites/dr-petrou?field=pages.1.sections.0.props.body.el");
  assert.deepEqual(linkedFieldPath(new URL(url, "http://127.0.0.1").search), ["pages", 1, "sections", 0, "props", "body", "el"]);
  assert.equal(linkedFieldPath("?other=1"), null);
  assert.equal(linkedFieldPath(""), null);
  // Every listed part's path is one the editor can place (the «Μετάβαση» of a refused save).
  const content = exampleDoctor();
  for (const [field, path] of Object.entries(UNFILLED_PATHS)) {
    if (path) assert.ok(invalidFieldPlace(content, path, "el"), field);
  }
});

function tempDir(t: TestContext, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("the photos folder: only photos, renamed to latin, a missing folder gives none", (t) => {
  const dir = tempDir(t, "restoria-photos-");
  writeFileSync(join(dir, "Ιατρείο Είσοδος.JPG"), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
  writeFileSync(join(dir, "portrait.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  writeFileSync(join(dir, "fake.png"), "a text file renamed to .png");
  writeFileSync(join(dir, "notes.txt"), "text");
  mkdirSync(join(dir, "sub"));
  const photos = presetPhotos(dir);
  assert.equal(photos.folderFound, true);
  assert.deepEqual(photos.files.map((file) => file.path), ["content/media/client/portrait.png", "content/media/client/iatreio-eisodos.jpg"]);
  assert.equal(photos.skipped, 2);
  assert.deepEqual(presetPhotos(join(dir, "missing")), { files: [], skipped: 0, folderFound: false });
  assert.match(presetPhotosSentence({ photosCopied: 2, photosSkipped: 1, photosFolderFound: true }), /^Αντιγράφηκαν 2 φωτογραφίες .* 1 αρχεία παραλείφθηκαν/);
  assert.match(presetPhotosSentence({ photosCopied: 0, photosSkipped: 0, photosFolderFound: false }), /δεν βρέθηκε/);
  assert.equal(presetPhotosSentence({ photosCopied: 0, photosSkipped: 0, photosFolderFound: null }), "");
  // UXF2-B12-B (B2-20): the singular for one photo, and «Πολυμέσα» instead of the folder's name.
  assert.equal(presetPhotosSentence({ photosCopied: 1, photosSkipped: 0, photosFolderFound: true }), "Αντιγράφηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου· τοποθετήστε τη στις ενότητες.");
  assert.equal(presetPhotosSentence({ photosCopied: 3, photosSkipped: 0, photosFolderFound: true }), "Αντιγράφηκαν 3 φωτογραφίες στα «Πολυμέσα» του ιστότοπου· τοποθετήστε τις στις ενότητες.");
  assert.doesNotMatch(presetPhotosSentence({ photosCopied: 2, photosSkipped: 1, photosFolderFound: true }), /φάκελος client|βιβλιοθήκη πολυμέσων/);
});

test("RS-HERO-SPLIT-BG: the example's stock hero photo stays on a centred hero and is dropped, with its veil, from a split one (the final layout)", { skip: TEMPLATES_SKIP }, (t) => {
  const base = tempDir(t, "restoria-preset-stock-");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
  });
  const photos = join(base, "photos");
  mkdirSync(photos);
  writeFileSync(join(photos, "portrait.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
  const [stockPhoto] = exampleHeroBackgrounds([exampleDoctor()]);
  assert.ok(stockPhoto, "the doctor example's hero has a stock background");
  // The portrait makes the hero split first; the seed's variation then picks the final layout (seed 2: centred, seed 1: split).
  const heroOfSeededSite = (slug: string, variationSeed: number): Record<string, unknown> => {
    createSiteWithReport({ slug, displayName: "Ιατρείο Ιωαννίδου", variationSeed, source: { kind: "preset", preset: { ...examplePreset(), photosFolder: photos } } });
    const [hero] = readSite(slug).content.pages.flatMap((page) => page.sections).filter((section) => "type" in section && section.type === "doctor-hero");
    return (hero as unknown as { props: Record<string, unknown> }).props;
  };
  const centred = heroOfSeededSite("dr-centred", 2);
  assert.equal(centred.layout, "centered");
  assert.equal(centred.background, stockPhoto, "a centred hero keeps the example's photo");
  assert.equal(centred.backgroundVeil, 70);
  const split = heroOfSeededSite("dr-split", 1);
  assert.equal(split.layout, "split");
  for (const prop of ["background", "backgroundSource", "backgroundBlur", "backgroundVeil", "backgroundPosition", "backgroundFocusX"]) assert.ok(!(prop in split), `${prop} is not carried into the split hero`);
});

test("a site from a preset: the document filled, the photos in the media library, the handoff block in site.json", { skip: TEMPLATES_SKIP }, (t) => {
  const base = tempDir(t, "restoria-preset-site-");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
  });
  const photos = join(base, "photos");
  mkdirSync(photos);
  writeFileSync(join(photos, "entrance.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
  const preset = { ...examplePreset(), photosFolder: photos, accountId: "c37183c7ff194115979e93e5b6228d1b" };

  const { site, preset: report } = createSiteWithReport({ slug: "dr-ioannidou", displayName: "Ιατρείο Ιωαννίδου", source: { kind: "preset", preset } });
  assert.deepEqual(site.source, { kind: "preset", ref: null });
  assert.equal(report?.photosCopied, 1);
  assert.equal(report?.photosFolderFound, true);
  assert.deepEqual(report?.unfilled, ["identity.logo", "practice.portrait", "practice.credentials", "practice.expertise", "practice.cv", "practice.insurance", "pages", "media"]);
  const opened = readSite("dr-ioannidou");
  assert.equal(opened.content.identity.name.el, "Ιατρείο Ιωαννίδου");
  assert.deepEqual([...readFileSync(join(opened.mediaDir, "client", "entrance.jpg"))], [0xff, 0xd8, 0xff, 0xe0]);
  assert.deepEqual(readSiteHandoff("dr-ioannidou"), {
    accountId: "c37183c7ff194115979e93e5b6228d1b",
    domain: "iatreio-ioannidou.example",
    unfilled: report?.unfilled,
    fromPreset: true,
  });
});
