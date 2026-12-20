import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyTrashRequest } from "../components/site-api";
import { SitesDashboard } from "../components/sites-dashboard";
import { openTrashSection, TRASH_SUMMARY_ID, TrashSection } from "../components/trash-section";
import {
  DELETE_FOREVER_LABEL,
  deletedForeverNotice,
  deleteForeverDialog,
  deleteForeverHint,
  EMPTY_TRASH_LABEL,
  emptyTrashDialog,
  emptyTrashOutcome,
  keptEntriesProblem,
  TRASH_EMPTIED,
  TRASH_LOCAL_NOTE,
  TRASH_RETENTION_NOTE,
  trashHeading,
  trashToggleLabel,
} from "./dashboard-copy";
import { MAX_SMALL_BODY_BYTES } from "./route-guards";
import { MAX_EMPTY_TRASH_ENTRIES, parseEmptyTrashRequest } from "./site-requests";
import type { TrashEntry } from "./sites";

/**
 * The words and the folded «Κάδος» of permanent delete (plan 41): a Yes/No question that says it cannot be undone and
 * that nothing online is touched, the always-visible note, the tooltips and the closed line «Κάδος (n)».
 */

const NOW = Date.parse("2026-10-07T12:00:00.000Z");

test("the dialogs ask the typed name or word, say it cannot be undone and that nothing online is touched (UXF-29)", () => {
  const plain = deleteForeverDialog({ displayName: "Ιατρείο Α", slug: "iatreio-a" });
  assert.equal(plain.title, "Οριστική διαγραφή του «Ιατρείο Α»");
  assert.equal(plain.confirmLabel, DELETE_FOREVER_LABEL);
  assert.equal(plain.displayName, "Ιατρείο Α");
  assert.equal(plain.folderName, "iatreio-a");
  const message = String(plain.message);
  assert.ok(message.includes("«Ιατρείο Α»"));
  assert.match(message, /δεν αναιρείται/);
  assert.match(message, /GitHub/);
  assert.match(message, /Cloudflare Worker/);
  assert.match(message, /μόνο από αυτόν τον υπολογιστή/);
  assert.doesNotMatch(message, /σύνδεση/);
  assert.match(String(deleteForeverDialog({ displayName: "L", slug: "l-x", linked: true }).message), /μόνο η σύνδεση/);

  const all = emptyTrashDialog([{}, { linked: true }]);
  assert.equal(all.title, EMPTY_TRASH_LABEL);
  assert.equal(all.confirmLabel, EMPTY_TRASH_LABEL);
  assert.match(String(all.message), /\(2\)/);
  assert.match(String(all.message), /δεν αναιρείται/);
  assert.match(String(all.message), /αποθετηρίων δεν αγγίζονται/);

  assert.match(TRASH_LOCAL_NOTE, /μόνο σε αυτόν τον υπολογιστή/);
  assert.match(TRASH_LOCAL_NOTE, /GitHub/);
  assert.match(TRASH_LOCAL_NOTE, /Cloudflare/);
  assert.match(deleteForeverHint({ published: true }), /δημοσιευμένος ιστότοπος και το αντίγραφο στο GitHub παραμένουν/);
  assert.equal(deleteForeverHint({}), "Διαγράφεται μόνο από αυτόν τον υπολογιστή.");
  assert.match(deleteForeverHint({ linked: true }), /μόνο η σύνδεση/);
  assert.equal(deletedForeverNotice("Ιατρείο Α"), "Διαγράφηκε οριστικά: Ιατρείο Α");
  assert.equal(TRASH_EMPTIED, "Ο κάδος άδειασε.");
  assert.equal(
    keptEntriesProblem([{ entry: "a--20260101T000000000Z", displayName: "Α", message: "Κλείστε το πρόγραμμα." }]),
    "Δεν διαγράφηκαν: «Α». Κλείστε το πρόγραμμα.",
  );
  assert.equal(trashHeading(3), "Κάδος (3)");
});

test("«Άδειασμα κάδου» waits while an entry is being restored, as while a delete runs (CP-SITES-05)", () => {
  const entry: TrashEntry = { entry: "dr-a--20261007T110000000Z", slug: "dr-a", displayName: "Ιατρείο Α", trashedAt: "2026-10-07T11:00:00.000Z" };
  const emptyButton = (restoring: string[], deleting: boolean) => {
    const markup = renderToStaticMarkup(
      createElement(TrashSection, { trash: [entry], now: NOW, restoring, deleting, onRestore: () => {}, onDeleteForever: () => {}, onEmpty: () => {} }),
    );
    return markup.match(/<button[^>]*>Άδειασμα κάδου<\/button>/)?.[0] ?? "";
  };
  assert.ok(!emptyButton([], false).includes("aria-disabled"), "idle: enabled");
  assert.ok(emptyButton([entry.entry], false).includes('aria-disabled="true"'), "a restore is running");
  assert.ok(emptyButton([], true).includes('aria-disabled="true"'), "a delete is running");
});

test("«Περισσότερα» → «Κάδος» scrolls the whole section (heading included) to the top, then focuses the closed line without scrolling it (CP-SITES-12)", (t) => {
  const calls: string[] = [];
  const section = { scrollIntoView: (options: unknown) => calls.push(`section ${JSON.stringify(options)}`) };
  const summary = {
    closest: (selector: string) => (selector === "section" ? section : null),
    scrollIntoView: () => calls.push("summary scrolled"),
    focus: (options: unknown) => calls.push(`focus ${JSON.stringify(options)}`),
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: { getElementById: (id: string) => (id === TRASH_SUMMARY_ID ? summary : null) } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "document", original);
    else delete (globalThis as { document?: unknown }).document;
  });
  openTrashSection();
  assert.deepEqual(calls, ['section {"block":"start"}', 'focus {"preventScroll":true}']);
});

test("RS-UI-E09-d: every trash row carries a copy button for its folder name right after it", () => {
  const entries: TrashEntry[] = [
    { entry: "dr-a--20261007T110000000Z", slug: "dr-a", displayName: "Ιατρείο Α", trashedAt: "2026-10-07T11:00:00.000Z" },
    { entry: "dr-b--20261007T110000000Z", slug: "dr-b", displayName: "Ιατρείο Β", trashedAt: "2026-10-07T11:00:00.000Z" },
  ];
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: entries, now: NOW })).replace(/<style[^>]*>[^]*?<\/style>/g, "");
  for (const slug of ["dr-a", "dr-b"]) {
    assert.ok(markup.includes(`<code>${slug}</code><button type="button" class="kit-icon-button kit-copy-button" aria-label="Αντιγραφή: Όνομα φακέλου"`), slug);
  }
});

test("the trash is a heading «Κάδος (n)» over one closed line, which holds the note, the tooltips and both delete buttons", () => {
  const entry: TrashEntry = { entry: "dr-a--20261007T110000000Z", slug: "dr-a", displayName: "Ιατρείο Α", trashedAt: "2026-10-07T11:00:00.000Z", published: true };
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [entry], now: NOW }));
  const trash = markup.slice(markup.indexOf('<section class="cp-trash"'));
  assert.match(
    trash,
    /^<section class="cp-trash" aria-labelledby="[^"]+"><h2 id="[^"]+">Κάδος \(1\)<\/h2><p class="cp-muted">Οι ιστότοποι μένουν στον κάδο μέχρι να τους διαγράψετε οριστικά\.<\/p><details><summary id="cp-trash-summary">Εμφάνιση κάδου \(1\)<\/summary>/,
    "closed by default; the toggle says what it shows; the retention line is always visible; the heading is not inside the summary (CP-SITES-12, UXF-27)",
  );
  assert.equal(TRASH_RETENTION_NOTE, "Οι ιστότοποι μένουν στον κάδο μέχρι να τους διαγράψετε οριστικά.");
  assert.equal(trashToggleLabel(true, 3), "Απόκρυψη κάδου");
  assert.equal(trashToggleLabel(false, 3), "Εμφάνιση κάδου (3)");
  assert.ok(!trash.slice(trash.indexOf("<summary"), trash.indexOf("</summary>")).includes("<h2"), "no heading inside the summary's button");
  assert.ok(trash.includes(`<p class="cp-muted">${TRASH_LOCAL_NOTE}</p>`), "the always-visible note under the heading");
  assert.ok(trash.includes(`title="${TRASH_LOCAL_NOTE}"`), "«Άδειασμα κάδου» carries the note as its tooltip");
  assert.ok(trash.includes(`>${EMPTY_TRASH_LABEL}</button>`));
  assert.ok(trash.includes('aria-label="Οριστική διαγραφή του «Ιατρείο Α»"'));
  assert.ok(trash.includes(`title="${deleteForeverHint(entry)}"`), "a published entry's tooltip names what stays online");
  assert.ok(trash.includes(`>${DELETE_FOREVER_LABEL}</button>`));

  const empty = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: NOW }));
  // UXF-26: an empty trash is not drawn at all (no «Κάδος (0)» on day one), so it offers nothing to delete.
  assert.ok(!empty.includes('<section class="cp-trash"') && !empty.includes("Κάδος (0)"));
  assert.ok(!empty.includes(EMPTY_TRASH_LABEL), "an empty bin offers nothing to delete");
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("CP2-01: «Άδειασμα κάδου» sends the entries the question listed, and reads what stayed because it was not asked about", async () => {
  const sent: { method?: string; body?: unknown }[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push({ method: init?.method, body: JSON.parse(String(init?.body)) });
    const newer = { entry: "b--20260102T000000000Z", slug: "b", displayName: "Β" };
    return new Response(JSON.stringify({ ok: true, deleted: [{ entry: "a--20260101T000000000Z" }], kept: [], notListed: [newer] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const result = await emptyTrashRequest(["a--20260101T000000000Z"]);
  assert.deepEqual(sent, [{ method: "DELETE", body: { entries: ["a--20260101T000000000Z"] } }]);
  assert.ok(result.ok);
  assert.deepEqual(result.value.notListed.map((entry) => entry.displayName), ["Β"]);
});

test("CP2-01: a full-size trash is sent in requests that each pass the route's entry and body caps", async () => {
  const entries = Array.from({ length: 1200 }, (_, index) => `${"a".repeat(59)}${String(index).padStart(4, "0")}--20260101T000000000Z`); // the longest folder name the route accepts: 63 characters
  const sent: string[][] = [];
  const bodyBytes: number[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const text = String(init?.body);
    bodyBytes.push(Buffer.byteLength(text));
    const asked = (JSON.parse(text) as { entries: string[] }).entries;
    sent.push(asked);
    return new Response(JSON.stringify({ ok: true, deleted: asked.map((entry) => ({ entry })), kept: [], notListed: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const result = await emptyTrashRequest(entries);
  assert.ok(result.ok);
  assert.deepEqual(sent.flat(), entries, "every entry is sent once, in order");
  assert.ok(sent.length > 1);
  for (const asked of sent) assert.ok(asked.length <= MAX_EMPTY_TRASH_ENTRIES);
  for (const bytes of bodyBytes) assert.ok(bytes <= MAX_SMALL_BODY_BYTES, `a body of ${bytes} bytes passes the cap`);
  assert.equal(result.value.deleted.length, 1200);
  // The route would accept each body as it is.
  for (const asked of sent) assert.equal(parseEmptyTrashRequest({ entries: asked }).entries.length, asked.length);
});

test("CP2-01: over several requests, only an entry the Owner was not asked about is named as come in later, once; a refused one is kept", async () => {
  const entries = Array.from({ length: 1200 }, (_, index) => `s${String(index).padStart(4, "0")}--20260101T000000000Z`);
  const later = `later--20260105T000000000Z`;
  const refused = entries[700];
  // A fake that answers like the route: it deletes what its chunk names (but the refused one) and lists the rest as not asked.
  const trash = new Set([...entries, later]);
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const chunk = (JSON.parse(String(init?.body)) as { entries: string[] }).entries;
    const deleted = chunk.filter((entry) => entry !== refused && trash.has(entry));
    for (const entry of deleted) trash.delete(entry);
    const kept = chunk.includes(refused) ? [{ entry: refused, slug: "s", displayName: "Κρατημένο", message: "Κλείστε το πρόγραμμα." }] : [];
    const notListed = [...trash].filter((entry) => !chunk.includes(entry)).map((entry) => ({ entry, slug: entry.split("--")[0], displayName: entry }));
    const body = { ok: true, deleted: deleted.map((entry) => ({ entry })), kept, notListed };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const result = await emptyTrashRequest(entries);
  assert.ok(result.ok);
  assert.deepEqual(result.value.notListed.map((item) => item.entry), [later], "only the entry that came in later, once");
  assert.deepEqual(result.value.kept.map((item) => item.entry), [refused], "the refused entry is kept, not named as come in later");
  assert.equal(result.value.deleted.length, 1199);
});

test("CP2-01: the entries of a long-named trash are split again by the body cap, and the first refused request stops the rest", async () => {
  const entries = Array.from({ length: 400 }, (_, index) => `${"b".repeat(200)}${String(index).padStart(4, "0")}--20260101T000000000Z`);
  const bodyBytes: number[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    bodyBytes.push(Buffer.byteLength(String(init?.body)));
    if (bodyBytes.length < 2) return new Response(JSON.stringify({ ok: true, deleted: [], kept: [], notListed: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ error: "io_error" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const result = await emptyTrashRequest(entries);
  assert.ok(!result.ok, "the failed chunk is reported");
  assert.equal(bodyBytes.length, 2, "nothing is sent after the failed chunk");
  for (const bytes of bodyBytes) assert.ok(bytes <= MAX_SMALL_BODY_BYTES);
});

test("CP2-01: after emptying, an entry that came in later is named and said to have stayed, never hidden behind «Ο κάδος άδειασε»", () => {
  assert.deepEqual(emptyTrashOutcome({ kept: [], notListed: [] }), { problem: null, notice: TRASH_EMPTIED });
  const later = emptyTrashOutcome({ kept: [], notListed: [{ displayName: "Β" }] });
  assert.equal(later.problem, null);
  assert.match(later.notice ?? "", /«Β»/);
  assert.ok(later.notice !== TRASH_EMPTIED);
  const refused = emptyTrashOutcome({ kept: [{ entry: "a--20260101T000000000Z", displayName: "Α", message: "Κλείστε το πρόγραμμα." }], notListed: [{ displayName: "Β" }] });
  assert.equal(refused.notice, null);
  assert.match(refused.problem ?? "", /«Α».*Κλείστε το πρόγραμμα\..*«Β»/);
});
