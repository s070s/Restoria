import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { changedFields, initialFocusTarget, isBackdropClick, rememberFields } from "@/app/admin/dialogs";
import { IN_SITE_REPOSITORY } from "@/lib/test-fixtures/site-repository";

/** A fake control: what `initialFocusTarget` asks of one. */
const control = (name: string, { disabled = false, shown = true } = {}) =>
  ({ name, matches: () => disabled, getClientRects: () => (shown ? [{}] : []) }) as unknown as HTMLElement;
/** A fake `<dialog>`: the marked element, the fields and the other controls but the «X», which no selector of its own names. */
const fakeDialog = (found: { marked?: HTMLElement; fields?: HTMLElement[]; others?: HTMLElement[] }) => ({
  querySelector: () => found.marked ?? null,
  querySelectorAll: (selector: string) => {
    if (selector.startsWith("input")) return found.fields ?? [];
    assert.ok(selector.includes("button:not(.admin-dialog-close)"), "never the «X»");
    return found.others ?? [];
  },
}) as unknown as HTMLElement;

test("a centred dialog starts on its marked element, else its first field it can focus, else its first button but the «X»", () => {
  const marked = control("marked");
  const field = control("field");
  const button = control("button");
  assert.equal(initialFocusTarget(fakeDialog({ marked, fields: [field] }), "center"), marked);
  assert.equal(initialFocusTarget(fakeDialog({ fields: [control("off", { disabled: true }), control("hidden", { shown: false }), field], others: [button] }), "center"), field);
  assert.equal(initialFocusTarget(fakeDialog({ others: [button] }), "center"), button);
  assert.equal(initialFocusTarget(fakeDialog({}), "center"), null);
  assert.equal(initialFocusTarget(fakeDialog({ fields: [field] }), "side"), null, "a side sheet keeps the browser's own focus");
});

/**
 * RS-FIX-OVERLAY-CLOSE: a click on a dialog's dark backdrop closes it (light dismiss) for the command search,
 * pickers and read-only or preview dialogs, and never for a dialog with a form (a stray click must not lose what
 * was typed). Every `<Dialog>` call site states `lightDismiss` (the prop is required), and this file is the one
 * place that lists each site and why: a new dialog fails the first test until it is added here.
 */

const SRC = join(process.cwd(), "src");

/** `true` / `false`, or the expression text when the answer depends on the dialog's state. */
type Answer = boolean | string;

interface Site {
  answer: Answer;
  why: string;
}

const yes = (why: string): Site => ({ answer: true, why });
const no = (why: string): Site => ({ answer: false, why });

const ADMIN = "app/admin/";
const COMPONENTS = "app/(control-plane)/restoria/components/";

/** Every `<Dialog>` call site, per file in the order they appear. */
const CLASSIFICATION: Record<string, Site[]> = {
  [`${ADMIN}dialogs.tsx`]: [
    yes("Confirm (also the trash question): nothing typed to lose, so a backdrop click closes it (RS-UI-E05)"),
    yes("Prompt (rename): a form; a changed field keeps it open (`changedFields`)"),
    yes("Type-to-confirm: a form; a typed name keeps it open (`changedFields`)"),
  ],
  [`${ADMIN}ui-kit/command-palette.tsx`]: [yes("The command search: nothing to lose")],
  [`${ADMIN}history-dialog.tsx`]: [{ answer: "!busy", why: "Read-only list of versions; stays open while a preview or restore runs, so its result is not lost" }],
  [`${ADMIN}help-dialogs.tsx`]: [yes("Shortcuts: read-only"), yes("Guide: read-only"), yes("JSON data: read-only")],
  [`${ADMIN}panels/section-catalogue.tsx`]: [yes("Picker (add a section); the search text is cheap to retype")],
  [`${ADMIN}component-block.tsx`]: [{ answer: "!busy", why: "Preview: compare the instance with the library version; stays open while the update runs" }],
  [`${ADMIN}rating-scan.tsx`]: [yes("Preview of what a scan found; nothing changes before «Εφαρμογή»")],
  [`${ADMIN}variation-dialog.tsx`]: [no("Choices the person ticks before applying: form")],
  [`${ADMIN}editor-settings-dialog.tsx`]: [no("Editor preferences: form controls")],
  [`${ADMIN}panels/site-settings-sheet.tsx`]: [no("Site settings: form fields")],
  [`${ADMIN}page-settings.tsx`]: [no("New or copied page: form")],
  [`${ADMIN}outline.tsx`]: [no("Save as block: form")],
  [`${ADMIN}component-dialogs.tsx`]: [no("Save as component: form")],
  [`${COMPONENTS}site-dialogs.tsx`]: [
    yes("New site: a form; a changed field keeps it open (`changedFields`)"),
    yes("Duplicate site: a form; a changed field keeps it open"),
    yes("Link folder: a form; a changed field keeps it open"),
    yes("Picker: open another site"),
    no("Attach: shows the finished notice; its close opens the editor, so a stray click must not"),
    no("Attach: form"),
    yes("Message to acknowledge"),
  ],
  [`${COMPONENTS}publish-upgrade-all-dialog.tsx`]: [no("A run in progress")],
  [`${COMPONENTS}publish-status-dialog.tsx`]: [{ answer: "!retrying", why: "Read-only status; stays open while a build retry starts" }],
  [`${COMPONENTS}publish-settings-dialog.tsx`]: [no("Keys and account: form")],
  [`${COMPONENTS}publish-rollback-dialog.tsx`]: [{ answer: "!picked", why: "Picker of a version: closes on the backdrop until the Owner picks one (the first older one is pre-chosen, which is not a pick)" }],
  [`${COMPONENTS}publish-provision-dialog.tsx`]: [no("Provisioning: form")],
  [`${COMPONENTS}publish-operation-dialog.tsx`]: [no("A confirmed run that may be under way")],
  [`${COMPONENTS}publish-domain-dialog.tsx`]: [no("Domain: form")],
  [`${COMPONENTS}publish-audit-dialog.tsx`]: [yes("Read-only log")],
  [`${COMPONENTS}words-dialog.tsx`]: [yes("Read-only list of words")],
  [`${COMPONENTS}missing-dialog.tsx`]: [yes("Read-only list of what a publish still needs")],
  [`${COMPONENTS}library-dialog.tsx`]: [no("Library: runs updates and backups")],
  [`${COMPONENTS}workflows-dialog.tsx`]: [no("Account workflows: a paste box may hold a key; a stray click must not lose it")],
  [`${COMPONENTS}handover-dialog.tsx`]: [{ answer: "!packBusy && !handOverBusy", why: "Read-only checklist of the handover steps; stays open while the pack is made or the client is being marked (the undo line would be lost)" }],
  [`${COMPONENTS}go-public-dialog.tsx`]: [{ answer: "!working", why: "Checklist and confirm of going public; stays open while the save or the publish runs" }],
  [`${COMPONENTS}client-dialog.tsx`]: [yes("New client: a form; a changed field keeps it open (its own draft question stays for Esc and the X)")],
  [`${COMPONENTS}quickstart-dialogs.tsx`]: [no("Quick-start import: a form with a running create"), no("Quick-start convert: picked files and a running convert"), no("Quick-start template: a running download")],
  [`${COMPONENTS}quickstart-site-dialogs.tsx`]: [no("Quick-start export: a running download"), no("Quick-start update: picked files, a review with ticks and a running save")],
  [`${COMPONENTS}client-cleanup.tsx`]: [no("Cleanup: deletes the listed items")],
  [`${COMPONENTS}clients-screen.tsx`]: [no("Save the client changes?: a stray click must not decide between save and discard")],
  [`${COMPONENTS}brevo-key-dialog.tsx`]: [no("Key: form")],
  [`${COMPONENTS}dashboard-help-dialog.tsx`]: [yes("Read-only help text (UXF-26): a backdrop click may close it")],
};

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listSourceFiles(path);
    return /\.tsx$/.test(name) ? [path] : [];
  });
}

/** The text of every `<Dialog …>` opening tag in `source`: up to the `>` outside braces and quotes. */
function openingTags(source: string): string[] {
  const tags: string[] = [];
  for (const match of source.matchAll(/<Dialog\b/g)) {
    let depth = 0;
    let quote = "";
    let end = match.index;
    for (; end < source.length; end += 1) {
      const char = source[end];
      if (quote) {
        if (char === quote) quote = "";
      } else if (depth === 0 && (char === '"' || char === "'")) quote = char;
      else if (char === "{") depth += 1;
      else if (char === "}") depth -= 1;
      else if (char === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    tags.push(source.slice(match.index, end));
  }
  return tags;
}

/** What the tag says for `lightDismiss`: `true`, `false`, the expression, or `null` when it is missing. */
function stated(tag: string): Answer | null {
  const bare = /\blightDismiss(?=\s|$)/.test(tag);
  if (bare) return true;
  const braced = tag.match(/\blightDismiss=\{([^}]*)\}/);
  if (!braced) return null;
  return braced[1] === "true" ? true : braced[1] === "false" ? false : braced[1];
}

test("every Dialog call site is classified for light dismiss, and the list matches the code", () => {
  const found: Record<string, Answer[]> = {};
  for (const file of listSourceFiles(SRC)) {
    const tags = openingTags(readFileSync(file, "utf8"));
    if (tags.length === 0) continue;
    const answers = tags.map((tag) => {
      const answer = stated(tag);
      assert.notEqual(answer, null, `${file}: a <Dialog> without lightDismiss`);
      return answer as Answer;
    });
    found[relative(SRC, file).replaceAll("\\", "/")] = answers;
  }
  // A site repository has no control plane: its control-plane files are left out; every other file still counts.
  const classified = Object.entries(CLASSIFICATION).filter(([file]) => !IN_SITE_REPOSITORY || !file.startsWith(COMPONENTS));
  const listed = Object.fromEntries(classified.map(([file, sites]) => [file, sites.map((site) => site.answer)]));
  assert.deepEqual(found, listed);
});

test("every classification has its reason", () => {
  for (const sites of Object.values(CLASSIFICATION)) {
    for (const site of sites) assert.ok(site.why.length > 0);
  }
});

const BOX = { left: 100, right: 500, top: 80, bottom: 400 };
const dialog = Object.assign(new EventTarget(), { getBoundingClientRect: () => BOX });
const inner = new EventTarget();

/** A fake `<dialog>` with form fields: what `rememberFields` and `changedFields` read. */
const fieldBox = (...fields: { value: string }[]) => ({ querySelectorAll: () => fields }) as unknown as ParentNode;

test("a form whose fields still hold their starting values closes on a backdrop click; a changed one does not (RS-UI-E05)", () => {
  const name = { value: "Ιατρείο" };
  const box = fieldBox(name);
  const starting = new Map<Element, string>();
  rememberFields(box, starting);
  assert.equal(changedFields(box, starting), false);
  name.value = "Ιατρείο 2";
  assert.equal(changedFields(box, starting), true);
  name.value = "Ιατρείο";
  assert.equal(changedFields(box, starting), false, "typed and put back: nothing to lose");
  const late = { value: "" };
  assert.equal(changedFields(fieldBox(name, late), starting), false, "a field not seen yet has no starting value to differ from");
});

test("a press and a click on the dialog element outside its box is a backdrop click", () => {
  assert.equal(isBackdropClick(dialog, dialog, dialog, { x: 10, y: 10 }), true);
  assert.equal(isBackdropClick(dialog, dialog, dialog, { x: 600, y: 200 }), true);
  assert.equal(isBackdropClick(dialog, dialog, dialog, { x: 300, y: 450 }), true);
});

test("the dialog's own padding or scrollbar (inside its box) is not the backdrop", () => {
  assert.equal(isBackdropClick(dialog, dialog, dialog, { x: 105, y: 85 }), false);
  assert.equal(isBackdropClick(dialog, dialog, dialog, { x: 300, y: 200 }), false);
});

test("a drag that starts inside and ends on the backdrop, or the other way round, does not close", () => {
  assert.equal(isBackdropClick(inner, dialog, dialog, { x: 10, y: 10 }), false);
  assert.equal(isBackdropClick(dialog, inner, dialog, { x: 10, y: 10 }), false);
  assert.equal(isBackdropClick(null, dialog, dialog, { x: 10, y: 10 }), false);
});
