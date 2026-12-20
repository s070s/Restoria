import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { leaveEditor, leaveForUrl, LEAVING_SAVE_SENTENCE, UNSAVED_LEAVE_DIALOG } from "./leave-editor";

/** A fake editor: what `flush` answers, what the Owner answers to the question, and every call in order. */
function harness(options: { flushed: boolean | "throws"; leaveAnyway?: boolean; previewingSaved?: boolean }) {
  const calls: string[] = [];
  const run = leaveEditor({
    isPreviewingSaved: () => options.previewingSaved ?? false,
    flush: async () => {
      calls.push("flush");
      if (options.flushed === "throws") throw new Error("host gone");
      return options.flushed;
    },
    showSaving: (saving) => calls.push(saving ? "saving-shown" : "saving-hidden"),
    askLeaveUnsaved: async () => {
      calls.push("asked");
      return options.leaveAnyway ?? false;
    },
    allowLeave: () => calls.push("allowLeave"),
    leave: () => calls.push("leave"),
  });
  return { calls, run };
}

test("everything saved: the sign shows while it saves, then the editor leaves without the browser's box", async () => {
  const { calls, run } = harness({ flushed: true });
  await run;
  assert.deepEqual(calls, ["saving-shown", "flush", "saving-hidden", "allowLeave", "leave"]);
});

test("a failed save asks in the app; leaving anyway skips the browser's «Leave site» box", async () => {
  const { calls, run } = harness({ flushed: false, leaveAnyway: true });
  await run;
  assert.deepEqual(calls, ["saving-shown", "flush", "saving-hidden", "asked", "allowLeave", "leave"]);
});

test("a failed save and «Μένω εδώ»: the editor stays and nothing is allowed to leave", async () => {
  const { calls, run } = harness({ flushed: false, leaveAnyway: false });
  await run;
  assert.deepEqual(calls, ["saving-shown", "flush", "saving-hidden", "asked"]);
});

test("a save that throws counts as not saved, and the sign is hidden", async () => {
  const { calls, run } = harness({ flushed: "throws", leaveAnyway: false });
  await run;
  assert.deepEqual(calls, ["saving-shown", "flush", "saving-hidden", "asked"]);
});

// UXF-17 review M1: a version only looked at is not the Owner's work; the work behind it was saved before the preview.
test("previewing a saved site leaves without the sign and without the question", async () => {
  const { calls, run } = harness({ flushed: false, previewingSaved: true });
  await run;
  assert.deepEqual(calls, ["allowLeave", "leave"], "no flush, no «Αποθήκευση πριν την έξοδο…», no false «δεν αποθηκεύτηκαν»");
});

// UXF-17 review M2: every way out goes through one path; the browser's «Leave site» box never follows an answer.
test("leaving for a URL lets the editor go first, so the browser's box stays quiet", () => {
  const calls: string[] = [];
  leaveForUrl({ allowLeave: () => calls.push("allowLeave") }, "/restoria/clients/7", (url) => calls.push(`assign ${url}`));
  assert.deepEqual(calls, ["allowLeave", "assign /restoria/clients/7"]);
});

test("the client record goes through leaveEditor: a failed save asks in the app, then allows the leave", async () => {
  const calls: string[] = [];
  await leaveEditor({
    isPreviewingSaved: () => false,
    flush: async () => false,
    showSaving: (saving) => calls.push(saving ? "saving-shown" : "saving-hidden"),
    askLeaveUnsaved: async () => {
      calls.push("asked");
      return true;
    },
    allowLeave: () => calls.push("allowLeave"),
    leave: () => calls.push("leave"),
  });
  assert.deepEqual(calls, ["saving-shown", "saving-hidden", "asked", "allowLeave", "leave"]);
});

/** The site editor's file: the callers are checked in it, as it needs a browser to run. */
const SITE_EDITOR = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "sites", "[slug]", "site-editor.tsx"), "utf8");

/** The site editor's menu file: the «Καρτέλα πελάτη» item moved there from site-editor.tsx. */
const SITE_EDITOR_MENUS = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "sites", "[slug]", "site-editor-menus.ts"), "utf8");

/** The text of the command or handler that starts at `marker` and runs to the next line of its own indent. */
function blockFrom(marker: string, source = SITE_EDITOR, fileName = "site-editor.tsx"): string {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `${marker} exists in ${fileName}`);
  return source.slice(start, start + 1500);
}

test("every exit of the site editor lets the editor go before the page changes (per caller)", () => {
  assert.ok(!SITE_EDITOR.includes("window.location.assign"), "the page changes only inside leaveForUrl");
  assert.match(blockFrom("const leaveThrough ="), /leaveEditor\(\{\s*isPreviewingSaved/, "the one path: leaveEditor");
  assert.match(blockFrom("label: CLIENT_RECORD_LABEL", SITE_EDITOR_MENUS, "site-editor-menus.ts"), /leaveThrough\(api,/, "«Καρτέλα πελάτη»");
  assert.match(blockFrom("close: (api)"), /leaveThrough\(api,/, "«← Οι ιστότοποί μου»");
  assert.match(blockFrom("deleteSite: (api)"), /^deleteSite: \(api\) => deleteSiteAfterConfirm\(api,/, "the command hands the editor api to the confirmed delete");
  assert.match(blockFrom("async function deleteSiteAfterConfirm("), /if \(result\.ok\) leaveForUrl\(api,/, "leave after a confirmed delete");
  assert.match(blockFrom("const created ="), /leaveForUrl\(editorApi,/, "a new or duplicated site");
  assert.match(blockFrom("const createdWithDoc ="), /leaveForUrl\(editorApi,/, "«Αποθήκευση ως νέος ιστότοπος…»");
});

test("the sign and the question are plain Greek sentences", () => {
  assert.equal(LEAVING_SAVE_SENTENCE, "Αποθήκευση πριν την έξοδο…");
  assert.match(UNSAVED_LEAVE_DIALOG.message, /δεν αποθηκεύτηκαν/);
  assert.equal(UNSAVED_LEAVE_DIALOG.destructive, true);
});
