#!/usr/bin/env node
/**
 * Browser check of the focus «spotlight» (`theme.sections.focus`, RS-SECTION-LOOK-2, per block since RS-FOCUS-BLOCKS) on a served static export whose site
 * sets the focus (build `out/` with `theme.sections.focus: "fade"`, serve it, then run this against the served pages).
 *
 *   npx tsx scripts/check-section-focus.mjs <baseUrl> [path ...] [--strong] [--dark] [--windows=WxH,...]     (paths default to /el/; e.g. http://127.0.0.1:4195 /el/ /el/gallery/)
 *
 * `--strong` checks a build whose site sets `theme.sections.focusStrength: "strong"` (the bands then carry `data-focus-section="strong"`):
 * the curve below is the strong one. Without it the page must be the soft one.
 *
 * In Chrome, at 375x812, 812x375 (a phone held sideways), 768x1024 and 1280x800, with scroll-driven animations the stylesheet draws the opacity of
 * every BLOCK (`FOCUS_BLOCK_SELECTOR`, section-look.ts: a heading, a paragraph, an image, a card or list item, a carousel, a map...) by its own place:
 * - the visible area is the window below the fixed header (its bottom edge); its middle is clear, and the opacity of every block is the design curve
 *   of its distance from that middle (soft 1 - 0.6 * distance / (half the area); strong 1 - 0.8 * distance / (a third of the area), flat beyond),
 *   within 0.03, at every scroll position of a sweep over the page (the first band's blocks are held at 1 by the load guard for the first quarter of
 *   the area's height of scrolling, so they are judged after it);
 * - at scroll 0 the first band's blocks that start above the middle are at 1 (the load guard lifts only the upper fade), its blocks below the
 *   middle follow the curve, and one of its blocks is faded after scrolling a third of the area;
 * - the top fade mirrors the bottom fade: the same block, its bottom at a distance d above the middle and its top d below it, has the same opacity;
 * - text, headings, photos and buttons follow the same curve (one floor for every kind of block, Owner 2026-11-22);
 * - the block a #hash jump lands on (and what is in it or holds it) is at 1; with `#main-content` (the skip link) as the target the fade still works;
 * - under forced colours and under more contrast (when the installed playwright-core can emulate it) every block is at 1;
 * - a block holding a keyboard focus (a link reached with the keyboard) is at 1 even at the bottom edge;
 * - no block has a scrolling ancestor (a `view()` timeline follows the nearest scroll container, not the page);
 * - the contract: no band has an opacity or a filter, no decorative background layer (the hero's photo, veil, scrim and gradient layers, the clear
 *   backdrop box) nor any ancestor of one is faded, and nothing in the footer is faded or animated by the focus;
 * - the menu is solid: the header's (or the floating pill's) background has alpha 1 and no backdrop filter, at the top of the page and once it is scrolled.
 * Every kind of check has to find something to judge, else the run fails. The «level» of a block is the opacity of the `filter: opacity()` the stylesheet puts on it.
 * Continuity (the visible proof): at each window size, at several scroll positions (every band boundary at 20, 35, 50, 65 and 80 % of the window's
 * height, and the top), the screenshot's pixel column 8 px from the left edge (outside the content) is read across every band boundary +-40 px (fixed
 * elements hidden); two adjacent rows may differ by at most 3/255 in any channel.
 * The page should have a soft alternating band, the focus and a split hero with a background photo (`backdropBehindText: "clear"`).
 * It is not part of `npm run check` (it needs a served build); the exit code is 1 on any failure. `playwright-core` and Chrome are
 * found like `scripts/e2e-editor.mjs` does (`PLAYWRIGHT_CORE`, `CHROME_PATH`, see `scripts/browser-paths.mjs`).
 */
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { browserPaths, installedBrowser } from "./browser-paths.mjs";

const ALL_WINDOWS = [
  { width: 375, height: 812 },
  { width: 812, height: 375 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];
const CONTINUITY_COLUMN = 8;
const CONTINUITY_REACH = 40;
const CONTINUITY_MAX_STEP = 3;
const CONTINUITY_FRACTIONS = [0.2, 0.35, 0.5, 0.65, 0.8];
const MIRROR_SHARES = [1 / 6, 1 / 3, 1 / 2];
const CURVE_TOLERANCE = 0.03;
const FULL = 0.99;
/** The first band's load guard (`FOCUS_LOAD_GUARD_SHARE`): its blocks are judged by the curve after this share of the area's height of scrolling. */
const GUARD_SHARE = 0.25;
const MAX_REPORTED_PER_KIND = 4;

// `--windows=1280x800,375x812` limits the run to some of them (a long page list takes a while).
const windowsArgument = process.argv.find((argument) => argument.startsWith("--windows="));
const WINDOWS = windowsArgument ? ALL_WINDOWS.filter(({ width, height }) => windowsArgument.slice("--windows=".length).split(",").includes(`${width}x${height}`)) : ALL_WINDOWS;
const strong = process.argv.includes("--strong");
// `--dark` runs the browser with the dark colour scheme (the theme's dark tokens); light is the default.
const colorScheme = process.argv.includes("--dark") ? "dark" : "light";
const [baseUrl, ...pathArguments] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const paths = pathArguments.length > 0 ? pathArguments : ["/el/"];
if (!baseUrl) {
  console.error("usage: npx tsx scripts/check-section-focus.mjs <baseUrl> [path ...] [--strong] [--dark] [--windows=WxH,...]");
  process.exit(2);
}
// The design values: the opacity farthest from the middle, and how far from the middle (in areas) it is reached.
const MIN_OPACITY = strong ? 0.2 : 0.4;
const REACH_AREAS = strong ? 1 / 3 : 1 / 2;

const { playwrightCore } = browserPaths(process.env);
const chromePath = installedBrowser(process.env, existsSync);
if (!chromePath) {
  console.error("no Chrome found (set CHROME_PATH)");
  process.exit(2);
}
const { chromium } = createRequire(import.meta.url)(playwrightCore);
// The blocks are the stylesheet's own list: the one source (`section-look.ts` imports through the `@/` alias, so the script runs under `tsx`).
const { FOCUS_BLOCK_SELECTOR } = await import(new URL("../src/lib/section-look.ts", import.meta.url).href);

const failures = [];
const judged = new Map();
const reported = new Map();

/** Records one judgement of `kind` for `scope`; a failed one is listed at the end (the first few of a kind). */
function judge(scope, kind, ok, detail) {
  judged.set(`${scope} ${kind}`, (judged.get(`${scope} ${kind}`) ?? 0) + 1);
  if (ok) return;
  const count = (reported.get(`${scope} ${kind}`) ?? 0) + 1;
  reported.set(`${scope} ${kind}`, count);
  if (count <= MAX_REPORTED_PER_KIND) failures.push(`${scope}: ${kind}: ${detail}`);
}

/** Scrolls to `top` and waits two frames for the scroll-driven animations. */
async function scrollTo(page, top) {
  await page.evaluate(async (target) => {
    // The site's own `scroll-behavior: smooth` would make this a slow glide: jump.
    window.scrollTo({ top: target, behavior: "instant" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, top);
}

/** Scrolls through the page once so every scroll entrance (a block's rise) has played: the timelines measure the layout, not a transform in flight. */
async function settleEntrances(page) {
  await page.evaluate(async () => {
    for (let top = 0; top < document.documentElement.scrollHeight; top += 300) {
      window.scrollTo({ top, behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    window.scrollTo({ top: 0, behavior: "instant" });
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
}

/** The reference geometry in the page: what every block's opacity should be at the current scroll position. */
const PAGE_MEASURE = `
  window.__focusCheck = {
    area() { const header = document.querySelector("header").getBoundingClientRect().bottom; return { header, height: innerHeight - header }; },
    levelOf(block) { const match = /^opacity\\(([\\d.]+)\\)$/.exec(getComputedStyle(block).filter); return match ? Number(match[1]) : 1; },
    wanted(top, bottom, min, reach) {
      const { header, height } = this.area();
      const middle = header + height / 2;
      const visibleTop = Math.max(top, header);
      const visibleBottom = Math.min(bottom, innerHeight);
      let distance = height / 2;
      if (visibleTop < visibleBottom) distance = visibleTop > middle ? visibleTop - middle : visibleBottom < middle ? middle - visibleBottom : 0;
      const curve = 1 - (1 - min) * Math.min(distance / (height * reach), 1);
      return curve;
    },
  };
`;

/** Reads every block: its place, its level and the opacity the design wants there. */
async function readBlocks(page) {
  return page.evaluate(
    ({ selector, min, reach }) => {
      const check = window.__focusCheck;
      return [...document.querySelectorAll(selector)]
        .map((block) => {
          const rect = block.getBoundingClientRect();
          return { tag: block.tagName.toLowerCase(), text: block.textContent.trim().slice(0, 20), top: rect.top, bottom: rect.bottom, first: block.closest("[data-focus-section]").hasAttribute("data-band-first"), level: check.levelOf(block), wanted: check.wanted(rect.top, rect.bottom, min, reach), drawn: rect.height > 0 };
        })
        .filter((block) => block.drawn);
    },
    { selector: FOCUS_BLOCK_SELECTOR, min: MIN_OPACITY, reach: REACH_AREAS },
  );
}

/** Every decorative background layer of the page and the first faded ancestor it has inside its band (null = none is faded), and how many elements carry the fade. */
async function readBackgroundContract(page) {
  return page.evaluate(() => {
    const faded = (element) => getComputedStyle(element).filter !== "none" || Number(getComputedStyle(element).opacity) < 1;
    const layers = [...document.querySelectorAll('[data-focus-section] section > [aria-hidden="true"], [data-focus-section] [data-hero-backdrop], [data-focus-section] [data-hero-backdrop] *, [data-focus-section] section > picture, [data-focus-section] section > img')];
    const problems = [];
    for (const layer of layers) {
      // The layer's own opacity (the veil's inline one) is its design; what must not fade it is everything above it.
      for (let element = layer.parentElement; element && !element.hasAttribute("data-focus-section"); element = element.parentElement) {
        if (faded(element)) problems.push(`${layer.tagName.toLowerCase()}${layer.className ? `.${String(layer.className).split(" ")[0]}` : ""} is faded through ${element.tagName.toLowerCase()}`);
      }
    }
    const bands = [...document.querySelectorAll("[data-focus-section]")];
    for (const band of bands) if (faded(band)) problems.push("a band is faded itself");
    // The footer (and the header) are outside every band: nothing in them is faded or animated by the focus.
    // (A section may hold a `<header>` of its own: only the page's chrome, outside every band, counts.)
    const chrome = [...document.querySelectorAll("footer, footer *, header, header *")].filter((element) => element.closest("[data-focus-section]") === null).filter((element) => /opacity\(/.test(getComputedStyle(element).filter) || element.getAnimations().some((animation) => String(animation.animationName ?? "").startsWith("focus-")));
    for (const element of chrome.slice(0, 3)) problems.push(`${element.tagName.toLowerCase()} in the header or the footer is faded by the focus`);
    return { layers: layers.length, bands: bands.length, footers: document.querySelectorAll("footer").length, problems };
  });
}

/** The blocks that sit inside a scrolling (or clipping-by-scroll) ancestor: their view timeline would follow it, not the page. */
async function readScrollerAncestors(page) {
  return page.evaluate((selector) => {
    const scrolling = (value) => value !== "visible" && value !== "clip";
    const inside = [];
    for (const block of document.querySelectorAll(selector)) {
      for (let element = block.parentElement; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (scrolling(style.overflowX) || scrolling(style.overflowY)) {
          inside.push(`${block.tagName.toLowerCase()} inside ${element.tagName.toLowerCase()}.${String(element.className).split(" ")[0]}`);
          break;
        }
      }
    }
    return { blocks: document.querySelectorAll(selector).length, inside };
  }, FOCUS_BLOCK_SELECTOR);
}

/** The alpha of a computed colour (`rgb()`, `rgba()` or the modern `color(... / a)` form). */
function alphaOf(color) {
  const slash = /\/\s*([\d.]+)(%?)\s*\)\s*$/.exec(color);
  if (slash) return Number(slash[1]) / (slash[2] === "%" ? 100 : 1);
  const comma = /^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/.exec(color);
  return comma ? Number(comma[1]) : 1;
}

/** The menu's surface: the header, or (a floating pill) the first box inside it that paints a background, and its backdrop filter. */
async function readMenuSurface(page) {
  return page.evaluate(() => {
    const header = document.querySelector("header");
    const candidates = [header, ...header.querySelectorAll(":scope > div")];
    const paints = (element) => getComputedStyle(element).backgroundColor !== "rgba(0, 0, 0, 0)" && getComputedStyle(element).backgroundColor !== "transparent";
    const surface = candidates.find(paints) ?? null;
    if (!surface) return null;
    const style = getComputedStyle(surface);
    return { color: style.backgroundColor, backdrop: style.backdropFilter, tag: surface.tagName.toLowerCase() };
  });
}

/** Hides what is fixed to the window (header, bars) so the screenshot shows the page behind it. */
async function hideFixed(page) {
  await page.evaluate(() => {
    for (const element of document.querySelectorAll("body *")) {
      const position = getComputedStyle(element).position;
      if (position === "fixed" || position === "sticky") element.style.visibility = "hidden";
    }
  });
}

/** The pixel column `x` of a PNG as [r, g, b] rows, decoded in a blank page's canvas. */
async function readColumn(analysisPage, png, x) {
  return analysisPage.evaluate(
    async ({ base64, column }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const data = context.getImageData(column, 0, 1, image.height).data;
      return Array.from({ length: image.height }, (_unused, row) => [data[row * 4], data[row * 4 + 1], data[row * 4 + 2]]);
    },
    { base64: png.toString("base64"), column: x },
  );
}

/** The scroll positions for the continuity check: the top, and every boundary between two bands (the last band and the footer included) at each fraction of the window. */
async function continuityScrolls(page, height) {
  return page.evaluate(
    ({ windowHeight, fractions }) => {
      const maxScroll = document.documentElement.scrollHeight - windowHeight;
      const bands = [...document.querySelectorAll("[data-focus-section]")];
      const scrolls = new Set([0]);
      for (const band of bands) {
        const boundary = band.getBoundingClientRect().bottom + window.scrollY;
        for (const fraction of fractions) scrolls.add(Math.round(Math.min(Math.max(boundary - windowHeight * fraction, 0), maxScroll)));
      }
      return [...scrolls].sort((first, second) => first - second);
    },
    { windowHeight: height, fractions: CONTINUITY_FRACTIONS },
  );
}

/** Scrolls to every continuity position of one window size, reads the column across each boundary in view, and records the largest adjacent-row step. */
async function checkContinuity(browser, path, width, height) {
  const scope = `${path} ${width}x${height}`;
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: "no-preference" });
  const analysisContext = await browser.newContext();
  let maxStep = 0;
  let boundariesJudged = 0;
  try {
    const page = await context.newPage();
    const analysisPage = await analysisContext.newPage();
    await page.goto(new URL(path, baseUrl).href, { waitUntil: "load" });
    await page.waitForTimeout(1000);
    for (const scroll of await continuityScrolls(page, height)) {
      await scrollTo(page, scroll);
      await hideFixed(page);
      await page.waitForTimeout(120);
      const boundaries = await page.evaluate(() => [...document.querySelectorAll("[data-focus-section]")].map((band) => Math.round(band.getBoundingClientRect().bottom)));
      const inView = boundaries.filter((y) => y - CONTINUITY_REACH >= 0 && y + CONTINUITY_REACH < height);
      if (inView.length === 0) continue;
      const column = await readColumn(analysisPage, await page.screenshot({ type: "png" }), CONTINUITY_COLUMN);
      for (const y of inView) {
        boundariesJudged += 1;
        let worst = 0;
        let worstRow = y;
        for (let row = y - CONTINUITY_REACH; row < y + CONTINUITY_REACH; row++) {
          const step = Math.max(...column[row].map((value, channel) => Math.abs(value - column[row + 1][channel])));
          if (step > worst) {
            worst = step;
            worstRow = row;
          }
        }
        maxStep = Math.max(maxStep, worst);
        if (worst > CONTINUITY_MAX_STEP) failures.push(`${scope}: continuity: a step of ${worst}/255 at row ${worstRow} (boundary at ${y}) with the page scrolled to ${scroll}`);
      }
    }
  } finally {
    await analysisContext.close();
    await context.close();
  }
  judged.set(`${scope} continuity`, boundariesJudged);
  if (boundariesJudged === 0) console.log(`continuity ${scope}: no band boundary was in view (a page of one band)`);
  else console.log(`continuity ${scope}: ${boundariesJudged} boundaries judged, largest adjacent-row step ${maxStep}/255`);
}

/** The first heading of the band with the most height after the first: a block worth watching under the menu. */
async function pickHeading(page) {
  return page.evaluate((selector) => {
    const bands = [...document.querySelectorAll("[data-focus-section]")].filter((band) => !band.hasAttribute("data-band-first"));
    const tall = bands.sort((first, second) => second.getBoundingClientRect().height - first.getBoundingClientRect().height)[0];
    if (!tall) return null;
    const heading = [...tall.querySelectorAll(selector)].find((block) => /^h[1-6]$/i.test(block.tagName)) ?? [...tall.querySelectorAll(selector)][0];
    return heading ? { index: [...document.querySelectorAll(selector)].indexOf(heading), text: heading.textContent.trim().slice(0, 30), tag: heading.tagName.toLowerCase() } : null;
  }, FOCUS_BLOCK_SELECTOR);
}

/** One block's rect and level at the current scroll position. */
async function readOne(page, index) {
  return page.evaluate(
    ({ selector, position }) => {
      const block = document.querySelectorAll(selector)[position];
      const rect = block.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, height: rect.height, level: window.__focusCheck.levelOf(block), pageTop: rect.top + scrollY };
    },
    { selector: FOCUS_BLOCK_SELECTOR, position: index },
  );
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
try {
  for (const path of paths) {
    for (const { width, height } of WINDOWS) {
      const scope = `${path} ${width}x${height}`;
      const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: "no-preference" });
      try {
        const page = await context.newPage();
        await page.goto(new URL(path, baseUrl).href, { waitUntil: "load" });
        await page.waitForTimeout(1000);
        await page.evaluate(PAGE_MEASURE);
        const state = await page.evaluate(() => ({
          timeline: CSS.supports("animation-timeline: view()"),
          sections: document.querySelectorAll("[data-focus-section]").length,
          strengths: [...new Set([...document.querySelectorAll("[data-focus-section]")].map((band) => band.getAttribute("data-focus-section")))],
        }));
        if (!state.timeline) {
          failures.push(`${scope}: this Chrome has no scroll-driven animations; the stylesheet path cannot be checked`);
          continue;
        }
        if (state.sections < 2) {
          console.log(`${scope}: ${state.sections} focus band(s): a page of one band is never dimmed`);
          const only = await readBlocks(page);
          judge(scope, "a page of one band is not dimmed", only.every((block) => block.level >= FULL), "a block of a single-band page is faded");
          continue;
        }
        judge(scope, "the bands carry the strength the run expects", state.strengths.length === 1 && state.strengths[0] === (strong ? "strong" : ""), `attribute values: ${JSON.stringify(state.strengths)}`);
        await settleEntrances(page);
        const area = await page.evaluate(() => window.__focusCheck.area());

        // The first band at the top of the page.
        const atTop = await readBlocks(page);
        const firstBand = atTop.filter((block) => block.first);
        // The load guard lifts only the upper fade: the blocks that start above the middle are sharp, the ones below it follow the curve.
        const middleAtTop = area.header + area.height / 2;
        const firstBandRight = (block) => (block.top < middleAtTop ? block.level >= FULL : Math.abs(block.level - block.wanted) <= CURVE_TOLERANCE);
        judge(scope, "the first band at scroll 0", firstBand.length > 0 && firstBand.every(firstBandRight), `levels ${firstBand.map((block) => `${block.level.toFixed(2)}/${block.wanted.toFixed(2)}`).join(",")}`);
        judge(scope, "the page has blocks", atTop.length >= 3, `${atTop.length} blocks`);

        // The contract.
        const contract = await readBackgroundContract(page);
        judge(scope, "no band, background layer, header or footer is faded", contract.problems.length === 0, contract.problems.slice(0, 3).join("; "));
        const scrollers = await readScrollerAncestors(page);
        judge(scope, "no block has a scrolling ancestor", scrollers.inside.length === 0, scrollers.inside.slice(0, 3).join("; "));

        // The curve of every block, over a sweep of the page.
        const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        const step = Math.max(Math.round(area.height / 6), 40);
        let worst = 0;
        let compared = 0;
        for (let scroll = 0; scroll <= maxScroll; scroll += step) {
          await scrollTo(page, scroll);
          for (const block of await readBlocks(page)) {
            if (block.first && scroll < area.height * GUARD_SHARE + 1) continue;
            const diff = Math.abs(block.level - block.wanted);
            worst = Math.max(worst, diff);
            compared += 1;
            judge(scope, "every block follows the curve of its own place", diff <= CURVE_TOLERANCE, `${block.tag} "${block.text}" at ${Math.round(block.top)}..${Math.round(block.bottom)} (scroll ${scroll}): opacity ${block.level.toFixed(3)}, design ${block.wanted.toFixed(3)}`);
          }
        }
        console.log(`curve ${scope} (${strong ? "strong" : "soft"}): ${compared} block readings, largest deviation ${worst.toFixed(3)}, header ${Math.round(area.header)} px`);

        // The first band fades after a short scroll (no permanent exemption).
        await scrollTo(page, Math.round(area.height / 3));
        const scrolled = (await readBlocks(page)).filter((block) => block.first && block.bottom < area.header + area.height / 2);
        if (scrolled.length > 0) judge(scope, "a first-band block above the middle fades once scrolled", scrolled.some((block) => block.level < FULL), `levels ${scrolled.map((block) => block.level.toFixed(2)).join(",")}`);

        // The top fade mirrors the bottom fade, on one heading.
        const heading = await pickHeading(page);
        if (heading) {
          const pairs = [];
          const middle = area.header + area.height / 2;
          for (const share of MIRROR_SHARES) {
            const distance = share * area.height;
            await scrollTo(page, 0);
            const base = await readOne(page, heading.index);
            const topScroll = base.pageTop + base.height - (middle - distance);
            const bottomScroll = base.pageTop - (middle + distance);
            if (topScroll < 0 || topScroll > maxScroll || bottomScroll < 0 || bottomScroll > maxScroll) continue;
            await scrollTo(page, Math.round(topScroll));
            const above = await readOne(page, heading.index);
            await scrollTo(page, Math.round(bottomScroll));
            const below = await readOne(page, heading.index);
            pairs.push(`d=${Math.round(distance)}px top ${above.level.toFixed(3)} / bottom ${below.level.toFixed(3)}`);
            judge(scope, "the top fade mirrors the bottom fade", Math.abs(above.level - below.level) <= CURVE_TOLERANCE, `${heading.tag} "${heading.text}": top ${above.level.toFixed(3)}, bottom ${below.level.toFixed(3)} at ${Math.round(distance)} px from the middle`);
          }
          if (pairs.length > 0) console.log(`mirror ${scope} (${heading.tag} "${heading.text}"): ${pairs.join("; ")}`);
        }

        // A keyboard focus keeps its block sharp at the bottom edge.
        const keyboard = await page.evaluate((selector) => {
          const blocks = [...document.querySelectorAll(selector)];
          const link = blocks.find((block) => block.tagName === "A" && !block.closest("[data-band-first]")) ?? null;
          return link ? { index: blocks.indexOf(link) } : null;
        }, FOCUS_BLOCK_SELECTOR);
        if (keyboard) {
          await scrollTo(page, 0);
          const block = await readOne(page, keyboard.index);
          await scrollTo(page, Math.min(Math.max(Math.round(block.pageTop - height + 4), 0), maxScroll));
          const before = await readOne(page, keyboard.index);
          await page.keyboard.press("Tab");
          const visible = await page.evaluate(
            async ({ selector, position }) => {
              const target = document.querySelectorAll(selector)[position];
              target.focus({ preventScroll: true });
              await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              return target.matches(":focus-visible");
            },
            { selector: FOCUS_BLOCK_SELECTOR, position: keyboard.index },
          );
          const after = await readOne(page, keyboard.index);
          if (visible && before.level < FULL) judge(scope, "a block holding a keyboard focus", after.level >= FULL, `opacity ${after.level.toFixed(3)} (${before.level.toFixed(3)} without the focus)`);
        }

        // A #hash jump into a band draws the block it lands on, what is in it and what holds it, at 1; the skip link's #main-content (it wraps every band) does not switch the fade off.
        const jump = await page.evaluate(() => {
          const target = [...document.querySelectorAll("[data-focus-section]:not([data-band-first]) [id]")].find((element) => element.getBoundingClientRect().height > 0);
          return target ? target.id : null;
        });
        if (jump) {
          await page.evaluate((id) => { location.hash = id; }, jump);
          await page.waitForTimeout(300);
          const around = await page.evaluate(({ selector }) => {
            const target = document.querySelector(":target");
            return [...document.querySelectorAll(selector)].filter((block) => block.contains(target) || target.contains(block)).map((block) => window.__focusCheck.levelOf(block));
          }, { selector: FOCUS_BLOCK_SELECTOR });
          judge(scope, "the block of a #hash jump is at 1", around.length > 0 && around.every((level) => level >= FULL), `levels ${around.map((level) => level.toFixed(2)).join(",")} for #${jump}`);
        }
        if (await page.evaluate(() => document.getElementById("main-content") !== null)) {
          await page.evaluate(() => { location.hash = "main-content"; });
          await scrollTo(page, Math.round(maxScroll / 2));
          const skipped = await readBlocks(page);
          judge(scope, "after the skip link the fade still works", skipped.some((block) => block.level < FULL), "every block is at 1 with #main-content as the target");
        }
        await page.evaluate(() => history.replaceState(null, "", location.pathname + location.search));

        // More contrast and forced colours: no fade at all.
        for (const [label, media] of [["forced colours", { forcedColors: "active" }], ["more contrast", { contrast: "more" }]]) {
          try {
            await page.emulateMedia(media);
          } catch (error) {
            console.log(`${scope}: ${label} cannot be emulated by this playwright-core (${String(error.message).slice(0, 80)})`);
            continue;
          }
          await scrollTo(page, Math.round(maxScroll / 2));
          const levels = (await readBlocks(page)).map((block) => block.level);
          judge(scope, `no fade under ${label}`, levels.length > 0 && levels.every((level) => level >= FULL), `lowest level ${Math.min(...levels).toFixed(3)}`);
        }
        await page.emulateMedia({ forcedColors: "none", contrast: "no-preference" }).catch(() => undefined);

        // The menu is solid at the top of the page (the home hero included) and once the page is scrolled.
        for (const position of [0, Math.min(240, maxScroll)]) {
          await scrollTo(page, position);
          const surface = await readMenuSurface(page);
          judge(scope, "the menu is solid", surface !== null && alphaOf(surface.color) === 1 && (surface.backdrop === "none" || surface.backdrop === ""), surface ? `scroll ${position}: ${surface.tag} ${surface.color} backdrop ${surface.backdrop}` : "no header background");
        }
      } finally {
        await context.close();
      }
    }
    for (const { width, height } of WINDOWS) await checkContinuity(browser, path, width, height);
  }
} finally {
  await browser.close();
}

for (const [kind, count] of judged) console.log(`${count} x ${kind}`);
for (const path of paths) {
  for (const { width, height } of WINDOWS) {
    const scope = `${path} ${width}x${height}`;
    for (const kind of ["every block follows the curve of its own place", "no fade under forced colours", "the first band at scroll 0", "no block has a scrolling ancestor", "the menu is solid"]) {
      if (!judged.has(`${scope} ${kind}`) && !judged.has(`${scope} a page of one band is not dimmed`)) failures.push(`${scope}: nothing to judge for «${kind}»`);
    }
  }
}
if (failures.length > 0) {
  console.error(`\nFAILED (${failures.length}):\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("section focus: all browser checks passed");
