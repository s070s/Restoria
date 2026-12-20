/**
 * Which test files a change can affect (plan 54, `npm run test:changed`): the changed test files, every test file
 * that imports a changed file directly or through other files, and the tests that read a changed file by name.
 *
 * The import graph is built by reading import specifiers (`import … from`, `export … from`, `import()`, `require()`),
 * relative ones and the `@/` alias of tsconfig (`@/x` = `src/x`); a type-only import is no edge (the tests run
 * without types). A few changes reach tests in ways no import shows,
 * so they run every test instead (`needsFullRun`): the packages, tsconfig, a test helper or fixture, and this
 * selector itself. Tests that walk the source folders (`isFolderScanner`) run whenever a source file changes.
 *
 * Pure: the caller (`scripts/test-changed.mjs`) lists the files and reads their text, so
 * `src/lib/test-impact.test.ts` can run it on a few strings.
 */
import { posix } from "node:path";

/** The file extensions an import specifier may leave out, in the order a module resolver tries them. */
const MODULE_EXTENSIONS = [".ts", ".tsx", ".mts", ".mjs", ".js", ".cjs", ".json"];

/** Files whose text is read for imports. */
const CODE_FILE = /\.(ts|tsx|mts|mjs|js|cjs)$/;

/** A test file, as `npm test` names them. */
const TEST_FILE = /\.test\.ts$/;

/** Every import specifier form the code uses: `from "x"`, `import "x"`, `import("x")`, `require("x")`. */
const SPECIFIER_PATTERN = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"'\n]+)["']/g;

/** The tsconfig path alias: `@/lib/x` is `src/lib/x`. */
const ALIAS_PREFIX = "@/";
const ALIAS_FOLDER = "src/";

/** Changes that reach every test, or that this graph cannot follow: run the whole suite. */
const FULL_RUN_FILES = new Set(["package.json", "package-lock.json", "scripts/test-impact.mjs", "scripts/test-changed.mjs"]);
const FULL_RUN_PATTERNS = [
  /^tsconfig[^/]*\.json$/,
  // The test helpers and fixtures: shared by many tests, sometimes read by path rather than imported.
  /(^|\/)test-fixtures\//,
  /(^|\/)[^/]*(test-kit|fixture|test-images)[^/]*$/,
  // The generated files every test run makes first (`pretest`).
  /^scripts\/ensure-generated-[^/]*$/,
];

/** A test that reads the source folders itself (lists a folder and names `src`), so any source change may touch it. */
const FOLDER_LISTING = /\breaddirSync\b|\breaddir\(|\bglobSync\b/;
const SOURCE_FOLDER_NAMED = /["'`]src["'`/]|\bSRC\b|process\.cwd\(\)|import\.meta\.(dirname|url)/;

/** Whether a change to `file` (a repository path with `/`) means running every test. */
export function needsFullRun(file) {
  if (FULL_RUN_FILES.has(file)) return true;
  return FULL_RUN_PATTERNS.some((pattern) => pattern.test(file));
}

/** Whether a test's text shows that it walks the source folders. */
export function isFolderScanner(text) {
  return FOLDER_LISTING.test(text) && SOURCE_FOLDER_NAMED.test(text);
}

/**
 * A type-only import or re-export (`import type { X } from "y"`): the tests run without type checking (`tsx`), so
 * such a file cannot change a test's result — `tsc` in the full checks catches a type error.
 */
const TYPE_ONLY_IMPORT = /\b(?:import|export)\s+type\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s*from\s*["'][^"'\n]+["']/g;

/**
 * The import specifiers in a file's text, in order (duplicates kept), type-only imports left out unless
 * `includeTypeOnly` (the site build type-checks, so a file only a type import names still has to be kept).
 */
export function importSpecifiers(text, { includeTypeOnly = false } = {}) {
  const runtimeText = includeTypeOnly ? text : text.replace(TYPE_ONLY_IMPORT, "");
  return [...runtimeText.matchAll(SPECIFIER_PATTERN)].map((match) => match[1]);
}

/** The candidate paths of `base` (no extension tried yet): itself, with each extension, `.js` written for `.ts`, an index. */
function candidatePaths(base) {
  const candidates = [base, ...MODULE_EXTENSIONS.map((extension) => base + extension)];
  // TypeScript lets `./x.js` name `./x.ts`.
  const jsMatch = /\.(m?)js$/.exec(base);
  if (jsMatch) candidates.push(base.slice(0, -jsMatch[0].length) + (jsMatch[1] ? ".mts" : ".ts"), base.slice(0, -jsMatch[0].length) + ".tsx");
  candidates.push(...MODULE_EXTENSIONS.map((extension) => `${base}/index${extension}`));
  return candidates;
}

/**
 * The repository file that `specifier`, written in `fromFile`, names; `null` for a package or a file not in `files`.
 * Paths are repository paths with `/`.
 */
export function resolveSpecifier(fromFile, specifier, files) {
  let base;
  if (specifier.startsWith(ALIAS_PREFIX)) base = ALIAS_FOLDER + specifier.slice(ALIAS_PREFIX.length);
  else if (specifier.startsWith("./") || specifier.startsWith("../")) base = posix.join(posix.dirname(fromFile), specifier);
  else return null;
  base = base.replace(/[?#].*$/, "");
  for (const candidate of candidatePaths(base)) {
    if (files.has(candidate)) return candidate;
  }
  return null;
}

/**
 * Who imports each file: a map from a file to the files whose imports name it. `texts` maps each code file to read
 * (repository path) to its text; `files` is every file of the repository (an import may name a JSON or content file).
 */
export function importersGraph(texts, files) {
  const importers = new Map();
  for (const [file, text] of texts) {
    for (const specifier of importSpecifiers(text)) {
      const target = resolveSpecifier(file, specifier, files);
      if (target === null || target === file) continue;
      if (!importers.has(target)) importers.set(target, new Set());
      importers.get(target).add(file);
    }
  }
  return importers;
}

/** `start` and every file that imports one of them, directly or through other files (a breadth-first walk). */
export function dependentsOf(start, importers) {
  const reached = new Set(start);
  const queue = [...start];
  while (queue.length > 0) {
    const file = queue.shift();
    for (const importer of importers.get(file) ?? []) {
      if (reached.has(importer)) continue;
      reached.add(importer);
      queue.push(importer);
    }
  }
  return reached;
}

/** Escapes `text` for use inside a regular expression. */
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The files that name a changed file in a string, e.g. a test that reads `"../../docs/developer/SECTION-PROPS.md"` or
 * `join(…, "example-doctor.json")`: the file name right after a quote or a `/` and right before a quote. A name in a
 * comment (`` `schema.ts` ``) does not count, or every file that mentions one would run.
 */
export function filesNaming(changed, texts) {
  const names = [...new Set(changed.map((file) => posix.basename(file)))];
  if (names.length === 0) return [];
  const named = new RegExp(`["'/](${names.map(escapeRegex).join("|")})["']`);
  const naming = [];
  for (const [file, text] of texts) {
    if (named.test(text)) naming.push(file);
  }
  return naming;
}

/**
 * The tests to run for `changed` (repository paths): `{ full: true, reason }` when the whole suite must run, else
 * `{ full: false, tests }` (sorted; empty when no test is affected). `tests` is every test file `npm test` runs;
 * `texts` and `files` are as in `importersGraph`.
 */
export function selectTests({ changed, tests, texts, files }) {
  const fullRunFile = changed.find(needsFullRun);
  if (fullRunFile !== undefined) return { full: true, reason: `${fullRunFile} changed` };
  const testSet = new Set(tests);
  const importers = importersGraph(texts, files);
  const start = [...changed, ...filesNaming(changed, texts)];
  const selected = new Set([...dependentsOf(start, importers)].filter((file) => testSet.has(file)));
  // A changed source file (not a test) may be found by the tests that walk the source folders.
  const sourceChanged = changed.some((file) => CODE_FILE.test(file) && !TEST_FILE.test(file));
  if (sourceChanged) {
    for (const test of tests) if (isFolderScanner(texts.get(test) ?? "")) selected.add(test);
  }
  return { full: false, tests: [...selected].sort() };
}

/**
 * The test files the `test` script of package.json names: its `--test` arguments are folder globs whose last part
 * may hold `*` (`src/lib/*.test.ts`), matched against `files`. One source of truth for what `npm test` runs.
 */
export function testFilesOf(testScript, files) {
  const patterns = [...testScript.matchAll(/"([^"]+)"|(\S+)/g)]
    .map((match) => match[1] ?? match[2])
    .filter((argument) => argument.endsWith(".ts"));
  const matchers = patterns.map((pattern) => {
    const folder = posix.dirname(pattern);
    const nameRegex = new RegExp(`^${escapeRegex(posix.basename(pattern)).replace(/\\\*/g, "[^/]*")}$`);
    return (file) => posix.dirname(file) === folder && nameRegex.test(posix.basename(file));
  });
  return [...files].filter((file) => matchers.some((matches) => matches(file))).sort();
}

/** The folders whose code files are read for imports. */
const GRAPH_FOLDERS = ["src", "scripts", "workers"];

/** Whether `file` (a repository path) is a code file of the import graph, whose text the caller reads. */
export function isGraphFile(file) {
  return GRAPH_FOLDERS.some((folder) => file.startsWith(`${folder}/`)) && CODE_FILE.test(file);
}
