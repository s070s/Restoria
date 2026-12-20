/**
 * The page compare of an engine upgrade: every given path of two origins, at a phone's and a desktop's width, light
 * and dark, read as `PageSignature`s in the installed headless browser. A view that differs is photographed whole on
 * both sides. It only navigates (GET): it clicks and sends nothing. The pages' own requests are held to a GET to the
 * two origins, so their scripts send nothing either and no third party is asked (analytics, embeds).
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { controlPlaneDataDir } from "../lib/db";
import { browserLauncher, findBrowser, PHONE_VIEWPORT, type BrowserSession, type HeadlessBrowser, type Viewport } from "../lib/headless-browser";
import { SIGNATURE_SCRIPT, viewDifference, type PageSignature } from "./page-signature";

const COMPARE_WIDTHS = [390, 1280] as const;
const COMPARE_SCHEMES = ["light", "dark"] as const;

export interface CompareView {
  readonly path: string;
  readonly width: (typeof COMPARE_WIDTHS)[number];
  readonly scheme: (typeof COMPARE_SCHEMES)[number];
}

interface ViewDifference extends CompareView {
  /** The picture's file name inside the compare's picture folder. */
  readonly before: string;
  readonly after: string;
  readonly lines: readonly string[];
}

export interface PageCompareResult {
  readonly views: number;
  readonly identical: number;
  readonly differences: readonly ViewDifference[];
  /** The ids of the allowed differences that were set aside, once each. */
  readonly allowed: readonly string[];
  /** The views where a side did not load; each is among `differences` too. */
  readonly unloaded: readonly CompareView[];
}

interface PageCompareInput {
  /** The origins, without an ending slash. */
  readonly before: string;
  readonly after: string;
  readonly paths: readonly string[];
  readonly pictureDir: string;
  /** The `before` side is a live site: every request asks past its cache. */
  readonly cacheBypass?: "before";
}

/** The compare browser's time limit before any view: its start, and room for a small site's slow pages. */
const COMPARE_BASE_TIMEOUT_MS = 10 * 60_000;
/**
 * Added per view, as if every view differed, which is not known when the browser starts: an identical view took 7.4 s
 * (1179 s for 160 views, RUNBOOK §2j), a differing one is shown four times and photographed whole twice (about 18 s).
 */
const COMPARE_VIEW_TIMEOUT_MS = 30_000;

/** A compare browser that has not finished `views` views by then is stopped. */
export function compareTimeoutMs(views: number): number {
  return COMPARE_BASE_TIMEOUT_MS + views * COMPARE_VIEW_TIMEOUT_MS;
}

/** How long a loaded page is left alone before it is read, so carousels and fonts settle. */
const SETTLE_MS = 1_200;
const DESKTOP_COMPARE_VIEWPORT: Viewport = { width: 1280, height: 900, mobile: false };

/** One side of one view: where it is and how it is shown. */
interface Side {
  readonly address: () => string;
  readonly view: CompareView;
}

function viewsOf(paths: readonly string[]): CompareView[] {
  return paths.flatMap((path) => COMPARE_WIDTHS.flatMap((width) => COMPARE_SCHEMES.map((scheme) => ({ path, width, scheme }))));
}

function addressOf(origin: string, path: string, bypassCache: boolean): string {
  const query = bypassCache ? `?x=${randomUUID().slice(0, 8)}` : "";
  return `${origin}${path}${query}`;
}

/** Shows a side and lets it settle; `false` when it did not load. */
async function showSide(session: BrowserSession, side: Side, pause: Pause): Promise<boolean> {
  const viewport = side.view.width === PHONE_VIEWPORT.width ? { ...PHONE_VIEWPORT } : DESKTOP_COMPARE_VIEWPORT;
  const loaded = await session.show(side.address(), viewport, "body", { colorScheme: side.view.scheme, reducedMotion: true });
  await pause(SETTLE_MS);
  return loaded;
}

async function readSide(session: BrowserSession, side: Side, pause: Pause): Promise<PageSignature | null> {
  if (!(await showSide(session, side, pause))) return null;
  return JSON.parse(String(await session.evaluate(SIGNATURE_SCRIPT))) as PageSignature;
}

async function photograph(session: BrowserSession, side: Side, file: string, pause: Pause): Promise<void> {
  await showSide(session, side, pause);
  writeFileSync(file, await session.screenshot({ fullPage: true }));
}

type Pause = (ms: number) => Promise<unknown>;

/** What one view came to: the lines that differ (`null`: nothing to report) and the allowed differences set aside. */
interface ViewReading {
  readonly lines: readonly string[] | null;
  readonly allowed: readonly string[];
  readonly unloaded: boolean;
}

async function compareView(session: BrowserSession, before: Side, after: Side, pause: Pause): Promise<ViewReading> {
  const old = await readSide(session, before, pause);
  const next = await readSide(session, after, pause);
  if (!old || !next) {
    const lines = [...(old ? [] : ["- the page did not load"]), ...(next ? [] : ["+ the page did not load"])];
    return { lines, allowed: [], unloaded: true };
  }
  const difference = viewDifference(old, next);
  if (!difference) return { lines: null, allowed: [], unloaded: false };
  return { lines: difference.differs ? difference.lines : null, allowed: difference.allowed, unloaded: false };
}

/** Removes a run's browser profile; one the browser has not let go of yet stays behind and never fails the compare. */
function removeProfile(profileDir: string): void {
  try {
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Left behind: no later run uses this folder.
  }
}

/**
 * Every view of every path compared, in a browser with a profile folder of this run's own under `browser.profileDir`:
 * two compares can run at once, and a second Chrome on the same profile closes at once.
 */
export async function compareOrigins(input: PageCompareInput, browser: HeadlessBrowser, pause: Pause = sleep): Promise<PageCompareResult> {
  const profileDir = join(browser.profileDir, randomUUID().slice(0, 8));
  try {
    return await compareWithProfile(input, browser, profileDir, pause);
  } finally {
    removeProfile(profileDir);
  }
}

async function compareWithProfile(input: PageCompareInput, browser: HeadlessBrowser, profileDir: string, pause: Pause): Promise<PageCompareResult> {
  const views = viewsOf(input.paths);
  const differences: ViewDifference[] = [];
  const unloaded: CompareView[] = [];
  const allowed = new Set<string>();
  mkdirSync(input.pictureDir, { recursive: true });
  const session = await browser.launch(browser.executable, profileDir, compareTimeoutMs(views.length));
  try {
    await session.allowOnly([input.before, input.after].map((origin) => new URL(origin).host));
    for (const [index, view] of views.entries()) {
      const before: Side = { address: () => addressOf(input.before, view.path, input.cacheBypass === "before"), view };
      const after: Side = { address: () => addressOf(input.after, view.path, false), view };
      const reading = await compareView(session, before, after, pause);
      for (const id of reading.allowed) allowed.add(id);
      if (reading.unloaded) unloaded.push(view);
      if (!reading.lines) continue;
      const name = `${String(index).padStart(3, "0")}-${view.width}-${view.scheme}`;
      const pictures = { before: `${name}-before.png`, after: `${name}-after.png` };
      await photograph(session, before, join(input.pictureDir, pictures.before), pause);
      await photograph(session, after, join(input.pictureDir, pictures.after), pause);
      differences.push({ ...view, ...pictures, lines: reading.lines });
    }
  } finally {
    await session.close();
  }
  return { views: views.length, identical: views.length - differences.length, differences, allowed: [...allowed], unloaded };
}

/** The browser of a compare, its runs' profiles under the editor's data folder; `null` without Chrome or Edge. */
export function compareBrowser(): HeadlessBrowser | null {
  const executable = findBrowser();
  if (!executable) return null;
  const profileDir = join(controlPlaneDataDir(), "compare", ".browser-profile");
  return { executable, profileDir, launch: browserLauncher(COMPARE_BASE_TIMEOUT_MS) };
}
