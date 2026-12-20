import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ADMIN_TITLE_ID } from "@/app/admin/AdminApp";
import { FRAME_ERROR_SENTENCE, FrameErrorBoundary, READ_ONLY_FRAME_ERROR_SENTENCE } from "@/app/admin/shell/frame-error-boundary";
import { keepUnsavedCopy, rescueUnsavedEdit } from "@/app/admin/shell/rescue-unsaved";
import { recoverySentence } from "@/app/admin/shell/use-save-problems";
import { PersistenceController } from "@/app/admin/use-persistence";
import { readRecoveryCopy, recoveryKey, savedAgainSince, type RecoveryCopy, type RecoveryStorage } from "@/lib/recovery-copy";
import { editorShellSource } from "@/lib/test-fixtures/editor-shell-source";
import { setUiLanguage } from "@/lib/ui-text";

/**
 * EDITOR-SHELL-03: the frame's error boundary catches a panel's render error; before it shows its sentence the
 * edit that is not yet autosaved is saved and, in case that fails too, kept in this browser. Walked with the real
 * save controller and the real recovery copy.
 */

/** Shaped like a site document, so the recovery copy accepts it. */
type Doc = { pages: never[]; theme: object; blocks: object; forms: never[]; unassigned: never[]; v: number };

const doc = (v: number): Doc => ({ pages: [], theme: {}, blocks: {}, forms: [], unassigned: [], v });

class MemoryStorage implements RecoveryStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

function controllerWith(answer: () => Response | "network") {
  const puts: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const controller = new PersistenceController<Doc>(
    {
      readOnly: false,
      draftUrl: "/restoria/sites/x/api/draft",
      clock: { now: () => 0, setTimeout: () => 0, clearTimeout: () => undefined },
      isVisible: () => true,
      fetch: async (url, init = {}) => {
        puts.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
        const result = answer();
        if (result === "network") throw new TypeError("Failed to fetch");
        return result;
      },
    },
    { base: doc(0), revision: 3, siteId: "site-1" },
  );
  return { controller, puts };
}

const SAVED = () => new Response(JSON.stringify({ ok: true, revision: 4, savedAt: "2026-10-05T10:00:00.000Z" }), { headers: { "content-type": "application/json" } });
const KEY = recoveryKey("/restoria/sites/x/api/draft");

test("a panel's render error: the edit not yet autosaved is saved at once and kept in this browser", async () => {
  const { controller, puts } = controllerWith(SAVED);
  const storage = new MemoryStorage();
  // The edit is in the frame's state; the controller has not heard of it yet (its effect runs after the commit).
  const typed = doc(5);
  await rescueUnsavedEdit({ readOnly: false, dirty: true, content: typed, controller, storage, key: KEY, now: new Date("2026-10-05T10:00:00Z") });
  assert.equal(puts.length, 1, "the edit was sent without waiting for the 2 s autosave");
  assert.deepEqual(puts[0].body, typed);
  assert.equal(puts[0].headers["If-Match"], "site-1:3");
  const copy = readRecoveryCopy(storage, KEY);
  assert.ok(copy, "the copy is written before the save answers");
  assert.deepEqual(copy.doc, typed);
  assert.equal(copy.siteId, "site-1");
  assert.equal(copy.baseRevision, 3);
});

test("a render error while the save also fails: the copy is what is left", async () => {
  const { controller } = controllerWith(() => "network");
  const storage = new MemoryStorage();
  await rescueUnsavedEdit({ readOnly: false, dirty: true, content: doc(9), controller, storage, key: KEY, now: new Date() });
  assert.deepEqual(readRecoveryCopy(storage, KEY)?.doc, doc(9));
});

test("nothing unsaved, or a read-only site: no request, no copy", async () => {
  const { controller, puts } = controllerWith(SAVED);
  const storage = new MemoryStorage();
  await rescueUnsavedEdit({ readOnly: false, dirty: false, content: doc(0), controller, storage, key: KEY, now: new Date() });
  await rescueUnsavedEdit({ readOnly: true, dirty: true, content: doc(1), controller, storage, key: KEY, now: new Date() });
  assert.equal(puts.length, 0);
  assert.equal(storage.items.size, 0);
});

test("the boundary sits inside the frame, below the hooks that own the save, and wraps the providers", () => {
  const shell = editorShellSource();
  const persistence = shell.indexOf("usePersistence<Content>(");
  const boundary = shell.indexOf("<FrameErrorBoundary");
  assert.ok(persistence > 0 && boundary > persistence, "the boundary is rendered by Shell, after its usePersistence call");
  // Its catch rescues the unsaved edit (and, REGRESSION2-05, tells the shortcuts first that the frame broke).
  assert.match(shell, /<FrameErrorBoundary\s+onCatch=\{\(\) => \{[^}]*saveProblems\.rescueUnsaved\(\);\s*\}\}\s+title=\{siteName \|\| title\} readOnly=\{readOnly\}>/);
  const closing = shell.indexOf("</FrameErrorBoundary>");
  assert.ok(closing > boundary);
  // The providers walk the document while rendering: the boundary is the first child of the context provider and the last.
  const contextOpen = shell.indexOf("<EditorContext.Provider value={context}>");
  const contextClose = shell.indexOf("</EditorContext.Provider>");
  assert.ok(contextOpen > persistence && boundary > contextOpen, "the boundary opens inside EditorContext.Provider");
  for (const provider of ["<LinkedFieldOpener", "<MediaProvider", "<FormNamesProvider", "<DerivedTextsProvider", "<TranslationReviewProvider", "<PageLinkOptionsContext", "<DeviceContext"]) {
    assert.ok(shell.indexOf(provider) > boundary, `${provider} is inside the boundary`);
  }
  for (const provider of ["</MediaProvider>", "</FormNamesProvider>", "</DerivedTextsProvider>", "</TranslationReviewProvider>", "</PageLinkOptionsContext>", "</DeviceContext>"]) {
    assert.ok(shell.indexOf(provider) < closing, `${provider} closes before the boundary`);
  }
  assert.ok(closing < contextClose, "the boundary closes just before the context provider");
});

test("a crash while a history version is only previewed: no copy and no save of the old version", async () => {
  const { controller, puts } = controllerWith(SAVED);
  const storage = new MemoryStorage();
  const version = doc(2);
  controller.loadVersion(version);
  await rescueUnsavedEdit({ readOnly: false, dirty: true, content: version, controller, storage, key: KEY, now: new Date() });
  assert.equal(controller.isPreviewing(), true);
  assert.equal(puts.length, 0, "a previewed version is never sent");
  assert.equal(storage.items.size, 0, "and never kept as a copy");
});

test("the offer warns when the site was saved again after the copy's base, and only then", async () => {
  const copy: RecoveryCopy = { savedAt: "2026-10-05T10:00:00.000Z", doc: doc(1), siteId: "site-1", baseRevision: 3 };
  assert.equal(savedAgainSince(copy, 3), false);
  assert.equal(savedAgainSince(copy, 5), true);
  assert.equal(savedAgainSince({ ...copy, baseRevision: undefined }, 5), false, "a copy without a base revision says nothing");
  assert.equal(recoverySentence(copy).includes("αντικαθιστά"), false);
  assert.ok(recoverySentence(copy, true).includes("Ο ιστότοπος αποθηκεύτηκε ξανά μετά από αυτές τις αλλαγές· η επαναφορά αντικαθιστά τις νεότερες."));
  await setUiLanguage("en");
  assert.ok(recoverySentence(copy, true).includes("The site was saved again after these changes; restoring replaces the newer ones."));
});

/** The state a caught error leaves, drawn without a browser. */
function brokenFrame(props: { readOnly: boolean }) {
  const boundary = new FrameErrorBoundary({ onCatch: () => undefined, title: "Ιατρείο Α", readOnly: props.readOnly, children: null });
  boundary.state = FrameErrorBoundary.getDerivedStateFromError(new Error("boom"));
  return renderToStaticMarkup(boundary.render());
}

test("the failure screen has the heading the keyboard goes to, and a read-only site gets the short sentence", async () => {
  const editable = brokenFrame({ readOnly: false });
  assert.match(editable, new RegExp(`<h1 id="${ADMIN_TITLE_ID}" tabindex="-1">Ιατρείο Α</h1>`));
  assert.ok(editable.includes(FRAME_ERROR_SENTENCE.slice(0, 40)) && editable.includes("αποθηκεύονται"));
  const readOnly = brokenFrame({ readOnly: true });
  assert.ok(readOnly.includes(`>${READ_ONLY_FRAME_ERROR_SENTENCE}<`));
  assert.equal(readOnly.includes("αποθηκεύονται"), false, "nothing to save or keep is promised");
  await setUiLanguage("en");
  assert.ok(brokenFrame({ readOnly: true }).includes(">Something could not be shown and the editor stopped.<"));
});

test("the boundary moves the keyboard to the heading when it catches", () => {
  const focused: string[] = [];
  const before = globalThis.document;
  globalThis.document = { getElementById: (id: string) => ({ focus: () => focused.push(id) }) } as unknown as Document;
  try {
    const boundary = new FrameErrorBoundary({ onCatch: () => undefined, title: "x", readOnly: false, children: null });
    boundary.state = { error: new Error("boom") };
    boundary.componentDidUpdate(boundary.props, { error: null });
    boundary.componentDidUpdate(boundary.props, { error: new Error("earlier") });
    assert.deepEqual(focused, [ADMIN_TITLE_ID], "focused once, on the change to the error state");
  } finally {
    globalThis.document = before;
  }
});

test("a failed rescue save is logged, not left unhandled", () => {
  const source = editorShellSource();
  assert.match(source, /\.catch\(\(error\) =>\s*console\.error\("\[admin\] the rescue save failed", error\)/);
});

test("AUD-17-b-004: `keepUnsavedCopy` keeps a dirty document at once", () => {
  const { controller, puts } = controllerWith(SAVED);
  const now = new Date("2026-10-05T10:00:00Z");
  const dirtyStorage = new MemoryStorage();
  assert.equal(keepUnsavedCopy({ readOnly: false, dirty: true, content: doc(7), controller, storage: dirtyStorage, key: KEY, now }), true);
  const copy = readRecoveryCopy(dirtyStorage, KEY);
  assert.deepEqual(copy?.doc, doc(7));
  assert.equal(copy?.siteId, "site-1");
  assert.equal(copy?.baseRevision, 3, "the copy carries the revision it was based on");
  assert.equal(puts.length, 0, "keeping the copy sends nothing");

  const readOnlyStorage = new MemoryStorage();
  assert.equal(keepUnsavedCopy({ readOnly: true, dirty: true, content: doc(7), controller, storage: readOnlyStorage, key: KEY, now }), false);
  const cleanStorage = new MemoryStorage();
  assert.equal(keepUnsavedCopy({ readOnly: false, dirty: false, content: doc(7), controller, storage: cleanStorage, key: KEY, now }), false);
  const previewStorage = new MemoryStorage();
  controller.loadVersion(doc(2));
  assert.equal(keepUnsavedCopy({ readOnly: false, dirty: true, content: doc(2), controller, storage: previewStorage, key: KEY, now }), false);
  assert.equal(readOnlyStorage.items.size + cleanStorage.items.size + previewStorage.items.size, 0, "nothing is written");
});

test("AUD-17-b-004: «Φόρτωση ξανά» keeps the copy before the page reloads", () => {
  const source = readFileSync("src/app/admin/shell/use-save-problems.ts", "utf8");
  const start = source.indexOf("const reloadStale = useCallback(");
  assert.ok(start > 0);
  const body = source.slice(start, source.indexOf("}, [", start));
  const keep = body.indexOf("keepNow()");
  assert.ok(keep > 0 && keep < body.indexOf("window.location.reload()"), "keepNow() runs before the reload");
});

afterEach(async () => {
  await setUiLanguage("el");
});
