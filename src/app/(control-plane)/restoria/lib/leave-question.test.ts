import assert from "node:assert/strict";
import { test } from "node:test";
import { createLeaveQuestion } from "./leave-question";

function deferred() {
  let resolve!: (saved: boolean) => void;
  const promise = new Promise<boolean>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("UXF-03: while the save of the leave question runs, Cancel and Discard do nothing and the wish runs once", async () => {
  const question = createLeaveQuestion();
  let runs = 0;
  question.ask(() => {
    runs += 1;
  });
  const save = deferred();
  const result = question.save(() => save.promise);
  assert.equal(question.saving(), true);
  assert.equal(question.cancel(), false);
  assert.equal(question.discard(), null);
  assert.notEqual(question.current(), null);
  save.resolve(true);
  const go = await result;
  go?.();
  assert.equal(runs, 1);
  assert.equal(question.current(), null);
  assert.equal(question.saving(), false);
});

test("UXF-03: a save that ends after the question was replaced does not run the old wish", async () => {
  const question = createLeaveQuestion();
  const ran: string[] = [];
  question.ask(() => ran.push("old"));
  const save = deferred();
  const result = question.save(() => save.promise);
  question.ask(() => ran.push("new"));
  save.resolve(true);
  assert.equal(await result, null);
  assert.deepEqual(ran, []);
  assert.notEqual(question.current(), null);
});

test("UXF-03: a refused save closes the question without running the wish; Discard runs it once", async () => {
  const question = createLeaveQuestion();
  let runs = 0;
  question.ask(() => {
    runs += 1;
  });
  assert.equal(await question.save(async () => false), null);
  assert.equal(question.current(), null);
  assert.equal(runs, 0);

  question.ask(() => {
    runs += 1;
  });
  question.discard()?.();
  assert.equal(question.discard(), null);
  assert.equal(runs, 1);
});

test("UXF-03: Cancel closes the open question", () => {
  const question = createLeaveQuestion();
  question.ask(() => {});
  assert.equal(question.cancel(), true);
  assert.equal(question.current(), null);
});
