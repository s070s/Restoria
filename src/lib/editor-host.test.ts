import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminApp, DRAFT_LOAD_TIMEOUT_MS, loadDraft, loadDraftWithShell, LoadFailureScreen, LoadingScreen } from "@/app/admin/AdminApp";
import {
  classifyLoadFailure,
  hostUrls,
  isDraftResponse,
  LOCAL_DASHBOARD_URL,
  loadFailureLink,
  loadFailureMessage,
  loadFailureRetryable,
  localDashboardUrl,
  PREVIEW_SRC,
  type EditorHost,
} from "@/app/admin/host";
import { fetchWithinLimit } from "@/app/admin/local-request";
import { LOCAL_REQUEST_TIMEOUT_MS } from "@/lib/save-policy";

/**
 * The editor's host adapter (plan 34, DESIGN §3.1): a site of the local workspace, every URL derived from its
 * base, and a failed draft load that says why in a full Greek sentence instead of silently editing build-time
 * content.
 */

const LOCAL: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Δρ Α" };

test("every URL is derived from the site's base", () => {
  assert.deepEqual(hostUrls(LOCAL), {
    draft: "/restoria/sites/dr-a/api/draft",
    history: "/restoria/sites/dr-a/api/history",
    mediaUpload: "/restoria/sites/dr-a/api/media",
    mediaBase: "/restoria/sites/dr-a/media/",
    publicBase: "/restoria/sites/dr-a/public/",
    ratingScan: "/restoria/sites/dr-a/api/rating-scan",
    translate: "/restoria/sites/dr-a/api/translate",
  });
  assert.equal(PREVIEW_SRC, "/admin/preview");
});

test("load failures are classified by status and body", () => {
  assert.deepEqual(classifyLoadFailure(null, null), { kind: "unavailable" }, "no answer");
  assert.deepEqual(classifyLoadFailure(502, null), { kind: "server" }, "the editor answered, with an error (UXF-18 review L6)");
  assert.deepEqual(classifyLoadFailure(500, { error: "io_error" }), { kind: "server" });
  assert.deepEqual(classifyLoadFailure(401, { error: "unauthorized" }), { kind: "denied" });
  assert.deepEqual(classifyLoadFailure(403, { error: "forbidden" }), { kind: "denied" });
  assert.deepEqual(classifyLoadFailure(404, null), { kind: "not-found" }, "next dev's HTML 404");
  assert.deepEqual(classifyLoadFailure(400, null), { kind: "not-found" }, "any non-JSON answer");
  assert.deepEqual(classifyLoadFailure(400, { error: "invalid_content", message: "pages.0.slug" }), {
    kind: "invalid",
    field: "pages.0.slug",
  });
  // A site of a vertical this engine does not support: the control plane's refusal.
  assert.deepEqual(classifyLoadFailure(400, { error: "unsupported_site", message: "…" }), { kind: "unsupported" });
  // V3-11 review: an unknown refusal is still an answer, so not «δεν απαντά», and it gets the way back to the list.
  assert.deepEqual(classifyLoadFailure(400, { error: "mystery" }), { kind: "server" });
  assert.deepEqual(classifyLoadFailure(409, { error: "conflict" }), { kind: "server" });
  assert.equal(loadFailureRetryable({ kind: "unsupported" }), false);
  assert.equal(loadFailureRetryable({ kind: "unavailable" }), true);
  assert.equal(loadFailureRetryable({ kind: "server" }), true);
  assert.equal(loadFailureRetryable({ kind: "not-found" }), false);
  assert.equal(loadFailureRetryable({ kind: "denied" }), false);
});

test("every load failure is a full Greek sentence (DESIGN §3.1)", () => {
  assert.equal(loadFailureMessage({ kind: "not-found" }), "Ο ιστότοπος δεν βρέθηκε. Επιστρέψτε στη λίστα «Οι ιστότοποί μου».");
  assert.match(loadFailureMessage({ kind: "denied" }), /http:\/\/127\.0\.0\.1:3200\/restoria\.$/);
  // UXF-18: a lost editor is told what to open, never a command.
  assert.match(loadFailureMessage({ kind: "unavailable" }), /εικονίδιο «Restoria»/);
  assert.doesNotMatch(loadFailureMessage({ kind: "unavailable" }), /npm/);
  assert.equal(
    loadFailureMessage({ kind: "invalid", field: "pages.0.slug" }),
    "Αυτός ο ιστότοπος δεν ανοίγει σε αυτή την έκδοση της Restoria. Τα αρχεία του δεν χάθηκαν.",
  );
  assert.doesNotMatch(loadFailureMessage({ kind: "invalid", field: "pages.0.slug" }), /pages/, "the server's raw text goes into the technician fold (V3-11)");
  assert.equal(
    loadFailureMessage({ kind: "timeout" }),
    "Ο επεξεργαστής άργησε πολύ να απαντήσει. Δοκιμάστε ξανά· αν επαναληφθεί, κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».",
  );
  assert.equal(loadFailureMessage({ kind: "unsupported" }), "Ο επεξεργαστής δεν υποστηρίζει αυτό το είδος ιστότοπου· μπορείτε να τον μεταφέρετε στον κάδο.");
  for (const kind of ["not-found", "denied", "unavailable", "server", "invalid", "unsupported", "timeout"] as const) {
    assert.match(loadFailureMessage({ kind }), /^[Α-ΩΆ-Ώ].*\.$/u, `${kind}: a sentence, capitalised and closed`);
  }
});

test("a failure that leaves nothing to do on the page links to the dashboard; the retryable one links nowhere", () => {
  const dashboard = { href: "/restoria", label: "Οι ιστότοποί μου" };
  assert.deepEqual(loadFailureLink({ kind: "not-found" }), dashboard);
  assert.deepEqual(loadFailureLink({ kind: "invalid", field: "pages.0.slug" }), dashboard, "a site this editor cannot read is no dead end");
  assert.deepEqual(loadFailureLink({ kind: "unsupported" }), dashboard, "a site of an unsupported vertical leads back to the list, where it can go to the trash");
  assert.deepEqual(loadFailureLink({ kind: "denied" }), { href: LOCAL_DASHBOARD_URL, label: "Οι ιστότοποί μου" });
  assert.ok(loadFailureMessage({ kind: "denied" }).includes(LOCAL_DASHBOARD_URL), "the sentence names the link's address");
  assert.deepEqual(loadFailureLink({ kind: "denied" }, "3310"), { href: "http://127.0.0.1:3310/restoria", label: "Οι ιστότοποί μου" });
  assert.match(loadFailureMessage({ kind: "denied" }, "3310"), /http:\/\/127\.0\.0\.1:3310\/restoria\.$/);
  assert.equal(localDashboardUrl(""), LOCAL_DASHBOARD_URL, "no port: the operator's 3200");
  assert.equal(loadFailureLink({ kind: "unavailable" }), null, "the dashboard is on the server that does not answer");
  assert.deepEqual(loadFailureLink({ kind: "server" }), dashboard, "V3-11: a failed load is never a dead end");
  assert.deepEqual(loadFailureLink({ kind: "timeout" }), dashboard);
});

test("the loading screen offers the way back to the list once it is slow, and says so in a region already in the page (V3-11)", () => {
  const plain = renderToStaticMarkup(createElement(LoadingScreen, { title: "Ιατρείο" }));
  assert.doesNotMatch(plain, /<a /, "no link while the load is still quick");
  assert.match(plain, /<p role="status">Φόρτωση του ιστότοπου Ιατρείο…<\/p><p role="status"><\/p>/, "the slow line's region waits, empty");
  const slow = renderToStaticMarkup(createElement(LoadingScreen, { title: "Ιατρείο", slow: true }));
  assert.match(slow, /<p role="status">Η φόρτωση αργεί περισσότερο από το συνηθισμένο\.<\/p><button[^>]*>Δοκιμή ξανά<\/button><p><a href="\/restoria">Οι ιστότοποί μου<\/a><\/p>/);

  const server = renderToStaticMarkup(createElement(LoadFailureScreen, { title: "Ιατρείο", failure: { kind: "server" } }));
  assert.match(server, /<button[^>]*>Δοκιμή ξανά<\/button><p><a href="\/restoria">Οι ιστότοποί μου<\/a><\/p>/, "the retry first, then the way back, as on the slow screen");
  assert.doesNotMatch(server, /<details/, "no technician fold without technical text");
  assert.match(renderToStaticMarkup(createElement(LoadFailureScreen, { title: "Ιατρείο", failure: { kind: "timeout" } })), /<a href="\/restoria">/);
});

test("the load screens take their light or dark colours from the control-plane layout, not from a copy of their own (V3-11 review)", () => {
  const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
  // The loader's one host is the site page of the control plane, whose layout mounts the tokens and paints the body.
  const layout = read("src/app/(control-plane)/restoria/layout.tsx");
  assert.match(layout, /<style href="restoria-admin-tokens" precedence="default">\s*\{ADMIN_TOKENS_CSS\}/);
  assert.match(layout, /<body\s+style=\{\{[^}]*background: ADMIN_COLORS\.page,\s*color: ADMIN_COLORS\.ink,/);
  assert.match(read("src/app/(control-plane)/restoria/sites/[slug]/site-editor.tsx"), /<AdminApp\b/);
  for (const html of [
    renderToStaticMarkup(createElement(LoadingScreen, { title: "Ιατρείο", slow: true })),
    renderToStaticMarkup(createElement(LoadFailureScreen, { title: "Ιατρείο", failure: { kind: "invalid", field: "x" } })),
  ]) {
    assert.doesNotMatch(html, /<style|--rs-|background|min-height:100vh/, "no second token sheet, no colour, no frame taller than the window");
  }
});

test("the technician fold's summary keeps its marker and a 44 px line (V3-11 review)", () => {
  const html = renderToStaticMarkup(createElement(LoadFailureScreen, { title: "Ιατρείο", failure: { kind: "invalid", field: "pages.0.slug" } }));
  const summary = html.match(/<summary style="([^"]*)">Για τον τεχνικό σας<\/summary>/);
  assert.ok(summary, "the fold is there");
  assert.match(summary[1] ?? "", /min-height:44px/);
  assert.doesNotMatch(summary[1] ?? "", /display/, "a flex summary loses its ▸ marker");
});

test("the failure screen: the link, and a retry that keeps focus on its button and says it is loading", () => {
  const screen = (props: Partial<Parameters<typeof LoadFailureScreen>[0]>) =>
    renderToStaticMarkup(createElement(LoadFailureScreen, { title: "Ιατρείο", failure: { kind: "unavailable" }, ...props }));

  const notFound = screen({ failure: { kind: "not-found" } });
  assert.match(notFound, /<a href="\/restoria">Οι ιστότοποί μου<\/a>/);
  assert.doesNotMatch(notFound, /Δοκιμή ξανά/, "not-found offers no retry");

  const invalid = screen({ failure: { kind: "invalid", field: "pages.0.slug" } });
  assert.match(invalid, /<p role="alert">Αυτός ο ιστότοπος δεν ανοίγει σε αυτή την έκδοση της Restoria\. Τα αρχεία του δεν χάθηκαν\.<\/p>/);
  assert.match(invalid, /<details>\s*<summary[^>]*>Για τον τεχνικό σας<\/summary>[^]*<code[^>]*>pages\.0\.slug<\/code>/, "the raw text sits in a closed fold");
  assert.doesNotMatch(invalid, /<details[^>]* open/);
  assert.match(invalid, /<a href="\/restoria">Οι ιστότοποί μου<\/a>/);
  assert.doesNotMatch(invalid, /Δοκιμή ξανά/, "a retry reads the same file again");

  const idle = screen({});
  assert.match(idle, /<button type="button"[^>]*>Δοκιμή ξανά<\/button>/);
  assert.doesNotMatch(idle, /aria-disabled/);
  assert.match(idle, /<p role="status"><\/p>/, "the status region is in the page before it has anything to say");
  assert.doesNotMatch(idle, /<a /);

  const retrying = screen({ retrying: true });
  assert.match(retrying, /<button type="button" aria-disabled="true"[^>]*>Δοκιμή ξανά<\/button>/, "still mounted, so focus stays on it");
  assert.match(retrying, /<p role="status">Φόρτωση του ιστότοπου Ιατρείο…<\/p>/, "the retry names the site, like the loading screen");
  assert.doesNotMatch(retrying, /Φόρτωση προχείρου/);
  assert.match(retrying, /<p role="alert"><\/p>/, "emptied, so the next failure refills it and is announced again");
  assert.match(idle, /<p role="alert">Ο επεξεργαστής δεν απαντά\./);
  assert.equal(retrying.match(/<h1\b/g)?.length, 1);
  // A retry that ends in another failure (no retry button) or in the editor moves focus to this heading.
  assert.match(notFound, /<h1 id="admin-title" tabindex="-1">Ιατρείο<\/h1>/, "the heading a settled retry focuses");
});

test("only the saved site with its revision and id is a usable draft response", () => {
  assert.equal(isDraftResponse({ base: {}, revision: 3, siteId: "x" }), true);
  assert.equal(isDraftResponse(null), false);
  assert.equal(isDraftResponse({ base: {} }), false);
  assert.equal(isDraftResponse({ base: {}, revision: "3", siteId: "x" }), false);
  assert.equal(isDraftResponse({ base: {}, revision: 3 }), false);
  assert.equal(isDraftResponse({ error: "not_found" }), false);
  assert.equal(isDraftResponse({ base: [], revision: 3, siteId: "x" }), false);
});

test("the static shell is one <h1> (the site's name) and the loading line — no document in the markup", () => {
  const html = renderToStaticMarkup(createElement(AdminApp, { title: "Ιατρείο", media: [], host: LOCAL }));
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  assert.match(html, /<h1 id="admin-title" tabindex="-1">Ιατρείο<\/h1>/);
  assert.match(html, /Φόρτωση του ιστότοπου Ιατρείο…/);
  assert.doesNotMatch(html, /<h[2-6]\b/);
});

/** Runs `body` with `fetch` replaced by `fake`, and puts the real one back. */
async function withFetch(fake: typeof fetch, body: () => Promise<void>): Promise<void> {
  const realFetch = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    await body();
  } finally {
    globalThis.fetch = realFetch;
  }
}

/** A `fetch` that never answers by itself, but rejects (like the real one) when its signal aborts. */
const hangingFetch: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
  });

test("a draft request that never answers ends in the timeout failure once the limit passes, and a retry loads", async () => {
  assert.equal(DRAFT_LOAD_TIMEOUT_MS, 20_000, "the limit is the documented 20 seconds");
  const draft = { base: {}, revision: 1, siteId: "site-1" };
  await withFetch(hangingFetch, async () => {
    const state = await loadDraft("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(30));
    assert.deepEqual(state, { status: "failed", failure: { kind: "timeout" } });
    assert.equal(loadFailureRetryable({ kind: "timeout" }), true, "the failure screen offers «Δοκιμή ξανά»");
  });
  const answering: typeof fetch = async () => new Response(JSON.stringify(draft), { headers: { "content-type": "application/json" } });
  await withFetch(answering, async () => {
    const retried = await loadDraft("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(1000));
    assert.equal(retried.status, "loaded");
  });
});

test("a body that stalls after the headers also ends in the timeout failure", async () => {
  const stalledBody: typeof fetch = async (_input, init) => {
    const body = new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener("abort", () => controller.error(new DOMException("aborted", "AbortError")), { once: true });
      },
    });
    return new Response(body, { headers: { "content-type": "application/json" } });
  };
  await withFetch(stalledBody, async () => {
    const state = await loadDraft("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(30));
    assert.deepEqual(state, { status: "failed", failure: { kind: "timeout" } });
  });
});

test("a connection that is refused is «unavailable», not a timeout", async () => {
  const refused: typeof fetch = async () => {
    throw new TypeError("fetch failed");
  };
  await withFetch(refused, async () => {
    const state = await loadDraft("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(1000));
    assert.deepEqual(state, { status: "failed", failure: { kind: "unavailable" } });
  });
});

test("the editor's script that never arrives ends the load in the timeout failure, a script that arrived loads it", async () => {
  const draft = { base: {}, revision: 1, siteId: "site-1" };
  const answering: typeof fetch = async () => new Response(JSON.stringify(draft), { headers: { "content-type": "application/json" } });
  await withFetch(answering, async () => {
    const neverArrives = new Promise<boolean>(() => undefined);
    const state = await loadDraftWithShell("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(50), neverArrives);
    assert.deepEqual(state, { status: "failed", failure: { kind: "timeout" } });
    const arrived = await loadDraftWithShell("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(1000), Promise.resolve(true));
    assert.equal(arrived.status, "loaded");
    const broken = await loadDraftWithShell("/restoria/sites/dr-a/api/draft", AbortSignal.timeout(1000), Promise.resolve(false));
    assert.deepEqual(broken, { status: "failed", failure: { kind: "unavailable" } }, "a script that failed to download is not a timeout");
  });
});

test("the editor is rendered from its imported module, never through next/dynamic or Suspense (a fallback render made React hold the reveal 300 ms)", () => {
  const source = readFileSync(join(process.cwd(), "src", "app", "admin", "AdminApp.tsx"), "utf8");
  assert.equal(source.includes('from "next/dynamic"'), false);
  assert.equal(source.includes("<Suspense"), false);
  assert.equal(source.includes('import("./editor-shell")'), true, "the editor is still its own chunk");
});

test("EDITOR2-04: a local request that is never answered ends with the timeout sentence; a refused one with the unavailable sentence", async () => {
  const limit = new AbortController();
  let askedMs = 0;
  // A server that accepts the request and never answers: the promise settles only when the signal aborts.
  const hangs: typeof fetch = (_url, init) =>
    new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
  const waiting = fetchWithinLimit("/api/media", { method: "POST" }, {
    fetch: hangs,
    timeoutSignal: (ms) => {
      askedMs = ms;
      return limit.signal;
    },
  });
  limit.abort();
  await assert.rejects(waiting, { message: loadFailureMessage({ kind: "timeout" }) });
  assert.equal(askedMs, LOCAL_REQUEST_TIMEOUT_MS, "the same limit as the saves");

  const refused: typeof fetch = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(fetchWithinLimit("/api/history", {}, { fetch: refused, timeoutSignal: () => new AbortController().signal }), {
    message: loadFailureMessage({ kind: "unavailable" }),
  });

  const answer = new Response("{}");
  const answered: typeof fetch = async () => answer;
  assert.equal(await fetchWithinLimit("/api/history", {}, { fetch: answered, timeoutSignal: () => new AbortController().signal }), answer);
});

test("EDITOR2-04: the media upload and the history panel call fetchWithinLimit, never the bare fetch", () => {
  for (const file of ["shell/use-site-media.ts", "history-panel.tsx"]) {
    const source = readFileSync(join(process.cwd(), "src", "app", "admin", file), "utf8");
    assert.match(source, /fetchWithinLimit\(/, `${file} asks within the limit`);
    assert.doesNotMatch(source, /(?<![\w.])fetch\(/, `${file} has no plain fetch( call`);
  }
});
