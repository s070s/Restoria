import assert from "node:assert/strict";
import { test } from "node:test";
import { changeSentence, describeHistoryFailure, formatHistoryDate, previewBarText, relativeHistoryDate, restoredNoticeText, summarizeChange } from "./history";
import { setUiLanguage } from "./ui-text";

test("formatHistoryDate renders an ISO timestamp as a Greek-locale date+time, and passes an unparseable value through", () => {
  const formatted = formatHistoryDate("2026-09-10T14:05:00Z");
  assert.match(formatted, /2026/);
  assert.match(formatted, /10/);
  assert.equal(formatHistoryDate("not a date"), "not a date");
});

test("relativeHistoryDate speaks in minutes, hours and days, with the Greek singular for one", () => {
  const then = "2026-09-10T14:05:00Z";
  const at = (ms: number) => Date.parse(then) + ms;
  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  assert.equal(relativeHistoryDate(then, at(0)), "μόλις τώρα");
  assert.equal(relativeHistoryDate(then, at(59 * SECOND)), "μόλις τώρα");
  // UXF2-B8-D B8-21: «πριν από», the wording of the «Δημοσιευμένος …» line beside it on the same card (was «πριν 2 λεπτά»).
  assert.equal(relativeHistoryDate(then, at(2 * MINUTE)), "πριν από 2 λεπτά");
  assert.equal(relativeHistoryDate(then, at(MINUTE)), "πριν από 1 λεπτό");
  assert.equal(relativeHistoryDate(then, at(3 * MINUTE + 30 * SECOND)), "πριν από 3 λεπτά");
  assert.equal(relativeHistoryDate(then, at(59 * MINUTE)), "πριν από 59 λεπτά");
  assert.equal(relativeHistoryDate(then, at(HOUR)), "πριν από 1 ώρα");
  assert.equal(relativeHistoryDate(then, at(5 * HOUR + 40 * MINUTE)), "πριν από 5 ώρες");
  assert.equal(relativeHistoryDate(then, at(23 * HOUR + 59 * MINUTE)), "πριν από 23 ώρες");
  assert.equal(relativeHistoryDate(then, at(DAY)), "πριν από 1 ημέρα");
  assert.equal(relativeHistoryDate(then, at(2 * DAY + 3 * HOUR)), "πριν από 2 ημέρες");
  assert.equal(relativeHistoryDate(then, at(30 * DAY)), "πριν από 30 ημέρες");
});

test("relativeHistoryDate falls back to '' (the caller shows the absolute date) for old, far-future and unparseable dates", () => {
  const then = "2026-09-10T14:05:00Z";
  const DAY = 24 * 60 * 60 * 1000;
  // Older than a month: the absolute date reads better than "πριν 87 ημέρες".
  assert.equal(relativeHistoryDate(then, Date.parse(then) + 31 * DAY), "");
  assert.equal(relativeHistoryDate(then, Date.parse(then) + 400 * DAY), "");
  // Unparseable input must never surface as "πριν NaN λεπτά".
  assert.equal(relativeHistoryDate("not a date", Date.parse(then)), "");
  assert.equal(relativeHistoryDate("", Date.parse(then)), "");
  // A commit a little ahead of this browser's clock is clock skew — "just now" —
  // but one hours ahead is not something to describe.
  assert.equal(relativeHistoryDate(then, Date.parse(then) - 20 * 1000), "μόλις τώρα");
  assert.equal(relativeHistoryDate(then, Date.parse(then) - 3 * 60 * 60 * 1000), "");
});

test("describeHistoryFailure explains an incompatible historical version, and falls back to the raw message", () => {
  assert.match(describeHistoryFailure("incompatible_version", "x"), /συμβατ/);
  assert.match(describeHistoryFailure("io_error", "boom"), /boom/);
  assert.match(describeHistoryFailure(undefined, "404 Not Found"), /404 Not Found/);
});

// UXF-17: replaces the old test that expected month names in the interface language: one numeric date style now.
test("formatHistoryDate is the one operator date style: Athens time, dd/mm/yyyy HH:mm, in both languages", async () => {
  assert.equal(formatHistoryDate("2026-03-29T01:30:00Z"), "29/03/2026 04:30");
  try {
    await setUiLanguage("en");
    assert.equal(formatHistoryDate("2026-03-29T01:30:00Z"), "29/03/2026 04:30");
  } finally {
    await setUiLanguage("el");
  }
});

test("the preview bar and the restored notice name the version by its operator date", async () => {
  assert.equal(previewBarText("2026-03-29T01:30:00Z"), "Προβολή έκδοσης της 29/03/2026 04:30. Η αυτόματη αποθήκευση είναι σε παύση.");
  assert.equal(restoredNoticeText("2026-03-29T01:30:00Z"), "Επανήλθε η έκδοση της 29/03/2026 04:30.");
  try {
    await setUiLanguage("en");
    assert.equal(previewBarText("2026-03-29T01:30:00Z"), "Viewing the version of 29/03/2026 04:30. Autosave is paused.");
    assert.equal(restoredNoticeText("2026-03-29T01:30:00Z"), "Restored the version of 29/03/2026 04:30.");
  } finally {
    await setUiLanguage("el");
  }
});

/** The groups and the count of a summary: these tests predate its `firstPath` (V3-8), which has its own tests below. */
function countsOf(before: unknown, after: unknown) {
  const summary = summarizeChange(before, after);
  return summary && { groups: summary.groups, fields: summary.fields };
}

test("summarizeChange lists the touched groups and counts the changed fields", () => {
  const before = { practice: { name: "A", phone: "1", city: "X" }, theme: { color: "red" }, pages: [{ title: "Home" }] };
  const after = { practice: { name: "B", phone: "2", city: "Y" }, theme: { color: "red" }, pages: [{ title: "Home" }] };
  assert.deepEqual(countsOf(before, after), { groups: ["practice"], fields: 3 });
  assert.equal(summarizeChange(before, structuredClone(before)), null, "nothing changed: no summary");
});

test("summarizeChange follows the Owner's card order and counts added list items", () => {
  const before = { theme: { color: "red" }, pages: [{ title: "Home" }], practice: { name: "A" } };
  const after = { theme: { color: "blue" }, pages: [{ title: "Home" }, { title: "News" }], practice: { name: "A" } };
  assert.deepEqual(countsOf(before, after), { groups: ["pages", "theme"], fields: 2 });
});

test("changeSentence says what changed in the Owner's words", () => {
  assert.equal(changeSentence({ groups: ["practice"], fields: 3 }), "Αλλαγή: Ιατρείο, 3 πεδία");
  assert.equal(changeSentence({ groups: ["practice"], fields: 1 }), "Αλλαγή: Ιατρείο, 1 πεδίο");
  assert.equal(changeSentence({ groups: ["practice", "theme"], fields: 4 }), "Αλλαγή: Ιατρείο, Στυλ");
  assert.equal(changeSentence({ groups: ["pages", "practice", "theme", "forms"], fields: 9 }), "Αλλαγή: Σελίδες, Ιατρείο, Στυλ και 1 ακόμη");
});

test("changeSentence is in English when the editor is", async () => {
  try {
    await setUiLanguage("en");
    assert.equal(changeSentence({ groups: ["practice"], fields: 3 }), "Changed: Office, 3 fields");
  } finally {
    await setUiLanguage("el");
  }
});

test("summarizeChange matches list items by their slug, so removing the first page counts one field (UXF-17 review L6)", () => {
  const before = { pages: [{ slug: "home", title: "Αρχική" }, { slug: "about", title: "Σχετικά" }, { slug: "contact", title: "Επικοινωνία" }] };
  const after = { pages: [{ slug: "about", title: "Σχετικά" }, { slug: "contact", title: "Επικοινωνία" }] };
  assert.deepEqual(countsOf(before, after), { groups: ["pages"], fields: 1 });
  assert.deepEqual(countsOf(after, before), { groups: ["pages"], fields: 1 }, "added: one too");
  const edited = { pages: [{ slug: "about", title: "Για εμάς" }, { slug: "contact", title: "Επικοινωνία" }] };
  assert.deepEqual(countsOf(after, edited), { groups: ["pages"], fields: 1 }, "an edit inside a matched item counts as before");
});

test("summarizeChange matches by id, and falls back to the position for plain lists", () => {
  const before = { blocks: [{ id: "a", text: "1" }, { id: "b", text: "2" }] };
  assert.deepEqual(countsOf(before, { blocks: [{ id: "b", text: "2" }] }), { groups: ["blocks"], fields: 1 });
  assert.deepEqual(countsOf({ practice: { tags: ["x", "y"] } }, { practice: { tags: ["y"] } }), { groups: ["practice"], fields: 2 });
});

// V3-8 (second UX audit, B3-17): a row names what changed, not only the group and a count.
const HOME_BEFORE = { slug: "home", sections: [{ type: "doctor-hero", props: { title: { el: "Α" } } }, { type: "faq", props: { title: { el: "Β" } } }] };

test("a contact phone change says «Αλλαγή: Τηλέφωνο» (V3-8)", () => {
  const summary = summarizeChange({ contact: { phone: "1", email: "a@b.gr" } }, { contact: { phone: "2", email: "a@b.gr" } });
  assert.deepEqual(summary?.firstPath, ["contact", "phone"]);
  assert.equal(changeSentence(summary!), "Αλλαγή: Τηλέφωνο");
});

test("a section edit names the page and the section: «Αρχική › Κεντρική εικόνα» (V3-8)", () => {
  const after = { pages: [{ ...HOME_BEFORE, sections: [{ type: "doctor-hero", props: { title: { el: "Νέος" } } }, HOME_BEFORE.sections[1]] }] };
  const summary = summarizeChange({ pages: [HOME_BEFORE] }, after);
  assert.equal(changeSentence(summary!), "Αλλαγή: Αρχική › Κεντρική εικόνα");
});

test("a page's own name wins over the slug's fixed name, and an added page is named (V3-8)", () => {
  const named = { ...HOME_BEFORE, nav: { label: { el: "Καλώς ήρθατε" } } };
  const edited = { ...named, sections: [HOME_BEFORE.sections[0], { type: "faq", props: { title: { el: "Γ" } } }] };
  assert.equal(changeSentence(summarizeChange({ pages: [named] }, { pages: [edited] })!), "Αλλαγή: Καλώς ήρθατε › Συχνές ερωτήσεις");
  const added = { pages: [HOME_BEFORE, { slug: "about", sections: [] }] };
  assert.equal(changeSentence(summarizeChange({ pages: [HOME_BEFORE] }, added)!), "Αλλαγή: Σχετικά");
});

test("a section removed from the middle of a page is the one named, not the one after it (V3-8 review R3)", () => {
  const map = { type: "map-embed", props: {} };
  const before = { pages: [{ ...HOME_BEFORE, sections: [...HOME_BEFORE.sections, map] }] };
  const after = { pages: [{ ...HOME_BEFORE, sections: [HOME_BEFORE.sections[0], map] }] };
  assert.match(changeSentence(summarizeChange(before, after)!), /^Αλλαγή: Αρχική › Συχνές ερωτήσεις/);
});

test("more than one changed field adds «και N ακόμη» (V3-8)", () => {
  const summary = summarizeChange({ contact: { phone: "1", email: "a" } }, { contact: { phone: "2", email: "b" } });
  assert.equal(changeSentence(summary!), "Αλλαγή: Τηλέφωνο και 1 ακόμη");
});

test("a field with no label falls back to its group, and a summary from an older server keeps the old sentence (V3-8)", () => {
  const summary = summarizeChange({ rating: { unknownLeaf: 1 } }, { rating: { unknownLeaf: 2 } });
  assert.equal(changeSentence(summary!), "Αλλαγή: Βαθμολογία");
  assert.equal(changeSentence({ groups: ["practice"], fields: 3 }), "Αλλαγή: Ιατρείο, 3 πεδία");
});

test("the row sentence is in English when the editor is (V3-8)", async () => {
  try {
    await setUiLanguage("en");
    const phone = summarizeChange({ contact: { phone: "1", email: "a" } }, { contact: { phone: "2", email: "b" } });
    assert.equal(changeSentence(phone!), "Changed: Phone and 1 more");
    const section = summarizeChange({ pages: [HOME_BEFORE] }, { pages: [{ ...HOME_BEFORE, sections: [HOME_BEFORE.sections[0]] }] });
    assert.equal(changeSentence(section!), "Changed: Home › FAQ");
  } finally {
    await setUiLanguage("el");
  }
});
