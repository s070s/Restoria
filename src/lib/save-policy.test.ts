import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { withoutBlankPracticeRows } from "./editor-values";
import { errorSentence, formatTimeOfDay, READ_ONLY_SENTENCE } from "./publish-status";
import { parseContent } from "./schema";
import {
  autosaveDelay,
  canAutosave,
  classifySaveFailure,
  failureAfterEdit,
  isStickyFailure,
  leaveOutRefusedFields,
  manualSaveAnnouncement,
  partialSaveOf,
  LOCAL_AUTOSAVE_IDLE_MS,
  LOCAL_REQUEST_TIMEOUT_MS,
  refusedFieldNotice,
  resolveSaveState,
  retryDelay,
  SAVE_RETRY_BACKOFF_MS,
  SAVE_RETRY_MS,
  saveStatusLabel,
  saveStatusShortLabel,
  shouldFlushOnHide,
  shouldGuardUnload,
  type SaveFailure,
  type SaveState,
} from "./save-policy";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

test("the timing table (DESIGN §4.6)", () => {
  assert.equal(LOCAL_AUTOSAVE_IDLE_MS, 2 * SECOND);
  assert.equal(SAVE_RETRY_MS, 10 * SECOND);
  assert.equal(LOCAL_REQUEST_TIMEOUT_MS, 30 * SECOND, "a request with no answer in 30 s counts as no answer");
});

test("resolveSaveState: read-only, saving, error, dirty, clean — in that order", () => {
  const base = { dirty: false, saving: false, failure: null, readOnly: false };
  assert.equal(resolveSaveState(base), "clean");
  assert.equal(resolveSaveState({ ...base, dirty: true }), "dirty");
  assert.equal(resolveSaveState({ ...base, dirty: true, saving: true }), "saving");
  assert.equal(resolveSaveState({ ...base, dirty: true, failure: "network" }), "error");
  assert.equal(resolveSaveState({ ...base, dirty: true, saving: true, failure: "network" }), "saving", "the retry is in flight");
  assert.equal(resolveSaveState({ ...base, failure: "network" }), "clean", "undone back to the saved document: nothing left to save");
  assert.equal(resolveSaveState({ ...base, failure: "stale" }), "error", "a stale tab stays in error until it reloads");
  assert.equal(resolveSaveState({ ...base, readOnly: true, dirty: true }), "readonly");
  assert.equal(resolveSaveState({ ...base, failure: "read_only" }), "readonly");
});

test("classifySaveFailure: the specific code first, then the status class", () => {
  assert.equal(classifySaveFailure(null), "network", "fetch rejected: no answer");
  assert.equal(classifySaveFailure(409, "stale"), "stale");
  assert.equal(classifySaveFailure(403, "read_only"), "read_only");
  assert.equal(classifySaveFailure(409), "stale", "an unexplained conflict: reload, never overwrite");
  assert.equal(classifySaveFailure(401), "denied");
  assert.equal(classifySaveFailure(403, "forbidden_origin"), "denied");
  for (const status of [400, 413, 415, 422]) assert.equal(classifySaveFailure(status, "whatever"), "invalid", String(status));
  assert.equal(classifySaveFailure(500, "io_error"), "server");
  assert.equal(classifySaveFailure(503), "server");
});

test("an edit forgets a one-off failure and keeps a condition of the site", () => {
  for (const failure of ["network", "server", "invalid", "denied"] as SaveFailure[]) {
    assert.equal(failureAfterEdit(failure), null, failure);
    assert.equal(isStickyFailure(failure), false, failure);
  }
  for (const failure of ["stale", "read_only"] as SaveFailure[]) {
    assert.equal(failureAfterEdit(failure), failure, failure);
    assert.equal(isStickyFailure(failure), true, failure);
  }
  assert.equal(failureAfterEdit(null), null);
  assert.equal(isStickyFailure(null), false);
});

test("autosave runs only for unsaved edits nothing holds back", () => {
  const states: SaveState[] = ["clean", "dirty", "saving", "error", "readonly"];
  assert.deepEqual(
    states.filter((state) => canAutosave(state)),
    ["dirty"],
  );
});

test("autosave: 2 s after the last edit, with no minimum gap between saves", () => {
  const t0 = 1_000_000;
  assert.equal(autosaveDelay({ now: t0, lastEditAt: t0 }), 2 * SECOND);
  assert.equal(autosaveDelay({ now: t0 + 1_500, lastEditAt: t0 }), 500);
  assert.equal(autosaveDelay({ now: t0 + 5 * SECOND, lastEditAt: t0 }), 0);
});

test("automatic retries with growing waits (10 s, 30 s, 1 min, 2 min, then every 5 min), only for network or server trouble", () => {
  assert.deepEqual(SAVE_RETRY_BACKOFF_MS, [10 * SECOND, 30 * SECOND, MINUTE, 2 * MINUTE, 5 * MINUTE]);
  assert.equal(retryDelay("network", 0), 10 * SECOND);
  assert.equal(retryDelay("server", 0), 10 * SECOND);
  assert.equal(retryDelay("network", 1), 30 * SECOND);
  assert.equal(retryDelay("server", 3), 2 * MINUTE);
  assert.equal(retryDelay("network", 4), 5 * MINUTE);
  assert.equal(retryDelay("network", 40), 5 * MINUTE, "it never gives up while the failure lasts");
  for (const failure of ["invalid", "denied", "stale", "read_only"] as SaveFailure[]) {
    assert.equal(retryDelay(failure, 0), null, failure);
  }
  assert.equal(retryDelay(null, 0), null);
});

test("closing the tab asks first only with unsaved work; hiding it saves dirty edits", () => {
  assert.equal(shouldGuardUnload("clean", false), false);
  assert.equal(shouldGuardUnload("dirty", true), true);
  assert.equal(shouldGuardUnload("saving", false), true);
  assert.equal(shouldGuardUnload("error", true), true);
  assert.equal(shouldGuardUnload("readonly", true), false, "nothing could be saved anyway");
  assert.equal(shouldFlushOnHide("dirty"), true);
  for (const state of ["clean", "saving", "error", "readonly"] as SaveState[]) assert.equal(shouldFlushOnHide(state), false, state);
});

test("status labels (plain text): the save time, and one wording per state", () => {
  const savedAt = Date.parse("2026-09-30T08:05:00Z");
  assert.equal(saveStatusLabel("clean", { savedAt }), `Αποθηκεύτηκε στις ${formatTimeOfDay(new Date(savedAt).toISOString())}`);
  assert.match(saveStatusLabel("clean", { savedAt }), /^Αποθηκεύτηκε στις \d{2}:\d{2}$/);
  assert.equal(saveStatusLabel("clean"), "Αποθηκεύτηκε");
  assert.equal(saveStatusLabel("dirty"), "Θα αποθηκευτεί σε λίγο…");
  assert.equal(saveStatusLabel("saving"), "Αποθήκευση…");
  assert.equal(saveStatusLabel("error"), "Η αποθήκευση απέτυχε");
  assert.equal(saveStatusLabel("error", { failure: "network" }), "Η αποθήκευση απέτυχε");
  // A refused value (audit 38 GAPS-04): the status tells the owner to fix the marked field.
  assert.equal(saveStatusLabel("error", { failure: "invalid" }), "Δεν αποθηκεύτηκε — διορθώστε το πεδίο με την προειδοποίηση");
  assert.equal(saveStatusLabel("readonly"), "Μόνο για ανάγνωση");
});

test("a version only looked at (UXF-17): the status says it is a version, not «Θα αποθηκευτεί σε λίγο…»", () => {
  assert.equal(saveStatusLabel("dirty", { previewing: true }), "Προβολή έκδοσης");
  assert.equal(saveStatusShortLabel("dirty", { previewing: true }), "Προβολή έκδοσης");
  assert.equal(saveStatusLabel("dirty", { previewing: false }), "Θα αποθηκευτεί σε λίγο…");
  assert.equal(saveStatusShortLabel("dirty"), "Σε αναμονή");
  // Only the unsaved state is reworded: a failure or a save in flight keeps its own words.
  assert.equal(saveStatusLabel("error", { previewing: true }), "Η αποθήκευση απέτυχε");
});


test("the read-only notice is a full Greek sentence, worded as the banner and the save error word it", () => {
  assert.equal(
    READ_ONLY_SENTENCE,
    "Αυτός ο ιστότοπος ανοίγει μόνο για ανάγνωση — οι αλλαγές δεν αποθηκεύονται. Για να τον επεξεργαστείτε, φτιάξτε αντίγραφο.",
    "DESIGN §4.1's banner, verbatim",
  );
  assert.equal(READ_ONLY_SENTENCE, errorSentence("read_only"), "one read-only sentence");
});

/* ---------- UXF-16: a refused value no longer stops saving the rest ---------- */

const DOCTOR_CONTENT = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));

/** The saved document, and a copy the Owner edited: `edit` changes the copy. */
function savedAndEdited(edit: (doc: Record<string, any>) => void) {
  const saved = parseContent(structuredClone(DOCTOR_CONTENT));
  const edited = structuredClone(saved) as Record<string, any>;
  edit(edited);
  return { saved, edited };
}

test("UXF-16: a patch with one invalid and two valid fields: the two go out, the one is left at its saved value and reported", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.contact.email = "info@"; // half-typed: refused
    doc.contact.phone = "+30 210 7654321"; // valid
    doc.identity.name = { el: "Νέο όνομα", en: "New name" }; // valid
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.equal(doc.contact.email, saved.contact.email, "the refused value is left out: the saved one stays");
  assert.equal(doc.contact.phone, "+30 210 7654321");
  assert.deepEqual(doc.identity.name, { el: "Νέο όνομα", en: "New name" });
  assert.equal(refused.length, 1);
  assert.deepEqual(refused[0].path, ["contact", "email"]);
  assert.equal(refused[0].labelPath, "contact.email");
  assert.match(refused[0].reason, /email/);
  assert.equal(edited.contact.email, "info@", "the Owner's document is never changed: nothing typed is lost");
  assert.doesNotThrow(() => parseContent(structuredClone(doc)), "what goes out is a document the server accepts");
});

test("UXF2-B6-B review R1: an emptied closure date keeps the closures as saved, and the other edits go out", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.contact.closures = [{ from: "", to: "2026-08-25" }];
    doc.contact.phone = "+30 210 7654321";
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(refused.map((field) => field.labelPath), ["contact.closures.from"]);
  assert.deepEqual(doc.contact.closures, saved.contact.closures);
  assert.equal(doc.contact.phone, "+30 210 7654321");
  assert.doesNotThrow(() => parseContent(structuredClone(doc)), "what goes out is a document the server accepts");
});

test("UXF-16: a document with nothing refused comes back as the same object", () => {
  const { saved, edited } = savedAndEdited((doc) => (doc.contact.phone = "210 7654321"));
  const result = leaveOutRefusedFields(edited, saved);
  assert.equal(result.doc, edited);
  assert.deepEqual(result.refused, []);
});

test("UXF-16: a refused value inside a list (a service's address, an opening time) puts back that whole list; a link is put back alone", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services[0].slug = "Not A Slug";
    doc.contact.hours[0].ranges[0].open = "";
    doc.contact.socials.facebook = "www.facebook.com/x";
    doc.practice.services[1].name = { el: "Άλλο", en: "Other" };
    doc.identity.name = { el: "Νέο όνομα", en: "New name" };
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(refused.map((field) => field.labelPath).sort(), ["contact.hours.ranges.open", "contact.socials.facebook", "practice.services.slug"]);
  assert.deepEqual(doc.practice.services, saved.practice.services, "the services list waits as a whole, other edits in it with it (UXF-16 review H1)");
  assert.deepEqual(doc.contact.hours, saved.contact.hours);
  assert.equal(doc.contact.socials.facebook, saved.contact.socials.facebook);
  assert.deepEqual(doc.identity.name, { el: "Νέο όνομα", en: "New name" }, "an edit outside the lists goes out");
  assert.doesNotThrow(() => parseContent(structuredClone(doc)));
});

test("UXF-16 review H1: services reordered, a refused slug in one: the saved list goes out, no row takes another row's address", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services.reverse();
    doc.practice.services[0].slug = "Not A Slug";
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.equal(refused.length, 1);
  assert.deepEqual(doc.practice.services, saved.practice.services);
  assert.doesNotThrow(() => parseContent(structuredClone(doc)), "the server accepts it (no duplicate address)");
});

test("UXF-16 review H1: a service added at the top and a refused slug in the last old one: the saved list goes out, no service is lost", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services.unshift({ ...structuredClone(doc.practice.services[0]), slug: "brand-new" });
    doc.practice.services[doc.practice.services.length - 1].slug = "Not A Slug";
  });
  const { doc } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(doc.practice.services, saved.practice.services);
  assert.deepEqual(
    doc.practice.services.map((service: { slug: string }) => service.slug),
    ["cystoscopy", "consultation"],
  );
  assert.doesNotThrow(() => parseContent(structuredClone(doc)));
});

test("UXF-16 review H1: the first opening range deleted and the second's close emptied: the saved hours go out, no range the Owner never typed", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    const ranges = doc.contact.hours[0].ranges;
    assert.equal(ranges.length, 2, "the example's first day has two ranges");
    ranges.shift();
    ranges[0].close = "";
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(refused[0].path, ["contact", "hours", 0, "ranges", 0, "close"]);
  assert.deepEqual(doc.contact.hours, saved.contact.hours);
  assert.doesNotThrow(() => parseContent(structuredClone(doc)));
});

test("UXF-16 review H1: a form or a CV entry reordered with a refused value: the whole list is put back", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.cv.education.reverse();
    doc.practice.cv.education[0].url = "www.not-a-link";
    doc.forms[0].id = "bad id";
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(refused.map((field) => field.labelPath).sort(), ["forms.id", "practice.cv.education.url"]);
  assert.deepEqual(doc.practice.cv.education, saved.practice.cv.education);
  assert.deepEqual(doc.forms, saved.forms);
  assert.doesNotThrow(() => parseContent(structuredClone(doc)));
});

test("UXF-16 review H1: dr-deigmatias-like content (reordered, added and deleted rows plus one refused value) saves the last saved lists", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services.reverse();
    doc.practice.services.push({ ...structuredClone(doc.practice.services[0]), slug: "added-service" });
    doc.contact.hours[0].ranges.shift();
    doc.contact.hours.pop();
    doc.contact.address.street = "Νέα οδός 5"; // valid, outside the lists
    doc.contact.email = "half@"; // refused, outside the lists
    doc.contact.hours[1].ranges[0].open = "9"; // refused, inside the hours list
  });
  const { doc } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(doc.contact.hours, saved.contact.hours);
  assert.equal(doc.contact.email, saved.contact.email);
  assert.deepEqual(
    doc.practice.services.map((s: { slug: string }) => s.slug),
    ["consultation", "cystoscopy", "added-service"],
    "the services list has no refused value: the Owner's order and new row go out",
  );
  assert.equal(doc.contact.address.street, "Νέα οδός 5");
  assert.doesNotThrow(() => parseContent(structuredClone(doc)));
});

test("UXF-16: a new row whose value is refused has no saved value to fall back on: the row is left out of what goes out", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services.push({ ...structuredClone(doc.practice.services[0]), slug: "bad slug" });
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.equal(doc.practice.services.length, saved.practice.services.length);
  assert.equal(refused.length, 1);
  assert.deepEqual(refused[0].path, ["practice", "services", saved.practice.services.length, "slug"]);
  assert.equal(edited.practice.services.length, saved.practice.services.length + 1, "the Owner's row is still there");
});

const LABEL_OF = (labelPath: string) => labelPath;

test("UXF-16 review M1: a new blank service (appended, or moved up) is no refused value and blocks nothing", () => {
  const appended = savedAndEdited((doc) => {
    doc.practice.services.push({ ...structuredClone(doc.practice.services[0]), slug: "" });
    doc.contact.address.street = "Νέα οδός 5";
  });
  assert.equal(partialSaveOf(appended.edited as never, appended.saved, { prepare: withoutBlankPracticeRows, labelOf: LABEL_OF }), null);

  const movedUp = savedAndEdited((doc) => {
    doc.practice.services.unshift({ ...structuredClone(doc.practice.services[0]), slug: "" });
    doc.contact.address.street = "Νέα οδός 6";
  });
  assert.equal(partialSaveOf(movedUp.edited as never, movedUp.saved, { prepare: withoutBlankPracticeRows, labelOf: LABEL_OF }), null);
});

test("UXF-16 review M1: a blank service next to a refused value: the blank row is dropped as before, the refusal is the only one named", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services.unshift({ ...structuredClone(doc.practice.services[0]), slug: "" });
    doc.contact.email = "half@";
    doc.contact.address.street = "Νέα οδός 7";
  });
  const partial = partialSaveOf(edited as never, saved, { prepare: withoutBlankPracticeRows, labelOf: LABEL_OF });
  assert.ok(partial);
  assert.deepEqual(partial.path, ["contact", "email"]);
  const sent = partial.doc as unknown as Record<string, any>;
  assert.equal(sent.contact.address.street, "Νέα οδός 7");
  assert.deepEqual(sent.practice.services, saved.practice.services, "the blank row is not sent");
  assert.doesNotThrow(() => parseContent(structuredClone(sent)));
});

test("UXF-16 re-review: a blank service above a refused one: the reported path is the editor's own row, not the row of the list without blanks", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.practice.services.unshift({ ...structuredClone(doc.practice.services[0]), slug: "" });
    doc.practice.services[2].slug = "Bad Slug";
  });
  const partial = partialSaveOf(edited as never, saved, { prepare: withoutBlankPracticeRows, labelOf: LABEL_OF });
  assert.ok(partial);
  assert.deepEqual(partial.path, ["practice", "services", 2, "slug"]);
});

test("UXF-16 review M2: a half-typed form recipient on a site whose saved document has none: the key is left out, the rest saves", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.integrations.formDelivery.recipient = "half@";
    doc.identity.name = { el: "Νέο όνομα", en: "New name" };
  });
  assert.equal("recipient" in saved.integrations.formDelivery, false, "the saved document has no recipient key (as dr-deigmatias)");
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(refused.map((field) => field.labelPath), ["integrations.formDelivery.recipient"]);
  const sent = doc as Record<string, any>;
  assert.equal("recipient" in sent.integrations.formDelivery, false);
  assert.deepEqual(sent.identity.name, { el: "Νέο όνομα", en: "New name" });
  assert.equal(edited.integrations.formDelivery.recipient, "half@", "the Owner's typing stays in the editor");
  assert.doesNotThrow(() => parseContent(structuredClone(sent)));
});

test("UXF-16 review M3: a half-typed mobile is left out and the rest goes out; a stored mobile of existing content is never refused", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.contact.mobile = "69";
    doc.contact.address.street = "Νέα οδός 8";
  });
  const { doc, refused } = leaveOutRefusedFields(edited, saved);
  assert.deepEqual(refused.map((field) => field.labelPath), ["contact.mobile"]);
  const sent = doc as Record<string, any>;
  assert.equal(sent.contact.mobile, saved.contact.mobile);
  assert.equal(sent.contact.address.street, "Νέα οδός 8");
  assert.doesNotThrow(() => parseContent(structuredClone(sent)));
  assert.deepEqual(leaveOutRefusedFields(saved, saved).refused, [], "the stored mobile passes");
});

test("UXF-16: the notice names the field and says the rest was saved", () => {
  assert.equal(
    refusedFieldNotice("Email", "Δεν μοιάζει με διεύθυνση email."),
    "Το πεδίο «Email» δεν αποθηκεύτηκε ακόμη: Δεν μοιάζει με διεύθυνση email. Οι υπόλοιπες αλλαγές αποθηκεύτηκαν.",
  );
});

test("UXF-16 review H1/L2: a refusal inside a list says the list waits with it; more refused fields are counted", () => {
  const inList = refusedFieldNotice("Αναγνωριστικό", "Λάθος.", { insideList: true });
  assert.equal(
    inList,
    "Το πεδίο «Αναγνωριστικό» δεν αποθηκεύτηκε ακόμη: Λάθος. Οι αλλαγές της ίδιας λίστας περιμένουν μαζί του· οι υπόλοιπες αποθηκεύτηκαν.",
  );
  assert.match(refusedFieldNotice("Email", "Λάθος.", { more: 1 }), /Οι υπόλοιπες αλλαγές αποθηκεύτηκαν\. Και ένα ακόμη πεδίο περιμένει διόρθωση\.$/);
  assert.match(refusedFieldNotice("Email", "Λάθος.", { more: 3 }), /Και 3 ακόμη πεδία περιμένουν διόρθωση\.$/);
});

test("UXF-16 review L2: the notice of a save with several refused fields names the first and counts the others", () => {
  const { saved, edited } = savedAndEdited((doc) => {
    doc.contact.email = "half@";
    doc.contact.phone = "12";
    doc.practice.services[0].slug = "Bad Slug";
  });
  const partial = partialSaveOf(edited as never, saved, { prepare: (doc) => doc, labelOf: LABEL_OF });
  assert.ok(partial);
  assert.match(partial.message, /Και 2 ακόμη πεδία περιμένουν διόρθωση\.$/);
  const single = partialSaveOf(savedAndEdited((doc) => (doc.practice.services[0].slug = "Bad Slug")).edited as never, saved, { prepare: (doc) => doc, labelOf: LABEL_OF });
  assert.ok(single);
  assert.match(single.message, /Οι αλλαγές της ίδιας λίστας περιμένουν μαζί του/);
});

test("a phone's save status is one short word for every state, the sentence of `saveStatusLabel` staying the status's text (UX-028)", () => {
  const states = ["clean", "dirty", "saving", "error", "readonly"] as const;
  assert.deepEqual(
    states.map((state) => saveStatusShortLabel(state)),
    ["Αποθηκεύτηκε", "Σε αναμονή", "Αποθήκευση…", "Δεν αποθηκεύτηκε", "Μόνο για ανάγνωση"],
  );
  for (const state of states) assert.ok(saveStatusShortLabel(state).length <= 18, state);
});

test("UXF2-B7-21: a manual save is announced only when the status line does not change (clean before and after)", () => {
  assert.equal(manualSaveAnnouncement("dirty", "clean"), null, "the status says «Αποθηκεύτηκε στις …»");
  assert.equal(manualSaveAnnouncement("clean", "clean"), "Αποθηκεύτηκε.");
  assert.equal(manualSaveAnnouncement("clean", "dirty"), null);
  assert.equal(manualSaveAnnouncement("dirty", "error"), null);
});

test("UXF2-B7-21 (review): Ctrl+S reads the state before saving and announces only what `manualSaveAnnouncement` gives", () => {
  const gates = readFileSync(resolve(process.cwd(), "src/app/admin/shell/use-publish-gates.ts"), "utf8");
  const body = gates.slice(gates.indexOf("async function handleSave()"), gates.indexOf("return {", gates.indexOf("async function handleSave()")));
  const before = body.indexOf("const stateBefore = controller.saveState();");
  assert.ok(before !== -1 && before < body.indexOf('controller.save("manual")'), "the state is read before the save");
  assert.match(body, /manualSaveAnnouncement\(stateBefore, controller\.saveState\(\)\)/);
  assert.doesNotMatch(body, /SAVED_ANNOUNCEMENT/, "no announcement that skips the check");
  assert.equal((body.match(/announce\(/g) ?? []).length, 1, "one announcement at most");
});
