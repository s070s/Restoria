import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { localDateString } from "@/lib/editor-values";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { POST as ratingScanRoute } from "../sites/[slug]/api/rating-scan/route";
import { POST as translateRoute } from "../sites/[slug]/api/translate/route";
import { ClientTasks, RemoveTaskButton } from "../components/client-tasks";
import { busyAriaDisabled, whenIdle } from "../components/library-dialog";
import { NewTabNote, withNewTabNote } from "../components/new-tab-note";
import { dueDateLabel, REMOVE_TASK_LABEL } from "./clients-copy";
import { createSite } from "./sites";

/** Second audit, batch s2-cp-b: the day the Owner means by «today» (CP2-06), the helper routes' slug (CP2-11) and the markup rules of CP2-04, -07, -08. */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const read = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const CP = "src/app/(control-plane)/restoria";

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-cp-b-"));
  const previous = { sites: process.env.RESTORIA_SITES_DIR, data: process.env.RESTORIA_DATA_DIR };
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  process.env.RESTORIA_DATA_DIR = join(base, "data");
  t.after(() => {
    if (previous.sites === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous.sites;
    if (previous.data === undefined) delete process.env.RESTORIA_DATA_DIR;
    else process.env.RESTORIA_DATA_DIR = previous.data;
    rmSync(base, { recursive: true, force: true });
  });
}

test("CP2-06: after local midnight in Greece a task due yesterday is «έληξε» and the pack carries today's date", () => {
  const before = process.env.TZ;
  process.env.TZ = "Europe/Athens";
  try {
    const afterMidnight = new Date(2026, 10, 13, 0, 30);
    assert.equal(afterMidnight.toISOString().slice(0, 10), "2026-11-12", "the test clock is the one the bug needs");
    const today = localDateString(afterMidnight);
    assert.equal(today, "2026-11-13");
    assert.equal(dueDateLabel("2026-11-12", false, today), "έως 12/11/2026 · έληξε");
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
  // Neither place that names «today» takes the UTC day any more.
  for (const file of [`${CP}/components/client-tasks.tsx`, `${CP}/api/sites/[slug]/handover/route.ts`]) {
    assert.doesNotMatch(read(file), /toISOString\(\)\.slice/, file);
    assert.match(read(file), /localDateString\(new Date\(\)\)/, file);
  }
});

test("CP2-11: translate and rating-scan answer for an existing site only (404 not_found for another folder)", async (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  // Either route: their contexts differ only by the route's own path, which this call does not read.
  const call = (route: (request: Request, ctx: never) => Promise<Response>, slug: string, body: unknown) =>
    route(new Request(`http://127.0.0.1:3200/restoria/sites/${slug}/api/x`, { method: "POST", headers: LOCAL, body: JSON.stringify(body) }), { params: Promise.resolve({ slug }) } as never);
  for (const route of [translateRoute, ratingScanRoute]) {
    const missing = await call(route, "no-such-site", {});
    assert.equal(missing.status, 404);
    assert.equal(((await missing.json()) as { error: string }).error, "not_found");
    // An existing site gets past the slug check: its own body check (400 here, an empty body) answers instead.
    assert.notEqual((await call(route, "alpha", {})).status, 404);
  }
});

test("CP2-07: «Αφαίρεση» of a task is aria-disabled while a request runs, never natively disabled, and its click does nothing", () => {
  const removed: string[] = [];
  const render = (busy: boolean) => renderToStaticMarkup(createElement(RemoveTaskButton, { title: "Κλήση", busy, onRemove: () => removed.push("x") }));
  assert.match(render(true), /aria-disabled="true"/);
  assert.doesNotMatch(render(true), /\sdisabled=/);
  assert.doesNotMatch(render(false), /aria-disabled/);
  const click = (busy: boolean) => (RemoveTaskButton({ title: "Κλήση", busy, onRemove: () => removed.push("x") }) as ReactElement<{ onClick: () => void }>).props.onClick();
  click(true);
  assert.deepEqual(removed, [], "a click while busy removes nothing");
  click(false);
  assert.deepEqual(removed, ["x"]);
});

test("CP2-07: an own task of a client's list carries the «Αφαίρεση: <title>» label, a handover step none", () => {
  const tasks = [
    { id: 1, title: "Κλήση πελάτη", kind: "own", dueDate: "", done: false },
    { id: 2, title: "Βήμα παράδοσης", kind: "handoff", dueDate: "", done: false },
  ] as const;
  const markup = renderToStaticMarkup(createElement(ClientTasks, { clientId: 7, tasks: [...tasks], onTasks: () => {} }));
  // The label is in the page's language (`ui`): English here, as the tests run without a stored language.
  const label = `aria-label="${ui(REMOVE_TASK_LABEL)}: ${ui("Κλήση πελάτη")}"`;
  assert.ok(markup.includes(label), "the own task's remove button is named by its task");
  assert.equal(markup.split(`aria-label="${ui(REMOVE_TASK_LABEL)}:`).length - 1, 1, "only the own task can be removed");
});

test("CP2-04: no button of the library dialog is natively disabled while busy, so the pressed one keeps the focus", () => {
  const calls: string[] = [];
  const busy = { id: "card", step: "plan" } as const;
  assert.equal(busyAriaDisabled(busy), true);
  assert.equal(busyAriaDisabled(null), undefined);
  whenIdle(busy, () => calls.push("run"));
  assert.equal(calls.length, 0, "a click while busy runs nothing");
  whenIdle(null, () => calls.push("run"));
  assert.equal(calls.length, 1);
  assert.match(renderToStaticMarkup(createElement("button", { "aria-disabled": busyAriaDisabled(busy) })), /aria-disabled="true"/);
  assert.doesNotMatch(renderToStaticMarkup(createElement("button", { "aria-disabled": busyAriaDisabled(null) })), /aria-disabled/);
  // The dialog uses these helpers on each of its four buttons (the plan, the update, «Άκυρο», the backup), never a native disabled.
  const source = read(`${CP}/components/library-dialog.tsx`);
  assert.doesNotMatch(source, /\sdisabled=\{/);
  assert.equal(source.match(/aria-disabled=\{busyAriaDisabled\(busy\)\}/g)?.length, 4);
  assert.equal(source.match(/whenIdle\(busy,/g)?.length, 4);
});

/** Every non-test `.tsx` under `dir`, as paths relative to the repo. */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") && !entry.name.endsWith(".test.tsx") ? [path] : [];
  });
}

test("UXF2-B7-C B7-15: every link that opens a new tab says so (one NewTabNote after its text)", async () => {
  let links = 0;
  // Review R9: the whole dashboard, and every `target="_blank"` must belong to a checked link (none skipped by the scan).
  for (const file of tsxFiles(CP)) {
    const source = read(file);
    // As an attribute (after a space), not as words in a comment («`target="_blank"`»).
    const blanks = source.match(/\starget="_blank"/g)?.length ?? 0;
    const checked = [...source.matchAll(/<a\b[\s\S]*?<\/a>/g)].map((match) => match[0]).filter((link) => /\starget="_blank"/.test(link));
    assert.equal(checked.length, blanks, `${file}: every target="_blank" is on an <a> the scan reads`);
    for (const link of checked) {
      links += 1;
      assert.match(link, /<NewTabNote \/>\s*<\/a>$/, `${file}: ${link.slice(0, 80)}`);
      // A label replaces the inner text, so it carries the words itself.
      if (/aria-label=/.test(link)) assert.match(link, /aria-label=\{withNewTabNote\(/, `${file}: ${link.slice(0, 80)}`);
    }
  }
  assert.ok(links >= 8, "the scan found the links");
  const markup = renderToStaticMarkup(createElement(NewTabNote));
  assert.match(markup, /<svg[^>]*aria-hidden="true"/);
  await setUiLanguage("el");
  assert.match(renderToStaticMarkup(createElement(NewTabNote)), /\(ανοίγει σε νέα καρτέλα\)/);
  assert.equal(withNewTabNote("Άνοιγμα: Δείγμα"), "Άνοιγμα: Δείγμα (ανοίγει σε νέα καρτέλα)");
  await setUiLanguage("en");
  assert.match(renderToStaticMarkup(createElement(NewTabNote)), /\(opens in a new tab\)/);
  assert.equal(withNewTabNote("Open: Sample"), "Open: Sample (opens in a new tab)");
  await setUiLanguage("el");
});

test("UXF2-B7-C B7-16: the more-options arrow stops moving when the visitor asks for less motion", () => {
  const source = read(`${CP}/components/site-dialogs.tsx`);
  assert.match(source, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.cp-more-options summary::before \{ transition: none; \}/);
});

// CP2-08 (the intake page's own tab title) ended with the page (UXF-11): `/restoria/intake` only redirects, pinned in client-dialog-file.test.ts.

// UXF2-B7-C review R4, its siblings: a page or layout that reads the language for its title survives a store that cannot
// be read (locked), as the layout does; only the settings API answers the error itself.
test("UXF2-B7-C R4: every page and layout guards its language read", () => {
  let reads = 0;
  for (const file of tsxFiles(CP).filter((path) => /\/(page|layout)\.tsx$/.test(path))) {
    const source = read(file);
    for (const match of source.matchAll(/applyStoredUiLanguage\(\)(.{0,40})/g)) {
      reads += 1;
      assert.match(match[1], /^\)?\.catch\(/, `${file}: applyStoredUiLanguage() without .catch`);
    }
  }
  assert.ok(reads >= 5, "the scan found the language reads");
});
