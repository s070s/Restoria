import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_ACCOUNTS } from "./client-accounts";
import { HOURS_SCHEDULES } from "@/lib/hours-edit";
import { EMPTY_CLIENT_FORM, hoursFromWeek } from "./client-form";
import {
  buildDraft,
  clearDraft,
  CLIENT_SHEET_DRAFT_KEY,
  draftDateLabel,
  draftMayBeWritten,
  DRAFT_MAX_AGE_DAYS,
  hasTypedValue,
  mergeDraftValues,
  parseDraftEntry,
  readDraft,
  writeDraft,
  type DraftStorage,
} from "./client-sheet-draft";

/** «Νέος πελάτης…» keeps what was typed (UXF-01): the pure draft behind «Συνέχεια από το πρόχειρο». */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOON = new Date(2026, 10, 20, 12, 0, 0);

function memoryStorage(): DraftStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

function typedDraft(now = NOON, startedFrom = "") {
  const values = { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Ελένη Ιωαννίδου", city: "Αθήνα", hours: hoursFromWeek(HOURS_SCHEDULES[0].week), accounts: { ...EMPTY_ACCOUNTS, google: { login: "a@b.gr", recovery: "" } } };
  return buildDraft({ now, startedFrom, step: 3, values, siteName: "Ιατρείο Ιωαννίδου", folder: null, kept: { links: ["x"] }, loadedFileName: "pelatis.json", photoNames: ["portrait.jpg"] });
}

test("the draft is written, read back and merged into the form unchanged", () => {
  const storage = memoryStorage();
  const draft = typedDraft();
  writeDraft(storage, draft);
  assert.ok(storage.items.has(CLIENT_SHEET_DRAFT_KEY), "the key is restoria.clientSheetDraft");
  assert.equal(CLIENT_SHEET_DRAFT_KEY, "restoria.clientSheetDraft");
  const read = readDraft(storage, NOON, "");
  assert.ok(read);
  assert.equal(read.step, 3);
  assert.equal(read.siteName, "Ιατρείο Ιωαννίδου");
  assert.equal(read.loadedFileName, "pelatis.json");
  assert.deepEqual(read.photoNames, ["portrait.jpg"]);
  assert.deepEqual(read.kept, { links: ["x"] });
  assert.deepEqual(mergeDraftValues(read.values), draft.values);
});

test("a draft of 14 days is kept, an older one is gone, and reading it removes it", () => {
  const storage = memoryStorage();
  writeDraft(storage, typedDraft());
  const lastDay = new Date(NOON.getTime() + DRAFT_MAX_AGE_DAYS * DAY_MS);
  assert.ok(readDraft(storage, lastDay, ""), "exactly 14 days old: still offered");
  const expired = new Date(NOON.getTime() + DRAFT_MAX_AGE_DAYS * DAY_MS + 1000);
  assert.equal(readDraft(storage, expired, ""), null, "older than 14 days: not offered");
  assert.equal(storage.items.has(CLIENT_SHEET_DRAFT_KEY), false, "an expired draft is removed");
});

test("a draft of another start (a client's record) is not offered, and keeps its place", () => {
  const storage = memoryStorage();
  writeDraft(storage, typedDraft());
  assert.equal(readDraft(storage, NOON, "other"), null);
  assert.ok(storage.items.has(CLIENT_SHEET_DRAFT_KEY));
});

test("damaged text, a missing key and storage that throws give no draft and no error", () => {
  assert.equal(parseDraftEntry(null, NOON), null);
  assert.equal(parseDraftEntry({ savedAt: "x" }, NOON), null);
  assert.equal(parseDraftEntry({ ...typedDraft(), savedAt: "not a date" }, NOON), null);
  const damaged = memoryStorage();
  damaged.items.set(CLIENT_SHEET_DRAFT_KEY, "{not json");
  assert.equal(readDraft(damaged, NOON, ""), null);
  assert.equal(damaged.items.has(CLIENT_SHEET_DRAFT_KEY), false, "damaged text is removed");
  const broken: DraftStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("full");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readDraft(broken, NOON, ""), null);
  assert.equal(writeDraft(broken, typedDraft()), false, "a draft that could not be written says so");
  assert.doesNotThrow(() => clearDraft(broken, ""));
});

test("merging fills what a draft lacks from the empty form and drops what has the wrong type", () => {
  const merged = mergeDraftValues({ nameEl: "Δρ. Α", phone: 5, hours: "later", accounts: { google: { login: "g@x.gr" }, nope: 1 }, unknownField: "x" });
  assert.equal(merged.nameEl, "Δρ. Α");
  assert.equal(merged.phone, "", "a number is no phone");
  assert.equal(merged.hours, null);
  assert.equal(merged.accounts.google.login, "g@x.gr");
  assert.equal(merged.accounts.google.recovery, "");
  assert.equal(merged.accounts.cloudflare.login, "");
  assert.ok(!("unknownField" in merged));
});

test("clearing removes the draft", () => {
  const storage = memoryStorage();
  writeDraft(storage, typedDraft());
  clearDraft(storage, "");
  assert.equal(readDraft(storage, NOON, ""), null);
  assert.equal(storage.items.has(CLIENT_SHEET_DRAFT_KEY), false, "the last draft takes the key with it");
});

function storedDraftStarts(storage: ReturnType<typeof memoryStorage>): string[] {
  const stored = JSON.parse(storage.items.get(CLIENT_SHEET_DRAFT_KEY) ?? "{}") as { drafts?: Record<string, unknown> };
  return Object.keys(stored.drafts ?? {});
}

test("a record sheet draft leaves the new-client draft in place (UXF-01 review 2a)", () => {
  const storage = memoryStorage();
  assert.equal(writeDraft(storage, typedDraft(NOON, "")), true);
  assert.equal(writeDraft(storage, typedDraft(new Date(NOON.getTime() + 1000), "record-1")), true);
  assert.equal(readDraft(storage, NOON, "")?.startedFrom, "", "the new-client draft is still there");
  assert.equal(readDraft(storage, NOON, "record-1")?.startedFrom, "record-1");
  assert.deepEqual(storedDraftStarts(storage).sort(), ["", "record-1"], "one key holds a draft per start");
});

test("clearing one start keeps the other (UXF-01 review 2a)", () => {
  const storage = memoryStorage();
  writeDraft(storage, typedDraft(NOON, ""));
  writeDraft(storage, typedDraft(NOON, "record-1"));
  clearDraft(storage, "record-1", NOON); // `now` pinned: the default is the real clock, and the NOON drafts would be over 14 days old
  assert.equal(readDraft(storage, NOON, "record-1"), null);
  assert.ok(readDraft(storage, NOON, ""));
});

test("only the five newest starts are kept, and an expired one goes when another is written", () => {
  const storage = memoryStorage();
  for (let index = 0; index < 7; index += 1) writeDraft(storage, typedDraft(new Date(NOON.getTime() + index * 1000), `start-${index}`));
  const later = new Date(NOON.getTime() + 10_000);
  assert.equal(readDraft(storage, later, "start-0"), null);
  assert.equal(readDraft(storage, later, "start-1"), null);
  for (let index = 2; index < 7; index += 1) assert.ok(readDraft(storage, later, `start-${index}`), `start-${index}`);
  writeDraft(storage, typedDraft(new Date(NOON.getTime() + 20 * DAY_MS), "fresh"));
  assert.deepEqual(storedDraftStarts(storage), ["fresh"], "the expired five are pruned by the write");
});

test("storage that refuses the write gives false, and a working one gives true", () => {
  const blocked: DraftStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error("full");
    },
    removeItem: () => {},
  };
  assert.equal(writeDraft(blocked, typedDraft()), false);
  assert.equal(writeDraft(memoryStorage(), typedDraft()), true);
});

test("a value typed anywhere counts: a text, the hours, an account, a loaded file, a picked photo; the opening values do not", () => {
  assert.equal(hasTypedValue(EMPTY_CLIENT_FORM, EMPTY_CLIENT_FORM), false);
  assert.equal(hasTypedValue({ ...EMPTY_CLIENT_FORM, city: "Αθήνα" }, EMPTY_CLIENT_FORM), true);
  assert.equal(hasTypedValue({ ...EMPTY_CLIENT_FORM, hours: hoursFromWeek(HOURS_SCHEDULES[0].week) }, EMPTY_CLIENT_FORM), true);
  assert.equal(hasTypedValue({ ...EMPTY_CLIENT_FORM, accounts: { ...EMPTY_ACCOUNTS, brevo: { login: "x", recovery: "" } } }, EMPTY_CLIENT_FORM), true);
  assert.equal(hasTypedValue(EMPTY_CLIENT_FORM, EMPTY_CLIENT_FORM, { loadedFile: true }), true);
  assert.equal(hasTypedValue(EMPTY_CLIENT_FORM, EMPTY_CLIENT_FORM, { pickedPhotos: 1 }), true);
  const opened = { ...EMPTY_CLIENT_FORM, nameEl: "Από πελάτη", phone: "2310" };
  assert.equal(hasTypedValue(opened, opened), false, "a sheet opened from a record is untouched until something changes");
  assert.equal(hasTypedValue({ ...opened, phone: "2311" }, opened), true);
});

test("an unanswered offer is never replaced: nothing is written while it is on screen (UXF-01 review 2b)", () => {
  assert.equal(draftMayBeWritten({ typedSomething: true, created: false, offered: false }), true);
  assert.equal(draftMayBeWritten({ typedSomething: true, created: false, offered: true }), false, "typing does not answer the offer");
  assert.equal(draftMayBeWritten({ typedSomething: false, created: false, offered: false }), false, "nothing typed, nothing to keep");
  assert.equal(draftMayBeWritten({ typedSomething: true, created: true, offered: false }), false, "the site exists");
});

test("the offer names the day the draft was saved, day first", () => {
  assert.equal(draftDateLabel(typedDraft().savedAt), "20/11/2026");
  assert.equal(draftDateLabel("not a date"), "");
});
