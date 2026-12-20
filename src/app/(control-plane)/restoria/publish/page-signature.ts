/**
 * One page view of an engine upgrade's compare as data: the script that reads it in the browser, the difference of two
 * views with the listed allowed differences set aside, and the addresses a built sitemap names. It compares data, not
 * pixels: texts, accessible names, picture sources, the page's colours, fonts and layout boxes.
 *
 * Imported by a client component (the differences screen), so it imports **types only**.
 */
import type { SavedCompare } from "./compare-store";
import type { UpgradeDifferences } from "./types";

export interface PageSignature {
  readonly title: string;
  /** The visible text, line by line. */
  readonly lines: readonly string[];
  /** One text per visible element that shows something, then the page's other readings (names, pictures, colours). */
  readonly elements: readonly string[];
  /** The page's scroll height. */
  readonly height: number;
}

/**
 * Runs in the page and answers its `PageSignature` as JSON. It only reads the DOM and the computed styles. Hosts are
 * cut from addresses, so the same picture of two servers reads the same.
 */
export const SIGNATURE_SCRIPT: string = String.raw`(() => {
  const normalise = (text) => (text || "").replace(/\s+/g, " ").trim();
  const ownText = (element) => normalise([...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join(" "));
  const isVisible = (element) => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && Number(style.opacity) > 0; };
  const pathOf = (url) => { try { const parsed = new URL(url, location.href); return parsed.pathname + parsed.search; } catch { return url; } };
  const elements = [];
  for (const element of document.body.querySelectorAll("*")) {
    if (["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "IFRAME"].includes(element.tagName)) continue;
    const style = getComputedStyle(element);
    const tag = element.tagName.toLowerCase();
    const label = ownText(element) || element.getAttribute("aria-label") || element.getAttribute("alt") || (element.getAttribute("href") || "").replace(/^https?:\/\/[^/]+/, "") || "";
    const hasBorder = style.borderTopWidth !== "0px" && style.borderTopStyle !== "none";
    const meaningful = label || ["a", "button", "svg", "input", "path", "circle", "rect", "img"].includes(tag) || style.backgroundColor !== "rgba(0, 0, 0, 0)" || hasBorder || style.backgroundImage !== "none";
    if (!meaningful || !isVisible(element)) continue;
    const props = { color: style.color, bg: style.backgroundColor };
    if (ownText(element)) props.font = [style.fontFamily.split(",")[0].replace(/["']/g, "").trim(), style.fontWeight, style.fontSize + "/" + style.lineHeight, style.fontStyle, style.textAlign].join(" ");
    if (style.backgroundImage !== "none") props.bgimg = style.backgroundImage.replace(/url\("?([^")]+)"?\)/g, (_, url) => "url(" + pathOf(url) + ")").slice(0, 200);
    for (const side of ["Top", "Right", "Bottom", "Left"]) if (style["border" + side + "Width"] !== "0px" && style["border" + side + "Style"] !== "none") props["b" + side[0]] = style["border" + side + "Color"];
    if (element instanceof SVGElement) { props.fill = style.fill; props.stroke = style.stroke; }
    if (style.boxShadow !== "none") props.shadow = style.boxShadow.replace(/\s\d+(\.\d+)?px/g, "");
    if (style.outlineStyle !== "none") props.outline = style.outlineColor;
    if (style.textDecorationLine !== "none") props.deco = style.textDecorationColor;
    const rect = element.getBoundingClientRect();
    const box = "x" + Math.round(rect.left) + " y" + Math.round(rect.top + window.scrollY) + " w" + Math.round(rect.width);
    elements.push([tag, label.slice(0, 50), JSON.stringify(props), box].join("|"));
  }
  for (const element of document.querySelectorAll("[aria-label],[alt],[title],[placeholder]")) {
    const names = ["aria-label", "alt", "title", "placeholder"].map((name) => element.getAttribute(name) || "");
    elements.push("name|" + element.tagName.toLowerCase() + "|" + names.join("|"));
  }
  for (const image of document.images) elements.push("img-src|" + pathOf(image.getAttribute("src") || image.currentSrc || ""));
  const rootStyle = getComputedStyle(document.documentElement);
  const variables = new Set();
  for (const sheet of document.styleSheets) { try { for (const rule of sheet.cssRules) if (rule.selectorText === ":root" || rule.selectorText === "html") for (const name of rule.style) if (name.startsWith("--")) variables.add(name); } catch { /* cross-origin sheet */ } }
  for (const name of [...variables].sort()) elements.push("root|" + name + "|" + rootStyle.getPropertyValue(name).trim());
  elements.push("background|" + getComputedStyle(document.body).backgroundColor + "|" + rootStyle.backgroundColor);
  const lines = document.body.innerText.split("\n").map(normalise).filter(Boolean);
  const signature = { title: document.title, lines, elements, height: document.documentElement.scrollHeight };
  return JSON.stringify(signature);
})()`;

/** A difference an upgrade is expected to bring; the compare sets it aside and names it. */
interface AllowedDifference {
  readonly id: string;
  /** Greek, shown through `ui()`. */
  readonly label: string;
  /** Global: every match is replaced. */
  readonly pattern: RegExp;
}

export const ALLOWED_DIFFERENCES: readonly AllowedDifference[] = [
  { id: "footer-updated", label: "Ο μήνας «Τελευταία ενημέρωση» στο υποσέλιδο", pattern: /(Τελευταία ενημέρωση|Last updated): [^|"]+/g },
  { id: "copyright-year", label: "Το έτος του © στο υποσέλιδο", pattern: /© \d{4}/g },
];

/** A saved compare as the differences screen reads it: the differing views, and the allowed ones by their Greek labels. */
export function upgradeDifferences(slug: string, planHash: string, saved: SavedCompare): UpgradeDifferences {
  const { result, differencesHash } = saved;
  const pages = result.differences.map(({ path, width, scheme, before, after }) => ({ path, width, scheme, before, after }));
  const allowed = ALLOWED_DIFFERENCES.filter((rule) => result.allowed.includes(rule.id)).map((rule) => rule.label);
  return { operation: "upgrade", slug, planHash, differencesHash, views: result.views, pages, allowed };
}

/** How many differing lines one view names. */
const MAX_DIFFERENCE_LINES = 20;

function allTexts(signature: PageSignature): readonly string[] {
  return [signature.title, ...signature.lines, ...signature.elements];
}

/** What `rule` matches in a view, in order: the part of the view the rule would hide. */
function matchesOf(signature: PageSignature, rule: AllowedDifference): string {
  return JSON.stringify(allTexts(signature).flatMap((text) => text.match(rule.pattern) ?? []));
}

/** The view with every allowed difference replaced by its id. */
function withoutAllowed(signature: PageSignature): PageSignature {
  const hide = (text: string) => ALLOWED_DIFFERENCES.reduce((result, rule) => result.replace(rule.pattern, `[${rule.id}]`), text);
  return { title: hide(signature.title), lines: signature.lines.map(hide), elements: signature.elements.map(hide), height: signature.height };
}

/** «- before» and «+ after» lines of what lies between the lists' equal beginnings and equal ends. */
function changedLines(before: readonly string[], after: readonly string[]): string[] {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const removed = before.slice(head, before.length - tail).map((line) => `- ${line}`);
  const added = after.slice(head, after.length - tail).map((line) => `+ ${line}`);
  return [...removed, ...added];
}

function differenceLines(before: PageSignature, after: PageSignature): string[] {
  const height = before.height === after.height ? [] : [`height ${before.height} -> ${after.height}`];
  const found = [...changedLines([before.title], [after.title]), ...changedLines(before.lines, after.lines), ...changedLines(before.elements, after.elements), ...height];
  if (found.length <= MAX_DIFFERENCE_LINES) return found;
  // The height line is short and says a lot, so it keeps its place when the list is cut.
  return [...found.slice(0, MAX_DIFFERENCE_LINES - height.length), ...height];
}

/**
 * `null` for equal views. Otherwise `allowed` names the allowed differences that were set aside, and `differs` says
 * whether anything else is left (its first lines in `lines`).
 */
export function viewDifference(
  before: PageSignature,
  after: PageSignature,
): { readonly differs: boolean; readonly allowed: readonly string[]; readonly lines: readonly string[] } | null {
  if (JSON.stringify(before) === JSON.stringify(after)) return null;
  const allowed = ALLOWED_DIFFERENCES.filter((rule) => matchesOf(before, rule) !== matchesOf(after, rule)).map((rule) => rule.id);
  const lines = differenceLines(withoutAllowed(before), withoutAllowed(after));
  return { differs: lines.length > 0, allowed, lines };
}

/** Every `<loc>` of a sitemap as a path («/el/about»; no ending slash but on «/»), once each, in the sitemap's order. */
export function sitemapPaths(xml: string): string[] {
  const addresses = [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((match) => match[1].trim().replaceAll("&amp;", "&"));
  const paths = addresses.map((address) => new URL(address).pathname.replace(/(?<=.)\/$/, ""));
  return [...new Set(paths)];
}
