import assert from "node:assert/strict";
import { test } from "node:test";
import { SAVE_ID_HEADER, UNANSWERED_SAVE_HEADER } from "@/app/admin/host";
import { PersistenceController, saveCopyDocument, type PersistenceDeps, type PersistenceStart } from "@/app/admin/use-persistence";
import { STALE_SENTENCE } from "@/lib/publish-status";
import { LOCAL_AUTOSAVE_IDLE_MS, LOCAL_REQUEST_TIMEOUT_MS, retryCountdownSeconds, SAVE_RETRY_BACKOFF_MS, SAVE_RETRY_MS } from "@/lib/save-policy";

/**
 * The editor's saving state machine (`src/app/admin/use-persistence.ts`, DESIGN §4.6) walked on a fake clock
 * with a fake `fetch`: the timing table of `save-policy.ts` as requests actually leave the tab.
 */

type Doc = { v: number };

interface Call {
  at: number;
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

class FakeClock {
  t = 0;
  private id = 0;
  private readonly timers = new Map<number, { at: number; fn: () => void }>();
  now = () => this.t;
  setTimeout = (fn: () => void, ms: number) => {
    this.id += 1;
    this.timers.set(this.id, { at: this.t + ms, fn });
    return this.id;
  };
  clearTimeout = (id: unknown) => {
    this.timers.delete(id as number);
  };
  /** Moves time forward, running every timer that falls due (and the promises each one starts) in order. */
  async advance(ms: number) {
    const end = this.t + ms;
    for (let steps = 0; ; steps += 1) {
      // A timer that keeps re-arming itself at 0 ms would spin forever: fail the test instead of hanging it.
      if (steps > 10_000) throw new Error(`runaway timers at t=${this.t}`);
      await settle();
      let next: [number, { at: number; fn: () => void }] | null = null;
      for (const entry of this.timers) if (entry[1].at <= end && (!next || entry[1].at < next[1].at)) next = entry;
      if (!next) break;
      this.timers.delete(next[0]);
      this.t = next[1].at;
      next[1].fn();
    }
    this.t = end;
    await settle();
  }
}

async function settle() {
  for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function harness(
  respond: (call: Call) => Response | Promise<Response> | "network" | "hang",
  options: { start?: Partial<PersistenceStart<Doc>>; visible?: () => boolean; readOnly?: boolean; leaveOut?: PersistenceDeps<Doc>["leaveOutRefused"] } = {},
) {
  const clock = new FakeClock();
  const calls: Call[] = [];
  const base: Doc = { v: 0 };
  const deps: PersistenceDeps<Doc> = {
    readOnly: options.readOnly ?? false,
    draftUrl: "/restoria/sites/dr-a/api/draft",
    clock,
    isVisible: options.visible ?? (() => true),
    leaveOutRefused: options.leaveOut,
    // The request's time limit on the fake clock, as `AbortSignal.timeout` would end it.
    timeoutSignal: (ms) => {
      const controller = new AbortController();
      clock.setTimeout(() => controller.abort(new DOMException("The operation timed out.", "TimeoutError")), ms);
      return controller.signal;
    },
    fetch: async (url, init = {}) => {
      const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
      const call: Call = { at: clock.t, method: init.method ?? "GET", url, headers, body: init.body ? JSON.parse(String(init.body)) : undefined };
      calls.push(call);
      const answer = await respond(call);
      if (answer === "network") throw new TypeError("Failed to fetch");
      if (answer === "hang") {
        // Never answers: only the request's time limit ends it.
        return new Promise<Response>((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
      }
      return answer;
    },
  };
  const start: PersistenceStart<Doc> = { base, revision: 3, siteId: "site-1", ...options.start };
  const controller = new PersistenceController<Doc>(deps, start);
  controller.start();
  return { controller, clock, calls, base };
}

test("autosave 2 s after the last edit, with ?reason=auto and If-Match <siteId>:<revision>; the revision moves on", async () => {
  let revision = 3;
  const { calls, clock, controller } = harness(() => {
    revision += 1;
    return json({ ok: true, revision, savedAt: "2026-09-30T08:00:00.000Z" });
  });
  controller.setDoc({ v: 1 });
  await clock.advance(1500);
  controller.setDoc({ v: 2 }); // typing on: the 2 s count starts again
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS - 1);
  assert.equal(calls.length, 0, "no lock request, no save yet");
  await clock.advance(1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "PUT");
  assert.equal(calls[0].url, "/restoria/sites/dr-a/api/draft?reason=auto");
  assert.equal(calls[0].headers["if-match"], "site-1:3");
  assert.deepEqual(calls[0].body, { v: 2 });

  controller.setDoc({ v: 3 });
  assert.equal(await controller.save("manual"), true, "Ctrl+S saves at once");
  assert.equal(calls[1].url, "/restoria/sites/dr-a/api/draft?reason=manual");
  assert.equal(calls[1].headers["if-match"], "site-1:4");
  assert.equal(await controller.save("manual"), true, "nothing unsaved: no request");
  assert.equal(calls.length, 2);
  await clock.advance(60 * 60 * 1000);
  assert.equal(calls.length, 2, "no heartbeat, no re-check on the local host");
});

test("a document a library route saved is adopted as saved, and the next save names its revision (plan 42 phase 4)", async () => {
  const { calls, clock, controller } = harness(() => json({ ok: true, revision: 9, savedAt: "2026-09-30T08:00:00.000Z" }));
  assert.deepEqual(controller.savedRevision(), { siteId: "site-1", revision: 3 });
  const adopted = { v: 7 };
  controller.adoptSaved(adopted, 8, "site-1");
  controller.setDoc(adopted); // the editor then shows that very document
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS * 2);
  assert.equal(calls.length, 0, "the adopted document is saved already: nothing goes out");
  assert.deepEqual(controller.savedRevision(), { siteId: "site-1", revision: 8 });
  controller.setDoc({ v: 8 });
  assert.equal(await controller.save("manual"), true);
  assert.equal(calls[0].headers["if-match"], "site-1:8");
});

test("a restore saves the loaded version with ?reason=restore", async () => {
  const { calls, controller } = harness(() => json({ ok: true, revision: 4, savedAt: "x" }));
  const restored = { v: 9 };
  controller.setDoc(restored);
  assert.equal(await controller.save("restore", restored), true);
  assert.equal(calls[0].url, "/restoria/sites/dr-a/api/draft?reason=restore");
  assert.equal(controller.saveState(), "clean");
});

test("«Επαναφορά» whose save fails stays a restore — the retry and the next autosave still say ?reason=restore", async () => {
  for (const failure of ["network", "server error"] as const) {
    let puts = 0;
    let revision = 3;
    const { calls, clock, controller } = harness(() => {
      puts += 1;
      // The work's autosave goes through; the restore and its one retry fail; then the server is back.
      if (puts === 2 || puts === 3) return failure === "network" ? "network" : json({ error: "io_error" }, 500);
      return json({ ok: true, revision: (revision += 1), savedAt: "x" });
    });
    controller.setDoc({ v: 1 });
    await clock.advance(LOCAL_AUTOSAVE_IDLE_MS); // minutes of work, autosaved but in no snapshot yet
    const restored = { v: -9 };
    assert.equal(await controller.restore(restored), false, `${failure}: the restore's save fails`);
    controller.setDoc(restored); // what the editor's effect does next: no second change
    await clock.advance(SAVE_RETRY_MS);
    assert.equal(calls.length, 3);
    assert.equal(calls[1].url, "/restoria/sites/dr-a/api/draft?reason=restore");
    assert.equal(calls[2].url, "/restoria/sites/dr-a/api/draft?reason=restore", `${failure}: the retry is a restore too`);
    assert.equal(controller.saveState(), "error");

    controller.setDoc({ v: -8 }); // an edit on top: the autosave that finally keeps it
    await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
    assert.equal(calls[3].url, "/restoria/sites/dr-a/api/draft?reason=restore", `${failure}: the server keeps the replaced work first`);
    assert.equal(controller.saveState(), "clean");
    controller.setDoc({ v: -7 });
    await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
    assert.equal(calls[4].url, "/restoria/sites/dr-a/api/draft?reason=auto", "only until one save of it went through");
  }
});

test("a version loaded to look at is never autosaved; the save that keeps it is a restore", async () => {
  let revision = 3;
  const { calls, clock, controller } = harness(() => json({ ok: true, revision: (revision += 1), savedAt: "x" }));
  const work = { v: 1 };
  controller.setDoc(work);
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS); // the operator's work, autosaved
  assert.equal(calls.length, 1);

  const version = { v: -9 };
  controller.loadVersion(version);
  controller.setDoc(version); // what the editor's effect does next: no second change
  await clock.advance(60 * 60 * 1000);
  assert.equal(calls.length, 1, "an hour looking at the version: nothing is saved over the work");
  assert.equal(controller.saveState(), "dirty");
  assert.ok(controller.guardsUnload(), "leaving asks first");
  assert.equal(await controller.flush(), false, "the File menu's save-first leaves it unsaved");
  assert.equal(calls.length, 1);

  controller.setDoc({ v: -8 }); // an edit on top of the version keeps it
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "/restoria/sites/dr-a/api/draft?reason=restore", "the server keeps the replaced version first");
  assert.deepEqual(calls[1].body, { v: -8 });
  controller.setDoc({ v: -7 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(calls[2].url, "/restoria/sites/dr-a/api/draft?reason=auto", "only the first save is a restore");
});

test("a preview over saved work holds nothing of the Owner's unsaved; over unsaved work it does (UXF-17 review M1)", async () => {
  let revision = 3;
  const saved = harness(() => json({ ok: true, revision: (revision += 1), savedAt: "x" }));
  saved.controller.setDoc({ v: 1 });
  await saved.clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  const version = { v: -9 };
  saved.controller.loadVersion(version);
  assert.equal(saved.controller.isPreviewing(), true);
  assert.equal(saved.controller.hasUnsavedOwnWork(), false, "the work behind the preview was saved before it");

  const failing = harness(() => "network");
  failing.controller.setDoc({ v: 1 });
  failing.controller.loadVersion({ v: -9 });
  assert.equal(failing.controller.isPreviewing(), true);
  assert.equal(failing.controller.hasUnsavedOwnWork(), true, "the Owner chose to go on after a failed save: that work is still unsaved");
});

test("the snapshot says when a looked-at version is no longer previewed, e.g. after Ctrl+S (UXF-17 review L1)", async () => {
  let revision = 3;
  const { controller } = harness(() => json({ ok: true, revision: (revision += 1), savedAt: "x" }));
  const version = { v: -9 };
  controller.loadVersion(version);
  assert.equal(controller.getSnapshot().previewing, true);
  assert.equal(await controller.save("manual"), true);
  assert.equal(controller.getSnapshot().previewing, false, "the version is saved: the bar must not offer «Επαναφορά» any more");
});

test("before a version replaces the work, the edit still in its autosave pause is saved first", async () => {
  let revision = 3;
  const { calls, clock, controller } = harness(() => json({ ok: true, revision: (revision += 1), savedAt: "x" }));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS - 1); // within the pause: nothing saved yet
  assert.equal(calls.length, 0);
  assert.equal(await controller.flushBeforeReplace(), true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, { v: 1 }, "the last edit is on disk before the version is loaded");

  const version = { v: -9 };
  controller.loadVersion(version);
  controller.setDoc(version);
  assert.equal(await controller.flushBeforeReplace(), true, "a version only looked at is not the operator's work: nothing to keep");
  assert.equal(calls.length, 1);
});

test("a refused value names its field's path for the editor; the next edit clears it with the failure", async () => {
  const zod = JSON.stringify([{ code: "invalid_format", path: ["presence", "facebook"], message: "Invalid URL" }]);
  const { clock, controller } = harness(() => json({ error: "invalid_content", message: zod }, 400));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(controller.getSnapshot().failure, "invalid");
  assert.deepEqual(controller.getSnapshot().invalidPath, ["presence", "facebook"]);
  controller.setDoc({ v: 2 });
  assert.equal(controller.getSnapshot().invalidPath, null);
  const other = harness(() => "network");
  other.controller.setDoc({ v: 1 });
  await other.clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(other.controller.getSnapshot().invalidPath, null, "no answer names no field");
});

/** A document whose `v` of 13 is a refused value (UXF-16): left out, the saved `v` goes in its place. */
const leaveOutThirteen: PersistenceDeps<Doc>["leaveOutRefused"] = (doc, saved) =>
  doc.v === 13 ? { doc: { v: saved.v }, path: ["v"], message: "Το πεδίο «V» δεν αποθηκεύτηκε ακόμη." } : null;

test("UXF-16: a refused value is left out, the rest is saved, the document stays unsaved and says which field (no retry, nothing lost)", async () => {
  const { calls, clock, controller } = harness(() => json({ ok: true, revision: 4, savedAt: "x" }), { leaveOut: leaveOutThirteen });
  const typed = { v: 13 };
  controller.setDoc(typed);
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  // Nothing but the refused value changed: no request, but the field is named.
  assert.equal(calls.length, 0);
  assert.equal(controller.getSnapshot().failure, "invalid");
  assert.deepEqual(controller.getSnapshot().invalidPath, ["v"]);
  assert.equal(controller.getSnapshot().message, "Το πεδίο «V» δεν αποθηκεύτηκε ακόμη.");
  assert.equal(controller.saveState(), "error");
  assert.equal(controller.guardsUnload(), true, "leaving still asks: the typed value is not saved");
  await clock.advance(10 * 60 * 1000);
  assert.equal(calls.length, 0, "a refusal is never retried");
});

test("UXF-16: a save that carries other changes goes out without the refused value, then the document is still unsaved", async () => {
  type Pair = { v: number; w: number };
  const { calls, clock, controller } = harness(() => json({ ok: true, revision: 4, savedAt: "x" }), {
    leaveOut: ((doc: Pair, saved: Pair) => (doc.v === 13 ? { doc: { v: saved.v, w: doc.w }, path: ["v"], message: "m" } : null)) as unknown as PersistenceDeps<Doc>["leaveOutRefused"],
    start: { base: { v: 1, w: 1 } as unknown as Doc },
  });
  const typed = { v: 13, w: 2 };
  controller.setDoc(typed as unknown as Doc);
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, { v: 1, w: 2 }, "the valid change is saved, the refused value is not sent");
  assert.equal(controller.getSnapshot().failure, "invalid");
  assert.equal(controller.getSnapshot().message, "m");
  assert.deepEqual(controller.getSnapshot().invalidPath, ["v"]);
  assert.equal(controller.saveState(), "error");
  assert.notEqual(controller.getSnapshot().lastSaved, typed, "the typed document is not the saved one");
  assert.deepEqual(controller.getSnapshot().lastSaved, { v: 1, w: 2 }, "the saved site holds what went out, so a publish sends it");
  assert.notEqual(controller.getSnapshot().savedAt, null);
  // The next edit is a new attempt: it saves again, and the notice comes back while the value stays refused.
  controller.setDoc({ v: 13, w: 3 } as unknown as Doc);
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body, { v: 1, w: 3 });
});

test("UXF-16 review L1: Ctrl+S after a partial save returns true (it went out) but the state is not clean, so «Αποθηκεύτηκε.» is not announced", async () => {
  type Pair = { v: number; w: number };
  const { controller } = harness(() => json({ ok: true, revision: 4, savedAt: "x" }), {
    leaveOut: ((doc: Pair, saved: Pair) => (doc.v === 13 ? { doc: { v: saved.v, w: doc.w }, path: ["v"], message: "m" } : null)) as unknown as PersistenceDeps<Doc>["leaveOutRefused"],
    start: { base: { v: 1, w: 1 } as unknown as Doc },
  });
  controller.setDoc({ v: 13, w: 2 } as unknown as Doc);
  assert.equal(await controller.save("manual"), true, "the references that went out count as saved (a photo rename relies on it)");
  assert.equal(controller.saveState(), "error", "the announcement condition (state clean) is false");
  controller.setDoc({ v: 1, w: 2 } as unknown as Doc);
  assert.equal(await controller.save("manual"), true);
  assert.equal(controller.saveState(), "clean", "once the value is fixed the save is announced");
});

test("when that save fails, flushBeforeReplace says so (the editor then asks before going on)", async () => {
  const { calls, clock, controller } = harness(() => json({ error: "invalid_content", message: "pages.0.slug" }, 400));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS - 1);
  assert.equal(await controller.flushBeforeReplace(), false);
  assert.equal(calls.length, 1);
  assert.equal(controller.saveState(), "error");
});

test("«Αναίρεση» back from a loaded version saves nothing; an explicit save of it is a restore", async () => {
  const { calls, clock, controller } = harness(() => json({ ok: true, revision: 4, savedAt: "x" }));
  const work = { v: 1 };
  controller.setDoc(work);
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  const version = { v: -9 };
  controller.loadVersion(version);
  controller.setDoc(work); // undo
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS * 10);
  assert.equal(calls.length, 1, "back to the saved work: nothing to save");
  assert.equal(controller.saveState(), "clean");
  controller.setDoc({ v: 2 }); // editing the work again is an ordinary autosave
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(calls[1].url, "/restoria/sites/dr-a/api/draft?reason=auto");

  const again = { v: -5 };
  controller.loadVersion(again);
  assert.equal(await controller.save("manual"), true, "Ctrl+S keeps the version on purpose");
  assert.equal(calls[2].url, "/restoria/sites/dr-a/api/draft?reason=restore");
  assert.deepEqual(calls[2].body, { v: -5 });
});

test("another tab saved first — stale: a sentence, no retry, no autosave until reload", async () => {
  const { calls, clock, controller } = harness(() => json({ error: "stale", message: STALE_SENTENCE, revision: 7 }, 409));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  const snap = controller.getSnapshot();
  assert.equal(snap.failure, "stale");
  assert.equal(controller.saveState(), "error");
  assert.equal(snap.message, STALE_SENTENCE);
  controller.setDoc({ v: 2 });
  await clock.advance(SAVE_RETRY_MS * 3);
  assert.equal(calls.length, 1, "neither a retry nor an autosave");
  assert.ok(controller.guardsUnload(), "closing the tab asks first");
});

test("no answer — the failure is worded for the local editor and retried with growing waits until it saves", async () => {
  let down = true;
  const { calls, clock, controller } = harness(() => (down ? "network" : json({ ok: true, revision: 4, savedAt: "x" })));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(controller.saveState(), "error");
  assert.match(controller.getSnapshot().message ?? "", /εικονίδιο «Restoria»/);
  await clock.advance(SAVE_RETRY_MS);
  assert.equal(calls.length, 2, "the first retry, 10 s later");
  await clock.advance(SAVE_RETRY_BACKOFF_MS[1] - 1);
  assert.equal(calls.length, 2, "the next one waits longer");
  await clock.advance(1);
  assert.equal(calls.length, 3, "the second retry, 30 s after the first");
  // The server is back while the operator does nothing: the next retry saves the work without a new edit.
  down = false;
  await clock.advance(SAVE_RETRY_BACKOFF_MS[2]);
  assert.equal(calls.length, 4);
  assert.equal(controller.saveState(), "clean");
  await clock.advance(SAVE_RETRY_BACKOFF_MS[4] * 3);
  assert.equal(calls.length, 4, "nothing left to retry");
});

test("UXF-18: the failure tells when the next try runs, and «Δοκιμή τώρα» tries at once and starts the waits over", async () => {
  let down = true;
  const { calls, clock, controller } = harness(() => (down ? "network" : json({ ok: true, revision: 4, savedAt: "x" })));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(controller.getSnapshot().retryAt, clock.t + SAVE_RETRY_MS, "the first retry is announced with its time");
  assert.equal(retryCountdownSeconds(clock.t + SAVE_RETRY_MS, clock.t), SAVE_RETRY_MS / 1000);
  assert.equal(retryCountdownSeconds(clock.t, clock.t + 5), 1, "a retry due now never reads 0");
  await clock.advance(SAVE_RETRY_MS);
  assert.equal(calls.length, 2);
  assert.equal(controller.getSnapshot().retryAt, clock.t + SAVE_RETRY_BACKOFF_MS[1], "the longer wait is announced too");
  down = false;
  assert.equal(await controller.retryNow(), true, "«Δοκιμή τώρα» does not wait for the 30 s");
  assert.equal(calls.length, 3);
  assert.equal(controller.saveState(), "clean");
  assert.equal(controller.getSnapshot().retryAt, null, "nothing left to count down to");
});

test("UXF-18: a refusal is not retried, so it announces no next try", async () => {
  const { clock, controller } = harness(() => json({ error: "stale", message: STALE_SENTENCE, revision: 7 }, 409));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(controller.getSnapshot().retryAt, null);
});

test("retries wait while the tab is hidden and start again when it is shown", async () => {
  let visible = true;
  let down = true;
  const { calls, clock, controller } = harness(() => (down ? "network" : json({ ok: true, revision: 4, savedAt: "x" })), {
    visible: () => visible,
  });
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(calls.length, 1);
  visible = false;
  controller.visibilityChanged();
  await clock.advance(SAVE_RETRY_BACKOFF_MS[4] * 2);
  assert.equal(calls.length, 1, "no retry for a hidden tab");
  down = false;
  visible = true;
  controller.visibilityChanged();
  await clock.advance(SAVE_RETRY_MS);
  assert.equal(calls.length, 2);
  assert.equal(controller.saveState(), "clean");
});

test("UXF-18 review M4: showing the tab again announces the new retry time, not the one from before it was hidden", async () => {
  let visible = true;
  const { clock, controller } = harness(() => "network", { visible: () => visible });
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  const before = controller.getSnapshot().retryAt;
  assert.equal(before, clock.t + SAVE_RETRY_MS);
  visible = false;
  controller.visibilityChanged();
  assert.equal(controller.getSnapshot().retryAt, null, "a hidden tab has no planned retry");
  await clock.advance(SAVE_RETRY_BACKOFF_MS[4] * 2);
  visible = true;
  controller.visibilityChanged();
  const snapshot = controller.getSnapshot();
  assert.notEqual(snapshot.retryAt, before, "not the time from before the tab was hidden");
  assert.equal(snapshot.retryAt, clock.t + SAVE_RETRY_MS, "the new retry's own time (the first wait again: the count is kept per failure)");
});

test("a request that never answers ends at its time limit as «no answer», and the next save is not held behind it", async () => {
  let hang = true;
  const { calls, clock, controller } = harness(() => (hang ? "hang" : json({ ok: true, revision: 4, savedAt: "x" })));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(controller.saveState(), "saving");
  await clock.advance(LOCAL_REQUEST_TIMEOUT_MS);
  assert.equal(controller.getSnapshot().failure, "network");
  assert.equal(controller.saveState(), "error");
  assert.match(controller.getSnapshot().message ?? "", /εικονίδιο «Restoria»/);
  hang = false;
  assert.equal(await controller.save("manual"), true, "Ctrl+S goes out and saves");
  assert.equal(calls.length, 2);
  assert.equal(controller.saveState(), "clean");
});

test("a read-only (linked) site never sends a save; a refused write turns the editor read-only", async () => {
  const readOnly = harness(() => json({ ok: true }), { readOnly: true });
  readOnly.controller.setDoc({ v: 1 });
  await readOnly.clock.advance(60_000);
  assert.equal(await readOnly.controller.save("manual"), false);
  assert.deepEqual(readOnly.calls, []);
  assert.equal(readOnly.controller.saveState(), "readonly");
  assert.equal(readOnly.controller.guardsUnload(), false);

  const refused = harness(() => json({ error: "read_only" }, 403));
  refused.controller.setDoc({ v: 1 });
  await refused.clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(refused.controller.saveState(), "readonly");
});

test("an edit keeps the snapshot and tells no one — the first one included (one render per keystroke)", async () => {
  const { clock, controller } = harness(() => json({ ok: true, revision: 4, savedAt: "x" }));
  let told = 0;
  controller.subscribe(() => (told += 1));
  const clean = controller.getSnapshot();
  controller.setDoc({ v: 1 }); // clean → dirty: the editor derives that from its own document
  assert.equal(controller.saveState(), "dirty");
  controller.setDoc({ v: 2 });
  controller.setDoc({ v: 3 });
  assert.equal(told, 0);
  assert.equal(controller.getSnapshot(), clean, "the same object, so useSyncExternalStore does not re-render");
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  assert.equal(controller.saveState(), "clean", "the timers were still re-planned: the autosave ran");
  assert.ok(told > 1);
});

test("«Αποθήκευση ως νέος ιστότοπος…» writes this tab's document into the new copy as its first save (A-6)", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const ok = await saveCopyDocument("/restoria/sites/dr-a-copy", { siteId: "copy-1", revision: 0 }, { v: 7 }, async (url, init = {}) => {
    calls.push({ url, init });
    return json({ ok: true, revision: 1, savedAt: "x" });
  });
  assert.equal(ok, null);
  assert.equal(calls[0].url, "/restoria/sites/dr-a-copy/api/draft?reason=manual");
  assert.equal(calls[0].init.method, "PUT");
  assert.equal((calls[0].init.headers as Record<string, string>)["If-Match"], "copy-1:0");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { v: 7 });
  assert.ok(calls[0].init.signal, "with a time limit");

  const refused = await saveCopyDocument("/restoria/sites/x", { siteId: "s", revision: 0 }, {}, async () =>
    json({ error: "invalid_content", message: "pages.0.slug" }, 400),
  );
  assert.match(refused ?? "", /^Η αποθήκευση δεν έγινε/);
  const down = await saveCopyDocument("/restoria/sites/x", { siteId: "s", revision: 0 }, {}, async () => {
    throw new TypeError("Failed to fetch");
  });
  assert.match(down ?? "", /εικονίδιο «Restoria»/);
});

test("the save after one with no answer names it, so the server can tell the tab's own save from another tab's (M3)", async () => {
  let answered = 0;
  const { calls, clock, controller } = harness(() => (answered++ === 0 ? "network" : json({ ok: true, revision: 2, savedAt: "2026-10-07T00:00:00.000Z" })));
  controller.setDoc({ v: 1 });
  await clock.advance(LOCAL_AUTOSAVE_IDLE_MS);
  controller.setDoc({ v: 2 });
  await controller.save("manual");
  const [lost, next] = calls.filter((call) => call.method === "PUT");
  const lostId = lost.headers[SAVE_ID_HEADER.toLowerCase()];
  assert.ok(lostId, "every local save names itself");
  assert.equal(next.headers[UNANSWERED_SAVE_HEADER.toLowerCase()], lostId);
  assert.equal(controller.getSnapshot().failure, null);
});
