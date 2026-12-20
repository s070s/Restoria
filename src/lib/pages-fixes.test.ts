import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { SITE_GROUP_LABELS, type EditorContextValue, type SiteGroup } from "@/app/admin/editor-context";
import { finderPageSettings, finderSiteSettings } from "@/app/admin/finder-settings";
import { copyTitle, freeCopyTitle, PageDialog, PageSettings } from "@/app/admin/page-settings";
import { PREVIEW_PICK } from "@/app/admin/preview/protocol";
import { linkPrefetch } from "@/i18n/link";
import { buildEditorCommands } from "@/app/admin/shell/palette-commands";
import { matchCommands, type PaletteCommand } from "./command-search";
import type { FinderTarget } from "./editor-finder";
import { PAGE_FIELD_SPECS } from "./field-specs/page";
import { duplicatePage, menuTitleProblem, validateNewPageSlug } from "./page-ops";
import { readChildMessage } from "./preview-messages";
import { pickSelectOptions } from "./preview-post";
import type { Content } from "./schema";
import { META_DESCRIPTION_MAX, lengthNote, SEO_TITLE_MAX } from "./seo-lengths";
import { greeklishSlug } from "./slug";
import { DOCTOR_EXAMPLE, editorHtml, loadContent, sourceText } from "./test-fixtures/spec-harness";
import { ENGLISH } from "./ui-text/english";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * Plan 39, helper «pages» (audit 38 PAGES-01 … PAGES-08, SECTB-01): the menu row measuring again, the menu-title
 * warning, the page dialog, the SEO length counter, the command search's single settings, the phone panes and the
 * preview's prefetch. What needs a browser (the header row, the pane switch) is pinned in the source here and run
 * by `scripts/e2e-editor.mjs`.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

function editor(): EditorContextValue {
  return {
    host: { mode: "local", base: "/restoria/sites/a", readOnly: false, siteName: "Ιατρείο Α" },
    readOnly: false,
    setContent: () => undefined,
    select: () => undefined,
    announce: () => undefined,
    commit: () => undefined,
    dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false },
    sectionCommand: () => undefined,
    openInsert: () => undefined,
    unassignedCommand: () => undefined,
  } as unknown as EditorContextValue;
}

const settingsHtml = (content: Content, slug: string): string => {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  assert.ok(page, slug);
  return editorHtml(createElement(PageSettings, { page, content }), editor()).replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "");
};

const withPageEdit = (content: Content, slug: string, change: (page: Content["pages"][number]) => Content["pages"][number]): Content => ({
  ...content,
  pages: content.pages.map((page) => (page.slug === slug ? change(page) : page)),
});

// ---- PAGES-01 --------------------------------------------------------------------------------------------------

test("PAGES-01: the header forgets what the old menu needed when the menu's items change, and measures its row again", () => {
  const navbar = sourceText("src/components/layout/navbar.tsx");
  // RS-HEADER-POLISH: the name is part of the signature too, so an edited name measures the row again. RS-UI-C: so is the
  // header's shape, or a name the left shape had no room for stayed out after the preview switched back to the centred one.
  assert.match(navbar, /const itemsSignature = JSON\.stringify\(\[items, brand\.wordmark, centered, nameNever\]\);/);
  assert.match(
    navbar,
    /if \(measuredSignature\.current !== itemsSignature\) \{\n\s+measuredSignature\.current = itemsSignature;\n\s+needed\.current = \{ \.\.\.NOTHING_NEEDED \};\n\s+\}/,
  );
  assert.match(navbar, /\}, \[navCollapsed, nameHidden, items, itemsSignature, breakpointCrossings, centered, hasLogo, nameNever\]\);/);
});

// ---- PAGES-02 --------------------------------------------------------------------------------------------------

test("PAGES-02: an empty menu title warns while the page is in the menu, and says what to do", () => {
  assert.equal(menuTitleProblem("Συχνές ερωτήσεις"), null);
  assert.match(menuTitleProblem("  ") ?? "", /δεν εμφανίζεται στο μενού/);
  const emptied = withPageEdit(DOCTOR, "about", (page) => ({ ...page, nav: page.nav && { ...page.nav, label: { el: "", en: "" } } }));
  assert.match(settingsHtml(emptied, "about"), /save-status-warn[^>]*>Χωρίς τίτλο, η σελίδα δεν εμφανίζεται στο μενού/);
  assert.doesNotMatch(settingsHtml(DOCTOR, "about"), /Χωρίς τίτλο, η σελίδα/);
  const outOfMenu = withPageEdit(DOCTOR, "about", (page) => ({ ...page, nav: null }));
  assert.doesNotMatch(settingsHtml(outOfMenu, "about"), /Χωρίς τίτλο, η σελίδα/, "a page that is not in the menu needs no menu title");
});

// ---- PAGES-03 / BUILD-05 ---------------------------------------------------------------------------------------

test("PAGES-03: no prefetch inside the preview unless the link asks for one; the published site keeps its own value", () => {
  assert.equal(linkPrefetch(true, undefined), false);
  assert.equal(linkPrefetch(true, true), true);
  assert.equal(linkPrefetch(true, false), false);
  assert.equal(linkPrefetch(false, undefined), undefined, "the public link keeps Next's default");
  assert.equal(linkPrefetch(false, false), false);
  const navigation = sourceText("src/i18n/navigation.ts");
  assert.match(navigation, /export \{ Link \} from "\.\/link";/, "every site component's Link goes through the wrapper");
});

// ---- PAGES-04 / PAGES-05 ---------------------------------------------------------------------------------------

test("PAGES-04: a refused «Δημιουργία» no longer fixes the address: it keeps following the title", () => {
  const source = sourceText("src/app/admin/page-settings.tsx");
  const submit = source.slice(source.indexOf("const submit = "), source.indexOf("return (\n    <Dialog"));
  assert.ok(!submit.includes("setOwnSlug"), "the address becomes the owner's own only through «Αλλαγή» or typing");
  assert.ok(submit.includes("setAttempted(true)"), "the refusal is still said");
});

test("PAGES-05: copying the same page again proposes the next free title and address", () => {
  assert.equal(copyTitle("Ο Ιατρός"), "Ο Ιατρός (διπλότυπο)");
  assert.equal(copyTitle("Ο Ιατρός", 2), "Ο Ιατρός (διπλότυπο 2)");
  assert.equal(freeCopyTitle(DOCTOR, "Ο Ιατρός"), "Ο Ιατρός (διπλότυπο)");
  let content = DOCTOR;
  for (const number of [1, 2, 3]) {
    const title = freeCopyTitle(content, "Ο Ιατρός");
    assert.equal(title, copyTitle("Ο Ιατρός", number));
    assert.equal(validateNewPageSlug(content, greeklishSlug(title)), null, "the proposed address is free");
    content = duplicatePage(content, "about", greeklishSlug(title), title);
  }
  const html = editorHtml(
    createElement(PageDialog, { content, request: { kind: "duplicate", slug: "about", label: "Ο Ιατρός" }, onSubmit: () => undefined, onClose: () => undefined }),
  );
  assert.ok(html.includes('value="Ο Ιατρός (διπλότυπο 4)"'));
  assert.ok(html.includes("<code>/el/o-iatros-diplotypo-4</code>"));
  assert.doesNotMatch(html, /class="admin-dialog-error"/);
});

// ---- PAGES-06 --------------------------------------------------------------------------------------------------

test("PAGES-06: a live counter under the SEO title and description, and a warning past the limits (never blocking)", () => {
  assert.deepEqual(lengthNote("abc", 60), { counter: "3 από 60 χαρακτήρες", warning: null });
  assert.equal(lengthNote("x".repeat(60), SEO_TITLE_MAX).warning, null, "exactly the limit still fits");
  assert.match(lengthNote("x".repeat(61), SEO_TITLE_MAX).warning ?? "", /έως 60 χαρακτήρες/);
  assert.equal(lengthNote("\u{1F600}".repeat(3), 60).counter, "3 από 60 χαρακτήρες", "a letter is counted once, whatever its code");
  assert.equal(META_DESCRIPTION_MAX, 160);
  const [title, description] = PAGE_FIELD_SPECS.seo;
  assert.equal("advisoryMax" in title && title.advisoryMax, SEO_TITLE_MAX);
  assert.equal("advisoryMax" in description && description.advisoryMax, META_DESCRIPTION_MAX);

  const long = withPageEdit(DOCTOR, "about", (page) => ({
    ...page,
    seo: { title: { el: "τ".repeat(300), en: "" }, description: { el: "π".repeat(1200), en: "" }, ogImage: null },
  }));
  const html = settingsHtml(long, "about");
  // The title shown is « | <site name>» longer than the typed one (sale audit C3): the counter counts it.
  const siteName = DOCTOR.identity.name.el;
  const fullLength = 300 + " | ".length + [...siteName].length;
  assert.match(html, new RegExp(`save-status save-status-warn">${fullLength} από 60 χαρακτήρες, μαζί με το «\| ${siteName}» — Πολύ μεγάλος τίτλος`));
  assert.match(html, /save-status save-status-warn">1200 από 160 χαρακτήρες — Πολύ μεγάλο κείμενο/);
  const short = withPageEdit(DOCTOR, "about", (page) => ({ ...page, seo: { title: { el: "Ιατρός", en: "" }, description: { el: "", en: "" }, ogImage: null } }));
  const shortHtml = settingsHtml(short, "about");
  assert.match(shortHtml, new RegExp(`field-desc">${6 + " | ".length + [...siteName].length} από 60 χαρακτήρες, μαζί με το «\| ${siteName}»<`));
  assert.doesNotMatch(shortHtml, /Πολύ μεγάλ/);
  // The home page's title stands alone, so its counter is the typed text.
  const homeHtml = settingsHtml(withPageEdit(DOCTOR, "home", (page) => ({ ...page, seo: { title: { el: "Ιατρός", en: "" }, description: { el: "", en: "" }, ogImage: null } })), "home");
  assert.match(homeHtml, /field-desc">6 από 60 χαρακτήρες</);
  // An empty title counts nothing: the page then takes a title of its own making.
  assert.equal(lengthNote("", 60, "Ιατρείο").counter, "0 από 60 χαρακτήρες, μαζί με το «| Ιατρείο»");
  assert.equal(lengthNote("x".repeat(50), 60, "Ιατρείο").warning, null, "50 + « | Ιατρείο» is exactly 60");
  assert.match(lengthNote("x".repeat(51), 60, "Ιατρείο").warning ?? "", /Πολύ μεγάλος τίτλος/);
});

// ---- PAGES-07 --------------------------------------------------------------------------------------------------

/** The command search of `content` on page `slug`; running a command records where it leads instead of going there. */
function commandsFor(content: Content, slug: string) {
  const groups = (Object.keys(SITE_GROUP_LABELS) as SiteGroup[]).filter((id) => id !== "practice" || content.vertical === "doctor");
  let lastTarget: FinderTarget | undefined;
  const commands = buildEditorCommands({
    menus: [],
    actions: [],
    cards: [],
    openCard: () => {},
    places: {
      pages: content.pages.map((page) => ({ slug: page.slug, name: page.slug, sections: [] })),
      activeSlug: slug,
      siteGroups: groups.map((id) => ({ id, label: SITE_GROUP_LABELS[id] })),
      settings: finderSiteSettings(content, "el", groups),
      pageSettings: finderPageSettings(slug, slug),
      tabs: [],
    },
    goTo: (target) => {
      lastTarget = target;
    },
  });
  const targetOf = (command: PaletteCommand): FinderTarget | undefined => {
    lastTarget = undefined;
    command.run();
    return lastTarget;
  };
  return { commands, targetOf };
}

test("PAGES-07: the command search leads to single settings — «τηλέφωνο» to the phone field, «SEO» to the page's SEO fields", () => {
  const { commands, targetOf } = commandsFor(DOCTOR, "about");
  const phone = matchCommands(commands, "τηλέφωνο", null);
  assert.deepEqual(targetOf(phone[0]), { kind: "setting", group: "contact", field: "contact.phone" });
  assert.equal(phone[0].label, "Τηλέφωνο");
  assert.equal(phone[0].group, "settings");
  assert.ok(matchCommands(commands, "τηλ", null).length > 0);
  // The fields are named «… στο Google» since V3-9 (plain words): found by «Google», and still by the old word «SEO»
  // (their retired glossary names are keywords).
  for (const query of ["Google", "SEO", "seo"]) {
    const pageSeo = matchCommands(commands, query, null).filter((command) => command.id.startsWith("page-setting:"));
    assert.deepEqual(
      pageSeo.map((command) => command.label),
      ["Τίτλος στο Google", "Περιγραφή στο Google"],
      query,
    );
    assert.deepEqual(targetOf(pageSeo[0]), { kind: "page-setting", slug: "about", name: "about", field: "pages.seo.title.el" }, query);
  }
  const [titleCommand] = matchCommands(commands, "Τίτλος στο Google", null).filter((command) => command.id.startsWith("page-setting:"));
  assert.deepEqual(titleCommand.keywords, ["about", "Ρυθμίσεις σελίδας", "Τίτλος SEO"]);
  // The site's own name for shares was «Όνομα SEO» and is «Όνομα στις κοινοποιήσεις» (UXF-33): found by its new name, no longer by «SEO».
  assert.ok(matchCommands(commands, "κοινοποιήσεις", null).some((command) => command.id === "setting:identity.seoSiteName.el"), "the site's own shared name is found by its name");
  // «Τομέας» is the field's one name (RS-UX-FIX-08); «domain» finds it through its English entry.
  for (const [query, english] of [["τομέας", null], ["domain", ENGLISH]] as const) {
    const domain = matchCommands(commands, query, english);
    assert.deepEqual(targetOf(domain[0]), { kind: "setting", group: "identity", field: "identity.domain" }, query);
  }
});

test("PAGES-07: list rows and English halves are not settings; only the groups asked for are searched; the home page offers the share image", () => {
  const everyGroup = Object.keys(SITE_GROUP_LABELS) as SiteGroup[];
  const settings = finderSiteSettings(DOCTOR, "el", everyGroup);
  const paths = settings.map((setting) => setting.path);
  assert.ok(paths.includes("identity.name.el") && !paths.includes("identity.name.en"));
  assert.ok(!paths.some((path) => path.startsWith("contact.hours.")), "opening hours are rows");
  assert.ok(!paths.some((path) => path.startsWith("practice.services.")), "services are rows");
  assert.equal(settings.find((setting) => setting.path === "identity.name.el")?.label, "Όνομα ιατρείου", "no «(Ελληνικά)» tail");
  assert.equal(new Set(paths).size, paths.length);
  const withoutPractice = everyGroup.filter((id) => id !== "practice");
  assert.ok(finderSiteSettings(DOCTOR, "el", withoutPractice).every((setting) => setting.group !== "practice"));
  assert.deepEqual(
    finderPageSettings("home", "Αρχική").map((setting) => setting.path),
    ["pages.nav.label.el", "pages.seo.title.el", "pages.seo.description.el", "pages.seo.ogImage"],
  );
  assert.ok(!finderPageSettings("about", "Ο Ιατρός").some((setting) => setting.path === "pages.seo.ogImage"));
});

test("PAGES-07: a chosen setting opens its group with the field, a page setting opens the page", () => {
  const shell = editorShellSource();
  assert.match(shell, /case "setting":\n\s+openSiteGroup\(target\.group, target\.field\);/);
  assert.match(shell, /case "page-setting":\n\s+openPage\(target\.slug, target\.name\);\n\s+setFocusRequest\(\{ kind: "page-field", slug: target\.slug, field: target\.field,/);
});

// ---- PAGES-08 --------------------------------------------------------------------------------------------------

test("PAGES-08: a phone has no settings-or-preview switch any more, so there is no place to restore", () => {
  // Plan 62 Phase 5: the preview always shows and a section's settings open in a bottom sheet over it.
  const shell = editorShellSource();
  assert.doesNotMatch(shell, /setPhonePane|showPreviewPane|showSettingsPane/);
  // Only a phone's full-width settings sheet covers the frame, and only it pauses the preview (`previewPaused`, EDITOR-SHELL-08).
  assert.match(shell, /<LivePreview[\s\S]*?paused=\{previewPaused\(isPhone, panes\.tab\)\}/, "the preview pauses only behind the phone's sheet");
});

// ---- SECTB-01 --------------------------------------------------------------------------------------------------

test("SECTB-01: a carousel control's pick carries keepPane, and the editor then neither switches pane nor moves focus", () => {
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 2, keepPane: true, extra: 1 }), { source: PREVIEW_PICK, index: 2, keepPane: true });
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 2 }), { source: PREVIEW_PICK, index: 2 }, "an ordinary pick carries none");
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 2, keepPane: "yes" }), { source: PREVIEW_PICK, index: 2 }, "only true counts");
  // The frame's click handler moved from PreviewApp.tsx to canvas-clicks.ts.
  const clicks = sourceText("src/app/admin/preview/canvas-clicks.ts");
  assert.match(
    clicks,
    /isCarouselControl\(slot, target\)\) \{\n\s+toParent\(\{ source: PREVIEW_PICK, index: Number\(slot\.getAttribute\("data-section-index"\)\), keepPane: true \}\);/,
  );
  const shell = editorShellSource();
  // UXF-15: the focus rule is the pure `pickSelectOptions` (a keepPane pick never moves focus), which the shell spreads into `select`.
  assert.match(shell, /\.\.\.pickSelectOptions\(pick, inspectorOpen\) \}\);/);
  assert.equal(pickSelectOptions({ keepPane: true }).focus, false);
});

test("UXF2-B7-22: the page address «Αλλαγή» button names its object for a screen reader", () => {
  const html = editorHtml(
    createElement(PageDialog, { content: DOCTOR, request: { kind: "duplicate", slug: "about", label: "Ο Ιατρός" }, onSubmit: () => undefined, onClose: () => undefined }),
  );
  assert.match(html, /<button type="button" class="button-ghost" aria-label="Αλλαγή διεύθυνσης σελίδας">Αλλαγή<\/button>/);
});
