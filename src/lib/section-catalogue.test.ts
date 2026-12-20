import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { choiceIsShown, ComponentsPicker, emptyListText, LibraryGroupBody, runExclusive } from "@/app/admin/components-picker";
import SectionCatalogue, { catalogueAdd, SECTION_ICONS, searchPlaceholder } from "@/app/admin/panels/section-catalogue";
import { specFor } from "@/lib/field-specs";
import { pickerCatalog, pickerCount } from "@/lib/picker-search";
import { SECTION_TYPES } from "@/lib/section-types";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * «Προσθήκη ενότητας» as a side sheet (plan 62 Phase 5, PHASE5 §1.6): every section the old picker offered, one row
 * each, the first picked and shown in the preview card, «Προσθήκη» ready, the search's placeholder kept for the e2e.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

function sheet(): string {
  const noop = () => undefined;
  return editorHtml(createElement(SectionCatalogue, { content: DOCTOR, at: 2, pageSlug: "home", onInsert: noop, onClose: noop }), {
    readOnly: false,
    library: null,
  });
}

test("the catalogue lists every section of the picker, in its groups, with the first one picked", () => {
  const html = sheet();
  const catalog = pickerCatalog(DOCTOR);
  assert.equal((html.match(/class="catalogue-row"/g) ?? []).length, pickerCount(catalog));
  const groups = [...html.matchAll(/data-catalogue-group="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(groups, catalog.filter((group) => group.items.length > 0).map((group) => group.id));
  assert.equal((html.match(/aria-current="true"><span class="catalogue-art"/g) ?? []).length, 1, "one row picked");
  const first = catalog.find((group) => group.items.length > 0)!.items[0];
  const preview = html.slice(html.indexOf('class="catalogue-preview"'));
  assert.ok(preview.includes(first.title), "the preview card shows the picked section");
  assert.match(html, /placeholder="Αναζήτηση ενότητας…"/);
  assert.match(html, /<button type="button" class="admin-dialog-button admin-dialog-primary">Προσθήκη<\/button>/);
  assert.ok(html.includes("Η νέα ενότητα μπαίνει στη θέση 3 της σελίδας."));
});

test("the catalogue draws one row per variant option: its picture hidden from assistive technology, the type and the variant as the row's text", () => {
  const html = sheet();
  const catalog = pickerCatalog(DOCTOR);
  const rows = [...html.matchAll(/<button[^>]*class="catalogue-row"[^>]*>([\s\S]*?)<\/button>/g)].map((match) => match[1]);
  assert.equal(rows.length, pickerCount(catalog));
  const names = rows.map((row) => row.replace(/<span class="catalogue-art" aria-hidden="true">[\s\S]*?<\/span>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  const items = catalog.flatMap((group) => group.items);
  items.forEach((item, index) => {
    const wanted = [item.title, item.detail].filter(Boolean).join(" ");
    assert.ok(names[index].startsWith(wanted), `${names[index]} starts with ${wanted}`);
  });
  assert.equal(new Set(names).size, names.length, "no two rows share a name");
  const hero = specFor("doctor-hero");
  assert.ok(hero?.variant);
  for (const option of hero.variant.options) {
    const index = items.findIndex((item) => item.title === "Κεντρική εικόνα" && item.detail === option.label);
    assert.ok(index >= 0, option.value);
    assert.match(rows[index], /^<span class="catalogue-art" aria-hidden="true">(<svg class="variant-schematic"|<svg[^>]*lucide)/, "the picture comes first and is hidden");
  }
  // Each category is a titled section.
  for (const group of catalog.filter((candidate) => candidate.items.length > 0)) {
    assert.match(html, new RegExp(`<section aria-labelledby="([^"]+)" class="catalogue-group" data-catalogue-group="${group.id}"><h3 id="\\1" class="picker-group-title">${group.label.replace(/&/g, "&amp;")}</h3>`));
  }
});

test("a row is not announced as a toggle, «Ενότητες | Στοιχεία» is a real tablist and the category chips stay toggles (EDITOR-PANELS-06)", () => {
  const html = sheet();
  const rows = html.match(/<button[^>]*class="catalogue-row"[^>]*>/g) ?? [];
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => !row.includes("aria-pressed")), "no row says it is pressed");
  assert.equal(rows.filter((row) => row.includes('aria-current="true"')).length, 1, "the picked row is marked current");
  assert.match(html, /role="tablist"[^>]*aria-label="Προσθήκη"/);
  assert.match(html, /<button type="button" class="locale-tab locale-tab-active" id="([^"]+)" role="tab" aria-selected="true" aria-controls="([^"]+)" tabindex="0">Ενότητες<\/button>/);
  assert.match(html, /<button type="button" class="locale-tab" id="([^"]+)" role="tab" aria-selected="false" aria-controls="([^"]+)" tabindex="-1">Στοιχεία<\/button>/);
  assert.match(html, /<button type="button" class="locale-tab locale-tab-active" aria-pressed="true">Όλες<\/button>/);
});

test("the keyboard picks a row by arriving on it, and the picked variant's description shows under its row on a phone (EDITOR-PANELS-06)", () => {
  const source = readFileSync("src/app/admin/panels/section-catalogue.tsx", "utf8");
  assert.match(source, /onFocus=\{\(\) => onPick\(item\.key\)\}/);
  const first = pickerCatalog(DOCTOR).find((group) => group.items.length > 0)!.items[0];
  const html = sheet();
  const notes = html.match(/class="catalogue-note"/g) ?? [];
  assert.equal(notes.length, first.detail && first.description ? 1 : 0, "one note, under the picked variant row only");
  assert.match(source, /@media \(max-width: 767px\) \{[\s\S]*?\.catalogue-preview \{ display: none; \}\s*\.catalogue-note \{ display: block; \}/);
});

test("«Ενότητες | Στοιχεία» is a complete tablist: ids, aria-controls, one tab stop and a labelled tabpanel (EDITOR-PANELS-06)", () => {
  const html = sheet();
  const tabs = [...html.matchAll(/<button type="button" class="locale-tab[^"]*" id="([^"]+)" role="tab" aria-selected="(true|false)" aria-controls="([^"]+)" tabindex="(0|-1)"/g)];
  assert.equal(tabs.length, 2);
  assert.equal(new Set(tabs.map((tab) => tab[1])).size, 2, "each tab has its own id");
  assert.equal(new Set(tabs.map((tab) => tab[3])).size, 1, "both tabs control the one panel");
  assert.deepEqual(tabs.map((tab) => [tab[2], tab[4]]), [["true", "0"], ["false", "-1"]], "only the selected tab is a Tab stop");
  const panel = html.match(/<div role="tabpanel" id="([^"]+)" aria-labelledby="([^"]+)"/);
  assert.ok(panel, "the content sits in a tabpanel");
  assert.equal(panel[1], tabs[0][3]);
  assert.equal(panel[2], tabs[0][1], "the panel is named by the selected tab");
  const source = readFileSync("src/app/admin/panels/section-catalogue.tsx", "utf8");
  assert.match(source, /event\.key === "ArrowRight"/);
  assert.match(source, /event\.key === "ArrowLeft"/);
  assert.match(source, /event\.key === "Home"/);
  assert.match(source, /event\.key === "End"/);
});

test("the rows have one Tab stop, the picked row; the arrow keys move between rows and ArrowDown from the search goes to the picked row (EDITOR-PANELS-06)", () => {
  const html = sheet();
  const rows = html.match(/<button[^>]*class="catalogue-row"[^>]*>/g) ?? [];
  assert.ok(rows.length > 1);
  assert.equal(rows.filter((row) => row.includes('tabindex="0"')).length, 1, "only one row is a Tab stop");
  assert.equal(rows.filter((row) => row.includes('tabindex="-1"')).length, rows.length - 1);
  assert.ok(rows.find((row) => row.includes('tabindex="0"'))?.includes('aria-current="true"'), "the Tab stop is the picked row");
  const source = readFileSync("src/app/admin/panels/section-catalogue.tsx", "utf8");
  assert.match(source, /onKeyDown=\{onRowKey\}/);
  for (const key of ["ArrowDown", "ArrowUp", "Home", "End"]) assert.ok(source.includes(`event.key === "${key}"`), key);
  assert.ok(source.includes('.catalogue-row[aria-current="true"]'), "ArrowDown from the search focuses the picked row");
});

test("the phone note is the picked row's description, not part of its name (EDITOR-PANELS-06)", () => {
  const html = sheet();
  const first = pickerCatalog(DOCTOR).find((group) => group.items.length > 0)!.items[0];
  if (!(first.detail && first.description)) return;
  const row = html.match(/<button[^>]*class="catalogue-row"[^>]*>/g)!.find((candidate) => candidate.includes('aria-current="true"'))!;
  const note = html.match(/<span id="([^"]+)" class="catalogue-note"/);
  assert.ok(note, "the note has an id");
  assert.ok(row.includes(`aria-describedby="${note[1]}"`));
  assert.match(row, /aria-labelledby="([^" ]+) ([^" ]+)"/);
});

/** «Στοιχεία» as the dialog draws it, with the shared query and the card chosen so far. */
function componentsTab(query = "", chosenKey: string | null = null): string {
  const noop = () => undefined;
  return editorHtml(
    createElement(ComponentsPicker, { content: DOCTOR, at: 2, pageSlug: "home", query, category: null, onCategoryChange: noop, chosenKey, onChoose: noop, onInsert: noop, onClose: noop }),
    {
    readOnly: false,
    library: null,
  });
}

test("the catalogue starts with the everyday sections and ends with the advanced builders (UXF-32, R-057)", () => {
  const catalog = pickerCatalog(DOCTOR);
  assert.notEqual(catalog[0].id, "scratch", "the first group is not the expert builders");
  const last = catalog[catalog.length - 1];
  assert.equal(last.id, "scratch");
  assert.equal(last.label, "Από την αρχή");
  assert.deepEqual([...new Set(last.items.map((item) => ("type" in item.entry ? item.entry.type : "")))], ["parts", "freeform"]);
  const groups = [...sheet().matchAll(/data-catalogue-group="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(groups[groups.length - 1], "scratch", "the sheet draws the advanced group last");
});

test("every section type has its own icon, no two types share one, and no row falls back to the generic blocks icon (UXF-32, R-057)", () => {
  for (const info of SECTION_TYPES) assert.ok(SECTION_ICONS[info.type], `${info.type} has an icon`);
  const types = Object.keys(SECTION_ICONS);
  assert.equal(new Set(Object.values(SECTION_ICONS)).size, types.length, "two different rows never look the same");
  assert.ok(!sheet().includes("lucide-blocks"), "no row draws the placeholder icon");
});

test("«Στοιχεία» takes the shared search, names the builder once and lists no «Σύντομα» line (UXF-32, R-058, R-070, R-144)", () => {
  const html = componentsTab();
  assert.ok(!html.includes('type="search"'), "the search box is the dialog's, above both tabs");
  assert.ok(!html.includes("Σύντομα"), "nothing unavailable is listed");
  assert.ok(!html.includes("Κενό κουτί"), "the empty builder has one name");
  assert.ok(html.includes("Κενή σύνθεση"));
  assert.ok(html.includes("Πρότυπο: "), "a preset card says what it is");
  assert.equal((sheet().match(/type="search"/g) ?? []).length, 1, "the dialog has one search box for both tabs");
});

test("an empty «Στοιχεία» list says how to make an element and why the library is empty (UXF2-B4-E, B4-17)", () => {
  const html = componentsTab();
  assert.ok(html.includes("Ο ιστότοπος δεν έχει ακόμη αποθηκευμένα στοιχεία. Φτιάξτε μια «Νέα σύνθεση», διαλέξτε ένα κουτί της και πατήστε «Αποθήκευση στοιχείου»."));
  assert.equal(emptyListText("library", 0), "Η βιβλιοθήκη σας δεν έχει ακόμη στοιχεία.");
  assert.equal(emptyListText("library", 3), "Κανένα στοιχείο.", "a search that hides every card is not an empty library");
  assert.equal(emptyListText("site", 2), "Κανένα στοιχείο.");
  // The library group as the picker draws it once the list has come back (review R2: the drawn branch, not only the helper).
  const library = (total: number) =>
    editorHtml(createElement(LibraryGroupBody, { state: { status: "ready", entries: [], trees: {} }, total, cards: [] }), { readOnly: false, library: null });
  assert.ok(library(0).includes('<li class="field-desc">Η βιβλιοθήκη σας δεν έχει ακόμη στοιχεία.</li>'));
  assert.ok(library(3).includes('<li class="field-desc">Κανένα στοιχείο.</li>'), "a search that hid every card");
  assert.ok(!library(3).includes("δεν έχει ακόμη"));
  // RS-UI-E12-c: while the list loads, placeholder cards stand in the grid, and a screen reader hears «Φόρτωση…».
  const loading = editorHtml(createElement(LibraryGroupBody, { state: { status: "loading" }, total: 0, cards: [] }), { readOnly: false, library: null });
  assert.ok(loading.includes('<li role="status" class="kit-visually-hidden">Φόρτωση…</li>'), loading);
  assert.equal(loading.split('<li class="kit-placeholder" data-shape="card" aria-hidden="true">').length - 1, 3);
  assert.ok(!loading.includes('class="field-desc">Φόρτωση…'));
  const picker = readFileSync("src/app/admin/components-picker.tsx", "utf8");
  assert.match(picker, /<LibraryGroupBody state=\{libraryState\} total=\{libraryCards\.length\} cards=\{shownLibrary\.map\(renderCard\)\} \/>/);
});

test("a «Στοιχεία» card is picked first and marked; only a pick can be added (UXF-32, R-058)", () => {
  const chosen = componentsTab("", "new:empty");
  const cards = chosen.match(/<button[^>]*class="picker-card"[^>]*>/g) ?? [];
  assert.ok(cards.length > 0);
  assert.equal(cards.filter((card) => card.includes('aria-pressed="true"')).length, 1, "the chosen card is marked");
  assert.ok(cards.every((card) => card.includes("aria-pressed=")), "every card says whether it is chosen");
});

test("«Προσθήκη» decides in one place: a shown section, or a picked component that is not being copied (UXF-32 review, Medium 3)", () => {
  const shown = pickerCatalog(DOCTOR).flatMap((group) => group.items)[0];
  const added: string[] = [];
  const choice = { key: "library:x", add: () => added.push("x") };
  const base = { tab: "sections" as const, shown, componentChoice: choice, componentsBusy: false };
  assert.deepEqual(catalogueAdd(base), { kind: "section", entry: shown.entry }, "sections: the shown row");
  assert.equal(catalogueAdd({ ...base, shown: null }), null, "sections: nothing shown, button off");
  assert.equal(catalogueAdd({ ...base, componentsBusy: true })?.kind, "section", "a library copy does not switch the sections' button off");
  const components = { ...base, tab: "components" as const };
  const action = catalogueAdd(components);
  assert.equal(action?.kind, "component");
  if (action?.kind === "component") action.add();
  assert.deepEqual(added, ["x"], "components: the pick's own add");
  assert.equal(catalogueAdd({ ...components, componentChoice: null }), null, "components: no pick, button off");
  assert.equal(catalogueAdd({ ...components, componentsBusy: true }), null, "components: a copy is running, button off");
});

test("a second press during a library copy runs nothing, even for a card picked before the copy started (UXF-32 review, Medium 3)", async () => {
  const lock = { current: false };
  const states: boolean[] = [];
  const ran: string[] = [];
  let finish: () => void = () => undefined;
  const slowCopy = () => new Promise<void>((resolve) => (finish = resolve));
  // Both presses use the lock of the picker, not the busy flag of the render that made the card.
  const first = runExclusive(lock, (busy) => states.push(busy), async () => {
    ran.push("first");
    await slowCopy();
  });
  const second = await runExclusive(lock, (busy) => states.push(busy), async () => {
    ran.push("second");
  });
  assert.equal(second, false, "the second press is refused");
  finish();
  assert.equal(await first, true);
  assert.deepEqual(ran, ["first"], "one copy");
  assert.deepEqual(states, [true, false], "the dialog's button is off exactly while it runs");
  assert.equal(lock.current, false);
  // A failing copy frees the lock too, so the Owner can try again.
  await assert.rejects(
    runExclusive(lock, () => undefined, async () => {
      throw new Error("route down");
    }),
    /route down/,
  );
  assert.equal(lock.current, false);
  assert.equal(await runExclusive(lock, () => undefined, async () => undefined), true);
});

test("a pick the search or the category has hidden is dropped, so «Προσθήκη» never adds an unseen card (UXF-32 review, Low 3)", () => {
  assert.equal(choiceIsShown(null, ["a", "b"]), true, "no pick, nothing to drop");
  assert.equal(choiceIsShown("a", ["a", "b"]), true);
  assert.equal(choiceIsShown("c", ["a", "b"]), false);
  assert.equal(choiceIsShown("a", []), false);
});

test("the search says what the open tab holds (UXF-32 review, Low 5)", () => {
  assert.equal(searchPlaceholder("sections"), "Αναζήτηση ενότητας…");
  assert.equal(searchPlaceholder("components"), "Αναζήτηση στοιχείου…");
});

test("the preview card draws the picked section for real: a frame named for it, its picture until the frame is ready (UXF-32 review, Medium 4, R-057)", () => {
  const html = sheet();
  const first = pickerCatalog(DOCTOR).find((group) => group.items.length > 0)!.items[0];
  const preview = html.slice(html.indexOf('class="catalogue-preview"'));
  assert.match(preview, new RegExp(`<iframe[^>]*title="${first.title}"`), "one frame, named by the picked section");
  assert.equal((html.match(/<iframe/g) ?? []).length, 1, "mounted once, not one per row");
  assert.match(preview, /data-state="loading"/, "not ready yet");
  const art = preview.slice(preview.indexOf('class="catalogue-preview-art"'), preview.indexOf('class="catalogue-title"'));
  assert.match(art, /<svg/, "the picture shows meanwhile");
});

test("the ready frame fills the preview card's width, though the card centres its picture (UXF2 V3-1, B3-27)", () => {
  // The frame's only child (the iframe) is absolutely placed, so a centred grid item would shrink it to 0 px wide.
  const html = sheet();
  const ruleOf = (selector: string) => html.match(new RegExp(`${selector.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`))?.[1] ?? "";
  assert.match(ruleOf(".catalogue-preview-art"), /place-items: center/, "the card still centres its picture until the frame is ready");
  const frame = ruleOf(".catalogue-preview-art .component-frame");
  assert.match(frame, /justify-self: stretch/, "the frame is not shrunk to its content");
  assert.match(frame, /width: 100%/, "the frame is as wide as the card");
});

test("the preview card draws the section at the phone width so its text is readable (AUD-09-a-008)", () => {
  const source = readFileSync("src/app/admin/panels/section-catalogue.tsx", "utf8");
  assert.match(source, /<ComponentPreview content=\{content\} entry=\{item\.entry\} device="phone" /);
  assert.doesNotMatch(source, /<ComponentPreview[^>]*device="desktop"/);
});

test("on a phone the preview card, and so its frame, is not mounted at all (UXF-32 re-review, Medium 1)", () => {
  // The server render cannot match a phone query, so the guard is read from the source: the phone flag keeps the card out.
  const source = readFileSync("src/app/admin/panels/section-catalogue.tsx", "utf8");
  assert.match(source, /const phone = useMediaQuery\(PHONE_QUERY\);/);
  assert.match(source, /\{shown && !phone \? <CataloguePreview /);
  assert.equal((source.match(/<CataloguePreview /g) ?? []).length, 1, "the card is mounted from one place only");
});
