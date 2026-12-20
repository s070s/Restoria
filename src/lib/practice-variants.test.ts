import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { CREDENTIALS_LAYOUTS, CREDENTIALS_TONE_DEFAULT, resolveCredentialsLayout } from "@/components/sections/credentials";
import { Cv } from "@/components/sections/cv";
import { Insurance, insuranceFees } from "@/components/sections/insurance";
import { CHIP_LIST_VARIANTS } from "@/components/shared/chip-list";
import { CV_COLLAPSE_AFTER, CV_LAYOUTS, resolveCvLayout, splitCvEntries } from "@/lib/cv-layout";
import { EXPERTISE_STYLES, expertiseChips, resolveExpertiseStyle } from "@/lib/expertise-links";
import { FIELD_SPECS } from "@/lib/field-specs";
import { chipStyleVariant } from "@/lib/field-specs/practice";
import { INSURANCE_STYLES, isChipStyle, resolveInsuranceStyle } from "@/lib/insurance-style";
import { expertisePreset, type ExpertiseInput } from "@/lib/parts/presets/expertise";
import { insurancePreset } from "@/lib/parts/presets/insurance";
import {
  EXPERTISE_CHIP_CLASS,
  EXPERTISE_LINK_CHIP_CLASS,
  EXPERTISE_PORTRAIT_ALONE_CLASS,
  EXPERTISE_PORTRAIT_FIGURE_CLASS,
  EXPERTISE_PORTRAIT_SECTION_CLASS,
  SECTION_HEADING_LEFT_CLASS,
  INSURANCE_STRIP_BUTTON_CLASS,
  INSURANCE_STRIP_NAMES_CLASS,
  INSURANCE_STRIP_SECTION_CLASS,
  INSURANCE_STRIP_TITLE_CLASS,
} from "@/lib/parts/recipes";
import { createReaders, type CvEntryResolved, type Practice } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";

/**
 * The practice sections' variants (plan 34 D2, DESIGN §5.2): cv `layout` × `collapse`, credentials `layout` ×
 * `tone`, expertise / insurance `style`, and the insurance fees table. The default of every keyword renders the
 * markup before plan 34 byte for byte (the goldens hold the whole pages; here each section alone, against an
 * unset, a default and a stray value), and every other variant is checked for its own markup and for the
 * phone-width rules (a grid names its base column, long words wrap). Renders the registry entries on the doctor
 * example, the way the built site does, under the real Greek messages.
 */

// NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast.
const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));

const readers = createReaders(parseContent(doctorExample), { assertSample: false });

/** A practice section as the registry draws it, from its (already localized) props. */
function section(type: "cv" | "credentials" | "expertise" | "insurance", props: Record<string, unknown> = {}, as: "h1" | "h2" = "h2"): string {
  return render(registry[type]({ props, locale: "el", as, readers }));
}

/** Every class attribute's tokens, one list per element, from server-rendered HTML. */
function classLists(html: string): string[][] {
  return [...html.matchAll(/\sclass="([^"]*)"/g)].map((match) => match[1].split(/\s+/).filter(Boolean));
}

/** The phone-width rules every variant keeps: a grid names its base column; a responsive column count has a base. */
function assertPhoneSafe(html: string, where: string) {
  for (const classes of classLists(html)) {
    if (!classes.includes("grid")) continue;
    assert.ok(classes.some((token) => /^grid-cols-/.test(token)), `${where}: a grid without a base column: ${classes.join(" ")}`);
  }
}

const entry = (index: number): CvEntryResolved => ({ title: `Τίτλος ${index}`, subtitle: `Φορέας ${index}`, period: `20${10 + index}` });
const entries = (count: number) => Array.from({ length: count }, (_, index) => entry(index + 1));
const CV: Practice["cv"] = { education: entries(9), experience: entries(3), collaborations: [], memberships: [], publications: [] };
const cvHtml = (props: Partial<ComponentProps<typeof Cv>> = {}) =>
  render(createElement(Cv, { cv: CV, languages: [], headings: { education: "Σπουδές", experience: "Εμπειρία" }, ...props }));

// --- defaults: today's markup, whatever stray value is stored -------------------------------------------------

test("every keyword's default renders the section exactly as an unset prop does, and a stray value falls back to it", () => {
  const cases = [
    ["cv", { layout: "timeline", collapse: false }, { layout: "Two-Column", collapse: "true" }],
    ["credentials", { layout: "timeline", tone: "surface" }, { layout: 3, tone: "dark" }],
    ["expertise", { style: "chips" }, { style: "CHECKLIST" }],
    ["insurance", { style: "chips", fees: [] }, { style: null, fees: "50 €" }],
  ] as const;
  for (const [type, defaults, stray] of cases) {
    const bare = section(type);
    assert.ok(bare.length > 0, `${type}: the doctor example has data for it`);
    assert.equal(section(type, defaults), bare, `${type}: the stored defaults`);
    assert.equal(section(type, stray), bare, `${type}: stray values`);
  }
});

test("the defaults keep the markup before plan 34: cv timeline, surface credentials, chip lists", () => {
  const cv = section("cv");
  assert.ok(cv.includes('<ol class="mt-4 space-y-5 border-l border-border pl-6">'), "cv: the bordered timeline");
  assert.ok(!cv.includes("<details"), "cv: nothing collapsed");
  assert.ok(
    section("cv", { headings: { education: "Σπουδές" } }).includes('<h3 class="text-xs font-medium tracking-[0.25em] text-gold case-labels">Σπουδές</h3>'),
    "cv: group headings stay h3 under h2",
  );
  const credentials = section("credentials");
  assert.ok(credentials.startsWith('<section class="bg-surface">'), "credentials: the tinted band");
  assert.ok(credentials.includes('<ol class="mt-8 space-y-6 border-l border-border pl-6">'), "credentials: the timeline");
  for (const type of ["expertise", "insurance"] as const) {
    assert.ok(section(type).includes('<div class="mt-8 flex flex-wrap justify-center gap-3"'), `${type}: chips`);
  }
  assert.ok(!section("insurance").includes("<table"), "insurance: no fees, no table");
});

// --- cv -----------------------------------------------------------------------------------------------------

test("cv two-column: the groups sit in a one-column grid that becomes two from md, entries unchanged", () => {
  const html = section("cv", { layout: "two-column" });
  assert.ok(html.includes('<div class="grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2">'), html);
  assert.ok(html.includes('<div class="min-w-0">'), "each group can shrink inside its column");
  const timeline = section("cv");
  for (const { title } of readers.getPractice("el").cv.education) assert.ok(html.includes(title) && timeline.includes(title), title);
  assertPhoneSafe(html, "cv two-column");
});

test("cv compact: one line per entry, «period · title — subtitle», no display-size titles", () => {
  const html = cvHtml({ layout: "compact" });
  assert.ok(html.includes('<ol class="mt-4 space-y-2">'), html);
  assert.ok(
    html.includes(
      '<li class="text-sm"><span class="text-gold">2011 · </span><span class="font-medium text-foreground">Τίτλος 1</span><span class="text-muted-foreground"> — Φορέας 1</span></li>',
    ),
    html,
  );
  assert.ok(!html.includes("font-display text-lg"), "no timeline title");
  const bare = render(createElement(Cv, { cv: { ...CV, education: [{ title: "Μόνο τίτλος", subtitle: null, period: null }] }, languages: [], layout: "compact" }));
  assert.ok(bare.includes('<li class="text-sm"><span class="font-medium text-foreground">Μόνο τίτλος</span></li>'), "no period, no subtitle: just the title");
});

test(`cv collapse: a group longer than ${CV_COLLAPSE_AFTER} shows its first ${CV_COLLAPSE_AFTER}, the rest behind a native «Εμφάνιση όλων (n)»`, () => {
  for (const layout of CV_LAYOUTS) {
    const html = cvHtml({ layout, collapse: true });
    assert.equal(html.match(/<details/g)?.length, 1, `${layout}: only the 9-entry group collapses, the 3-entry one does not`);
    assert.ok(html.includes('<summary class="cursor-pointer py-2 text-sm font-medium text-gold">Εμφάνιση όλων (9)</summary>'), `${layout}: ${html}`);
    const details = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    assert.ok(details.includes(`start="${CV_COLLAPSE_AFTER + 1}"`), `${layout}: the hidden list keeps counting`);
    for (const index of [7, 8, 9]) assert.ok(details.includes(`Τίτλος ${index}<`), `${layout}: entry ${index} is behind the summary`);
    for (const index of [1, 6]) assert.ok(!details.includes(`Τίτλος ${index}<`), `${layout}: entry ${index} is shown`);
    assertPhoneSafe(html, `cv ${layout} collapsed`);
  }
  assert.ok(!cvHtml({ collapse: false }).includes("<details"), "off: every entry shown");
  assert.ok(!section("cv", { collapse: true }).includes("<details"), "the doctor example's groups are short: nothing to collapse");
});

test("splitCvEntries: hides only past the limit, and only when asked", () => {
  assert.deepEqual(splitCvEntries([1, 2, 3], true), { shown: [1, 2, 3], hidden: [] });
  assert.deepEqual(splitCvEntries(entries(CV_COLLAPSE_AFTER), true).hidden, []);
  const long = entries(CV_COLLAPSE_AFTER + 2);
  assert.deepEqual(splitCvEntries(long, true), { shown: long.slice(0, CV_COLLAPSE_AFTER), hidden: long.slice(CV_COLLAPSE_AFTER) });
  assert.deepEqual(splitCvEntries(long, false), { shown: long, hidden: [] });
});

test("cv group and languages headings sit one level under the section's: h2 when the CV opens the page", () => {
  const html = render(createElement(Cv, { cv: CV, languages: ["el"], headings: { education: "Σπουδές", languages: "Γλώσσες" }, as: "h1" }));
  assert.match(html, /<h1[^>]*>/);
  assert.ok(html.includes(">Σπουδές</h2>") && html.includes(">Γλώσσες</h2>"), html);
  assert.ok(!html.includes("<h3"), "no level skipped");
});

// --- credentials --------------------------------------------------------------------------------------------

test("credentials cards: a one-column grid of bordered cards, two per row from sm, with year, title and institution", () => {
  const html = section("credentials", { layout: "cards" });
  assert.ok(html.includes('<ul class="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">'), html);
  assert.ok(!html.includes('<ol class="mt-8 space-y-6'), "no timeline");
  const credentials = readers.getPractice("el").credentials;
  assert.equal(html.match(/<li class="m-card min-w-0 rounded-xl border border-border p-5">/g)?.length, credentials.length);
  for (const credential of credentials) {
    assert.ok(html.includes(credential.title.replace(/&/g, "&amp;")), credential.title);
    if (credential.institution) assert.ok(html.includes(credential.institution.replace(/&/g, "&amp;")), credential.institution);
  }
  assertPhoneSafe(html, "credentials cards");
});

test("credentials tone: surface is the tinted band, plain adds no class at all", () => {
  assert.ok(section("credentials", { tone: "plain" }).startsWith("<section><div"), "no bg-surface, no empty class");
  assert.ok(section("credentials", { tone: "plain", layout: "cards" }).startsWith("<section><div"));
  assert.ok(section("credentials", { tone: "surface", layout: "cards" }).startsWith('<section class="bg-surface">'));
});

// --- expertise / insurance ----------------------------------------------------------------------------------

test("expertise and insurance checklist: a ChipList checklist under the same wrapper", () => {
  for (const [type, wrapper] of [
    ["expertise", '<section class="mx-auto max-w-4xl px-4 section-y text-center md:px-6">'],
    ["insurance", '<section class="mx-auto max-w-4xl px-4 section-y text-center md:px-6">'],
  ] as const) {
    const html = section(type, { style: "checklist" });
    assert.ok(html.startsWith(wrapper), `${type}: wrapper kept`);
    assert.ok(html.includes('<ul class="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-x-8 gap-y-3 text-left sm:grid-cols-2">'), html);
    assert.ok(!html.includes("flex-wrap justify-center"), `${type}: no chips`);
    assertPhoneSafe(html, `${type} checklist`);
  }
});

test("insurance fees: a captioned table «Υπηρεσία / Τιμή» under the insurers, rows by service, the note under it", () => {
  const fees = [
    { service: "Πρώτη επίσκεψη", price: "50 €" },
    { service: "Υπερηχογράφημα νεφρών & κύστεως", price: "από 80 €" },
  ];
  const html = section("insurance", { fees, feesNote: "Οι τιμές περιλαμβάνουν ΦΠΑ." });
  const table = html.slice(html.indexOf("<table"));
  assert.ok(html.indexOf("<table") > html.indexOf("flex-wrap justify-center"), "under the insurers");
  assert.ok(table.includes('<caption class="mb-4 text-center font-display text-xl">Τιμοκατάλογος</caption>'), "the default caption");
  assert.ok(table.includes('<th scope="col" class="py-2 pr-4 text-left font-medium">Υπηρεσία</th>'), table);
  assert.ok(table.includes('<th scope="col" class="py-2 text-right font-medium">Τιμή</th>'), table);
  assert.ok(table.includes('<th scope="row" class="py-3 pr-4 text-left font-normal wrap-anywhere">Υπερηχογράφημα νεφρών &amp; κύστεως</th>'), "long names wrap");
  // Review round 2: `break-words` does not shrink an auto-width table, so one long word pushed a 320 px page sideways.
  // `wrap-anywhere` lets the name column shrink, and the box scrolls the table on its own if a price is still too wide.
  assert.ok(html.includes('<div class="mx-auto mt-8 max-w-2xl overflow-x-auto text-left"><table'), "the table scrolls inside its box");
  assert.ok(table.includes(">από 80 €</td>"), table);
  assert.ok(table.includes('<p class="mt-3 text-xs text-muted-foreground">Οι τιμές περιλαμβάνουν ΦΠΑ.</p>'), "the note under the table");
  assert.ok(section("insurance", { fees, feesTitle: "Τιμές" }).includes(">Τιμές</caption>"), "a caption of its own");
  assert.ok(!section("insurance", { fees, feesNote: "  " }).includes("text-xs text-muted-foreground"), "a blank note, none");
  assert.ok(section("insurance", { fees, style: "checklist" }).includes("<table"), "with either list style");
});

test("insurance renders with insurers or fees, and with neither renders nothing", () => {
  const fees = [{ service: "Επίσκεψη", price: "50 €" }];
  const onlyFees = render(createElement(Insurance, { insurance: [], fees }));
  assert.ok(onlyFees.includes("<table") && onlyFees.includes("<h2"), "a private practice: the heading and the prices");
  assert.ok(!onlyFees.includes("flex-wrap") && !onlyFees.includes("<ul"), "no empty insurer list");
  // No insurer: the heading must not claim that insurance is accepted, whatever the stored title says.
  const stored = render(createElement(Insurance, { insurance: [], fees, kicker: "Ασφάλιση", title: "Αποδεκτοί φορείς / ασφάλειες" }));
  assert.doesNotMatch(stored, /Ασφάλιση|Αποδεκτοί φορείς|class="kicker"/);
  assert.match(stored, /<h2[^>]*>Τιμοκατάλογος<\/h2>/, "the fees title is the heading");
  assert.ok(stored.includes('<caption class="sr-only">Τιμοκατάλογος</caption>'), "the caption is not drawn twice");
  assert.match(render(createElement(Insurance, { insurance: [], fees, feesTitle: "Τιμές" })), /<h2[^>]*>Τιμές<\/h2>/);
  assert.equal(render(createElement(Insurance, { insurance: [] })), "");
  assert.equal(render(createElement(Insurance, { insurance: [], fees: insuranceFees([{ service: " ", price: "50 €" }]) })), "");
});

test("insuranceFees keeps rows with a service name, trimmed; anything malformed is no row", () => {
  assert.deepEqual(insuranceFees(undefined), []);
  assert.deepEqual(insuranceFees("50 €"), []);
  assert.deepEqual(insuranceFees({ service: "x" }), []);
  assert.deepEqual(
    insuranceFees([{ service: " Επίσκεψη ", price: " 50 € " }, { service: "", price: "10 €" }, null, "x", { service: 3 }, { service: "Χωρίς τιμή" }]),
    [
      { service: "Επίσκεψη", price: "50 €" },
      { service: "Χωρίς τιμή", price: "" },
    ],
  );
});

// --- specs: the editor offers exactly what the renderers draw ----------------------------------------------

test("the practice specs' variants list the renderers' keywords, in order, with the renderers' defaults", () => {
  const options = (type: string) => FIELD_SPECS[type].variant?.options.map((option) => option.value);
  assert.deepEqual(options("cv"), [...CV_LAYOUTS]);
  assert.equal(FIELD_SPECS.cv.variant?.default, resolveCvLayout(undefined));
  assert.deepEqual(options("credentials"), [...CREDENTIALS_LAYOUTS]);
  assert.equal(FIELD_SPECS.credentials.variant?.default, resolveCredentialsLayout(undefined));
  assert.deepEqual(options("expertise"), [...EXPERTISE_STYLES]);
  assert.deepEqual(options("insurance"), [...INSURANCE_STYLES]);
  assert.equal(FIELD_SPECS.insurance.variant?.options.at(-1)?.label, "Λωρίδα με ονόματα");
  for (const field of ["linkLabel", "linkHref"]) {
    const found = FIELD_SPECS.insurance.fields.find((candidate) => candidate.name === field);
    assert.deepEqual(found?.showIf, { variants: ["strip"] }, field);
    assert.ok(!FIELD_SPECS.expertise.fields.some((candidate) => candidate.name === field), `expertise has no ${field}`);
  }
  for (const type of ["expertise", "insurance"]) {
    assert.equal(FIELD_SPECS[type].variant?.name, "style", type);
    assert.equal(FIELD_SPECS[type].variant?.default, "chips", type);
  }
  const tone = FIELD_SPECS.credentials.fields.find((field) => field.name === "tone");
  assert.ok(tone?.kind === "choice" && tone.default === CREDENTIALS_TONE_DEFAULT && tone.group === "style");
  const collapse = FIELD_SPECS.cv.fields.find((field) => field.name === "collapse");
  assert.ok(collapse?.kind === "toggle" && collapse.default === false && collapse.group === "style");
  const fees = FIELD_SPECS.insurance.fields.find((field) => field.name === "fees");
  assert.ok(fees?.kind === "list");
  assert.deepEqual(fees.fields.map((field) => field.name), ["service", "price"]);
  assert.deepEqual(fees.newItem, { service: { el: "", en: "" }, price: { el: "", en: "" } });
});

test("every variant of the four specs renders on the doctor example at both heading levels, phone-safe", () => {
  for (const type of ["cv", "credentials", "expertise", "insurance"] as const) {
    const variant = FIELD_SPECS[type].variant;
    assert.ok(variant, type);
    for (const option of variant.options) {
      for (const as of ["h1", "h2"] as const) {
        const html = section(type, { [variant.name]: option.value }, as);
        assert.ok(html.includes(`<${as}`), `${type} ${option.value} ${as}`);
        assertPhoneSafe(html, `${type} ${option.value}`);
      }
    }
  }
});

// ---- the look options of the two lists (RS-UI-S03) ------------------------------------------------------------------

test("chipStyleVariant: with no extra look it is the two shared ones, and the expertise spec adds only its portrait look", () => {
  const variant = chipStyleVariant("περιγραφή", "περισσότερα");
  assert.deepEqual(variant, chipStyleVariant("περιγραφή", "περισσότερα", []));
  assert.deepEqual(variant.options.map((option) => option.value), ["chips", "checklist"]);
  assert.deepEqual(variant.options.map((option) => option.label), ["Ετικέτες", "Λίστα ελέγχου"]);
  assert.equal(variant.default, "chips");
  const expertise = FIELD_SPECS.expertise.variant!;
  assert.deepEqual(expertise.options.map((option) => [option.value, option.label]), [["chips", "Ετικέτες"], ["checklist", "Λίστα ελέγχου"], ["portrait", "Θέματα δίπλα στο πορτρέτο"]]);
  assert.deepEqual(expertise, chipStyleVariant(expertise.description, expertise.more!, expertise.options.slice(2)), "the two shared looks, then the portrait");
});

test("chipStyleVariant: an extra look comes after the two shared ones and the default stays the chips", () => {
  const variant = chipStyleVariant("δ", "μ", [{ value: "x", label: "X", schematic: [] }]);
  assert.deepEqual(variant.options.map((option) => option.value), ["chips", "checklist", "x"]);
  assert.equal(variant.default, "chips");
});

// ---- insurance: the «Λωρίδα με ονόματα» strip (RS-UI-S03) -----------------------------------------------------------

const STRIP_MESSAGES = { kicker: "Ασφάλιση", title: "Αποδεκτοί φορείς / ασφάλειες", feesTitle: "Τιμοκατάλογος", service: "Υπηρεσία", price: "Τιμή" };
type StripNode = { id: string; kind: string; props?: { role?: string; text?: string }; children?: StripNode[] };
const stripInput = (over: Partial<Parameters<typeof insurancePreset>[0]> = {}): Parameters<typeof insurancePreset>[0] => ({
  names: ["Alpha Ασφάλεια", "Beta Ταμείο"],
  style: "strip",
  size: null,
  fees: [],
  messages: STRIP_MESSAGES,
  ...over,
});
const stripPresetOf = (over: Partial<Parameters<typeof insurancePreset>[0]> = {}) => {
  const preset = insurancePreset(stripInput(over));
  assert.ok(preset);
  return preset;
};
const stripNode = (node: StripNode, id: string): StripNode | undefined => (node.id === id ? node : node.children?.map((child) => stripNode(child, id)).find(Boolean));
const stripChildren = (preset: ReturnType<typeof stripPresetOf>, id: string) => (stripNode(preset.tree as StripNode, id)?.children ?? []).map((child) => child.id);

test("insurance style: chips (the default), checklist and strip, the first two the chip lists' own", () => {
  assert.deepEqual([...INSURANCE_STYLES], ["chips", "checklist", "strip"]);
  assert.deepEqual(INSURANCE_STYLES.slice(0, 2), [...CHIP_LIST_VARIANTS]);
  for (const style of INSURANCE_STYLES) assert.equal(resolveInsuranceStyle(style), style);
  for (const value of [undefined, null, "", "Strip", 3, {}]) assert.equal(resolveInsuranceStyle(value), "chips", JSON.stringify(value));
  assert.ok(isChipStyle("chips") && isChipStyle("checklist") && !isChipStyle("strip"));
});

test("insurance strip: one row with the title, the names as a focusable named list and the button", () => {
  const preset = stripPresetOf({ title: "Συνεργαζόμαστε με", linkLabel: "Κλείστε ραντεβού", linkHref: "/contact" });
  assert.equal(preset.recipes.insurance, INSURANCE_STRIP_SECTION_CLASS);
  assert.deepEqual(stripChildren(preset, "insurance"), ["insurance-strip"]);
  assert.deepEqual(stripChildren(preset, "insurance-strip"), ["insurance-strip-title", "insurance-strip-names", "insurance-strip-button"]);
  assert.equal(preset.recipes["insurance-strip-title"], INSURANCE_STRIP_TITLE_CLASS);
  const title = stripNode(preset.tree as StripNode, "insurance-strip-title");
  assert.deepEqual(title?.props, { role: "title", text: "Συνεργαζόμαστε με" });
  assert.deepEqual(preset.recipes["insurance-strip-names"], {
    className: INSURANCE_STRIP_NAMES_CLASS,
    tag: "ul",
    attributes: { tabIndex: "0", "aria-label": "Συνεργαζόμαστε με" },
  });
  assert.deepEqual(stripChildren(preset, "insurance-strip-names"), ["insurance-strip-name-0", "insurance-strip-name-1"]);
  assert.equal((preset.recipes["insurance-strip-name-0"] as { tag?: string }).tag, "li");
  assert.equal(preset.recipes["insurance-strip-button"], INSURANCE_STRIP_BUTTON_CLASS);
  assert.ok(!JSON.stringify(preset.tree).includes('"image"'), "names only, never logos");
  assert.match(INSURANCE_STRIP_NAMES_CLASS, /focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/, "the focused list shows the site's ring");
});

test("insurance strip: the drawn list holds only list items, one per insurer (axe «list»)", () => {
  const html = section("insurance", { style: "strip" });
  const list = html.match(/<ul[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? "";
  assert.match(list, /^(<li>[^<]+<\/li>)+$/, list);
});

test("insurance strip: the title falls back to the messages', and the button needs both a label and a link", () => {
  assert.equal(stripNode(stripPresetOf().tree as StripNode, "insurance-strip-title")?.props?.text, "Αποδεκτοί φορείς / ασφάλειες");
  for (const over of [{}, { linkLabel: "Ραντεβού" }, { linkHref: "/contact" }, { linkLabel: "  ", linkHref: "/contact" }]) {
    assert.deepEqual(stripChildren(stripPresetOf(over), "insurance-strip"), ["insurance-strip-title", "insurance-strip-names"], JSON.stringify(over));
  }
});

test("insurance strip: the fees follow the row; with no names it is the chips' fees-only tree", () => {
  const fees = [{ service: "Πρώτη επίσκεψη", price: "50 €" }];
  const preset = stripPresetOf({ fees });
  assert.deepEqual(stripChildren(preset, "insurance"), ["insurance-strip", "fees"]);
  assert.deepEqual(
    insurancePreset(stripInput({ names: [], fees, linkLabel: "Ραντεβού", linkHref: "/contact" })),
    insurancePreset(stripInput({ names: [], fees, style: "chips" })),
  );
  assert.equal(insurancePreset(stripInput({ names: [] })), null);
});

test("insurance registry: the strip hands its button's label and safe link; no other look gets either key, and expertise keeps the chip styles", () => {
  const handed = (type: "insurance" | "expertise", props: Record<string, unknown>) =>
    (registry[type]({ props, locale: "el", as: "h2", readers }) as ReactElement<Record<string, unknown>>).props;
  const strip = handed("insurance", { style: "strip", linkLabel: "Ραντεβού", linkHref: "/contact" });
  assert.equal(strip.style, "strip");
  assert.equal(strip.linkLabel, "Ραντεβού");
  assert.equal(strip.linkHref, "/contact");
  assert.equal(handed("insurance", { style: "strip", linkLabel: "Ραντεβού", linkHref: "javascript:alert(1)" }).linkHref, undefined);
  for (const style of ["chips", "checklist", undefined, "stray"]) {
    const other = handed("insurance", { style, linkLabel: "x", linkHref: "/x" });
    assert.ok(!("linkLabel" in other) && !("linkHref" in other), String(style));
  }
  assert.equal(handed("expertise", { style: "strip" }).style, "chips", "the strip is the insurance section's own");
  assert.equal(handed("expertise", { style: "checklist" }).style, "checklist");
});

test("insurance strip: switching the look off again draws byte for byte the section that never had it (RS-UI-S03)", () => {
  for (const never of [{}, { title: "Τίτλος", fees: [{ service: "Πρώτη επίσκεψη", price: "50 €" }] }]) {
    const switched: Record<string, unknown> = { ...never, style: "strip", linkLabel: "Ραντεβού", linkHref: "/contact" };
    assert.notEqual(section("insurance", switched), section("insurance", never), "the strip draws something else");
    delete switched.style;
    assert.equal(section("insurance", switched), section("insurance", never), "a stored button changes nothing without the strip");
  }
});

// --- expertise «portrait» (RS-UI-S13) -------------------------------------------------------------------------------

test("expertise styles: the shared chip styles first, then 'portrait'; chips unless named exactly", () => {
  assert.deepEqual([...EXPERTISE_STYLES], ["chips", "checklist", "portrait"]);
  assert.deepEqual(EXPERTISE_STYLES.slice(0, 2), [...CHIP_LIST_VARIANTS]);
  for (const value of [undefined, null, "", "Portrait", 2]) assert.equal(resolveExpertiseStyle(value), "chips", String(value));
  assert.equal(resolveExpertiseStyle("portrait"), "portrait");
});

test("expertiseChips: a topic links to the service page of the same name, whatever its case, accents or spare spaces", () => {
  const pages = [
    { name: "ΥΠΕΡΗΧΟΣ ΚΑΡΔΙΑΣ", path: "/services/echo" },
    { name: "Υπέρηχος καρδιάς", path: "/services/second" },
    { name: " Δοκιμασία  κοπώσεως ", path: "/services/stress" },
  ];
  assert.deepEqual(expertiseChips(["Υπέρηχος καρδιάς", "Holter"], pages), [
    { name: "Υπέρηχος καρδιάς", href: "/services/echo" },
    { name: "Holter", href: null },
  ]);
  assert.equal(expertiseChips(["δοκιμασια κοπωσεως"], pages)[0].href, "/services/stress");
  assert.equal(expertiseChips(["Καΐκι"], [{ name: "ΚΑΙΚΙ", path: "/services/boat" }])[0].href, "/services/boat");
  assert.deepEqual(expertiseChips([], pages), []);
});

type ExpertiseNode = { id: string; kind: string; props?: { link?: { href: string }; text?: string }; children?: ExpertiseNode[] };
const expertiseNode = (node: ExpertiseNode, id: string): ExpertiseNode | undefined =>
  node.id === id ? node : node.children?.map((child) => expertiseNode(child, id)).find(Boolean);
const expertiseIds = (tree: unknown, id: string) => (expertiseNode(tree as ExpertiseNode, id)?.children ?? []).map((child) => child.id);

const PORTRAIT = { src: "content/media/portrait.png", url: "/media/portrait.png", width: 800, height: 1000, alt: "Ο ιατρός" };
const portraitPreset = (over: Partial<ExpertiseInput> = {}) => {
  const preset = expertisePreset({
    names: ["Ηχοκαρδιογράφημα", "Holter"],
    chips: [{ name: "Ηχοκαρδιογράφημα", href: "/services/echo" }, { name: "Holter", href: null }],
    style: "portrait",
    size: null,
    messages: { kicker: "K", title: "T" },
    intro: "Λίγα λόγια.",
    portrait: PORTRAIT,
    doctorName: "Α. Παπαδόπουλος",
    specialty: "Καρδιολόγος",
    ...over,
  });
  assert.ok(preset);
  return preset;
};

test("expertise portrait: the figure comes first and moves right from md; the heading, left-aligned with its text, then the chips", () => {
  const preset = portraitPreset();
  assert.equal(preset.recipes.expertise, EXPERTISE_PORTRAIT_SECTION_CLASS);
  assert.deepEqual(expertiseIds(preset.tree, "expertise-grid"), ["expertise-portrait", "expertise-text"]);
  assert.ok(EXPERTISE_PORTRAIT_FIGURE_CLASS.includes("md:order-last"));
  assert.deepEqual(expertiseIds(preset.tree, "expertise-text"), ["expertise-heading", "expertise-size"]);
  assert.deepEqual(expertiseIds(preset.tree, "expertise-size"), ["expertise-chips"]);
  assert.equal(preset.recipes["expertise-heading"], SECTION_HEADING_LEFT_CLASS);
  assert.ok(expertiseNode(preset.tree as ExpertiseNode, "expertise-heading-subtitle"));
});

test("expertise portrait: a chip with a page is a 44 px page link, one without a plain span", () => {
  const preset = portraitPreset();
  const linked = preset.recipes["expertise-chip-0-link"] as { className: string; tag: string; pageLink?: boolean };
  assert.deepEqual([linked.className, linked.tag, linked.pageLink], [EXPERTISE_LINK_CHIP_CLASS, "a", true]);
  assert.ok(EXPERTISE_LINK_CHIP_CLASS.includes("min-h-11"));
  assert.equal(expertiseNode(preset.tree as ExpertiseNode, "expertise-chip-0-link")?.props?.link?.href, "/services/echo");
  assert.deepEqual(preset.recipes["expertise-chip-1-link"], { className: EXPERTISE_CHIP_CLASS, tag: "span" });
});

test("expertise portrait: the figure holds the photo and the name and specialty, each only when there; none of them, no figure", () => {
  const full = portraitPreset();
  assert.deepEqual(expertiseIds(full.tree, "expertise-portrait"), ["expertise-portrait-frame", "expertise-portrait-caption"]);
  assert.deepEqual(expertiseIds(full.tree, "expertise-portrait-caption"), ["expertise-portrait-name", "expertise-portrait-role"]);
  assert.deepEqual(expertiseIds(portraitPreset({ portrait: null, specialty: " " }).tree, "expertise-portrait-caption"), ["expertise-portrait-name"]);
  assert.deepEqual(expertiseIds(portraitPreset({ doctorName: "", specialty: undefined }).tree, "expertise-portrait"), ["expertise-portrait-frame"]);
  const alone = portraitPreset({ portrait: null, doctorName: "", specialty: "" });
  assert.deepEqual(expertiseIds(alone.tree, "expertise-grid"), ["expertise-text"]);
  assert.equal((alone.recipes["expertise-grid"] as { className: string }).className, EXPERTISE_PORTRAIT_ALONE_CLASS);
});

test("expertise registry: chips, text, portrait, name and specialty go to the component only for the portrait look", () => {
  const stored = { intro: "Λίγα λόγια.", portrait: "content/media/portrait.png", portraitAlt: "Ο ιατρός" };
  const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false });
  const propsFor = (style: string) =>
    (registry.expertise({ props: { ...stored, style }, locale: "el", as: "h2", readers }) as ReactElement<Record<string, unknown>>).props;
  const portrait = propsFor("portrait");
  const practice = readers.getPractice("el");
  assert.deepEqual(portrait.chips, expertiseChips(practice.expertise, readers.getServicePages("el")));
  assert.equal(portrait.intro, "Λίγα λόγια.");
  assert.equal(portrait.doctorName, practice.doctorName);
  assert.equal(portrait.specialty, practice.specialty);
  assert.deepEqual(portrait.portrait, {
    src: stored.portrait,
    url: readers.mediaUrl(stored.portrait),
    width: readers.mediaDimensions(stored.portrait)?.width ?? null,
    height: readers.mediaDimensions(stored.portrait)?.height ?? null,
    alt: "Ο ιατρός",
  });
  const chips = propsFor("chips");
  for (const key of ["chips", "intro", "portrait", "doctorName", "specialty"]) assert.ok(!(key in chips), key);
});

test("expertise portrait: switching the look off again draws byte for byte the section that never had it (RS-UI-S13)", () => {
  for (const never of [{}, { title: "Τίτλος" }]) {
    const switched: Record<string, unknown> = { ...never, style: "portrait", intro: "Λίγα λόγια.", portrait: "content/media/portrait.png", portraitAlt: "Ο ιατρός" };
    assert.notEqual(section("expertise", switched), section("expertise", never), "the portrait look draws something else");
    delete switched.style;
    assert.equal(section("expertise", switched), section("expertise", never), "a stored text and portrait change nothing without the look");
  }
});
