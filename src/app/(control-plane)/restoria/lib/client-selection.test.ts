import assert from "node:assert/strict";
import { test } from "node:test";
import type { ClientPageData } from "../components/client-api";
import { answerIfLatest, clientsAfterSave, closePanelAfterCleanup, closePanelAfterDelete, createRequestGate, panelAfterSave, patchDetail } from "./client-selection";

function detailOf(id: number, name: string, taskTitles: string[] = []): ClientPageData {
  const client = { id, name } as ClientPageData["client"];
  const tasks = taskTitles.map((title, index) => ({ id: index + 1, title })) as unknown as ClientPageData["tasks"];
  return { client, tasks, emails: [], files: [] };
}

/** The screen's `open()`, with the gate it uses: the detail shown after answers arrive in the given order. */
async function shownAfter(arrivalOrder: Array<"A" | "B">): Promise<ClientPageData | null> {
  const gate = createRequestGate();
  let shown: ClientPageData | null = null;
  const answers = { A: detailOf(1, "A"), B: detailOf(2, "B") };
  const waiting = new Map<"A" | "B", () => void>();
  const open = async (who: "A" | "B") => {
    const ticket = gate.begin();
    shown = null;
    await new Promise<void>((resolve) => waiting.set(who, resolve));
    if (!gate.isLatest(ticket)) return;
    shown = answers[who];
  };
  const runs = [open("A"), open("B")]; // A is clicked, then B at once
  for (const who of arrivalOrder) {
    waiting.get(who)?.();
    await Promise.resolve();
    await Promise.resolve();
  }
  await Promise.all(runs);
  return shown;
}

test("CP-SITES-02: the client chosen last is the one shown, whichever answer arrives last", async () => {
  assert.equal((await shownAfter(["B", "A"]))?.client.name, "B"); // B answers first, A's late answer is dropped
  assert.equal((await shownAfter(["A", "B"]))?.client.name, "B"); // A answers after the B click, still dropped
});

test("CP-SITES-09: a late answer of one client's sample never lands on the client shown now", () => {
  const shownB = detailOf(2, "B");
  const lateSampleOfA = { client: { id: 1, name: "A" } as ClientPageData["client"], files: [{ name: "desktop.png" }] as unknown as ClientPageData["files"] };
  assert.equal(patchDetail(shownB, 1, lateSampleOfA), shownB);
  assert.equal(patchDetail(null, 1, lateSampleOfA), null);
});

test("CP-SITES-09: a patch is applied to the detail as it is now, so a task added meanwhile is kept", () => {
  // The sample was started with no tasks; one was added while it ran: the sample's answer carries no tasks.
  const now = detailOf(1, "A", ["new task"]);
  const patched = patchDetail(now, 1, { files: [{ name: "offline.html" }] as unknown as ClientPageData["files"] });
  assert.equal(patched?.tasks.length, 1);
  assert.equal(patched?.files.length, 1);
});

/** A request that answers when the test says so. */
function slowAnswer<T>(): { promise: Promise<T>; answer: (value: T) => void } {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}

test("CP-SITES-02: answerIfLatest drops the answer of an earlier choice whichever order they arrive in (the screen's open() and ?client= effect)", async () => {
  const gate = createRequestGate();
  const first = slowAnswer<string>();
  const second = slowAnswer<string>();
  const firstTicket = gate.begin();
  const secondTicket = gate.begin();
  const early = answerIfLatest(gate, firstTicket, first.promise);
  const late = answerIfLatest(gate, secondTicket, second.promise);
  second.answer("B");
  first.answer("A");
  assert.deepEqual(await early, { current: false });
  assert.deepEqual(await late, { current: true, value: "B" });
});

test("CP-SITES-02: a save answers the list always, and the panel only while it is the one that sent the save", () => {
  const gate = createRequestGate();
  const ticketOfA = gate.begin();
  const saved = detailOf(1, "A");
  assert.deepEqual(panelAfterSave(gate, ticketOfA, saved), { detail: saved, selected: 1 });
  gate.begin(); // the Owner chose B meanwhile
  assert.equal(panelAfterSave(gate, ticketOfA, saved), null, "B's panel keeps its own detail");
  const rows = [{ id: 2 }, { id: 1, name: "old" }, { id: 3 }];
  assert.deepEqual(clientsAfterSave(rows, { id: 1, name: "new" } as never).map((row) => row.id), [1, 2, 3], "the saved row moves to the top, once");
});

test("CP-SITES-02: a delete or a clean-up closes the panel only when it still shows that client, and then makes answers on their way stale", () => {
  const gate = createRequestGate();
  const ticket = gate.begin();
  assert.equal(closePanelAfterDelete(gate, ticket), true);
  assert.equal(gate.isLatest(ticket), false, "an answer for the deleted client no longer lands");
  const other = gate.begin();
  assert.equal(closePanelAfterDelete(gate, ticket), false, "another panel is open: it stays");
  assert.equal(gate.isLatest(other), true);

  assert.equal(closePanelAfterCleanup(gate, 7, [3, 7]), true);
  assert.equal(gate.isLatest(other), false);
  const next = gate.begin();
  for (const selected of [4, "new", null] as const) assert.equal(closePanelAfterCleanup(gate, selected, [3, 7]), false, String(selected));
  assert.equal(gate.isLatest(next), true, "nothing closed, nothing made stale");
});
