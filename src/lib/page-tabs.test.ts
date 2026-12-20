import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createElement } from "react";
import { OutlinePopoverBody } from "@/app/admin/panels/outline-popover";
import { renderToStaticMarkup } from "react-dom/server";
import { LoadingScreen, SLOW_LOAD_MS, startSlowTimer } from "@/app/admin/AdminApp";
import { PageSelect, PageTabs } from "@/app/admin/panels/page-tabs";
import { PALETTE_COMPACT_PLACEHOLDER, PALETTE_COMPACT_QUERY } from "@/app/admin/ui-kit/command-palette";
import { UI_KIT_STYLES } from "@/app/admin/ui-kit/styles";
import { ACTIVE_MENU_WIDTH, STRIP_GAP, TAB_GAP, estimateTabWidth, measureTabWidths, morePagesRows, pageStripLayout, splitPageTabs } from "@/lib/page-tab-split";
import type { PanelProps } from "@/app/admin/panels/panel-props";
import { pageListNames } from "@/app/admin/page-settings";
import type { Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * The toolbar's page tabs and the «Ενότητες» popover (plan 62 Phase 5, PHASE5 §1.1 and §1.5): their hooks
 * (`data-page-slug`, «Ενέργειες σελίδας: …», «+ Νέα σελίδα», the outline's rows and «+»), and a read-only site.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

function props(content: Content, slug = "home"): PanelProps {
  const noop = () => undefined;
  const activePage = content.pages.find((page) => page.slug === slug) ?? null;
  return {
    panes: { focusRequest: null, onFocusHandled: noop },
    pages: { activePage, choosePage: noop, selection: null },
    siteMedia: {},
    content,
    locale: "el",
    advanced: false,
    setAdvanced: noop,
    activeBlockId: null,
    setActiveBlockId: noop,
    openBlock: noop,
  } as unknown as PanelProps;
}

const editor = (readOnly: boolean) => ({
  readOnly,
  select: () => undefined,
  commit: () => undefined,
  sectionCommand: () => undefined,
  openInsert: () => undefined,
  unassignedCommand: () => undefined,
  dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false },
});

test("the page tabs: one per page, the active one current with its ⋯ menu, then «+ Νέα σελίδα»", () => {
  const html = editorHtml(createElement(PageTabs, props(DOCTOR, "about")), editor(false));
  assert.match(html, /<nav class="page-tabs" aria-label="Σελίδες">/);
  const slugs = [...html.matchAll(/data-page-slug="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(slugs, DOCTOR.pages.map((page) => page.slug));
  assert.match(html, /data-page-slug="about" aria-current="page"/);
  const name = pageListNames(DOCTOR.pages)[DOCTOR.pages.findIndex((page) => page.slug === "about")];
  assert.equal(html.split('aria-label="Ενέργειες σελίδας: ').length - 1, 1, "one menu: the active page's");
  assert.ok(html.includes(`Ενέργειες σελίδας: ${name}`));
  assert.ok(html.includes(">+ Νέα σελίδα</button>"));
});

test("a read-only site: the tabs choose a page, nothing else", () => {
  const html = editorHtml(createElement(PageTabs, props(DOCTOR)), editor(true));
  assert.ok(!html.includes("Ενέργειες σελίδας"));
  assert.ok(!html.includes("Νέα σελίδα"));
  assert.ok(html.includes('data-page-slug="home"'));
});

test("the popover: the active page's outline with its «+» points, a one-step keyboard hint, «Χωρίς θέση» when needed", () => {
  const html = editorHtml(createElement(OutlinePopoverBody, { ...props(DOCTOR), onDone: () => undefined }), editor(false));
  const home = DOCTOR.pages.find((page) => page.slug === "home")!;
  assert.match(html, /Ενότητες της «/);
  assert.equal((html.match(/class="outline-select"/g) ?? []).length, home.sections.length);
  assert.ok(html.includes(`Προσθήκη ενότητας στη θέση ${home.sections.length + 1}`), "the last «+»");
  assert.ok(html.includes("data-outline-add"));
  assert.ok(html.includes("το Enter σε μια ενότητα ανοίγει τις ρυθμίσεις της"));
  assert.ok(!html.includes("Χωρίς θέση"), "nothing unplaced in the example");
  const withLoose = { ...DOCTOR, unassigned: [home.sections[0]] } as Content;
  assert.ok(editorHtml(createElement(OutlinePopoverBody, { ...props(withLoose), onDone: () => undefined }), editor(false)).includes("Χωρίς θέση"));
});

/** Twelve pages with names about as long as «Πολιτική Απορρήτου». */
const TWELVE_LABELS = Array.from({ length: 12 }, (_, index) => `Σελίδα νούμερο ${index + 1}`);
const MORE_WIDTH = estimateTabWidth("Περισσότερες σελίδες (12)");

test("UXF-31: twelve pages in a 900 px strip: the overflow goes into the menu and the active page stays drawn", () => {
  const input = { labels: TWELVE_LABELS, available: 900, reserved: estimateTabWidth("+ Νέα σελίδα") + ACTIVE_MENU_WIDTH, moreWidth: MORE_WIDTH };
  const first = splitPageTabs({ ...input, activeIndex: 0 });
  assert.ok(first.hidden.length > 0 && first.shown.length > 0, "some pages are drawn and some are in the menu");
  assert.deepEqual([...first.shown, ...first.hidden].sort((one, other) => one - other), TWELVE_LABELS.map((_, index) => index), "every page is in exactly one place");
  assert.deepEqual(first.hidden, [...first.hidden].sort((one, other) => one - other), "the menu keeps the page order");
  const last = splitPageTabs({ ...input, activeIndex: 11 });
  assert.ok(last.shown.includes(11), "the active page is drawn, even the twelfth");
  assert.ok(!last.hidden.includes(11));
  const drawn = last.shown.reduce((sum, index) => sum + estimateTabWidth(TWELVE_LABELS[index]) + TAB_GAP, 0);
  assert.ok(drawn + input.reserved + MORE_WIDTH + STRIP_GAP <= 900, "what is drawn, «+ Νέα σελίδα» and the menu button fit the strip");
});

test("UXF-31: pages that fit have no menu; a strip too small for any page still draws the active one", () => {
  const roomy = splitPageTabs({ labels: TWELVE_LABELS.slice(0, 4), activeIndex: 1, available: 900, reserved: 200, moreWidth: MORE_WIDTH });
  assert.deepEqual(roomy, { shown: [0, 1, 2, 3], hidden: [], select: false });
  const tiny = splitPageTabs({ labels: TWELVE_LABELS, activeIndex: 5, available: 50, reserved: 200, moreWidth: MORE_WIDTH });
  assert.equal(tiny.select, true, "not even the active tab fits: the select takes over");
  const none = splitPageTabs({ labels: TWELVE_LABELS, activeIndex: -1, available: 50, reserved: 200, moreWidth: MORE_WIDTH });
  assert.deepEqual(none.shown, []);
});

const LONG_ACTIVE = ["Αρχική", "Ο Ιατρός", "Όλες οι υπηρεσίες", "Ο Χώρος", "Επικοινωνία", "Πολιτική Απορρήτου", "Όροι Χρήσης", "Πολιτική Cookies"];
const addLabel = "+ Νέα σελίδα";
const moreLabel = (count: number) => `Περισσότερες σελίδες (${count})`;
const strip = (overrides: Partial<Parameters<typeof pageStripLayout>[0]>) =>
  pageStripLayout({ labels: LONG_ACTIVE, activeIndex: 5, stripWidth: 500, readOnly: false, phone: false, rootFontPx: 16, addLabel, moreLabel, ...overrides });

test("UXF-31 review: a tab is as wide as the browser's text size makes it (rem), not a fixed 14.4 px", () => {
  const label = "Πολιτική Απορρήτου";
  assert.equal(estimateTabWidth(label), estimateTabWidth(label, 16));
  const bigger = estimateTabWidth(label, 20);
  assert.ok(bigger >= estimateTabWidth(label, 16) * 1.2, `20 px text gives ${bigger} px, 16 px gives ${estimateTabWidth(label, 16)} px`);
  assert.equal(estimateTabWidth(label, Number.NaN), estimateTabWidth(label, 16), "a bad font size falls back to 16");
  // The same strip: what fits at 16 px text overflows at 24 px, so the split follows the size.
  const input = { labels: TWELVE_LABELS.slice(0, 6), activeIndex: 0, available: 1200, reserved: 160, moreWidth: 200 };
  assert.deepEqual(splitPageTabs({ ...input, rootFontPx: 16 }).hidden, []);
  assert.ok(splitPageTabs({ ...input, rootFontPx: 24 }).hidden.length > 0);
});

test("UXF-31 review: a strip too narrow for the open page's tab beside the buttons becomes the select (not a cut tab)", () => {
  const narrow = strip({});
  assert.equal(narrow.select, true, "500 px, «Πολιτική Απορρήτου» open: the select");
  assert.deepEqual([narrow.shown, narrow.hidden], [[], []], "the select lists every page itself: no menu beside it");
  const roomy = strip({ stripWidth: 900 });
  assert.equal(roomy.select, false);
  assert.ok(roomy.shown.includes(5), "the open page is a tab when there is room");
  const first = strip({ stripWidth: 500, activeIndex: 0 });
  assert.equal(first.select, false, "a short open page still fits at 500 px");
  assert.ok(first.hidden.length > 0 && first.shown.includes(0));
});

test("UXF-31 review: the layout: nothing measured yet draws every tab; a phone the select; read-only keeps no room for «+ Νέα σελίδα»", () => {
  const unmeasured = strip({ stripWidth: null });
  assert.deepEqual(unmeasured, { shown: LONG_ACTIVE.map((_, index) => index), hidden: [], select: false });
  assert.equal(strip({ phone: true, stripWidth: 2000 }).select, true);
  const every = LONG_ACTIVE.reduce((sum, label) => sum + estimateTabWidth(label) + TAB_GAP, 0);
  const width = every + 10;
  assert.equal(strip({ stripWidth: width, readOnly: true }).hidden.length, 0, "read-only: no add button, no ⋯, all tabs fit");
  assert.ok(strip({ stripWidth: width, readOnly: false }).hidden.length > 0, "the same strip with the add button and the ⋯ does not fit");
});

test("UXF-31 review: the slow-load timer fires once after SLOW_LOAD_MS and a cancel (unmount, retry) stops it", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let fired = 0;
    const cancel = startSlowTimer(() => (fired += 1), SLOW_LOAD_MS);
    mock.timers.tick(SLOW_LOAD_MS - 1);
    assert.equal(fired, 0, "not yet");
    mock.timers.tick(1);
    assert.equal(fired, 1, "at the limit");
    cancel();
    let cancelled = 0;
    startSlowTimer(() => (cancelled += 1), SLOW_LOAD_MS)();
    mock.timers.tick(SLOW_LOAD_MS * 2);
    assert.equal(cancelled, 0, "a cancelled timer never fires");
  } finally {
    mock.timers.reset();
  }
});

test("UXF-31: on a phone the pages are one select named «Σελίδα», with the active page chosen", () => {
  const names = pageListNames(DOCTOR.pages);
  const html = editorHtml(createElement(PageSelect, { pages: DOCTOR.pages, names, activeSlug: "about", onChoose: () => undefined }), editor(false));
  assert.match(html, /<select class="page-select field-size-[a-z]+" aria-label="Σελίδα"/, "a fixed name: the screen reader reads the value once, from the select itself");
  assert.equal((html.match(/<option\b/g) ?? []).length, DOCTOR.pages.length);
  assert.match(html, /<option value="about" selected="">/);
});

test("UXF-31: «+ Νέα σελίδα» is a pinned button of its own, outside the scrolling list of tabs", () => {
  const html = editorHtml(createElement(PageTabs, props(DOCTOR, "about")), editor(false));
  const listEnd = html.indexOf("</ul>");
  assert.ok(listEnd > 0 && html.indexOf(">+ Νέα σελίδα</button>") > listEnd, "the button comes after the list");
  assert.match(html, /\.page-tabs-scroll \{[^}]*overflow-x: auto/);
  assert.match(html, /\.page-tabs \{[^}]*overflow: hidden/);
});

test("UXF-31: the outline's «+» points take no row height and show on hover or focus; «+ Προσθήκη ενότητας» is pinned at the bottom", () => {
  const html = editorHtml(createElement(OutlinePopoverBody, { ...props(DOCTOR), onDone: () => undefined }), editor(false));
  assert.match(html, /@media \(hover: hover\) \{[^@]*\.outline-insert \{[^}]*height: 0/);
  assert.match(html, /\.outline-item:hover \.outline-insert-button, \.outline-insert:focus-within \.outline-insert-button \{[^}]*opacity: 1; pointer-events: auto/);
  assert.match(html, /@media \(hover: hover\) \{[^@]*\.outline-insert-button \{[^}]*opacity: 0; pointer-events: none/, "a hidden «+» takes no clicks");
  assert.match(html, /\.outline-popover-body > \.section-add \{[^}]*position: sticky; bottom: 0/);
});

test("UXF-31: command search under 600 px: the shortcut chips are hidden and the placeholder is the short «Αναζήτηση…»", () => {
  assert.match(UI_KIT_STYLES, /@media \(max-width: 599px\) \{[^@]*\.kit-palette-shortcut \{ display: none; \}/);
  assert.equal(PALETTE_COMPACT_PLACEHOLDER, "Αναζήτηση…");
  assert.equal(PALETTE_COMPACT_QUERY, "(max-width: 599px)");
  assert.match(UI_KIT_STYLES, new RegExp(PALETTE_COMPACT_QUERY.replace(/[()]/g, "\\$&")), "the style and the placeholder switch at the same width");
});

test("UXF-31: the loading screen names the site, shows a progress line, and after a while says it is slow", () => {
  const fresh = renderToStaticMarkup(createElement(LoadingScreen, { title: "Ιατρείο Α" }));
  assert.match(fresh, /<h1 id="admin-title" tabindex="-1">Ιατρείο Α<\/h1>/);
  assert.match(fresh, /<progress\b/);
  assert.match(fresh, /Φόρτωση του ιστότοπου Ιατρείο Α…/);
  assert.doesNotMatch(fresh, /Αργεί/);
  const slow = renderToStaticMarkup(createElement(LoadingScreen, { title: "Ιατρείο Α", slow: true }));
  assert.match(slow, /Η φόρτωση αργεί περισσότερο από το συνηθισμένο\./);
  assert.match(slow, /<button type="button"[^>]*>Δοκιμή ξανά<\/button>/, "a next step: a button that tries again");
  assert.doesNotMatch(fresh, /<button/);
  assert.doesNotMatch(slow, /Restoria τρέχει/);
  assert.equal((slow.match(/aria-label="Φόρτωση/g) ?? []).length, 0, "the progress bar does not repeat the status sentence");
  assert.equal(SLOW_LOAD_MS, 10_000);
});

// V3-2 (UXF2 B3-01)
const EIGHT_LABELS = ["Αρχική", "Ο Ιατρός", "Όλες οι υπηρεσίες", "Ο Χώρος", "Επικοινωνία", "Πολιτική Απορρήτου", "Όροι Χρήσης", "Πολιτική Cookies"];
const STABLE_INPUT = { labels: EIGHT_LABELS, available: 760, reserved: estimateTabWidth("+ Νέα σελίδα") + ACTIVE_MENU_WIDTH, moreWidth: MORE_WIDTH };

// AUD-09-a-002 / AUD-09-c-002: the evidence strip (1280 px): 635 px wide, «Περισσότερες σελίδες (9)» 184 px, buttons 111 px,
// the ten pages of the audit-full site. The widths are measured the way the browser does (Segoe UI, about 0.53 em a letter: the
// estimate leans wide), so the strip is judged on what it draws.
const AUDIT_FULL_LABELS = ["Αρχική", "Ο ιατρός", "Όλες οι υπηρεσίες", "Ο χώρος", "Επικοινωνία", "Πολιτική απορρήτου", "Όροι χρήσης", "Πολιτική cookies", "Σημειώσεις ελέγχου", "Πολυμέσα"];
const MEASURED_WIDTHS = measureTabWidths(AUDIT_FULL_LABELS, (text) => text.length * 0.53 * 0.9 * 16);
const EVIDENCE_INPUT = { labels: AUDIT_FULL_LABELS, available: 635, reserved: 111, moreWidth: 184, measuredWidths: MEASURED_WIDTHS };
const EVIDENCE_BUDGET = 635 - 111 - 184 - STRIP_GAP;
const drawnWidth = (shown: readonly number[]) => shown.reduce((sum, index) => sum + MEASURED_WIDTHS[index] + TAB_GAP, 0);

test("V3-2 changed by AUD-09-a-002: the strip fills with tabs; the open page's own room is kept only when it is not among them", () => {
  const home = splitPageTabs({ ...EVIDENCE_INPUT, activeIndex: 0 });
  assert.ok(home.shown.length >= 3, `«Αρχική» open: at least 3 tabs, got ${home.shown.length}`);
  assert.deepEqual(home.shown, home.shown.map((_, position) => position), "the tabs are the first pages, in page order");
  assert.ok(drawnWidth(home.shown) <= EVIDENCE_BUDGET, "the drawn tabs fit the budget");

  const widest = AUDIT_FULL_LABELS.reduce((best, label, index) => (MEASURED_WIDTHS[index] > MEASURED_WIDTHS[best] ? index : best), 0);
  assert.ok(widest > home.shown.length, "the widest page is behind the menu when «Αρχική» is open");
  for (const open of [widest, AUDIT_FULL_LABELS.length - 1]) {
    const split = splitPageTabs({ ...EVIDENCE_INPUT, activeIndex: open });
    assert.equal(split.select, false);
    assert.equal(split.shown[split.shown.length - 1], open, "the open page is the last tab");
    assert.ok(drawnWidth(split.shown) <= EVIDENCE_BUDGET, "the drawn widths fit the budget");
    assert.equal(split.shown.length + split.hidden.length, AUDIT_FULL_LABELS.length, "every page is in exactly one place");
    assert.equal(morePagesRows(split, open).filter((row) => !row.checked).length, split.hidden.length, "the menu count equals the hidden tabs");
    assert.ok(split.shown.includes(0), "«Αρχική» stays while it fits beside the open page");
  }
  const middle = splitPageTabs({ ...EVIDENCE_INPUT, activeIndex: 1 });
  assert.deepEqual(middle.shown, home.shown, "an open page among the first tabs changes nothing");
});

test("V3-2: measured widths replace the estimate when given", () => {
  const wide = splitPageTabs({ ...STABLE_INPUT, activeIndex: 0, measuredWidths: EIGHT_LABELS.map(() => 400) });
  const narrow = splitPageTabs({ ...STABLE_INPUT, activeIndex: 0, measuredWidths: EIGHT_LABELS.map(() => 40) });
  assert.ok(narrow.shown.length > wide.shown.length);
});

test("V3-2 review: «Περισσότερες σελίδες (n)» lists the open page, checked, at its place when the strip draws it out of order", () => {
  const last = splitPageTabs({ ...STABLE_INPUT, activeIndex: 7 });
  const lastRows = morePagesRows(last, 7);
  assert.deepEqual(lastRows.map((row) => row.index), [...last.hidden, 7], "the hidden pages, then page 8 at its place");
  assert.deepEqual(lastRows.filter((row) => row.checked).map((row) => row.index), [7], "only the open page is checked");
  assert.equal(lastRows.filter((row) => !row.checked).length, last.hidden.length, "the unchecked rows are the (n) of the button");
  const home = splitPageTabs({ ...STABLE_INPUT, activeIndex: 0 });
  const homeRows = morePagesRows(home, 0);
  assert.deepEqual(homeRows.map((row) => row.index), home.hidden, "«Αρχική» is in its place in the strip: not repeated in the menu");
  assert.ok(homeRows.every((row) => !row.checked));
  assert.deepEqual(morePagesRows({ shown: [0, 1], hidden: [], select: false }, 1), [], "no menu when every tab is drawn");
});

test("AUD-09-a-002 re-audit: with the two buttons measured, «Αρχική» stays beside a long open page at 1280 px", () => {
  // Widths the sandbox editor measured: strip 635 px; tabs «Αρχική» 85, «Ο ιατρός» 82, «Όλες οι υπηρεσίες» 150, «Πολιτική απορρήτου» 165;
  // «+ Νέα σελίδα» 114 and «Περισσότερες σελίδες (10)» 190 (their estimates, 161 and 234 with the ▾, dropped «Αρχική»).
  const labels = ["Αρχική", "Ο ιατρός", "Όλες οι υπηρεσίες", "Πολιτική απορρήτου"];
  const layout = (activeIndex: number, measured: boolean) =>
    pageStripLayout({
      labels, activeIndex, stripWidth: 635, readOnly: false, phone: false, rootFontPx: 16,
      addLabel: "+ Νέα σελίδα", moreLabel: (count) => `Περισσότερες σελίδες (${count})`,
      measuredWidths: [85, 82, 150, 165],
      ...(measured ? { measuredAddWidth: 114, measuredMoreWidth: 190 } : {}),
    });
  assert.deepEqual(layout(3, true).shown, [0, 3], "«Αρχική» and the open page");
  assert.deepEqual(layout(0, true).shown, [0, 1], "page order on «Αρχική»");
  assert.deepEqual(layout(3, false).shown, [3], "the estimates alone left only the open page (the re-audit failure)");
});
