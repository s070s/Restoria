#!/usr/bin/env node
/**
 * Browser probe for «dead space» (RS-COMPACT-WIDTHS) on a served static export: every visible button, link, card and sticky bar
 * whose box is much wider than what it holds (a wide «Κλείστε ραντεβού» bar around a short label, a call card that runs to the
 * panel's edge around one phone number).
 *
 *   node scripts/check-dead-space.mjs <baseUrl> <label> <outFolder> [--screens]
 *
 * Pages come from `<baseUrl>/sitemap.xml` (path only, `/el` and `/en`). Each page is loaded at 375x812, 812x375, 768x1024 and
 * 1280x800; on the first pages of each language the ☰ menu panel (and the tab bar's «more» sheet) is opened too, where the size
 * has one. A finding is a visible `a`, `button`, `[role=button]`, bordered or filled card, or fixed/sticky bar that
 *   - is wider than 200 px, and its border box is at least 1.6x the width of its content (the union of its text and icon boxes),
 *   - does not share its row with a sibling, is not a layout container (page sections, `main`, `header`, `footer`, `nav`, `form`,
 *     lists, the open dialog, anything holding a form field or full-bleed), is not the header bar, text that wraps onto several lines, a button as wide as its longest stacked sibling, a cell of a grid (or a link inside one), a row of
 *     the menu panel's link lists or a box without text.
 * Writes `<outFolder>/<label>.json` (every finding with its page, size and state) and prints a table per size. With `--screens`
 * it also saves a screenshot of the worst offenders of each size (`<label>-<size>-<n>.png`, the element outlined in red).
 * The exit code is 1 when anything was found. Not part of `npm run check` (it needs a served build). `playwright-core` and Chrome
 * are found like `scripts/e2e-editor.mjs` does (`PLAYWRIGHT_CORE`, `CHROME_PATH`, see `scripts/browser-paths.mjs`); the browser
 * only sends GET requests to the served host.
 * The editor's own screens (they need the e2e's isolated editor, not a static export's sitemap) are measured by `scripts/e2e-steps/editor-fit.mjs`.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { browserPaths, installedBrowser } from "./browser-paths.mjs";

const SIZES = [
  { name: "phone", width: 375, height: 812 },
  { name: "landscape", width: 812, height: 375 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];
const MIN_BOX_WIDTH = 200;
const MIN_RATIO = 1.6;
const MENU_PAGES_PER_LANGUAGE = 2;
const WORKERS = 3;
const SCREENSHOTS_PER_SIZE = 4;

const positional = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const [baseUrl, label, outFolder] = positional;
if (!baseUrl || !label || !outFolder) {
  console.error("usage: node scripts/check-dead-space.mjs <baseUrl> <label> <outFolder> [--screens]");
  process.exit(2);
}
const withScreens = process.argv.includes("--screens");
const origin = new URL(baseUrl).origin;

const { playwrightCore } = browserPaths(process.env);
const chromePath = installedBrowser(process.env, existsSync);
if (!chromePath) {
  console.error("no Chrome found (set CHROME_PATH)");
  process.exit(2);
}
const { chromium } = createRequire(import.meta.url)(playwrightCore);

/** Runs in the page: tags and returns the dead-space findings of what is on screen now. */
function measureInPage({ minBoxWidth, minRatio }) {
  const LAYOUT_TAGS = new Set(["HTML", "BODY", "MAIN", "SECTION", "HEADER", "FOOTER", "NAV", "FORM", "UL", "OL", "ARTICLE", "ASIDE"]);
  const viewportWidth = document.documentElement.clientWidth;
  const isShown = (element) => {
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const style = getComputedStyle(element);
    return style.visibility !== "hidden" && style.display !== "none";
  };
  const isTransparent = (color) => color === "transparent" || /rgba?\(.*,\s*0\)$/.test(color) || color === "rgba(0, 0, 0, 0)";
  const isCard = (style) =>
    (parseFloat(style.borderTopWidth) > 0 && !isTransparent(style.borderTopColor)) || !isTransparent(style.backgroundColor);
  const contentWidth = (element) => {
    let left = Infinity;
    let right = -Infinity;
    const lineTops = new Set();
    const take = (rect) => {
      if (rect.width < 0.5 && rect.height < 0.5) return;
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
    };
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        take(rect);
        lineTops.add(Math.round(rect.top / 4));
      }
    }
    for (const media of element.querySelectorAll("svg, img, video, canvas, picture, iframe")) {
      if (isShown(media)) take(media.getBoundingClientRect());
    }
    if (element.matches("svg, img")) take(element.getBoundingClientRect());
    // Text that wraps fills its row on purpose: the box is as wide as the row lets it be.
    if (lineTops.size > 1) return 0;
    return right > left ? right - left : 0;
  };
  const sharesRow = (element, rect) => {
    const parent = element.parentElement;
    if (!parent) return false;
    for (const sibling of parent.children) {
      if (sibling === element || !isShown(sibling)) continue;
      if (getComputedStyle(sibling).position === "absolute") continue;
      const other = sibling.getBoundingClientRect();
      const overlap = Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top);
      const apart = other.left >= rect.right - 1 || other.right <= rect.left + 1;
      if (overlap > Math.min(rect.height, other.height) * 0.5 && apart) return true;
    }
    return false;
  };
  // A stacked group of equal-width buttons is as wide as its longest label needs: the others are not dead space.
  const matchesWidestSibling = (element, rect) =>
    [...(element.parentElement?.children ?? [])].some((sibling) => {
      if (sibling === element || !isShown(sibling)) return false;
      const other = sibling.getBoundingClientRect();
      return Math.abs(other.width - rect.width) < 2 && other.width < contentWidth(sibling) * minRatio;
    });
  const describe = (element) => {
    const parts = [];
    for (let node = element, depth = 0; node && node !== document.body && depth < 3; node = node.parentElement, depth += 1) {
      const classes = [...node.classList].slice(0, 2).join(".");
      const slot = node.getAttribute("data-slot");
      parts.unshift(`${node.tagName.toLowerCase()}${slot ? `[${slot}]` : ""}${classes ? `.${classes}` : ""}`);
    }
    return parts.join(" > ");
  };

  const found = [];
  let next = 0;
  for (const element of document.body.querySelectorAll("*")) {
    element.removeAttribute("data-dead-probe");
  }
  const openDialog = document.querySelector("[role=dialog]");
  for (const element of document.body.querySelectorAll("*")) {
    if (element === openDialog || element.closest("[data-nextjs-dialog], nextjs-portal")) continue;
    if (LAYOUT_TAGS.has(element.tagName) || !isShown(element)) continue;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (rect.width <= minBoxWidth) continue;
    const interactive = element.matches("a[href], button, [role=button]");
    const sticky = style.position === "fixed" || style.position === "sticky";
    const card = isCard(style) && !sticky && rect.width < viewportWidth - 2;
    if (!interactive && !sticky && !card) continue;
    if (element.querySelector("input, textarea, select, iframe") || element.matches("input, textarea, select")) continue;
    if (!interactive && element.closest("header") && sticky) continue;
    // Cards of a grid, the menu panel's full-width link rows and boxes that hold no text (a framed picture) are meant to be wide.
    const inGrid = [element.parentElement, element.parentElement?.parentElement].some((box) => box && getComputedStyle(box).display === "grid");
    if (inGrid) continue;
    if (element.closest("[role=dialog] li, [data-mobile-menu] li")) continue;
    if (!interactive && !element.textContent.trim()) continue;
    const content = contentWidth(element);
    if (content === 0) continue;
    if (rect.width < content * minRatio) continue;
    if (sharesRow(element, rect) || matchesWidestSibling(element, rect)) continue;
    found.push({ element, rect, content, kind: interactive ? (element.tagName === "A" ? "link" : "button") : sticky ? "sticky" : "card" });
  }
  // Report the outermost box when an inner one has the same frame (a link inside a card that is exactly as wide).
  const kept = found.filter(({ element, rect }) => !found.some((other) => other.element !== element && other.element.contains(element) && Math.abs(other.rect.width - rect.width) < 2 && Math.abs(other.rect.left - rect.left) < 2));
  return kept.map(({ element, rect, content, kind }) => {
    next += 1;
    element.setAttribute("data-dead-probe", String(next));
    return {
      id: next,
      kind,
      selector: describe(element),
      text: (element.textContent || element.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 60),
      boxWidth: Math.round(rect.width),
      contentWidth: Math.round(content),
      boxHeight: Math.round(rect.height),
      left: Math.round(rect.left),
      inDialog: Boolean(element.closest("[role=dialog]")),
    };
  });
}

/** Scrolls the page once to the end and back, so lazy parts are in place; then measures. */
async function loadPage(page, path) {
  await page.goto(`${origin}${path}`, { waitUntil: "load" });
  await page.waitForTimeout(250);
  await page.evaluate(async () => {
    for (let top = 0; top < document.documentElement.scrollHeight; top += window.innerHeight * 0.8) {
      window.scrollTo({ top, behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await page.waitForTimeout(150);
}

/** Opens the ☰ panel (or the tab bar's sheet); false when this size has none. */
async function openMenu(page) {
  const triggers = page.locator("button[aria-haspopup=dialog]");
  const count = await triggers.count();
  for (let index = 0; index < count; index += 1) {
    const trigger = triggers.nth(index);
    if (!(await trigger.isVisible())) continue;
    await trigger.click();
    try {
      await page.locator("[role=dialog]").first().waitFor({ state: "visible", timeout: 4000 });
    } catch {
      return false;
    }
    await page.waitForTimeout(500);
    return true;
  }
  return false;
}

async function pagePaths() {
  const response = await fetch(`${origin}/sitemap.xml`);
  const xml = await response.text();
  const paths = new Set();
  for (const [, location] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(location.trim(), origin).pathname;
    if (/^\/(el|en)(\/|$)/.test(path)) paths.add(path);
  }
  return [...paths].sort();
}

async function newPage(browser, size) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, reducedMotion: "reduce" });
  await context.route("**/*", (route) => {
    const request = route.request();
    const sameHost = new URL(request.url()).origin === origin || request.url().startsWith("data:");
    return request.method() === "GET" && sameHost ? route.continue() : route.abort();
  });
  return { context, page: await context.newPage() };
}

mkdirSync(outFolder, { recursive: true });
const tempFolder = process.env.TEMP ?? "";
const browser = await chromium.launch({ executablePath: chromePath, headless: true, env: { ...process.env, TEMP: tempFolder, TMP: tempFolder } });
const results = [];
try {
  const paths = await pagePaths();
  console.log(`${label}: ${paths.length} pages from ${origin}/sitemap.xml`);
  const menuPaths = new Set();
  for (const language of ["el", "en"]) paths.filter((path) => path.startsWith(`/${language}`)).slice(0, MENU_PAGES_PER_LANGUAGE).forEach((path) => menuPaths.add(path));

  for (const size of SIZES) {
    const queue = [...paths];
    const worker = async () => {
      const { context, page } = await newPage(browser, size);
      try {
        for (let path = queue.shift(); path; path = queue.shift()) {
          try {
            await loadPage(page, path);
            const findings = await page.evaluate(measureInPage, { minBoxWidth: MIN_BOX_WIDTH, minRatio: MIN_RATIO });
            results.push({ path, size: size.name, state: "page", findings });
            if (menuPaths.has(path) && (await openMenu(page))) {
              const menuFindings = await page.evaluate(measureInPage, { minBoxWidth: MIN_BOX_WIDTH, minRatio: MIN_RATIO });
              results.push({ path, size: size.name, state: "menu", findings: menuFindings });
            }
          } catch (error) {
            results.push({ path, size: size.name, state: "error", error: String(error).slice(0, 200), findings: [] });
          }
        }
      } finally {
        await context.close();
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, worker));
  }

  if (withScreens) {
    for (const size of SIZES) {
      const worst = results
        .filter((result) => result.size === size.name)
        .flatMap((result) => result.findings.map((finding) => ({ result, finding })))
        .sort((a, b) => b.finding.boxWidth - b.finding.contentWidth - (a.finding.boxWidth - a.finding.contentWidth));
      const seen = new Set();
      const chosen = worst.filter(({ finding }) => {
        const key = `${finding.kind}|${finding.text}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, SCREENSHOTS_PER_SIZE);
      const { context, page } = await newPage(browser, size);
      try {
        let number = 0;
        for (const { result, finding } of chosen) {
          number += 1;
          await loadPage(page, result.path);
          if (result.state === "menu") await openMenu(page);
          const ids = await page.evaluate(measureInPage, { minBoxWidth: MIN_BOX_WIDTH, minRatio: MIN_RATIO });
          const again = ids.find((candidate) => candidate.text === finding.text && candidate.selector === finding.selector);
          if (!again) continue;
          const handle = page.locator(`[data-dead-probe="${again.id}"]`);
          await handle.scrollIntoViewIfNeeded();
          await handle.evaluate((element) => { element.style.outline = "3px solid red"; element.style.outlineOffset = "-3px"; });
          await page.screenshot({ path: join(outFolder, `${label}-${size.name}-${number}.png`) });
        }
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}

writeFileSync(join(outFolder, `${label}.json`), JSON.stringify({ label, baseUrl, sizes: SIZES, results }, null, 2));

// The short table: one line per distinct element (selector + text) per size, with how many pages and which widths.
let total = 0;
for (const size of SIZES) {
  const groups = new Map();
  for (const result of results.filter((entry) => entry.size === size.name)) {
    for (const finding of result.findings) {
      total += 1;
      const key = `${result.state}|${finding.kind}|${finding.selector}|${finding.text}`;
      const group = groups.get(key) ?? { ...finding, state: result.state, pages: 0 };
      group.pages += 1;
      groups.set(key, group);
    }
  }
  console.log(`\n== ${label} ${size.name} ${size.width}x${size.height}: ${[...groups.values()].reduce((sum, group) => sum + group.pages, 0)} findings, ${groups.size} distinct`);
  for (const group of [...groups.values()].sort((a, b) => b.pages - a.pages).slice(0, 40)) {
    console.log(`${group.state}\t${group.kind}\t"${group.text}"\tbox ${group.boxWidth}\tcontent ${group.contentWidth}\t${group.pages}p\t${group.selector}`);
  }
}
const errors = results.filter((entry) => entry.state === "error");
if (errors.length > 0) console.log(`\n${errors.length} page loads failed (see the JSON)`);
process.exit(total > 0 ? 1 : 0);
