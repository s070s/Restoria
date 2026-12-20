/**
 * The unchanged-sites check (RS-UPG-GUARD): a built `out/` folder recorded as hashes per page plus the stylesheet's rules, and a
 * later build compared with that record, naming every page whose markup or styles changed and the part of it that did. Plain node on purpose (no TypeScript
 * imports, no dependency), like `compare-out.mjs`, whose `normalise` and `buildIdOf` it reuses.
 *
 *   node scripts/pinned-pages.mjs record [--out <folder>] [--name doctor]   write the record of a built `out/`
 *   node scripts/pinned-pages.mjs check  [--out <folder>] [--name doctor]   compare a built `out/` with the record
 *
 * What it pins: the engine's own doctor example as `npm run build` builds it (`content/content.json`, the committed example),
 * never a client's content. Defaults: `--out` = `<repo>/out`, `--name` = `doctor`. The record is
 * `src/lib/test-fixtures/pinned-pages/<name>.json` (hashes per page: head tags, visible HTML, inline CSS, scripts and page
 * data) and `<name>.css` (the stylesheets). `--record-dir <folder>`
 * moves both elsewhere: for tests only. Exit codes: 0 same, 1 different, 2 bad usage or a missing record or `out/`.
 *
 * An intended change of the present look is accepted by re-recording (`npm run build`, then `record`) with the reason as a line
 * of the commit message: `Pinned pages re-recorded: <reason>`. A new look's own rules need no re-record.
 *
 * What is compared: every `*.html` file, after the build id and the chunk names are replaced (`normalise`), the © year, the
 * build year and the footer's «Τελευταία ενημέρωση» month are replaced (a new year or month alone is no change), and so is
 * the SVG icon's hash, by one that ignores the file's line ends (Windows and Linux check them out differently). Windows and
 * Linux builds of one commit also write a page out differently, which is set aside too: the page data (the
 * `self.__next_f.push` scripts) is cut into another number of scripts, its rows come in another order under other ids, it
 * names the build machine's time zone, and `<meta name="next-size-adjust">` stands elsewhere in the head. So the page data
 * is compared as the sorted list of its rows, each with what it refers to put in place of the row ids. The
 * JavaScript chunks are not compared. The stylesheets the pages link are read as lists of rules (`css-rules.mjs`): every recorded rule must still be
 * there with its declarations, in the same order, and a rule that is new is allowed only when it cannot reach an existing page
 * (the safe-addition rule below), because a new look is a new value of an option field and a missing field means the present
 * look: its rules select classes no existing page uses, in its markup or in its scripts (a script may add a class at run time).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildIdOf, normalise } from "./compare-out.mjs";
import { parseCssRules } from "./css-rules.mjs";

/** Bumped when the record's shape changes. */
const RECORD_SCHEMA = 3;

/** The parts a compared page is split into, each hashed alone so a difference says where it is; together they are the whole page. */
const PART_LABELS = { head: "head tags", body: "visible HTML", styles: "inline CSS", scripts: "scripts and page data" };
const SCRIPT_ELEMENT = /<script\b[^>]*>[\s\S]*?<\/script>/g;
const STYLE_ELEMENT = /<style\b[^>]*>[\s\S]*?<\/style>/g;

/** A script of the page data (React's flight data); its group is the piece it carries, as a JSON string. */
const DATA_SCRIPT = /<script>self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)<\/script>/g;
const DATA_MARKER = "<script data/>";
const DATA_MARKER_RUN = new RegExp(`(?:${DATA_MARKER})+`, "g");
/** A row's start: its id (hex, none for a hint) and, for a text row, the length of its text in bytes. */
const ROW_START = /([0-9a-f]*):(?:T([0-9a-f]+),)?/y;
/** A string that stands for another row: its kind, the row's id and, for a repeated value, the path into that row. */
const ROW_REFERENCE = /^\$([L@QWKFi]?)([0-9a-f]+)((?::[^:]+)*)$/;
/** Where a path's names point in an element, written as `["$", type, key, props]`. */
const ELEMENT_FIELDS = { type: 1, key: 2, props: 3 };
const NUMBERED_CHUNK = /\[chunk \d+\]/g;
const UNQUOTED_MODULE = /^I\[MODULE,/;
const UNQUOTED_YEAR = /("buildYear":)\[YEAR\]/g;
/** The zone the page data of a build on this computer names: next-intl takes the running process's own. */
const machineTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Next puts this tag at another place of the head on another platform. */
const SIZE_ADJUST_META = /<meta name="next-size-adjust"[^>]*>/g;

/** The SVG icon as Next links it, with a hash of the file's bytes: `/icon.svg?icon.<hash>.svg`. */
const SVG_ICON_HASH = /(\/(icon\d*)\.svg\?\2\.)[^"'\s\\<>?#&]+(\.svg)/g;
const SVG_ICON_FILE = /^icon\d*\.svg$/;

/** The footer's «Τελευταία ενημέρωση: » in both forms a page can be read in (UTF-8 text, or UTF-8 bytes read as latin1). */
const LAST_UPDATED_LABELS = ["Τελευταία ενημέρωση: ", "Last updated: "];
const toLatin1 = (text) => Buffer.from(text, "utf8").toString("latin1");
const escapeForRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LAST_UPDATED = new RegExp(`(${[...LAST_UPDATED_LABELS, ...LAST_UPDATED_LABELS.map(toLatin1)].map(escapeForRegExp).join("|")})[^<"\\\\]+`, "g");

/** The classes a selector names: `.name`, with escapes (`.sm\:flex`, `.\31 0`). */
const CLASS_IN_SELECTOR = /\.(-?(?:[_a-zA-Z]|\\.)(?:[\w-]|\\[0-9a-fA-F]{1,6}\s?|\\.)*)/g;
const CLASS_ATTRIBUTE = /\bclass=(?:"([^"]*)"|'([^']*)')/g;
const SCRIPT_CHUNK = /^_next\/static\/chunks\/.*\.js$/;
/** What stands around a class name written in a script's text. */
const SCRIPT_WORD_EDGE = /[\s"'`]/;
const STYLESHEET_LINK = /href="(\/_next\/static\/[^"?#]+\.css)/g;

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/**
 * A digest of each built SVG icon with LF line ends. An SVG is a text file: a checkout's line ends (CRLF on Windows, LF on
 * Linux) change its bytes, so Next's own hash of it, but not the icon.
 * @param {Map<string, string>} files @returns {Map<string, string>} icon file name -> digest
 */
function svgIconDigests(files) {
  const icons = [...files].filter(([relative]) => SVG_ICON_FILE.test(relative));
  return new Map(icons.map(([relative, full]) => [relative, sha256(readFileSync(full, "latin1").replace(/\r\n/g, "\n")).slice(0, 16)]));
}

/**
 * A page with what differs between two builds of the same content set aside.
 * @param {string} text @param {string | null} buildId @param {Map<string, string>} [iconDigests] @returns {string}
 */
export function normalisePage(text, buildId, iconDigests = new Map()) {
  return normalise(text, buildId)
    // The SVG icon's hash becomes one that ignores line ends, so another icon still shows.
    .replace(SVG_ICON_HASH, (_whole, before, name, extension) => `${before}${iconDigests.get(`${name}.svg`) ?? "[hash]"}${extension}`)
    // Turbopack numbers the client modules in the page data (`I[83610,…]`) from the checkout's path: another folder, another number.
    .replace(/\bI\[\d+,/g, "I[MODULE,")
    // The same for the start-up chunks of the error pages: their names (without the `/_next/` the chunk rule needs) and module numbers.
    .replace(/"static\/chunks\/[^"]+"/g, '"static/chunks/[chunk]"')
    .replace(/("runtimeModuleIds":\[)[\d,]*/g, "$1MODULES")
    .replace(/© \d{4} /g, "© [YEAR] ")
    .replace(/(buildYear\\?"?:)\d{4}/g, "$1[YEAR]")
    .replace(LAST_UPDATED, "$1[MONTH_YEAR]");
}

/** A piece of the page data as the page itself is read, one character per byte (an escape may name a larger character). */
const decodePiece = (literal) => JSON.parse(literal).replace(/[^\u0000-\u00ff]+/g, toLatin1);

/**
 * The page data cut into its rows. A text row is as long as it says; every other row ends with its line.
 * @param {string} data @returns {{ id: string; text: string; isText: boolean }[]}
 */
function dataRows(data) {
  const rows = [];
  let at = 0;
  while (at < data.length) {
    ROW_START.lastIndex = at;
    const start = ROW_START.exec(data);
    const from = start ? ROW_START.lastIndex : at;
    const textLength = start?.[2];
    const newline = data.indexOf("\n", from);
    const lineEnd = newline < 0 ? data.length : newline;
    const end = textLength === undefined ? lineEnd : from + parseInt(textLength, 16);
    rows.push({ id: start?.[1] ?? "", text: data.slice(from, end), isText: textLength !== undefined });
    at = textLength === undefined ? end + 1 : end;
  }
  return rows;
}

/** A row that is not text, as its tag (`I`, `HL`, none) and its JSON value; a row without JSON is all tag. */
function parseRow(text) {
  const tag = /^[A-Z]*/.exec(text)[0];
  try {
    return { tag, value: JSON.parse(text.slice(tag.length)) };
  } catch {
    return { tag: text, value: null };
  }
}

/**
 * The rows of the page data, each written without ids, then sorted. A reference becomes a hash of the row it names, and a
 * repeated value (a reference with a path) becomes the value itself. So the ids and the order of the rows do not count,
 * while what each row holds, and where it uses another row, does. The first row (`0`) is marked: it is the page's root.
 * @param {string} data @param {(text: string) => string} normaliseRow @returns {string[]}
 */
function comparableRows(data, normaliseRow) {
  const rows = dataRows(data).map(({ id, text, isText }) => {
    const clean = normaliseRow(text);
    return isText ? { id, isText, tag: "T", value: clean } : { id, isText, ...parseRow(clean) };
  });
  const rowsById = Map.groupBy(rows.filter((row) => row.id !== ""), (row) => row.id);
  const hashes = new Map();
  const openRows = new Set();
  const openPaths = new Set();

  // A text row's words are never references, whatever they look like.
  const writeRow = (row) => JSON.stringify([row.tag, row.isText ? row.value : withoutIds(row.value)]);

  const hashOfRow = (id) => {
    if (hashes.has(id)) return hashes.get(id);
    if (openRows.has(id)) return "[cycle]";
    openRows.add(id);
    hashes.set(id, sha256((rowsById.get(id) ?? []).map(writeRow).join("\n")));
    openRows.delete(id);
    return hashes.get(id);
  };

  /** The value a path such as `props:children:0` leads to from a row, following the references on the way. */
  const valueAt = (id, path, followed = new Set()) => {
    let node = rowsById.get(id)?.[0].value;
    for (const name of path.split(":").slice(1)) {
      const reference = typeof node === "string" ? ROW_REFERENCE.exec(node) : null;
      if (reference && !followed.has(node)) node = valueAt(reference[2], reference[3], new Set([...followed, node]));
      const isElement = Array.isArray(node) && node[0] === "$";
      node = node?.[isElement ? (ELEMENT_FIELDS[name] ?? name) : name];
    }
    return node;
  };

  const withoutReference = (text) => {
    const reference = ROW_REFERENCE.exec(text);
    if (!reference) return text;
    const [, kind, id, path] = reference;
    if (path === "") return `$${kind}${hashOfRow(id)}`;
    const value = openPaths.has(text) ? undefined : valueAt(id, path);
    if (value === undefined) return `$${kind}[unresolved]${path}`;
    openPaths.add(text);
    const written = withoutIds(value);
    openPaths.delete(text);
    return kind === "" ? written : [`$${kind}`, written];
  };

  const withoutIds = (value) => {
    if (typeof value === "string") return withoutReference(value);
    if (Array.isArray(value)) return value.map(withoutIds);
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, withoutIds(inner)]));
  };

  return rows.map((row) => `${row.id === "0" ? "root " : ""}${writeRow(row)}`).sort();
}

/** The head with its `next-size-adjust` tag moved to the end, wherever the build put it. */
const withSizeAdjustLast = (head) => head.replace(SIZE_ADJUST_META, "") + (head.match(SIZE_ADJUST_META) ?? []).join("");

/**
 * A hash of each part of a page, normalised. Every script and style element leaves a marker where it stood, so its place is
 * pinned too; scripts of the page data that follow each other leave one marker together.
 * @param {string} raw @param {string | null} buildId @param {Map<string, string>} iconDigests
 * @param {string} buildZone the time zone of the computer that built the page
 * @returns {Record<keyof typeof PART_LABELS, string>}
 */
function partHashes(raw, buildId, iconDigests, buildZone) {
  const buildZoneValue = new RegExp(`("timeZone":)"${escapeForRegExp(buildZone)}"`, "g");
  const pieces = [];
  const takePiece = (_element, literal) => {
    pieces.push(decodePiece(literal));
    return DATA_MARKER;
  };
  const withoutData = raw.replace(DATA_SCRIPT, takePiece).replace(DATA_MARKER_RUN, DATA_MARKER);
  const page = normalisePage(withoutData, buildId, iconDigests);
  // A chunk's number would follow the order of the rows, so in the page data every chunk is just a chunk. The build
  // machine's own time zone is set aside there; any other zone a page names is a real value and stays.
  const normaliseRow = (text) =>
    normalisePage(text, buildId, iconDigests)
      .replace(NUMBERED_CHUNK, "[chunk]")
      .replace(buildZoneValue, '$1"[TIME_ZONE]"')
      // Quoted, so a row with a placeholder stays JSON and the rows it names are followed.
      .replace(UNQUOTED_MODULE, 'I["MODULE",')
      .replace(UNQUOTED_YEAR, '$1"[YEAR]"');
  const dataLines = comparableRows(pieces.join(""), normaliseRow);
  const scripts = [];
  const styles = [];
  const takeInto = (list, marker) => (element) => {
    list.push(element);
    return marker;
  };
  const markup = page.replace(SCRIPT_ELEMENT, takeInto(scripts, "<script/>")).replace(STYLE_ELEMENT, takeInto(styles, "<style/>"));
  const bodyStart = markup.indexOf("<body");
  const headEnd = bodyStart < 0 ? markup.length : bodyStart;
  return {
    head: sha256(withSizeAdjustLast(markup.slice(0, headEnd))),
    body: sha256(markup.slice(headEnd)),
    styles: sha256(styles.join("\n")),
    scripts: sha256([...scripts, ...dataLines].join("\n")),
  };
}

/** The labels of the parts whose hashes differ. */
const differingParts = (recorded, current) =>
  Object.entries(PART_LABELS).filter(([part]) => recorded[part] !== current[part]).map(([, label]) => label);

/** @param {string} root @returns {Map<string, string>} relative POSIX path -> absolute path of every file under `root` */
function listFiles(root) {
  const files = new Map();
  const visit = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) visit(full);
      else files.set(posix.join(...full.slice(root.length + 1).split(sep)), full);
    }
  };
  visit(root);
  return files;
}

/**
 * Every page of `outDir` as it is compared, and the stylesheets they link, read once.
 * @param {string} outDir @param {string} buildZone
 */
function readOut(outDir, buildZone) {
  const files = listFiles(outDir);
  const buildId = buildIdOf(files);
  const iconDigests = svgIconDigests(files);
  const paths = [...files.keys()].filter((relative) => relative.endsWith(".html")).sort();
  const pages = new Map();
  const sheets = [];
  for (const path of paths) {
    const raw = readFileSync(files.get(path), "latin1");
    const linked = [...raw.matchAll(STYLESHEET_LINK)].map((match) => match[1].slice(1)).filter((relative) => files.has(relative));
    for (const relative of linked) if (!sheets.includes(relative)) sheets.push(relative);
    const classes = new Set();
    for (const match of raw.matchAll(CLASS_ATTRIBUTE)) for (const token of (match[1] ?? match[2]).split(/\s+/)) if (token) classes.add(token);
    pages.set(path, { parts: partHashes(raw, buildId, iconDigests, buildZone), classes, linksStylesheet: linked.length > 0 });
  }
  const css = sheets.map((relative) => normalise(readFileSync(files.get(relative), "latin1"), buildId)).join("\n");
  const scripts = [...files].filter(([relative]) => SCRIPT_CHUNK.test(relative)).map(([, full]) => readFileSync(full, "latin1"));
  return { pages, css, scripts: scripts.join("\n") };
}

/** Whether a script's text holds `name` as a whole word, as a class a script puts on an element is written. */
function namedInScripts(scripts, name) {
  const isEdge = (char) => char === "" || SCRIPT_WORD_EDGE.test(char);
  for (let at = scripts.indexOf(name); at >= 0; at = scripts.indexOf(name, at + 1)) {
    if (isEdge(scripts.charAt(at - 1)) && isEdge(scripts.charAt(at + name.length))) return true;
  }
  return false;
}

/**
 * The record of a built `out/`: a hash per part of each page and the normalised stylesheets.
 * @param {string} outDir @param {string} [buildZone] the zone `outDir` was built in; this computer's unless a test says
 * @returns {{ schema: number; pages: Record<string, Record<string, string>>; css: string }}
 */
export function recordOf(outDir, buildZone = machineTimeZone()) {
  const { pages, css } = readOut(outDir, buildZone);
  return { schema: RECORD_SCHEMA, pages: Object.fromEntries([...pages].map(([path, page]) => [path, page.parts])), css };
}

/** The places a rule stands in, outermost first, and its own selector last. */
const partsOf = (context, selector) => [...context, selector];
const keyOf = (rule) => partsOf(rule.context, rule.selector).join(" > ");

const unescapeClass = (name) =>
  name.replace(/\\([0-9a-fA-F]{1,6})\s?|\\(.)/g, (_whole, hex, char) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : char));

/** The selector without the parts that cannot make a rule reach another element: attribute tests, strings and function arguments. */
function withoutArguments(selector) {
  let result = "";
  let depth = 0;
  for (let index = 0; index < selector.length; index += 1) {
    const char = selector[index];
    if (char === "\\") {
      if (depth === 0) result += selector.slice(index, index + 2);
      index += 1;
    } else if (char === "(" || char === "[") depth += 1;
    else if ((char === ")" || char === "]") && depth > 0) depth -= 1;
    else if (depth === 0) result += char;
  }
  return result;
}

/** @param {string} selector @returns {string[]} the comma-separated parts of a selector list (not the commas inside parentheses, brackets or strings) */
function selectorParts(selector) {
  const parts = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let index = 0; index < selector.length; index += 1) {
    const char = selector[index];
    if (char === "\\") index += 1;
    else if (quote) quote = char === quote ? "" : quote;
    else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth += 1;
    else if ((char === ")" || char === "]") && depth > 0) depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(selector.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts;
}

/** @param {string} selector @returns {string[]} the class names the selector names, unescaped */
const classesOf = (selector) => [...withoutArguments(selector).matchAll(CLASS_IN_SELECTOR)].map((match) => unescapeClass(match[1]));

/** The style selector that decides which elements a rule reaches: the first part of its place that is neither an at-rule nor a nested `&`. */
const rootSelectorOf = (rule) => partsOf(rule.context, rule.selector).find((part) => !part.startsWith("@") && !part.startsWith("&"));

/**
 * Whether a rule absent from the record cannot reach an existing page.
 * @param {{ context: string[]; selector: string; kind: string }} rule
 * @param {string} recordedCss @param {(name: string) => boolean} isUsed
 */
function isSafeAddition(rule, recordedCss, isUsed) {
  if (rule.kind === "at-opaque") {
    const named = /^@(?:property|keyframes) (\S+)/.exec(rule.selector);
    return named !== null && !recordedCss.includes(named[1]);
  }
  const root = rootSelectorOf(rule);
  if (root === undefined) return false;
  return selectorParts(root).every((part) => classesOf(part).some((name) => !isUsed(name)));
}

/** The recorded declarations are all still there, as written; any more are custom properties. */
const keepsDeclarations = (recorded, current) =>
  recorded.declarations.every((declaration) => current.declarations.includes(declaration)) &&
  current.declarations.every((declaration) => recorded.declarations.includes(declaration) || declaration.startsWith("--"));

/** Rules by key, in source order within a key; the keys in the order they first appear. */
function groupByKey(rules) {
  const groups = new Map();
  for (const rule of rules) {
    const key = keyOf(rule);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rule);
  }
  return groups;
}

/** The statement at-rules that differ between two lists: those only one has, else the first out of place. */
function changedStatements(recorded, current) {
  const only = (from, other) => {
    const left = [...other];
    return from.filter((text) => {
      const at = left.indexOf(text);
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
  };
  const different = [...only(recorded, current), ...only(current, recorded)];
  if (different.length > 0) return different;
  const outOfPlace = recorded.findIndex((text, index) => text !== current[index]);
  return outOfPlace < 0 ? [] : [current[outOfPlace]];
}

/**
 * @typedef {{
 *   same: boolean;
 *   pages: { changed: string[]; missing: string[]; added: string[] };
 *   changedParts: Record<string, string[]>;
 *   css: { changed: { rule: string; pages: string[] }[]; order: string[]; unsafeAdded: string[]; statements: string[]; safeAdded: number };
 * }} PinnedResult
 */

/**
 * A build of `outDir` against a record of an earlier one.
 * @param {string} outDir @param {{ pages: Record<string, Record<string, string>>; css: string }} record
 * @param {string} [buildZone] as in `recordOf`
 * @returns {PinnedResult}
 */
export function comparePinned(outDir, record, buildZone = machineTimeZone()) {
  const { pages: current, css: currentCss, scripts } = readOut(outDir, buildZone);
  const recordedPaths = Object.keys(record.pages);
  const changedParts = {};
  for (const path of recordedPaths.filter((recordedPath) => current.has(recordedPath))) {
    const parts = differingParts(record.pages[path], current.get(path).parts);
    if (parts.length > 0) changedParts[path] = parts;
  }
  const pages = {
    changed: Object.keys(changedParts).sort(),
    missing: recordedPaths.filter((path) => !current.has(path)).sort(),
    added: [...current.keys()].filter((path) => !(path in record.pages)).sort(),
  };

  const usedClasses = new Set([...current.values()].flatMap((page) => [...page.classes]));
  const isUsed = (name) => usedClasses.has(name) || namedInScripts(scripts, name);
  const pagesReachedBy = (rule) => {
    const wanted = new Set(classesOf(rootSelectorOf(rule) ?? ""));
    const named = [...current].filter(([, page]) => [...page.classes].some((name) => wanted.has(name)));
    const reached = wanted.size > 0 ? named : [...current].filter(([, page]) => page.linksStylesheet);
    return reached.map(([path]) => path).sort();
  };

  const recordedRules = parseCssRules(record.css);
  const currentRules = parseCssRules(currentCss);
  const recordedStatements = recordedRules.filter((rule) => rule.kind === "at-statement").map((rule) => rule.selector);
  const currentStatements = currentRules.filter((rule) => rule.kind === "at-statement").map((rule) => rule.selector);
  const recordedGroups = groupByKey(recordedRules.filter((rule) => rule.kind !== "at-statement"));
  const currentGroups = groupByKey(currentRules.filter((rule) => rule.kind !== "at-statement"));

  const css = { changed: [], order: [], unsafeAdded: [], statements: changedStatements(recordedStatements, currentStatements), safeAdded: 0 };
  const noteAdded = (rule) => {
    if (isSafeAddition(rule, record.css, isUsed)) css.safeAdded += 1;
    else css.unsafeAdded.push(keyOf(rule));
  };
  for (const [key, recorded] of recordedGroups) {
    const now = currentGroups.get(key) ?? [];
    recorded.forEach((rule, index) => {
      if (!now[index] || !keepsDeclarations(rule, now[index])) css.changed.push({ rule: key, pages: pagesReachedBy(rule) });
    });
    for (const added of now.slice(recorded.length)) noteAdded(added);
  }
  for (const [key, now] of currentGroups) if (!recordedGroups.has(key)) now.forEach(noteAdded);

  // The recorded rules that are still there keep their relative order.
  const currentKeys = [...currentGroups.keys()];
  let latest = -1;
  for (const key of recordedGroups.keys()) {
    const position = currentKeys.indexOf(key);
    if (position < 0) continue;
    if (position < latest) {
      css.order.push(key);
      break;
    }
    latest = position;
  }

  const same = [pages.changed, pages.missing, pages.added, css.changed, css.order, css.unsafeAdded, css.statements].every((list) => list.length === 0);
  return { same, pages, changedParts, css };
}

// ---------------------------------------------------------------------------------------------------------
// Command line

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_RECORD_DIR = join(REPO_ROOT, "src", "lib", "test-fixtures", "pinned-pages");
const MAX_LISTED = 40;
const USAGE = "usage: node scripts/pinned-pages.mjs record|check [--out <folder>] [--name <name>]";
const RE_RECORD_LINE =
  'An intended change of the present look? Re-record: npm run build, then node scripts/pinned-pages.mjs record, and give the reason in the commit message as a line "Pinned pages re-recorded: <reason>".';

/** Up to `MAX_LISTED` lines `label: item`, then how many more. @param {string} label @param {string[]} items */
function listedLines(label, items) {
  const shown = items.slice(0, MAX_LISTED).map((item) => `${label}: ${item}`);
  return items.length > MAX_LISTED ? [...shown, `… and ${items.length - MAX_LISTED} more`] : shown;
}

/** The lines `check` prints for a result. @param {PinnedResult} result @param {number} pageCount */
export function reportLines(result, pageCount) {
  if (result.same) return [`pinned pages: ${pageCount} pages identical, ${result.css.safeAdded} new CSS rules no page uses (allowed)`];
  return [
    "pinned pages: DIFFERENT",
    ...listedLines("page changed", result.pages.changed.map((path) => `${path} (differs in: ${result.changedParts[path].join(", ")})`)),
    ...listedLines("page missing", result.pages.missing),
    ...listedLines("page added", result.pages.added),
    ...listedLines("css rule changed", result.css.changed.map((change) => `${change.rule} (pages: ${change.pages.join(", ")})`)),
    ...listedLines("css rule order changed near", result.css.order),
    ...listedLines("css rule added that may reach existing pages", result.css.unsafeAdded),
    ...listedLines("css statement changed", result.css.statements),
    RE_RECORD_LINE,
  ];
}

/** The value of `--flag <value>` in `argv`, `undefined` when the flag is absent; `null` when it has no value. */
function flagValue(argv, flag) {
  const at = argv.indexOf(flag);
  if (at < 0) return undefined;
  const value = argv[at + 1];
  return value === undefined || value.startsWith("--") ? null : value;
}

function main(argv) {
  const [command, ...flags] = argv;
  const known = ["--out", "--name", "--record-dir"];
  const unknown = flags.filter((argument) => argument.startsWith("--") && !known.includes(argument));
  const values = known.map((flag) => flagValue(flags, flag));
  if ((command !== "record" && command !== "check") || unknown.length > 0 || values.includes(null)) {
    console.error(USAGE);
    return 2;
  }
  const [out, name, recordDir] = values;
  const outDir = resolve(out ?? join(REPO_ROOT, "out"));
  const recordFolder = resolve(recordDir ?? DEFAULT_RECORD_DIR);
  const jsonFile = join(recordFolder, `${name ?? "doctor"}.json`);
  const cssFile = join(recordFolder, `${name ?? "doctor"}.css`);
  if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
    console.error(`pinned pages: ${outDir} is not a folder (run npm run build first)`);
    return 2;
  }

  if (command === "record") {
    const made = recordOf(outDir);
    mkdirSync(recordFolder, { recursive: true });
    writeFileSync(jsonFile, `${JSON.stringify({ schema: made.schema, pages: made.pages }, null, 2)}\n`);
    writeFileSync(cssFile, `${made.css}\n`);
    console.log(`pinned pages: recorded ${Object.keys(made.pages).length} pages and ${made.css.length} characters of CSS in ${recordFolder}`);
    return 0;
  }

  const missing = [jsonFile, cssFile].filter((file) => !existsSync(file));
  if (missing.length > 0) {
    console.error(`pinned pages: no record at ${missing.join(", ")} (node scripts/pinned-pages.mjs record)`);
    return 2;
  }
  const { schema, pages } = JSON.parse(readFileSync(jsonFile, "utf8"));
  if (schema !== RECORD_SCHEMA) {
    console.error(`pinned pages: ${jsonFile} has schema ${schema}, this script reads ${RECORD_SCHEMA}: record again`);
    return 2;
  }
  // A checkout may turn the record's line ends into CRLF: the stylesheet text itself has none.
  const css = readFileSync(cssFile, "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");
  const result = comparePinned(outDir, { pages, css });
  console.log(reportLines(result, Object.keys(pages).length).join("\n"));
  return result.same ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
