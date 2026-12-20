/**
 * The interface-text half of `npm run lint:editor-labels` (plan 39 W3): every Greek text the editor and the
 * dashboard show needs an English entry (`src/lib/ui-text/en/*.ts`), and every English entry needs its Greek text
 * to still exist somewhere in the scanned source (else it is stale).
 *
 * What is scanned: the editor-only folders and libs below (`UI_TEXT_ROOTS`, `UI_TEXT_LIB_FILES`) — never the
 * public site's components, `src/messages`, tests, fixtures or the ui-text folder itself. In each file a small
 * lexer (no parser dependency: TypeScript 7 has no JS API) finds:
 * - string literals ('…', "…", and `…` without `${}`) that contain Greek: each needs an English entry;
 * - template literals with `${}` and Greek: an error — write `ui("… {name} …", { name })` instead;
 * - JSX text with Greek (`<p>Γεια</p>`): an error — write `{ui("Γεια")}`;
 * - a Greek string joined with `+`: an error — one literal with placeholders, so the whole text is one key.
 *
 * Left out on purpose:
 * - a string right after `el:` (`{ el: "Υπηρεσίες", en: "Services" }`): site-text defaults, not interface text;
 * - a line marked `ui-text-keep` (in a comment on that line or the line above): a Greek text that stays Greek in
 *   both languages, e.g. «ΕΛ» on a language button;
 * - a whole file marked `ui-text-keep-file`: Greek content that is not interface text (a document for the Doctor).
 * - regular expressions and comments.
 *
 * One name per thing (RS-UX-FIX-08): a Greek text that still uses a name `src/lib/editor-glossary.ts` retired is a
 * "retired" problem; `lint-editor-labels.mjs` also checks the English of the glossary's names.
 *
 * Coverage of files (RS-EDITOR-EN): a Greek text in any other file under `src/lib`, `src/app` (the `[locale]` pages
 * aside) or `src/worker` is an "unlisted" problem, so a new lib whose messages the editor shows cannot slip past the
 * scan: list it in `UI_TEXT_LIB_FILES`, or name it in `UI_TEXT_NOT_INTERFACE_FILES` with the reason it is content.
 *
 */
import fs from "node:fs";
import path from "node:path";
import { EDITOR_GLOSSARY, retiredNameIn } from "../src/lib/editor-glossary.ts";

/** Greek and Greek Extended letters. */
const GREEK = /[Ͱ-Ͽἀ-῿]/;

/** Folders scanned whole (forward slashes, relative to the repo). */
const UI_TEXT_ROOTS = ["src/app/admin/", "src/app/(control-plane)/", "src/lib/field-specs/"];

/** The Owner's control plane: present in the engine repo, left out of every site repository. */
const CONTROL_PLANE_FOLDER = "src/app/(control-plane)";

/** The editor libs outside those folders whose Greek text the editor or the dashboard shows. */
export const UI_TEXT_LIB_FILES = [
  "block-id.ts",
  "cal-booking-page.ts",
  "color-token-names.ts",
  "command-search.ts",
  "contrast.ts",
  "editor-crumbs.ts",
  "editor-labels.el.ts",
  "editor-shortcuts.ts",
  "editor-style.ts",
  "editor-values.ts",
  "episode-list.ts",
  "field-checks.ts",
  "field-labels.ts",
  "field-spec-helpers.ts",
  "font-check.ts",
  "form-delivery-status.ts",
  "form-ids.ts",
  "form-usage.ts",
  "forms-turnstile.ts",
  "frame-hints.ts",
  "freeform-canvas.ts",
  "history.ts",
  "hours-edit.ts",
  "intro-video.ts",
  "list-rows.ts",
  "media-noun.ts",
  "media-path-check.ts",
  "media-usage.ts",
  "medical-specialty.ts",
  "mobile-status.ts",
  "newsletter-setup.ts",
  "number-draft.ts",
  "outline-dnd.ts",
  "page-labels.ts",
  "page-ops.ts",
  "part-icon-names.ts",
  "picker-search.ts",
  "parts/part-at-path.ts",
  "parts/style-sets.ts",
  "publish-status.ts",
  "rating-check.ts",
  "redirect-check.ts",
  "save-policy.ts",
  "section-guards.ts",
  "section-look-hints.ts",
  "section-ops.ts",
  "section-types.ts",
  "seo-lengths.ts",
  "service-form.ts",
  "site-style.ts",
  "slug-sentences.ts",
  "social-links.ts",
  "staged-media-paths.ts",
  "task-bar-copy.ts",
  "theme-kits.ts",
  "toast-rules.ts",
  "translation-review.ts",
  "variation.ts",
  "video-list.ts",
].map((name) => `src/lib/${name}`);

/** Never scanned, even inside a scanned folder: tests and fixtures. */
const SKIPPED_FILE = /(\.test\.tsx?|\.d\.ts|-fixture\.tsx?)$|\/test-fixtures\//;

const SOURCE_FILE = /\.tsx?$/;

const KEEP_MARKER = "ui-text-keep";
const KEEP_FILE_MARKER = "ui-text-keep-file";

/** Characters after which a `/` starts a regular expression rather than a division. */
const BEFORE_REGEX = new Set(["", "(", ",", "=", "=>", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "~", "^"]);
const KEYWORDS_BEFORE_REGEX = new Set(["return", "typeof", "case", "of", "in", "delete", "void", "throw", "new", "else", "do"]);

/** A `{ el: …` key right before a literal: a site-text default. */
const EL_KEY_BEFORE = /(?:^|[\s{,(])["']?el["']?\s*:\s*$/;

function hasGreek(text) {
  return GREEK.test(text);
}

/** The 1-based line of `index` in `source`, from the line starts. */
function lineAt(lineStarts, index) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (lineStarts[middle] <= index) low = middle;
    else high = middle - 1;
  }
  return low + 1;
}

/** The escapes a quoted literal may hold, read as the text they stand for (enough to match a Greek key). */
function unescape(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/gs, (whole, code) => {
    if (code.startsWith("u{")) return String.fromCodePoint(parseInt(code.slice(2, -1), 16));
    if (code.startsWith("u") && code.length === 5) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (code.startsWith("x") && code.length === 3) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (code === "n") return "\n";
    if (code === "t") return "\t";
    if (code === "\n" || code === "\r") return "";
    return code;
  });
}

/**
 * The lexer: walks `source` once and returns its literals (`strings`, `templates`) and `masked`, the source with
 * every comment, literal and regular expression blanked (newlines kept), for the JSX-text and `+` checks.
 */
function lex(source) {
  const masked = source.split("");
  const strings = [];
  const templates = [];
  /** Open template literals whose `${…}` is being read: each knows the brace depth its expression closes at. */
  const templateStack = [];
  let braceDepth = 0;
  let previous = "";
  let previousWord = "";
  let index = 0;

  const blank = (from, to) => {
    for (let at = from; at < to; at++) if (masked[at] !== "\n" && masked[at] !== "\r") masked[at] = " ";
  };

  /** Reads template text from `from` up to its closing backtick or the next `${`. */
  const readTemplate = (from, template) => {
    let at = from;
    let text = "";
    while (at < source.length) {
      const ch = source[at];
      if (ch === "\\") {
        text += source.slice(at, at + 2);
        at += 2;
        continue;
      }
      if (ch === "`") {
        template.parts.push(text);
        blank(from, at + 1);
        return { at: at + 1, ended: true };
      }
      if (ch === "$" && source[at + 1] === "{") {
        template.parts.push(text);
        template.hasExpression = true;
        blank(from, at + 2);
        return { at: at + 2, ended: false };
      }
      text += ch;
      at++;
    }
    template.parts.push(text);
    blank(from, at);
    return { at, ended: true };
  };

  const finishTemplate = (template, end) => {
    const parts = template.parts.map(unescape);
    // A stylesheet in a template (`const STYLES = \`…\``) may say something in Greek in a CSS comment: not shown.
    const shown = parts.map((part) => part.replace(/\/\*[\s\S]*?\*\//g, ""));
    if (!shown.some(hasGreek)) return;
    if (template.hasExpression) templates.push({ text: parts.join("${…}"), start: template.start, end });
    else strings.push({ text: parts[0], start: template.start, end });
  };

  while (index < source.length) {
    const ch = source[index];
    const next = source[index + 1];

    if (ch === "/" && next === "/") {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      blank(index, stop);
      index = stop;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      blank(index, stop);
      index = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let at = index + 1;
      while (at < source.length && source[at] !== ch && source[at] !== "\n") at += source[at] === "\\" ? 2 : 1;
      // No closing quote on the line: an apostrophe in JSX text, not a literal.
      if (source[at] !== ch) {
        previous = ch;
        index++;
        continue;
      }
      const text = unescape(source.slice(index + 1, at));
      if (hasGreek(text)) strings.push({ text, start: index, end: at + 1 });
      blank(index, at + 1);
      previous = '"';
      previousWord = "";
      index = at + 1;
      continue;
    }
    if (ch === "`") {
      const template = { parts: [], hasExpression: false, start: index, depth: braceDepth };
      const read = readTemplate(index + 1, template);
      index = read.at;
      if (read.ended) finishTemplate(template, index);
      else templateStack.push(template);
      previous = '"';
      previousWord = "";
      continue;
    }
    if (ch === "/" && (BEFORE_REGEX.has(previous) || KEYWORDS_BEFORE_REGEX.has(previousWord))) {
      let at = index + 1;
      let inClass = false;
      while (at < source.length && source[at] !== "\n") {
        const current = source[at];
        if (current === "/" && !inClass) break;
        if (current === "[") inClass = true;
        if (current === "]") inClass = false;
        at += current === "\\" ? 2 : 1;
      }
      if (source[at] === "/") {
        while (/[a-z]/i.test(source[at + 1] ?? "")) at++;
        blank(index, at + 1);
        previous = "/";
        previousWord = "";
        index = at + 1;
        continue;
      }
    }
    if (ch === "{") braceDepth++;
    if (ch === "}") {
      const open = templateStack[templateStack.length - 1];
      if (open && open.depth === braceDepth) {
        // The end of a `${…}`: the template's text goes on.
        masked[index] = " ";
        const read = readTemplate(index + 1, open);
        index = read.at;
        if (read.ended) {
          templateStack.pop();
          finishTemplate(open, index);
        }
        previous = '"';
        continue;
      }
      braceDepth--;
    }
    if (/\s/.test(ch)) {
      index++;
      continue;
    }
    if (/[\w$]/.test(ch)) {
      let at = index;
      while (at < source.length && /[\w$]/.test(source[at])) at++;
      previousWord = source.slice(index, at);
      previous = "a";
      index = at;
      continue;
    }
    // `=>` before a `/` starts a regular expression; a lone `>` (a JSX tag's end) does not.
    previous = ch === ">" && source[index - 1] === "=" ? "=>" : ch;
    previousWord = "";
    index++;
  }
  return { masked: masked.join(""), strings, templates };
}

/** Greek text left in the code once literals and comments are blanked: JSX text, between `>`/`}` and `<`/`{`. */
function jsxTexts(masked) {
  const found = [];
  const boundary = new Set(["<", ">", "{", "}"]);
  let index = 0;
  while (index < masked.length) {
    if (!GREEK.test(masked[index])) {
      index++;
      continue;
    }
    let start = index;
    while (start > 0 && !boundary.has(masked[start - 1])) start--;
    let end = index;
    while (end < masked.length && !boundary.has(masked[end])) end++;
    found.push({ text: masked.slice(start, end).replace(/\s+/g, " ").trim(), start: index, end });
    index = end;
  }
  return found;
}

/** Whether the literal at `start` is the Greek half of a site text (`{ el: "…" }`). */
function isElDefault(source, start) {
  return EL_KEY_BEFORE.test(source.slice(Math.max(0, start - 40), start));
}

/** The first non-space character before `index` (or after `end`) in the masked code. */
function neighbour(masked, index, step) {
  for (let at = index; at >= 0 && at < masked.length; at += step) {
    if (!/\s/.test(masked[at])) return masked[at];
  }
  return "";
}

/**
 * Everything one source file says about interface text: `texts` are its Greek string literals (keys), each with
 * `exempt` when an entry is not needed (a site-text default or a kept line); `problems` are what must change.
 */
export function scanUiText(source) {
  if (source.includes(KEEP_FILE_MARKER)) return { keptFile: true, texts: [], problems: [] };
  const lineStarts = [0];
  for (let at = 0; at < source.length; at++) if (source[at] === "\n") lineStarts.push(at + 1);
  const lines = source.split("\n");
  const kept = (line) => lines[line - 1]?.includes(KEEP_MARKER) || lines[line - 2]?.includes(KEEP_MARKER) || false;

  const { masked, strings, templates } = lex(source);
  const texts = [];
  const problems = [];
  for (const literal of strings) {
    const line = lineAt(lineStarts, literal.start);
    const exempt = isElDefault(source, literal.start) || kept(line);
    texts.push({ text: literal.text, line, exempt });
    const joined = neighbour(masked, literal.start - 1, -1) === "+" || neighbour(masked, literal.end, 1) === "+";
    if (joined && !exempt) problems.push({ kind: "joined", text: literal.text, line });
  }
  for (const template of templates) {
    const line = lineAt(lineStarts, template.start);
    if (!kept(line) && !isElDefault(source, template.start)) problems.push({ kind: "template", text: template.text, line });
  }
  for (const jsx of jsxTexts(masked)) {
    const line = lineAt(lineStarts, jsx.start);
    if (!kept(line)) problems.push({ kind: "jsx", text: jsx.text, line });
  }
  return { keptFile: false, texts, problems };
}

/** Every scanned file under `root` (the repo), as forward-slash paths relative to it. */
export function listUiTextFiles(root) {
  const files = [];
  const walk = (relative) => {
    const absolute = path.join(root, relative);
    if (!fs.existsSync(absolute)) return;
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      const child = `${relative}${entry.name}`;
      if (entry.isDirectory()) walk(`${child}/`);
      else if (SOURCE_FILE.test(entry.name) && !SKIPPED_FILE.test(child)) files.push(child);
    }
  };
  for (const folder of UI_TEXT_ROOTS) walk(folder);
  for (const file of UI_TEXT_LIB_FILES) if (fs.existsSync(path.join(root, file))) files.push(file);
  return [...new Set(files)].sort();
}

/**
 * Where an unlisted file could hide interface text: the libs, the app routes and the worker (the public site's
 * components and `[locale]` pages are site content by definition, and the scanned folders are scanned whole).
 */
const UNLISTED_SCOPE = ["src/lib/", "src/app/", "src/worker/"];

/** Never an interface text: the English entries themselves, and the public site's pages. */
const UNLISTED_SKIPPED = /^src\/lib\/ui-text\/|^src\/app\/\[locale\]\//;

/**
 * Files outside the scan that hold Greek texts and are not interface texts, each with why. Any other file under
 * `UNLISTED_SCOPE` with a Greek text fails the check ("unlisted"): it either shows that text in the editor (add the
 * file to `UI_TEXT_LIB_FILES` and write the English) or is content (add it here, with the reason). This is how the
 * check tells the editor's own words from what the Doctor's site shows.
 */
export const UI_TEXT_NOT_INTERFACE_FILES = {
  "src/app/global-error.tsx": "the public site's error page: site text in Greek",
  "src/app/global-not-found.tsx": "the public site's not-found page: site text in Greek",
  "src/lib/slug.ts": "a Greek-to-Latin letter table that makes slugs",
  "src/lib/text-fold.ts": "folds Greek letters for matching, shows nothing",
  "src/lib/not-found-copy.ts": "the public site's not-found texts (Greek half of each pair)",
  "src/lib/page-kinds.ts": "the title and sample words a new page of a kind starts with: site content",
  "src/lib/parts/new-part.ts": "the sample words a new part starts with: site content",
  "src/lib/parts/starters.ts": "the sample words of a new component's starters: site content",
  "src/lib/parts/sources.ts": "a brand name (Χρυσός Οδηγός) in a table of presence links",
  "src/lib/parts/components.ts": "an English developer sentence that names a Greek label",
  "src/lib/section-docs.ts": "generates the English developer docs; Greek only names the editor's labels",
  "src/lib/site-repo-paths.ts": "a file name of the site repository, never shown",
  "src/lib/docs-map.ts": "the file names of the Greek manuals, never shown",
  "src/worker/email.ts": "the form notification e-mail the site owner reads, always in Greek like the form's own labels: site content",
  "src/worker/brevo-keepalive.ts": "the warning e-mail the site owner reads when Brevo refuses the site's key, always in Greek like the form notification: site content",
  "src/worker/brevo-idle-reminder.ts": "the reminder e-mail the site owner reads three times a year to log in to Brevo, always in Greek like the form notification: site content",
};

/** The files in `UNLISTED_SCOPE` that are neither scanned nor in `UI_TEXT_NOT_INTERFACE_FILES` but have a Greek text. */
export function unlistedGreekFiles(root, scanned) {
  const unlisted = [];
  const walk = (relative) => {
    const absolute = path.join(root, relative);
    if (!fs.existsSync(absolute)) return;
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      const child = `${relative}${entry.name}`;
      if (entry.isDirectory()) walk(`${child}/`);
      else if (isUnlistedCandidate(child, scanned)) {
        const scan = scanUiText(fs.readFileSync(path.join(root, child), "utf8"));
        const first = scan.texts.find((text) => !text.exempt) ?? scan.problems[0];
        if (first) unlisted.push({ file: child, line: first.line, kind: "unlisted", text: first.text });
      }
    }
  };
  for (const folder of UNLISTED_SCOPE) walk(folder);
  return unlisted;
}

function isUnlistedCandidate(file, scanned) {
  if (!SOURCE_FILE.test(file) || SKIPPED_FILE.test(file) || UNLISTED_SKIPPED.test(file)) return false;
  return !scanned.has(file) && !Object.hasOwn(UI_TEXT_NOT_INTERFACE_FILES, file);
}

/** `{name}` placeholder names, sorted. */
function placeholders(text) {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort().join(",");
}

/**
 * The whole check. `sources` maps each scanned file to its source; `english` is Greek → English; `only` (a path
 * prefix) reports just those files — one folder's view of its own work. Every file's texts count for the stale
 * check. Returns the problems (each with `file`, `line`, `kind`, `text`).
 */
/**
 * @param {{ sources: Record<string, string>, english: Record<string, string>, only?: string | null, checkStale?: boolean }} options
 */
export function checkUiText({ sources, english, only = null, checkStale = true }) {
  // A glossary name is the reference of the glossary's own English check, so its entry is never stale even when no text shows it alone («Πρόγραμμα περιήγησης»).
  const seen = new Set(EDITOR_GLOSSARY.map((entry) => entry.name));
  const problems = [];
  for (const [file, source] of Object.entries(sources)) {
    const scan = scanUiText(source);
    for (const text of scan.texts) seen.add(text.text);
    if (only && !file.startsWith(only)) continue;
    for (const problem of scan.problems) problems.push({ file, ...problem });
    for (const text of scan.texts) {
      if (!text.exempt && !Object.hasOwn(english, text.text)) problems.push({ file, kind: "missing", text: text.text, line: text.line });
      const retired = text.exempt ? null : retiredNameIn(text.text);
      if (retired) problems.push({ file, kind: "retired", text: `«${retired.retired}» → «${retired.use}»`, line: text.line });
    }
  }
  for (const [greek, value] of Object.entries(english)) {
    if (!seen.has(greek)) {
      if (checkStale) problems.push({ file: "src/lib/ui-text/en", line: 0, kind: "stale", text: greek });
    } else if (placeholders(greek) !== placeholders(value)) problems.push({ file: "src/lib/ui-text/en", line: 0, kind: "placeholders", text: greek });
  }
  return { problems };
}

/** What each kind of problem asks for, in the lint's report. */
export const PROBLEM_HINTS = {
  missing: "no English entry (add it to the area's file in src/lib/ui-text/en/)",
  template: "Greek template literal: use ui(\"… {name} …\", { name })",
  jsx: "Greek JSX text: wrap it as {ui(\"…\")}",
  joined: "Greek text joined with +: one literal with {placeholders}",
  stale: "English entry whose Greek text is no longer in the source",
  placeholders: "the English entry's {placeholders} differ from the Greek text's",
  retired: "a name the glossary retired: write the glossary's name (src/lib/editor-glossary.ts)",
  unlisted: "Greek text in a file the scan does not cover: add the file to UI_TEXT_LIB_FILES (it is shown) or to UI_TEXT_NOT_INTERFACE_FILES with the reason (it is content)",
};

/**
 * Reads the repo's scanned files and runs `checkUiText`.
 * @param {string} root
 * @param {Record<string, string>} english
 * @param {string | null} [only]
 */
export function checkRepoUiText(root, english, only = null) {
  const sources = {};
  const files = listUiTextFiles(root);
  for (const file of files) sources[file] = fs.readFileSync(path.join(root, file), "utf8");
  const unlisted = unlistedGreekFiles(root, new Set(files)).filter((problem) => !only || problem.file.startsWith(only));
  // A site repository carries the English entries but not the Owner's control plane (RESTORIA_ONLY_PATHS), so the
  // control plane's entries would all look stale there: the stale check runs only where the control plane exists.
  const checkStale = fs.existsSync(path.join(root, CONTROL_PLANE_FOLDER));
  const checked = checkUiText({ sources, english, only, checkStale });
  return { problems: [...checked.problems, ...unlisted], fileCount: files.length };
}
