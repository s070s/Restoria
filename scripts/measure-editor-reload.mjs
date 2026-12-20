#!/usr/bin/env node
/**
 * Measures what a browser refresh (F5) of the local editor costs (task RS-EDITOR-RELOAD-SPEED, step 1). It changes no
 * product code; it drives the real editor in system Chrome through `playwright-core` (like scripts/e2e-editor.mjs),
 * against an editor server **the operator starts first** (`npm run editor`, the production build), ideally on its own
 * data folders (see the e2e's header: RESTORIA_SITES_DIR / REPOS_DIR / DATA_DIR / SECRETS_FILE).
 *
 *   node ~/.claude/scripts/heavy.mjs -- node scripts/measure-editor-reload.mjs
 *
 * Two sites are made through the sites API and removed at the end (every folder is `e2e-m…-<stamp>`, so nothing
 * else is touched; `--keep-sites` leaves them):
 *   - «doctor example»: the doctor example as «Νέος ιστότοπος» makes it.
 *   - «owner-sized»: the Doctor's own document (DRK_PATH, default ../dr-deigmatias; read only, never written) saved over
 *     a copy of the example, with its raster pictures uploaded and 22 manual saves, so the history is as long as a
 *     site in use. Without that folder it falls back to the trimmed fixture (src/lib/test-fixtures/dr-deigmatias) and
 *     the example's pictures, and says so.
 *
 * Per site: one first open, then `--reloads` (default 5) browser reloads (`page.reload()`, as F5), then one traced
 * reload (Chrome trace of script compile/evaluate; tracing slows a reload, so it is kept out of the medians), then
 * `--reloads` reloads of the preview frame alone (`location.reload()` of the iframe) to price a preview-only reload.
 * Per reload it records:
 *   - the document: TTFB (`responseStart`), server time (`responseStart - requestStart`), last byte, DOMContentLoaded, load;
 *   - hydration end ≈ the moment the draft request starts (its effect runs right after hydration);
 *   - «usable» = the toolbar's «Ενότητες» button exists and enabled, a click on it (made by the page itself as soon as
 *     the button exists) has drawn the outline's rows; both times are on the page's clock, from navigation start;
 *   - the preview iframe: first paint / first contentful paint, `[data-section-index]` shown (the site's content), its
 *     load event, its font and media requests;
 *   - every request on the load path with its start, TTFB and duration (Resource Timing), the JS bytes (decoded and
 *     on the wire, Chrome DevTools Protocol) and the biggest chunks, the main thread's script / task / layout / style
 *     time (CDP Performance) and long tasks.
 * Medians of the reloads and the raw numbers go to <MEASURE_OUT or %USERPROFILE%\restoria-work\measure>\reload-<stamp>.json
 * (pass `--out <folder>` to change it); a short table goes to stdout.
 *
 * Flags: `--language el|en` (set the editor's interface language for the run, put back after; default: as stored), `--reloads <n>` (default 5), `--keep-sites`, `--headed`, `--out <folder>`, `--no-trace`, `--no-profile`.
 * Also per site: `--reloads` reloads with the browser cache off (Ctrl+Shift+R) and one CPU-profiled reload.
 * Environment: BASE_URL (default http://127.0.0.1:3200), PLAYWRIGHT_CORE, CHROME_PATH, DRK_PATH, E2E_SITES_DIR (default
 * RESTORIA_SITES_DIR; the trash entries of this run's sites are removed from its `.trash`). TEMP and TMP should be a
 * folder outside the antivirus's reach (the e2e's header says why).
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { browserPaths, installedBrowser } from "./browser-paths.mjs";
import { isOwnSlug, runStamp, testSlug, trashEntrySlug } from "./e2e-editor.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_BASE_URL = "http://127.0.0.1:3200";
const DEFAULT_OUT_DIR = join(homedir(), "restoria-work", "measure");
const DRK_FIXTURE = join(REPO_ROOT, "src", "lib", "test-fixtures", "dr-deigmatias", "content.json");

const DESKTOP = { width: 1440, height: 900 };
const READY_TIMEOUT_MS = 60_000;
/** After the network went quiet, wait this long for a late request (a timer's fetch) before reading the numbers. */
const SETTLE_MS = 1_500;
const HISTORY_SAVES = 22;
const PREVIEW_PATH_PART = "/admin/preview";
const MEDIA_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

// --- Pure helpers ---------------------------------------------------------------------------------------------

export function median(values) {
  const numbers = values.filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  if (numbers.length === 0) return null;
  const middle = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2;
}

const round = (value) => (typeof value === "number" ? Math.round(value * 10) / 10 : value);

/** A request URL without the origin, the site's folder name and the query: `/restoria/sites/<slug>/api/draft`. */
function shortUrl(url, slugs = []) {
  let text;
  try {
    const parsed = new URL(url);
    text = parsed.origin === "null" || parsed.hostname === "127.0.0.1" ? parsed.pathname : `${parsed.hostname}${parsed.pathname}`;
  } catch {
    text = url;
  }
  for (const slug of slugs) text = text.split(slug).join("<site>");
  return text;
}

/** What a request is, from its URL: js, css, font, image, api, document or other. */
export function kindOf(url) {
  const path = shortUrl(url);
  if (/\/api\//.test(path)) return "api";
  if (/\.js$/.test(path)) return "js";
  if (/\.css$/.test(path) || /fonts\.googleapis\.com\/css/.test(path)) return "css";
  if (/\.(woff2?|ttf|otf)$/.test(path) || /fonts\.gstatic\.com/.test(path)) return "font";
  if (/\.(png|jpe?g|webp|gif|svg|avif|ico|mp4|webm)$/.test(path) || /\/media\//.test(path)) return "image";
  return "other";
}

/** `"--reloads 5 --keep-sites"` → options; an unknown flag is an error. */
export function parseArgs(argv) {
  const options = { reloads: 5, keepSites: false, headed: false, trace: true, profile: true, language: null, outDir: process.env.MEASURE_OUT || DEFAULT_OUT_DIR };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--keep-sites") options.keepSites = true;
    else if (arg === "--headed") options.headed = true;
    else if (arg === "--no-trace") options.trace = false;
    else if (arg === "--no-profile") options.profile = false;
    else if (arg === "--language") options.language = argv[++i];
    else if (arg === "--reloads") options.reloads = Number(argv[++i]);
    else if (arg === "--out") options.outDir = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (options.language !== null && options.language !== "el" && options.language !== "en") throw new Error("--language takes el or en");
  if (!Number.isInteger(options.reloads) || options.reloads < 1) throw new Error("--reloads needs a whole number ≥ 1");
  return options;
}

// --- Page side -------------------------------------------------------------------------------------------------

/**
 * Runs in every frame before the page's own scripts: it notes, on the frame's own clock (`performance.now()`, from its
 * navigation start), when the editor's markers appear, and clicks the outline button once as soon as it exists.
 */
function pageProbe() {
  const probe = { timeOrigin: performance.timeOrigin, marks: {}, longTasks: [], lcp: null, stale: false };
  window.__probe = probe;
  const observe = (type, handler) => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(handler)).observe({ type, buffered: true });
    } catch {
      // The browser does not offer this entry type: its numbers stay empty.
    }
  };
  observe("longtask", (entry) => probe.longTasks.push({ start: entry.startTime, duration: entry.duration }));
  observe("largest-contentful-paint", (entry) => {
    probe.lcp = entry.startTime;
  });
  const markers = {
    outlineButton: "[data-outline-button]:not([disabled])",
    settingsButton: "[data-site-settings-button]:not([disabled])",
    pageTabs: "[data-page-slug]",
    sections: "[data-section-index]",
    outlineRows: ".outline-list .outline-select",
  };
  let clicked = false;
  const check = () => {
    for (const [name, selector] of Object.entries(markers)) {
      if (!(name in probe.marks) && document.querySelector(selector)) probe.marks[name] = performance.now();
    }
    const button = document.querySelector(markers.outlineButton);
    if (button && !clicked && button.closest(".editor-toolbar")) {
      clicked = true;
      probe.marks.outlineClick = performance.now();
      button.click();
    }
  };
  new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true });
  document.addEventListener("DOMContentLoaded", check);
}

/** Runs in a frame after it settled: everything the Performance API knows about its load. */
function readPerformance() {
  const [nav] = performance.getEntriesByType("navigation");
  const paints = Object.fromEntries(performance.getEntriesByType("paint").map((entry) => [entry.name, entry.startTime]));
  const probe = window.__probe ?? { marks: {}, longTasks: [], lcp: null };
  return {
    url: location.href,
    timeOrigin: performance.timeOrigin,
    nav: nav
      ? {
          requestStart: nav.requestStart,
          responseStart: nav.responseStart,
          responseEnd: nav.responseEnd,
          domInteractive: nav.domInteractive,
          domContentLoaded: nav.domContentLoadedEventEnd,
          load: nav.loadEventEnd,
          transferSize: nav.transferSize,
          encodedBodySize: nav.encodedBodySize,
          decodedBodySize: nav.decodedBodySize,
          protocol: nav.nextHopProtocol,
        }
      : null,
    paints,
    marks: probe.marks,
    lcp: probe.lcp,
    longTasks: probe.longTasks,
    resources: performance.getEntriesByType("resource").map((entry) => ({
      url: entry.name,
      initiator: entry.initiatorType,
      start: entry.startTime,
      duration: entry.duration,
      requestStart: entry.requestStart,
      responseStart: entry.responseStart,
      responseEnd: entry.responseEnd,
      transferSize: entry.transferSize,
      encodedBodySize: entry.encodedBodySize,
      decodedBodySize: entry.decodedBodySize,
    })),
  };
}

// --- Harness ---------------------------------------------------------------------------------------------------

/** A same-origin fetch from the page itself, so the browser sets `Origin` as the editor does (as the e2e's `api`). */
async function api(page, method, path, body, headers = {}) {
  return page.evaluate(
    async ({ method, path, body, headers }) => {
      const init = { method, headers: { ...headers } };
      if (body !== undefined) {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const response = await fetch(path, init);
      let json = null;
      try {
        json = await response.json();
      } catch {
        json = null;
      }
      return { status: response.status, json };
    },
    { method, path, body, headers },
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readConfig(options) {
  const browser = browserPaths(process.env);
  const chromePath = existsSync(browser.chromePath) ? browser.chromePath : (installedBrowser(process.env, existsSync) ?? browser.chromePath);
  return {
    ...options,
    baseUrl: (process.env.BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, ""),
    playwrightCore: browser.playwrightCore,
    chromePath,
    drkPath: resolve(process.env.DRK_PATH ?? join(REPO_ROOT, "..", "dr-deigmatias")),
    sitesDir: resolve(process.env.E2E_SITES_DIR || process.env.RESTORIA_SITES_DIR || join(REPO_ROOT, "data", "sites")),
  };
}

// --- Seeding -------------------------------------------------------------------------------------------------

async function createExampleSite(page, slug, displayName) {
  const created = await api(page, "POST", "/restoria/api/sites", { slug, displayName, source: { kind: "example", name: "doctor" } });
  assert(created.status === 201 || created.status === 200, `creating ${slug} answered ${created.status} ${JSON.stringify(created.json)}`);
}

function listFiles(dir, base = dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(path, base));
    else files.push(path.slice(base.length + 1).split(sep).join("/"));
  }
  return files;
}

/**
 * Makes the owner-sized site: the example, then the Doctor's own document and pictures (read only) over it, then many
 * saves. Returns what it used, for the report.
 */
async function createOwnerSizedSite(page, slug, displayName, drkPath) {
  await createExampleSite(page, slug, displayName);
  const folder = join(drkPath, "content");
  const haveDoctor = existsSync(join(folder, "content.json"));
  const used = { source: haveDoctor ? `${drkPath} (read only)` : "trimmed fixture src/lib/test-fixtures/dr-deigmatias", uploaded: 0, skipped: [], historySaves: 0 };
  const document = JSON.parse(readFileSync(haveDoctor ? join(folder, "content.json") : DRK_FIXTURE, "utf8"));
  if (haveDoctor) {
    // One file per request: a refused file (a name the example already has: 409) must not stop the others.
    for (const relative of listFiles(join(folder, "media"))) {
      const extension = relative.slice(relative.lastIndexOf(".") + 1).toLowerCase();
      if (!MEDIA_TYPES[extension]) {
        used.skipped.push(`${relative} (type not uploadable)`);
        continue;
      }
      const dataUrl = `data:${MEDIA_TYPES[extension]};base64,${readFileSync(join(folder, "media", relative)).toString("base64")}`;
      const answer = await api(page, "POST", `/restoria/sites/${slug}/api/media`, { files: [{ path: `content/media/${relative}`, dataUrl }] });
      if (answer.status === 200) used.uploaded += 1;
      else used.skipped.push(`${relative} (${answer.status})`);
    }
  }
  const saveAs = async (reason, doc) => {
    const draft = await api(page, "GET", `/restoria/sites/${slug}/api/draft`);
    assert(draft.status === 200, `reading the draft of ${slug} answered ${draft.status}`);
    const ifMatch = `${draft.json.siteId}:${draft.json.revision}`;
    const saved = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=${reason}`, doc, { "If-Match": ifMatch });
    assert(saved.status === 200, `saving ${slug} answered ${saved.status} ${JSON.stringify(saved.json).slice(0, 300)}`);
  };
  await saveAs("manual", document);
  // Each save must differ from the newest snapshot, or none is kept: the brand line grows by one mark per save.
  const brand = document.identity?.brandLine;
  for (let index = 1; index <= HISTORY_SAVES; index++) {
    const next = structuredClone(document);
    if (brand && typeof brand === "object") next.identity.brandLine = { ...brand, el: `${brand.el ?? ""}${".".repeat(index)}` };
    await saveAs("manual", next);
    used.historySaves += 1;
  }
  await saveAs("manual", document);
  const history = await api(page, "GET", `/restoria/sites/${slug}/api/history`);
  used.historyEntries = history.json?.commits?.length ?? null;
  used.pages = document.pages?.length ?? 0;
  used.sections = (document.pages ?? []).reduce((sum, entry) => sum + (entry.sections?.length ?? 0), 0);
  used.documentBytes = JSON.stringify(document).length;
  return used;
}

/** The editor's interface language setting (the data folder's, not the site's): read it, or write it; returns the value before. */
async function setInterfaceLanguage(browser, baseUrl, language) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${baseUrl}/restoria`);
    const before = await api(page, "GET", "/restoria/api/editor-settings");
    assert(before.status === 200, `reading the editor settings answered ${before.status}`);
    if (before.json.uiLanguage !== language) {
      // The API cannot remove a saved setting, so an unsaved one (the default, or a browser's old choice still to be
      // picked up) stays saved after it is put back.
      if (before.json.stored === false) console.warn(`[language] the interface language was not saved yet; after this run it stays saved as ${before.json.uiLanguage}`);
      const saved = await api(page, "POST", "/restoria/api/editor-settings", { uiLanguage: language });
      assert(saved.status === 200, `storing the language answered ${saved.status}`);
    }
    return before.json.uiLanguage;
  } finally {
    await context.close();
  }
}

/** Moves each site to the trash through the API, then removes exactly this run's trash entries from disk. */
async function cleanup(browser, config, slugs, stamp) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${config.baseUrl}/restoria`);
    for (const slug of slugs) {
      const answer = await api(page, "DELETE", `/restoria/api/sites/${slug}`);
      if (answer.status !== 200 && answer.status !== 404) console.warn(`[cleanup] DELETE ${slug} answered ${answer.status}`);
    }
  } catch (error) {
    console.warn(`[cleanup] could not reach the editor: ${error?.message ?? error}`);
  } finally {
    await context.close();
  }
  const trash = join(config.sitesDir, ".trash");
  if (!existsSync(trash)) {
    console.warn(`[cleanup] no .trash in ${config.sitesDir}: remove the trash entries of ${slugs.join(", ")} by hand.`);
    return;
  }
  const trashReal = realpathSync(trash);
  let removed = 0;
  for (const entry of readdirSync(trash)) {
    if (!isOwnSlug(trashEntrySlug(entry), stamp)) continue;
    const path = join(trash, entry);
    const info = lstatSync(path);
    if (!info.isDirectory() || info.isSymbolicLink() || dirname(realpathSync(path)) !== trashReal) continue;
    rmSync(path, { recursive: true });
    removed += 1;
  }
  console.log(`[cleanup] removed ${removed} trash entr${removed === 1 ? "y" : "ies"} from ${config.sitesDir}`);
}

// --- Measuring -------------------------------------------------------------------------------------------------

/** The CDP side: wire sizes and cache hits per URL, and the main thread's cumulative times. */
async function openCdp(context, page) {
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Performance.enable");
  const byRequest = new Map();
  session.on("Network.requestWillBeSent", (event) => byRequest.set(event.requestId, { url: event.request.url, type: event.type, decoded: 0, wire: 0, fromCache: false, status: null }));
  session.on("Network.responseReceived", (event) => {
    const entry = byRequest.get(event.requestId);
    if (!entry) return;
    entry.status = event.response.status;
    entry.fromCache = Boolean(event.response.fromDiskCache || event.response.fromPrefetchCache);
  });
  session.on("Network.requestServedFromCache", (event) => {
    const entry = byRequest.get(event.requestId);
    if (entry) entry.fromCache = true;
  });
  session.on("Network.dataReceived", (event) => {
    const entry = byRequest.get(event.requestId);
    if (entry) entry.decoded += event.dataLength;
  });
  session.on("Network.loadingFinished", (event) => {
    const entry = byRequest.get(event.requestId);
    if (entry) entry.wire = event.encodedDataLength;
  });
  return {
    session,
    setCacheDisabled: (disabled) => session.send("Network.setCacheDisabled", { cacheDisabled: disabled }),
    reset: () => byRequest.clear(),
    requests: () => [...byRequest.values()],
    metrics: async () => Object.fromEntries((await session.send("Performance.getMetrics")).metrics.map((metric) => [metric.name, metric.value])),
  };
}

/** CDP's counters restart with each document, so what is read after a settled reload is that load's own total (in ms). */
function metricTotals(after) {
  const names = ["ScriptDuration", "TaskDuration", "LayoutDuration", "RecalcStyleDuration", "JSHeapUsedSize"];
  return Object.fromEntries(names.map((name) => [name, round(name === "JSHeapUsedSize" ? after[name] : (after[name] ?? 0) * 1000)]));
}

const previewFrameOf = (page) => page.frames().find((frame) => frame.url().includes(PREVIEW_PATH_PART));

/** Waits until the editor is usable and the preview shows the site, then lets the late requests land. */
async function waitSettled(page) {
  await page.waitForFunction(() => window.__probe?.marks.outlineRows !== undefined, undefined, { timeout: READY_TIMEOUT_MS, polling: 50 });
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (!previewFrameOf(page) && Date.now() < deadline) await page.waitForTimeout(25);
  const frame = previewFrameOf(page);
  assert(frame, "the preview frame never appeared");
  await frame.waitForFunction(() => window.__probe?.marks.sections !== undefined, undefined, { timeout: READY_TIMEOUT_MS, polling: 50 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(SETTLE_MS);
}

/** What one reload gives, from the two frames' Performance data and the CDP's wire sizes. */
function summarise(top, preview, wire, metrics, slugs) {
  const wireOf = new Map();
  for (const request of wire) wireOf.set(request.url, request);
  const describe = (entry, offset) => {
    const sizes = wireOf.get(entry.url);
    return {
      url: shortUrl(entry.url, slugs),
      kind: kindOf(entry.url),
      initiator: entry.initiator,
      start: round(entry.start + offset),
      ttfb: round(entry.responseStart - entry.requestStart),
      duration: round(entry.duration),
      end: round(entry.responseEnd + offset),
      wireBytes: sizes ? sizes.wire : entry.transferSize,
      decodedBytes: sizes ? sizes.decoded : entry.decodedBodySize,
      fromCache: sizes ? sizes.fromCache : entry.transferSize === 0,
    };
  };
  const topRequests = top.resources.map((entry) => describe(entry, 0));
  const previewOffset = preview ? preview.timeOrigin - top.timeOrigin : 0;
  const previewRequests = preview ? preview.resources.map((entry) => describe(entry, previewOffset)) : [];
  const jsOf = (list) => list.filter((entry) => entry.kind === "js");
  const sum = (list, key) => list.reduce((total, entry) => total + (entry[key] ?? 0), 0);
  const biggest = (list) => [...list].sort((a, b) => b.decodedBytes - a.decodedBytes).slice(0, 6).map((entry) => ({ url: entry.url, decodedBytes: entry.decodedBytes, wireBytes: entry.wireBytes, start: entry.start, end: entry.end, fromCache: entry.fromCache }));
  const topJs = jsOf(topRequests);
  const previewJs = jsOf(previewRequests);
  const apiRequests = topRequests.filter((entry) => entry.kind === "api" || entry.initiator === "fetch" || entry.initiator === "xmlhttprequest");
  const draft = topRequests.find((entry) => /\/api\/draft$/.test(entry.url));
  const previewMarks = preview?.marks ?? {};
  const previewPaints = preview?.paints ?? {};
  const longTasks = (frame, offset) => (frame ? frame.longTasks.map((task) => ({ start: round(task.start + offset), duration: round(task.duration) })) : []);
  const long = [...longTasks(top, 0), ...longTasks(preview, previewOffset)];
  return {
    document: {
      ttfb: round(top.nav.responseStart),
      serverTime: round(top.nav.responseStart - top.nav.requestStart),
      lastByte: round(top.nav.responseEnd),
      domContentLoaded: round(top.nav.domContentLoaded),
      load: round(top.nav.load),
      htmlBytes: top.nav.decodedBodySize,
      htmlWireBytes: top.nav.encodedBodySize,
      firstContentfulPaint: round(top.paints["first-contentful-paint"]),
    },
    hydrationEndApprox: draft ? draft.start : null,
    draftEnd: draft ? draft.end : null,
    toolbarShown: round(top.marks.outlineButton),
    pageTabsShown: round(top.marks.pageTabs),
    usable: round(top.marks.outlineRows),
    usableClickToRows: top.marks.outlineRows !== undefined && top.marks.outlineClick !== undefined ? round(top.marks.outlineRows - top.marks.outlineClick) : null,
    preview: {
      documentStart: round(previewOffset),
      firstPaint: previewPaints["first-paint"] !== undefined ? round(previewPaints["first-paint"] + previewOffset) : null,
      firstContentfulPaint: previewPaints["first-contentful-paint"] !== undefined ? round(previewPaints["first-contentful-paint"] + previewOffset) : null,
      sectionsShown: previewMarks.sections !== undefined ? round(previewMarks.sections + previewOffset) : null,
      load: preview?.nav ? round(preview.nav.load + previewOffset) : null,
      largestContentfulPaint: preview?.lcp ? round(preview.lcp + previewOffset) : null,
      fontRequests: previewRequests.filter((entry) => entry.kind === "font" || entry.kind === "css").length,
      imageRequests: previewRequests.filter((entry) => entry.kind === "image").length,
      imageDecodedBytes: sum(previewRequests.filter((entry) => entry.kind === "image"), "decodedBytes"),
      imageWireBytes: sum(previewRequests.filter((entry) => entry.kind === "image"), "wireBytes"),
      requestCount: previewRequests.length,
      requests: previewRequests,
    },
    js: {
      topCount: topJs.length,
      topDecodedBytes: sum(topJs, "decodedBytes"),
      topWireBytes: sum(topJs, "wireBytes"),
      previewCount: previewJs.length,
      previewDecodedBytes: sum(previewJs, "decodedBytes"),
      previewWireBytes: sum(previewJs, "wireBytes"),
      topBiggest: biggest(topJs),
      previewBiggest: biggest(previewJs),
    },
    topRequestCount: topRequests.length,
    topRequests: topRequests.sort((a, b) => a.start - b.start),
    api: apiRequests.sort((a, b) => a.start - b.start),
    mainThreadMs: metrics,
    longTasks: { count: long.length, totalMs: round(long.reduce((total, task) => total + task.duration, 0)), tasks: long.sort((a, b) => b.duration - a.duration).slice(0, 8) },
  };
}

async function readFrames(page) {
  const top = await page.evaluate(readPerformance);
  const frame = previewFrameOf(page);
  const preview = frame ? await frame.evaluate(readPerformance) : null;
  return { top, preview };
}

/** One Chrome trace of a reload: the time spent compiling and running each script, by name and by file. */
async function tracedReload(browser, page, slugs) {
  await browser.startTracing(page, { screenshots: false, categories: ["devtools.timeline", "v8", "disabled-by-default-v8.compile", "toplevel", "blink.user_timing", "loading", "rail"] });
  let buffer;
  try {
    await page.reload({ waitUntil: "load" });
    await waitSettled(page);
  } finally {
    buffer = await browser.stopTracing();
  }
  const events = JSON.parse(buffer.toString("utf8")).traceEvents ?? [];
  const byName = new Map();
  const byFile = new Map();
  for (const event of events) {
    if (event.ph !== "X" || typeof event.dur !== "number") continue;
    byName.set(event.name, (byName.get(event.name) ?? 0) + event.dur / 1000);
    const url = event.args?.data?.url ?? event.args?.data?.fileName ?? event.args?.fileName;
    if (!url || !/^(EvaluateScript|v8\.compile|v8\.compileModule|V8\.CompileCode|V8\.CompileModule)$/.test(event.name)) continue;
    const key = `${event.name} ${shortUrl(url, slugs)}`;
    byFile.set(key, (byFile.get(key) ?? 0) + event.dur / 1000);
  }
  const top = (map, count) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, count).map(([name, ms]) => ({ name, ms: round(ms) }));
  return {
    note: "nested events overlap: totals are not additive; the trace slows the reload",
    byEventName: top(byName, 20),
    byScriptFile: top(byFile, 15),
    ...mainThreadTimeline(events, slugs),
  };
}

/**
 * The renderer's main thread from the trace, per 50 ms from the main frame's navigation start: its busy time (top-level
 * tasks), the heaviest events in each slice, and when each request was sent: a gap with no task and a request still open
 * is time spent waiting, not working.
 */
function mainThreadTimeline(events, slugs) {
  const BUCKET_MS = 50;
  const mainThreads = new Set(events.filter((event) => event.ph === "M" && event.name === "thread_name" && event.args?.name === "CrRendererMain").map((event) => `${event.pid}:${event.tid}`));
  const tasks = events.filter((event) => event.ph === "X" && event.name === "ThreadControllerImpl::RunTask" && mainThreads.has(`${event.pid}:${event.tid}`));
  const busyByPid = new Map();
  for (const task of tasks) busyByPid.set(task.pid, (busyByPid.get(task.pid) ?? 0) + task.dur);
  const [pid] = [...busyByPid.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  const starts = events.filter((event) => event.name === "navigationStart" && event.pid === pid && event.args?.data?.isLoadingMainFrame && event.args.data.documentLoaderURL);
  if (pid === undefined || starts.length === 0) return { timeline: [], requests: [] };
  const origin = Math.max(...starts.map((event) => event.ts));
  const mine = events.filter((event) => event.pid === pid && event.ts >= origin);
  const buckets = new Map();
  const bucketOf = (event) => Math.floor((event.ts - origin) / 1000 / BUCKET_MS);
  for (const task of tasks.filter((event) => event.pid === pid && event.ts >= origin)) {
    const entry = buckets.get(bucketOf(task)) ?? { busyUs: 0, names: new Map() };
    entry.busyUs += task.dur;
    buckets.set(bucketOf(task), entry);
  }
  for (const event of mine) {
    if (event.ph !== "X" || event.name === "ThreadControllerImpl::RunTask" || event.dur < 2000) continue;
    const entry = buckets.get(bucketOf(event));
    if (!entry) continue;
    const url = event.args?.data?.url ?? event.args?.data?.functionName ?? "";
    const key = url ? `${event.name} ${shortUrl(url, slugs).slice(-48)}` : event.name;
    entry.names.set(key, Math.max(entry.names.get(key) ?? 0, event.dur));
  }
  const timeline = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([bucket, entry]) => ({
    fromMs: bucket * BUCKET_MS,
    busyMs: round(entry.busyUs / 1000),
    longest: [...entry.names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, us]) => `${name} ${round(us / 1000)}ms`),
  }));
  const requests = mine
    .filter((event) => event.name === "ResourceSendRequest" && !/\.js(\?|$)/.test(event.args?.data?.url ?? ""))
    .map((event) => ({ atMs: round((event.ts - origin) / 1000), url: shortUrl(event.args?.data?.url ?? "", slugs).slice(-70) }));
  const timers = mine
    .filter((event) => ["TimerInstall", "TimerFire", "FireIdleCallback", "FireAnimationFrame"].includes(event.name))
    .map((event) => ({ atMs: round((event.ts - origin) / 1000), name: event.name, timeout: event.args?.data?.timeout }))
    .slice(0, 60);
  return { timeline, requests, timers };
}

/**
 * A CPU profile of one reload (CDP Profiler, sampling every 200 µs, main thread of both frames): the busy time by script
 * file and by function, and per 50 ms of the load the busy time and the heaviest file, so «where do the first 400 ms go» has an answer.
 */
async function profiledReload(wire, page, slugs) {
  const { session } = wire;
  const BUCKET_MS = 50;
  await session.send("Profiler.enable");
  await session.send("Profiler.setSamplingInterval", { interval: 200 });
  await session.send("Profiler.start");
  const startedAt = Date.now();
  let profile;
  try {
    await page.reload({ waitUntil: "load" });
    await waitSettled(page);
  } finally {
    ({ profile } = await session.send("Profiler.stop"));
    await session.send("Profiler.disable");
  }
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const byFile = new Map();
  const byFunction = new Map();
  const buckets = new Map();
  let elapsedUs = 0;
  let idleUs = 0;
  profile.samples.forEach((id, index) => {
    const delta = profile.timeDeltas[index] ?? 0;
    elapsedUs += delta;
    const frame = nodes.get(id).callFrame;
    if (frame.functionName === "(idle)") {
      idleUs += delta;
      return;
    }
    const file = frame.url ? shortUrl(frame.url, slugs) : frame.functionName;
    byFile.set(file, (byFile.get(file) ?? 0) + delta);
    const fn = `${frame.functionName || "(anonymous)"} ${file}:${frame.lineNumber + 1}`;
    byFunction.set(fn, (byFunction.get(fn) ?? 0) + delta);
    const bucket = Math.floor(elapsedUs / 1000 / BUCKET_MS);
    const entry = buckets.get(bucket) ?? { busyUs: 0, files: new Map() };
    entry.busyUs += delta;
    entry.files.set(file, (entry.files.get(file) ?? 0) + delta);
    buckets.set(bucket, entry);
  });
  const top = (map, count) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, count).map(([name, us]) => ({ name, ms: round(us / 1000) }));
  return {
    note: "sampling profile of the whole reload (profiler start to settled); time is the sampled thread's busy time, idle excluded",
    wallMs: round((Date.now() - startedAt)),
    sampledMs: round(elapsedUs / 1000),
    idleMs: round(idleUs / 1000),
    byFile: top(byFile, 15),
    byFunction: top(byFunction, 20),
    timeline: [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([bucket, entry]) => ({ fromMs: bucket * BUCKET_MS, busyMs: round(entry.busyUs / 1000), heaviest: top(entry.files, 2) })),
  };
}

/** Reloads the preview frame alone and times it until the site's content shows again (its own clock). */
async function previewOnlyReload(page, slugs, wireProbe) {
  const frame = previewFrameOf(page);
  // Before the reload starts, so none of its first requests are wiped.
  wireProbe.reset();
  await frame.evaluate(() => {
    if (window.__probe) window.__probe.stale = true;
    location.reload();
  });
  await frame.waitForFunction(() => window.__probe && !window.__probe.stale && window.__probe.marks.sections !== undefined, undefined, { timeout: READY_TIMEOUT_MS, polling: 25 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(SETTLE_MS);
  const data = await previewFrameOf(page).evaluate(readPerformance);
  const wireOf = new Map(wireProbe.requests().map((request) => [request.url, request]));
  const requests = data.resources.map((entry) => ({
    url: shortUrl(entry.url, slugs),
    kind: kindOf(entry.url),
    start: round(entry.start),
    end: round(entry.responseEnd),
    wireBytes: wireOf.get(entry.url)?.wire ?? entry.transferSize,
    decodedBytes: wireOf.get(entry.url)?.decoded ?? entry.decodedBodySize,
  }));
  return {
    sectionsShown: round(data.marks.sections),
    firstPaint: round(data.paints["first-paint"]),
    firstContentfulPaint: round(data.paints["first-contentful-paint"]),
    documentTtfb: round(data.nav.responseStart),
    load: round(data.nav.load),
    jsDecodedBytes: requests.filter((entry) => entry.kind === "js").reduce((total, entry) => total + entry.decodedBytes, 0),
    jsWireBytes: requests.filter((entry) => entry.kind === "js").reduce((total, entry) => total + entry.wireBytes, 0),
    requestCount: requests.length,
    requests,
  };
}

/** The server's share, alone: each load-path API route fetched in turn from the page, no other work running. */
async function isolatedApiTimes(page, slug, apiShortUrls, repeats) {
  const results = {};
  for (const short of apiShortUrls) {
    const path = short.split("<site>").join(slug);
    const times = [];
    for (let index = 0; index < repeats; index++) {
      const duration = await page.evaluate(async (target) => {
        const started = performance.now();
        const response = await fetch(target, { cache: "no-store" });
        await response.arrayBuffer();
        return performance.now() - started;
      }, path);
      times.push(duration);
    }
    results[short] = { medianMs: round(median(times)), rawMs: times.map(round) };
  }
  return results;
}

/** The median of every number found at the same place in each reload's summary. */
function medianOf(reloads, pick) {
  return round(median(reloads.map(pick)));
}

function medianSummary(reloads) {
  const pickers = {
    "document TTFB": (r) => r.document.ttfb,
    "document server time": (r) => r.document.serverTime,
    "document last byte": (r) => r.document.lastByte,
    "document first contentful paint": (r) => r.document.firstContentfulPaint,
    "hydration end (draft request starts)": (r) => r.hydrationEndApprox,
    "draft response end": (r) => r.draftEnd,
    "toolbar shown": (r) => r.toolbarShown,
    "editor usable (outline rows drawn after click)": (r) => r.usable,
    "usable: click to rows": (r) => r.usableClickToRows,
    "preview first paint": (r) => r.preview.firstPaint,
    "preview first contentful paint": (r) => r.preview.firstContentfulPaint,
    "preview shows the site (first section)": (r) => r.preview.sectionsShown,
    "preview load event": (r) => r.preview.load,
    "page load event": (r) => r.document.load,
    "JS top: decoded KB": (r) => r.js.topDecodedBytes / 1024,
    "JS top: wire KB": (r) => r.js.topWireBytes / 1024,
    "JS top: files": (r) => r.js.topCount,
    "JS preview: decoded KB": (r) => r.js.previewDecodedBytes / 1024,
    "JS preview: wire KB": (r) => r.js.previewWireBytes / 1024,
    "JS preview: files": (r) => r.js.previewCount,
    "preview images: files": (r) => r.preview.imageRequests,
    "preview images: wire KB": (r) => r.preview.imageWireBytes / 1024,
    "preview font/css requests": (r) => r.preview.fontRequests,
    "main thread: script ms (CDP, this load)": (r) => r.mainThreadMs.ScriptDuration,
    "main thread: all tasks ms": (r) => r.mainThreadMs.TaskDuration,
    "main thread: layout ms": (r) => r.mainThreadMs.LayoutDuration,
    "main thread: style recalc ms": (r) => r.mainThreadMs.RecalcStyleDuration,
    "long tasks: total ms": (r) => r.longTasks.totalMs,
  };
  return Object.fromEntries(Object.entries(pickers).map(([name, pick]) => [name, medianOf(reloads, pick)]));
}

/** Median start/duration per API route over the reloads. */
function medianApi(reloads) {
  const names = new Set(reloads.flatMap((reload) => reload.api.map((entry) => entry.url)));
  return [...names]
    .map((name) => {
      const entries = reloads.map((reload) => reload.api.find((entry) => entry.url === name)).filter(Boolean);
      return {
        url: name,
        seenIn: entries.length,
        startMs: round(median(entries.map((entry) => entry.start))),
        ttfbMs: round(median(entries.map((entry) => entry.ttfb))),
        durationMs: round(median(entries.map((entry) => entry.duration))),
        endMs: round(median(entries.map((entry) => entry.end))),
        wireBytes: median(entries.map((entry) => entry.wireBytes)),
        decodedBytes: median(entries.map((entry) => entry.decodedBytes)),
      };
    })
    .sort((a, b) => a.startMs - b.startMs);
}

async function measureSite(browser, config, label, slug, slugs) {
  const context = await browser.newContext({ viewport: DESKTOP });
  await context.addInitScript(pageProbe);
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept().catch(() => {}));
  const url = `${config.baseUrl}/restoria/sites/${slug}`;
  const wire = await openCdp(context, page);
  const run = { label, slug };
  try {
    console.log(`[${label}] first open`);
    wire.reset();
    await page.goto(url, { waitUntil: "load" });
    await waitSettled(page);
    run.firstOpen = summarise(...Object.values(await readFrames(page)), wire.requests(), { ScriptDuration: 0, TaskDuration: 0, LayoutDuration: 0, RecalcStyleDuration: 0 }, slugs);

    run.reloads = [];
    for (let index = 1; index <= config.reloads; index++) {
      wire.reset();
      await page.reload({ waitUntil: "load" });
      await waitSettled(page);
      const after = await wire.metrics();
      const { top, preview } = await readFrames(page);
      run.reloads.push(summarise(top, preview, wire.requests(), metricTotals(after), slugs));
      console.log(`[${label}] reload ${index}: usable ${run.reloads.at(-1).usable} ms, preview shows site ${run.reloads.at(-1).preview.sectionsShown} ms`);
    }
    run.median = medianSummary(run.reloads);
    run.medianApi = medianApi(run.reloads);

    // A hard reload (Ctrl+Shift+R, or DevTools with «Disable cache»): every file comes over the wire again.
    await wire.setCacheDisabled(true);
    run.coldReloads = [];
    for (let index = 1; index <= config.reloads; index++) {
      wire.reset();
      await page.reload({ waitUntil: "load" });
      await waitSettled(page);
      const { top, preview } = await readFrames(page);
      run.coldReloads.push(summarise(top, preview, wire.requests(), metricTotals(await wire.metrics()), slugs));
      console.log(`[${label}] cache-off reload ${index}: usable ${run.coldReloads.at(-1).usable} ms, preview shows site ${run.coldReloads.at(-1).preview.sectionsShown} ms`);
    }
    run.coldMedian = medianSummary(run.coldReloads);
    await wire.setCacheDisabled(false);

    if (config.profile) {
      console.log(`[${label}] profiled reload`);
      run.profile = await profiledReload(wire, page, slugs);
    }

    if (config.trace) {
      console.log(`[${label}] traced reload`);
      run.trace = await tracedReload(browser, page, slugs);
    }

    run.previewOnlyReloads = [];
    for (let index = 1; index <= config.reloads; index++) {
      run.previewOnlyReloads.push(await previewOnlyReload(page, slugs, wire));
      console.log(`[${label}] preview-only reload ${index}: site shown ${run.previewOnlyReloads.at(-1).sectionsShown} ms`);
    }
    run.previewOnlyMedian = {
      "site shown": medianOf(run.previewOnlyReloads, (r) => r.sectionsShown),
      "first contentful paint": medianOf(run.previewOnlyReloads, (r) => r.firstContentfulPaint),
      "document TTFB": medianOf(run.previewOnlyReloads, (r) => r.documentTtfb),
      "load event": medianOf(run.previewOnlyReloads, (r) => r.load),
      "JS decoded KB": medianOf(run.previewOnlyReloads, (r) => r.jsDecodedBytes / 1024),
      "requests": medianOf(run.previewOnlyReloads, (r) => r.requestCount),
    };

    const apiRoutes = run.medianApi.filter((entry) => entry.url.includes("/api/")).map((entry) => entry.url);
    run.isolatedApi = await isolatedApiTimes(page, slug, apiRoutes, 5);
  } finally {
    await context.close();
  }
  return run;
}

function printTable(runs) {
  const names = Object.keys(runs[0].median);
  const width = Math.max(...names.map((name) => name.length));
  console.log(`\n${"phase (median ms unless stated)".padEnd(width)}  ${runs.map((run) => run.label.padStart(16)).join("  ")}`);
  for (const name of names) console.log(`${name.padEnd(width)}  ${runs.map((run) => String(run.median[name]).padStart(16)).join("  ")}`);
  console.log(`\n${"cache-off reload (Ctrl+Shift+R), median".padEnd(width)}`);
  for (const name of ["document TTFB", "editor usable (outline rows drawn after click)", "preview shows the site (first section)", "JS top: wire KB", "JS preview: wire KB", "page load event"]) {
    console.log(`${name.padEnd(width)}  ${runs.map((run) => String(run.coldMedian[name]).padStart(16)).join("  ")}`);
  }
  console.log(`\n${"preview-only reload (iframe alone)".padEnd(width)}`);
  for (const name of Object.keys(runs[0].previewOnlyMedian)) {
    console.log(`${name.padEnd(width)}  ${runs.map((run) => String(run.previewOnlyMedian[name]).padStart(16)).join("  ")}`);
  }
  for (const run of runs) {
    console.log(`\nload-path requests, ${run.label} (median start / duration ms, wire KB):`);
    for (const entry of run.medianApi) console.log(`  ${String(entry.startMs).padStart(7)} ${String(entry.durationMs).padStart(7)}  ${String(Math.round((entry.wireBytes ?? 0) / 102.4) / 10).padStart(7)} KB  ${entry.url}`);
  }
}

async function main() {
  const config = readConfig(parseArgs(process.argv.slice(2)));
  assert(existsSync(config.chromePath), `Chrome not found at ${config.chromePath} (set CHROME_PATH)`);
  const playwright = createRequire(import.meta.url)(config.playwrightCore);
  const stamp = runStamp(new Date());
  const slugs = { doctor: testSlug("mdoctor", stamp), owner: testSlug("mowner", stamp) };
  console.log(`Measure editor reload — stamp ${stamp}, ${config.baseUrl}, ${config.reloads} reloads per site`);
  const browser = await playwright.chromium.launch({ executablePath: config.chromePath, headless: !config.headed });
  const created = [];
  const report = { stamp, baseUrl: config.baseUrl, chrome: browser.version(), reloads: config.reloads, language: config.language ?? "as stored", sites: {}, runs: [] };
  let languageBefore = null;
  try {
    // The measured language is the data folder's setting; it is put back at the end.
    if (config.language) languageBefore = await setInterfaceLanguage(browser, config.baseUrl, config.language);
    const seedContext = await browser.newContext();
    const seedPage = await seedContext.newPage();
    try {
      await seedPage.goto(`${config.baseUrl}/restoria`);
      created.push(slugs.doctor);
      await createExampleSite(seedPage, slugs.doctor, `Measure doctor ${stamp}`);
      created.push(slugs.owner);
      report.sites.owner = await createOwnerSizedSite(seedPage, slugs.owner, `Measure owner ${stamp}`, config.drkPath);
      console.log(`Seeded: doctor example; owner-sized from ${report.sites.owner.source} (${report.sites.owner.pages} pages, ${report.sites.owner.sections} sections, ${report.sites.owner.uploaded} pictures uploaded, ${report.sites.owner.historyEntries} history entries)`);
    } finally {
      await seedContext.close();
    }
    const siteSlugs = Object.values(slugs);
    report.runs.push(await measureSite(browser, config, "doctor example", slugs.doctor, siteSlugs));
    report.runs.push(await measureSite(browser, config, "owner-sized", slugs.owner, siteSlugs));
    printTable(report.runs);
  } finally {
    if (languageBefore) await setInterfaceLanguage(browser, config.baseUrl, languageBefore).catch((error) => console.warn(`[language] not put back to ${languageBefore}: ${error?.message ?? error}`));
    try {
      if (!config.keepSites) await cleanup(browser, config, created, stamp);
      else console.log(`[keep] sites left: ${created.join(", ")}`);
    } finally {
      await browser.close();
    }
  }
  mkdirSync(config.outDir, { recursive: true });
  const file = join(config.outDir, `reload-${stamp}.json`);
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\nRaw numbers: ${file}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
