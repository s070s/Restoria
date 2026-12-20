import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isTextEntry } from "@/app/admin/live-preview";
import { showHelpOnce } from "@/app/admin/preview/preview-overlay";
import {
  clickPick,
  createFlushLatch,
  createPostScheduler,
  keepClosedSettings,
  nextFrameStatus,
  pickSelectOptions,
  settingsColumnOpen,
  PREVIEW_LOAD_TIMEOUT_MS,
  PREVIEW_POST_DEBOUNCE_MS,
  PREVIEW_READY_REPEAT_MS,
  PREVIEW_TYPING_DEBOUNCE_MS,
  PreviewChannel,
  previewPostDelay,
  repeatUntilAnswered,
  resolveFrameIndex,
  type PostTimers,
} from "./preview-post";

/** A manual clock: `set` records a timer, nothing fires until the test says
 *  so. Ids start at 0 on purpose — a falsy id must still count as pending. */
function fakeClock() {
  let nextId = 0;
  const active = new Map<number, () => void>();
  const delays: number[] = [];
  const cleared: number[] = [];
  const timers: PostTimers = {
    set: (fn, ms) => {
      const id = nextId++;
      active.set(id, fn);
      delays.push(ms);
      return id;
    },
    clear: (id) => {
      cleared.push(id as number);
      active.delete(id as number);
    },
  };
  /** Fire one still-active timer, the way the browser would. */
  function fire(id: number): void {
    const fn = active.get(id);
    assert.ok(fn, `timer ${id} is not active`);
    active.delete(id);
    fn();
  }
  return { timers, active, delays, cleared, fire };
}

function counter() {
  let n = 0;
  return { post: () => void (n += 1), count: () => n };
}

test("five schedule() calls in a burst fold into one post, sent when the last timer fires", () => {
  const clock = fakeClock();
  const posts = counter();
  const scheduler = createPostScheduler(posts.post, PREVIEW_POST_DEBOUNCE_MS, clock.timers);
  for (let i = 0; i < 5; i++) scheduler.schedule();
  assert.equal(posts.count(), 0, "nothing is sent while the burst is still going");
  assert.deepEqual([...clock.active.keys()], [4], "only the newest timer is left alive");
  assert.deepEqual(clock.cleared, [0, 1, 2, 3], "each call cancelled the previous countdown");
  clock.fire(4);
  assert.equal(posts.count(), 1);
});

test("flush() sends now, once, and cancels the pending countdown", () => {
  const clock = fakeClock();
  const posts = counter();
  const scheduler = createPostScheduler(posts.post, PREVIEW_POST_DEBOUNCE_MS, clock.timers);
  scheduler.schedule();
  scheduler.flush();
  assert.equal(posts.count(), 1);
  assert.equal(clock.active.size, 0, "the countdown was cleared, so it cannot send a second time");
  assert.deepEqual(clock.cleared, [0]);
});

test("flush() sends even when nothing is pending (a page/locale/media change has no countdown)", () => {
  const clock = fakeClock();
  const posts = counter();
  const scheduler = createPostScheduler(posts.post, PREVIEW_POST_DEBOUNCE_MS, clock.timers);
  scheduler.flush();
  assert.equal(posts.count(), 1);
  assert.equal(clock.delays.length, 0, "no timer was needed");
});

test("cancel() drops the pending post and is a no-op when nothing is pending", () => {
  const clock = fakeClock();
  const posts = counter();
  const scheduler = createPostScheduler(posts.post, PREVIEW_POST_DEBOUNCE_MS, clock.timers);
  scheduler.cancel();
  assert.deepEqual(clock.cleared, [], "nothing to cancel, so no clear call");
  scheduler.schedule();
  scheduler.cancel();
  assert.equal(clock.active.size, 0);
  assert.equal(posts.count(), 0);
});

test("after the countdown fires, the next schedule() starts a fresh one", () => {
  const clock = fakeClock();
  const posts = counter();
  const scheduler = createPostScheduler(posts.post, PREVIEW_POST_DEBOUNCE_MS, clock.timers);
  scheduler.schedule();
  clock.fire(0);
  scheduler.schedule();
  assert.equal(posts.count(), 1);
  assert.deepEqual(clock.cleared, [], "the fired timer is not cleared again");
  clock.fire(1);
  assert.equal(posts.count(), 2);
});

test("the default delay is PREVIEW_POST_DEBOUNCE_MS (120 ms) and a custom delay is honoured", () => {
  assert.equal(PREVIEW_POST_DEBOUNCE_MS, 120);
  const clock = fakeClock();
  const byDefault = createPostScheduler(() => {}, undefined, clock.timers);
  byDefault.schedule();
  const custom = createPostScheduler(() => {}, 50, clock.timers);
  custom.schedule();
  assert.deepEqual(clock.delays, [120, 50]);
});

test("with the real timers, a burst of schedule() calls posts exactly once after the pause", async () => {
  const posts = counter();
  const scheduler = createPostScheduler(posts.post, 15);
  scheduler.schedule();
  scheduler.schedule();
  scheduler.schedule();
  assert.equal(posts.count(), 0);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(posts.count(), 1);
  // And a cancelled one never posts.
  scheduler.schedule();
  scheduler.cancel();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(posts.count(), 1);
});

/* ---- PreviewChannel: the handshake and when what is posted (audit 37, A-2/A-4/A-9) ---- */

function channelHarness() {
  const clock = fakeClock();
  const sent: string[] = [];
  const channel = new PreviewChannel({ content: () => sent.push("content"), selection: () => sent.push("selection") }, clock.timers);
  return { clock, sent, channel };
}

test("nothing is posted before the frame is ready; «ready» gets the current content and selection", () => {
  const { sent, channel } = channelHarness();
  channel.contentChanged(PREVIEW_POST_DEBOUNCE_MS);
  channel.discreteChanged();
  channel.selectionChanged();
  assert.deepEqual(sent, []);
  channel.ready();
  assert.deepEqual(sent, ["content", "selection"]);
});

test("a ready signal is never taken back: every later edit is posted, and a repeated «ready» is answered again", () => {
  const { clock, sent, channel } = channelHarness();
  channel.ready();
  channel.ready(); // the frame repeated itself, or reloaded
  assert.deepEqual(sent, ["content", "selection", "content", "selection"]);
  sent.length = 0;
  channel.contentChanged(PREVIEW_POST_DEBOUNCE_MS);
  clock.fire([...clock.active.keys()][0]);
  assert.deepEqual(sent, ["content"], "the edit after the handshake reaches the frame");
});

test("while a field has the keyboard the post waits 300 ms; otherwise 120 ms", () => {
  assert.equal(previewPostDelay(true), PREVIEW_TYPING_DEBOUNCE_MS);
  assert.equal(previewPostDelay(false), PREVIEW_POST_DEBOUNCE_MS);
  assert.ok(PREVIEW_TYPING_DEBOUNCE_MS <= 300, "the preview still feels live");
  const { clock, sent, channel } = channelHarness();
  channel.ready();
  sent.length = 0;
  for (let i = 0; i < 5; i++) channel.contentChanged(previewPostDelay(true));
  assert.equal(clock.active.size, 1, "a typing burst is one countdown");
  assert.equal(clock.delays.at(-1), PREVIEW_TYPING_DEBOUNCE_MS);
  clock.fire([...clock.active.keys()][0]);
  assert.deepEqual(sent, ["content"]);
});

test("a selection sends the content still waiting first, then itself; an inline edit's answer goes at once", () => {
  const { clock, sent, channel } = channelHarness();
  channel.ready();
  sent.length = 0;
  channel.contentChanged(PREVIEW_POST_DEBOUNCE_MS);
  channel.selectionChanged();
  assert.deepEqual(sent, ["content", "selection"]);
  assert.equal(clock.active.size, 0, "the countdown was cancelled: no second post");
  sent.length = 0;
  channel.contentChanged(0);
  assert.deepEqual(sent, ["content"]);
});

test("a hidden preview is sent nothing; shown again it gets the latest content and selection once", () => {
  const { clock, sent, channel } = channelHarness();
  channel.ready();
  sent.length = 0;
  channel.setPaused(true);
  for (let i = 0; i < 3; i++) channel.contentChanged(PREVIEW_POST_DEBOUNCE_MS);
  channel.discreteChanged();
  channel.selectionChanged();
  assert.equal(clock.active.size, 0, "no countdown runs for a hidden pane");
  assert.deepEqual(sent, []);
  channel.setPaused(false);
  assert.deepEqual(sent, ["content", "selection"]);
  channel.setPaused(true);
  channel.setPaused(false);
  assert.deepEqual(sent, ["content", "selection"], "nothing changed meanwhile: nothing more is sent");
});

test("the frame repeats «ready» until the editor answers", () => {
  const clock = fakeClock();
  let announced = 0;
  const announcer = repeatUntilAnswered(() => (announced += 1), PREVIEW_READY_REPEAT_MS, clock.timers);
  assert.equal(announced, 1, "at once");
  clock.fire([...clock.active.keys()][0]);
  assert.equal(announced, 2);
  assert.equal(clock.delays.at(-1), PREVIEW_READY_REPEAT_MS);
  announcer.stop();
  assert.equal(clock.active.size, 0, "the first content stops it");
});

test("only what types text counts as typing", () => {
  assert.equal(isTextEntry({ tagName: "INPUT", type: "text" }), true);
  assert.equal(isTextEntry({ tagName: "input", type: "url" }), true);
  assert.equal(isTextEntry({ tagName: "TEXTAREA" }), true);
  assert.equal(isTextEntry({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isTextEntry({ tagName: "INPUT", type: "checkbox" }), false);
  assert.equal(isTextEntry({ tagName: "BUTTON" }), false);
  assert.equal(isTextEntry(null), false);
});

test("a frame message's index is resolved by section key against the document as it is now (EDITOR2-06)", () => {
  const posted = ["a", "b", "c"];
  assert.equal(resolveFrameIndex(posted, ["a", "b", "c"], 1), 1, "nothing moved");
  assert.equal(resolveFrameIndex(posted, ["b", "a", "c"], 0), 1, "a reorder still waiting out its pause: the frame's «a» is now second");
  assert.equal(resolveFrameIndex(posted, ["x", "a", "b", "c"], 2), 3, "an insert above");
  assert.equal(resolveFrameIndex(posted, ["a", "c"], 1), null, "the section the frame means is gone: the message is dropped");
  assert.equal(resolveFrameIndex(posted, posted, 5), null, "an index the frame never had");
  assert.equal(resolveFrameIndex(null, ["b", "a"], 0), 0, "nothing posted yet: the index stands");
});

test("a refused frame commit leaves no early post armed for the next unrelated edit (EDITOR2-05)", () => {
  const latch = createFlushLatch();
  latch.arm(false);
  assert.equal(latch.take(), false, "the handler refused: the next edit keeps its pause");
  latch.arm(true);
  assert.equal(latch.take(), true, "the handler changed the document: its content goes at once");
  assert.equal(latch.take(), false, "taken once");
  latch.arm(undefined);
  assert.equal(latch.take(), true, "a handler that does not say keeps the old behaviour");
  latch.arm(true);
  latch.arm(false);
  assert.equal(latch.take(), true, "a refusal does not clear what an earlier handled edit armed");
});

test("the wiring keeps its promises: LivePreview records the posted keys and arms the latch for all three frame edits; every refusal answers false (EDITOR2-05, EDITOR2-06)", () => {
  const HERE = fileURLToPath(new URL(".", import.meta.url));
  const source = (...parts: string[]) => readFileSync(join(HERE, "..", "..", ...parts), "utf8").replace(/\s+/g, " ");
  const live = source("src", "app", "admin", "live-preview.tsx");
  assert.match(live, /const post = useCallback\(\(\) => \{.{0,400}?postedKeys\.current = message\.editor\.keys;/);
  assert.match(live, /flushNext\.current\.arm\(on\.onInlineCommit\?\.\(/);
  assert.match(live, /flushNext\.current\.arm\(on\.onLayout\?\.\(/);
  assert.match(live, /flushNext\.current\.arm\(on\.onParts\?\.\(/);
  assert.equal(live.match(/flushNext\.current\.arm\(/g)?.length, 3, "no frame edit arms the latch another way");
  // Each handler refuses with `false` (the read-only and missing-section guards, a message with no outcome, a said refusal).
  const wiring = source("src", "app", "admin", "shell", "use-preview-wiring.ts");
  assert.equal(wiring.match(/if \(!page \|\| !entry \|\| readOnly\) return false;/g)?.length, 2, "inline commit and layout");
  assert.match(wiring, /if \(!page \|\| !entry \|\| !doc \|\| readOnly\) return false;/);
  assert.match(wiring, /if \(!outcome\) return false;/);
  assert.match(wiring, /if \(outcome\.refused\) setNotice\(\{[^}]*\}\); return false;/);
});

test("the first click on a text of an unselected section starts the edit: its pick carries mode edit (UXF-15)", () => {
  assert.deepEqual(clickPick({ index: 2, field: "title", startsInlineEdit: true }), { index: 2, field: "title", mode: "edit" });
  assert.deepEqual(clickPick({ index: 2, field: "photos.src", item: 1, startsInlineEdit: false }), { index: 2, field: "photos.src", item: 1 });
  assert.deepEqual(clickPick({ index: 0, startsInlineEdit: false }), { index: 0 });
});

test("the frame edits on the first click and the shell keeps the settings closed for it (UXF-15)", () => {
  const HERE = fileURLToPath(new URL(".", import.meta.url));
  const source = (...parts: string[]) => readFileSync(join(HERE, "..", "..", ...parts), "utf8").replace(/\s+/g, " ");
  // The click handler moved to canvas-clicks.ts, the inline-edit rules to canvas-inline-edit.ts.
  const frame = source("src", "app", "admin", "preview", "canvas-clicks.ts");
  const inlineEdit = source("src", "app", "admin", "preview", "canvas-inline-edit.ts");
  // Real producer into real consumer: the click's pick is built by `clickPick`, and the frame no longer waits for a selection.
  assert.match(frame, /startInlineEdit\(fieldElement, index, field, e\.clientX, e\.clientY\); .*toParent\(\{ source: PREVIEW_PICK, \.\.\.clickPick\(\{ index, field, startsInlineEdit: true \}\) \}\)/);
  const canEdit = inlineEdit.slice(inlineEdit.indexOf("function canEditInline"), inlineEdit.indexOf("function partsRootAt"));
  assert.ok(!canEdit.includes("selection"), "a text edits on the first click, selected or not");
  assert.match(source("src", "app", "admin", "panels", "section-inspector.tsx"), /closedByEdit: selection\?\.inspector === false \}\);[\s\S]*if \(!activePage \|\| !shown\) return null;/);
  assert.match(source("src", "app", "admin", "shell", "use-preview-wiring.ts"), /action === "open-settings"/);
});

test("the frame's load status: loading until it says ready, failed after the wait, loading again on a retry (UXF-15)", () => {
  assert.equal(nextFrameStatus("loading", "ready"), "ready");
  assert.equal(nextFrameStatus("loading", "timeout"), "failed");
  assert.equal(nextFrameStatus("failed", "retry"), "loading");
  // A late «ready» still wins over a failure notice, and a frame that was ready is never marked failed by an old timer.
  assert.equal(nextFrameStatus("failed", "ready"), "ready");
  assert.equal(nextFrameStatus("ready", "timeout"), "ready");
  // A reloaded frame (the server restarted) announces itself again and stays ready.
  assert.equal(nextFrameStatus("ready", "ready"), "ready");
  assert.ok(PREVIEW_LOAD_TIMEOUT_MS >= 5000);
});

test("a pick with mode edit selects without opening the settings or moving the keyboard; any other pick opens them (UXF-15)", () => {
  assert.deepEqual(pickSelectOptions({ mode: "edit" }), { focus: false, inspector: false });
  assert.deepEqual(pickSelectOptions({}), { focus: true });
  assert.deepEqual(pickSelectOptions({ keepPane: true }), { focus: false });
  assert.deepEqual(pickSelectOptions({ mode: "edit", keepPane: true }), { focus: false, inspector: false });
  // Settings already open: they stay open on the clicked section (closing them would resize the preview), keyboard stays in the text.
  assert.deepEqual(pickSelectOptions({ mode: "edit" }, true), { focus: false });
  assert.deepEqual(pickSelectOptions({}, true), { focus: true });
});

test("a toolbar command on a section whose settings are closed keeps them closed; any other selection says nothing (UXF-15 review)", () => {
  assert.deepEqual(keepClosedSettings({ key: "a", inspector: false }, "a"), { inspector: false });
  // Another section (the copy, a section the command did not start from), nothing selected, or settings open: no change.
  assert.deepEqual(keepClosedSettings({ key: "a", inspector: false }, "b"), {});
  assert.deepEqual(keepClosedSettings({ key: "a" }, "a"), {});
  assert.deepEqual(keepClosedSettings(null, "a"), {});
});

test("the once-per-session help is retired when its section is left: it never comes back for another section or page (UXF-15 review)", () => {
  const state = { claim: () => true, owners: {} };
  assert.equal(showHelpOnce(state, "inline", 2, true), true);
  assert.equal(showHelpOnce(state, "inline", 2, true), true, "stays while its section is selected");
  showHelpOnce(state, "inline", -1, false);
  assert.equal(showHelpOnce(state, "inline", 2, true), false, "leaving to no selection retires it too (UXF-15 re-review)");
  const second = { claim: () => true, owners: {} };
  assert.equal(showHelpOnce(second, "inline", 2, true), true);
  assert.equal(showHelpOnce(second, "inline", 3, true), false);
  assert.equal(showHelpOnce(second, "inline", 2, true), false, "a later selection of the same index (another page) gets none");
  assert.equal(showHelpOnce(second, "narrow", 2, true), true, "each help has its own owner");
});

test("the settings column counts as open for a selection with settings or the shown page's settings (UXF-15 re-review)", () => {
  assert.equal(settingsColumnOpen(null, "home", "home"), true, "page settings open, nothing selected");
  assert.equal(settingsColumnOpen(null, null, "home"), false, "settings closed");
  assert.equal(settingsColumnOpen(null, "about", "home"), false, "page settings of another page");
  assert.equal(settingsColumnOpen({}, null, "home"), true, "a section's settings open");
  assert.equal(settingsColumnOpen({ inspector: false }, null, "home"), false, "a section selected with settings closed");
});

test("the failed preview is its own alert, the status holds the keyboard on «Δοκιμή τώρα», and the overlay CSS and cue are as reviewed (UXF-15 review)", () => {
  const HERE = fileURLToPath(new URL(".", import.meta.url));
  const source = (...parts: string[]) => readFileSync(join(HERE, "..", "..", ...parts), "utf8");
  const live = source("src", "app", "admin", "live-preview.tsx").replace(/\s+/g, " ");
  assert.match(live, /className="live-preview-status" tabIndex=\{-1\}/);
  assert.match(live, /<div role="alert">/);
  assert.match(live, /function retryLoad\(\) \{[^}]{0,200}statusRef\.current\?\.focus\(\)/);
  assert.ok(!live.includes('role={frameStatus === "failed" ? "alert" : "status"}'), "one node must not flip its role");
  const overlay = source("src", "app", "admin", "preview", "preview-overlay.tsx");
  assert.ok(!/\{ display: none; \}\.editor-insert-line/.test(overlay), "two CSS rules never share a line");
  assert.match(overlay, /:root\[data-editor-inline\] \[data-field\]:not\(\[data-field-inline="false"\]\):hover \{ cursor: text;/);
  assert.ok(!overlay.includes("[data-editor-selected] [data-field]:not([data-field-inline"), "every section's texts show the text cursor");
  assert.match(source("src", "app", "admin", "preview", "freeform-canvas.tsx"), /box-shadow: 0 0 0 calc\(4px \/ var\(--k, 1\)\) #ffffff, inset/);
});
