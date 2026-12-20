/**
 * «Ανάγνωση αριθμών» (plan 36): the local editor's on-demand read-out of a doctor's
 * review count and average from the two public pages, for the operator to apply with «Εφαρμογή». Nothing here
 * writes the document: the route answers what it found, and the editor commits it as one undo step.
 *
 * Control plane only (`POST /restoria/sites/<slug>/api/rating-scan`, loopback-guarded like every local route):
 * client builds stash `(control-plane)`, so a deployed `/admin` neither has the button nor this code, and no
 * scraping ever runs from a client's own site.
 *
 * - **DoctorAnytime**: one `GET` of the public profile (10 s). The figures come from the page's JSON-LD
 *   `AggregateRating` (`parseDoctorAnytimeRating`), else from the profile header badge.
 * - **Google**: the Google Maps place page in this computer's Chrome, driven by playwright-core from the npm
 *   cache (`scripts/browser-paths.mjs`, loaded at run time — not a dependency), 20 s, one page, no login, the
 *   browser closed in every case. The figures come from the page's labels (`parseGoogleMapsRating`).
 *
 * Any failure leaves that platform empty with one Greek sentence; the other platform still answers.
 */
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { roundTo, type RatingScanResult, type RatingSourceScan } from "@/lib/rating-sources";
import type { RatingSourceFigures } from "@/lib/schema";
import { browserPaths } from "../../../../../scripts/browser-paths.mjs";
import type { ControlPlaneEnv } from "./access-gate";
import { isRecord } from "./is-record";
import { PLAYWRIGHT_CORE_FETCH } from "./technician-commands";
import { json, MAX_SMALL_BODY_BYTES, readJson } from "./route-guards";
import { logOutboundFailure } from "@/lib/slow-log";
import { ui } from "@/lib/ui-text";

/** How long the DoctorAnytime page may take. */
export const DOCTOR_ANYTIME_TIMEOUT_MS = 10_000;
/** How long the whole Google read may take: start Chrome, open the page, read it. */
export const GOOGLE_TIMEOUT_MS = 20_000;

/** The scale every stored average uses. */
const STARS = 5;

// ---- DoctorAnytime -----------------------------------------------------------------------------------------

/** Every JSON-LD block of a page. DoctorAnytime writes the type as `application/ld&#x2B;json`, so the «+» may be an entity. */
const JSON_LD_BLOCK = /<script[^>]*type\s*=\s*["']?application\/ld(?:\+|&#x2B;|&#43;)json["']?[^>]*>([\s\S]*?)<\/script>/gi;

/**
 * The fallback when a page has no usable JSON-LD — the profile header badge, as DoctorAnytime draws it in 2026:
 * `<span class="grade">…<span>9.9</span></span>` (the 0–10 score) and
 * `<span class="raters qa-expected-number-of-review-comments">154 αξιολογήσεις</span>`.
 */
const BADGE_SCORE = /class="grade"[^>]*>[\s\S]{0,4000}?<span>\s*(\d{1,2}(?:[.,]\d+)?)\s*<\/span>/;
const BADGE_COUNT = /class="[^"]*\bqa-expected-number-of-review-comments\b[^"]*"[^>]*>\s*(\d[\d.,]*)/;
/** DoctorAnytime's own scale (its JSON-LD says `bestRating: "10"`; the badge does not say it). */
const DOCTOR_ANYTIME_SCALE = 10;

/** A count as a page prints it («1.234», «1,234», «154»): its digits. `null` when there are none. */
export function parseCount(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

/** A score as a page prints it («9.9», «4,7»). `null` when it is not a number. */
function parseScore(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const score = Number(value.trim().replace(",", "."));
  return value.trim() !== "" && Number.isFinite(score) ? score : null;
}

/** A score out of `best` and a count as stored figures (0–5, two places), or `null` when either is out of range. */
function toFigures(score: number | null, best: number | null, count: number | null): RatingSourceFigures | null {
  if (score === null || best === null || count === null) return null;
  if (best <= 0 || score < 0 || score > best || !Number.isInteger(count) || count < 0) return null;
  return { count, average: roundTo((score / best) * STARS, 2) };
}

/** The first `AggregateRating` anywhere in a parsed JSON-LD value (an `@graph`, a `Physician`'s `aggregateRating`…). */
function findAggregateRating(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findAggregateRating(item);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(value)) return null;
  if (value["@type"] === "AggregateRating") return value;
  if (isRecord(value.aggregateRating)) return value.aggregateRating;
  for (const child of Object.values(value)) {
    const found = findAggregateRating(child);
    if (found) return found;
  }
  return null;
}

function fromJsonLd(html: string): RatingSourceFigures | null {
  for (const match of html.matchAll(JSON_LD_BLOCK)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[1]);
    } catch {
      continue; // A broken block: try the next one.
    }
    const aggregate = findAggregateRating(parsed);
    if (!aggregate) continue;
    const countValue = aggregate.reviewCount ?? aggregate.ratingCount;
    const count = typeof countValue === "number" ? countValue : parseCount(String(countValue ?? ""));
    // schema.org's default best rating is 5 when a page leaves it out.
    const best = aggregate.bestRating === undefined ? STARS : parseScore(aggregate.bestRating);
    const figures = toFigures(parseScore(aggregate.ratingValue), best, count);
    if (figures) return figures;
  }
  return null;
}

function fromBadge(html: string): RatingSourceFigures | null {
  const score = BADGE_SCORE.exec(html);
  const count = BADGE_COUNT.exec(html);
  if (!score || !count) return null;
  return toFigures(parseScore(score[1]), DOCTOR_ANYTIME_SCALE, parseCount(count[1]));
}

/** A DoctorAnytime profile page's review count and average (0–5): JSON-LD first, then the header badge. */
export function parseDoctorAnytimeRating(html: string): RatingSourceFigures | null {
  return fromJsonLd(html) ?? fromBadge(html);
}

// ---- Google Maps -------------------------------------------------------------------------------------------

/** What the browser reads off a Google Maps place page: every `aria-label` and the visible text of the panel. */
export interface PlacePageReading {
  labels: string[];
  text: string;
}

/** «4.7 stars» / «4,7 αστέρια»: the place's own rating (one decimal; a single review's «5 stars» has none). */
const STARS_LABEL = /^\s*(\d[.,]\d)\s*(?:stars?|αστέρια|αστέρι)\s*$/i;
/** «85,734 reviews» / «85.734 κριτικές»: the place's own count (not «5 stars, 69,154 reviews»). */
const REVIEWS_LABEL = /^\s*(\d[\d.,\s]*?)\s+(?:reviews?|κριτικές|κριτική)\s*$/i;
/** The panel's header text: «4.7» on one line, «(85,734)» on the next. */
const HEADER_TEXT = /(?:^|\n)\s*(\d[.,]\d)\s*\n\s*\((\d[\d.,\s]*)\)/;

/** A Google Maps place page's review count and average, from its labels, else from its header text. */
export function parseGoogleMapsRating(reading: PlacePageReading): RatingSourceFigures | null {
  const starsLabel = reading.labels.map((label) => STARS_LABEL.exec(label)).find(Boolean);
  const reviewsLabel = reading.labels.map((label) => REVIEWS_LABEL.exec(label)).find(Boolean);
  const header = HEADER_TEXT.exec(reading.text);
  const score = parseScore(starsLabel?.[1] ?? header?.[1]);
  const countText = reviewsLabel?.[1] ?? header?.[2];
  const count = countText === undefined ? null : parseCount(countText);
  return toFigures(score, STARS, count);
}

/** Opens one place page and reads it, within `timeoutMs`; the browser is closed whatever happens. */
type PlacePageReader = (url: string, timeoutMs: number) => Promise<PlacePageReading>;

/** A reader, or why there is none on this computer (with the technician's command when the Owner is told to ask for one). */
export type PlacePageReaderLoad = { ok: true; read: PlacePageReader } | { ok: false; message: string; technician?: string };

/** The few playwright-core calls the reader makes (playwright-core is not a dependency, so it has no types here). */
interface PlaywrightCore {
  chromium: {
    launch(options: { executablePath: string; headless: boolean; args: string[]; timeout: number }): Promise<Browser>;
  };
}
interface Browser {
  newContext(options: { locale: string }): Promise<{ newPage(): Promise<Page> }>;
  close(): Promise<void>;
}
interface Page {
  goto(url: string, options: { waitUntil: "domcontentloaded"; timeout: number }): Promise<unknown>;
  url(): string;
  getByRole(role: "button", options: { name: RegExp }): { first(): { click(options: { timeout: number }): Promise<void> } };
  evaluate(expression: string): Promise<unknown>;
}

/** Google's cookie question: «Απόρριψη όλων» — only what the page needs to show. */
const REJECT_ALL = /^(Απόρριψη όλων|Reject all)$/;
/**
 * Chrome opens as a normal window placed off-screen: a headless Chrome gets Google's «limited view» of Maps,
 * which shows the average but not the count. It is closed as soon as the page is read.
 */
const WINDOW_ARGS = ["--window-position=-32000,-32000", "--window-size=1280,900"];
/** How often the page is asked whether the figures are there yet. */
const POLL_MS = 250;
/** The part of the time limit kept for the last read. */
const READ_MARGIN_MS = 3_000;
/**
 * Browser-side code as strings, so no bundler rewrites what Chrome runs. Ready = the panel shows the place's own
 * count, by the parser's very patterns: a label («128 reviews», not a nearby place's «5.0 stars 21 Reviews») or
 * its header («4.6» then «(128)»). Google draws one or the other.
 */
const PAGE_READY = `(function () {
  var main = document.querySelector('[role="main"]') || document.body;
  if (new RegExp(${JSON.stringify(HEADER_TEXT.source)}).test(main.innerText)) return true;
  var label = new RegExp(${JSON.stringify(REVIEWS_LABEL.source)}, "i");
  return Array.from(document.querySelectorAll("[aria-label]")).some(function (e) { return label.test(e.getAttribute("aria-label") || ""); });
})()`;
const READ_PAGE =
  "({ labels: Array.from(document.querySelectorAll('[aria-label]')).map(function (e) { return e.getAttribute('aria-label') || ''; }), text: (document.querySelector('[role=\"main\"]') || document.body).innerText })";

/** `url` with Google's interface language set to English, so the labels read the same on every computer. */
export function inEnglish(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("hl", "en");
  return parsed.toString();
}

/** Asks the page whether it is ready until it is or `deadline` passes; a page that is navigating answers on a later try. */
async function waitUntilReady(page: Page, deadline: number): Promise<void> {
  while (Date.now() < deadline) {
    try {
      if (await page.evaluate(PAGE_READY)) return;
    } catch {
      // The consent page is handing over to Maps: the next question goes to the new page.
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

/** Close `browser` without waiting for it, and without a failure of its own. */
function closeQuietly(browser: Browser): void {
  void browser.close().catch(() => undefined);
}

/** The Chrome reader (exported for its test, which passes a stand-in for playwright-core). */
export function chromeReader(playwright: PlaywrightCore, chromePath: string): PlacePageReader {
  return async (url, timeoutMs) => {
    const deadline = Date.now() + timeoutMs;
    const left = () => Math.max(1, deadline - Date.now());
    const browser = await playwright.chromium.launch({ executablePath: chromePath, headless: false, args: WINDOW_ARGS, timeout: left() });
    // Some page calls have no time limit of their own: a page that stops answering would keep the off-screen
    // Chrome open after the caller gave up. Closing it at the deadline makes that call fail and ends the read.
    const closeAtDeadline = setTimeout(() => closeQuietly(browser), left());
    closeAtDeadline.unref();
    try {
      const context = await browser.newContext({ locale: "en-US" });
      const page = await context.newPage();
      await page.goto(inEnglish(url), { waitUntil: "domcontentloaded", timeout: left() });
      if (new URL(page.url()).hostname.startsWith("consent.")) {
        await page.getByRole("button", { name: REJECT_ALL }).first().click({ timeout: left() });
      }
      // A slow page is still read at the end, so it says why it has no figures instead of timing out.
      await waitUntilReady(page, deadline - READ_MARGIN_MS);
      const reading = await page.evaluate(READ_PAGE);
      if (!isRecord(reading) || !Array.isArray(reading.labels) || typeof reading.text !== "string") return { labels: [], text: "" };
      return { labels: reading.labels.filter((label): label is string => typeof label === "string"), text: reading.text };
    } finally {
      // Closed in every case, without making the operator wait for Chrome to wind down.
      clearTimeout(closeAtDeadline);
      closeQuietly(browser);
    }
  };
}

/** What the Owner can do when Chrome is missing: press the button again, or type the figures (UXF2-B8-B, B8-09). */
const NO_CHROME_SENTENCE =
  "Η ανάγνωση από το Google χρειάζεται τον Google Chrome, που δεν βρέθηκε σε αυτόν τον υπολογιστή. Εγκαταστήστε τον και πατήστε ξανά «Ανάγνωση αριθμών», ή γράψτε τη βαθμολογία και τον αριθμό κριτικών με το χέρι.";
/**
 * The reader's own program is missing (a broken install): the Owner types the figures and asks the technician; no
 * program name here, the command travels as `technician` (`PLAYWRIGHT_CORE_FETCH`, shown in «Για τον τεχνικό σας»).
 */
const NO_READER_PROGRAM_SENTENCE =
  "Λείπει ένα πρόγραμμα του επεξεργαστή για την ανάγνωση από το Google. Γράψτε τη βαθμολογία και τον αριθμό κριτικών με το χέρι και ζητήστε από τον τεχνικό σας να το εγκαταστήσει.";

/** The Chrome reader of this computer, or the Greek sentence saying what is missing. */
export function loadPlacePageReader(env: ControlPlaneEnv = process.env): PlacePageReaderLoad {
  const { playwrightCore, chromePath } = browserPaths(env);
  if (!existsSync(chromePath)) {
    return { ok: false, message: ui(NO_CHROME_SENTENCE) };
  }
  try {
    // Not `import.meta.url`: a bundler would try to resolve a path it cannot know.
    const loadModule = createRequire(join(process.cwd(), "package.json"));
    return { ok: true, read: chromeReader(loadModule(playwrightCore) as PlaywrightCore, chromePath) };
  } catch {
    return { ok: false, message: ui(NO_READER_PROGRAM_SENTENCE), technician: PLAYWRIGHT_CORE_FETCH };
  }
}

// ---- The read-out ------------------------------------------------------------------------------------------

/** What the route needs from outside, so a test can stand in for the network and the browser. */
interface RatingScanDeps {
  fetch: typeof fetch;
  loadReader: () => PlacePageReaderLoad;
}

function failure(message: string, technician?: string): RatingSourceScan {
  return technician ? { ok: false, message, technician } : { ok: false, message };
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError" || /timeout/i.test(error.message));
}

/** One `GET` of the DoctorAnytime profile, parsed. */
export async function readDoctorAnytime(url: string | null, fetchImpl: typeof fetch): Promise<RatingSourceScan> {
  if (!url) return failure(ui("Δεν έχει οριστεί σύνδεσμος DoctorAnytime στην ομάδα «Διαδίκτυο»."));
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(DOCTOR_ANYTIME_TIMEOUT_MS), redirect: "follow" });
    if (!response.ok) return failure(ui("Το DoctorAnytime απάντησε με σφάλμα {status}· δοκιμάστε ξανά αργότερα.", { status: response.status }));
    const figures = parseDoctorAnytimeRating(await response.text());
    if (!figures) return failure(ui("Η σελίδα του DoctorAnytime δεν έδειξε βαθμολογία· ελέγξτε ότι ο σύνδεσμος οδηγεί στο προφίλ του ιατρού."));
    return { ok: true, figures };
  } catch (error) {
    logOutboundFailure("doctoranytime", error);
    if (isTimeout(error)) return failure(ui("Το DoctorAnytime δεν απάντησε μέσα σε 10 δευτερόλεπτα· δοκιμάστε ξανά."));
    return failure(ui("Δεν ήταν δυνατή η πρόσβαση στο DoctorAnytime· ελέγξτε την πρόσβαση στο internet."));
  }
}

/** Rejects with a `TimeoutError` when `promise` takes longer than `ms`. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** The Google Maps place page, read in Chrome and parsed. */
export async function readGoogle(url: string | null, loadReader: () => PlacePageReaderLoad): Promise<RatingSourceScan> {
  if (!url) return failure(ui("Δεν έχει οριστεί σύνδεσμος Google Maps στην ομάδα «Διαδίκτυο»."));
  const reader = loadReader();
  if (!reader.ok) return failure(reader.message, reader.technician);
  try {
    const reading = await withTimeout(reader.read(url, GOOGLE_TIMEOUT_MS), GOOGLE_TIMEOUT_MS);
    const figures = parseGoogleMapsRating(reading);
    if (!figures) {
      return failure(ui("Η σελίδα του Google Maps δεν έδειξε αριθμό κριτικών· δοκιμάστε ξανά σε λίγο και ελέγξτε ότι ο σύνδεσμος οδηγεί στο ίδιο το ιατρείο."));
    }
    return { ok: true, figures };
  } catch (error) {
    if (isTimeout(error)) return failure(ui("Το Google Maps δεν απάντησε μέσα σε 20 δευτερόλεπτα· δοκιμάστε ξανά."));
    return failure(ui("Ο Chrome δεν μπόρεσε να ανοίξει τη σελίδα του Google Maps· δοκιμάστε ξανά."));
  }
}

/** The public pages the read-out may open: DoctorAnytime profiles and Google Maps places. Anything else is refused. */
const DOCTOR_ANYTIME_HOST = /(^|\.)doctoranytime\.gr$/i;
const GOOGLE_HOSTS = new Set(["google.com", "www.google.com", "maps.google.com", "google.gr", "www.google.gr", "maps.google.gr"]);
const GOOGLE_SHORT_HOST = "maps.app.goo.gl";

/** `value` as an `https:` URL that `allowed` accepts, `null` when it is empty; `undefined` when it is refused. */
function allowedUrl(value: unknown, allowed: (url: URL) => boolean): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  return url.protocol === "https:" && allowed(url) ? url.toString() : undefined;
}

function isDoctorAnytimeUrl(url: URL): boolean {
  return DOCTOR_ANYTIME_HOST.test(url.hostname);
}

export function isGoogleMapsUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host === GOOGLE_SHORT_HOST) return true;
  return GOOGLE_HOSTS.has(host) && (host.startsWith("maps.") || url.pathname.startsWith("/maps"));
}

/** The request body `{ doctorAnytimeUrl, googleMapsUrl }`, each a URL of its platform or empty. */
export function parseScanRequest(body: unknown): { doctorAnytimeUrl: string | null; googleMapsUrl: string | null } | null {
  if (!isRecord(body)) return null;
  const doctorAnytimeUrl = allowedUrl(body.doctorAnytimeUrl, isDoctorAnytimeUrl);
  const googleMapsUrl = allowedUrl(body.googleMapsUrl, isGoogleMapsUrl);
  if (doctorAnytimeUrl === undefined || googleMapsUrl === undefined) return null;
  return { doctorAnytimeUrl, googleMapsUrl };
}

/**
 * The answer of `POST <base>/api/rating-scan`, once the route's write guard passed: both platforms read side by
 * side, `{ ok: true, doctorAnytime, google }` (`RatingScanResult`). A body naming any other site is 400
 * `invalid_request` and opens nothing.
 */
export async function ratingScanResponse(request: Request, deps: RatingScanDeps): Promise<Response> {
  const read = await readJson(request, MAX_SMALL_BODY_BYTES);
  if (!read.ok) return read.response;
  const urls = parseScanRequest(read.body);
  if (!urls) return json({ error: "invalid_request" }, 400);
  const [doctorAnytime, google] = await Promise.all([
    readDoctorAnytime(urls.doctorAnytimeUrl, deps.fetch),
    readGoogle(urls.googleMapsUrl, deps.loadReader),
  ]);
  const result: RatingScanResult = { doctorAnytime, google };
  return json({ ok: true, ...result });
}
