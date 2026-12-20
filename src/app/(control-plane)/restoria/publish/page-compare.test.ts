import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import type { BrowserSession, HeadlessBrowser, ShowOptions, Viewport } from "../lib/headless-browser";
import { compareOrigins, compareTimeoutMs } from "./page-compare";

/** The page compare of an upgrade over a fake browser: no browser starts and nothing is fetched. */

const BEFORE = "https://site.example";
const AFTER = "http://127.0.0.1:5555";
const NO_PAUSE = async () => undefined;
const PICTURE_NAME = /^[0-9]{3}-(390|1280)-(light|dark)-(before|after)\.png$/;

interface Shown {
  readonly url: string;
  readonly viewport: Viewport;
  readonly options: ShowOptions | undefined;
}

/** A browser whose pages say `textOf(page)`; `loads` decides whether a page comes up at all. */
function fakeBrowser(textOf: (shown: Shown) => string, loads: (shown: Shown) => boolean = () => true) {
  const shown: Shown[] = [];
  const held: { hosts: readonly string[]; shownBefore: number }[] = [];
  const limits: (number | undefined)[] = [];
  let closed = 0;
  let page: Shown | null = null;
  const session: BrowserSession = {
    async show(url, viewport, _selector, options) {
      page = { url, viewport, options };
      shown.push(page);
      return loads(page);
    },
    async screenshot() {
      return new TextEncoder().encode(page?.url ?? "");
    },
    async html() {
      return "";
    },
    async evaluate() {
      return JSON.stringify({ title: "T", lines: [textOf(page as Shown)], elements: [], height: 900 });
    },
    async allowOnly(hosts) {
      held.push({ hosts, shownBefore: shown.length });
    },
    async close() {
      closed += 1;
    },
  };
  const browser: HeadlessBrowser = { executable: "chrome.exe", profileDir: "profile", launch: async (_executable, _profileDir, timeoutMs) => {
    limits.push(timeoutMs);
    return session;
  } };
  return { browser, shown, held, limits, closed: () => closed };
}

function pictureFolder(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "page-compare-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "pictures");
}

const PATHS = ["/el", "/el/about"];

test("two sites that read the same: every view of every page is identical and no picture is taken", async (t) => {
  const fake = fakeBrowser(() => "same");
  const result = await compareOrigins({ before: BEFORE, after: AFTER, paths: PATHS, pictureDir: pictureFolder(t) }, fake.browser, NO_PAUSE);
  assert.deepEqual(result, { views: 8, identical: 8, differences: [], allowed: [], unloaded: [] });
  assert.equal(fake.shown.length, 16);
  assert.deepEqual(fake.shown[0], { url: `${BEFORE}/el`, viewport: { width: 390, height: 844, mobile: true }, options: { colorScheme: "light", reducedMotion: true } });
  assert.deepEqual(fake.shown.at(-1)?.viewport, { width: 1280, height: 900, mobile: false });
  assert.equal(fake.closed(), 1);
});

/** About what a differing view takes: four showings and two full-page pictures. */
const DIFFERING_VIEW_MS = 18_000;

test("a large site whose every view differs stays inside the browser's time limit", () => {
  for (const views of [4, 160, 2000, 20_000]) assert.ok(compareTimeoutMs(views) > views * DIFFERING_VIEW_MS, String(views));
});

test("the browser's time limit grows with the views: 10 minutes and 30 s for each", async (t) => {
  // No view, one page, the measured site of 40 pages, 60 pages and 500 pages.
  assert.deepEqual([0, 4, 160, 240, 2000].map(compareTimeoutMs), [600_000, 720_000, 5_400_000, 7_800_000, 60_600_000]);
  for (const [paths, limit] of [[PATHS, 840_000], [Array.from({ length: 60 }, (_, page) => `/el/${page}`), 7_800_000]] as const) {
    const fake = fakeBrowser(() => "same");
    await compareOrigins({ before: BEFORE, after: AFTER, paths, pictureDir: pictureFolder(t) }, fake.browser, NO_PAUSE);
    assert.deepEqual(fake.limits, [limit]);
  }
});

test("both compares hold the pages to the two sites' own hosts before anything is shown", async (t) => {
  for (const [before, hosts] of [[BEFORE, ["site.example", "127.0.0.1:5555"]], ["http://127.0.0.1:4444", ["127.0.0.1:4444", "127.0.0.1:5555"]]] as const) {
    const fake = fakeBrowser(() => "same");
    await compareOrigins({ before, after: AFTER, paths: ["/el"], pictureDir: pictureFolder(t) }, fake.browser, NO_PAUSE);
    assert.deepEqual(fake.held, [{ hosts, shownBefore: 0 }]);
  }
});

test("one page changed at 390 dark: one difference with both pictures written", async (t) => {
  const changed = (page: Shown) => page.url === `${AFTER}/el/about` && page.viewport.width === 390 && page.options?.colorScheme === "dark";
  const fake = fakeBrowser((page) => (changed(page) ? "new" : "old"));
  const pictureDir = pictureFolder(t);
  const result = await compareOrigins({ before: BEFORE, after: AFTER, paths: PATHS, pictureDir }, fake.browser, NO_PAUSE);
  assert.equal(result.identical, 7);
  const [difference] = result.differences;
  assert.deepEqual([difference.path, difference.width, difference.scheme, difference.lines], ["/el/about", 390, "dark", ["- old", "+ new"]]);
  assert.match(difference.before, PICTURE_NAME);
  assert.match(difference.after, PICTURE_NAME);
  assert.equal(readFileSync(join(pictureDir, difference.before), "utf8"), `${BEFORE}/el/about`);
  assert.equal(readFileSync(join(pictureDir, difference.after), "utf8"), `${AFTER}/el/about`);
});

test("an allowed difference alone is named and is no difference", async (t) => {
  const fake = fakeBrowser((page) => (page.url.startsWith(BEFORE) ? "© 2026" : "© 2027"));
  const result = await compareOrigins({ before: BEFORE, after: AFTER, paths: ["/el"], pictureDir: pictureFolder(t) }, fake.browser, NO_PAUSE);
  assert.deepEqual([result.identical, result.differences, result.allowed], [4, [], ["copyright-year"]]);
});

test("a live before side is asked past its cache; a page that does not load is unloaded and a difference", async (t) => {
  const fake = fakeBrowser(
    () => "same",
    (page) => !(page.url === `${AFTER}/el` && page.viewport.width === 1280),
  );
  const pictureDir = pictureFolder(t);
  const result = await compareOrigins({ before: BEFORE, after: AFTER, paths: ["/el"], pictureDir, cacheBypass: "before" }, fake.browser, NO_PAUSE);
  const beforeAddresses = fake.shown.map((page) => page.url).filter((url) => url.startsWith(BEFORE));
  assert.ok(beforeAddresses.every((url) => /^https:\/\/site\.example\/el\?x=[0-9a-f]{8}$/.test(url)), beforeAddresses.join(" "));
  assert.ok(fake.shown.filter((page) => page.url.startsWith(AFTER)).every((page) => page.url === `${AFTER}/el`));
  assert.deepEqual(result.unloaded, [{ path: "/el", width: 1280, scheme: "light" }, { path: "/el", width: 1280, scheme: "dark" }]);
  assert.deepEqual([result.identical, result.differences.length], [2, 2]);
  assert.ok(existsSync(join(pictureDir, "002-1280-light-after.png")));
});

test("two compares at once each get a browser profile of their own, removed when the run ends, also after an error", async (t) => {
  const profiles = pictureFolder(t);
  const used: string[] = [];
  const runWith = (textOf: () => string) => {
    const fake = fakeBrowser(textOf);
    const browser: HeadlessBrowser = {
      ...fake.browser,
      profileDir: profiles,
      launch: async (executable, profileDir, timeoutMs) => {
        // A real browser makes its profile folder and fills it.
        mkdirSync(join(profileDir, "Default"), { recursive: true });
        used.push(profileDir);
        return fake.browser.launch(executable, profileDir, timeoutMs);
      },
    };
    return compareOrigins({ before: BEFORE, after: AFTER, paths: ["/el"], pictureDir: pictureFolder(t) }, browser, NO_PAUSE);
  };
  await Promise.all([runWith(() => "same"), runWith(() => "same")]);
  await assert.rejects(runWith(() => {
    throw new Error("the browser stopped");
  }), /the browser stopped/);
  assert.equal(new Set(used).size, 3, used.join(" "));
  for (const folder of used) {
    assert.equal(dirname(folder), profiles);
    assert.ok(!existsSync(folder), folder);
  }
});

test("a view that throws still closes the browser", async (t) => {
  const fake = fakeBrowser(() => {
    throw new Error("the browser stopped");
  });
  const pictureDir = pictureFolder(t);
  await assert.rejects(compareOrigins({ before: BEFORE, after: AFTER, paths: PATHS, pictureDir }, fake.browser, NO_PAUSE), /the browser stopped/);
  assert.equal(fake.closed(), 1);
});
