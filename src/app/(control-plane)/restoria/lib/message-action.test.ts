import assert from "node:assert/strict";
import test from "node:test";
import { runMessageAction, type MessageAction, type MessageActionRun } from "./message-action";

function record() {
  const events: string[] = [];
  const hooks = {
    setBusy: (busy: boolean) => events.push(`busy ${busy}`),
    announce: (message: string) => events.push(`say ${message}`),
    focusClose: () => events.push("focus close"),
  };
  return { events, hooks };
}

function action(outcome: { ok: boolean; message: string }, calls: string[]): MessageAction {
  return {
    label: "Αντίγραφο ασφαλείας τώρα",
    busyLabel: "Γίνεται αντίγραφο ασφαλείας…",
    onSelect: async () => {
      calls.push("run");
      return outcome;
    },
  };
}

test("UXF-41 M6: while the action runs the dialog is busy, a second press starts nothing, and the result is announced", async () => {
  const { events, hooks } = record();
  const calls: string[] = [];
  const run: MessageActionRun = { running: false };
  const pressed = [runMessageAction(action({ ok: true, message: "Έγινε." }, calls), run, hooks), runMessageAction(action({ ok: true, message: "Έγινε." }, calls), run, hooks)];
  await Promise.all(pressed);
  assert.deepEqual(calls, ["run"], "one request, not two");
  assert.deepEqual(events, ["busy true", "say ", "say Έγινε.", "busy false"]);
  assert.equal(run.running, false, "free again for the next press");
});

test("UXF-41 M6: a refusal is announced and the focus goes to «Κλείσιμο»", async () => {
  const { events, hooks } = record();
  await runMessageAction(action({ ok: false, message: "Δεν έγινε." }, []), { running: false }, hooks);
  assert.deepEqual(events, ["busy true", "say ", "say Δεν έγινε.", "focus close", "busy false"]);
});

test("UXF-41 M6: an action that throws still frees the button", async () => {
  const { hooks } = record();
  const run: MessageActionRun = { running: false };
  const failing: MessageAction = { label: "x", busyLabel: "y", onSelect: async () => Promise.reject(new Error("boom")) };
  await assert.rejects(runMessageAction(failing, run, hooks), /boom/);
  assert.equal(run.running, false);
});
