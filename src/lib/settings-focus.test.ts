import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FIELD_CONTROL,
  FIELD_PRIMARY_ATTRIBUTE,
  FOCUSABLE,
  fieldAreaSelector,
  ITEM_INDEX_ATTRIBUTE,
  itemRowSelector,
  openFoldsAround,
  LABEL_PATH_ATTRIBUTE,
  PATH_BOX_ATTRIBUTE,
  SERVER_PATH_ATTRIBUTE,
  settingsFocusTarget,
  siteFieldTarget,
  type Queryable,
} from "@/lib/settings-focus";
import { sourceText } from "@/lib/test-fixtures/spec-harness";

/**
 * `settingsFocusTarget` (`src/lib/settings-focus.ts`) on stand-in elements: each answers `querySelector` for the
 * selectors listed, as the real settings panel would — the first match in document order.
 */

interface Fake extends Queryable {
  name: string;
  querySelector(selectors: string): Fake | null;
}

function el(name: string, matches: Record<string, Fake> = {}): Fake {
  return { name, querySelector: (selectors) => matches[selectors] ?? null };
}

test("a pick on a bilingual text focuses its input, not the ΕΛ/EN switch that comes first", () => {
  const input = el("title input");
  const area = el("title area", { [FIELD_CONTROL]: input, [FOCUSABLE]: el("ΕΛ button") });
  const fields = el("fields", { [fieldAreaSelector("title")]: area, [FIELD_CONTROL]: el("first control") });
  assert.equal(settingsFocusTarget(fields, { field: "title" })?.name, "title input");
});

test("an insert (no field) focuses the section's first field; a field with no control, its first button", () => {
  const fields = el("fields", { [FIELD_CONTROL]: el("variant radio"), [FOCUSABLE]: el("variant radio") });
  assert.equal(settingsFocusTarget(fields, {})?.name, "variant radio");
  const synced = el("fields", { [FOCUSABLE]: el("Άνοιγμα κοινής ενότητας") });
  assert.equal(settingsFocusTarget(synced, {})?.name, "Άνοιγμα κοινής ενότητας");
});

test("nothing to focus (no fields, or an editor still loading): null — the caller falls back to the heading", () => {
  assert.equal(settingsFocusTarget(el("fields"), {}), null);
  assert.equal(settingsFocusTarget(el("fields"), { field: "title" }), null);
});

test("an image in a list row: the list, then the row, then that row's image field", () => {
  const src = el("row 2 image path", { [FIELD_CONTROL]: el("row 2 image input") });
  const row = el("row 2", { [fieldAreaSelector("src")]: src, [FIELD_CONTROL]: el("row 2 caption") });
  const list = el("gallery list", { '[data-item-index="2"]': row, [FIELD_CONTROL]: el("row 0 caption") });
  const fields = el("fields", { [fieldAreaSelector("gallery")]: list });
  assert.equal(settingsFocusTarget(fields, { field: "gallery.src", item: 2 })?.name, "row 2 image input");
  assert.equal(settingsFocusTarget(fields, { field: "gallery", item: 2 })?.name, "row 2 caption", "the row itself");
  assert.equal(settingsFocusTarget(fields, { field: "gallery.src", item: 9 })?.name, "row 0 caption", "a row that is gone: the list");
});

test("the item mark is spelled once: the widgets that write it, the resolvers and the focus ring all read it from here", () => {
  // Review round 4 of wave C: `itemRowSelector` was exported for no importer, and the attribute it selects was a
  // literal in four other places — a rename in one would have sent every pick on a list row to the wrong place.
  assert.equal(ITEM_INDEX_ATTRIBUTE, "data-item-index");
  assert.equal(itemRowSelector(2), '[data-item-index="2"]');
  const users = ["src/lib/data-source.ts", "src/app/admin/data-source-form.tsx", "src/app/admin/field-kit-lists.tsx", "src/app/admin/practice-forms.tsx"];
  for (const file of users) {
    const source = sourceText(file);
    assert.doesNotMatch(source, /data-item-index/, `${file} spells the attribute itself`);
    assert.match(source, /ITEM_INDEX_ATTRIBUTE|itemRowSelector/, `${file} reads it from settings-focus`);
  }
  assert.equal(sourceText("src/lib/settings-focus.ts").split("data-item-index").length - 1, 1);
  // The same for the helper that quotes a section's name in a sentence.
  assert.doesNotMatch(sourceText("src/app/admin/outline.tsx"), /function quoted/);
  assert.match(sourceText("src/app/admin/outline.tsx"), /import \{ moveAnnouncement, quoted \} from "@\/lib\/outline-dnd";/);
});

// UXF-05 review M1: an image field's path box is inside a closed «Για προχωρημένους»; `focus()` on it does nothing, so the
// control a pick and a «Μετάβαση» look for is the field's visible button, never the path box. The selector is what the
// editor really runs (`querySelector(FIELD_CONTROL)` on the settings panel); `media-path-field.test.ts` renders the field.
test("FIELD_CONTROL takes an image field's marked button and skips its path box", () => {
  assert.ok(FIELD_CONTROL.includes(`[${FIELD_PRIMARY_ATTRIBUTE}]`), "the button is a field control");
  assert.ok(FIELD_CONTROL.includes(`input:not([type=hidden]):not([${PATH_BOX_ATTRIBUTE}])`), "the path box is not");
  assert.equal(FIELD_PRIMARY_ATTRIBUTE, "data-field-primary");
  assert.equal(PATH_BOX_ATTRIBUTE, "data-path-box");
});

test("an image field's pick and a «Μετάβαση» land on the control FIELD_CONTROL names, both resolvers", () => {
  const button = el("Αλλαγή φωτογραφίας… button");
  const area = el("logo area", { [FIELD_CONTROL]: button });
  assert.equal(settingsFocusTarget(el("fields", { [fieldAreaSelector("logo")]: area }), { field: "logo" })?.name, "Αλλαγή φωτογραφίας… button");
  const imageFrame: FakeAll = { name: "logo frame", querySelector: (selectors) => (selectors === FIELD_CONTROL ? (button as FakeAll) : null), querySelectorAll: () => [] };
  const root = group({}, { [`[${LABEL_PATH_ATTRIBUTE}="identity.logo"]`]: [imageFrame] });
  assert.equal(siteFieldTarget(root, "identity.logo")?.name, "Αλλαγή φωτογραφίας… button");
});

test("field names are quoted safely in the selector", () => {
  assert.equal(fieldAreaSelector("title"), '[data-field-path="title"]');
  assert.equal(fieldAreaSelector('a"b\\c'), '[data-field-path="a\\"b\\\\c"]');
});

/** Audit 38 SITE-10: the Ιστότοπος field a refused save names takes the focus itself, not its group's heading. */
interface FakeAll extends Fake {
  querySelectorAll(selectors: string): FakeAll[];
}

function frame(name: string, control: string): FakeAll {
  const input = el(control) as FakeAll;
  return { name, querySelector: (selectors) => (selectors === FIELD_CONTROL ? input : null), querySelectorAll: () => [] };
}

function group(exact: Record<string, FakeAll>, frames: Record<string, FakeAll[]>): FakeAll {
  return {
    name: "group",
    querySelector: (selectors) => exact[selectors] ?? null,
    querySelectorAll: (selectors) => frames[selectors] ?? [],
  };
}

test("siteFieldTarget: an input with the exact path first, else the n-th frame of the label path", () => {
  const time = frame("time", "time input");
  const first = frame("cv 1", "cv 1 link");
  const second = frame("cv 2", "cv 2 link");
  const root = group(
    { [`[${SERVER_PATH_ATTRIBUTE}="contact.hours.6.ranges.0.open"]`]: time },
    { [`[${LABEL_PATH_ATTRIBUTE}="practice.cv.education.url"]`]: [first, second], [`[${LABEL_PATH_ATTRIBUTE}="identity.name.el"]`]: [first] },
  );
  assert.equal(siteFieldTarget(root, "contact.hours.6.ranges.0.open")?.name, "time");
  assert.equal(siteFieldTarget(root, "practice.cv.education.0.url")?.name, "cv 1 link");
  assert.equal(siteFieldTarget(root, "practice.cv.education.1.url")?.name, "cv 2 link");
  assert.equal(siteFieldTarget(root, "practice.cv.education.2.url"), null, "a row that is not there");
  assert.equal(siteFieldTarget(root, "identity.name.en")?.name, "cv 1 link", "the English leaf is edited in the Greek field's frame");
  assert.equal(siteFieldTarget(root, "contact.fax"), null);
});

test("siteFieldTarget: a path whose frame is labelled without the language, a list item's name, an undrawn field and a whole widget (AUD-06-d-002)", () => {
  const registration = frame("registration input", "registration input");
  const firstService = frame("service 1 name", "service 1 name");
  const secondService = frame("service 2 name", "service 2 name");
  const legalSwitch = frame("legal switch", "legal switch");
  const hours = frame("hours form", "hours first input");
  const root = group(
    {},
    {
      [`[${LABEL_PATH_ATTRIBUTE}="practice.registrationNo"]`]: [registration],
      [`[${LABEL_PATH_ATTRIBUTE}="practice.services.name.el"]`]: [firstService, secondService],
      [`[${LABEL_PATH_ATTRIBUTE}="identity.legal"]`]: [legalSwitch],
      [`[${LABEL_PATH_ATTRIBUTE}="contact.hours"]`]: [hours],
    },
  );
  assert.equal(siteFieldTarget(root, "practice.registrationNo.el")?.name, "registration input", "the frame carries no language");
  assert.equal(siteFieldTarget(root, "practice.services.1.name")?.name, "service 2 name", "the 2nd service's Greek name frame");
  assert.equal(siteFieldTarget(root, "identity.legal.legalName.el")?.name, "legal switch", "legal fields not drawn: the switch");
  assert.equal(siteFieldTarget(root, "identity.legal")?.name, "legal switch");
  assert.equal(siteFieldTarget(root, "contact.hours")?.name, "hours first input");
  assert.equal(siteFieldTarget(root, "practice.services.2.name"), null, "a row that is not there is not the parent's field");
});

test("siteFieldTarget: a whole part («Μετάβαση» of the leftover list) focuses its first field", () => {
  const firstCv = frame("cv education title", "cv title input");
  const average = frame("rating average", "average input");
  const root = group(
    { [`[${LABEL_PATH_ATTRIBUTE}^="practice.cv."]`]: firstCv, [`[${LABEL_PATH_ATTRIBUTE}^="rating."]`]: average },
    {},
  );
  assert.equal(siteFieldTarget(root, "practice.cv")?.name, "cv title input");
  assert.equal(siteFieldTarget(root, "rating")?.name, "average input");
  assert.equal(siteFieldTarget(root, "practice.services"), null, "nothing inside: the caller falls back to the group");
  assert.equal(siteFieldTarget(root, "practice.cv.education.3"), null, "a row that is not there is not another row");
});

test("openFoldsAround opens the closed disclosure a target sits in, and leaves an open one and a target outside any alone", () => {
  const closed = { open: false };
  openFoldsAround({ closest: (selectors: string) => (selectors === "details" ? closed : null) });
  assert.equal(closed.open, true);
  const opened = { open: true };
  openFoldsAround({ closest: () => opened });
  assert.equal(opened.open, true);
  assert.doesNotThrow(() => openFoldsAround({ closest: () => null }));
  assert.doesNotThrow(() => openFoldsAround(null));
});

test("openFoldsAround opens every closed disclosure around a target: a fold inside a closed row (UXF2-B4-H review)", () => {
  // A service's address sits in «Για προχωρημένους» inside the row's own closed `details`: both must open, or focus() lands nowhere.
  const row = { open: false, parentElement: null };
  const advanced = { open: false, parentElement: { closest: (selectors: string) => (selectors === "details" ? row : null) } };
  openFoldsAround({ closest: (selectors: string) => (selectors === "details" ? advanced : null) });
  assert.equal(advanced.open, true);
  assert.equal(row.open, true);
});
