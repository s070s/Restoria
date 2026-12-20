import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fieldLabelForPath } from "@/lib/field-labels";

import { parseContent } from "@/lib/schema";
import { applyClientPreset, parseClientPreset } from "../lib/client-preset";
import { blankContent, starterContent } from "../lib/site-seeds";
import { UNPROVISIONED_PLACEHOLDER } from "@/lib/site-repo-paths";
import { patchWranglerConfig } from "../provisioning/wrangler-config";
import { collectMediaRefs } from "@/lib/media-refs";
import { engineReferenceWrangler } from "@/lib/test-fixtures/site-repository";
import {
  CHECK_IDS,
  CHECK_SEVERITY,
  CLIENT_DATA_CHECKS,
  MAX_ITEMS,
  runPrePublishChecks,
  TEST_INDEXABLE_SENTENCE,
  type CheckId,
  type PrePublishInput,
  type PrePublishReport,
} from "./checks";

/** The pre-publish checks (plan 35 WP5, DESIGN §3 «Publish»): blocking problems vs warnings, on fixture documents. */

const ENGINE_ROOT = process.cwd();
const EXAMPLE: unknown = JSON.parse(readFileSync(join(ENGINE_ROOT, "content", "examples", "doctor.content.json"), "utf8"));
const ENGINE_WRANGLER = engineReferenceWrangler(readFileSync(join(ENGINE_ROOT, "wrangler.jsonc"), "utf8"));
/** dr-deigmatias's own `wrangler.jsonc`, verbatim: a site made before /admin was retired (plan 62). */
const DR_DEIGMATIAS_WRANGLER = readFileSync(join(import.meta.dirname, "test-fixtures", "dr-deigmatias.wrangler.jsonc"), "utf8");
const STOCK_PHOTO = "content/media/stock/photo-1.jpg";
const SHARE_CARD = "content/media/og-el.png";

/** Fixtures edit deep JSON paths, as the other content tests do. */
type Doc = Record<string, any>;

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A finished blank site: a new doctor's name, a phone, the home page's SEO texts, its hero line and a footer blurb. */
function cleanSite(): Doc {
  const site: Doc = copy(blankContent(parseContent(EXAMPLE), "Ιατρείο Νικολάου"));
  site.pages[0].seo = {
    title: { el: "Ιατρείο Νικολάου – Παθολόγος στη Λάρισα", en: "Nikolaou Practice – Internist in Larissa" },
    description: { el: "Παθολογικό ιατρείο στο κέντρο της Λάρισας. Κλείστε ραντεβού.", en: "Internal medicine in central Larissa." },
    ogImage: SHARE_CARD,
  };
  site.pages[0].sections[0].props.trustLine = { el: "Πάνω από 20 χρόνια εμπειρίας.", en: "Over 20 years of experience." };
  site.site.footer.blurb = { el: "Παθολογικό ιατρείο στη Λάρισα.", en: "Internal medicine in Larissa." };
  site.contact.phone = "2410 123456";
  // Every new site starts with the three legal pages (AUD-24-d-001): a finished one has written their texts.
  for (const page of site.pages.filter((candidate: Doc) => candidate.nav?.area === "legal")) {
    page.sections[0].props.title = { el: `Κείμενο ${page.slug}`, en: `Text ${page.slug}` };
    page.sections[0].props.sections[0].p = { el: "Το κείμενο του ιατρείου Νικολάου.", en: "The Nikolaou office's text." };
    page.seo = {
      title: { el: `Ιατρείο Νικολάου – ${page.slug}`, en: `Nikolaou Office – ${page.slug}` },
      description: { el: "Νομικό κείμενο του ιατρείου Νικολάου.", en: "A legal text of the Nikolaou office." },
      ogImage: null,
    };
  }
  return site;
}

function check(content: unknown, overrides: Partial<PrePublishInput> = {}): PrePublishReport {
  return runPrePublishChecks({
    content,
    mediaPaths: [SHARE_CARD],
    examples: [EXAMPLE],
    wranglerConfig: null,
    domain: null,
    ...overrides,
  });
}

function ids(findings: PrePublishReport["blocking"]): CheckId[] {
  return findings.map((item) => item.id);
}

function findingOf(report: PrePublishReport, id: CheckId) {
  const found = [...report.blocking, ...report.warnings].find((item) => item.id === id);
  assert.ok(found, `expected the finding ${id}`);
  return found;
}

function patchedWrangler(): string {
  return patchWranglerConfig(ENGINE_WRANGLER, { slug: "dr-nikolaou" });
}

test("a finished site passes with nothing blocking and no warnings", () => {
  const report = check(cleanSite(), { wranglerConfig: patchedWrangler() });
  assert.deepEqual(report, { ok: true, blocking: [], warnings: [] });
});

test("every finding has a known id, a Greek sentence and the right severity list", () => {
  const report = check(EXAMPLE, { wranglerConfig: ENGINE_WRANGLER });
  for (const item of report.blocking) assert.equal(item.severity, "blocking");
  for (const item of report.warnings) assert.equal(item.severity, "warning");
  for (const item of [...report.blocking, ...report.warnings]) {
    assert.ok((CHECK_IDS as readonly string[]).includes(item.id), item.id);
    assert.match(item.message, /[α-ω].*\.$/, item.message);
  }
});

test("the example document itself is refused: the example doctor's details and its demo mobile", () => {
  const report = check(EXAMPLE);
  assert.equal(report.ok, false);
  const details = findingOf(report, "example_details");
  // Each field by its editor label, the two languages of one field in one line (finding 9 of the test handover).
  for (const place of ["Όνομα ιατρείου (ΕΛ και EN)", "Όνομα ιατρού (ΕΛ και EN)", "Τηλέφωνο", "Email επικοινωνίας", "Οδός, αριθμός"]) {
    assert.ok(details.items.includes(place), place);
  }
  assert.ok(details.items.includes("Πολιτική απορρήτου → 1. Νομικό κείμενο → Κείμενο παραγράφου (ΕΛ και EN)"), "the legal text names the example practice");
  // UXF-39 (UX-001): the example's hero no longer stores a copy of the doctor's name, so the hero is not a place to fix.
  assert.ok(!details.items.includes("Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού (ΕΛ και EN)"));
  assert.ok(details.items.includes("Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Τίτλος στο Google (ΕΛ και EN)"));
  assert.ok(details.items.every((item) => !/(pages|practice|contact|identity)\.\w/.test(item)), "no technical path where a label exists");
  assert.deepEqual(findingOf(report, "placeholder_mobile").items, ["Κινητό τηλέφωνο"]);
  // Plan 39 task 2b: each place carries its path, for the dialog's «Μετάβαση».
  assert.deepEqual(findingOf(report, "placeholder_mobile").links, [{ label: "Κινητό τηλέφωνο", path: ["contact", "mobile"] }]);
  assert.deepEqual(details.links?.map((link) => link.label), details.items);
});

test("AUD-06-d-001: a centred hero's hidden kicker, portrait and portrait text are no place to fix; a split hero lists them again", () => {
  const hiddenPlaces = (site: unknown) =>
    findingOf(check(site), "example_details").links?.filter((link) => link.path.join(".").startsWith("pages.0.sections.0.props.portraitAlt") || link.path.join(".").startsWith("pages.0.sections.0.props.kicker")) ?? [];
  assert.deepEqual(hiddenPlaces(EXAMPLE), [], "the example's hero is centred");
  const split = copy(EXAMPLE) as Doc;
  split.pages[0].sections[0].props.layout = "split";
  assert.ok(hiddenPlaces(split).some((link) => link.path.join(".").startsWith("pages.0.sections.0.props.portraitAlt")));
});

test("the example doctor's name is found whatever its case or accents", () => {
  const site = cleanSite();
  site.site.footer.blurb.el = "ΙΑΤΡΕΙΟ ΠΑΠΑΔΟΠΟΥΛΟΣ, ουρολογικό ιατρείο.";
  const report = check(site);
  assert.deepEqual(ids(report.blocking), ["example_details"]);
  assert.deepEqual(findingOf(report, "example_details").items, ["Κείμενο υποσέλιδου (ΕΛ)"]);
});

test("the example doctor's other name forms and the example's links are found (finding 14)", () => {
  const site = cleanSite();
  site.site.footer.blurb.el = "Κλείστε ραντεβού με τον Δρ. Παπαδόπουλο.";
  site.site.footer.blurb.en = "Portrait of Dr. Papadopoulos.";
  site.pages[0].seo.description.el = "Το ιατρείο του Δρ. Ιωάννη Παπαδόπουλου.";
  site.contact.socials.instagram = "https://www.instagram.com/example_clinic";
  site.presence.doctoranytime = "https://www.doctoranytime.gr/giatros/example-papadopoulos";
  const details = findingOf(check(site), "example_details");
  assert.deepEqual(details.items, [
    "Σύνδεσμος Instagram",
    "Σύνδεσμος DoctorAnytime",
    "Κείμενο υποσέλιδου (ΕΛ και EN)",
    "Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Περιγραφή στο Google (ΕΛ)",
  ]);
  assert.match(details.message, /σύνδεσμοι/);
});

test("another doctor whose name only shares the example's first name is not flagged", () => {
  const site = cleanSite();
  site.site.footer.blurb.el = "Ο Δρ. Ιωάννης Νικολάου σας περιμένει.";
  assert.equal(check(site).ok, true);
});

test("the example's phone number is found however it is spaced", () => {
  const site = cleanSite();
  site.contact.phone = "+30 210 123 4567";
  assert.deepEqual(findingOf(check(site), "example_details").items, ["Τηλέφωνο"]);
});

test("a real practice that shares nothing with the example is not flagged", () => {
  const site = cleanSite();
  site.contact.phone = "+30 2410 555 123";
  site.contact.email = "info@nikolaou-iatreio.gr";
  assert.equal(check(site).ok, true);
});

test("the starter's «Γράψτε εδώ…» copy is a warning, located by page and service", () => {
  const starter = copy(starterContent(parseContent(EXAMPLE), "Ιατρείο Νικολάου", [STOCK_PHOTO]));
  const report = check(starter, { mediaPaths: [STOCK_PHOTO] });
  const placeholders = findingOf(report, "placeholder_text");
  assert.equal(placeholders.severity, "warning");
  assert.match(placeholders.message, /^Βρέθηκαν \d+ προσωρινά κείμενα του προτύπου/);
  assert.ok(placeholders.items.some((item) => item.startsWith("Αρχική → 1. ")));
  assert.ok(placeholders.items.some((item) => /^Υπηρεσία 1 «.*» → Όνομα \(ΕΛ/.test(item)), placeholders.items.join(" | "));
});

test("an English placeholder left behind a translated Greek text is still found", () => {
  const site = cleanSite();
  site.site.footer.blurb.en = "Service 1 — write the title here";
  assert.deepEqual(findingOf(check(site), "placeholder_text").items, ["Κείμενο υποσέλιδου (EN)"]);
  site.site.footer.blurb.en = "Write here what the patient should bring.";
  assert.deepEqual(findingOf(check(site), "placeholder_text").items, ["Κείμενο υποσέλιδου (EN)"]);
});

test("ordinary English with «write» and «here» in other sentences is not a placeholder", () => {
  const site = cleanSite();
  site.site.footer.blurb.en = "Find us here. Write to us any time.";
  assert.equal(check(site).ok, true);
});

test("REPLACE-AT-PROVISIONING in the content blocks", () => {
  const site = cleanSite();
  site.site.footer.blurb.en = `Code ${UNPROVISIONED_PLACEHOLDER}`;
  const finding = findingOf(check(site), "provisioning_placeholder");
  assert.deepEqual(finding.items, ["Κείμενο υποσέλιδου (EN)"]);
  assert.ok(finding.message.includes(UNPROVISIONED_PLACEHOLDER));
});

test("wrangler.jsonc: a setting still at the placeholder blocks; the retired /admin ones are left out first (plan 62)", () => {
  assert.equal(check(cleanSite(), { wranglerConfig: ENGINE_WRANGLER }).ok, true, "the engine's file has nothing to fill in");
  assert.equal(check(cleanSite(), { wranglerConfig: null }).ok, true, "no repository yet: nothing to check");
  // dr-deigmatias's file still has the Access AUD placeholder, which nothing reads any more.
  assert.match(DR_DEIGMATIAS_WRANGLER, new RegExp(`"CF_ACCESS_AUD": "${UNPROVISIONED_PLACEHOLDER}"`));
  assert.equal(check(cleanSite(), { wranglerConfig: DR_DEIGMATIAS_WRANGLER }).ok, true);
  const olderDraftKv = DR_DEIGMATIAS_WRANGLER.replace(/"id": "[0-9a-f]{32}"/, `"id": "${UNPROVISIONED_PLACEHOLDER}"`);
  assert.equal(check(cleanSite(), { wranglerConfig: olderDraftKv }).ok, true, "a retired drafts namespace is left out too");

  // A setting the site still uses blocks, named by its path; a comment that names the placeholder does not.
  const ownKv = patchedWrangler().replace(
    '"main": "src/worker/index.ts",',
    `"main": "src/worker/index.ts",\n  // ${UNPROVISIONED_PLACEHOLDER} in a comment\n  "kv_namespaces": [{ "binding": "CACHE", "id": "${UNPROVISIONED_PLACEHOLDER}" }],`,
  );
  assert.deepEqual(findingOf(check(cleanSite(), { wranglerConfig: ownKv }), "provisioning_placeholder").items, ["kv_namespaces[0].id"]);
  const unreadable = `{ "name": "x", ${UNPROVISIONED_PLACEHOLDER}`;
  assert.deepEqual(findingOf(check(cleanSite(), { wranglerConfig: unreadable }), "provisioning_placeholder").items, ["wrangler.jsonc"]);
});

test("media the document names but the folder does not hold blocks; present media passes", () => {
  const site = cleanSite();
  site.identity.logo = "content/media/logo.svg";
  const missing = findingOf(check(site), "missing_media");
  assert.deepEqual(missing.items, ["content/media/logo.svg"]);
  assert.match(missing.message, /^Λείπει 1 αρχείο πολυμέσων\./);
  assert.equal(check(site, { mediaPaths: new Set(["content/media/logo.svg", SHARE_CARD]) }).ok, true);
});

test("a contrast failure is a warning with the «Στυλ» panel's own lines and a «Μετάβαση» to the colours", () => {
  const site = cleanSite();
  site.theme.tokens = { "--foreground": { light: "#ffffff", dark: "#000000" } };
  const report = check(site);
  const contrast = findingOf(report, "contrast");
  assert.equal(contrast.severity, "warning");
  assert.equal(report.ok, true);
  assert.match(contrast.message, /δεν διαβάζ(εται|ονται) εύκολα/);
  assert.ok(contrast.items.every((item) => item.includes("--foreground")));
  assert.deepEqual(contrast.links, [{ label: "Στυλ → Χρώματα", path: ["theme", "tokens"] }]);
});

test("a font the build cannot load blocks with the «Στυλ» panel's own words; other font notes only warn (THEME-01/02/13)", () => {
  const site = cleanSite();
  site.theme.fonts.heading = { family: "Playfair Display", source: "google", url: null, fallback: "serif", weights: [300, 400, 700] };
  site.theme.fonts.body = { family: "Totally Unknown Font", source: "google", url: null, fallback: "sans-serif", weights: [] };
  const report = check(site);
  const fonts = findingOf(report, "fonts");
  assert.equal(fonts.severity, "blocking");
  assert.equal(fonts.clientData, false);
  assert.deepEqual(fonts.items, [
    "heading (Playfair Display): Η «Playfair Display» δεν έχει πάχος 300. Πατήστε «Διόρθωση πάχους».",
    "body (Totally Unknown Font): Η «Totally Unknown Font» δεν υπάρχει στις γραμματοσειρές Google. Διαλέξτε μία από τη λίστα.",
  ]);
  const notes = findingOf(report, "font_notes");
  assert.equal(notes.severity, "warning");
  assert.match(notes.items[0], /^heading \(Playfair Display\): .*ελληνικά/);
  // Still blocking in a test publish: the build would fail.
  assert.ok(ids(check(site, { test: true }).blocking).includes("fonts"));
  // A custom file must exist in the site.
  site.theme.fonts.heading = { family: "Mine", source: "custom", url: "content/media/fonts/mine.woff2", fallback: "serif", weights: [] };
  site.theme.fonts.body = { family: "Manrope", source: "google", url: null, fallback: "sans-serif", weights: [400] };
  assert.match(findingOf(check(site), "fonts").items[0], /δεν υπάρχει στον ιστότοπο/);
  assert.equal(ids(check(site, { mediaPaths: ["content/media/fonts/mine.woff2"] }).blocking).includes("fonts"), false);
});

test("Unageo, a font the engine carries, passes; a site whose engine predates it is refused until the upgrade (plan 40 F8)", () => {
  const site = cleanSite();
  site.theme.fonts.heading = { family: "Unageo", source: "google", url: null, fallback: "sans-serif", weights: [] };
  site.theme.fonts.body = { family: "Unageo", source: "google", url: null, fallback: "sans-serif", weights: [300, 700] };
  const fontIds = (report: PrePublishReport) => [...report.blocking, ...report.warnings].map((item) => item.id).filter((id) => id.startsWith("font"));
  assert.deepEqual(fontIds(check(site)), [], "known, with Greek, every weight: nothing to say");
  assert.deepEqual(fontIds(check(site, { engineMissingFonts: [] })), []);

  const older = findingOf(check(site, { engineMissingFonts: ["Unageo"] }), "fonts");
  assert.equal(older.severity, "blocking");
  assert.deepEqual(older.items, [
    "heading (Unageo): Η «Unageo» χρειάζεται νεότερη μηχανή. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.",
    "body (Unageo): Η «Unageo» χρειάζεται νεότερη μηχανή. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.",
  ]);
  // A site that does not use the font is never stopped by its engine's age.
  assert.equal(ids(check(cleanSite(), { engineMissingFonts: ["Unageo"] }).blocking).includes("fonts"), false);
});

test("a text style weight its font does not load is a font note, never a refusal (A24)", () => {
  const site = cleanSite();
  site.theme.textStyles.kicker = { fontRef: "body", weight: 500, sizeRem: { desktop: 0.75, tablet: 0.75, mobile: 0.75 } };
  site.theme.textStyles.extra = { fontRef: "body", weight: 900 };
  const report = check(site, { wranglerConfig: patchedWrangler() });
  assert.equal(report.ok, true);
  assert.deepEqual(findingOf(report, "font_notes").items, [
    "kicker: Η «Manrope» δεν φορτώνει πάχος 500 (φορτώνει 300, 400, 700), οπότε δείχνεται το 400. Πατήστε «Διόρθωση πάχους».",
  ], "a style the site does not read (extra) is not checked");
});

test("the example and the existing sites' fonts raise no font finding", () => {
  const report = check(EXAMPLE, { wranglerConfig: ENGINE_WRANGLER });
  const fontIds = [...report.blocking, ...report.warnings].map((item) => item.id).filter((id) => id === "fonts" || id === "font_notes");
  assert.deepEqual(fontIds, []);
});

test("a document that does not parse blocks, and the checks that need a parsed document are skipped", () => {
  const site = cleanSite();
  site.identity.noindex = "maybe";
  site.site.footer.blurb.el = "Γράψτε εδώ το σύνθημά σας";
  const report = check(site);
  assert.deepEqual(ids(report.blocking), ["content_invalid"]);
  // The place is the field's label in the editor, not its schema path (UXF-41, R-099).
  assert.deepEqual(findingOf(report, "content_invalid").items, ["Εκτός μηχανών αναζήτησης"]);
  assert.match(findingOf(report, "content_invalid").message, /στο πεδίο «Εκτός μηχανών αναζήτησης»\./);
  assert.deepEqual(ids(report.warnings), ["placeholder_text"]);
});

test("a key this engine does not know blocks, because the publish would drop it", () => {
  const site = cleanSite();
  site.futureFeature = { enabled: true };
  const dropped = findingOf(check(site), "dropped_keys");
  assert.deepEqual(dropped.items, ["futureFeature"]);
});

test("pages the site serves without a Greek SEO title or description get a warning, not a refusal; disabled pages do not", () => {
  const site = cleanSite();
  site.pages[0].seo = null;
  site.pages.push({ slug: "about", enabled: false, nav: null, sections: [{ type: "about-doctor", props: {} }] });
  const report = check(site);
  assert.equal(report.ok, true);
  assert.deepEqual(ids(report.warnings).filter((id) => id.startsWith("seo_")), ["seo_title", "seo_description"]);
  assert.deepEqual(findingOf(report, "seo_title").items, ["Αρχική"]);
  assert.match(findingOf(report, "seo_title").message, /^1 σελίδα δεν έχει δικό της τίτλο/);
  assert.deepEqual(findingOf(report, "seo_title").links, [
    { label: "Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Τίτλος στο Google (ΕΛ)", path: ["pages", 0, "seo", "title", "el"] },
  ]);
  // The title row and the description row of one page read differently (AUD-01-j-004).
  assert.deepEqual(findingOf(report, "seo_description").links, [
    { label: "Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Περιγραφή στο Google (ΕΛ)", path: ["pages", 0, "seo", "description", "el"] },
  ]);

  site.pages[0].seo = { title: { el: "Τίτλος", en: "" }, description: { el: "  ", en: "Only English" }, ogImage: null };
  assert.deepEqual(ids(check(site).warnings).filter((id) => id.startsWith("seo_")), ["seo_description"]);
});

test("sample entries block only once the site is indexable (the build refuses them then)", () => {
  const site = cleanSite();
  site.pages[0].sections.push({
    type: "reviews",
    props: { testimonials: [{ quote: { el: "Ωραία", en: "Nice" }, author: "Α.", sample: true }] },
  });
  assert.ok(!ids(check(site).blocking).includes("sample_content"), "noindex: samples are fine on a demo");

  site.identity.noindex = false;
  const sample = findingOf(check(site, { domain: "nikolaou.gr" }), "sample_content");
  // `reviews` is no section type the editor offers, so the place is named by its type.
  assert.deepEqual(sample.items, ["Αρχική → 2. reviews → props.testimonials, αρ. 1"]);
});

test("an indexable site with no domain of its own is a warning, not a refusal", () => {
  const site = cleanSite();
  site.identity.noindex = false;
  const report = check(site);
  assert.equal(report.ok, true);
  assert.deepEqual(ids(report.warnings), ["indexable_without_domain"]);
  assert.deepEqual(check(site, { domain: "nikolaou.gr" }).warnings, []);
});

test("a site with no share image gets a warning; a home card or a raster logo silences it", () => {
  const site = cleanSite();
  site.pages[0].seo.ogImage = null;
  const report = check(site);
  assert.equal(report.ok, true);
  assert.deepEqual(ids(report.warnings), ["share_image_missing"]);
  assert.match(findingOf(report, "share_image_missing").message, /εικόνα κοινοποίησης/);
  site.identity.logo = SHARE_CARD;
  assert.deepEqual(check(site).warnings, []);
});

test("A21: a site with its own domain that is still hidden from search engines says so on a normal publish", () => {
  const site = cleanSite(); // a new site starts hidden (startHidden)
  assert.equal(site.identity.noindex, true);
  assert.deepEqual(check(site).warnings, [], "hidden before a domain is connected is the normal state: nothing is said");

  const report = check(site, { domain: "nikolaou.gr" });
  assert.equal(report.ok, true, "a warning, never a refusal");
  assert.deepEqual(ids(report.warnings), ["hidden_from_search"]);
  const item = findingOf(report, "hidden_from_search");
  assert.equal(item.severity, "warning");
  assert.equal(item.clientData, false);
  assert.match(item.message, /^Ο ιστότοπος έχει δικό του τομέα αλλά είναι ακόμη κρυφός από τις μηχανές αναζήτησης/);
  assert.match(item.message, /«Εκτός μηχανών αναζήτησης»/, "it names the switch the editor shows");
  // UXF2-B8-C B8-20: the switch is neuter and has one verb pair, the field's own (ενεργό / απενεργοποιήστε).
  assert.match(item.message, /ενεργό το «Εκτός/);
  assert.doesNotMatch(item.message, /ενεργή η/);
  assert.match(item.message, /απενεργοποιήστε το·/);
  assert.deepEqual(item.links?.map((link) => link.path), [["identity", "noindex"]], "and where it is");
  assert.deepEqual(item.items, item.links?.map((link) => link.label));

  // Launched (visible) says nothing of it; a test publish needs the site hidden and says so itself.
  const open = cleanSite();
  open.identity.noindex = false;
  assert.deepEqual(check(open, { domain: "nikolaou.gr" }).warnings, []);
  assert.ok(!ids(check(site, { domain: "nikolaou.gr", test: true }).warnings).includes("hidden_from_search"));
});

test("SEO-06: a connected domain that the pages would not name (Τομέας still on workers.dev) is a warning naming the field; silent when it agrees, or with no domain", () => {
  const WORKERS_DEV = "dr-dokimi.gsotiro.workers.dev";
  const mismatch = (content: unknown, overrides: Partial<PrePublishInput>) => check(content, overrides).warnings.filter((item) => item.id === "canonical_host_mismatch");

  const site = cleanSite();
  site.identity.domain = WORKERS_DEV;
  assert.deepEqual(mismatch(site, {}), [], "no connected domain: the workers.dev address is the site's address");
  assert.deepEqual(mismatch(site, { domain: null }), []);

  const [finding] = mismatch(site, { domain: "nikolaou.gr" });
  assert.ok(finding, "the connected domain is not the address the pages name");
  assert.equal(finding.severity, "warning");
  assert.equal(finding.clientData, false);
  assert.ok(finding.message.includes("nikolaou.gr") && finding.message.includes(WORKERS_DEV));
  // UXF2-B8-C B8-18: Google is neuter (the search engine), as in every other text.
  assert.match(finding.message, /το Google θα το θεωρήσει κύρια διεύθυνση/);
  assert.doesNotMatch(finding.message, /η Google/);
  assert.match(finding.message, /«Τομέας»/, "it names the field to change");
  assert.deepEqual(finding.links?.map((link) => link.path), [["identity", "domain"]], "and where it is");
  assert.equal(check(site, { domain: "nikolaou.gr" }).ok, true, "a warning, never a refusal");

  const agreeing = cleanSite();
  agreeing.identity.domain = "nikolaou.gr";
  assert.deepEqual(mismatch(agreeing, { domain: "nikolaou.gr" }), []);
  assert.deepEqual(mismatch(agreeing, { domain: " Nikolaou.GR " }), [], "case and padding are no difference");
  const www = cleanSite();
  www.identity.domain = "www.nikolaou.gr";
  assert.equal(mismatch(www, { domain: "nikolaou.gr" }).length, 1, "www is another address than the apex it redirects to");

  // A site made in the editor builds with the address the editor gives it (RESTORIA_PUBLIC_ORIGIN), over the field.
  assert.deepEqual(mismatch(site, { domain: "nikolaou.gr", publicOrigin: "https://nikolaou.gr" }), []);
  assert.equal(mismatch(site, { domain: "nikolaou.gr", publicOrigin: `https://${WORKERS_DEV}` }).length, 1);
  // Nothing to compare: no field, and no origin from the editor.
  const empty = cleanSite();
  empty.identity.domain = "";
  assert.deepEqual(mismatch(empty, { domain: "nikolaou.gr" }), []);
});

test("A22: redirects the host drops are a warning that names each, never a refusal", () => {
  const site = cleanSite();
  assert.deepEqual(check(site).warnings, [], "a list within the limits says nothing");

  site.redirects = [
    { from: "/el/palia", to: "/el", permanent: true },
    { from: "/a/*/*", to: "/el", permanent: true },
    { from: "/:x/:x", to: "/el", permanent: true },
    { from: "/long", to: `/${"y".repeat(1000)}`, permanent: true },
    ...Array.from({ length: 2000 }, (_, number) => ({ from: `/old/${number}`, to: "/el", permanent: true })),
  ];
  const report = check(site);
  assert.equal(report.ok, true, "it never stops a publish");
  assert.deepEqual(ids(report.warnings), ["redirects_ignored"]);
  const item = findingOf(report, "redirects_ignored");
  assert.equal(item.severity, "warning");
  assert.equal(item.clientData, false);
  assert.match(item.message, /^\d+ ανακατευθύνσεις δεν θα λειτουργήσουν στον δημοσιευμένο ιστότοπο· ο διακομιστής τις αγνοεί\. Δείτε τη λίστα στις «Ρυθμίσεις ιστότοπου» → «Για προχωρημένους»\.$/);
  // The two bad paths, the long line, and the last two plain rules: with the automatic rule for / and `/el/palia`,
  // 1998 of the 2000 generated ones fit.
  assert.match(item.message, /^5 ανακατευθύνσεις/);
  assert.deepEqual(item.items, [
    "Ανακατεύθυνση 2: περισσότερα από ένα «*»",
    "Ανακατεύθυνση 3: το ίδιο «:όνομα» δύο φορές",
    "Ανακατεύθυνση 4: πολύ μεγάλες διαδρομές",
    "Ανακατεύθυνση 2003: πάνω από το όριο των απλών ανακατευθύνσεων",
    "Ανακατεύθυνση 2004: πάνω από το όριο των απλών ανακατευθύνσεων",
  ]);

  site.redirects = [{ from: "/a/*/*", to: "/el", permanent: true }];
  assert.match(findingOf(check(site), "redirects_ignored").message, /^1 ανακατεύθυνση δεν θα λειτουργήσει στον δημοσιευμένο ιστότοπο/);
  // A test publish keeps it a warning too.
  assert.deepEqual(ids(check(site, { test: true }).warnings).filter((id) => id === "redirects_ignored"), ["redirects_ignored"]);
});

test("the content gaps audit-content counts are warnings", () => {
  const site = cleanSite();
  site.site.footer.blurb = { el: "", en: "" };
  site.site.notFound.title = { el: "", en: "" };
  site.pages[0].nav.label = { el: " ", en: "Home" };
  site.practice.services = [
    { slug: "symvouli", name: { el: "Συμβουλή", en: "Advice" }, description: { el: "Σύντομα.", en: "Short." } },
    { slug: "exetasi", name: { el: "Εξέταση", en: "Exam" }, description: { el: "Σύντομα.", en: "Short." } },
  ];
  const report = check(site);
  assert.equal(report.ok, true);
  assert.deepEqual(ids(report.warnings), [
    "services_without_photo",
    "services_without_text",
    "footer_blurb_empty",
    "not_found_empty",
    "nav_label_empty",
  ]);
  assert.deepEqual(findingOf(report, "services_without_photo").items, ["Συμβουλή", "Εξέταση"]);
  assert.match(findingOf(report, "services_without_photo").message, /^2 υπηρεσίες δεν έχουν φωτογραφία, οπότε οι σελίδες τους/);
  assert.deepEqual(findingOf(report, "not_found_empty").items, [fieldLabelForPath(["site", "notFound", "title"])]);
  assert.deepEqual(findingOf(report, "nav_label_empty").items, ["Αρχική"]);
});

/** A site with no way to reach the office: no phone, e-mail, address or booking button, and no contact page (AUD-10-d-001). */
function siteWithoutContact(): Doc {
  const site = cleanSite();
  site.contact.phone = "";
  return site;
}

test("a site with no phone, e-mail, address, booking or contact page warns contact_missing, with Μετάβαση to the phone (AUD-10-d-001)", () => {
  const report = check(siteWithoutContact());
  assert.equal(report.ok, true);
  assert.deepEqual(ids(report.warnings), ["contact_missing"]);
  const found = findingOf(report, "contact_missing");
  assert.equal(found.clientData, true);
  assert.deepEqual(found.items, [fieldLabelForPath(["contact", "phone"])]);
});

test("a phone, an e-mail, an address or a contact page alone is enough: no contact_missing (AUD-10-d-001)", () => {
  const phone = siteWithoutContact();
  phone.contact.phone = "210 1234567";
  const email = siteWithoutContact();
  email.contact.email = "office@example.gr";
  const address = siteWithoutContact();
  address.contact.address.street = "Οδός 1";
  const contactPage = siteWithoutContact();
  contactPage.pages.push({ ...copy(contactPage.pages[0]), slug: "contact" });
  for (const site of [phone, email, address, contactPage]) {
    assert.ok(!ids(check(site).warnings).includes("contact_missing"));
  }
});

/** `count` Greek words, for the thin-page warning. */
const words = (count: number) => Array.from({ length: count }, () => "λέξη").join(" ");

test("a service page under 150 words is a client-data warning; one with no text of its own is listed only as such", () => {
  const site = cleanSite();
  const card = { el: "Σύντομα.", en: "Short." }; // 1 word
  site.practice.services = [
    { slug: "lepti", name: { el: "Λεπτή", en: "Thin" }, description: card, image: STOCK_PHOTO, body: { el: words(100), en: "" } },
    { slug: "pliris", name: { el: "Πλήρης", en: "Full" }, description: card, image: STOCK_PHOTO, body: { el: words(149), en: "" } },
    { slug: "keni", name: { el: "Κενή", en: "Empty" }, description: card, image: STOCK_PHOTO },
    {
      slug: "enotites",
      name: { el: "Ενότητες", en: "Parts" },
      description: card,
      image: STOCK_PHOTO,
      sections: [{ heading: { el: "Πώς γίνεται", en: "" }, text: { el: words(20), en: "" } }],
      faq: [{ q: { el: "Πονάει;", en: "" }, a: { el: "Όχι.", en: "" } }],
    },
  ];
  const report = check(site, { mediaPaths: [STOCK_PHOTO, SHARE_CARD] });
  assert.equal(report.ok, true, "a warning, never a block");
  assert.deepEqual(ids(report.warnings), ["services_without_text", "services_short_text"]);
  assert.deepEqual(findingOf(report, "services_without_text").items, ["Κενή"]);
  const thin = findingOf(report, "services_short_text");
  assert.deepEqual(thin.items, ["Λεπτή", "Ενότητες"], "149 words plus the 1-word card reach 150; titled parts count as own text");
  assert.equal(thin.clientData, true);
  assert.match(thin.message, /^2 υπηρεσίες έχουν λιγότερες από 150 λέξεις/);
  const testRun = check(site, { mediaPaths: [STOCK_PHOTO, SHARE_CARD], test: true });
  assert.equal(testRun.ok, true, "a test publish is unaffected");
  assert.equal(findingOf(testRun, "services_short_text").severity, "warning");
});

test("a finding lists each location once and at most MAX_ITEMS of them", () => {
  const site = cleanSite();
  site.practice.services = Array.from({ length: 60 }, (_, index) => ({
    slug: `ypiresia-${index + 1}`,
    name: { el: "Γράψτε εδώ τον τίτλο", en: "Write the title here" },
    description: { el: "Σύντομα.", en: "Short." },
  }));
  const placeholders = findingOf(check(site), "placeholder_text");
  assert.equal(placeholders.items.length, MAX_ITEMS);
  assert.equal(new Set(placeholders.items).size, MAX_ITEMS);
  assert.match(placeholders.message, /^Βρέθηκαν 120 προσωρινά κείμενα/);
});

// ---------------------------------------------------------------------------------------------------------
// «Δοκιμαστική δημοσίευση»

/** The client-data decision per check, pinned: changing it is a decision, not a refactor. */
const EXPECTED_CLIENT_DATA: readonly CheckId[] = [
  "placeholder_text",
  "example_details",
  "example_leftovers",
  "placeholder_mobile",
  "seo_title",
  "seo_description",
  "newsletter_unconfigured",
  "share_image_missing",
  "services_without_photo",
  "services_without_text",
  "services_short_text",
  "footer_blurb_empty",
  "contact_missing",
  "not_found_empty",
  "nav_label_empty",
];

/** The contact form the site keeps (`forms[]`) shown by a section on its first page, as the contact page of a starter does. */
function placeContactForm(site: Doc): void {
  assert.ok(site.forms.some((form: { id: string }) => form.id === "contact"), "the site keeps its contact form");
  site.pages[0].sections.push({ type: "contact-form", props: { formId: "contact" } });
}

test("form delivery on with no Turnstile site key is a warning that links to the switch; with the key, or delivery off, nothing is said (ENGINE-05)", () => {
  const site = cleanSite();
  placeContactForm(site);
  assert.ok(!ids(check(site, { wranglerConfig: patchedWrangler() }).warnings).includes("forms_without_turnstile"), "delivery off");

  site.integrations.formDelivery = { enabled: true };
  const report = check(site, { wranglerConfig: patchedWrangler() });
  assert.equal(report.ok, true, "a warning, never a block");
  const item = findingOf(report, "forms_without_turnstile");
  assert.equal(item.severity, "warning");
  assert.match(item.message, /«Αποστολή φορμών».*«Κλειδί Brevo…»/);
  assert.deepEqual(item.links?.map((link) => link.path), [["integrations", "formDelivery", "enabled"]]);

  site.integrations.turnstile = { siteKey: "0x4AAAAAAATestOnlySiteKey00" };
  assert.deepEqual(check(site, { wranglerConfig: patchedWrangler() }), { ok: true, blocking: [], warnings: [] });
});

test("a newsletter form with no Brevo list or template is a warning; none shown, nothing said", () => {
  assert.ok(!ids(check(cleanSite(), { wranglerConfig: patchedWrangler() }).blocking).includes("newsletter_unconfigured"));

  const footerOn = cleanSite();
  footerOn.site.footer.newsletter = { enabled: true, title: { el: "Ενημερωτικό", en: "Newsletter" }, body: { el: "", en: "" } };
  const report = check(footerOn, { wranglerConfig: patchedWrangler() });
  assert.equal(report.ok, true);
  const item = findingOf(report, "newsletter_unconfigured");
  assert.equal(item.severity, "warning");
  assert.equal(item.clientData, true);
  assert.match(item.message, /«Λίστα παραληπτών ενημερωτικού», «Πρότυπο email» και «Τομέας»/, "a blank site has no domain yet either");

  footerOn.identity.domain = "iatreio-nikolaou.gr";
  assert.match(findingOf(check(footerOn, { wranglerConfig: patchedWrangler() }), "newsletter_unconfigured").message, /δεν έχουν οριστεί «Λίστα παραληπτών ενημερωτικού» και «Πρότυπο email»,/);
  footerOn.integrations.brevo = { listId: 12, doiTemplateId: 3 };
  // Brevo set but no Turnstile site key (plan 45, B-09): a warning that names «Κλειδί Brevo…», never a block.
  const unguarded = check(footerOn, { wranglerConfig: patchedWrangler() });
  assert.equal(unguarded.ok, true);
  assert.deepEqual(ids(unguarded.warnings), ["newsletter_without_turnstile"]);
  assert.match(findingOf(unguarded, "newsletter_without_turnstile").message, /«Κλειδί Brevo…»/);
  footerOn.integrations.turnstile = { siteKey: "0x4AAAAAAATestOnlySiteKey00" };
  assert.deepEqual(check(footerOn, { wranglerConfig: patchedWrangler() }), { ok: true, blocking: [], warnings: [] });

  const switchedOff = cleanSite();
  switchedOff.site.footer.newsletter = { enabled: false, title: { el: "Ενημερωτικό", en: "Newsletter" }, body: { el: "", en: "" } };
  assert.equal(check(switchedOff, { wranglerConfig: patchedWrangler() }).ok, true);
});

test("each check is client data or integrity, by one list", () => {
  assert.deepEqual([...CLIENT_DATA_CHECKS].sort(), [...EXPECTED_CLIENT_DATA].sort());
  const report = check(EXAMPLE, { wranglerConfig: ENGINE_WRANGLER });
  for (const item of [...report.blocking, ...report.warnings]) assert.equal(item.clientData, CLIENT_DATA_CHECKS.has(item.id), item.id);
});

test("a test publish turns exactly the client-data findings into warnings; integrity findings still block", () => {
  // A working copy whose name was never filled in: an integrity finding.
  const unfilled = ENGINE_WRANGLER.replace('"name": "restoria"', `"name": "${UNPROVISIONED_PLACEHOLDER}"`);
  const normal = check(EXAMPLE, { wranglerConfig: unfilled });
  const testRun = check(EXAMPLE, { wranglerConfig: unfilled, test: true });
  const clientBlocking = ids(normal.blocking).filter((id) => CLIENT_DATA_CHECKS.has(id));
  const integrity = ids(normal.blocking).filter((id) => !CLIENT_DATA_CHECKS.has(id));
  assert.deepEqual(clientBlocking, ["example_details", "placeholder_mobile"]);
  assert.deepEqual(integrity, ["missing_media", "provisioning_placeholder"]);
  assert.deepEqual(ids(testRun.blocking), integrity);
  for (const id of clientBlocking) assert.equal(findingOf(testRun, id).severity, "warning", id);
  assert.equal(findingOf(testRun, "example_details").message, findingOf(normal, "example_details").message, "the same sentence, only a warning");
});

test("a test publish of the example with its media and a set-up working copy goes ahead, with warnings", () => {
  // Every media file the example names, as a site made from it holds them.
  const media = collectMediaRefs(EXAMPLE);
  const report = check(EXAMPLE, { mediaPaths: media, wranglerConfig: patchedWrangler(), test: true });
  assert.equal(report.ok, true);
  assert.ok(ids(report.warnings).includes("example_details"));
  assert.equal(check(EXAMPLE, { mediaPaths: media, wranglerConfig: patchedWrangler() }).ok, false, "a normal publish still refuses it");
});

test("integrity checks block a test publish too: parse, dropped keys, missing media, an empty home", () => {
  const broken = cleanSite();
  broken.identity.noindex = "maybe";
  assert.deepEqual(ids(check(broken, { test: true }).blocking), ["content_invalid"]);

  const unknownKey = cleanSite();
  unknownKey.futureFeature = true;
  assert.ok(ids(check(unknownKey, { test: true }).blocking).includes("dropped_keys"));

  const media = cleanSite();
  media.identity.logo = "content/media/logo.svg";
  assert.ok(ids(check(media, { test: true }).blocking).includes("missing_media"));

  const emptyHome = cleanSite();
  emptyHome.pages[0].sections = [];
  assert.ok(ids(check(emptyHome, { test: true }).blocking).includes("home_empty"));
});

test("a test publish of an indexable site is refused with its own sentence", () => {
  const site = cleanSite();
  site.identity.noindex = false;
  const report = check(site, { domain: "nikolaou.gr", test: true });
  assert.deepEqual(ids(report.blocking), ["test_indexable"]);
  assert.equal(findingOf(report, "test_indexable").message, TEST_INDEXABLE_SENTENCE);
  assert.equal(findingOf(report, "test_indexable").clientData, false);
  assert.equal(check(site, { domain: "nikolaou.gr" }).ok, true, "a normal publish of it is fine");
});

test("a test publish lists the services that get a test image; a normal one never does", () => {
  const site = cleanSite();
  site.practice.services = [
    { slug: "symvouli", name: { el: "Συμβουλή", en: "Advice" }, description: { el: "Σύντομα.", en: "Short." } },
    { slug: "exetasi", name: { el: "Εξέταση", en: "Exam" }, description: { el: "Σύντομα.", en: "Short." }, image: "content/media/exetasi.jpg" },
  ];
  const report = check(site, { mediaPaths: ["content/media/exetasi.jpg"], test: true });
  assert.equal(findingOf(report, "test_images").message, "Δοκιμαστικές εικόνες σε 1 θέση: υπηρεσία «symvouli».");
  assert.ok(!ids(check(site, { mediaPaths: ["content/media/exetasi.jpg"] }).warnings).includes("test_images"));
  assert.ok(!ids(check(cleanSite(), { test: true }).warnings).includes("test_images"), "nothing missing: no line");
});

test("the checks leave their input unchanged", () => {
  const site = cleanSite();
  site.identity.logo = "content/media/logo.svg";
  const before = copy(site);
  check(site, { wranglerConfig: ENGINE_WRANGLER });
  assert.deepEqual(site, before);
});

test("a «Σύνθεση» part whose stored colours no longer read is a warning, named with its section (sale audit D5)", () => {
  const site = cleanSite();
  const band = { id: "band", kind: "box", style: { background: "subtle" }, children: [{ id: "note", kind: "text", props: { text: { el: "Σημείωση", en: "Note" } }, style: { textColor: "muted" } }] };
  site.pages[0].sections.push({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children: [band] } } });
  assert.ok(!ids(check(site).blocking).includes("parts_contrast"), "the base palette reads");
  site.theme.tokens["--muted"] = { light: "#777777", dark: "#777777" };
  const found = findingOf(check(site), "parts_contrast");
  assert.equal(found.severity, "warning");
  assert.match(found.items.join(), /→ Κείμενο/);
  assert.ok(found.links?.[0].path.includes("sections"), "«Μετάβαση» goes to the section");
});

test("an unfinished «Σύνθεση» is only a warning: the site leaves it out (sale audit D1)", () => {
  const site = cleanSite();
  const image = { id: "photo", kind: "image", props: { src: SHARE_CARD, alt: { el: "Ιατρείο", en: "" } } };
  site.pages[0].sections.push({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children: [image] } } });
  const report = check(site);
  const found = findingOf(report, "parts_unfinished");
  assert.equal(found.severity, "warning");
  assert.match(found.items.join(), /→ Εικόνα/);
  site.identity.englishEnabled = false;
  assert.ok(![...check(site).warnings, ...check(site).blocking].some((item) => item.id === "parts_unfinished"), "a Greek-only site needs no English");
});

/** The starter has only a home page: this adds the doctor's page «about», enabled, with no SEO texts yet. */
function withAboutPage(site: Doc): Doc {
  const about = { slug: "about", enabled: true, nav: null, sections: [{ type: "about-doctor", props: {} }], seo: null };
  site.pages.push(about);
  return about;
}

test("a search title that is over 60 characters with the site name added is only a warning (sale audit C3)", () => {
  const site = cleanSite();
  const suffixLength = " | ".length + [...site.identity.name.el].length;
  const about = withAboutPage(site);
  about.seo = { title: { el: "α".repeat(60 - suffixLength), en: "" }, description: { el: "Περιγραφή.", en: "" }, ogImage: null };
  assert.ok(!ids(check(site).warnings).includes("seo_title_long"), "exactly 60 with the name still fits");

  about.seo.title.el = "α".repeat(61 - suffixLength);
  const report = check(site);
  const found = findingOf(report, "seo_title_long");
  assert.equal(found.severity, "warning");
  assert.ok(report.ok, "a long title never stops a publish");
  assert.match(found.items.join(), /Τίτλος στο Google/);
  assert.deepEqual(found.links?.[0].path, ["pages", site.pages.indexOf(about), "seo", "title", "el"]);

  // The home page's title stands alone, with no site name after it.
  site.pages[0].seo.title.el = "α".repeat(60);
  about.seo.title.el = "α";
  assert.ok(!ids(check(site).warnings).includes("seo_title_long"));
  site.pages[0].seo.title.el = "α".repeat(61);
  assert.ok(ids(check(site).warnings).includes("seo_title_long"));
});

test("a service page title is counted with the site name too (sale audit C3)", () => {
  const site = cleanSite();
  const suffixLength = " | ".length + [...site.identity.name.el].length;
  site.practice.services = [{ slug: "long-title", name: { el: "Συμβουλή", en: "Advice" }, description: { el: "Σύντομα.", en: "Short." }, seo: { title: { el: "β".repeat(61 - suffixLength), en: "" }, description: null } }];
  const found = findingOf(check(site), "seo_title_long");
  assert.deepEqual(found.links?.[0].path, ["practice", "services", 0, "seo", "title", "el"]);
  assert.match(found.items.join(), /Υπηρεσία 1/);
  site.practice.services[0].seo.title.el = "β".repeat(60 - suffixLength);
  assert.ok(!ids(check(site).warnings).includes("seo_title_long"));
});

/** An intro video section with one file, with the caption files `captions` (language and path) given. */
function introVideo(captions: { locale: string; src: string }[]) {
  return { type: "intro-video", props: { sources: [{ src: "/images/video/intro-720.mp4", type: "video/mp4", width: 720 }], captions } };
}

test("an intro video with no caption file in a language the site shows is a warning with «Μετάβαση» (sale audit C5)", () => {
  const site = cleanSite();
  site.pages[0].sections.push(introVideo([]));
  const report = check(site);
  const found = findingOf(report, "video_no_captions");
  assert.equal(found.severity, "warning");
  assert.ok(report.ok, "missing captions never stop a publish");
  assert.match(found.items.join(), /Βίντεο εισαγωγής → Υπότιτλοι/);
  assert.deepEqual(found.links?.[0].path, ["pages", 0, "sections", site.pages[0].sections.length - 1, "props", "captions"]);

  site.pages[0].sections.pop();
  site.pages[0].sections.push(introVideo([{ locale: "el", src: "/images/video/intro.el.vtt" }]));
  assert.ok(ids(check(site).warnings).includes("video_no_captions"), "Greek captions leave the English page without");
  site.identity.englishEnabled = false;
  assert.ok(!ids(check(site).warnings).includes("video_no_captions"), "a Greek-only site needs only Greek");
  site.identity.englishEnabled = true;
  site.pages[0].sections.pop();
  site.pages[0].sections.push(introVideo([{ locale: "el", src: "/images/video/intro.el.vtt" }, { locale: "en", src: "/images/video/intro.en.vtt" }]));
  assert.ok(!ids(check(site).warnings).includes("video_no_captions"), "a caption file for each language passes");
});

test("an intro video with no usable file, or on a page the site leaves out, is not named (sale audit C5)", () => {
  const site = cleanSite();
  site.pages[0].sections.push({ type: "intro-video", props: { sources: [], captions: [] } });
  assert.ok(!ids(check(site).warnings).includes("video_no_captions"), "the section draws nothing without a file");
  site.pages[0].sections.pop();
  const about = withAboutPage(site);
  about.sections.push(introVideo([]));
  about.enabled = false;
  assert.ok(!ids(check(site).warnings).includes("video_no_captions"), "a disabled page shows no video");
});

test("a hidden intro video is not named, and shows again when it is un-hidden (plan 71)", () => {
  const site = cleanSite();
  const hidden = { ...introVideo([]), hidden: true };
  site.pages[0].sections.push(hidden);
  assert.ok(!ids(check(site).warnings).includes("video_no_captions"), "a hidden section is not on the site");
  hidden.hidden = false;
  assert.ok(ids(check(site).warnings).includes("video_no_captions"));
});

test("a «Σύνθεση» video file with no captions is named; an embed or a captioned file is not (sale audit C5)", () => {
  const site = cleanSite();
  const video = { id: "film", kind: "video", props: { url: "content/media/intro.mp4" } };
  const embed = { id: "tube", kind: "video", props: { url: "https://www.youtube.com/watch?v=abc" } };
  site.pages[0].sections.push({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children: [video, embed] } } });
  const mediaPaths = [SHARE_CARD, "content/media/intro.mp4", "content/media/intro.vtt"];
  const found = findingOf(check(site, { mediaPaths }), "video_no_captions");
  assert.match(found.items.join(), /Σύνθεση → Βίντεο/);
  video.props = { url: "content/media/intro.mp4", captions: "content/media/intro.vtt" } as typeof video.props;
  assert.ok(!ids(check(site, { mediaPaths }).warnings).includes("video_no_captions"));
});

test("a «Σύνθεση» video file inside a hidden section is not named (plan 71)", () => {
  const site = cleanSite();
  const video = { id: "film", kind: "video", props: { url: "content/media/intro.mp4" } };
  const section = { type: "parts", hidden: true, props: { partsVersion: 1, root: { id: "root", kind: "box", children: [video] } } };
  site.pages[0].sections.push(section);
  const mediaPaths = [SHARE_CARD, "content/media/intro.mp4"];
  assert.ok(!ids(check(site, { mediaPaths }).warnings).includes("video_no_captions"));
  section.hidden = false;
  assert.ok(ids(check(site, { mediaPaths }).warnings).includes("video_no_captions"));
});

test("a machine translation nobody has checked stops the publish, with «Μετάβαση» to its field, until it is checked (p27-04, UXF3-A)", () => {
  const site = cleanSite();
  site.site.footer.blurb = { el: "Παθολογικό ιατρείο στη Λάρισα.", en: "Pathology clinic in Larissa." };
  site.translationReview = [{ el: "Παθολογικό ιατρείο στη Λάρισα.", en: "Pathology clinic in Larissa." }];
  const report = check(site);
  assert.equal(report.ok, false);
  const item = findingOf(report, "translation_review");
  assert.equal(item.severity, "blocking");
  assert.deepEqual(item.items, ["Κείμενο υποσέλιδου (EN)"]);
  assert.deepEqual(item.links, [{ label: "Κείμενο υποσέλιδου (EN)", path: ["site", "footer", "blurb", "en"] }]);

  // Edited by hand: the mark matches no field any more, so nothing waits.
  site.site.footer.blurb.en = "Internal medicine in Larissa.";
  assert.equal(ids(check(site).blocking).includes("translation_review"), false);
});

// ---------------------------------------------------------------------------------------------------------
// Plan 62 H2: what stops a publish and what only warns

/** The policy, pinned: only these stop a publish. Changing the list is a decision, not a refactor. */
const EXPECTED_BLOCKING: readonly CheckId[] = [
  "content_invalid",
  "dropped_keys",
  "fonts",
  "missing_media",
  "provisioning_placeholder",
  "example_details",
  "example_leftovers",
  "placeholder_mobile",
  "sample_content",
  "home_empty",
  "test_indexable",
  "translation_review",
  "image_frame_engine_too_old",
  "animation_engine_too_old",
];

test("the policy table: exactly the build-breaking and example-fact checks block, every other check warns", () => {
  const blocking = CHECK_IDS.filter((id) => CHECK_SEVERITY[id] === "blocking");
  assert.deepEqual([...blocking].sort(), [...EXPECTED_BLOCKING].sort());
  assert.deepEqual(Object.keys(CHECK_SEVERITY).sort(), [...CHECK_IDS].sort(), "one entry per check");
  for (const id of ["contrast", "parts_contrast", "placeholder_text", "seo_title", "seo_description", "newsletter_unconfigured"] as const) {
    assert.equal(CHECK_SEVERITY[id], "warning", id);
  }
});

test("every finding a normal publish makes has the severity of its table entry", () => {
  const documents: unknown[] = [EXAMPLE, copy(cleanSite())];
  const broken = cleanSite();
  broken.identity.noindex = "maybe";
  broken.futureFeature = true;
  documents.push(broken);
  const hidden = cleanSite();
  hidden.pages[0].sections = [];
  hidden.theme.tokens = { "--foreground": { light: "#ffffff", dark: "#000000" } };
  documents.push(hidden);
  for (const document of documents) {
    const report = check(document, { wranglerConfig: ENGINE_WRANGLER });
    for (const item of [...report.blocking, ...report.warnings]) assert.equal(item.severity, CHECK_SEVERITY[item.id], item.id);
  }
});

test("a home page with no visible section blocks, with «Μετάβαση» to the page; a hidden section counts as none", () => {
  const empty = cleanSite();
  empty.pages[0].sections = [];
  const report = check(empty);
  assert.equal(report.ok, false);
  const home = findingOf(report, "home_empty");
  assert.equal(home.severity, "blocking");
  assert.deepEqual(home.items, ["Αρχική"]);
  assert.deepEqual(home.links, [{ label: "Αρχική", path: ["pages", 0, "sections"] }]);

  const hiddenOnly = cleanSite();
  for (const section of hiddenOnly.pages[0].sections) section.hidden = true;
  assert.ok(ids(check(hiddenOnly).blocking).includes("home_empty"));

  const withSection = cleanSite();
  assert.ok(!ids(check(withSection).blocking).includes("home_empty"));
  const otherPageEmpty = cleanSite();
  otherPageEmpty.pages.push({ slug: "about", nav: null, sections: [] });
  assert.ok(!ids(check(otherPageEmpty).blocking).includes("home_empty"), "only the home page is required");
});

/** A site that still holds the example's rating, reviews and services, without the example's web addresses. */
function siteWithExampleFigures(): Doc {
  const site = cleanSite();
  site.rating = copy((EXAMPLE as Doc).rating);
  for (const review of site.rating.featuredReviews) {
    review.sourceUrl = "";
    review.source = null;
  }
  // The services' own search texts name the example doctor too: only the services themselves are under test.
  site.practice.services = copy((EXAMPLE as Doc).practice.services).map((service: Doc) => ({ ...service, seo: undefined }));
  return site;
}

test("the example's rating, featured reviews and services block, each named by its place", () => {
  const report = check(siteWithExampleFigures());
  assert.equal(report.ok, false);
  const details = findingOf(report, "example_details");
  assert.deepEqual(details.items, [
    "Μέση βαθμολογία",
    "Πλήθος κριτικών",
    "Ημερομηνία μέτρησης",
    "Κριτικές → «Μαρία Κ.», αρ. 1",
    "Κριτικές → «Γιώργος Α.», αρ. 2",
    "Υπηρεσία 1 «Κυστεοσκόπηση» → Όνομα",
    "Υπηρεσία 2 «Ιατρική συμβουλή» → Όνομα",
  ]);
  assert.match(details.message, /«Αφαίρεση» στην κάρτα «Βαθμολογία»/, "a review goes with «Αφαίρεση»");
  // «Μετάβαση» opens the review row itself (`data-server-path` on the row), not the «Βαθμολογία» group.
  const reviewLink = details.links?.find((link) => link.label.startsWith("Κριτικές"));
  assert.deepEqual(reviewLink?.path, ["rating", "featuredReviews", 0]);
});

test("real figures that only look like the example's are not flagged", () => {
  const site = siteWithExampleFigures();
  site.rating.count = 12;
  site.rating.featuredReviews = [
    { author: "Μαρία Κ.", stars: 5, text: "Εξαιρετικός γιατρός, με άκουσε προσεκτικά.", originalDate: "03/09/2026", sourceUrl: "", source: null },
  ];
  site.practice.services[0].description = { el: "Η εξέταση γίνεται στο ιατρείο, χωρίς νάρκωση.", en: "" };
  site.practice.services[1].name = { el: "Ιατρική Συμβουλή Online", en: "" };
  assert.ok(!ids(check(site).blocking).includes("example_details"));
});

test("the example's candidate reviews are a pool the site never shows: they are not flagged", () => {
  const site = cleanSite();
  site.rating = { average: 4.6, count: 31, asOf: "2026-09-30", featuredReviews: [], candidates: copy((EXAMPLE as Doc).rating.featuredReviews) };
  assert.ok(!ids(check(site).blocking).includes("example_details"));
});

test("a missing or placeholder English text never stops a publish; it is a warning (the site shows the Greek text)", () => {
  const site = cleanSite();
  site.pages[0].sections[0].props.trustLine = { el: "Πάνω από 20 χρόνια εμπειρίας.", en: "Write one short sentence about the office here." };
  const report = check(site);
  assert.equal(report.ok, true);
  const placeholder = findingOf(report, "placeholder_text");
  assert.equal(placeholder.severity, "warning");
  assert.deepEqual(placeholder.items, ["Αρχική → 1. Κεντρική εικόνα → Σύντομη πρόταση (EN)"]);

  site.pages[0].sections[0].props.trustLine = { el: "Πάνω από 20 χρόνια εμπειρίας.", en: "" };
  assert.deepEqual(check(site), { ok: true, blocking: [], warnings: [] });
});

// ---------------------------------------------------------------------------------------------------------
// example_leftovers (RS-UX-FIX-04, UX-035): what a site made from a client file still holds of the example

/** The document «Νέος πελάτης…» makes for a doctor of `specialty`, with the `presetSite` the check is given for it. */
function madeFromClientFile(specialty: string): { content: Doc; presetSite: NonNullable<PrePublishInput["presetSite"]> } {
  const parsed = parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { name: "Δρ. Σοφία Ρεβιού", specialty } });
  assert.ok(parsed.ok);
  const applied = applyClientPreset(EXAMPLE, parsed.preset);
  return { content: applied.content, presetSite: { example: EXAMPLE, unfilled: applied.unfilled } };
}

const labelsOf = (report: PrePublishReport) => (findingOf(report, "example_leftovers").links ?? []).map((link) => link.label);

test("example_leftovers blocks a site made from a client file while the example's specialty texts stay under the client's name", () => {
  const { content, presetSite } = madeFromClientFile("Αναισθησιολόγος");
  const report = check(content, { presetSite });
  const leftovers = findingOf(report, "example_leftovers");
  assert.equal(leftovers.severity, "blocking");
  assert.ok(ids(report.blocking).includes("example_leftovers"));
  assert.equal(report.ok, false);
  const labels = labelsOf(report);
  // The About page's urologist text and a page's search description (UX-035), and the services section left empty (UX-029).
  // The centred hero draws no kicker, so its example line is no row (AUD-06-d-001).
  assert.ok(labels.includes("Ο ιατρός → 1. Παρουσίαση ιατρού → Κείμενο"), labels.join(" | "));
  assert.ok(!labels.some((label) => label.startsWith("Αρχική → 1. Κεντρική εικόνα → ")), labels.join(" | "));
  assert.ok(labels.includes("Όλες οι υπηρεσίες → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Περιγραφή στο Google"), labels.join(" | "));
  assert.ok(labels.includes("Υπηρεσίες"));
});

test("example_leftovers: every row has a «Μετάβαση» path that is the field itself, and each place is listed once", () => {
  const { content, presetSite } = madeFromClientFile("Αναισθησιολόγος");
  const leftovers = findingOf(check(content, { presetSite }), "example_leftovers");
  assert.ok(leftovers.links && leftovers.links.length > 0);
  assert.deepEqual(leftovers.items, leftovers.links.map((link) => link.label), "the items are the rows");
  assert.equal(new Set(leftovers.items).size, leftovers.items.length, "each place once");
  for (const link of leftovers.links) assert.ok(link.path.length > 0, link.label);
  const about = leftovers.links.find((link) => link.label === "Ο ιατρός → 1. Παρουσίαση ιατρού → Κείμενο");
  assert.deepEqual(about?.path, ["pages", 1, "sections", 0, "props", "body", "el"], "page and section positions are numbers");
  const services = leftovers.links.find((link) => link.label === "Υπηρεσίες");
  assert.deepEqual(services?.path, ["practice", "services"]);
  // More rows than the other findings keep (MAX_ITEMS is 50, a fresh site has ~25): the list «Τι λείπει» shows them all.
  assert.ok(leftovers.links.length > 15);
});

test("example_leftovers is only a warning in a test publish", () => {
  const { content, presetSite } = madeFromClientFile("Αναισθησιολόγος");
  const normal = check(content, { presetSite });
  const testRun = check(content, { presetSite, test: true });
  assert.ok(!ids(testRun.blocking).includes("example_leftovers"));
  const found = findingOf(testRun, "example_leftovers");
  assert.equal(found.severity, "warning");
  assert.equal(found.message, findingOf(normal, "example_leftovers").message, "the same sentence, only a warning");
  assert.deepEqual(found.links, findingOf(normal, "example_leftovers").links, "the same rows");
});

test("example_leftovers ignores a site that is not made from a client file, whatever its texts say", () => {
  const { content } = madeFromClientFile("Αναισθησιολόγος");
  // The same document without a `presetSite` (a starter, an attached site, dr-deigmatias): never asked.
  const report = check(content);
  assert.ok(![...report.blocking, ...report.warnings].some((item) => item.id === "example_leftovers"));
  const example = check(EXAMPLE);
  assert.ok(![...example.blocking, ...example.warnings].some((item) => item.id === "example_leftovers"));
});

test("example_leftovers: a part the Owner changed since leaves the list, and the check changes nothing", () => {
  const { content, presetSite } = madeFromClientFile("Αναισθησιολόγος");
  assert.ok(labelsOf(check(content, { presetSite })).includes("Ασφαλιστικά ταμεία"));
  content.practice.insurance = [];
  const frozen = copy(content);
  const after = check(content, { presetSite });
  assert.ok(!labelsOf(after).includes("Ασφαλιστικά ταμεία"));
  assert.deepEqual(content, frozen, "the document is only read");
  // Nothing left of the example in a finished document: no finding at all.
  const done = check(cleanSite(), { presetSite: { example: EXAMPLE, unfilled: [] } });
  assert.ok(![...done.blocking, ...done.warnings].some((item) => item.id === "example_leftovers"));
});

test("example_leftovers: a urologist's own words about urology are his, the same words under another specialty are the example's", () => {
  const ABOUT = "Ο Δρ. Ρεβιού είναι ειδικός ουρολόγος.";
  const aboutRow = "Ο ιατρός → 1. Παρουσίαση ιατρού → Κείμενο";
  const own = madeFromClientFile("Ουρολόγος");
  own.content.pages[1].sections[0].props.body = { el: ABOUT, en: "Dr Reviou is a specialist." };
  const ownLabels = labelsOf(check(own.content, { presetSite: own.presetSite }));
  assert.ok(!ownLabels.includes("Ειδικότητα"), "the specialty was given, so it is no unfilled part");
  assert.ok(!ownLabels.includes(aboutRow), "his specialty has those words: they are his");
  const other = madeFromClientFile("Αναισθησιολόγος");
  other.content.pages[1].sections[0].props.body = { el: ABOUT, en: "Dr Reviou is a specialist." };
  assert.ok(labelsOf(check(other.content, { presetSite: other.presetSite })).includes(aboutRow), "an anesthesiologist's page must not say urologist");
});

test("form delivery on with no Turnstile key says nothing on a site with no form on a page (ENGINE-05)", () => {
  const noForms = cleanSite();
  noForms.integrations.formDelivery = { enabled: true };
  noForms.forms = [];
  assert.ok(!ids(check(noForms, { wranglerConfig: patchedWrangler() }).warnings).includes("forms_without_turnstile"), "no form at all");

  const unplaced = cleanSite();
  unplaced.integrations.formDelivery = { enabled: true };
  assert.ok(unplaced.forms.length > 0, "the form is declared");
  assert.ok(!ids(check(unplaced, { wranglerConfig: patchedWrangler() }).warnings).includes("forms_without_turnstile"), "a form no page shows");

  placeContactForm(unplaced);
  assert.ok(ids(check(unplaced, { wranglerConfig: patchedWrangler() }).warnings).includes("forms_without_turnstile"), "the same site once a page shows it");
});

test("form delivery on with no Turnstile key ignores a form only in «Χωρίς θέση» or in a block no page opens, and keeps a form in a pop-up a page opens (REGRESSION2-04)", () => {
  const turnstileWarned = (site: Doc) => ids(check(site, { wranglerConfig: patchedWrangler() }).warnings).includes("forms_without_turnstile");
  const siteWith = (patch: (site: Doc) => void): Doc => {
    const site = cleanSite();
    site.integrations.formDelivery = { enabled: true };
    site.pages[0].sections = site.pages[0].sections.filter((entry: Doc) => entry.type !== "contact-form");
    site.unassigned = [];
    patch(site);
    return site;
  };
  const formSection = { type: "contact-form", props: { formId: "contact" } };
  const opener = { type: "freeform", props: { elements: [{ id: "open", type: "button", props: { label: "Κράτηση", href: "/contact" }, layout: {}, modalBlockId: "booking" }] } };

  assert.ok(!turnstileWarned(siteWith((site) => site.unassigned.push(formSection))), "only in «Χωρίς θέση»");
  assert.ok(!turnstileWarned(siteWith((site) => (site.blocks.booking = { ...formSection, hidden: true }))), "in a block no page places or opens");
  assert.ok(turnstileWarned(siteWith((site) => site.pages[0].sections.push(formSection))), "on a page");
  assert.ok(
    turnstileWarned(
      siteWith((site) => {
        site.blocks.shared = { ...formSection, hidden: false };
        site.pages[0].sections.push({ $ref: "shared", mode: "synced", props: null });
      }),
    ),
    "through a block a page places",
  );
  assert.ok(
    turnstileWarned(
      siteWith((site) => {
        site.blocks.booking = { ...formSection, hidden: true };
        site.pages[0].sections.push(opener);
      }),
    ),
    "in a pop-up a page opens",
  );
  assert.ok(!turnstileWarned(siteWith((site) => site.pages[0].sections.push({ ...formSection, hidden: true }))), "in a hidden section");
  assert.ok(
    !turnstileWarned(
      siteWith((site) => {
        site.blocks.shared = { ...formSection, hidden: true };
        site.pages[0].sections.push({ $ref: "shared", mode: "synced", props: null });
      }),
    ),
    "through a hidden block a page places",
  );
  assert.ok(
    !turnstileWarned(
      siteWith((site) => {
        site.pages[0].sections.push(formSection);
        site.pages[0].enabled = false;
      }),
    ),
    "on a page that is off",
  );
});

const SITE_HOSTS = ["dr-a.example.workers.dev", "dr-a.gr"];

/** The check's warnings with the Turnstile hostnames the handover guide records (RS-TURNSTILE-HANDOVER). */
function turnstileWarnings(site: Doc, confirmed: readonly string[], needed: readonly string[] = SITE_HOSTS) {
  return check(site, { wranglerConfig: patchedWrangler(), turnstileHosts: { needed, confirmed } });
}

function withNewsletter(): Doc {
  const site = cleanSite();
  site.site.footer.newsletter = { enabled: true, title: { el: "Ενημερωτικό", en: "Newsletter" }, body: { el: "", en: "" } };
  site.identity.domain = "dr-a.gr";
  site.integrations.brevo = { listId: 12, doiTemplateId: 3 };
  site.integrations.turnstile = { siteKey: "0x4AAAAAAATestOnlySiteKey00" };
  return site;
}

test("turnstile_not_confirmed: no form and no newsletter, or nothing known about the hosts, says nothing", () => {
  assert.deepEqual(ids(turnstileWarnings(cleanSite(), []).warnings), [], "no form, no newsletter");
  assert.deepEqual(ids(check(withNewsletter(), { wranglerConfig: patchedWrangler() }).warnings), [], "hosts not given");
  assert.deepEqual(ids(turnstileWarnings(withNewsletter(), [], []).warnings), [], "a site with no address has nothing to confirm");
});

test("turnstile_not_confirmed: a newsletter or a placed form with the Turnstile step unconfirmed is a warning that never blocks", () => {
  const newsletter = turnstileWarnings(withNewsletter(), []);
  assert.equal(newsletter.ok, true, "a warning, never a block");
  const item = findingOf(newsletter, "turnstile_not_confirmed");
  assert.equal(item.severity, "warning");
  assert.match(item.message, /dr-a\.example\.workers\.dev, dr-a\.gr/);
  assert.match(item.message, /TURNSTILE_SECRET_KEY/);
  assert.match(item.message, /«Οδηγό παράδοσης…»/);
  // The step by the name the guide shows (UXF3-M review, C3-11).
  assert.match(item.message, /το βήμα «Έλεγχος κατά των spam \(Turnstile\)»/);

  const form = withNewsletter();
  form.site.footer.newsletter = { enabled: false, title: { el: "", en: "" }, body: { el: "", en: "" } };
  placeContactForm(form);
  assert.ok(ids(turnstileWarnings(form, []).warnings).includes("turnstile_not_confirmed"), "a form a page shows");
});

test("turnstile_not_confirmed: every site address confirmed means no warning; one the confirmation lacks is named", () => {
  assert.deepEqual(ids(turnstileWarnings(withNewsletter(), SITE_HOSTS).warnings), [], "configured");

  const mismatch = turnstileWarnings(withNewsletter(), ["dr-a.example.workers.dev"]);
  assert.equal(mismatch.ok, true);
  const item = findingOf(mismatch, "turnstile_not_confirmed");
  assert.match(item.message, /η διεύθυνση dr-a\.gr δεν ήταν τότε στα hostnames/);
  assert.doesNotMatch(item.message, /workers\.dev/, "only the missing address is named");

  const plural = findingOf(turnstileWarnings(withNewsletter(), ["old.gr"]), "turnstile_not_confirmed");
  assert.match(plural.message, /οι διευθύνσεις dr-a\.example\.workers\.dev, dr-a\.gr δεν ήταν τότε στα hostnames/);
  assert.match(plural.message, /Προσθέστε τις στο widget/);
  assert.match(plural.message, /το βήμα «Έλεγχος κατά των spam \(Turnstile\)»/);
});

test("a document that does not parse names the problem place by its field label, not by its schema path (UXF-41, R-099)", () => {
  const site = cleanSite();
  site.practice.services = [copy((EXAMPLE as Doc).practice.services[0])];
  site.practice.services[0].seo.title.el = 42;
  const invalid = findingOf(check(site), "content_invalid");
  const shown = [invalid.message, ...invalid.items].join(" | ");
  assert.doesNotMatch(shown, /practice\.services/, "the schema path (with the banned word) is not shown");
  assert.match(invalid.items[0], /^Υπηρεσία 1 «.*» → Τίτλος στο Google/);
  assert.ok(invalid.message.includes(invalid.items[0]), "the sentence names the same place");
});

// ---------------------------------------------------------------------------------------------------------
// UXF2 V3-5 review R2, R3: a Greek-only site builds no English and its editor shows none, so no row sends the Owner there

/** `site` with «Αγγλική έκδοση» off. */
function greekOnly(site: Doc): Doc {
  const changed = copy(site);
  changed.identity.englishEnabled = false;
  return changed;
}

const englishLinks = (report: PrePublishReport) =>
  [...report.blocking, ...report.warnings].flatMap((item) => (item.links ?? []).filter((link) => link.path[link.path.length - 1] === "en").map((link) => `${item.id}: ${link.label}`));

test("V3-5 R3: a Greek-only site's English placeholder and example texts make no row; English on again brings them back", () => {
  const site = cleanSite();
  site.site.footer.blurb.en = "Service 1 — write the title here";
  site.pages[0].seo.description.en = "Portrait of Dr. Papadopoulos.";
  const bilingual = check(site);
  assert.deepEqual(findingOf(bilingual, "placeholder_text").items, ["Κείμενο υποσέλιδου (EN)"]);
  assert.ok(ids(bilingual.blocking).includes("example_details"));

  const report = check(greekOnly(site));
  assert.deepEqual(englishLinks(report), []);
  assert.ok(!ids(report.warnings).includes("placeholder_text"));
  assert.equal(report.ok, true, ids(report.blocking).join(" "));
  // The Greek half is still checked.
  const greekPlaceholder = greekOnly(site);
  greekPlaceholder.site.footer.blurb.el = "Γράψτε εδώ μια φράση.";
  assert.deepEqual(findingOf(check(greekPlaceholder), "placeholder_text").items, ["Κείμενο υποσέλιδου (ΕΛ)"]);
});

test("V3-5 R3: a Greek-only site made from a client file lists no English leftover", () => {
  const { content, presetSite } = madeFromClientFile("Αναισθησιολόγος");
  // The Owner wrote the About text in Greek; its English is still the example's.
  content.pages[1].sections[0].props.body.el = "Η Δρ. Ρεβιού είναι αναισθησιολόγος στη Λάρισα.";
  const bilingual = check(content, { presetSite });
  assert.ok(englishLinks(bilingual).some((row) => row.startsWith("example_leftovers: ")), englishLinks(bilingual).join(" | "));
  const report = check(greekOnly(content), { presetSite });
  assert.deepEqual(englishLinks(report), []);
  assert.ok(ids(report.blocking).includes("example_leftovers"), "the Greek leftovers still block");
});

test("V3-5 R2: a machine translation waits for no check on a Greek-only site, and its review list stays", () => {
  const site = cleanSite();
  site.site.footer.blurb = { el: "Παθολογικό ιατρείο στη Λάρισα.", en: "Pathology clinic in Larissa." };
  site.translationReview = [{ el: "Παθολογικό ιατρείο στη Λάρισα.", en: "Pathology clinic in Larissa." }];
  const greek = greekOnly(site);
  const report = check(greek);
  assert.ok(![...report.blocking, ...report.warnings].some((item) => item.id === "translation_review"));
  assert.deepEqual(greek.translationReview, site.translationReview, "the check changes nothing");
  assert.ok(ids(check(site).blocking).includes("translation_review"));
});
