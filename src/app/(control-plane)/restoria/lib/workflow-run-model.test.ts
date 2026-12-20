import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkPaste,
  closeGuardStep,
  filledCopyValues,
  humanCardControls,
  linkParamsFor,
  mayExecute,
  needsTypedWord,
  runActionLabel,
  runActions,
  runStepLabel,
  shouldPoll,
  type CloseGuardEvent,
  type CloseGuardState,
} from "./workflow-run-model";
import { DESTRUCTIVE_CONFIRM_WORD, type HumanCard, type PasteField } from "./workflow-model";

const SECRET_BOX: PasteField = { label: "Κλειδί", secret: true, pattern: "^tok_[A-Za-z0-9]{12,}$" };

test("checkPaste trims, then refuses empty text, a too long one and a wrong shape; a good value is returned trimmed", () => {
  assert.deepEqual(checkPaste(SECRET_BOX, "   "), { ok: false, problem: "empty" });
  assert.deepEqual(checkPaste(SECRET_BOX, "abc"), { ok: false, problem: "shape" });
  assert.deepEqual(checkPaste(SECRET_BOX, `tok_${"a".repeat(2000)}`), { ok: false, problem: "too_long" });
  assert.deepEqual(checkPaste(SECRET_BOX, "  tok_abcdefghijkl \n"), { ok: true, value: "tok_abcdefghijkl" });
  assert.deepEqual(checkPaste({ ...SECRET_BOX, pattern: "(" }, "tok_abcdefghijkl"), { ok: false, problem: "shape" });
});

/** Runs events through the guard; the states and closes it answered. */
function walk(events: readonly [CloseGuardEvent, boolean][], from: CloseGuardState = "idle"): [CloseGuardState, boolean][] {
  let state = from;
  return events.map(([event, filled]) => {
    const step = closeGuardStep(state, event, filled);
    state = step.state;
    return [step.state, step.close];
  });
}

test("closing with a secret in the box asks twice, and only the second yes closes", () => {
  assert.deepEqual(walk([["close", true], ["yes", true], ["yes", true]]), [["first", false], ["second", false], ["idle", true]]);
});

test("closing again while asking keeps the question; «no» goes back to idle at any point", () => {
  assert.deepEqual(walk([["close", true], ["close", true], ["no", true]]), [["first", false], ["first", false], ["idle", false]]);
  assert.deepEqual(walk([["close", true], ["yes", true], ["close", true], ["no", true]]), [["first", false], ["second", false], ["second", false], ["idle", false]]);
});

test("an empty box closes at once, and a box emptied while asking (saved) closes on the next close without asking", () => {
  assert.deepEqual(walk([["close", false]]), [["idle", true]]);
  assert.deepEqual(walk([["close", false]], "first"), [["idle", true]]);
  assert.deepEqual(walk([["yes", true]], "idle"), [["idle", false]]);
});

test("runActions per state", () => {
  assert.deepEqual(runActions("never_run", false), ["check"]);
  assert.deepEqual(runActions("never_run", true), ["check", "execute"]);
  assert.deepEqual(runActions("done", true), ["check", "execute"]);
  assert.deepEqual(runActions("failed", true), ["retry", "check", "execute", "park"]);
  assert.deepEqual(runActions("failed", false), ["retry", "check", "park"]);
  assert.deepEqual(runActions("waiting_for_you", true), ["retry", "check", "execute", "park"]);
  assert.deepEqual(runActions("running", false), ["retry", "check", "park"]);
  assert.deepEqual(runActions("parked", true), ["unpark", "check", "execute"]);
});

test("polling runs while a request is in flight or the saved state is running, else not", () => {
  assert.equal(shouldPoll("running", false), true);
  assert.equal(shouldPoll(null, true), true);
  assert.equal(shouldPoll("waiting_for_you", false), false);
  assert.equal(shouldPoll(null, false), false);
});

test("a destructive step needs exactly the typed word before the confirm", () => {
  const plain = [{}, {}];
  const destructive = [{}, { destructive: true }];
  assert.equal(needsTypedWord(plain), false);
  assert.equal(needsTypedWord(destructive), true);
  assert.equal(mayExecute(plain, ""), true);
  assert.equal(mayExecute(destructive, ""), false);
  assert.equal(mayExecute(destructive, "διαγραφη"), false);
  assert.equal(mayExecute(destructive, DESTRUCTIVE_CONFIRM_WORD), true);
});

test("run step labels reuse the plan's words", () => {
  assert.equal(runStepLabel("waiting_for_you"), "χρειάζεται εσάς");
  assert.equal(runStepLabel("done"), "έγινε");
  assert.equal(runStepLabel("failed"), "απέτυχε");
  assert.equal(runStepLabel("pending"), "επόμενο");
});

const CARD: HumanCard = {
  instructions: "Κάντε κάτι.",
  linkId: "cf-tokens",
  copyValues: [{ label: "Όνομα", value: "x" }, { label: "Ρόλος", value: "y" }],
  paste: SECRET_BOX,
};

test("a card shows its controls only while the step waits; a card without a page or paste box hides them", () => {
  assert.deepEqual(humanCardControls(CARD, "waiting_for_you"), { openPage: true, choicePages: [], copyCount: 2, pasteBox: true, submit: true });
  assert.deepEqual(humanCardControls(CARD, "done"), { openPage: false, choicePages: [], copyCount: 0, pasteBox: false, submit: false });
  assert.deepEqual(humanCardControls({ instructions: "Ναι.", copyValues: [] }, "waiting_for_you"), { openPage: false, choicePages: [], copyCount: 0, pasteBox: false, submit: true });
  const choice = { instructions: "Ναι.", copyValues: [], choiceLinkIds: ["gh-tokens", "cf-tokens"] };
  assert.deepEqual(humanCardControls(choice, "waiting_for_you").choicePages, ["gh-tokens", "cf-tokens"]);
  assert.deepEqual(humanCardControls(choice, "done").choicePages, []);
});

test("filledCopyValues fills the run's inputs and leaves out a row whose input is not read yet", () => {
  const copies = [
    { label: "Πρώτος", value: "{ns1}" },
    { label: "Δεύτερος", value: "{ns2}" },
    { label: "Σταθερό", value: "restoria" },
  ];
  assert.deepEqual(filledCopyValues(copies, { ns1: "ada.ns.cloudflare.com" }), [
    { label: "Πρώτος", value: "ada.ns.cloudflare.com" },
    { label: "Σταθερό", value: "restoria" },
  ]);
  assert.deepEqual(filledCopyValues(copies, { ns1: "a", ns2: "" }).map((copy) => copy.value), ["a", "restoria"]);
});

test("linkParamsFor keeps only the values the address names", () => {
  assert.deepEqual(linkParamsFor("cf-tokens", { accountId: "a1" }), {});
  assert.deepEqual(linkParamsFor("cf-members", { accountId: "a1", other: "z" }), { accountId: "a1" });
  assert.deepEqual(linkParamsFor("nope", { accountId: "a1" }), {});
});

test("the confirm button names its own action, the workflow's title, never a generic word (UXF-22)", () => {
  assert.equal(runActionLabel("execute", "Ανανέωση κλειδιού Cloudflare"), "Ανανέωση κλειδιού Cloudflare");
  assert.equal(runActionLabel("check", "Ανανέωση κλειδιού Cloudflare"), "Έλεγχος");
  assert.equal(runActionLabel("park", "x"), "Για αργότερα");
});
