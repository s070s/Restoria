/**
 * One offline HTML file of a drawn page (plan 39 task 6, «Δείγμα ιστότοπου»): the DOM the headless browser printed,
 * with every stylesheet, font and image put inside it as `data:` addresses and every script removed, so it opens in
 * any browser with no network and runs nothing. Its title is the doctor's name, and its menus work without scripts
 * (`OFFLINE_NAV_STYLES`). It is the interactive preview that travels with the email.
 *
 * The fetcher is a parameter: the sample hands in one that reads the editor's own server (and Google Fonts, for the
 * draft's live fonts); a test hands in a fake. Pure otherwise: strings in, a string out.
 */

export interface FetchedResource {
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/** A resource by its absolute address, or `null` when it cannot (or may not) be read. */
export type ResourceFetcher = (url: string) => Promise<FetchedResource | null>;

/** A larger file (a video, a huge photo) stays out: the email would grow past what mailboxes accept. */
export const MAX_RESOURCE_BYTES = 5 * 1024 * 1024;
/** How deep `@import` is followed. */
const MAX_IMPORT_DEPTH = 3;
/** How many files are read at the same time. */
const PARALLEL_FETCHES = 6;

const SCRIPT = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
const NOSCRIPT = /<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi;
/** A start tag whose quoted values may hold `>` (a class such as `[&>svg]:size-4`). */
const START_TAG = /<([a-zA-Z][\w-]*)((?:\s+[^\s=/>"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
const ATTRIBUTE = /\s([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const CSS_URL = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
const CSS_IMPORT = /@import\s+(?:url\(\s*(["']?)([^"')]+)\1\s*\)|(["'])([^"']+)\3)[^;]*;/gi;
const STYLE_BLOCK = /(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi;
/** Links that only tell the browser to fetch scripts or connect early: nothing to keep offline. */
const DROPPED_LINK_RELS = new Set(["preload", "modulepreload", "prefetch", "dns-prefetch", "preconnect"]);
/** Tags whose `src` / `poster` is a picture to carry along. */
const MEDIA_TAGS = new Set(["img", "video", "input", "image"]);

interface Attribute {
  name: string;
  value: string | null;
}

/** `&amp;` and friends back to their characters, for an address read out of the HTML. */
export function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function escapeAttribute(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

/** The absolute address of `ref` read against `base`, or `null` for one there is nothing to fetch for. */
export function absoluteUrl(ref: string, base: string): string | null {
  const trimmed = ref.trim();
  if (!trimmed || /^(data:|blob:|#|javascript:|mailto:|tel:|about:)/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function parseAttributes(text: string): Attribute[] {
  const attributes: Attribute[] = [];
  for (const match of text.matchAll(ATTRIBUTE)) {
    const value = match[2] ?? match[3] ?? match[4];
    attributes.push({ name: match[1].toLowerCase(), value: value === undefined ? null : decodeEntities(value) });
  }
  return attributes;
}

function writeTag(name: string, attributes: readonly Attribute[], selfClosing: string): string {
  const written = attributes.map((attribute) => (attribute.value === null ? ` ${attribute.name}` : ` ${attribute.name}="${escapeAttribute(attribute.value)}"`));
  return `<${name}${written.join("")}${selfClosing}>`;
}

function attributeValue(attributes: readonly Attribute[], name: string): string | null {
  return attributes.find((attribute) => attribute.name === name)?.value ?? null;
}

/** Every `url(...)` of `css` made absolute against `base` (so one table of fetched files serves every stylesheet). */
function absoluteCssUrls(css: string, base: string): string {
  return css.replace(CSS_URL, (whole, _quote: string, ref: string) => {
    const url = absoluteUrl(decodeEntities(ref), base);
    return url ? `url("${url}")` : whole;
  });
}

function cssUrls(css: string): string[] {
  return [...css.matchAll(CSS_URL)].map((match) => match[2]).filter((ref) => /^https?:/i.test(ref));
}

function textOf(resource: FetchedResource): string {
  return new TextDecoder("utf-8").decode(resource.bytes);
}

/** A stylesheet's text with its `@import`s put in place and its addresses absolute; `""` when it cannot be read. */
async function readStylesheet(url: string, fetchResource: ResourceFetcher, depth = 0): Promise<string> {
  const resource = await fetchResource(url);
  if (!resource) return "";
  let css = absoluteCssUrls(textOf(resource), url);
  if (depth >= MAX_IMPORT_DEPTH) return css.replace(CSS_IMPORT, "");
  const imports = [...css.matchAll(CSS_IMPORT)];
  for (const match of imports) {
    const ref = match[2] ?? match[4] ?? "";
    // `absoluteCssUrls` already rewrote a `url(...)` import; a plain string import is read against the sheet.
    const importUrl = absoluteUrl(ref, url);
    const imported = importUrl ? await readStylesheet(importUrl, fetchResource, depth + 1) : "";
    css = css.replace(match[0], imported);
  }
  return css;
}

/** The page's `<link rel=stylesheet>` turned into `<style>`, the script hints removed, the icon kept as an address. */
async function inlineLinks(html: string, pageUrl: string, fetchResource: ResourceFetcher): Promise<string> {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((match) => match[0]);
  let result = html;
  for (const link of links) {
    const attributes = parseAttributes(link.slice(5, -1));
    const rels = (attributeValue(attributes, "rel") ?? "").toLowerCase().split(/\s+/);
    const href = attributeValue(attributes, "href");
    const url = href ? absoluteUrl(href, pageUrl) : null;
    if (rels.some((rel) => DROPPED_LINK_RELS.has(rel))) {
      result = result.replace(link, "");
    } else if (rels.includes("stylesheet")) {
      const css = url ? await readStylesheet(url, fetchResource) : "";
      result = result.replace(link, () => `<style>${css}</style>`);
    }
  }
  return result;
}

/** Inline `style="…"` and `<style>` blocks: their addresses made absolute against the page. */
function absoluteStyleBlocks(html: string, pageUrl: string): string {
  return html.replace(STYLE_BLOCK, (_whole, open: string, css: string, close: string) => `${open}${absoluteCssUrls(css, pageUrl)}${close}`);
}

/**
 * One start tag made offline: event handlers and `srcset`/`sizes` dropped (the plain `src` remains), its picture,
 * icon and inline style addresses absolute (collected into `wanted`), an internal page link pointing at nothing.
 */
function rewriteTag(name: string, attributes: Attribute[], pageUrl: string, wanted: Set<string>): Attribute[] {
  const tag = name.toLowerCase();
  const kept: Attribute[] = [];
  const rels = (attributeValue(attributes, "rel") ?? "").toLowerCase();
  for (const attribute of attributes) {
    const { name: attributeName, value } = attribute;
    if (attributeName.startsWith("on") || attributeName === "srcset" || attributeName === "sizes") continue;
    if (value === null) {
      kept.push(attribute);
      continue;
    }
    const isMedia = (attributeName === "src" || attributeName === "poster") && MEDIA_TAGS.has(tag);
    const isIcon = tag === "link" && attributeName === "href" && rels.includes("icon");
    if (isMedia || isIcon) {
      const url = absoluteUrl(value, pageUrl);
      if (url) wanted.add(url);
      kept.push({ name: attributeName, value: url ?? value });
    } else if (attributeName === "style" && /url\(/i.test(value)) {
      const css = absoluteCssUrls(value, pageUrl);
      cssUrls(css).forEach((url) => wanted.add(url));
      kept.push({ name: attributeName, value: css });
    } else if (tag === "a" && attributeName === "href" && value.startsWith("/")) {
      // The file holds the home page only: another page of the site is not in it.
      kept.push({ name: attributeName, value: "#" });
    } else {
      kept.push(attribute);
    }
  }
  return kept;
}

async function fetchAll(urls: readonly string[], fetchResource: ResourceFetcher): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let start = 0; start < urls.length; start += PARALLEL_FETCHES) {
    const batch = urls.slice(start, start + PARALLEL_FETCHES);
    const resources = await Promise.all(batch.map((url) => fetchResource(url).catch(() => null)));
    resources.forEach((resource, index) => {
      if (!resource || resource.bytes.byteLength > MAX_RESOURCE_BYTES) return;
      found.set(batch[index], `data:${resource.contentType};base64,${Buffer.from(resource.bytes).toString("base64")}`);
    });
  }
  return found;
}

/** Every absolute `http(s)` address of `text` that was fetched, replaced by its `data:` address. */
function replaceFetched(text: string, fetched: ReadonlyMap<string, string>): string {
  // The longest first, so an address that begins another one (`a.png` of `a.png?v=2`) never cuts it in two.
  const urls = [...fetched.keys()].sort((left, right) => right.length - left.length);
  let result = text;
  for (const url of urls) {
    const data = fetched.get(url) ?? url;
    result = result.split(url).join(data);
    // An address written into an attribute had its `&` escaped.
    if (url.includes("&")) result = result.split(escapeAttribute(url)).join(data);
  }
  return result;
}

/**
 * The site's menus open with scripts, and the file has none: the phone menu (☰, a dialog loaded by a script) is
 * hidden, and a menu group of the header opens on hover or keyboard focus. Tailwind's `[hidden]` rule is
 * `!important`, so these are too.
 */
export const OFFLINE_NAV_STYLES =
  'button[aria-haspopup="dialog"] { display: none !important; } ' +
  '[data-nav-group]:hover > [hidden], [data-nav-group]:focus-within > [hidden] { display: block !important; }';

function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** `html` with its `<title>` set to `title`, and the offline menu styles at the end of its `<head>`. */
function offlineHead(html: string, title: string | undefined): string {
  let result = html;
  if (title) {
    const titleTag = `<title>${escapeText(title)}</title>`;
    result = /<title\b[^>]*>[\s\S]*?<\/title\s*>/i.test(result)
      ? result.replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/i, () => titleTag)
      : result.replace(/<head\b[^>]*>/i, (head) => `${head}${titleTag}`);
  }
  return result.replace(/<\/head\s*>/i, (end) => `<style>${OFFLINE_NAV_STYLES}</style>${end}`);
}

/** What the offline file may change besides the files it carries. */
interface OfflineOptions {
  /** The browser tab's title (the doctor's name); the page's own one when left out. */
  readonly title?: string;
}

/** The offline file of `html` (the DOM of `pageUrl`): see the module comment. */
export async function inlineOfflineHtml(html: string, pageUrl: string, fetchResource: ResourceFetcher, options: OfflineOptions = {}): Promise<string> {
  const withoutScripts = html.replace(SCRIPT, "").replace(NOSCRIPT, "");
  const withStyles = absoluteStyleBlocks(await inlineLinks(withoutScripts, pageUrl, fetchResource), pageUrl);
  const wanted = new Set<string>();
  for (const block of withStyles.matchAll(STYLE_BLOCK)) cssUrls(block[2]).forEach((url) => wanted.add(url));
  const rewritten = withStyles
    // A `<source>` names other sizes or formats of a picture or video; the `<img>` beside it carries the one kept.
    .replace(/<source\b[^>]*>/gi, "")
    .replace(START_TAG, (_whole, name: string, rest: string | undefined, selfClosing: string) =>
      writeTag(name, rewriteTag(name, parseAttributes(rest ?? ""), pageUrl, wanted), selfClosing),
    );
  const fetched = await fetchAll([...wanted], fetchResource);
  const offline = offlineHead(replaceFetched(rewritten, fetched), options.title);
  return /^\s*<!doctype/i.test(offline) ? offline : `<!DOCTYPE html>\n${offline}`;
}
