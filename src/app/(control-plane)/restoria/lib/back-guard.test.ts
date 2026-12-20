import assert from "node:assert/strict";
import { test } from "node:test";
import { armBackGuard, BACK_GUARD_KEY, watchBack, type GuardWindow } from "./back-guard";

function fakeWindow(state: unknown) {
  const listeners = new Set<() => void>();
  const pushed: unknown[] = [];
  const win: GuardWindow = {
    history: {
      state,
      pushState(next) {
        win.history.state = next;
        pushed.push(next);
      },
    },
    location: { href: "http://localhost/restoria/clients" },
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
  };
  return { win, listeners, pushed };
}

test("UXF-03: the guard entry keeps Next's history state and is pushed once", () => {
  const { win, pushed } = fakeWindow({ __NA: true, tree: [1] });
  assert.equal(armBackGuard(win), true);
  assert.equal(armBackGuard(win), false);
  assert.deepEqual(pushed, [{ __NA: true, tree: [1], [BACK_GUARD_KEY]: true }]);
});

test("UXF-03: Back off the guard entry asks; arriving on a guard entry does not", () => {
  const { win, listeners } = fakeWindow({ __NA: true });
  let asked = 0;
  const stop = watchBack(win, () => {
    asked += 1;
  });
  armBackGuard(win);
  for (const listener of listeners) listener();
  assert.equal(asked, 0, "still on the guard entry");
  win.history.state = { __NA: true };
  for (const listener of listeners) listener();
  assert.equal(asked, 1);
  stop();
  assert.equal(listeners.size, 0);
});
