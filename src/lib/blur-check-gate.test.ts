import assert from "node:assert/strict";
import { test } from "node:test";
import { PRESS_SETTLE_MS, createBlurCheckGate } from "@/lib/blur-check-gate";

/** AUD-05-b-001: a blur check caused by a press waits until the press settles. */

/** A document that only records listeners; `fire` calls them like the browser would. */
function fakeDocument() {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  return {
    addEventListener(type: string, listener: (event: Event) => void, options?: boolean | { once?: boolean }) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
      return options;
    },
    removeEventListener(type: string, listener: (event: Event) => void) {
      listeners.get(type)?.delete(listener);
    },
    count(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
    total() {
      return [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
    },
    fire(type: string) {
      for (const listener of [...(listeners.get(type) ?? [])]) listener({ type } as Event);
    },
  };
}

/** A schedule that holds its callbacks until the test runs them. */
function fakeSchedule() {
  const pending = new Map<number, { callback: () => void; delayMs: number }>();
  let nextId = 1;
  return {
    schedule(callback: () => void, delayMs: number) {
      const id = nextId++;
      pending.set(id, { callback, delayMs });
      return id;
    },
    cancel(id: number) {
      pending.delete(id);
    },
    delays: () => [...pending.values()].map((entry) => entry.delayMs),
    /** Runs what is due after `delayMs` (the smallest delays first), including what that schedules. */
    runDue(delayMs: number) {
      for (const [id, entry] of [...pending]) {
        if (entry.delayMs > delayMs) continue;
        pending.delete(id);
        entry.callback();
      }
    },
  };
}

function setup() {
  const doc = fakeDocument();
  const timers = fakeSchedule();
  const gate = createBlurCheckGate(timers.schedule, timers.cancel);
  let calls = 0;
  const check = () => {
    calls += 1;
  };
  return { doc, timers, gate, check, calls: () => calls };
}

test("(a) with no press in progress the check runs at once", () => {
  const { gate, check, calls } = setup();
  gate.run(check);
  assert.equal(calls(), 1);
});

test("(b) a press, a blur, then the click: the check runs once, after the scheduled 0", () => {
  const { doc, timers, gate, check, calls } = setup();
  gate.pointerDown(doc as unknown as EventTarget);
  gate.run(check);
  assert.equal(calls(), 0, "held back while the press is on");
  doc.fire("click");
  assert.equal(calls(), 0, "not inside the click itself: the click's own effect comes first");
  assert.deepEqual(timers.delays(), [0]);
  timers.runDue(0);
  assert.equal(calls(), 1);
  timers.runDue(PRESS_SETTLE_MS);
  assert.equal(calls(), 1, "once");
});

test("(c) a press that ends without a click: the check runs after the settle time", () => {
  const { doc, timers, gate, check, calls } = setup();
  gate.pointerDown(doc as unknown as EventTarget);
  gate.run(check);
  doc.fire("pointerup");
  assert.deepEqual(timers.delays(), [PRESS_SETTLE_MS]);
  timers.runDue(0);
  assert.equal(calls(), 0, "still waiting for a click");
  timers.runDue(PRESS_SETTLE_MS);
  assert.equal(calls(), 0, "the settle timer only ends the press; the check follows on the next tick");
  timers.runDue(0);
  assert.equal(calls(), 1);
  gate.run(check);
  assert.equal(calls(), 2, "after settling, checks run at once again");
});

test("(d) a second press listens only once and every listener is removed after settling", () => {
  const { doc, timers, gate, check, calls } = setup();
  gate.pointerDown(doc as unknown as EventTarget);
  gate.pointerDown(doc as unknown as EventTarget);
  assert.equal(doc.count("click"), 1);
  assert.equal(doc.count("pointerup"), 1);
  assert.equal(doc.count("pointercancel"), 1);
  gate.run(check);
  doc.fire("pointerup");
  doc.fire("click");
  assert.equal(doc.total(), 0, "no listener left");
  assert.deepEqual(timers.delays(), [0], "the fallback timer was cleared");
  timers.runDue(0);
  assert.equal(calls(), 1);
});

test("(e) pointercancel settles the press", () => {
  const { doc, timers, gate, check, calls } = setup();
  gate.pointerDown(doc as unknown as EventTarget);
  gate.run(check);
  doc.fire("pointercancel");
  assert.equal(doc.total(), 0);
  timers.runDue(0);
  assert.equal(calls(), 1);
});

test("cancel drops the held checks and the listeners (the form leaves the page)", () => {
  const { doc, timers, gate, check, calls } = setup();
  gate.pointerDown(doc as unknown as EventTarget);
  gate.run(check);
  doc.fire("pointerup");
  gate.cancel();
  assert.equal(doc.total(), 0);
  assert.deepEqual(timers.delays(), []);
  assert.equal(calls(), 0);
  gate.run(check);
  assert.equal(calls(), 1, "no press is in progress any more");
});

test("importing and creating the gate touches no window or document (server rendering)", () => {
  assert.equal(typeof window, "undefined");
  const gate = createBlurCheckGate();
  gate.cancel();
});
