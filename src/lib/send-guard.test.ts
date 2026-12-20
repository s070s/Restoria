import assert from "node:assert/strict";
import { test } from "node:test";
import { submitOnce } from "@/lib/send-guard";

/** UXF-09 re-review R1: a second or third press while a send is pending must start nothing. */

function fakeEvent() {
  return {
    prevented: 0,
    preventDefault() {
      this.prevented += 1;
    },
  };
}

test("three submits while the first send is pending start one send", async () => {
  const flag = { current: false };
  let sends = 0;
  let finishSend: () => void = () => {};
  const run = () => {
    sends += 1;
    return new Promise<void>((resolve) => {
      finishSend = resolve;
    });
  };

  const events = [fakeEvent(), fakeEvent(), fakeEvent()];
  const first = submitOnce(flag, events[0], run);
  const second = await submitOnce(flag, events[1], run);
  const third = await submitOnce(flag, events[2], run);

  assert.equal(second, false);
  assert.equal(third, false);
  assert.equal(sends, 1, "only the first press sends");
  assert.equal(events[0].prevented, 0);
  assert.equal(events[1].prevented + events[2].prevented, 2, "the refused presses are stopped from submitting natively");
  assert.equal(flag.current, true, "the flag stays set until the send ends");

  finishSend();
  assert.equal(await first, true);
  assert.equal(flag.current, false);
});

test("a send that throws still frees the guard, and the next press sends", async () => {
  const flag = { current: false };
  let sends = 0;
  await assert.rejects(
    submitOnce(flag, fakeEvent(), async () => {
      sends += 1;
      throw new Error("network");
    }),
    /network/,
  );
  assert.equal(flag.current, false);
  await submitOnce(flag, fakeEvent(), async () => {
    sends += 1;
  });
  assert.equal(sends, 2);
});
