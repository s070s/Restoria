import assert from "node:assert/strict";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { serviceContents } from "@/lib/service-pages";
import {
  SERVICES_BASE,
  SERVICE_PLACEHOLDER_SLUG,
  SERVICE_SLUG_PATTERN,
  countWords,
  curatedRelatedServices,
  relatedServices,
  serviceMetaDescription,
  serviceSectionId,
  serviceNavChildren,
  servicePagesEnabled,
  servicePath,
  servicePruneSlugs,
  serviceStaticParams,
  splitParagraphs,
} from "@/lib/service-pages";

// --- paths and params ---------------------------------------------------------------

test("servicePath: a locale-relative path under the hub", () => {
  assert.equal(SERVICES_BASE, "/services");
  assert.equal(servicePath("prostate-exam"), "/services/prostate-exam");
});

test("the placeholder slug can never be a real service slug", () => {
  assert.equal(SERVICE_SLUG_PATTERN.test(SERVICE_PLACEHOLDER_SLUG), false);
});

test("serviceStaticParams: one param per service, and never an empty list (the export refuses it)", () => {
  assert.deepEqual(serviceStaticParams(["a", "b"]), [{ service: "a" }, { service: "b" }]);
  assert.deepEqual(serviceStaticParams([]), [{ service: SERVICE_PLACEHOLDER_SLUG }]);
});

test("an emptied service name shows the slug on its page and in the practice payload", () => {
  const doc = structuredClone(doctorExample) as { practice: { services: { name: { el: string; en: string } }[] } };
  doc.practice.services[0].name = { el: "", en: "" };
  const readers = createReaders(parseContent(doc), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const slug = parseContent(doc).practice.services[0].slug;
  assert.equal(readers.getServicePages("el")[0].name, slug);
  assert.equal(readers.getPractice("el").services[0].name, slug);
});

// --- text -----------------------------------------------------------------------------

test("splitParagraphs: a blank line is a break; CRLF, padding and whitespace-only lines are handled; nothing -> []", () => {
  assert.deepEqual(splitParagraphs("A\n\nB \r\n\r\n  \n\nC\nstill C"), ["A", "B", "C\nstill C"]);
  assert.deepEqual(splitParagraphs("  one  "), ["one"]);
  for (const nothing of [null, undefined, "", "  \n\n \n"]) assert.deepEqual(splitParagraphs(nothing), []);
});

test("serviceMetaDescription: the owner's seo.description wins, trimmed", () => {
  assert.equal(serviceMetaDescription("  Δική μου  ", "card", ["body"]), "Δική μου");
});

test("serviceMetaDescription: without an override it is the card text plus the body, whitespace collapsed", () => {
  assert.equal(serviceMetaDescription(undefined, "Αρχική εκτίμηση.", []), "Αρχική εκτίμηση.");
  assert.equal(serviceMetaDescription("   ", "Α.", ["Β  γ\n δ"]), "Α. Β γ δ");
});

test("serviceMetaDescription: a long text is cut at a word boundary to at most 160 characters and ends with an ellipsis", () => {
  const long =
    "Ο προληπτικός έλεγχος αποτελεί το πιο σημαντικό βήμα για τη διατήρηση της υγείας και την αποφυγή σοβαρών προβλημάτων. Με την κατάλληλη αξιολόγηση είναι δυνατόν να εντοπιστούν εγκαίρως οι παράγοντες κινδύνου.";
  const out = serviceMetaDescription(undefined, "Αρχική εκτίμηση και κλινική εξέταση.", [long]);
  assert.ok(out);
  assert.ok([...out].length <= 160, `${[...out].length} characters`);
  assert.ok(out.endsWith("…"));
  assert.ok(!/[\s,;:.–-]…$/u.test(out), "no dangling punctuation before the ellipsis");
  const stem = out.slice(0, -1);
  assert.ok(`Αρχική εκτίμηση και κλινική εξέταση. ${long}`.startsWith(stem), "a prefix of the source text");
  assert.ok(/\s/.test(`Αρχική εκτίμηση και κλινική εξέταση. ${long}`[stem.length]), "the cut is at a word boundary");
});

test("serviceMetaDescription: punctuation left dangling by the cut is dropped before the ellipsis", () => {
  assert.equal(serviceMetaDescription(undefined, "α".repeat(100) + ", " + "β".repeat(100), []), "α".repeat(100) + "…");
});

test("serviceMetaDescription: exactly 160 characters is kept whole; a single very long word is hard-cut", () => {
  const exact = "α".repeat(160);
  assert.equal(serviceMetaDescription(undefined, exact, []), exact);
  const out = serviceMetaDescription(undefined, "β".repeat(400), []);
  assert.ok(out && [...out].length === 160 && out.endsWith("…"));
});

test("serviceMetaDescription: nothing to say -> undefined, so the tag is omitted and seo-checklist can fail the page", () => {
  assert.equal(serviceMetaDescription(undefined, "", []), undefined);
  assert.equal(serviceMetaDescription("  ", "  ", ["", " "]), undefined);
});

// --- existence and pruning -------------------------------------------------------------

test("servicePagesEnabled: a doctor document with at least one service - the services page is not a factor", () => {
  assert.equal(servicePagesEnabled("doctor", 12), true);
  assert.equal(servicePagesEnabled("doctor", 1), true);
  assert.equal(servicePagesEnabled("dentist", 12), false, "not a doctor");
  assert.equal(servicePagesEnabled("doctor", 0), false, "no services");
  assert.equal(servicePagesEnabled.length, 2, "(vertical, serviceCount): a third argument for the hub page would be a regression");
});

test("servicePruneSlugs: the four cases of the build's prune step", () => {
  const placeholder = `services/${SERVICE_PLACEHOLDER_SLUG}`;
  const prune = (vertical: string, serviceCount: number, hubRoutable: boolean) => servicePruneSlugs({ vertical, serviceCount, hubRoutable });
  assert.deepEqual(prune("doctor", 12, true), { remove: [], keepDirs: [] }, "pages exist, hub routable: nothing to prune");
  assert.deepEqual(prune("doctor", 12, false), { remove: ["services"], keepDirs: ["services"] }, "pages exist, no hub: services.html/.txt go, services/<slug> stay");
  assert.deepEqual(prune("doctor", 0, true), { remove: [placeholder], keepDirs: [] }, "no pages, hub routable: only the placeholder");
  assert.deepEqual(prune("doctor", 0, false), { remove: ["services"], keepDirs: [] }, "no pages, no hub: the whole subtree");
  // a document of another vertical never has service pages, whatever a stray practice.services might say
  assert.deepEqual(prune("dentist", 12, true), { remove: [placeholder], keepDirs: [] });
  assert.deepEqual(prune("dentist", 0, false), { remove: ["services"], keepDirs: [] });
});

// --- related services and menu children ------------------------------------------------

const list = ["a", "b", "c", "d", "e"].map((slug) => ({ slug, name: slug.toUpperCase() }));

test("relatedServices: the next n in list order, wrapping, never the service itself", () => {
  assert.deepEqual(relatedServices(list, "b", 3).map((s) => s.slug), ["c", "d", "e"]);
  assert.deepEqual(relatedServices(list, "d", 3).map((s) => s.slug), ["e", "a", "b"], "wraps around the end");
  assert.deepEqual(relatedServices(list, "e", 2).map((s) => s.slug), ["a", "b"]);
});

test("relatedServices: a short list yields what it has, a lone or unknown service yields nothing", () => {
  assert.deepEqual(relatedServices(list.slice(0, 3), "a", 5).map((s) => s.slug), ["b", "c"], "never repeats and never returns self");
  assert.deepEqual(relatedServices(list.slice(0, 2), "b", 3).map((s) => s.slug), ["a"]);
  assert.deepEqual(relatedServices(list.slice(0, 1), "a", 3), []);
  assert.deepEqual(relatedServices([], "a", 3), []);
  assert.deepEqual(relatedServices(list, "zzz", 3), []);
  assert.deepEqual(relatedServices(list, "a", 0), []);
});

test("serviceNavChildren: label, locale-relative href and the route slug, in list order", () => {
  assert.deepEqual(serviceNavChildren(list.slice(0, 2)), [
    { label: "A", href: "/services/a", slug: "services/a" },
    { label: "B", href: "/services/b", slug: "services/b" },
  ]);
  assert.deepEqual(serviceNavChildren([]), []);
});

// --- plan 36 WP3: curated related services, anchors, word count ---------------------------------

test("curatedRelatedServices: the curated slugs in their order, uncapped; unknown, self and repeats skipped", () => {
  assert.deepEqual(curatedRelatedServices(list, "a", ["e", "c"], 3).map((s) => s.slug), ["e", "c"]);
  assert.deepEqual(curatedRelatedServices(list, "a", ["b", "c", "d", "e"], 3).map((s) => s.slug), ["b", "c", "d", "e"], "not capped at n");
  assert.deepEqual(curatedRelatedServices(list, "a", ["zzz", "a", "d", "d"], 3).map((s) => s.slug), ["d"]);
});

test("curatedRelatedServices: no curated slug (or none that resolves) falls back to the next n, as before", () => {
  assert.deepEqual(curatedRelatedServices(list, "b", [], 3), relatedServices(list, "b", 3));
  assert.deepEqual(curatedRelatedServices(list, "b", ["zzz", "b"], 3), relatedServices(list, "b", 3));
});

test("serviceSectionId: 1-based anchors", () => {
  assert.equal(serviceSectionId(0), "service-part-1");
  assert.equal(serviceSectionId(2), "service-part-3");
});

test("serviceContents (RS-UI-C15): the long text's sub-headings, the titled parts and the questions, in page order", () => {
  const paragraphs = ["### Α **α**", "κείμενο", "### Β"];
  const parts = [{ heading: "Π1" }, { heading: "" }, { heading: "Π3" }];
  assert.deepEqual(serviceContents(paragraphs, parts, "Ερωτήσεις"), [
    { id: "service-text-1", text: "Α α" },
    { id: "service-text-2", text: "Β" },
    { id: "service-part-1", text: "Π1" },
    { id: "service-part-3", text: "Π3" },
    { id: "service-faq", text: "Ερωτήσεις" },
  ]);
  assert.deepEqual(serviceContents(["### Α"], [{ heading: "Π" }], null), []);
  const eight = Array.from({ length: 8 }, (_, index) => ({ heading: String(index) }));
  assert.deepEqual(serviceContents([], eight, "Ε").map((entry) => entry.text), ["0", "1", "2", "3", "4", "5"]);
});

test("countWords: whitespace-separated runs with a letter or a digit, across texts; nothing -> 0", () => {
  assert.equal(countWords(["Η κυστεοσκόπηση διαρκεί 10 λεπτά."]), 5);
  assert.equal(countWords(["Πριν — μετά · τέλος", null, undefined, "", "  δύο\n\nλέξεις "]), 5);
  assert.equal(countWords([]), 0);
});
