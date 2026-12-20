import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { Notice } from "@/app/admin/shell/shell-types";
import {
  BOTTOM_LAYERS_SELECTOR,
  FLOAT_NOTICE_MARGIN,
  NO_NOTICE_HOLD,
  NOTICE_VISIBLE_MS,
  PREVIEW_BOTTOM_LAYERS_SELECTOR,
  boxContainsPoint,
  floatingNoticeFits,
  floatingNoticePlace,
  frameBoxToScreen,
  frameScale,
  nextNoticeHold,
  noticeExpired,
  noticeFloats,
  noticeIsHeld,
  noticeStays,
} from "@/app/admin/shell/use-notice";
import type { Content } from "@/lib/schema";
import { TOAST_SUCCESS_MS, toastPlace } from "@/lib/toast-rules";
import { saveStatusLabel, saveStatusShortLabel } from "@/lib/save-policy";
import { ui } from "@/lib/ui-text";

/** UXF2 V3-6 (B3-14, B3-16): notices that do not move the page, and calm save words. */

const source = (...parts: string[]) => readFileSync(join(process.cwd(), ...parts), "utf8");
const DOC = { id: "now" } as unknown as Content;
const UNDO_NOTICE: Notice = { kind: "info", text: "Έγινε", action: { label: "Αναίρεση", run: () => {} }, doc: DOC };

test("noticeExpired: an info notice goes after the toast's 6 s, never while it is hovered or focused", () => {
  assert.equal(NOTICE_VISIBLE_MS, TOAST_SUCCESS_MS);
  assert.equal(NOTICE_VISIBLE_MS, 6_000);
  const shownAt = 1_000;
  assert.equal(noticeExpired(shownAt, shownAt + NOTICE_VISIBLE_MS - 1, false), false);
  assert.equal(noticeExpired(shownAt, shownAt + NOTICE_VISIBLE_MS, false), true);
  assert.equal(noticeExpired(shownAt, shownAt + 60_000, true), false, "held: stays");
});

test("noticeStays: a notice with an action (Αναίρεση or other) stays until closed; one without leaves after its time", () => {
  assert.equal(noticeStays(UNDO_NOTICE), true);
  assert.equal(noticeStays({ ...UNDO_NOTICE, kind: "ok" }), true);
  assert.equal(noticeStays({ ...UNDO_NOTICE, action: undefined }), false);
  assert.equal(noticeStays({ ...UNDO_NOTICE, action: undefined, secondAction: { label: "Πίσω", run: () => {} } }), true);
});

test("noticeFloats: the commit line floats; warnings, the version bar and two-button lines stay in the flow", () => {
  assert.equal(noticeFloats(UNDO_NOTICE), true);
  assert.equal(noticeFloats({ ...UNDO_NOTICE, kind: "ok" }), true);
  assert.equal(noticeFloats({ ...UNDO_NOTICE, kind: "warn" }), false);
  assert.equal(noticeFloats({ ...UNDO_NOTICE, previewedVersion: "2026-09-10T14:05:00Z" }), false);
  assert.equal(noticeFloats({ ...UNDO_NOTICE, secondAction: { label: "Πίσω", run: () => {} } }), false);
});

// Changed for the UXF2 E2E gate: the line no longer hangs from the bar over the top of the preview (`position: absolute;
// top: 0`), where it covered the selected section's toolbar; it floats at the bottom of the preview (`position: fixed`).
test("the floating notices float out of the bar's flow, at the bottom of the preview, and can be dismissed by name", () => {
  const styles = source("src", "app", "admin", "admin-styles.ts");
  // The whole source line of the rule (its colours are `${…}` placeholders, so a `[^}]*` match would stop inside it).
  const floatRule = /^\.editor-notices-float \{(.*)\}\r?$/m.exec(styles)?.[1] ?? "";
  assert.match(floatRule, /position:\s*fixed/);
  assert.match(floatRule, /bottom:/);
  assert.doesNotMatch(floatRule, /(^|[\s;])top:/, "never hung over the top of the preview");
  // Only its buttons take a click: a click on its sentence reaches the preview under it.
  assert.match(floatRule, /pointer-events:\s*none/);
  assert.match(styles, /\.editor-notices-float button\s*\{\s*pointer-events:\s*auto;\s*\}/);
  assert.doesNotMatch(floatRule, /left:\s*50%|translateX/, "RS-UI-E01-d: at the lower right, not centred");
  assert.match(floatRule, /right:/);
  const notices = source("src", "app", "admin", "shell", "editor-notices.tsx").replace(/\r\n/g, "\n");
  assert.match(notices, /editor-notices-float/);
  assert.match(notices, /toastPlace\(previewBox, layers, window\.innerWidth, window\.innerHeight\)/);
  assert.ok(notices.includes("float.style.right = ") && !notices.includes("float.style.left = `"), "the right is set, the left is cleared and never set");
  // The floating line's markup is a toast with its title, the text, «Αναίρεση» and the close button.
  assert.ok(notices.includes('className={floatsNotice ? "editor-notice kit-toast" : `editor-notice editor-notice-${shownNotice.kind}`} data-tone={floatsNotice ? "ok" : undefined}'));
  assert.ok(notices.includes('<strong className="kit-toast-title">{ui(TOAST_TITLES.ok)}</strong>') && notices.includes('<span className="kit-toast-text">{shownNotice.text}</span>'));
  assert.ok(notices.includes("<KitStyles />\n        {noticeLine}"), "the floating wrapper has the toast's stylesheet");
  assert.match(notices, /ui\("Κλείσιμο ειδοποίησης"\)/);
  assert.equal(ui("Κλείσιμο ειδοποίησης", {}), "Κλείσιμο ειδοποίησης");
});

test("UXF2 E2E gate: the floating notice stands at the bottom of the preview, inside its width, above the bottom layers over it", () => {
  const viewportHeight = 900;
  // Desktop: the preview under the bars, the inspector beside it (it starts at the preview's top: beside, not under).
  const preview = { left: 0, right: 1000, top: 120, bottom: 900 };
  const inspectorBeside = { left: 1000, right: 1380, top: 120, bottom: 900 };
  assert.deepEqual(floatingNoticePlace(preview, [inspectorBeside], viewportHeight), {
    center: 500,
    maxWidth: 1000 - 2 * FLOAT_NOTICE_MARGIN,
    bottom: FLOAT_NOTICE_MARGIN,
  });
  // The docked «Τι λείπει» bar over the preview's bottom: the notice stands on it, so «Επόμενο» stays in view.
  const dock = { left: 300, right: 700, top: 820, bottom: 884 };
  assert.equal(floatingNoticePlace(preview, [dock, inspectorBeside], viewportHeight).bottom, viewportHeight - 820 + FLOAT_NOTICE_MARGIN);
  // A narrow window: the inspector is a bottom sheet over the preview, the dock above it; the notice above both.
  const sheet = { left: 0, right: 800, top: 500, bottom: 900 };
  const dockOverSheet = { left: 200, right: 600, top: 430, bottom: 492 };
  const narrow = { left: 0, right: 800, top: 150, bottom: 900 };
  assert.equal(floatingNoticePlace(narrow, [sheet, dockOverSheet], viewportHeight).bottom, viewportHeight - 430 + FLOAT_NOTICE_MARGIN);
  // A phone whose page scrolled: the preview runs past the screen's bottom; the notice keeps to the screen.
  const tall = { left: 0, right: 390, top: -200, bottom: 1200 };
  assert.equal(floatingNoticePlace(tall, [], viewportHeight).bottom, FLOAT_NOTICE_MARGIN);
  // A layer that does not reach across the preview is left out.
  const elsewhere = { left: 1100, right: 1400, top: 820, bottom: 884 };
  assert.equal(floatingNoticePlace(preview, [elsewhere], viewportHeight).bottom, FLOAT_NOTICE_MARGIN);
  assert.ok(BOTTOM_LAYERS_SELECTOR.includes(".cp-missing-dock") && BOTTOM_LAYERS_SELECTOR.includes(".editor-inspector") && BOTTOM_LAYERS_SELECTOR.includes(".kit-tray"));
});

test("UXF2 toast review 1: from 900 px the preview's own bottom controls («Διάταξη», its notice line) are layers the toast stands above", () => {
  assert.ok(PREVIEW_BOTTOM_LAYERS_SELECTOR.includes(".canvas-toolbar") && PREVIEW_BOTTOM_LAYERS_SELECTOR.includes(".editor-notice"));
  const viewportHeight = 900;
  const preview = { left: 0, right: 1000, top: 120, bottom: 900 };
  // The frame fills the preview, scaled to 0.5 (a 2000 px wide page in a 1000 px pane).
  const frame = { left: 0, right: 1000, top: 120, bottom: 900 };
  assert.equal(frameScale(1000, 2000), 0.5);
  assert.equal(frameScale(1000, 0), 1, "a frame not laid out yet counts unscaled");
  // «Διάταξη» fixed 12 px (in frame px: 24) above the frame's bottom, 80 frame px tall, centred.
  const canvasBar = { left: 800, right: 1200, top: 1456, bottom: 1536 };
  const onScreen = frameBoxToScreen(frame, 0.5, canvasBar);
  assert.deepEqual(onScreen, { left: 400, right: 600, top: 848, bottom: 888 });
  assert.equal(floatingNoticePlace(preview, [onScreen], viewportHeight).bottom, viewportHeight - 848 + FLOAT_NOTICE_MARGIN, "above «Διάταξη», not over it");
});

test("UXF2 toast review 2: a toast with no room left over the preview (a sheet opened under it) is hidden, so its buttons cannot keep the keyboard", () => {
  const viewportHeight = 800;
  const preview = { left: 0, right: 800, top: 150, bottom: 800 };
  const noticeHeight = 48;
  assert.equal(floatingNoticeFits(floatingNoticePlace(preview, [], viewportHeight), preview, noticeHeight, viewportHeight), true);
  const tallSheet = { left: 0, right: 800, top: 200, bottom: 800 };
  assert.equal(floatingNoticeFits(floatingNoticePlace(preview, [tallSheet], viewportHeight), preview, noticeHeight, viewportHeight), false, "only 50 px left: hidden");
  // A phone page scrolled past the bar: the room starts at the screen's top.
  const scrolled = { left: 0, right: 390, top: -300, bottom: 1200 };
  const sheetAt = { left: 0, right: 390, top: 50, bottom: 800 };
  assert.equal(floatingNoticeFits(floatingNoticePlace(scrolled, [sheetAt], viewportHeight), scrolled, noticeHeight, viewportHeight), false);
  const notices = source("src", "app", "admin", "shell", "editor-notices.tsx");
  assert.match(notices, /visibility = fits \? "" : "hidden"/, "the toast that does not fit is hidden (not focusable)");
  assert.match(notices, /float\.contains\(document\.activeElement\)/, "the keyboard leaves a hidden toast");
});

test("the toast's room is checked at its own corner: a layer beside it, on the preview's left, does not hide it", () => {
  const viewportHeight = 800;
  const preview = { left: 0, right: 1200, top: 150, bottom: 800 };
  const tallLeft = { left: 0, right: 500, top: 180, bottom: 800 };
  assert.equal(floatingNoticeFits(floatingNoticePlace(preview, [tallLeft], viewportHeight), preview, 48, viewportHeight), false, "the old place across the whole preview");
  assert.equal(floatingNoticeFits(toastPlace(preview, [tallLeft], 1200, viewportHeight), preview, 48, viewportHeight), true);
  assert.match(source("src", "app", "admin", "shell", "editor-notices.tsx"), /floatingNoticeFits\(corner, previewBox, float\.offsetHeight, window\.innerHeight\)/);
});

test("UXF2 toast review 2: the toast is placed again when the preview's size or the bottom layers change, not only on resize and scroll", () => {
  const notices = source("src", "app", "admin", "shell", "editor-notices.tsx");
  assert.match(notices, /new ResizeObserver\(schedule\)/);
  assert.match(notices, /\.observe\(preview\)/, "the editor content (#EDITOR_CONTENT_ID) is watched");
  assert.match(notices, /new MutationObserver\(schedule\)/);
  assert.match(notices, /observe\(document\.body, LAYER_CHANGES\)/);
  assert.match(notices, /childList: true, subtree: true, attributes: true, attributeFilter: \["hidden", "class", "open"\]/);
  assert.match(notices, /requestAnimationFrame/);
  assert.match(notices, /cancelAnimationFrame\(frameRequest\)/);
  assert.match(notices, /resizes\.disconnect\(\)/);
  assert.match(notices, /mutations\.disconnect\(\)/);
});

test("UXF2 toast review 3: pointing at the toast's sentence holds its 6 s, though the sentence lets clicks through", () => {
  const box = { left: 100, right: 300, top: 700, bottom: 750 };
  assert.equal(boxContainsPoint(box, 200, 720), true);
  assert.equal(boxContainsPoint(box, 99, 720), false);
  assert.equal(boxContainsPoint(box, 200, 751), false);
  assert.equal(boxContainsPoint(box, Number.NaN, Number.NaN), false, "a pointer that left the window is not on it");
  // A pointer inside the frame, in frame px, lands on the screen through the frame's box and scale.
  const frame = { left: 50, right: 1050, top: 120, bottom: 900 };
  const point = frameBoxToScreen(frame, 0.5, { left: 400, right: 400, top: 1000, bottom: 1000 });
  assert.deepEqual([point.left, point.top], [250, 620]);
  const notices = source("src", "app", "admin", "shell", "editor-notices.tsx");
  // The float's own mouseenter/leave would fire only over its buttons (the sentence lets the pointer through).
  assert.match(notices, /editor-notices-float"[^>]*\{\.\.\.noticeFocusHoldHandlers\(onHoldNotice\)\}/);
  assert.match(notices, /window\.addEventListener\("pointermove", pointer\.onMove/);
  assert.match(notices, /view\.addEventListener\("pointermove", onFrameMove/, "the preview frame's pointer counts too");
  assert.match(notices, /window\.removeEventListener\("pointermove", pointer\.onMove\)/);
  assert.match(notices, /view\.removeEventListener\("pointermove", onFrameMove\)/);
});

test("UXF2 toast review 4: on a phone the folded publish tray (its one-line summary in `.cp-tray-stack`) is a bottom layer", () => {
  assert.ok(BOTTOM_LAYERS_SELECTOR.split(", ").includes(".cp-tray-stack"));
});

test("the wait holds while the pointer or the keyboard is on the notice: one leaving does not free it (V3-6 review)", () => {
  const pointerOn = nextNoticeHold(NO_NOTICE_HOLD, UNDO_NOTICE, "pointer", true);
  const bothOn = nextNoticeHold(pointerOn, UNDO_NOTICE, "focus", true);
  const pointerLeft = nextNoticeHold(bothOn, UNDO_NOTICE, "pointer", false);
  assert.equal(noticeIsHeld(pointerLeft, UNDO_NOTICE), true, "the keyboard is still on «Αναίρεση»");
  assert.equal(noticeIsHeld(nextNoticeHold(pointerLeft, UNDO_NOTICE, "focus", false), UNDO_NOTICE), false);
  const nextNotice: Notice = { ...UNDO_NOTICE, text: "Άλλο" };
  assert.equal(noticeIsHeld(bothOn, nextNotice), false, "a new notice starts free");
  assert.equal(noticeIsHeld(nextNoticeHold(bothOn, nextNotice, "focus", false), nextNotice), false);
  assert.equal(noticeIsHeld(bothOn, null), false);
});

test("the settings sheet's copy of the notice waits while it is pointed at or holds the keyboard, as the bar's does", () => {
  const sheet = source("src", "app", "admin", "panels", "site-settings-sheet.tsx");
  assert.match(sheet, /className=\{`settings-notice[^`]*`\}\s*\{\.\.\.\(onHoldNotice \? noticeHoldHandlers\(onHoldNotice\)/);
  const shell = source("src", "app", "admin", "editor-shell.tsx");
  assert.match(shell, /<SiteSettingsSheet[^>]*onHoldNotice=\{holdNotice\}/);
  assert.match(shell, /<EditorNotices[\s\S]*?onHoldNotice=\{holdNotice\}/);
});

test("B3-16: the unsaved state is calm: «Θα αποθηκευτεί σε λίγο…» / «Σε αναμονή»", () => {
  assert.equal(saveStatusLabel("dirty"), "Θα αποθηκευτεί σε λίγο…");
  assert.equal(saveStatusShortLabel("dirty"), "Σε αναμονή");
  assert.equal(saveStatusLabel("dirty", { previewing: true }), "Προβολή έκδοσης");
});
