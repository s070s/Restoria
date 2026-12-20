/**
 * Which tracked files a site repository needs (RS-SITE-LEAN-FILES): the engine's publish and «Αναβάθμιση μηχανής…» write
 * only this keep set to a site repo, so a site carries what its build, its Worker, its npm scripts and its own tests
 * use, and nothing of the editor.
 *
 * `siteKeepSet` decides keep or drop, with a reason, for every file. Code files are followed from their roots (the
 * routes, the runtime folders, the root config files and the files the kept npm scripts name) through their imports,
 * type-only imports included (the site build type-checks); a test is kept when everything it imports is kept and it
 * reads no file of an editor-only folder by its path.
 *
 * The command line (`npx tsx scripts/site-keep-set.mjs --repo <path> [--table | --dropped]`) is read-only: it runs only
 * `git ls-files` and reads the repository's files.
 *
 * Pure otherwise: the caller lists the files and reads their text, and passes `RESTORIA_ONLY_PATHS` and `RESTORIA_ONLY_NPM_SCRIPTS`
 * of `src/lib/site-repo-paths.ts` in as data (this module runs with plain node).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildCheckPlan } from "./check-plan.mjs";
import { importSpecifiers, resolveSpecifier } from "./test-impact.mjs";

/** Folders that belong to the editor and are not in `RESTORIA_ONLY_PATHS`: `src/app/admin` is its component library, no route since plan 62. */
const EDITOR_ONLY_PREFIXES = ["src/app/admin/", "scripts/e2e-fixtures/", ".claude/"];

/**
 * Kept as they are: the licence, the top docs, the shadcn config; `docs/**` is already curated by `RESTORIA_ONLY_PATHS`.
 * The licence and the third-party notices travel into every site (AUD-24-a-002, b-002).
 */
const DECIDED_KEEP = new Set([
  "LICENSE",
  "README.md",
  "AGENTS.md",
  "CLAUDE.md",
  "components.json",
  ".env.example",
  "public/third-party-notices.txt",
]);
const DECIDED_KEEP_PREFIXES = ["docs/"];

const CODE_FILE = /\.(ts|tsx|mts|mjs|js|cjs)$/;
const TEST_FILE = /\.test\.(ts|tsx|mjs)$/;

/** The Next.js file names that make a route, whatever their code extension. */
const ROUTE_FILE_NAMES = new Set([
  "page", "layout", "not-found", "error", "global-error", "loading", "template", "default", "route",
  "sitemap", "robots", "manifest", "icon", "apple-icon", "opengraph-image", "twitter-image", "forbidden", "unauthorized",
]);
const ROUTE_EXCLUDED_PREFIXES = ["src/app/(control-plane)/", "src/app/admin/"];

const RUNTIME_PREFIXES = ["src/worker/", "src/i18n/", "src/types/"];
const RUNTIME_FILE = /^src\/(?:instrumentation[^/]*\.ts|proxy\.ts|middleware\.ts)$/;

/** A script path in an npm script's command, e.g. `node scripts/x.mjs` or `tsx scripts/y.mjs`. */
const NPM_SCRIPT_PATH = /\bscripts\/[\w./-]+\.(?:mjs|cjs|js|ts|mts)\b/g;

const FIXTURE_FOLDER = "test-fixtures/";

/** A call that reads a file or builds its path, with arguments that hold no further call: `join(SRC, "app", "admin")`. */
const PATH_CALL = /\b(?:read\w*|join|resolve|URL)\s*\(([^()]*)\)/g;
const STRING_ARGUMENT = /(["'`])([^"'`\n]*)\1/g;

const isUnder = (file, prefixes) => prefixes.some((prefix) => file.startsWith(prefix));

/** The `test-fixtures/<name>` part of a path, or `null` when the file is not in a fixture folder. */
function fixtureKeyOf(file) {
  const nestedAt = file.indexOf(`/${FIXTURE_FOLDER}`);
  const folderAt = file.startsWith(FIXTURE_FOLDER) ? 0 : nestedAt + 1;
  if (folderAt === 0 && nestedAt === -1 && !file.startsWith(FIXTURE_FOLDER)) return null;
  const afterFolder = file.slice(folderAt + FIXTURE_FOLDER.length);
  return FIXTURE_FOLDER + afterFolder.split("/")[0];
}

/** Whether `file` is a code file the closure follows: source, scripts or a root config file. */
function isFollowedCode(file) {
  if (!CODE_FILE.test(file)) return false;
  return file.startsWith("src/") || file.startsWith("scripts/") || !file.includes("/");
}

function rootReasonOf(file) {
  if (file.startsWith("src/app/") && !isUnder(file, ROUTE_EXCLUDED_PREFIXES)) {
    const nameWithoutExtension = posix.basename(file).replace(/\.[^.]+$/, "");
    if (ROUTE_FILE_NAMES.has(nameWithoutExtension)) return "route";
  }
  if (isUnder(file, RUNTIME_PREFIXES) || RUNTIME_FILE.test(file)) return "runtime";
  if (!file.includes("/")) return "config";
  return null;
}

/**
 * Whether a test's text reads a file or folder of `EDITOR_ONLY_PREFIXES` by its path, which no import shows. The string
 * arguments of one path call are joined; the result may start at the repository root, at `src/`, or at the test's own
 * folder. A path that is only listed (not an argument of such a call) does not count.
 */
function readsEditorPath(file, text) {
  for (const [, argumentList] of text.matchAll(PATH_CALL)) {
    const segments = [...argumentList.matchAll(STRING_ARGUMENT)].map((match) => match[2]);
    if (segments.length === 0) continue;
    const joined = posix.join(...segments);
    const candidates = [joined, posix.join("src", joined), posix.join(posix.dirname(file), joined)];
    // The added "/" makes a folder itself match its own prefix.
    if (candidates.some((candidate) => isUnder(`${candidate}/`, EDITOR_ONLY_PREFIXES))) return true;
  }
  return false;
}

/** The scripts a site's own `npm run check` runs directly (`node scripts/bundle-budget.mjs`), as the plan names them. */
function checkPlanScriptPaths() {
  const stages = buildCheckPlan({ hasEditorLabels: false });
  const args = stages.flatMap((stage) => stage.steps.flatMap((step) => step.args));
  return args.filter((argument) => /^scripts\/[\w./-]+\.(?:mjs|cjs|js|ts|mts)$/.test(argument));
}

/** The repository paths named by the npm scripts that are not Restoria-only, and by the check plan. */
function npmScriptPaths(npmScripts, restoriaOnlyNpmScripts) {
  const paths = new Set(checkPlanScriptPaths());
  for (const [name, command] of Object.entries(npmScripts ?? {})) {
    if (restoriaOnlyNpmScripts.includes(name)) continue;
    for (const match of String(command).matchAll(NPM_SCRIPT_PATH)) paths.add(match[0]);
  }
  return paths;
}

/**
 * Keep or drop, with a reason, for every file of `files` (repository paths with `/`).
 * `readText(path)` is called for code files only; `npmScripts` is package.json's scripts object.
 * @returns {Map<string, { keep: boolean, reason: string }>}
 */
export function siteKeepSet({ files, readText, npmScripts, restoriaOnlyPaths, restoriaOnlyNpmScripts }) {
  const fileSet = new Set(files);
  const decisions = new Map();
  const keep = (file, reason) => decisions.set(file, { keep: true, reason });
  const drop = (file, reason) => decisions.set(file, { keep: false, reason });

  const texts = new Map();
  const textOf = (file) => {
    if (!texts.has(file)) texts.set(file, readText(file));
    return texts.get(file);
  };
  const importsOf = (file) =>
    importSpecifiers(textOf(file), { includeTypeOnly: true })
      .map((specifier) => resolveSpecifier(file, specifier, fileSet))
      .filter((target) => target !== null && target !== file);

  // 1-3: what is dropped or kept without looking at code, and which files the closure decides.
  const codeFiles = new Set();
  const fixtureFiles = [];
  for (const file of files) {
    if (restoriaOnlyPaths.some((path) => file === path || file.startsWith(`${path}/`))) drop(file, "restoria-only");
    else if (isUnder(file, EDITOR_ONLY_PREFIXES)) drop(file, "editor-only");
    else if (DECIDED_KEEP.has(file) || isUnder(file, DECIDED_KEEP_PREFIXES)) keep(file, "decided");
    else if (fixtureKeyOf(file) !== null) fixtureFiles.push(file);
    else if (isFollowedCode(file)) codeFiles.add(file);
    else keep(file, "not-code");
  }

  // Closure from the roots (tests are never roots).
  const queue = [];
  const markRoot = (file, reason) => {
    if (reason === null || !codeFiles.has(file) || decisions.has(file) || TEST_FILE.test(file)) return;
    keep(file, reason);
    queue.push(file);
  };
  const scriptPaths = npmScriptPaths(npmScripts, restoriaOnlyNpmScripts);
  for (const file of codeFiles) markRoot(file, rootReasonOf(file) ?? (scriptPaths.has(file) ? "npm-script" : null));
  while (queue.length > 0) {
    const file = queue.shift();
    for (const target of importsOf(file)) {
      if (!codeFiles.has(target) || decisions.has(target)) continue;
      keep(target, "imported");
      queue.push(target);
    }
  }

  // Tests: kept when everything they import is kept (or a fixture, or a helper that itself only imports such files).
  const isKept = (file) => decisions.get(file)?.keep === true;
  // A test helper is a file only tests (or other helpers) import: a module a dropped editor file also imports is not one.
  const nonTestImporters = new Map();
  for (const file of files) {
    if (!CODE_FILE.test(file) || TEST_FILE.test(file) || fixtureKeyOf(file) !== null) continue;
    for (const target of importsOf(file)) {
      if (!nonTestImporters.has(target)) nonTestImporters.set(target, []);
      nonTestImporters.get(target).push(file);
    }
  }
  const helperChecks = new Map();
  const isHelper = (file) => {
    if (helperChecks.has(file)) return helperChecks.get(file);
    helperChecks.set(file, true); // a cycle of helpers counts as fine; an importer that is no helper turns it false
    const importers = nonTestImporters.get(file) ?? [];
    const result = importers.every((importer) => codeFiles.has(importer) && !isKept(importer) && isHelper(importer));
    helperChecks.set(file, result);
    return result;
  };
  // A fixture folder is fine when nothing its code imports is dropped (a dropped import would break a site that kept it).
  const fixtureCode = new Map();
  for (const file of fixtureFiles) {
    if (!CODE_FILE.test(file)) continue;
    const key = fixtureKeyOf(file);
    if (!fixtureCode.has(key)) fixtureCode.set(key, []);
    fixtureCode.get(key).push(file);
  }
  const fixtureChecks = new Map();
  const fixtureOkay = (key) => {
    if (fixtureChecks.has(key)) return fixtureChecks.get(key);
    fixtureChecks.set(key, true); // a cycle counts as fine; a dropped import below turns it false
    const okay = (fixtureCode.get(key) ?? []).every((file) => importsOf(file).every(targetOkay));
    fixtureChecks.set(key, okay);
    return okay;
  };
  const helperOkay = new Map();
  const targetOkay = (target) => {
    if (decisions.get(target)?.keep === false) return false;
    if (fixtureKeyOf(target) !== null) return fixtureOkay(fixtureKeyOf(target));
    if (isKept(target) || !codeFiles.has(target)) return true;
    if (decisions.has(target) || TEST_FILE.test(target) || !isHelper(target)) return false;
    if (helperOkay.has(target)) return helperOkay.get(target);
    helperOkay.set(target, true); // a cycle of helpers counts as fine; a dropped import below turns it false
    const okay = importsOf(target).every(targetOkay);
    helperOkay.set(target, okay);
    return okay;
  };
  const keepWithHelpers = (file, reason) => {
    keep(file, reason);
    for (const target of importsOf(file)) {
      if (codeFiles.has(target) && !decisions.has(target) && !TEST_FILE.test(target)) keepWithHelpers(target, "imported");
    }
  };
  const pendingTests = [...codeFiles].filter((file) => TEST_FILE.test(file) && !decisions.has(file));
  const fixtureKeys = new Set(fixtureFiles.map(fixtureKeyOf));
  /** Whether a kept file imports a file of the fixture folder `key` or names it in its text. */
  const keptFileNames = (key) => [...codeFiles].some((file) => isKept(file) && (importsOf(file).some((target) => fixtureKeyOf(target) === key) || textOf(file).includes(key)));
  /** Keeps a named fixture folder, and the modules its code imports that nothing else keeps. */
  const keepFixture = (key) => {
    for (const file of fixtureFiles.filter((candidate) => fixtureKeyOf(candidate) === key)) keep(file, "fixture");
    for (const file of fixtureCode.get(key) ?? []) {
      for (const target of importsOf(file)) {
        const targetKey = fixtureKeyOf(target);
        if (targetKey !== null && targetKey !== key && !decisions.has(target)) keepFixture(targetKey);
        if (codeFiles.has(target) && !decisions.has(target) && !TEST_FILE.test(target)) keepWithHelpers(target, "imported");
      }
    }
  };
  /** Whether a test's text names a fixture folder that would break a site (it imports a dropped file). */
  const namesBrokenFixture = (file) => [...fixtureKeys].some((key) => textOf(file).includes(key) && !fixtureOkay(key));
  let changed = true;
  while (changed) {
    changed = false;
    helperOkay.clear();
    fixtureChecks.clear();
    for (const test of pendingTests) {
      if (decisions.has(test) || !importsOf(test).every(targetOkay) || namesBrokenFixture(test)) continue;
      if (readsEditorPath(test, textOf(test))) continue;
      keepWithHelpers(test, "test");
      changed = true;
    }
    for (const key of fixtureKeys) {
      const first = fixtureFiles.find((file) => fixtureKeyOf(file) === key);
      if (decisions.has(first) || !fixtureOkay(key) || !keptFileNames(key)) continue;
      keepFixture(key);
      changed = true;
    }
  }
  for (const test of pendingTests) if (!decisions.has(test)) drop(test, "editor-test");
  for (const file of codeFiles) if (!decisions.has(file)) drop(file, "unreached");
  // A fixture folder nobody names is unused; a named one that imports a dropped file would break a site that kept it.
  for (const file of fixtureFiles) {
    if (decisions.has(file)) continue;
    drop(file, keptFileNames(fixtureKeyOf(file)) ? "editor-test" : "unused-fixture");
  }

  return decisions;
}

/** One English sentence per reason, for the table's Why column. */
const WHY_TEXT = {
  route: "a page, layout or route of the site",
  runtime: "the site's Worker, i18n, types or startup code",
  config: "a root config file of the build",
  "npm-script": "run by a kept npm script",
  imported: "imported by kept code",
  test: "a test of kept code",
  fixture: "a test fixture that kept code names",
  "not-code": "content, assets or config, not code",
  decided: "kept by decision (licence, docs, shadcn config)",
  "restoria-only": "Restoria-only (RESTORIA_ONLY_PATHS)",
  "editor-only": "editor components, imported only by the Restoria control plane",
  unreached: "no site page, worker or kept script imports it",
  "editor-test": "tests editor code that the site does not carry",
  "unused-fixture": "no kept file names this fixture",
};

/** Who uses the files of a reason: the site build, the site's checks, the editor (from Restoria) or nothing. */
const USED_BY = {
  route: "site build",
  runtime: "site build",
  config: "site build",
  "npm-script": "site build",
  imported: "site build",
  "not-code": "site build",
  decided: "site build",
  test: "site checks",
  fixture: "site checks",
  "editor-only": "editor (from Restoria, not the site)",
  "restoria-only": "editor (from Restoria, not the site)",
  "editor-test": "editor (from Restoria, not the site)",
  unreached: "nothing",
  "unused-fixture": "nothing",
};

const ROOT_FOLDER = ".";

/** Plain code-unit order, the same on every PC (no locale). */
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * One row per (folder, keep or drop, reason), sorted by folder: `{ pattern, count, usedBy, decision, reason }`.
 * A folder's files are the ones directly in it (`src/lib/*`); the root's are `*`.
 */
export function groupRows(decisions) {
  const groups = new Map();
  for (const [file, { keep, reason }] of decisions) {
    const folder = posix.dirname(file);
    const key = JSON.stringify([folder, keep, reason]);
    if (!groups.has(key)) groups.set(key, { folder, keep, reason, count: 0 });
    groups.get(key).count += 1;
  }
  return [...groups.values()]
    .sort((a, b) => compareText(a.folder, b.folder) || Number(b.keep) - Number(a.keep) || compareText(a.reason, b.reason))
    .map(({ folder, keep, reason, count }) => ({
      pattern: folder === ROOT_FOLDER ? "*" : `${folder}/*`,
      count,
      usedBy: USED_BY[reason],
      decision: keep ? "keep" : "drop",
      reason,
    }));
}

/** The Markdown table of `groupRows`. */
export function formatTable(rows) {
  const lines = ["| Files | Count | Used by | Keep/drop | Why |", "| --- | ---: | --- | --- | --- |"];
  for (const row of rows) {
    lines.push(`| \`${row.pattern}\` | ${row.count} | ${row.usedBy} | ${row.decision} | ${WHY_TEXT[row.reason]} |`);
  }
  return lines.join("\n");
}

/** The dropped paths, one per line, sorted. */
export function formatDropped(decisions) {
  return [...decisions]
    .filter(([, { keep }]) => !keep)
    .map(([file]) => file)
    .sort()
    .join("\n");
}

const USAGE = "usage: npx tsx scripts/site-keep-set.mjs --repo <path> [--table | --dropped]";
const GIT_TIMEOUT_MS = 60_000;

async function main(argv) {
  if (argv.includes("--help")) {
    console.log(USAGE);
    return 0;
  }
  const repoAt = argv.indexOf("--repo");
  const repoArgument = repoAt === -1 ? undefined : argv[repoAt + 1];
  if (!repoArgument || repoArgument.startsWith("--")) {
    console.error(USAGE);
    return 2;
  }
  const repo = resolve(repoArgument);
  const listing = execFileSync("git", ["-C", repo, "-c", "core.quotepath=off", "ls-files", "-z"], { encoding: "utf8", timeout: GIT_TIMEOUT_MS });
  const files = listing.split("\0").filter((file) => file !== "");
  const packageJsonPath = resolve(repo, "package.json");
  const npmScripts = existsSync(packageJsonPath) ? (JSON.parse(readFileSync(packageJsonPath, "utf8")).scripts ?? {}) : {};
  // Loaded here, not at the top, so the pure functions above run with plain node.
  const { RESTORIA_ONLY_PATHS, RESTORIA_ONLY_NPM_SCRIPTS } = await import("../src/lib/site-repo-paths.ts");
  const decisions = siteKeepSet({
    files,
    // A tracked file deleted in the working tree reads as empty.
    readText: (file) => (existsSync(resolve(repo, file)) ? readFileSync(resolve(repo, file), "utf8") : ""),
    npmScripts,
    restoriaOnlyPaths: RESTORIA_ONLY_PATHS,
    restoriaOnlyNpmScripts: RESTORIA_ONLY_NPM_SCRIPTS,
  });
  console.log(argv.includes("--dropped") ? formatDropped(decisions) : formatTable(groupRows(decisions)));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // No top-level await: the control plane imports this file (`publish/site-files.ts`) through the bundler.
  main(process.argv.slice(2)).then((exitCode) => process.exit(exitCode));
}
