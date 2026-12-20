import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactElement, ReactNode } from "react";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { registry } from "@/components/sections";
import { isLocPair, resolveLocale } from "@/lib/content-resolve";
import { CTA_BAND_LAYOUTS, resolveCtaBandLayout } from "@/lib/cta-band";
import { FAQ_LAYOUTS, faqEntries, resolveFaqLayout } from "@/lib/faq";
import { faqPreset } from "@/lib/parts/presets/faq";
import { defaultPropsFor, isFieldShown, missingAltRows, missingAltWarning, pickerCards } from "@/lib/field-spec-helpers";
import { FIELD_SPECS, specFor } from "@/lib/field-specs";
import { ADDED_SPECS } from "@/lib/field-specs/added";
import { hasLocalePrefix } from "@/lib/locale-path";
import { LOGO_STRIP_LAYOUTS, logoStripEntries, resolveLogoStripLayout } from "@/lib/logo-strip";
import type { Readers } from "@/lib/readers";
import type { Content } from "@/lib/schema";
import { headingText } from "@/lib/section-heading-text";
import { editorTypeLabel } from "@/lib/section-ops";
import { SECTION_TYPES, sectionTypesFor } from "@/lib/section-types";
import { groupServices } from "@/lib/services-layout";
import { stepsPreset, type StepsInput } from "@/lib/parts/presets/steps";
import {
  FAQ_INNER_CLASS,
  FAQ_LIST_CLASS,
  FAQ_OPEN_ANSWER_CLASS,
  FAQ_OPEN_ITEM_CLASS,
  FAQ_OPEN_QUESTION_CLASS,
} from "@/lib/parts/recipes";
import { STEPS_NUMBERED_BODY_ALONE_CLASS, STEPS_NUMBERED_BODY_CLASS, STEPS_NUMBERED_PHOTO_BOX_CLASS } from "@/lib/parts/recipes";
import { bringEntries, resolveStepsLayout, STEPS_ITEM_CLASS, STEPS_LAYOUTS, STEPS_NUMBER_CLASS, stepEntries, stepsListClass } from "@/lib/steps";
import {
  DOCTOR_EXAMPLE,
  fixedReaders,
  loadContent,
  siteHtml,
  widgetPaths,
} from "@/lib/test-fixtures/spec-harness";
import type { Locale } from "@/lib/types";

/*
 * The four sections plan 34 adds (DESIGN §5.3, package D5): faq, steps, cta-band, logo-strip. Generic sections for
 * every vertical: no vertical's own wording, a correct heading outline in every layout, nothing drawn when there
 * is nothing to show, and the `faq` spec edits every stored faq section.
 */

type Bag = Record<string, unknown>;

const ADDED_TYPES = ["faq", "steps", "cta-band", "logo-strip"] as const;
const DOCTOR = loadContent(DOCTOR_EXAMPLE);
/** The frozen coverage document: it stores faq sections. */
const COVERAGE = loadContent("src/lib/test-fixtures/golden/coverage.content.json");
const doctorReaders = fixedReaders(DOCTOR);

const pair = (el: string, en: string) => ({ el, en });

/** One section through its registry entry, as the site's HTML. */
function renderSection(type: string, bag: Bag, options: { as?: "h1" | "h2"; locale?: Locale; readers?: Readers } = {}): string {
  const locale = options.locale ?? "el";
  const node = registry[type]({ props: resolveLocale(bag, locale), locale, as: options.as ?? "h2", readers: options.readers ?? doctorReaders });
  return siteHtml(node as ReactNode, locale);
}

/** The heading levels of `html`, in document order. */
const headingLevels = (html: string): number[] => [...html.matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));

/** What `npm run audit-headings` holds a page to, for one section: it opens at `as`, one h1 only when first, no skipped level. */
function assertOutline(html: string, as: "h1" | "h2", where: string) {
  const levels = headingLevels(html);
  const top = as === "h1" ? 1 : 2;
  assert.ok(levels.length > 0, `${where}: no heading`);
  assert.equal(levels[0], top, `${where}: opens at ${as}`);
  assert.equal(levels.filter((level) => level === 1).length, as === "h1" ? 1 : 0, `${where}: h1 count`);
  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(levels[index] >= top && levels[index] <= levels[index - 1] + 1, `${where}: h${levels[index - 1]} → h${levels[index]}`);
  }
}

// --- full bags: every part of each section filled in -------------------------------------------------

const FAQ_ITEMS = [
  { q: pair("Χρειάζεται παραπεμπτικό;", "Do I need a referral?"), a: pair("Όχι.\n\nΚλείστε απευθείας.", "No.\n\nBook directly."), group: pair("Ραντεβού", "Appointments") },
  { q: pair("Πόσο διαρκεί;", "How long?"), a: pair("Μισή ώρα.", "Half an hour."), group: null },
  { q: pair("Πώς πληρώνω;", "How do I pay?"), a: pair("Με κάρτα.", "By card."), group: pair("Πληρωμή", "Payment") },
  { q: pair("Αλλάζει η ώρα;", "Can I move it?"), a: pair("Ναι.", "Yes."), group: pair("Ραντεβού", "Appointments") },
];
const STEP_ITEMS = [1, 2, 3, 4, 5].map((n) => ({ title: pair(`Βήμα ${n}`, `Step ${n}`), text: pair(`Κείμενο ${n}.`, `Text ${n}.`) }));
const LOGO_ITEMS = [
  { logo: "content/media/portrait.png", name: pair("Ιατρικός Σύλλογος", "Medical Association"), url: "https://www.example.org" },
  { logo: null, name: pair("Επιστημονική Εταιρεία", "Scientific Society"), url: "javascript:alert(1)" },
];

const FULL: Record<(typeof ADDED_TYPES)[number], Bag> = {
  faq: { kicker: pair("Ερωτήσεις", "Questions"), title: pair("Συχνές ερωτήσεις", "FAQ"), intro: pair("Με μια ματιά.", "At a glance."), items: FAQ_ITEMS },
  steps: { title: pair("Η πρώτη σας επίσκεψη", "Your first visit"), items: STEP_ITEMS, bring: [pair("Εξετάσεις", "Test results")] },
  "cta-band": { title: pair("Κλείστε ραντεβού", "Book"), text: pair("Είμαστε εδώ.", "We are here.") },
  "logo-strip": { title: pair("Φορείς", "Bodies"), items: LOGO_ITEMS },
};

/** Every layout a type offers (one bag per option), or the bag alone for a type without a layout. */
function layoutBags(type: (typeof ADDED_TYPES)[number], bag: Bag): Bag[] {
  const spec = ADDED_SPECS[type];
  return spec.variant ? spec.variant.options.map((option) => ({ ...bag, [spec.variant!.name]: option.value })) : [bag];
}

// --- registration ----------------------------------------------------------------------------------

test("the four sections are registry types for every vertical, in the categories DESIGN §5.3 gives, each with a spec", () => {
  const categories = { faq: "text", steps: "presentation", "cta-band": "contact", "logo-strip": "trust" };
  for (const type of ADDED_TYPES) {
    const info = SECTION_TYPES.find((candidate) => candidate.type === type);
    assert.ok(info, type);
    assert.equal(info.verticals, "all", type);
    assert.equal(info.category, categories[type], type);
    assert.ok(type in registry, `${type} has no registry entry`);
    assert.equal(FIELD_SPECS[type], ADDED_SPECS[type], `${type}: its spec is the added group's`);
    assert.ok(sectionTypesFor("doctor").some((candidate) => candidate.type === type), `${type} is offered to a doctor site`);
  }
  // `concerns` (RS-UI-S01, the group's one doctor-only section) and `numbers` (RS-UI-S04) have their own test files.
  assert.deepEqual(Object.keys(ADDED_SPECS).sort(), [...ADDED_TYPES, "concerns", "numbers"].sort());
  // The outline names a faq section by its registry label.
  assert.equal(editorTypeLabel("faq"), "Συχνές ερωτήσεις");
});

test("each layout chooser offers exactly the keywords its renderer knows, with the renderer's default", () => {
  const cases = [
    { type: "faq", list: FAQ_LAYOUTS, resolve: resolveFaqLayout },
    { type: "steps", list: STEPS_LAYOUTS, resolve: resolveStepsLayout },
    { type: "logo-strip", list: LOGO_STRIP_LAYOUTS, resolve: resolveLogoStripLayout },
    { type: "cta-band", list: CTA_BAND_LAYOUTS, resolve: resolveCtaBandLayout },
  ] as const;
  for (const { type, list, resolve } of cases) {
    const variant = ADDED_SPECS[type].variant;
    assert.ok(variant, type);
    assert.deepEqual(variant.options.map((option) => option.value), [...list], type);
    assert.equal(variant.default, resolve(undefined), type);
    for (const stored of [undefined, null, "", "Grid", 3]) assert.equal(resolve(stored), list[0], `${type}: ${String(stored)}`);
    for (const value of list) assert.equal(resolve(value), value, type);
  }
});

// --- headings --------------------------------------------------------------------------------------

test("headings: in every layout, one h1 when the section opens the page, none after, and no skipped level", () => {
  for (const type of ADDED_TYPES) {
    const bags = [
      ...layoutBags(type, FULL[type]),
      ...pickerCards(ADDED_SPECS[type]).map((card) => defaultPropsFor(ADDED_SPECS[type], card.variant?.value)),
    ];
    for (const bag of bags) {
      for (const as of ["h1", "h2"] as const) {
        for (const locale of ["el", "en"] as const) {
          const html = renderSection(type, bag, { as, locale });
          // The logo strip's insert defaults hold no logo yet, so it draws nothing (tested under «empty ⇒ nothing»).
          if (html === "" && type === "logo-strip" && bag.items === undefined) continue;
          assertOutline(html, as, `${type} ${String(bag.layout ?? "")} ${as} ${locale}`);
        }
      }
    }
  }
});

test("headings: a section with neither kicker nor title still opens with the messages' neutral heading, so nested headings never skip", () => {
  const nested = { faq: { layout: "grouped", items: FAQ_ITEMS }, steps: { items: STEP_ITEMS, bring: [pair("Α", "A")] }, "logo-strip": { items: LOGO_ITEMS } };
  const expected = { faq: "Συχνές ερωτήσεις", steps: "Η πρώτη σας επίσκεψη", "logo-strip": "Φορείς και σύλλογοι" };
  for (const [type, bag] of Object.entries(nested) as [keyof typeof expected, Bag][]) {
    const html = renderSection(type, bag);
    assertOutline(html, "h2", type);
    assert.ok(html.includes(`>${expected[type]}</h2>`), type);
  }
  // A kicker alone becomes the heading (SectionHeading), and no stock title is added beside it.
  const kickerOnly = renderSection("faq", { kicker: pair("Απορίες", "Questions"), items: FAQ_ITEMS });
  assert.match(kickerOnly, /<h2 class="[^"]*text-gold case-titles[^"]*">Απορίες<\/h2>/);
  assert.ok(!kickerOnly.includes("Συχνές ερωτήσεις"));
  assert.deepEqual(headingText(" ", "", { kicker: "K", title: "T" }), { kicker: "K", title: "T" });
  assert.deepEqual(headingText("Κ", undefined, { kicker: "K", title: "T" }), { kicker: "Κ", title: "" });
});

// --- empty ⇒ null ----------------------------------------------------------------------------------

/** The doctor example without a phone, a header button or a DoctorAnytime profile: a cta-band has no button to draw. */
function withoutActions(): Content {
  const content = structuredClone(DOCTOR);
  content.contact.phone = "";
  content.site.header.cta = null;
  content.presence.doctoranytime = null;
  return content;
}

test("empty ⇒ nothing: a section with nothing to show renders no markup (the editor shows its placeholder card)", () => {
  for (const bag of [{}, { items: [] }, { items: "x" }, { items: [{ q: pair("", ""), a: pair("Απάντηση", "Answer") }] }, { title: pair("Τίτλος", "Title") }]) {
    assert.equal(renderSection("faq", bag), "", `faq ${JSON.stringify(bag)}`);
  }
  for (const bag of [{}, { items: [{ title: pair("", ""), text: pair(" ", "") }], bring: [pair("", "")] }, { title: pair("Τίτλος", "Title") }]) {
    assert.equal(renderSection("steps", bag), "", `steps ${JSON.stringify(bag)}`);
  }
  for (const bag of [{}, { items: [{ logo: null, name: pair("", ""), url: "https://example.org" }] }]) {
    assert.equal(renderSection("logo-strip", bag), "", `logo-strip ${JSON.stringify(bag)}`);
  }
  const bare = fixedReaders(withoutActions());
  assert.equal(renderSection("cta-band", {}, { readers: bare }), "", "no title, no text, no action");
  assert.ok(renderSection("cta-band", {}).includes('href="tel:'), "with the site's phone the band still offers the call");
  // Text only when the site has no action to link to.
  const textOnly = renderSection("cta-band", FULL["cta-band"], { readers: bare });
  assert.ok(textOnly.includes("Είμαστε εδώ.") && !textOnly.includes("<a "), textOnly);
});

// --- faq -------------------------------------------------------------------------------------------

test("faq spec: the «Ομάδα» field is offered only with the grouped layout, the one that reads it", () => {
  const items = ADDED_SPECS.faq.fields.find((field) => field.name === "items");
  const group = items?.kind === "list" ? items.fields.find((field) => field.name === "group") : undefined;
  assert.ok(group, "the group sub-field");
  const shownFor = FAQ_LAYOUTS.filter((layout) => isFieldShown(group, {}, layout));
  assert.deepEqual(shownFor, ["grouped"]);
});

test("faq: native <details> per question, answers split into paragraphs, groups in first-appearance order with the ungrouped first", () => {
  const entries = faqEntries(resolveLocale(FAQ_ITEMS, "el"));
  assert.deepEqual(entries[0].paragraphs, ["Όχι.", "Κλείστε απευθείας."]);
  assert.deepEqual(
    groupServices(entries).map(({ heading, items }) => [heading, items.map((entry) => entry.q)]),
    [
      [null, ["Πόσο διαρκεί;"]],
      ["Ραντεβού", ["Χρειάζεται παραπεμπτικό;", "Αλλάζει η ώρα;"]],
      ["Πληρωμή", ["Πώς πληρώνω;"]],
    ],
  );
  assert.deepEqual(faqEntries([{ q: "  Ερώτηση ", a: " Ναι. ", group: "  " }, null, "x"]), [{ q: "Ερώτηση", paragraphs: ["Ναι."], group: null }]);
  // Review round 2: a question without an answer was drawn as a <details> that opened onto nothing.
  assert.deepEqual(faqEntries([{ q: "Ερώτηση", a: null }, { q: "Ερώτηση", a: "  " }]), [], "no answer, no question");

  const single = renderSection("faq", FULL.faq);
  assert.equal(single.match(/<details class="group border-b border-border py-4">/g)?.length, 4);
  assert.ok(single.includes('<summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium'));
  assert.ok(single.includes("motion-safe:transition-transform group-open:rotate-180"));
  assert.ok(!single.includes("<h3"), "one column draws no group headings");
  const grouped = renderSection("faq", { ...FULL.faq, layout: "grouped" });
  assert.deepEqual([...grouped.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((match) => match[1]), ["Ραντεβού", "Πληρωμή"]);
  assert.ok(renderSection("faq", { ...FULL.faq, layout: "two-column" }).includes("grid grid-cols-1 gap-x-12 lg:grid-cols-2"));
  assert.ok(renderSection("faq", { ...FULL.faq, tone: "surface" }).startsWith('<section class="bg-surface">'));
  assert.ok(single.startsWith("<section>"), "plain is the default tone: no class at all");
});

test("faq open (RS-UI-S22): offered after the first three, the default stays one column", () => {
  assert.equal(FAQ_LAYOUTS[3], "open");
  assert.equal(resolveFaqLayout(undefined), "single");
  assert.equal(FAQ_INNER_CLASS.open, "mx-auto max-w-3xl px-4 section-y md:px-6");
  assert.equal(FAQ_LIST_CLASS.open, "mt-8");
});

test("faq open preset: one group, no accordion; each question a heading one under the section's, over its whole answer", () => {
  const entries = faqEntries(resolveLocale(FAQ_ITEMS, "el"));
  const preset = faqPreset({ entries, layout: "open", tone: "plain", level: "h2", size: null, messages: { kicker: "K", title: "T" } });
  assert.ok(preset);
  type Node = { id: string; kind: string; props?: { role?: string; display?: string }; children?: Node[] };
  const nodes = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(nodes)];
  const all = nodes(preset.tree as Node);
  assert.ok(all.every((node) => node.kind !== "list"), "no accordion list");
  assert.ok(!all.some((node) => node.id === "faq-group-1"), "groups are ignored, as in one column");
  const list = all.find((node) => node.id === "faq-group-0-questions");
  assert.equal(list?.kind, "box");
  assert.equal(list?.children?.length, entries.length);
  assert.deepEqual(preset.recipes["faq-group-0-0"], { className: FAQ_OPEN_ITEM_CLASS, tag: "div" });
  assert.deepEqual(preset.recipes["faq-group-0-0-question"], { className: FAQ_OPEN_QUESTION_CLASS, level: "h3" });
  assert.equal(all.find((node) => node.id === "faq-group-0-0-question")?.props?.role, "title");
  assert.equal((preset.recipes["faq-group-0-0-answer-box"] as { className: string }).className, FAQ_OPEN_ANSWER_CLASS);
  assert.equal((preset.recipes["faq-group-0-0-answer"] as { rich: { subheadingLevel: string } }).rich.subheadingLevel, "h4");
});

test("faq open: no <details>, every answer in the page; switching back draws byte for byte the section that never had it", () => {
  const html = renderSection("faq", { ...FULL.faq, layout: "open" });
  assert.ok(!html.includes("<details") && !html.includes("<summary"), html);
  assert.ok(html.includes(">Χρειάζεται παραπεμπτικό;</h3>") && html.includes("Κλείστε απευθείας."));
  assertOutline(html, "h2", "faq open");
  for (const locale of ["el", "en"] as const) {
    assert.equal(renderSection("faq", { ...FULL.faq, layout: resolveFaqLayout(undefined) }, { locale }), renderSection("faq", FULL.faq, { locale }), locale);
  }
});

test("faq: no FAQPage structured data, in any layout (DESIGN §5.3; FAQ JSON-LD waits for p33-41)", () => {
  for (const layout of FAQ_LAYOUTS) {
    const html = renderSection("faq", { ...FULL.faq, layout });
    // 'open' (RS-UI-S22) shows every answer: it opens and closes nothing.
    assert.equal(html.includes("<details"), layout !== "open", layout);
    assert.doesNotMatch(html, /<script|FAQPage/, layout);
  }
});

test("faq: the spec edits a stored faq section (same items[{q, a}] shape) and the registry draws it", () => {
  const section = COVERAGE.pages.flatMap((page) => page.sections).find((entry) => "type" in entry && entry.type === "faq");
  assert.ok(section && "type" in section, "the frozen coverage document stores a faq section");
  const props = section.props as Bag;
  const spec = specFor("faq");
  assert.ok(spec);
  const fields = new Map(spec.fields.map((field) => [field.name, field]));
  // Every stored prop has a field of its shape, every stored row key a sub-field.
  for (const [key, value] of Object.entries(props)) {
    const field = fields.get(key);
    assert.ok(field, `faq.${key}: no field`);
    if (field.kind === "text" && field.localized) assert.ok(isLocPair(value), `faq.${key}`);
    if (field.kind === "list") {
      assert.ok(Array.isArray(value));
      const subs = new Map(field.fields.map((sub) => [sub.name, sub]));
      for (const row of value as Bag[]) {
        for (const [subKey, subValue] of Object.entries(row)) {
          assert.ok(subs.has(subKey), `faq.items.${subKey}: no sub-field`);
          assert.ok(subValue === null || isLocPair(subValue), `faq.items.${subKey}`);
        }
      }
    }
  }
  // Its form draws every stored prop (no generic JSON editor any more).
  const drawn = widgetPaths(SECTION_EDITORS.faq({ props, onChange: () => {} })).map((path) => path.replace("sections.faq.", ""));
  for (const key of Object.keys(props)) assert.ok(drawn.includes(key), key);
  // Placed on a page built from sections, the same props render every question.
  const html = renderSection("faq", props, { readers: fixedReaders(COVERAGE) });
  const items = props.items as { q: { el: string } }[];
  for (const item of items) assert.ok(html.includes(item.q.el.replace(/&/g, "&amp;")), item.q.el);
});

// --- steps, «Μεγάλοι αριθμοί» (RS-UI-S05) ----------------------------------------------------------

test("steps numbered: it follows the three present layouts, the default stays horizontal, and the list is one column, two from sm", () => {
  assert.equal(STEPS_LAYOUTS[3], "numbered");
  assert.equal(resolveStepsLayout(undefined), "horizontal");
  for (const count of [1, 2, 3, 4, 7]) assert.equal(stepsListClass("numbered", count), "mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2");
});

test("steps numbered: two-digit numerals, hidden from a screen reader; the present layouts keep their plain number", () => {
  const numbered = renderSection("steps", { ...FULL.steps, layout: "numbered" });
  assert.ok(numbered.includes(`<span aria-hidden="true" class="${STEPS_NUMBER_CLASS.numbered}">01</span>`), numbered);
  assert.ok(numbered.includes(">02</span>"));
  assert.ok(numbered.includes(`<li class="${STEPS_ITEM_CLASS.numbered}"`));
  for (const layout of ["horizontal", "vertical", "cards"] as const) {
    const html = renderSection("steps", { ...FULL.steps, layout });
    assert.ok(html.includes(`<span class="${STEPS_NUMBER_CLASS[layout]}">1</span>`), layout);
  }
});

type TreeNode = { id: string; kind: string; props?: { look?: string; target?: { href: string }; label?: string }; children?: TreeNode[] };
const nodeOf = (node: TreeNode, id: string): TreeNode | undefined => (node.id === id ? node : node.children?.map((child) => nodeOf(child, id)).find(Boolean));
const idsUnder = (tree: unknown, id: string) => (nodeOf(tree as TreeNode, id)?.children ?? []).map((child) => child.id);

const NUMBERED_INPUT: StepsInput = {
  steps: [{ title: "Ένα", text: "" }],
  bring: [],
  layout: "numbered",
  tone: "plain",
  size: null,
  as: "h2",
  messages: { kicker: "K", title: "T", bringTitle: "B" },
};
const NUMBERED_PHOTO = { src: "content/media/x.jpg", url: "/media/x.jpg", width: 800, height: 1000, alt: "Χώρος" };
const NUMBERED_BUTTONS = { primaryLabel: "Κλείστε ραντεβού", primaryHref: "/el/contact", secondaryLabel: "Υπηρεσίες", secondaryHref: "/services" };

function numberedPreset(over: Partial<StepsInput> = {}) {
  const preset = stepsPreset({ ...NUMBERED_INPUT, ...over });
  assert.ok(preset);
  return preset;
}

const classOf = (recipe: unknown) => (typeof recipe === "string" ? recipe : (recipe as { className: string }).className);

test("steps numbered preset: the steps and their buttons beside a photo hidden below lg", () => {
  const preset = numberedPreset({ photo: NUMBERED_PHOTO, ...NUMBERED_BUTTONS });
  assert.deepEqual(idsUnder(preset.tree, "steps-inner"), ["steps-heading", "steps-body"]);
  assert.equal(classOf(preset.recipes["steps-body"]), STEPS_NUMBERED_BODY_CLASS);
  assert.deepEqual(idsUnder(preset.tree, "steps-body"), ["steps-main", "steps-photo-box"]);
  assert.equal(idsUnder(preset.tree, "steps-main").length, 2);
  assert.equal(idsUnder(preset.tree, "steps-main")[1], "steps-buttons");
  assert.equal(classOf(preset.recipes["steps-photo-box"]), STEPS_NUMBERED_PHOTO_BOX_CLASS);
  assert.ok(STEPS_NUMBERED_PHOTO_BOX_CLASS.includes("hidden") && STEPS_NUMBERED_PHOTO_BOX_CLASS.includes("lg:block"));
});

test("steps numbered preset: a main and an outline button, each only with words and address; no buttons, no photo, no boxes", () => {
  const preset = numberedPreset(NUMBERED_BUTTONS);
  assert.deepEqual(idsUnder(preset.tree, "steps-buttons"), ["steps-primary", "steps-secondary"]);
  assert.equal(nodeOf(preset.tree as TreeNode, "steps-primary")?.props?.look, "primary");
  assert.equal(nodeOf(preset.tree as TreeNode, "steps-primary")?.props?.target?.href, "/contact");
  assert.equal(nodeOf(preset.tree as TreeNode, "steps-secondary")?.props?.look, "outline");
  assert.deepEqual(idsUnder(numberedPreset({ ...NUMBERED_BUTTONS, primaryHref: undefined }).tree, "steps-buttons"), ["steps-secondary"]);
  assert.deepEqual(idsUnder(numberedPreset({ ...NUMBERED_BUTTONS, secondaryLabel: " " }).tree, "steps-buttons"), ["steps-primary"]);
  const bare = numberedPreset();
  assert.equal(idsUnder(bare.tree, "steps-main").length, 1);
  assert.deepEqual(idsUnder(bare.tree, "steps-body"), ["steps-main"]);
  assert.equal(classOf(bare.recipes["steps-body"]), STEPS_NUMBERED_BODY_ALONE_CLASS);
});

test("steps numbered preset: the present layouts ignore the photo and the buttons", () => {
  for (const layout of ["horizontal", "vertical", "cards"] as const) {
    assert.deepEqual(
      stepsPreset({ ...NUMBERED_INPUT, layout, photo: NUMBERED_PHOTO, ...NUMBERED_BUTTONS }),
      stepsPreset({ ...NUMBERED_INPUT, layout }),
      layout,
    );
  }
});

test("steps numbered registry: the photo and the buttons go to the component only for the numbered look, links gated", () => {
  const stored = { ...FULL.steps, photo: "content/media/x.jpg", photoAlt: pair("Χώρος", "Room"), primaryLabel: pair("Ραντεβού", "Book"), primaryHref: "/contact", secondaryLabel: pair("Κακός", "Bad"), secondaryHref: "javascript:alert(1)" };
  const propsFor = (layout: string) => {
    const element = registry.steps({ props: resolveLocale({ ...stored, layout }, "el"), locale: "el", as: "h2", readers: doctorReaders });
    return (element as ReactElement<Record<string, unknown>>).props;
  };
  const numbered = propsFor("numbered");
  assert.deepEqual(numbered.photo, {
    src: "content/media/x.jpg",
    url: doctorReaders.mediaUrl("content/media/x.jpg"),
    width: doctorReaders.mediaDimensions("content/media/x.jpg")?.width ?? null,
    height: doctorReaders.mediaDimensions("content/media/x.jpg")?.height ?? null,
    alt: "Χώρος",
  });
  assert.equal(numbered.primaryHref, "/contact");
  assert.equal(numbered.primaryLabel, "Ραντεβού");
  assert.equal(numbered.secondaryHref, undefined, "an unsafe link is no address");
  const horizontal = propsFor("horizontal");
  for (const key of ["photo", "primaryLabel", "primaryHref", "secondaryLabel", "secondaryHref"]) assert.ok(!(key in horizontal), key);
});

test("steps numbered: switching back draws byte for byte the section that never had the look, its stored photo and buttons ignored", () => {
  const stored = { photo: "content/media/portrait.png", photoAlt: pair("Χώρος", "Room"), primaryLabel: pair("Ραντεβού", "Book"), primaryHref: "/contact", secondaryLabel: pair("Υπηρεσίες", "Services"), secondaryHref: "/services" };
  assert.notEqual(renderSection("steps", { ...FULL.steps, ...stored, layout: "numbered" }), renderSection("steps", FULL.steps));
  for (const locale of ["el", "en"] as const) {
    assert.equal(renderSection("steps", { ...FULL.steps, ...stored }, { locale }), renderSection("steps", FULL.steps, { locale }), locale);
  }
});

// --- steps -----------------------------------------------------------------------------------------

test("steps: a numbered <ol>, horizontal columns by count (literal classes, base column first), the bring list with its own title", () => {
  assert.equal(stepsListClass("horizontal", 1), "mt-10 grid grid-cols-1 gap-8");
  assert.equal(stepsListClass("horizontal", 2), "mt-10 grid grid-cols-1 gap-8 md:grid-cols-2");
  assert.equal(stepsListClass("horizontal", 3), "mt-10 grid grid-cols-1 gap-8 md:grid-cols-3");
  assert.equal(stepsListClass("horizontal", 9), "mt-10 grid grid-cols-1 gap-8 md:grid-cols-4");
  assert.match(stepsListClass("cards", 2), /^mt-10 grid grid-cols-1 /);
  assert.match(stepsListClass("vertical", 2), /border-l border-border pl-8/);
  assert.deepEqual(stepEntries([{ title: " Α ", text: "" }, { title: "", text: "" }, 7]), [{ title: "Α", text: "" }]);
  assert.deepEqual(bringEntries(["  α ", "", 3, "β"]), ["α", "β"]);

  const html = renderSection("steps", FULL.steps);
  // Review round 2: role="list" keeps the list a list in Safari despite list-none, and the numbers are not hidden.
  assert.ok(html.includes('<ol role="list" class="mt-10 grid grid-cols-1 gap-8 md:grid-cols-4">'));
  assert.deepEqual([...html.matchAll(/<span class="flex size-8[^"]*">(\d+)<\/span>/g)].map((match) => match[1]), ["1", "2", "3", "4", "5"]);
  assert.ok(!/aria-hidden="true" class="flex size-8/.test(html), "no step number hidden from screen readers");
  assert.ok(html.includes('<ul role="list" class="mt-4 grid'), "the bring list stays a list too");
  assert.ok(html.includes("md:last:after:hidden"), "the joining line stops at the last step");
  // Five steps: the 4th ends the first row of four, so its line would point at empty space.
  assert.ok(html.includes("md:nth-[4n]:after:hidden"), "and at the end of every full row");
  assert.ok(html.includes(">Φέρτε μαζί σας</h3>"), "the bring list's default title");
  assert.ok(renderSection("steps", { ...FULL.steps, bringTitle: pair("Μην ξεχάσετε", "Remember") }).includes(">Μην ξεχάσετε</h3>"));
  assert.ok(!renderSection("steps", { ...FULL.steps, bring: [] }).includes("Φέρτε μαζί σας"), "no list ⇒ no list title");
  for (const layout of STEPS_LAYOUTS) assert.ok(!/translate|scale-/.test(renderSection("steps", { ...FULL.steps, layout })), layout);
});

// --- cta-band --------------------------------------------------------------------------------------

test("cta-band: book goes where the header button goes (its label unless the band names one), call to tel:, buttons ≥ 44 px", () => {
  const html = renderSection("cta-band", FULL["cta-band"]);
  const actions = doctorReaders.getSiteActions("el");
  assert.ok(actions.book && actions.call);
  assert.ok(html.startsWith('<section class="bg-surface">'), "surface is the band's default tone");
  assert.ok(html.includes(`href="${actions.book.href}"`));
  assert.ok(html.includes(`href="${actions.call.href}"`));
  assert.equal(html.match(/min-h-11/g)?.length, 2);
  if (actions.book.label) assert.ok(html.includes(actions.book.label), "the header button's own label");
  if (actions.book.external) assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  const named = renderSection("cta-band", { ...FULL["cta-band"], bookLabel: pair("Online κράτηση", "Book online"), callLabel: pair("Καλέστε", "Call"), tone: "plain" });
  assert.ok(named.includes("Online κράτηση") && named.includes("Καλέστε") && named.startsWith("<section>"));
  // Without a header button the book button falls back to DoctorAnytime and the neutral message.
  const noHeader = structuredClone(DOCTOR);
  noHeader.site.header.cta = null;
  noHeader.presence.doctoranytime = "https://www.doctoranytime.gr/example";
  assert.ok(renderSection("cta-band", FULL["cta-band"], { readers: fixedReaders(noHeader) }).includes("Κάντε κράτηση"));
});

test("cta-band: an empty title still gives the page its h1 when the band opens it (the neutral fallback)", () => {
  const html = renderSection("cta-band", { text: pair("Είμαστε εδώ.", "We are here.") }, { as: "h1" });
  assert.match(html, /<h1[^>]*>Επικοινωνήστε μαζί μας<\/h1>/);
  assert.match(renderSection("cta-band", { title: pair("", "") }, { locale: "en" }), /<h2[^>]*>Get in touch<\/h2>/);
});

test("cta-band and logo-strip: a link to a page of the site keeps the locale prefix (the export has no middleware)", () => {
  const internal = structuredClone(DOCTOR);
  assert.ok(internal.site.header.cta, "the doctor example has a header button");
  internal.site.header.cta.href = "/contact";
  const readers = fixedReaders(internal);
  const band = renderSection("cta-band", FULL["cta-band"], { readers });
  assert.ok(band.includes('href="/el/contact"'), band);
  assert.ok(!band.includes('href="/contact"') && !band.includes('target="_blank"'), "no bare path, no new tab");
  assert.ok(renderSection("cta-band", FULL["cta-band"], { readers, locale: "en" }).includes('href="/en/contact"'));
  const logos = renderSection("logo-strip", { items: [{ logo: null, name: pair("Σύλλογος", "Society"), url: "/about" }] });
  assert.ok(logos.includes('href="/el/about"') && !logos.includes('target="_blank"'), logos);
  // A path the owner already wrote with its locale is not prefixed twice.
  internal.site.header.cta.href = "/el/contact";
  assert.ok(renderSection("cta-band", FULL["cta-band"], { readers: fixedReaders(internal) }).includes('href="/el/contact"'));
  assert.deepEqual(
    ["/el", "/el/contact", "/en?x=1", "/en#map", "/contact", "/elegant", "/", "#top"].map(hasLocalePrefix),
    [true, true, true, true, false, false, false, false],
  );
});

// --- logo-strip ------------------------------------------------------------------------------------

test("logo-strip: the logo's text alternative is the name, an unsafe link is no link, an external one opens in a new tab", () => {
  const entries = logoStripEntries(resolveLocale(LOGO_ITEMS, "el"), doctorReaders);
  assert.deepEqual(
    entries.map((entry) => [entry.name, entry.href, entry.external, entry.url !== null]),
    [
      ["Ιατρικός Σύλλογος", "https://www.example.org", true, true],
      ["Επιστημονική Εταιρεία", null, false, false],
    ],
  );
  const row = renderSection("logo-strip", FULL["logo-strip"]);
  assert.ok(row.includes('<ul class="mt-8 flex flex-wrap items-center justify-center gap-x-10 gap-y-6">'));
  assert.match(row, /<a href="https:\/\/www\.example\.org" target="_blank" rel="noopener noreferrer" class="flex min-h-11 items-center"><img [^>]*alt="Ιατρικός Σύλλογος"/);
  assert.ok(row.includes("h-10 w-auto grayscale opacity-80 motion-safe:transition"));
  assert.ok(!row.includes("javascript:"), "the unsafe link is dropped");
  assert.ok(row.includes(">Επιστημονική Εταιρεία</span>"), "a row without a logo shows its name");
  // The list: the name is the text, so the small logo beside it is decorative.
  const list = renderSection("logo-strip", { ...FULL["logo-strip"], layout: "list" });
  assert.match(list, /<img [^>]*alt=""[^>]*class="h-8 w-auto shrink-0"/);
  assert.ok(list.includes("<span>Ιατρικός Σύλλογος</span>"));
});

test("logo-strip: a logo without a name never publishes an unnamed link, and the editor warns on its row", () => {
  // What «Πολλές εικόνες…» creates: a logo, an empty name; the owner then pastes the body's link.
  const nameless = (url: string | null) => ({ logo: "content/media/portrait.png", name: pair("", ""), url });
  const entries = logoStripEntries(resolveLocale([nameless("https://www.example.org/about"), nameless("/about"), nameless(null)], "el"), doctorReaders);
  assert.deepEqual(
    entries.map((entry) => [entry.name, entry.href]),
    [
      ["example.org", "https://www.example.org/about"],
      ["", null],
      ["", null],
    ],
  );
  for (const layout of LOGO_STRIP_LAYOUTS) {
    const html = renderSection("logo-strip", { items: [nameless("https://www.example.org/about"), nameless("/about")], layout });
    assert.equal(html.match(/<a /g)?.length, 1, `${layout}: only the link that has a name`);
    assert.ok(!html.includes("<span></span>"), `${layout}: no empty name`);
    if (layout === "logo-row") assert.match(html, /<a [^>]*><img [^>]*alt="example\.org"/);
  }
  const items = ADDED_SPECS["logo-strip"].fields.find((field) => field.name === "items");
  assert.ok(items?.kind === "list");
  const rows = [nameless(null), { ...nameless(null), name: pair("Σύλλογος", "Society") }, { logo: null, name: pair("", ""), url: null }];
  assert.deepEqual(missingAltRows(items, rows), [0], "the logo without a name, not the named one or the one without a logo");
  assert.match(missingAltWarning(items), /όνομα φορέα/);
});

// --- the editor's forms ----------------------------------------------------------------------------

test("a freshly inserted section of each layout is editable at once and renders its placeholder copy (logo-strip waits for its first logo)", () => {
  for (const type of ADDED_TYPES) {
    const spec = ADDED_SPECS[type];
    for (const card of pickerCards(spec)) {
      const props = defaultPropsFor(spec, card.variant?.value);
      assert.ok(widgetPaths(SECTION_EDITORS[type]({ props, onChange: () => {} })).length > 0, type);
      const html = renderSection(type, props);
      if (type === "logo-strip") assert.equal(html, "", "no invented memberships: nothing until the owner adds one");
      else assert.ok(html.length > 0, `${type} ${card.variant?.value ?? ""}`);
    }
  }
  assert.ok(renderSection("faq", defaultPropsFor(ADDED_SPECS.faq)).includes("Γράψτε εδώ την ερώτηση"));
  assert.ok(renderSection("steps", defaultPropsFor(ADDED_SPECS.steps)).includes("Η πρώτη σας επίσκεψη"));
});
