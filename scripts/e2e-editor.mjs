#!/usr/bin/env node
/**
 * The editor's end-to-end run (plan 34, DESIGN §8.4 and §8.6). Also run in CI on Linux (the `editor-e2e` job of
 * .github/workflows/ci.yml, plan 45 E5) with temp folders, headless Chrome and no dr-deigmatias: when DRK_PATH's
 * folder is absent the read-only steps and the fingerprint check are skipped and said so.
 *
 * It drives the real local editor in system Chrome through `playwright-core` (taken from the npx cache, never
 * installed into the project), against an editor server **the operator starts first**:
 *
 *   1. Terminal 1 (or the preview tool entry `restoria-editor`):  npm run editor
 *      That is the editor's production build, as the operator uses it; its first start builds for a minute or more
 *      (wait for «Ready»). `npm run editor:dev` (entry `restoria-editor-dev`) tests the development server instead.
 *      `npm run editor -- --port 3300` serves another port (then BASE_URL=http://127.0.0.1:3300 below).
 *      Recommended, to keep every test site out of the real workspace and away from GitHub and Cloudflare (a site
 *      saved with a publishing key set is backed up to a new GitHub repository by itself), in PowerShell. Use a
 *      folder under your user profile, not %TEMP%: the antivirus makes %TEMP% very slow (folder renames take 15-18 s).
 *        $e2e = "C:\Users\<you>\restoria-work\e2e"
 *        $env:RESTORIA_SITES_DIR = "$e2e\sites"; $env:RESTORIA_REPOS_DIR = "$e2e\repos"; $env:RESTORIA_DATA_DIR = "$e2e\data"
 *        $env:RESTORIA_AUDIT_DIR = "$e2e\audit"; $env:RESTORIA_SECRETS_FILE = "$e2e\no-secrets.json"
 *        npm run editor
 *      (the workspace's preview entry `restoria-editor-e2e` sets the same; the secrets file must not exist).
 *   2. Terminal 2, in the same checkout:  node scripts/e2e-editor.mjs
 *      When the server uses a separate sites folder, give the script the same one (E2E_SITES_DIR or the same
 *      RESTORIA_SITES_DIR), so it can remove the trash entries it leaves (see «Cleanup» below).
 *   The editor's interface is English until chosen (RS-EDITOR-EN), and the steps find buttons by their Greek text: the
 *   run checks the English default (on a data folder where no language is stored yet), then sets Greek through the
 *   editor's settings and runs in Greek; the language steps switch it to English and back and leave it Greek.
 *   3. Acceptance (DESIGN §7.2 E4): run it twice — `node scripts/e2e-editor.mjs --runs 2` — and both must pass.
 *   The desktop scenario ends with the menus and the look settings of site A, then links the Doctor's own document (a
 *   trimmed copy in src/lib/test-fixtures/dr-deigmatias/, plan 56) and opens it in the editor.
 *
 * Flags: `--runs <n>` (default 1), `--only desktop|phone`, `--headed`, `--keep-trash` (leave the trash entries).
 * Environment: BASE_URL (default http://127.0.0.1:3200), PLAYWRIGHT_CORE, CHROME_PATH, DRK_PATH (default
 * ../dr-deigmatias next to this checkout), INTAKE_FORM_DIR (default ../intake-form; its step is skipped when the folder is
 * missing, as on CI), DRK_BASELINE_DIR (default ../plans/34-editor-cms-completion/baseline),
 * E2E_SITES_DIR (default RESTORIA_SITES_DIR; one of the two is required and it must be the editor's own sites folder, else exit 2; a folder inside the repository's data/ is refused too), E2E_TEMP_DIR (where the quickstart steps write their files; default beside the
 * run's screenshots), E2E_NO_SANDBOX=1 (Chrome's own sandbox off, for a
 * container or CI runner that forbids it). When CHROME_PATH and the Windows default are both missing, the first
 * Chrome that `installedBrowser` (browser-paths.mjs) finds is used, Linux paths included. Screenshots go to <E2E_OUT_DIR>/<stamp>/ (default
 * <your profile>\restoria-work\e2e on Windows, else <temp>/restoria-e2e-shots).
 *
 * Safety:
 * - Every site it makes has a folder name `e2e-…-<stamp>`. At the end it moves each one to the trash through the
 *   API and then removes exactly those trash entries from disk (never a link, never anything outside `.trash`).
 * - dr-deigmatias is opened **only read-only** (a linked site), probed only with bodies that cannot be saved,
 *   and after every run (pass or fail) its git state and the SHA-256 of every tracked file are compared with the
 *   state at the start of the run and with the plan's recorded baseline; any difference fails the run. Its git
 *   commands use `--no-optional-locks`, so even `git status` writes nothing into it.
 * - Requests leave only for 127.0.0.1 and Google Fonts; anything else is aborted and logged. Any non-GET to
 *   another host, any script the preview frame asks from another host, any `tel:`/`mailto:` navigation, any
 *   popup and any browser dialog fails the run.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { browserPaths, installedBrowser } from "./browser-paths.mjs";
import { drk1112CvHeroSteps } from "./e2e-steps/drk1112-cv-hero.mjs";
import { drk1112MediaSteps } from "./e2e-steps/drk1112-media.mjs";
import { animPanelSteps } from "./e2e-steps/anim-panel.mjs";
import { animRuntimeSteps } from "./e2e-steps/anim-runtime.mjs";
import { drk1112MotionSteps } from "./e2e-steps/drk1112-motion.mjs";
import { drk1112ShapeSteps } from "./e2e-steps/drk1112-shape.mjs";
import { siteLookSteps } from "./e2e-steps/site-look.mjs";
import { imageFrameSteps } from "./e2e-steps/image-frame.mjs";
import { editorFitSteps } from "./e2e-steps/editor-fit.mjs";
import { qsFolder17Steps } from "./e2e-steps/qs-folder-17.mjs";
import { workflowsHubSteps } from "./e2e-steps/workflows-hub.mjs";
import { onboardingBoardSteps } from "./e2e-steps/onboarding-board.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const DEFAULT_BASE_URL = "http://127.0.0.1:3200";

/** The only host the browser may talk to freely; Google Fonts may answer GETs (the editor's live fonts). */
const LOCAL_HOST = "127.0.0.1";
const FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

/** Schemes a click in the preview must never follow (DESIGN §3.5). */
const BLOCKED_SCHEMES = /^(tel|mailto|sms|viber|whatsapp):/i;

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
/** At 390x844 the dashboard's first site row starts above this line: the language and theme pair sits under the title and the filter row is one line (UXF2-B12-E, B1-11). Message boxes above the list (a low-disk warning, a notice) are not counted. */
const PHONE_FIRST_ROW_MAX_Y = 420;
const TABLET = { width: 820, height: 1180 };

const STEP_TIMEOUT_MS = 15_000;
const SAVE_TIMEOUT_MS = 20_000;
const POLL_MS = 400;

// Greek texts the run looks for (DESIGN §4.7 and the components; one source each).
const TEXT = {
  dashboard: "Οι ιστότοποί μου",
  linkNotice: "Οι σύνδεσμοι προς τηλέφωνο, email ή άλλους ιστότοπους δεν ανοίγουν στην προεπισκόπηση.",
  readOnlyBanner: "Αυτός ο ιστότοπος ανοίγει μόνο για ανάγνωση — οι αλλαγές δεν αποθηκεύονται.",
  preRestore: "Πριν από την επαναφορά",
  restoredMessage: "Επαναφορά παλαιότερης έκδοσης",
  manualSaveMessage: "Αποθήκευση",
  restoreQuestion: "Επαναφορά της έκδοσης της",
  missingAlt: /φωτογραφί(α|ες) δεν (έχει|έχουν) περιγραφή/,
  previewTitle: "Ζωντανή προεπισκόπηση περιεχομένου",
  mobileBar: "Γρήγορες ενέργειες",
};

// --- Pure helpers (exported for src/lib/e2e-editor.test.ts) -----------------------------------------------------

/** `20261003153012`: the run's stamp, digits only, so it fits a folder name (`e2e-a-<stamp>`). */
export function runStamp(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/**
 * Where a run's screenshots and quickstart files go: never into the repository's `data/` (the Owner's own data).
 * `E2E_OUT_DIR` wins; else `<home>\restoria-work\e2e` on Windows (the antivirus-excluded work folder), else a temp folder.
 */
export function e2eOutDir(env, platform, home, tmp) {
  if (env.E2E_OUT_DIR) return resolve(env.E2E_OUT_DIR);
  if (platform === "win32") return join(home, "restoria-work", "e2e");
  return join(tmp, "restoria-e2e-shots");
}

/** The refusal sentence of a sites folder that is the Owner's own. */
const SITES_DIR_SENTENCE = "E2E sites folder is inside data\\: start the editor with RESTORIA_SITES_DIR set to a folder under restoria-work and give the script the same folder (E2E_SITES_DIR).";
/** The refusal sentence when no sites folder is named, so the script cannot tell where the editor writes. */
const SITES_DIR_UNSET_SENTENCE = "E2E sites folder is not set: give the script the editor's sites folder in E2E_SITES_DIR or RESTORIA_SITES_DIR (a folder under restoria-work).";
/** The refusal sentence when the editor wrote the test site somewhere other than the script's sites folder. */
const SITES_DIR_MISMATCH_SENTENCE = "E2E sites folder differs from the editor's: start the editor with RESTORIA_SITES_DIR set to the same folder the script uses (E2E_SITES_DIR).";

/**
 * The refusal sentence when the sites folder the run would use lies inside the repository's `data/` (the Owner's own
 * sites), else null. The run stops before it opens a browser.
 */
export function sitesDirProblem(sitesDir, repoRoot) {
  const fromData = relative(join(repoRoot, "data"), resolve(sitesDir));
  if (fromData.startsWith("..") || isAbsolute(fromData)) return null;
  return SITES_DIR_SENTENCE;
}

/**
 * The refusal sentence when neither `E2E_SITES_DIR` nor `RESTORIA_SITES_DIR` is set: the script cannot know the
 * editor's sites folder, so it could not tell whether the editor writes into the Owner's own `data/`. Else null.
 */
export function sitesDirEnvProblem(env) {
  return env.E2E_SITES_DIR || env.RESTORIA_SITES_DIR ? null : SITES_DIR_UNSET_SENTENCE;
}

/** The folder name of test site `letter` in run `stamp`. */
export function testSlug(letter, stamp) {
  return `e2e-${letter}-${stamp}`;
}

/** Whether `slug` is a folder this run made (`e2e-<letters>-<stamp>`), the only kind the cleanup may remove. */
export function isOwnSlug(slug, stamp) {
  return typeof slug === "string" && new RegExp(`^e2e-[a-z]+-${stamp}$`).test(slug);
}

/**
 * What the request router does with one request: `continue`, `abort` (logged), or `fail` (aborted and the run
 * fails). Non-http(s) URLs (data:, blob:) are never routed by the browser and are let through.
 */
export function requestVerdict({ url, method, resourceType, fromPreviewFrame }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { action: "fail", reason: `unparsable request URL ${url}` };
  }
  if (BLOCKED_SCHEMES.test(parsed.protocol)) return { action: "fail", reason: `blocked scheme ${url}` };
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { action: "continue", reason: "" };
  if (parsed.hostname === LOCAL_HOST) return { action: "continue", reason: "" };
  if (method !== "GET") return { action: "fail", reason: `${method} to another host: ${url}` };
  if (resourceType === "script" && fromPreviewFrame) return { action: "fail", reason: `the preview asked a third-party script: ${url}` };
  if (FONT_HOSTS.has(parsed.hostname)) return { action: "continue", reason: "" };
  return { action: "abort", reason: `aborted ${resourceType} ${url}` };
}

/** Whether a frame or page now shows a URL the preview must never open. */
export function isBlockedNavigation(url) {
  return BLOCKED_SCHEMES.test(url);
}

/** `sha256sum -b` output → Map(path → hash). Escaped names (a leading backslash) are unescaped. */
export function parseHashList(text) {
  const hashes = new Map();
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!rawLine) continue;
    const escaped = rawLine.startsWith("\\");
    const line = escaped ? rawLine.slice(1) : rawLine;
    const match = /^([0-9a-f]{64}) [ *](.*)$/.exec(line);
    if (!match) continue;
    const name = escaped ? match[2].replace(/\\(n|\\)/g, (_, c) => (c === "n" ? "\n" : "\\")) : match[2];
    hashes.set(name, match[1]);
  }
  return hashes;
}

/** The git part of a repository's fingerprint, as `baseline/dr-deigmatias-git.txt` records it. */
export function gitText(branch, head, status) {
  return [branch, head, status].join("\n").replace(/\r\n/g, "\n").trimEnd();
}

/** Every difference between two fingerprints `{git, hashes}` (an empty list = identical). */
export function compareFingerprints(expected, actual) {
  const differences = [];
  const expectedGit = expected.git.replace(/\r\n/g, "\n").trimEnd();
  if (expectedGit !== actual.git) differences.push(`git state: expected ${JSON.stringify(expectedGit)}, found ${JSON.stringify(actual.git)}`);
  for (const [path, hash] of expected.hashes) {
    const now = actual.hashes.get(path);
    if (now === undefined) differences.push(`tracked file missing: ${path}`);
    else if (now !== hash) differences.push(`tracked file changed: ${path}`);
  }
  for (const path of actual.hashes.keys()) {
    if (!expected.hashes.has(path)) differences.push(`new tracked file: ${path}`);
  }
  return differences;
}

/** A trash entry `<slug>--<YYYYMMDDTHHmmssSSSZ>` → its slug, or `null` for any other name. */
export function trashEntrySlug(entry) {
  const match = /^([a-z][a-z0-9-]*)--\d{8}T\d{9}Z$/.exec(entry);
  return match ? match[1] : null;
}

/** A one-colour RGB PNG of `width`×`height` (sharp, already a dependency) — the "generated PNG" the run uploads. */
export function solidPng(width, height, [red, green, blue]) {
  return sharp({ create: { width, height, channels: 3, background: { r: red, g: green, b: blue } } }).png().toBuffer();
}

/** A menu's rows, a separator written `---` → what is wrong with its separators (an empty list = none). */
export function separatorProblems(rows) {
  const problems = [];
  rows.forEach((row, index) => {
    if (row !== "---") return;
    if (index === 0) problems.push("a separator first");
    else if (index === rows.length - 1) problems.push("a separator last");
    else if (rows[index - 1] === "---") problems.push("two separators in a row");
  });
  return problems;
}

/** `--runs 2 --only phone --headed` → options (unknown flags are an error, so a typo never runs the wrong thing). */
export function parseArgs(argv) {
  const options = { runs: 1, only: null, headed: false, keepTrash: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--headed") options.headed = true;
    else if (arg === "--keep-trash") options.keepTrash = true;
    else if (arg === "--runs") options.runs = Number(argv[++i]);
    else if (arg === "--only") options.only = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(options.runs) || options.runs < 1) throw new Error("--runs needs a whole number ≥ 1");
  if (options.only !== null && options.only !== "desktop" && options.only !== "phone") throw new Error("--only takes desktop or phone");
  return options;
}

// --- dr-deigmatias protection (DESIGN §8.6) -----------------------------------------------------------------

/** Read-only git: `--no-optional-locks` keeps even `git status` from refreshing the repository's index. */
function readGit(dir, args) {
  return execFileSync("git", ["--no-optional-locks", "-C", dir, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function sha256File(path) {
  if (!existsSync(path)) return "missing";
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** The repository's fingerprint now: branch, HEAD, porcelain status, and the hash of every tracked file. */
function captureFingerprint(dir) {
  const branch = readGit(dir, ["branch", "--show-current"]).trim();
  const head = readGit(dir, ["rev-parse", "HEAD"]).trim();
  const status = readGit(dir, ["status", "--porcelain=v1"]);
  const files = readGit(dir, ["ls-files", "-z"]).split("\0").filter(Boolean);
  const hashes = new Map(files.map((file) => [file, sha256File(join(dir, file))]));
  return { git: gitText(branch, head, status), hashes };
}

/** The plan's recorded baseline, or `null` when its files are not there. */
function loadBaseline(dir) {
  const gitFile = join(dir, "dr-deigmatias-git.txt");
  const hashFile = join(dir, "dr-deigmatias-sha256.txt");
  if (!existsSync(gitFile) || !existsSync(hashFile)) return null;
  return { git: readFileSync(gitFile, "utf8"), hashes: parseHashList(readFileSync(hashFile, "utf8")) };
}

/** Compare dr-deigmatias with the run's start and with the baseline; returns the problems (empty = unchanged). */
function checkDrDeigmatias(config, atStart) {
  const now = captureFingerprint(config.drkPath);
  const problems = compareFingerprints(atStart, now).map((text) => `since the start of this run: ${text}`);
  const baseline = loadBaseline(config.baselineDir);
  if (baseline) problems.push(...compareFingerprints(baseline, now).map((text) => `against the plan baseline: ${text}`));
  else console.warn(`[drk] no baseline in ${config.baselineDir}; compared with the start of the run only.`);
  return problems;
}

// --- Cleanup of what the run made ---------------------------------------------------------------------------

/** Whether `dir` (a real folder) holds any link at any depth — such a folder is never removed. */
function holdsLink(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const info = lstatSync(path);
    if (info.isSymbolicLink()) return true;
    if (info.isDirectory() && holdsLink(path)) return true;
  }
  return false;
}

/**
 * Remove from `<sitesDir>/.trash` the entries of this run's own sites (`isOwnSlug`) and nothing else: each must
 * be a real folder directly inside the real `.trash` and hold no link. Returns the removed entry names.
 */
function purgeOwnTrash(sitesDir, stamp) {
  const trash = join(sitesDir, ".trash");
  if (!existsSync(trash)) return [];
  const trashReal = realpathSync(trash);
  const removed = [];
  for (const entry of readdirSync(trash)) {
    const entrySlug = trashEntrySlug(entry);
    if (!isOwnSlug(entrySlug, stamp)) continue;
    const path = join(trash, entry);
    const info = lstatSync(path);
    if (!info.isDirectory() || info.isSymbolicLink()) continue;
    if (dirname(realpathSync(path)) !== trashReal || !realpathSync(path).startsWith(trashReal + sep)) continue;
    if (holdsLink(path)) {
      console.warn(`[cleanup] kept ${entry}: it holds a link.`);
      continue;
    }
    rmSync(path, { recursive: true });
    removed.push(entry);
  }
  return removed;
}

// --- Harness -------------------------------------------------------------------------------------------------

function loadPlaywright(config) {
  const require = createRequire(import.meta.url);
  return require(config.playwrightCore);
}

/** One run's bookkeeping: guard failures, the steps done, the screenshots. */
function createRun(config, stamp, label) {
  const shotDir = join(e2eOutDir(process.env, process.platform, homedir(), tmpdir()), stamp);
  mkdirSync(shotDir, { recursive: true });
  return { config, stamp, label, shotDir, guardFailures: [], steps: [], shot: 0, created: new Set(), clients: new Set() };
}

/** Fail the run from an event handler: recorded, then thrown by the next `step` boundary. */
function guardFail(run, reason) {
  console.error(`[guard] ${reason}`);
  run.guardFailures.push(reason);
}

function throwIfGuardFailed(run) {
  if (run.guardFailures.length > 0) throw new Error(`guard: ${run.guardFailures.join(" | ")}`);
}

async function screenshot(run, page, name) {
  run.shot += 1;
  const file = join(run.shotDir, `${run.label}-${String(run.shot).padStart(2, "0")}-${name.replace(/[^a-z0-9-]+/gi, "-")}.png`);
  await page.screenshot({ path: file, fullPage: false }).catch(() => {});
  return file;
}

/** Run one named step; a failure takes a screenshot and stops the scenario (the caller cleans up). */
async function step(run, page, name, action) {
  const started = Date.now();
  try {
    await action();
    throwIfGuardFailed(run);
    run.steps.push({ name, ok: true, ms: Date.now() - started });
    console.log(`  ok   ${name} (${Date.now() - started} ms)`);
    await screenshot(run, page, name);
  } catch (error) {
    const file = await screenshot(run, page, `FAILED-${name}`);
    run.steps.push({ name, ok: false, error: String(error?.message ?? error) });
    console.error(`  FAIL ${name}: ${error?.message ?? error}\n       screenshot: ${file}`);
    throw error;
  }
}

/** Install the request router, popup, navigation and dialog guards on a fresh context and its page. */
async function guardContext(run, context, page) {
  await context.route("**/*", async (route) => {
    const request = route.request();
    let fromPreviewFrame = false;
    try {
      fromPreviewFrame = request.frame().url().includes("/admin/preview");
    } catch {
      fromPreviewFrame = false; // a service-worker request has no frame
    }
    const verdict = requestVerdict({ url: request.url(), method: request.method(), resourceType: request.resourceType(), fromPreviewFrame });
    if (verdict.action === "continue") return route.continue();
    if (verdict.action === "fail") guardFail(run, verdict.reason);
    else console.log(`  [net] ${verdict.reason}`);
    return route.abort();
  });
  context.on("page", (popup) => guardFail(run, `a new page opened: ${popup.url()}`));
  context.on("request", (request) => {
    if (isBlockedNavigation(request.url())) guardFail(run, `request to ${request.url()}`);
  });
  page.on("framenavigated", (frame) => {
    if (isBlockedNavigation(frame.url())) guardFail(run, `navigation to ${frame.url()}`);
  });
  page.on("dialog", (dialog) => {
    guardFail(run, `browser ${dialog.type()} dialog: ${dialog.message()}`);
    void dialog.dismiss().catch(() => {});
  });
}

async function waitUntil(check, message, timeout = STEP_TIMEOUT_MS) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await check();
    if (last) return last;
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new Error(`timed out: ${message}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// --- Page helpers --------------------------------------------------------------------------------------------

/** A same-origin fetch from the page itself, so the browser sets `Origin` exactly as the editor does. */
async function api(page, method, path, body, headers = {}) {
  return page.evaluate(
    async ({ method, path, body, headers }) => {
      const init = { method, headers: { ...headers } };
      if (body !== undefined) {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const response = await fetch(path, init);
      let json = null;
      try {
        json = await response.json();
      } catch {
        json = null;
      }
      return { status: response.status, json };
    },
    { method, path, body, headers },
  );
}

/**
 * Opens page `slug` (its title is `name`, as the tabs show it) however the page strip is drawn (UXF-31): its tab when
 * there is one, else the strip's select (a phone, or a window too narrow for tabs), else «Περισσότερες σελίδες (n)».
 * Waits until the page is the current one. Only the open page is always drawn as a tab, so a step that clicks
 * `[data-page-slug=…]` directly fails on a site with many pages.
 */
export async function choosePageTab(page, slug, name) {
  const strip = page.getByRole("navigation", { name: "Σελίδες", exact: true });
  // The strip is measured after its first draw (all tabs first, then the ones that fit): let that settle before looking.
  await strip.locator("[data-page-slug][aria-current=page], .page-select").first().waitFor();
  await afterFrames(page);
  const drawn = await strip.evaluate((nav, target) => [...nav.querySelectorAll("[data-page-slug]")].some((button) => button.dataset.pageSlug === target), slug);
  const select = strip.locator(".page-select");
  if (drawn) {
    await strip.locator(`[data-page-slug="${slug}"]`).click();
  } else if (await select.count()) {
    await select.selectOption(slug);
  } else {
    assert(name, `choosePageTab: the tab of «${slug}» is not drawn and no title was given to find it in «Περισσότερες σελίδες»`);
    await strip.getByRole("button", { name: /^Περισσότερες σελίδες/ }).click();
    // V3-2: the menu's rows are radios (the open page is the checked one).
    const rows = page.getByRole("menuitemradio");
    await rows.first().waitFor();
    const row = page.getByRole("menuitemradio", { name, exact: true });
    // A stale title would otherwise wait out the click's whole timeout with no hint of what the menu holds.
    assert((await row.count()) === 1, `choosePageTab: «Περισσότερες σελίδες» has no row «${name}», only ${JSON.stringify(await rows.allTextContents())}`);
    await row.click();
  }
  await page.waitForFunction(
    (target) => {
      const current = [...document.querySelectorAll("[data-page-slug][aria-current=page]")].some((button) => button.dataset.pageSlug === target);
      return current || document.querySelector(".page-select")?.value === target;
    },
    slug,
  );
}

const draftPath = (slug) => `/restoria/sites/${slug}/api/draft`;
const historyPath = (slug) => `/restoria/sites/${slug}/api/history`;

async function readDraft(page, slug) {
  const answer = await api(page, "GET", draftPath(slug));
  assert(answer.status === 200, `GET draft of ${slug} answered ${answer.status}`);
  return answer.json;
}

/** Wait until the site's revision moves past `previous` (a save landed on disk); returns the new draft. */
async function waitForSave(page, slug, previous) {
  return waitUntil(
    async () => {
      const draft = await readDraft(page, slug);
      return draft.revision !== previous ? draft : null;
    },
    `a save of ${slug} after revision ${previous}`,
    SAVE_TIMEOUT_MS,
  );
}

/** How many of the site's history snapshots carry `message`. */
async function countHistory(page, slug, message) {
  const history = await api(page, "GET", historyPath(slug));
  return (history.json?.commits ?? []).filter((commit) => commit.message === message).length;
}

async function revisionOf(page, slug) {
  return (await readDraft(page, slug)).revision;
}

const previewFrame = (page) => page.frameLocator(`iframe[title="${TEXT.previewTitle}"]`);
const liveRegion = (page) => page.locator('.editor-root > [aria-live="polite"]');
const noticeUndo = (page) => page.locator(".editor-notices").getByRole("button", { name: "Αναίρεση", exact: true });
/**
 * The settings the editor shows now (plan 62 Phase 5): the open «Ρυθμίσεις ιστότοπου» sheet when there is one, else
 * the inspector beside the preview (a section's or a page's settings). Both carry `data-editor-panel`; the sheet
 * comes later in the page, so `last()` is the top one.
 */
const settingsPane = (page) => page.locator("[data-editor-panel]").last();
const inspector = (page) => page.locator('[data-editor-panel="inspector"]');
const openDialog = (page) => page.locator("dialog[open]").last();
/**
 * Loads the dashboard and opens its command search; returns the search's dialog. The heading is in the server's HTML, before
 * the page listens to Ctrl K, so a key pressed then is lost: it is pressed until the search is open. A press while a dialog
 * is open does nothing (`sites-dashboard.tsx`).
 */
async function openDashboardSearch(page, baseUrl) {
  await page.goto(`${baseUrl}/restoria`);
  await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
  await waitUntil(async () => {
    await page.keyboard.press("Control+K");
    return (await page.locator("dialog[open]").count()) > 0;
  }, "the dashboard's command search to open on Ctrl K");
  return openDialog(page);
}
/** The «Ενότητες» popover's rows and handles (open it first: `openOutline`). */
const outlineRows = (page) => page.locator(".outline-list .outline-select");
const outlineHandles = (page) => page.locator(".outline-list .outline-handle");
/** A row reads «<position>. <type label> — <first text>», so a row is matched by its type label after the number. */
const rowLabel = (label) => new RegExp(`^\\d+\\. ${label}`);
const outlineButton = (page) => page.locator("[data-outline-button]");
const deviceSwitch = (page) => page.locator('[data-device-switch="toolbar"]');

/** Opens the «Ενότητες» popover (the page's sections) unless it is open already. */
async function openOutline(page) {
  if ((await outlineButton(page).getAttribute("aria-expanded")) !== "true") await outlineButton(page).click();
  await outlineRows(page).first().waitFor();
}

/** Closes the «Ενότητες» popover if it is open (its button again). */
async function closeOutline(page) {
  if ((await outlineButton(page).getAttribute("aria-expanded")) === "true") await outlineButton(page).click();
}

/** Chooses the section whose outline row says `label` (the popover closes and the inspector shows it). */
async function chooseRow(page, label) {
  await openOutline(page);
  await outlineRows(page).filter({ hasText: rowLabel(label) }).first().click();
  await inspector(page).waitFor();
}

/** The rows' texts, read from the popover (opened for it). */
async function outlineTexts(page) {
  await openOutline(page);
  return outlineRows(page).allInnerTexts();
}

/** Runs item `item` of the task bar's «Περισσότερα» menu (every command of the old menubar lives there). */
async function more(page, item) {
  await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
  await page.getByRole("menuitem", { name: item }).first().click();
}

async function rowMenu(page, index, item) {
  await openOutline(page);
  await outlineHandles(page).nth(index).click();
  await page.getByRole("menuitem", { name: item }).first().click();
}

/** Opens «Ρυθμίσεις ιστότοπου» (the side sheet) from the toolbar; returns the sheet. */
async function openSiteSettings(page) {
  if (!(await page.locator("dialog[open] [data-settings-card]").count())) await page.locator("[data-site-settings-button]").click();
  const sheet = page.locator("dialog[open]").filter({ has: page.locator("[data-settings-card]") }).last();
  await sheet.waitFor();
  return sheet;
}

/**
 * UXF-14: opens settings card `id` of the open sheet and returns the card. The cards are an accordion (one body in the
 * page at a time), so a step that works in a card opens it first; one already open is left as it is.
 */
async function openSettingsCard(sheet, id) {
  const card = sheet.locator(`[data-settings-card="${id}"]`);
  const toggle = card.locator("h3 button");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await card.locator(".settings-card-body").waitFor();
  return card;
}

const PHOTO_OPENER_NAME = /^(Επιλογή|Αλλαγή) (φωτογραφίας|εικόνας|λογοτύπου|εικονιδίου): /;

/**
 * The first photo field's «Επιλογή/Αλλαγή φωτογραφίας…» button of the open sheet, scrolled into view. AUD-09-a-006: the
 * «Ιατρείο» list rows start closed, so when the first photo field sits in a closed row, that row is opened first.
 */
async function revealPhotoOpener(sheet) {
  const opener = sheet.getByRole("button", { name: PHOTO_OPENER_NAME }).first();
  if (!(await opener.isVisible())) {
    const hiddenOpener = sheet.page().getByRole("button", { name: PHOTO_OPENER_NAME, includeHidden: true });
    const closedRow = sheet.locator("details.row-details:not([open])").filter({ has: hiddenOpener }).first();
    await closedRow.locator(":scope > summary").click();
  }
  await opener.scrollIntoViewIfNeeded();
  return opener;
}

/** UXF-14: the input of the field `labelPath` in card `id`, the card opened first (see `openSettingsCard`). */
async function settingsFieldInput(sheet, id, labelPath) {
  const card = await openSettingsCard(sheet, id);
  return card.locator(`[data-label-path="${labelPath}"] input`).first();
}

/** Closes the top dialog or sheet with Esc and waits for it to go. */
async function closeTop(page) {
  const before = await page.locator("dialog[open]").count();
  if (!before) return;
  await page.keyboard.press("Escape");
  await waitUntil(async () => (await page.locator("dialog[open]").count()) < before, "the top dialog to close");
}

/** UXF-01, UXF2-B12-B: «Άκυρο» of a «Νέος πελάτης…» sheet with something typed keeps the draft, closes without a question and the dashboard says so. */
async function closeTypedClientSheet(page, sheet) {
  const before = await page.locator("dialog[open]").count();
  await sheet.getByRole("button", { name: "Άκυρο", exact: true }).click();
  await page.getByText("Κρατήθηκε ως πρόχειρο.", { exact: true }).first().waitFor();
  await waitUntil(async () => (await page.locator("dialog[open]").count()) < before, "the typed sheet to close with its draft kept");
}

/** UXF2-B12-B: «Περισσότερα για τον ιατρό» and «Στοιχεία επικοινωνίας» start closed; opens them (a fold that is already open stays open) so their boxes can be reached by role. */
async function openSheetFolds(sheet) {
  for (const legend of ["Περισσότερα για τον ιατρό", "Στοιχεία επικοινωνίας"]) {
    // `has` is looked up inside each fold, so its locator starts at the page: one made from `sheet` (the dialog) found no fold.
    const fold = sheet.locator("details.cp-client-fold").filter({ has: sheet.page().locator("summary", { hasText: legend }) });
    if (!(await fold.evaluate((details) => details.open))) await fold.locator("summary").click();
  }
}

/**
 * Brings `locator` (inside the inspector) into view by trying its tabs «Περιεχόμενο / Εμφάνιση / Διάταξη» in turn: a
 * field lives in exactly one of them. Returns whether it was found.
 */
async function showInInspector(page, locator) {
  if (await locator.first().isVisible().catch(() => false)) return true;
  const tabs = inspector(page).getByRole("tab");
  const count = await tabs.count();
  for (let index = 0; index < count; index++) {
    await tabs.nth(index).click();
    if (await locator.first().isVisible().catch(() => false)) return true;
  }
  return false;
}

/** What has the keyboard focus in the editor (not in the frame). */
async function focusInfo(page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    return {
      tag: element?.tagName ?? "",
      inSettings: Boolean(element?.closest("[data-editor-panel]")),
      value: element && "value" in element ? String(element.value) : "",
      item: element?.getAttribute("data-item-index") ?? null,
    };
  });
}

const isField = (info) => ["INPUT", "TEXTAREA", "SELECT"].includes(info.tag);

async function waitForPreview(page) {
  const frame = previewFrame(page);
  await frame.locator("[data-section-index]").first().waitFor({ state: "visible", timeout: 30_000 });
  return frame;
}

/** The card around a preview element: its box per animation frame, its running transitions, its hover and focus. */
async function cardMotion(locator) {
  return locator.evaluate(
    (element) =>
      new Promise((resolve) => {
        const card = element.closest(".m-card") ?? element;
        const boxes = [];
        const sample = () => {
          const rect = card.getBoundingClientRect();
          boxes.push(`${Math.round(rect.x * 10) / 10},${Math.round(rect.y * 10) / 10}`);
          if (boxes.length < 12) {
            requestAnimationFrame(sample);
            return;
          }
          resolve({
            boxes: [...new Set(boxes)],
            running: card.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running").map((animation) => animation.transitionProperty ?? animation.animationName),
            hover: card.matches(":hover"),
            focusWithin: card.matches(":focus-within"),
            scrollTop: Math.round(card.ownerDocument.scrollingElement?.scrollTop ?? 0),
          });
        };
        requestAnimationFrame(sample);
      }),
  );
}

/**
 * Clicks a preview card that lifts on hover and keyboard focus (the services cards) once it stands still, with the pointer
 * off the preview. For an element in a frame Playwright scrolls it into view again before each actionability retry; a
 * pointer resting on or near the card then flips its hover with every scroll and restarts its 300 ms lift, so the card
 * never passes the "stable" check (CI 2026-11-26, «element is not stable» for 15 s; reproduced with the pointer left 6 px
 * inside the card's top edge). A click that still fails that way says what the card was doing.
 */
async function clickStillCard(page, locator, options = {}) {
  await page.mouse.move(0, 0);
  await waitUntil(async () => {
    const motion = await cardMotion(locator);
    return motion.boxes.length === 1 && motion.running.length === 0;
  }, "the card to stand still with the pointer off the preview");
  try {
    await locator.click(options);
  } catch (error) {
    if (!/not stable/.test(String(error?.message))) throw error;
    const motion = await cardMotion(locator).catch((failure) => ({ unreadable: String(failure?.message).slice(0, 200) }));
    throw new Error(`${error.message}\nthe card meanwhile: ${JSON.stringify(motion)}`);
  }
}

/** The rows' texts without their position number, which changes when a row moves. */
async function rowTexts(page) {
  const texts = await outlineTexts(page);
  return texts.map((text) => text.replace(/^\d+\.\s*/, ""));
}

async function visibleText(page, text, timeout = 5_000) {
  return waitUntil(
    async () => {
      if (await page.getByText(text).first().isVisible().catch(() => false)) return true;
      return previewFrame(page).getByText(text).first().isVisible().catch(() => false);
    },
    `text «${text}»`,
    timeout,
  );
}

/** The New-site / Duplicate / Open-read-only dialogs share one form: name, then the folder under «Αλλαγή». */
async function fillSiteForm(page, { name, slug, path, startLabel }) {
  const dialog = openDialog(page);
  if (path !== undefined) await dialog.getByLabel("Διαδρομή φακέλου").fill(path);
  await dialog.getByLabel("Όνομα στη λίστα").fill(name);
  await dialog.getByRole("button", { name: "Αλλαγή", exact: true }).click();
  await dialog.getByLabel("Όνομα φακέλου").fill(slug);
  if (startLabel) await dialog.getByRole("radio", { name: startLabel }).check();
}

/** The dashboard's one «Νέος ιστότοπος…» button opens its menu; then the wanted way to start. */
async function startFromDashboardMenu(page, item) {
  await page.getByRole("button", { name: "Νέος ιστότοπος…", exact: true }).first().click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

/** The browser-storage key that keeps a site's first-open line closed: `firstOpenStorageKey` (src/lib/task-bar-copy.ts) + the slug. */
const FIRST_OPEN_LINE_KEY_PREFIX = "restoria-admin:first-open-line:";

async function createFromDashboard(run, page, letter) {
  const slug = testSlug(letter, run.stamp);
  const name = `E2E ${letter.toUpperCase()} ${run.stamp}`;
  await page.goto(`${run.config.baseUrl}/restoria`);
  await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
  await startFromDashboardMenu(page, "Ιστότοπος χωρίς πελάτη…");
  await fillSiteForm(page, { name, slug, startLabel: /^Παράδειγμα ιατρείου/ });
  run.created.add(slug);
  // V3-7: the editor's first-open line is closed beforehand, so the many layout steps on these sites measure the editor
  // as a returning Owner sees it; the line itself is checked on the sheet-made site (`missingListSteps`).
  await page.evaluate((key) => localStorage.setItem(key, "1"), `${FIRST_OPEN_LINE_KEY_PREFIX}${slug}`);
  await openDialog(page).getByRole("button", { name: "Δημιουργία", exact: true }).click();
  await page.waitForURL(`**/restoria/sites/${slug}`, { timeout: 30_000 });
  return { slug, name };
}

/** Choose a variant option by its label, whichever control the spec draws (radio, card button or select). */
async function chooseVariant(page, label) {
  const pane = inspector(page);
  const radio = pane.getByRole("radio", { name: label });
  const button = pane.getByRole("button", { name: label, exact: true });
  const select = pane.locator("select").filter({ has: page.locator("option", { hasText: label }) });
  // The variant sits in one of the inspector's tabs: the one that shows any of the three controls.
  assert(await showInInspector(page, radio.or(button).or(select)), `no control offers the variant «${label}»`);
  if (await radio.count()) return radio.first().check();
  if (await button.count()) return button.first().click();
  await select.first().selectOption({ label });
}

/**
 * Insert a section at outline position `at` (1-based «θέση») through the catalogue, by a search word: the
 * «Ενότητες» popover's insert point opens it, a click picks the card and «Προσθήκη» inserts it.
 */
async function insertSection(page, at, search, cardName) {
  await openOutline(page);
  const point = page.getByRole("button", { name: `Προσθήκη ενότητας στη θέση ${at}`, exact: true }).first();
  // With a mouse the hidden «+» takes clicks only while shown (hover or focus); focus needs no hit test.
  await point.focus();
  await point.click();
  await pickInCatalogue(page, search, cardName);
}

/** In the open «Προσθήκη ενότητας» catalogue: search, pick the card, «Προσθήκη»; waits for it to close. */
async function pickInCatalogue(page, search, cardName) {
  const dialog = openDialog(page);
  await dialog.getByPlaceholder("Αναζήτηση ενότητας…").fill(search);
  await dialog.getByRole("button", { name: cardName }).first().click();
  if (await page.locator("dialog[open]").count()) await dialog.getByRole("button", { name: "Προσθήκη", exact: true }).click();
  await waitUntil(async () => !(await page.locator("dialog[open]").count()), "the catalogue to close");
}

/** The «Σύνθεση» tree's rows in the side panel («Δομή»), in order, as their part ids. */
async function partRowIds(page) {
  return settingsPane(page)
    .locator(".parts-row .outline-select")
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-part-id")));
}

/** Drag a tile of «Δομικά στοιχεία» with the mouse onto the lower edge of the «Σύνθεση» in the preview. */
async function dragTileIntoParts(page, frame, kind) {
  const tile = settingsPane(page).locator(`[data-part-tile="${kind}"]`);
  // The section's slot is `display: contents`: the section's own element is what has a place on the screen.
  const section = frame.locator('[data-section-type="parts"] > :first-child').first();
  await tile.scrollIntoViewIfNeeded();
  await section.scrollIntoViewIfNeeded();
  const box = await section.boundingBox();
  assert(box, "the «Σύνθεση» has no box in the preview");
  // Low in the section's own padding: the new part goes last into the section's root box.
  await tile.dragTo(section, { targetPosition: { x: box.width / 2, y: Math.max(4, box.height - 12) } });
}

/**
 * Press part `fromId` in the preview and let it go over the middle of part `toId` (the builder's move). A part's mark
 * is `display: contents`, so the part's own element inside it is what is pressed.
 */
async function dragPartOnto(page, frame, fromId, toId) {
  const from = await frame.locator(`[data-part="${fromId}"] > *`).first().boundingBox();
  const to = await frame.locator(`[data-part="${toId}"] > *`).first().boundingBox();
  assert(from && to, "a part has no box in the preview");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 12, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
}

/** The first «Σύνθεση» in the saved draft whose root holds a box with part `childId` inside it, or null. */
function savedBoxWith(draft, boxId, childId) {
  for (const entry of draft.base.pages.flatMap((page) => page.sections)) {
    if (entry.type !== "parts") continue;
    const box = (entry.props?.root?.children ?? []).find((part) => part.id === boxId && part.kind === "box");
    if (box && (box.children ?? []).some((part) => part.id === childId)) return box;
  }
  return null;
}

// --- Menus, look settings and the Doctor's own document ----------------------------------------------------

/** The rows of the open menu, a separator written `---`. */
async function openMenuRows(page) {
  return page.evaluate(() => {
    const menu = [...document.querySelectorAll("ul[role=menu]")].find((candidate) => !candidate.hidden && candidate.getClientRects().length > 0);
    if (!menu) return [];
    return [...menu.querySelectorAll(":scope > li")].map((row) => (row.getAttribute("role") === "separator" ? "---" : row.textContent.trim()));
  });
}

/** The widest «Περισσότερα» and publish menu (px), and the room left under them at the window's edges. */
const MENU_MAX_WIDTH = 300;
const MENU_WINDOW_MARGIN = 4;

/** The open menu's box in the window (viewport px). */
async function openMenuBox(page) {
  return page.evaluate(() => {
    const menu = [...document.querySelectorAll("ul[role=menu]")].find((candidate) => !candidate.hidden && candidate.getClientRects().length > 0);
    const box = menu?.getBoundingClientRect();
    return box ? { top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width, viewportHeight: window.innerHeight, viewportWidth: window.innerWidth } : null;
  });
}

/** An open menu is at most 300 px wide and inside the window, however short the window is. */
async function assertMenuFits(page, name) {
  const box = await openMenuBox(page);
  assert(box, `${name}: no open menu`);
  assert(box.width <= MENU_MAX_WIDTH + 1, `${name} is ${Math.round(box.width)} px wide (at most ${MENU_MAX_WIDTH})`);
  assert(box.top >= -1 && box.bottom <= box.viewportHeight + MENU_WINDOW_MARGIN, `${name} runs past the window: ${JSON.stringify(box)}`);
  assert(box.left >= -1 && box.right <= box.viewportWidth + 1, `${name} runs past the window sideways: ${JSON.stringify(box)}`);
}

/**
 * Opens «Περισσότερα»: it may show no stray separator; it lists the site, view and help commands under their headings
 * and leaves out the commands that have a control on screen (undo, the section commands, publishing), which Ctrl K
 * still finds. The «▾» beside «Δημοσίευση» holds the other publishing commands.
 */
async function checkMenus(page) {
  await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
  const rows = await openMenuRows(page);
  const problems = separatorProblems(rows);
  assert(problems.length === 0, `«Περισσότερα»: ${problems.join(", ")} in ${JSON.stringify(rows)}`);
  for (const wanted of ["Ιστότοπος", "Προβολή", "Βοήθεια", "Αποθήκευση", "Ιστορικό εκδόσεων…", "Τυχαία παραλλαγή ιστότοπου…", "Βοήθεια: από το παράδειγμα στη δημοσίευση", "Συντομεύσεις πληκτρολογίου"]) {
    assert(rows.some((row) => row.startsWith(wanted)), `«Περισσότερα» has no «${wanted}»: ${JSON.stringify(rows)}`);
  }
  for (const gone of ["Αναίρεση", "Επανάληψη", "Διπλότυπο ενότητας", "Μετακίνηση πάνω", "Διαγραφή ενότητας", "Κατάσταση δημοσίευσης…", "Αναζήτηση…", "Ρυθμίσεις επεξεργαστή…"]) {
    assert(!rows.some((row) => row.startsWith(gone)), `«Περισσότερα» still has «${gone}»: ${JSON.stringify(rows)}`);
  }
  await assertMenuFits(page, "«Περισσότερα»");
  await page.keyboard.press("Escape");
  const publishMenu = page.locator("[data-publish-menu]");
  await publishMenu.click();
  const publishRows = await openMenuRows(page);
  assert(publishRows.some((row) => row.startsWith("Κατάσταση δημοσίευσης")), `the publish menu has no status: ${JSON.stringify(publishRows)}`);
  // UXF2-B5-A: a test publish is reachable from the editor, so the Owner can practise on a site made from the example.
  assert(publishRows.some((row) => row.startsWith("Δοκιμαστική δημοσίευση…")), `the publish menu has no «Δοκιμαστική δημοσίευση…»: ${JSON.stringify(publishRows)}`);
  await assertMenuFits(page, "the publish menu");
  await page.keyboard.press("Escape");
  await waitUntil(() => publishMenu.evaluate((button) => button === document.activeElement), "the focus back on the publish menu's button");
}

/** The command search (Ctrl K) finds a settings card and goes there: «Ανακοίνωση» opens the settings sheet at it. */
async function checkCommandSearch(page) {
  await page.keyboard.press("Control+K");
  const palette = openDialog(page);
  const search = palette.getByRole("combobox", { name: "Αναζήτηση εντολών" });
  // The commands that left «Περισσότερα» (they have a control on screen) are still found here.
  for (const moved of ["Κατάσταση δημοσίευσης", "Διπλότυπο ενότητας", "Αναίρεση", "Tablet"]) {
    await search.fill(moved);
    await palette.getByRole("option", { name: new RegExp(`^${moved}`) }).first().waitFor();
  }
  await search.fill("Ανακοίνωση");
  // The card itself (a single setting such as «Να εμφανίζεται» is listed too).
  await palette.getByRole("option", { name: /^Ανακοίνωση/ }).first().click();
  const sheet = page.locator("dialog[open]").filter({ has: page.locator('[data-settings-card="announcement"]') }).last();
  await sheet.waitFor();
  // UXF-14 review: a jump on the sheet's first open lands on the card's heading, not left in the search box.
  const announcementToggle = sheet.locator('[data-settings-card="announcement"] h3 button');
  await waitUntil(() => announcementToggle.evaluate((button) => button === document.activeElement), "the focus on the «Ανακοίνωση» card's heading");
  await closeTop(page);
}

/** How many visible elements of `page` match `locator`. */
async function visibleCount(locator) {
  const all = await locator.all();
  let count = 0;
  for (const element of all) if (await element.isVisible()) count += 1;
  return count;
}

/** The plan 54 look settings kept among «Περιεχόμενο», by the outline row of the home page section that has them. */
const LOCKED_LOOK = [
  { row: "Κεντρική εικόνα", locked: ["Σκίαση φόντου (%)", "Θέση φωτογραφίας"], open: "Φωτογραφία φόντου" },
  { row: "Ενσωματωμένος χάρτης", locked: ["Φόρτωση με κλικ"], open: "Διεύθυνση χάρτη προαιρετικό" },
];

/**
 * The editor's menus have no stray separator, a section's actions neither, and each `LOCKED_LOOK` section shows its
 * look settings beside its content field (plan 62: no content-only editor hides them any more). The intro video's
 * width and height are held by the unit tests (no example page has one).
 */
async function menusAndLookSteps(run, page) {
  await step(run, page, "«Περισσότερα» and a section's actions have no stray separator; the command search goes to a card", async () => {
    await checkMenus(page);
    await openOutline(page);
    await outlineHandles(page).first().click();
    const problems = separatorProblems(await openMenuRows(page));
    assert(problems.length === 0, `a section's actions: ${problems.join(", ")}`);
    await page.keyboard.press("Escape");
    assert((await outlineButton(page).getAttribute("aria-expanded")) === "true", "the Esc that closed the row's menu closed «Ενότητες» as well");
    await closeOutline(page);
    await checkCommandSearch(page);
  });
  await step(run, page, "«Ενότητες» → «+ Προσθήκη ενότητας»: one Esc closes the catalogue, the popover stays open and the keyboard is on «+»", async () => {
    await openOutline(page);
    const add = page.locator("[data-outline-add]");
    await add.click();
    await openDialog(page).getByPlaceholder("Αναζήτηση ενότητας…").waitFor();
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "one Esc to close the catalogue");
    assert((await outlineButton(page).getAttribute("aria-expanded")) === "true", "the Esc that closed the catalogue closed «Ενότητες» as well");
    assert(await add.evaluate((button) => button === document.activeElement), "the keyboard did not go back to «+ Προσθήκη ενότητας»");
    await closeOutline(page);
  });
  await step(run, page, "keyboard reach of the settings (UXF2-B7-D): one banner holds the toolbar; F6 goes bar → preview → settings → bar (from inside the frame too) and Shift+F6 back; a section opened from «Ενότητες» and closed gives the keyboard back to «Ενότητες»", async () => {
    assert((await page.getByRole("banner").count()) === 1, "the editor has no single banner");
    assert((await page.getByRole("banner").locator("[data-outline-button]").count()) === 1, "«Ενότητες» is not inside the banner");
    await openOutline(page);
    await outlineRows(page).first().click();
    await inspector(page).waitFor();
    assert((await page.getByRole("link", { name: "Μετάβαση στις ρυθμίσεις", exact: true }).count()) === 1, "no second skip link while the settings are open");
    const focusIs = (where) =>
      page.evaluate((area) => {
        const active = document.activeElement;
        if (area === "preview") return active?.tagName === "IFRAME" && active.closest(".editor-preview") !== null;
        if (area === "settings") return active?.closest('[data-editor-panel="inspector"]') !== null && active !== null;
        return active?.closest(".editor-top") !== null && active !== null;
      }, where);
    const pressUntil = async (key, where) => {
      await page.keyboard.press(key);
      await waitUntil(() => focusIs(where), `${key} to put the keyboard in the ${where}`);
    };
    await outlineButton(page).focus();
    await pressUntil("F6", "preview");
    // This press lands in the frame: it reaches the editor as the frame's key message.
    await pressUntil("F6", "settings");
    await pressUntil("F6", "bar");
    await pressUntil("Shift+F6", "settings");
    await pressUntil("Shift+F6", "preview");
    await pressUntil("Shift+F6", "bar");
    await inspector(page).getByRole("button", { name: "Κλείσιμο", exact: true }).click();
    await inspector(page).waitFor({ state: "detached" });
    await waitUntil(() => outlineButton(page).evaluate((button) => button === document.activeElement), "the keyboard to go back to «Ενότητες» after closing the settings");
    assert((await page.getByRole("link", { name: "Μετάβαση στις ρυθμίσεις", exact: true }).count()) === 0, "the second skip link outlived the settings");
  });
  await step(run, page, "the catalogue's preview card shows the live frame, wider than 100 px, not an empty box (UXF2 V3-1)", async () => {
    await openOutline(page);
    await page.locator("[data-outline-add]").click();
    const dialog = openDialog(page);
    await dialog.getByPlaceholder("Αναζήτηση ενότητας…").waitFor();
    // A pick (one click picks, a double click would add) draws the picked section in the card.
    await dialog.locator(".catalogue-row").nth(1).click();
    // Measured once ready: while loading, the frame is absolutely placed across the card and is wide even without the
    // fix. `ComponentPreview` gives up after 15 s («failed»: the frame is removed), so the wait allows a little more.
    const readyFrame = dialog.locator('.catalogue-preview .component-frame[data-state="ready"]');
    await waitUntil(async () => (await readyFrame.count()) === 1, "the preview frame to be ready (not «failed»)", 20_000);
    const frameWidth = await readyFrame.evaluate((frame) => frame.getBoundingClientRect().width);
    assert(frameWidth > 100, `the ready preview frame is ${frameWidth} px wide, not wider than 100 px`);
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the catalogue to close");
    await closeOutline(page);
  });
  await step(run, page, "the hero's veil and position and the map's consent are shown", async () => {
    for (const section of LOCKED_LOOK) {
      await chooseRow(page, section.row);
      assert(await showInInspector(page, inspector(page).getByText(section.open, { exact: true })), `«${section.open}» missing`);
      for (const label of section.locked) {
        assert(await showInInspector(page, inspector(page).getByText(label, { exact: true })), `«${label}» missing`);
        assert((await visibleCount(page.getByText(label, { exact: true }))) > 0, `«${label}» missing`);
      }
    }
  });
}

/** A trimmed copy of the Doctor's own document (dr-deigmatias, plan 56); `src/lib/dr-deigmatias-compat.test.ts` says what. */
const DRK_FIXTURE = join(REPO_ROOT, "src", "lib", "test-fixtures", "dr-deigmatias", "content.json");

/** Plan 56: the Doctor's own document (CI too: the fixture is in this repository), linked as a site from a copy in the run's folder, opens in the editor. */
async function drkDocumentSteps(run, page) {
  await step(run, page, "the Doctor's own document opens in the editor", async () => {
    const folder = join(run.shotDir, "drk-document");
    mkdirSync(join(folder, "content"), { recursive: true });
    writeFileSync(join(folder, "content", "content.json"), readFileSync(DRK_FIXTURE));
    const slug = testSlug("drkdoc", run.stamp);
    run.created.add(slug);
    const created = await api(page, "POST", "/restoria/api/sites", { slug, displayName: `E2E DRK DOC ${run.stamp}`, source: { kind: "link", path: folder } });
    assert(created.status === 201 || created.status === 200, `linking his document answered ${created.status} ${JSON.stringify(created.json)}`);
    await page.goto(`${run.config.baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    // The page tabs show his pages, and «Ρυθμίσεις ιστότοπου» has its «Στυλ» card (his colours and fonts).
    await page.getByRole("navigation", { name: "Σελίδες", exact: true }).locator("[data-page-slug], .page-select").first().waitFor();
    const sheet = await openSiteSettings(page);
    await sheet.locator('[data-settings-card="style"]').waitFor();
    await closeTop(page);
  });
}

// --- Plan 62 Phase 5: the dashboard, the activity tray, «Νέος πελάτης…», the languages and the themes -------------

/** The sessionStorage entry the activity tray follows (`activity-store.ts`): a build of `slug` that started now. */
async function followBuildOf(page, slug) {
  await page.evaluate((siteSlug) => {
    sessionStorage.setItem("restoria:activity", JSON.stringify({ slug: siteSlug, kind: "build", startedAt: Date.now() }));
  }, slug);
}

/**
 * The colour scheme the page shows: the tokens set `color-scheme` on `<html>` with the colours, and `selector`'s
 * background (a bar or a card on the surface colour) must agree with it.
 */
async function shownScheme(page, selector) {
  return page.evaluate((target) => {
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    const element = document.querySelector(target);
    const channels = element ? (getComputedStyle(element).backgroundColor.match(/\d+(\.\d+)?/g) ?? []).map(Number) : [];
    const [red = 255, green = 255, blue = 255] = channels;
    const darkBackground = (0.299 * red + 0.587 * green + 0.114 * blue) / 255 < 0.5;
    if (scheme === "dark" && darkBackground) return "dark";
    if (scheme === "light" && !darkBackground) return "light";
    return `mixed (${scheme}, background ${channels.join(",")})`;
  }, selector);
}

/** Presses the theme switch and waits until `selector` shows `scheme`. */
async function switchTheme(page, selector, scheme) {
  await page.locator("[data-theme-switch]").first().click();
  await waitUntil(async () => (await shownScheme(page, selector)) === scheme, `the ${scheme} scheme on ${selector}`);
}

/** Every command of the dashboard's «Περισσότερα», which the plan keeps visible there. */
// «Πελάτες» is a button of the header since UXF-28, not an item of this menu.
const DASHBOARD_MORE = ["Ρυθμίσεις δημοσίευσης…", "Ρυθμίσεις επεξεργαστή…", "Αναβάθμιση όλων…", "Επαναφορά από GitHub…", "Βιβλιοθήκη…", "Βοήθεια…", "Γλωσσάρι…"];

/** A point on the dark backdrop of the open dialog: left of its box, a little under the window's top. */
async function backdropPoint(dialog) {
  const box = await dialog.boundingBox();
  assert(box && box.x > 24, `the dialog leaves no backdrop at its left: ${JSON.stringify(box)}`);
  return { x: Math.floor(box.x / 2), y: 16 };
}

/**
 * Option B on the dashboard (plan 62 Phase 5, D1–D5): the filters, «Χρειάζονται προσοχή», «Περισσότερα» and the
 * command field; «Νέος πελάτης…» as four steps (closed before it creates anything: its last step would publish);
 * the activity tray following a build, on the dashboard and in the editor, without blocking either. Site A is a
 * local site, so its status answers «local» at once and no request leaves the computer.
 */
async function dashboardSteps(run, page, siteA) {
  const { baseUrl } = run.config;
  await step(run, page, "dashboard: filters, «Περισσότερα» and the command field that opens a site", async () => {
    // The chips are drawn from six sites up, or while a filter is chosen (UXF2-B12-E, B1-12). The plain page first, as an
    // Owner opens it: the «Φίλτρο» row is there only from six sites up.
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    const list = await api(page, "GET", "/restoria/api/sites");
    const siteName = list.json?.sites?.find((site) => site.slug === siteA.slug)?.displayName;
    assert(siteName, "site A is not in the site list");
    const filters = page.getByRole("group", { name: "Φίλτρο", exact: true });
    const siteCount = list.json.sites.length;
    assert((await filters.count()) === (siteCount >= 6 ? 1 : 0), `${siteCount} sites: the «Φίλτρο» row should ${siteCount >= 6 ? "" : "not "}be drawn`);
    // The walker's few sites reach the chips through the address, which also proves that the filter in the address is honoured.
    await page.goto(`${baseUrl}/restoria?filter=local`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    const row = page.locator(`[data-site="${siteA.slug}"]`);
    // The chips carry their counts (UXF-27): «Δεν φαίνονται στο κοινό (3)», «Δημοσιευμένοι (0)».
    const chip = (label) => filters.getByRole("button", { name: new RegExp(`^${label} \\(\\d+\\)$`) });
    await chip("Δεν φαίνονται στο κοινό").waitFor();
    assert((await chip("Δεν φαίνονται στο κοινό").getAttribute("aria-pressed")) === "true", "the chip is not pressed on a page opened with ?filter=local");
    await row.waitFor();
    await chip("Δημοσιευμένοι").click();
    // The chosen filter is written to the address (UXF-27).
    await page.waitForURL("**/restoria?filter=live");
    await row.waitFor({ state: "detached" });
    await chip("Όλοι").click();
    await row.waitFor();
    await page.waitForURL((url) => !url.searchParams.has("filter"));
    // One keyboard stop per row (UXF2-B12-F, B1-27): going back with Shift+Tab from «Άνοιγμα» never lands on the name link.
    const nameLink = row.locator(".cp-site-title a");
    await row.getByRole("link", { name: `Άνοιγμα του «${siteName}»`, exact: true }).focus();
    await page.keyboard.press("Shift+Tab");
    assert(!(await nameLink.evaluate((link) => link === document.activeElement)), "the site's name link is a second keyboard stop beside «Άνοιγμα»");
    // «Χρειάζονται προσοχή» shows only while something needs the Owner; then it has its heading.
    const attention = page.locator("section.cp-attention");
    if (await attention.count()) await attention.getByRole("heading", { name: "Χρειάζονται προσοχή" }).waitFor();
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    const rows = await openMenuRows(page);
    for (const wanted of DASHBOARD_MORE) assert(rows.some((text) => text.startsWith(wanted)), `the dashboard's «Περισσότερα» has no «${wanted}»: ${JSON.stringify(rows)}`);
    // UXF-28: «Πελάτες» is a header link, the printed guide says which guide it is, and a tool with nothing to act on says why.
    assert(!rows.some((text) => text.startsWith("Πελάτες")), `«Πελάτες» is still in «Περισσότερα»: ${JSON.stringify(rows)}`);
    assert(rows.some((text) => text.startsWith("Εκτύπωση οδηγίας κλειδιού κατασκευής…")), `no «Εκτύπωση οδηγίας κλειδιού κατασκευής…»: ${JSON.stringify(rows)}`);
    const disabledWithoutReason = await page.evaluate(() => {
      const menu = [...document.querySelectorAll("ul[role=menu]")].find((candidate) => !candidate.hidden && candidate.getClientRects().length > 0);
      return [...(menu?.querySelectorAll('li[aria-disabled="true"]') ?? [])].filter((item) => !item.querySelector(".admin-menu-hint")).map((item) => item.textContent.trim());
    });
    assert(disabledWithoutReason.length === 0, `disabled items of «Περισσότερα» without a reason: ${JSON.stringify(disabledWithoutReason)}`);
    // Without publish settings «Επαναφορά από GitHub…» is disabled with its reason, and a click on it opens nothing and asks the server nothing (it answered 409 before).
    const publishOverview = await api(page, "GET", "/restoria/api/publish-overview");
    if (publishOverview.json?.settings?.configured === false) {
      const restore = page.locator('ul[role="menu"]:visible li[role="menuitem"]').filter({ hasText: "Επαναφορά από GitHub…" });
      assert((await restore.getAttribute("aria-disabled")) === "true", "«Επαναφορά από GitHub…» is not disabled while the publish settings are missing");
      assert((await restore.locator(".admin-menu-hint").innerText()).trim() === "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.", "«Επαναφορά από GitHub…» does not say the settings come first");
      const conflicts = [];
      const noteConflict = (response) => {
        if (response.status() === 409) conflicts.push(response.url());
      };
      page.on("response", noteConflict);
      try {
        await restore.click({ force: true });
        await page.waitForTimeout(500);
      } finally {
        page.off("response", noteConflict);
      }
      assert((await page.locator("dialog[open]").count()) === 0, "a click on the disabled «Επαναφορά από GitHub…» opened a dialog");
      assert(conflicts.length === 0, `a click on the disabled «Επαναφορά από GitHub…» got a 409: ${JSON.stringify(conflicts)}`);
    }
    await page.keyboard.press("Escape");
    await page.getByRole("navigation", { name: "Εντολές", exact: true }).getByRole("link", { name: "Πελάτες", exact: true }).waitFor();
    // The row's ⋯ menu: no second «Άνοιγμα», «Μεταφορά στον κάδο…» last.
    await row.getByRole("button", { name: /^Ενέργειες για τον ιστότοπο/ }).click();
    const rowRows = await openMenuRows(page);
    assert(!rowRows.some((text) => text.startsWith("Άνοιγμα")), `the row menu still has «Άνοιγμα»: ${JSON.stringify(rowRows)}`);
    assert(rowRows.at(-1)?.startsWith("Μεταφορά στον κάδο…"), `«Μεταφορά στον κάδο…» is not last in the row menu: ${JSON.stringify(rowRows)}`);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Βρείτε ιστότοπο ή ενέργεια…", exact: true }).click();
    const palette = openDialog(page);
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill(siteName);
    await palette.getByRole("option", { name: siteName }).first().click();
    await page.waitForURL(`**/restoria/sites/${siteA.slug}`, { timeout: 30_000 });
    await waitForPreview(page);
  });

  await step(run, page, "dashboard: a click on the backdrop closes the search and returns the focus; a form dialog stays open", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    const opener = page.getByRole("button", { name: "Βρείτε ιστότοπο ή ενέργεια…", exact: true });
    await opener.click();
    const palette = openDialog(page);
    const search = palette.getByRole("combobox", { name: "Αναζήτηση εντολών" });
    await search.waitFor();
    const point = await backdropPoint(palette);
    // A press inside the dialog dragged out onto the backdrop is not a backdrop click.
    const inside = await search.boundingBox();
    await page.mouse.move(inside.x + inside.width / 2, inside.y + inside.height / 2);
    await page.mouse.down();
    await page.mouse.move(point.x, point.y);
    await page.mouse.up();
    await afterFrames(page);
    assert((await page.locator("dialog[open]").count()) === 1, "a drag from inside onto the backdrop closed the search");
    await page.mouse.click(point.x, point.y);
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the search to close on a backdrop click");
    await waitUntil(() => opener.evaluate((button) => button === document.activeElement), "the focus back on the search button");

    await startFromDashboardMenu(page, "Ιστότοπος χωρίς πελάτη…");
    const form = openDialog(page);
    const typed = `E2E ${run.stamp}`;
    await form.getByLabel("Όνομα στη λίστα").fill(typed);
    await page.mouse.click((await backdropPoint(form)).x, 16);
    await afterFrames(page);
    assert((await page.locator("dialog[open]").count()) === 1, "a backdrop click closed the new-site form");
    assert((await form.getByLabel("Όνομα στη λίστα").inputValue()) === typed, "a backdrop click lost the typed name");
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the new-site form to close on Esc");
  });

  await step(run, page, "dashboard: «Νέος πελάτης…» is a side sheet of four steps up to «Έλεγχος», closed unsent", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
    const sheet = openDialog(page);
    assert((await sheet.getAttribute("data-placement")) === "side", "«Νέος πελάτης…» is not a side sheet");
    const steps = sheet.getByRole("navigation", { name: "Βήματα", exact: true }).getByRole("button");
    assert((await steps.count()) === 4, `«Νέος πελάτης…» has ${await steps.count()} steps`);
    const doctor = `Δρ. E2E ${run.stamp.slice(-4)}`;
    // A required field's name ends with the hidden word «Υποχρεωτικό» (RS-EDITOR-REQUIRED).
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).fill(doctor);
    await sheet.getByRole("combobox", { name: "Ειδικότητα Υποχρεωτικό", exact: true }).selectOption({ index: 1 });
    for (let count = 0; count < 3; count++) await sheet.getByRole("button", { name: "Επόμενο", exact: true }).click();
    assert((await steps.nth(3).getAttribute("aria-current")) === "step", "the fourth step «Έλεγχος» is not the current one");
    await sheet.getByText(doctor).first().waitFor();
    await sheet.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).waitFor();
    // UXF-02: the sheet only creates the site; there is no publish button, the first publish comes from «Τι λείπει».
    assert((await sheet.getByRole("button", { name: "Δημιουργία και πρώτη δημοσίευση", exact: true }).count()) === 0, "«Δημιουργία και πρώτη δημοσίευση» is still on the sheet");
    await sheet.getByText("Η πρώτη δημοσίευση γίνεται μετά, από το «Τι λείπει» του ιστότοπου, όταν συμπληρωθούν όσα ζητά.", { exact: true }).waitFor();
    await closeTypedClientSheet(page, sheet);
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "«Νέος πελάτης…» to close");
  });

  // RS-UX-SCHEDULE: step 2 «Ωράριο» is one picker: a usual schedule fills the week and shows as a line, «Δικό μου ωράριο…» opens seven day rows, «Αργότερα» leaves it out.
  await step(run, page, "dashboard: «Νέος πελάτης…» step 2 «Συνηθισμένο ωράριο» fills the week from a usual schedule, «Δικό μου ωράριο…» opens seven day rows and «Αργότερα» says no hours are set", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
    const sheet = openDialog(page);
    // The step above closed its typed sheet as a draft, which this sheet offers; the sheet starts empty (as the step below does).
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).waitFor();
    const startEmpty = sheet.getByRole("button", { name: "Διαγραφή πρόχειρου και νέα φόρμα", exact: true });
    if ((await startEmpty.count()) > 0) await startEmpty.click();
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).fill(`Δρ. E2E Ωράριο ${run.stamp.slice(-4)}`);
    await sheet.getByRole("combobox", { name: "Ειδικότητα Υποχρεωτικό", exact: true }).selectOption({ index: 1 });
    await sheet.getByRole("button", { name: "Επόμενο", exact: true }).click();
    const usualHours = sheet.getByLabel("Συνηθισμένο ωράριο", { exact: true });
    await usualHours.selectOption("weekdays-split");
    await sheet.getByText("Δευ–Παρ 09:00–14:00 & 17:00–21:00 · Σαβ–Κυρ: κλειστά", { exact: true }).waitFor();
    await usualHours.selectOption("custom");
    await waitUntil(async () => (await sheet.locator(".hours-day").count()) === 7, "«Δικό μου ωράριο…» to open seven day rows");
    await usualHours.selectOption("later");
    await sheet.getByText("Δεν έχει οριστεί ωράριο.", { exact: true }).waitFor();
    await closeTypedClientSheet(page, sheet);
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "«Νέος πελάτης…» to close after the hours step");
  });

  // RS-UX-FIX-07: a lighter «Νέος πελάτης…»: «Ιατρός» and «Ιατρείο» open, the rest folded with a filled count; «Έλεγχος» lists the typed facts.
  await step(run, page, "dashboard: «Νέος πελάτης…» step 1 has «Ιατρός» and «Ιατρείο» open and the folded groups closed; «Έλεγχος» shows the typed phone, e-mail and address, each with «Αλλαγή»", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
    const sheet = openDialog(page);
    // UXF2-B12-B: the step above closed its typed sheet as a draft, which this sheet offers; an unanswered offer keeps the
    // new typing from being kept (the close would ask), so the sheet starts empty. The offer is read with the first render.
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).waitFor();
    const startEmpty = sheet.getByRole("button", { name: "Διαγραφή πρόχειρου και νέα φόρμα", exact: true });
    if ((await startEmpty.count()) > 0) await startEmpty.click();
    const steps = sheet.getByRole("navigation", { name: "Βήματα", exact: true }).getByRole("button");
    const panel = sheet.locator('[data-step-panel="1"]');
    const openLegends = await panel.locator("fieldset.cp-client-group > legend").allTextContents();
    assert(JSON.stringify(openLegends) === JSON.stringify(["Ιατρός", "Ιατρείο"]), `step 1 shows the open groups ${JSON.stringify(openLegends)}`);
    const folds = await panel.locator("details.cp-client-fold").evaluateAll((elements) =>
      elements.map((element) => ({ text: element.querySelector("summary").textContent.replace(/\s+/g, " ").trim(), open: element.open })),
    );
    // UXF2-B12-B (B2-13) folded «Περισσότερα για τον ιατρό» and «Στοιχεία επικοινωνίας» too: five folds, all closed and empty.
    for (const name of ["Περισσότερα για τον ιατρό", "Στοιχεία επικοινωνίας", "Νομικά", "Φωτογραφίες", "Αγγλική έκδοση (EN)"]) {
      const fold = folds.find((entry) => entry.text.startsWith(name));
      assert(fold && fold.text.endsWith("0 συμπληρωμένα") && !fold.open, `the folded group «${name}» is ${JSON.stringify(fold)}`);
    }
    assert(folds.length === 5, `step 1 has ${folds.length} folded groups`);
    // A fact typed in a folded group counts at once.
    const legal = panel.locator("details.cp-client-fold").filter({ hasText: "Νομικά" });
    await legal.locator("summary").click();
    await legal.getByRole("textbox", { name: "ΑΦΜ προαιρετικό", exact: true }).fill("090000045");
    await waitUntil(async () => ((await legal.locator("summary").textContent()) ?? "").includes("1 συμπληρωμένο"), "«Νομικά» to count the typed ΑΦΜ");
    await legal.locator("summary").click();

    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).fill(`Δρ. E2E Έλεγχος ${run.stamp.slice(-4)}`);
    await sheet.getByRole("combobox", { name: "Ειδικότητα Υποχρεωτικό", exact: true }).selectOption({ index: 1 });
    await openSheetFolds(sheet);
    await sheet.getByRole("textbox", { name: "Τηλέφωνο προαιρετικό", exact: true }).fill(RECORD_PHONE);
    await sheet.getByRole("textbox", { name: "Email προαιρετικό", exact: true }).fill("e2e-review@example.test");
    await sheet.getByRole("textbox", { name: "Οδός προαιρετικό", exact: true }).fill(RECORD_ADDRESS.street);
    await sheet.getByRole("textbox", { name: "Πόλη προαιρετικό", exact: true }).fill(RECORD_ADDRESS.city);

    // Step 3: the logins are named per account, and without keys there is a sentence, not a select of one option.
    await steps.nth(2).click();
    for (const name of ["Cloudflare: Στοιχεία εισόδου", "Cloudflare: Ανάκτηση", "Google: Στοιχεία εισόδου", "Καταχωρητής: Ανάκτηση"]) {
      assert((await sheet.getByRole("textbox", { name, exact: true }).count()) === 1, `no single account input is named «${name}»`);
    }
    const choice = sheet.getByRole("combobox", { name: "Cloudflare", exact: true });
    await waitUntil(async () => (await choice.count()) === 0 || (await choice.locator("option").count()) > 1, "the Cloudflare choice to settle (the select shows only «Φόρτωση…» while the accounts load)");
    if ((await choice.count()) === 0) assert((await sheet.getByText("Χωρίς κλειδιά Cloudflare").count()) === 1, "no Cloudflare select and no sentence in its place");
    else assert((await choice.locator("option").count()) > 1, "the Cloudflare select offers a single option");

    await steps.nth(3).click();
    const summary = sheet.locator(".cp-client-summary");
    const reviewed = (await summary.textContent()) ?? "";
    for (const fact of [RECORD_PHONE, "e2e-review@example.test", RECORD_ADDRESS.street, RECORD_ADDRESS.city, "090000045"]) {
      assert(reviewed.includes(fact), `«Έλεγχος» does not show «${fact}»`);
    }
    // «Αλλαγή» jumps to the step and the field; a fact in a folded group opens the group.
    await summary.getByRole("button", { name: "Αλλαγή: Τηλέφωνο", exact: true }).click();
    assert((await steps.nth(0).getAttribute("aria-current")) === "step", "«Αλλαγή» of the phone did not go to step 1");
    const phone = sheet.getByRole("textbox", { name: "Τηλέφωνο προαιρετικό", exact: true });
    await waitUntil(() => phone.evaluate((input) => input === document.activeElement), "the phone field to take the focus");
    await steps.nth(3).click();
    await summary.getByRole("button", { name: "Αλλαγή: ΑΦΜ", exact: true }).click();
    const vat = sheet.getByRole("textbox", { name: "ΑΦΜ προαιρετικό", exact: true });
    await waitUntil(() => vat.evaluate((input) => input === document.activeElement && input.closest("details").open), "the ΑΦΜ field to open its group and take the focus");
    await closeTypedClientSheet(page, sheet);
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "«Νέος πελάτης…» to close after the review");
  });

  // UXF-01, UXF2-B12-B: Esc on a sheet with a typed name keeps a draft that the next sheet offers (no question); «Διαγραφή πρόχειρου και νέα φόρμα» drops it.
  await step(run, page, "dashboard: «Νέος πελάτης…» keeps a typed sheet as a draft when closed (no question), offers «Συνέχεια από το πρόχειρο» when it opens again, and «Διαγραφή πρόχειρου και νέα φόρμα» drops the draft", async () => {
    const draftKey = "restoria.clientSheetDraft";
    const doctorBox = (sheet) => sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true });
    const offerButton = (sheet) => sheet.getByRole("button", { name: /^Συνέχεια από το πρόχειρο της \d{2}\/\d{2}\/\d{4}$/ });
    const openClientSheet = async () => {
      await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
      const sheet = openDialog(page);
      // Drawn before anything is counted on it: a count of zero must not pass before the sheet exists.
      await doctorBox(sheet).waitFor();
      return sheet;
    };
    const closeEmptySheet = async () => {
      await page.keyboard.press("Escape");
      await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "an untouched sheet to close on Esc without a question");
    };
    await page.goto(`${baseUrl}/restoria`);
    await page.evaluate((key) => localStorage.removeItem(key), draftKey);
    const doctor = `Δρ. E2E Πρόχειρο ${run.stamp.slice(-4)}`;

    let sheet = await openClientSheet();
    assert((await offerButton(sheet).count()) === 0, "a draft is offered although none was saved");
    // R-014: the name the sheet focuses is not red when the focus leaves it unfilled.
    await sheet.getByRole("heading", { name: "Νέος πελάτης", exact: true }).click();
    assert((await sheet.getByText("Γράψτε το όνομα του ιατρού", { exact: false }).count()) === 0, "the empty name turned red after a click elsewhere");
    assert((await sheet.locator('[aria-invalid="true"]').count()) === 0, "a field is marked invalid before anything was typed");
    await closeEmptySheet();
    // R-014: on a phone the name does not take the focus (the keyboard would cover the sheet).
    await page.setViewportSize({ width: 600, height: 900 });
    try {
      sheet = await openClientSheet();
      assert(!(await doctorBox(sheet).evaluate((input) => input === document.activeElement)), "the name took the focus on a phone");
      await closeEmptySheet();
    } finally {
      await page.setViewportSize(DESKTOP);
    }
    sheet = await openClientSheet();
    await doctorBox(sheet).fill(doctor);
    // UXF2-B12-B: the draft is kept, so Esc closes at once (no question) and the dashboard says «Κρατήθηκε ως πρόχειρο.».
    await page.keyboard.press("Escape");
    await page.getByText("Κρατήθηκε ως πρόχειρο.", { exact: true }).first().waitFor();
    assert((await page.getByRole("heading", { name: "Κλείσιμο χωρίς αποθήκευση;", exact: true }).count()) === 0, "a kept draft still asked before closing");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the sheet to close after «Κλείσιμο»");

    sheet = await openClientSheet();
    assert((await doctorBox(sheet).inputValue()) === "", "the reopened sheet is not empty");
    // The offer holds the focus, and typing does not answer it: it stays until «Συνέχεια…» or «Διαγραφή πρόχειρου και νέα φόρμα».
    await waitUntil(() => offerButton(sheet).evaluate((button) => button === document.activeElement), "the offer to take the focus");
    await doctorBox(sheet).fill("x");
    // An absence cannot be waited for: one bounded wait past the sheet's 500 ms save delay, then the draft must be the old one.
    await page.waitForTimeout(700);
    assert((await offerButton(sheet).count()) === 1, "typing hid the offer without an answer");
    // Drafts are kept per start (the key is the sheet's opening values), so look for the new-client draft by its name.
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), draftKey);
    const storedNames = Object.values(stored.drafts ?? {}).map((draft) => draft?.values?.nameEl);
    assert(storedNames.includes(doctor) && !storedNames.includes("x"), "typing under an unanswered offer replaced the saved draft");
    await offerButton(sheet).click();
    assert((await doctorBox(sheet).inputValue()) === doctor, "«Συνέχεια από το πρόχειρο» did not bring the name back");
    await closeTypedClientSheet(page, sheet);

    sheet = await openClientSheet();
    await sheet.getByRole("button", { name: "Διαγραφή πρόχειρου και νέα φόρμα", exact: true }).click();
    assert((await offerButton(sheet).count()) === 0, "«Διαγραφή πρόχειρου» left the offer on screen");
    assert((await doctorBox(sheet).inputValue()) === "", "«Διαγραφή πρόχειρου» did not leave the form empty");
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "an untouched sheet to close on Esc without a question");
    sheet = await openClientSheet();
    assert((await offerButton(sheet).count()) === 0, "«Διαγραφή πρόχειρου» did not remove the draft");
    await closeTop(page);
  });

  await step(run, page, "the activity tray follows a build on the dashboard and in the editor, and blocks neither", async () => {
    const tray = page.locator("[data-activity-tray]");
    await followBuildOf(page, siteA.slug);
    await page.reload();
    await tray.waitFor();
    // The status answered (a local site: nothing to build), so the box offers «Λεπτομέρειες».
    await tray.locator(".cp-tray-button").first().waitFor();
    assert(!(await page.locator("dialog[open]").count()), "the tray opened a dialog");
    const box = await tray.boundingBox();
    assert(box && box.x + box.width > DESKTOP.width - 48 && box.y + box.height > DESKTOP.height - 48, `the tray is not in the bottom right corner: ${JSON.stringify(box)}`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    // In the editor too: the preview and the outline work while it shows; «Κλείσιμο» ends it.
    await followBuildOf(page, siteA.slug);
    await page.goto(`${baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    await tray.waitFor();
    await openOutline(page);
    await closeOutline(page);
    await tray.getByRole("button", { name: "Κλείσιμο", exact: true }).click();
    await tray.waitFor({ state: "detached" });
    const stored = await page.evaluate(() => sessionStorage.getItem("restoria:activity"));
    assert(!stored, `the closed tray is still followed: ${stored}`);
  });
}

/** The «Πελάτες» records of the editor, as `GET /restoria/api/clients` lists them. */
async function listClientRecords(page) {
  const answer = await api(page, "GET", "/restoria/api/clients");
  assert(answer.status === 200 && Array.isArray(answer.json?.clients), `the clients list answered ${answer.status}`);
  return answer.json.clients;
}

/** The phone «Νέος πελάτης…» is given, and the one typed later in the editor. */
const RECORD_PHONE = "2310 123456";
const CHANGED_PHONE = "2310 654321";
/** The address «Νέος πελάτης…» is given, then «Οδός» changed in the editor (RS-UX-FIX-05). */
const RECORD_ADDRESS = { street: "Οδός E2E 7", zip: "54623", area: "Κέντρο", city: "Θεσσαλονίκη" };
const CHANGED_STREET = "Οδός E2E 99";

/** One intake form as the intake-form Worker emails it (the shape of `client-dialog-file.test.ts`'s `LEGACY_INTAKE_JSON`). */
function intakePayload({ name, email, phone, stamp }) {
  return {
    vertical: "doctor",
    seed: {
      identity: { name: { el: name, en: `E2E Office ${stamp}` } },
      contact: {
        phone,
        email,
        address: { street: "Οδός 1", zip: "11111", area: "Αθήνα", city: "Αθήνα", full: "Οδός 1, Αθήνα" },
        hours: [{ day: "monday", open: true, ranges: [{ open: "09:00", close: "17:00" }] }],
      },
      presence: { google: "https://www.google.com/maps/place/example", googleMaps: "https://maps.google.com/?cid=1" },
    },
    items: [{ name: "Υπέρηχος" }],
    photos: [{ filename: "storefront.jpg", caption: "Storefront" }],
    submittedAt: new Date().toISOString(),
  };
}

/**
 * RS-UX-FIX-01, one client record: «Νέος πελάτης…» makes the «Πελάτες» record with its site; the record shows the
 * site's name and phone and the guide's steps read-only; and a «Τηλέφωνο» changed in the editor shows on the record.
 * Nothing is typed twice: each fact is typed once, where it starts. UXF-11: the old intake page is gone; its address
 * redirects to «Πελάτες» and the legacy intake JSON is read by the sheet's file row.
 */
async function clientRecordSteps(run, page) {
  const { baseUrl } = run.config;
  const tag = run.stamp.slice(-4);
  const slug = testSlug("r", run.stamp);
  const doctor = `Δρ. E2E Εγγραφή ${tag}`;
  const email = `e2e-client-${run.stamp}@example.test`;
  let record = null;

  await step(run, page, "client record: «Νέος πελάτης…» → «Δημιουργία» makes one «Πελάτες» record with that site, name and phone", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
    const sheet = openDialog(page);
    // Each fact is typed once, here; a required field's name ends with «Υποχρεωτικό» (RS-EDITOR-REQUIRED).
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).fill(doctor);
    await sheet.getByRole("combobox", { name: "Ειδικότητα Υποχρεωτικό", exact: true }).selectOption({ index: 1 });
    await openSheetFolds(sheet);
    await sheet.getByRole("textbox", { name: "Τηλέφωνο προαιρετικό", exact: true }).fill(RECORD_PHONE);
    await sheet.getByRole("textbox", { name: "Email προαιρετικό", exact: true }).fill(email);
    // The address parts are typed once; the site keeps «Πλήρης διεύθυνση» empty so it follows them (RS-UX-FIX-05).
    await sheet.getByRole("textbox", { name: "Οδός προαιρετικό", exact: true }).fill(RECORD_ADDRESS.street);
    await sheet.getByRole("textbox", { name: "Ταχυδρομικός κώδικας προαιρετικό", exact: true }).fill(RECORD_ADDRESS.zip);
    await sheet.getByRole("textbox", { name: "Περιοχή προαιρετικό", exact: true }).fill(RECORD_ADDRESS.area);
    await sheet.getByRole("textbox", { name: "Πόλη προαιρετικό", exact: true }).fill(RECORD_ADDRESS.city);
    // «Υπηρεσίες» is optional (UX-029): one service per line, kept as the site's services.
    await sheet.getByRole("textbox", { name: "Υπηρεσίες προαιρετικό", exact: true }).fill("Εξέταση E2E\nΈλεγχος E2E");
    for (let count = 0; count < 3; count++) await sheet.getByRole("button", { name: "Επόμενο", exact: true }).click();
    await sheet.getByRole("textbox", { name: "Όνομα Υποχρεωτικό", exact: true }).fill(`E2E R ${run.stamp}`);
    await sheet.getByRole("textbox", { name: "Όνομα φακέλου Υποχρεωτικό", exact: true }).fill(slug);
    run.created.add(slug);
    await sheet.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).click();
    await sheet.getByText("Ο ιστότοπος δημιουργήθηκε.", { exact: true }).waitFor({ timeout: 30_000 });
    // The record is made right after the site: wait for it before leaving the page.
    const records = await waitUntil(async () => {
      const list = await listClientRecords(page);
      return list.some((client) => client.siteSlug === slug) ? list : null;
    }, `the «Πελάτες» record of ${slug}`);
    const mine = records.filter((client) => client.siteSlug === slug);
    assert(mine.length === 1, `${mine.length} records have the site ${slug}`);
    record = mine[0];
    run.clients.add(record.id);
    assert(records.filter((client) => client.name === doctor).length === 1, `more than one record is named «${doctor}»`);
    const typedServices = (await readDraft(page, slug)).base.practice.services.map((service) => service.name.el);
    assert(JSON.stringify(typedServices) === JSON.stringify(["Εξέταση E2E", "Έλεγχος E2E"]), `the site's services are ${JSON.stringify(typedServices)}`);
    assert(record.name === doctor, `the record's name is «${record.name}»`);
    assert(record.phone === RECORD_PHONE, `the record's phone is «${record.phone}»`);
    assert(record.email === email, `the record's «Email πελάτη» is «${record.email}»`);
    assert(record.specialtyId, "the record has no specialty");
    assert(["name", "specialtyId", "phone"].every((field) => record.fromSite?.includes(field)), `the record does not read ${JSON.stringify(record.fromSite)} from the site`);
  });

  // RS-ONBOARD-07: the client just made waits on the dashboard's «Πίνακας παράδοσης» for the Doctor's Cloudflare account.
  await onboardingBoardSteps(run, page, STEP_HELPERS, { slug, name: doctor });

  // UXF-11: the one file door. Ctrl+K and «Νέος ιστότοπος…» offer «Από αρχείο…» (no «Από φόρμα στοιχείων…» any more), and the old
  // intake address leads to «Πελάτες» with the notice that its import is part of «Από αρχείο…».
  await step(run, page, "file door: Ctrl+K and «Νέος ιστότοπος…» offer «Από αρχείο…», and /restoria/intake redirects to «Πελάτες» with a notice", async () => {
    const palette = await openDashboardSearch(page, baseUrl);
    const search = palette.getByRole("combobox", { name: "Αναζήτηση εντολών" });
    await search.fill("αρχείο");
    await palette.getByRole("option", { name: /^Από αρχείο…/ }).first().waitFor();
    await search.fill("φόρμα στοιχείων");
    assert((await palette.getByRole("option", { name: /^Από φόρμα στοιχείων/ }).count()) === 0, "the search still offers «Από φόρμα στοιχείων…»");
    // A backdrop click closes the search at once (one Esc only clears the query: UX-030, RS-UX-FIX-08).
    const outside = await backdropPoint(palette);
    await page.mouse.click(outside.x, outside.y);
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the search to close");
    await startFromDashboardMenu(page, "Από αρχείο…");
    const sheet = openDialog(page);
    await sheet.getByRole("button", { name: "Επιλογή αρχείου…", exact: true }).waitFor();
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.textContent)) === "Επιλογή αρχείου…", "«Επιλογή αρχείου…» to take the focus");
    await closeTop(page);

    await page.goto(`${baseUrl}/restoria/intake`);
    // The notice line ends with its «Άνοιγμα» link, so its text is matched as the start of the line, not exactly.
    await page.getByText("Η εισαγωγή φόρμας γίνεται πλέον στην αρχική σελίδα: «Νέος ιστότοπος…» → «Από αρχείο…».").waitFor();
    // The notice leaves the address after the first draw, so a reload does not show it again (UXF-11 review).
    await waitUntil(async () => new URL(page.url()).search === "", "the notice to leave the address");
    // The notice's «Άνοιγμα» leads to the dashboard's file door (UXF2-B12-G, B1-24): the sheet opens with its file row focused.
    await page.getByRole("link", { name: "Άνοιγμα", exact: true }).click();
    await openDialog(page).getByRole("button", { name: "Επιλογή αρχείου…", exact: true }).waitFor();
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.textContent)) === "Επιλογή αρχείου…", "«Επιλογή αρχείου…» to take the focus");
    await closeTop(page);
  });

  // RS-ONBOARD-08, route C: a «Πελάτες» record opens the sheet filled. The legacy intake JSON (UXF-11) is read by the sheet's file row
  // as a client file: it fills the practice's phone and address, and one «Δημιουργία» makes the site. The prospect is made through the
  // clients API (the old intake page that made it is gone).
  await step(run, page, "client record: the legacy intake JSON picked in the sheet's file row fills its phone and street, and one «Δημιουργία» makes the site", async () => {
    const routeC = { name: `Ιατρείο E2E Γ ${tag}`, email: `e2e-ingest-${run.stamp}@example.test`, folder: testSlug("rs", run.stamp) };
    const prospect = await api(page, "POST", "/restoria/api/clients", { client: { name: `Δρ. E2E Γ ${tag}`, status: "prospect", email: routeC.email } });
    assert(prospect.status === 201, `the prospect was answered ${prospect.status}`);
    const made = (await listClientRecords(page)).filter((client) => client.email === routeC.email);
    assert(made.length === 1, `${made.length} records have the e-mail ${routeC.email}`);
    run.clients.add(made[0].id);

    await page.goto(`${baseUrl}/restoria?new=client&from=${made[0].id}`);
    const sheet = openDialog(page);
    const payload = intakePayload({ name: routeC.name, email: routeC.email, phone: "2109876542", stamp: run.stamp });
    await sheet.locator("input[type=file][hidden]").setInputFiles({ name: "intake.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload)) });
    await sheet.getByText("Η φόρμα συμπληρώθηκε από το «intake.json».", { exact: false }).waitFor();
    await openSheetFolds(sheet);
    const value = (name) => sheet.getByRole("textbox", { name: `${name} προαιρετικό`, exact: true }).inputValue();
    assert((await value("Τηλέφωνο")) === "2109876542", `the sheet's phone is «${await value("Τηλέφωνο")}»`);
    assert((await value("Οδός")) === "Οδός 1", `the sheet's street is «${await value("Οδός")}»`);
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).fill(`Δρ. E2E Γ ${tag}`);
    await sheet.getByRole("combobox", { name: "Ειδικότητα Υποχρεωτικό", exact: true }).selectOption({ index: 1 });
    for (let count = 0; count < 3; count++) await sheet.getByRole("button", { name: "Επόμενο", exact: true }).click();
    await sheet.getByRole("textbox", { name: "Όνομα φακέλου Υποχρεωτικό", exact: true }).fill(routeC.folder);
    run.created.add(routeC.folder);
    await sheet.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).click();
    await sheet.getByText("Ο ιστότοπος δημιουργήθηκε.", { exact: true }).waitFor({ timeout: 30_000 });
    const address = (await readDraft(page, routeC.folder)).base.contact.address;
    assert(address.street === "Οδός 1", `the new site's address is ${JSON.stringify(address)}`);
  });

  // UXF-01: the sheet that opens on arrival (`?new=client&from=<id>`) is drawn only after hydration (the server draws nothing); with a saved draft of that
  // record it must hydrate without an error, and the offer shows afterwards. Uses the prospect of the step above.
  await step(run, page, "client record: «Νέος πελάτης» opened from a record with a saved draft hydrates without an error and offers the draft", async () => {
    const recordId = [...run.clients].at(-1);
    assert(recordId !== undefined, "the step needs a client record from the steps before it");
    const url = `${baseUrl}/restoria?new=client&from=${recordId}`;
    const hydrationErrors = [];
    const onConsole = (message) => {
      if (/hydrat/i.test(message.text())) hydrationErrors.push(message.text());
    };
    const onPageError = (error) => {
      if (/hydrat/i.test(String(error?.message))) hydrationErrors.push(error.message);
    };
    page.on("console", onConsole);
    page.on("pageerror", onPageError);
    try {
      await page.goto(url);
      let sheet = openDialog(page);
      await openSheetFolds(sheet);
      await sheet.getByRole("textbox", { name: "Τηλέφωνο προαιρετικό", exact: true }).fill(`2310 ${run.stamp.slice(-6)}`);
      // UXF2-B12-B: the draft is kept, so Esc closes the sheet at once.
      await page.keyboard.press("Escape");
      await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the record's sheet to close on Esc with its draft kept");

      await page.goto(url);
      sheet = openDialog(page);
      await sheet.getByRole("button", { name: /^Συνέχεια από το πρόχειρο της \d{2}\/\d{2}\/\d{4}$/ }).waitFor();
      assert(hydrationErrors.length === 0, `the sheet opened from a record with a draft hit a hydration error: ${hydrationErrors[0]}`);
      await sheet.getByRole("button", { name: "Διαγραφή πρόχειρου και νέα φόρμα", exact: true }).click();
      await closeTop(page);
    } finally {
      page.off("console", onConsole);
      page.off("pageerror", onPageError);
    }
  });

  await step(run, page, "client record: the record reads name, specialty and phone from the site and the guide's steps are read-only; «Τηλέφωνο» changed in the editor shows on it", async () => {
    await page.goto(`${baseUrl}/restoria/clients`);
    await page.getByRole("button", { name: new RegExp(doctor) }).first().click();
    const panel = page.locator(".cp-clients-panel");
    // UXF-03: the facts the site answers are text (a term and its value), not input-looking boxes.
    const lockedValue = (label) => panel.locator(".cp-clients-locked").filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) }).locator("dd").first();
    await waitUntil(async () => ((await lockedValue("Όνομα").textContent().catch(() => "")) ?? "") === doctor, "the record's name from the site");
    assert((await lockedValue("Τηλέφωνο").textContent()) === RECORD_PHONE, "the record's phone is not the site's");
    assert((await panel.getByRole("textbox", { name: /^(Όνομα|Τηλέφωνο)/ }).count()) === 0, "the name and phone of a linked record are boxes that can be typed over");
    assert((await panel.getByRole("combobox", { name: "Ειδικότητα", exact: true }).count()) === 0, "the specialty of a linked record is a dropdown");
    const contact = panel.getByRole("textbox", { name: "Email πελάτη", exact: true });
    assert((await contact.inputValue()) === email && (await contact.isEditable()), "«Email πελάτη» is not the record's own, editable field");
    // «Εργασίες»: a step the guide checks is a state, one it cannot check is a tick box.
    assert(await panel.getByRole("checkbox", { name: "Εμφάνιση Google", exact: true }).isDisabled(), "«Εμφάνιση Google» can be ticked by hand");
    assert(await panel.getByRole("checkbox", { name: "Νομικές σελίδες", exact: true }).isEnabled(), "«Νομικές σελίδες» cannot be ticked");
    // UXF-20: «Έλεγχος online» is the guide's recorded live check (a state here too); «Email τομέα» is ticked by hand, in the guide or here.
    // UXF2-B8-C: the stored title stays «Έλεγχος online»; the checklist shows it as «Έλεγχος δημοσιευμένου ιστότοπου».
    assert(await panel.getByRole("checkbox", { name: "Έλεγχος δημοσιευμένου ιστότοπου", exact: true }).isDisabled(), "«Έλεγχος δημοσιευμένου ιστότοπου» can be ticked by hand");
    assert(await panel.getByRole("checkbox", { name: "Email τομέα", exact: true }).isEnabled(), "«Email τομέα» cannot be ticked");

    // The Owner changes the phone where the site is edited, and nowhere else.
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    const before = await revisionOf(page, slug);
    const sheet = await openSiteSettings(page);
    await (await openSettingsCard(sheet, "contact")).getByRole("textbox", { name: "Τηλέφωνο προαιρετικό", exact: true }).fill(CHANGED_PHONE);
    await waitForSave(page, slug, before);
    await closeTop(page);
    const shown = await waitUntil(async () => {
      const read = await api(page, "GET", `/restoria/api/clients/${record.id}`);
      return read.json?.client?.phone === CHANGED_PHONE ? read.json.client : null;
    }, "the record to show the phone changed in the editor");
    assert(shown.name === doctor, "the record's name changed with the phone");
    await page.goto(`${baseUrl}/restoria/clients`);
    await page.getByRole("button", { name: new RegExp(doctor) }).first().click();
    const changedPhone = page.locator(".cp-clients-panel .cp-clients-locked").filter({ has: page.locator("dt", { hasText: /^Τηλέφωνο$/ }) }).locator("dd").first();
    await waitUntil(async () => ((await changedPhone.textContent().catch(() => "")) ?? "") === CHANGED_PHONE, "the record's screen to show the new phone");
  });

  // UXF2-B12-G (B1-19 … B1-23): the layout of the «Πελάτες» page.
  await step(run, page, "clients page layout: the form starts at its left edge, accounts fold, red «Διαγραφή», ⋯ holds «Εκκαθάριση…», the toolbar shares one top edge, the language switch is there", async () => {
    await page.goto(`${baseUrl}/restoria/clients`);
    await page.getByRole("button", { name: new RegExp(doctor) }).first().click();
    const panel = page.locator(".cp-clients-panel");
    const form = panel.locator("form.cp-clients-form");
    await form.waitFor();
    // The form's first field cell («Όνομα»: an input, or a read-only fact when his site answers it) after the legend's wide row.
    const leftEdges = await page.evaluate(() => {
      const formBox = document.querySelector(".cp-clients-panel form.cp-clients-form")?.getBoundingClientRect();
      const nameBox = document.querySelector(".cp-clients-panel form.cp-clients-form > .cp-clients-field")?.getBoundingClientRect();
      return { form: formBox?.left ?? -1, name: nameBox?.left ?? -2 };
    });
    assert(Math.abs(leftEdges.form - leftEdges.name) < 1, `«Όνομα» starts at ${leftEdges.name}, the form at ${leftEdges.form}`);
    const accounts = panel.locator("details.cp-clients-advanced", { hasText: "Λογαριασμοί" });
    assert((await accounts.getAttribute("open")) === null, "the accounts fold is not closed");
    assert((await panel.getByRole("button", { name: "Διαγραφή", exact: true }).getAttribute("class"))?.includes("cp-button-danger"), "«Διαγραφή» is not the danger button");
    await page.getByRole("group", { name: "Γλώσσα επεξεργαστή" }).waitFor();
    // The header's toolbar only: the panel's save row is a `.cp-dash-actions` too.
    const tops = await page.evaluate(() =>
      [...document.querySelectorAll(".cp-clients header nav.cp-dash-actions > button, .cp-clients header nav.cp-dash-actions .admin-menu-trigger")].map((element) =>
        Math.round(element.getBoundingClientRect().top),
      ),
    );
    assert(tops.length >= 3 && new Set(tops).size === 1, `the toolbar buttons do not share one top edge: ${tops.join(", ")}`);
    await page.locator(".cp-clients header nav.cp-dash-actions .admin-menu-trigger").click();
    await page.getByRole("menuitem", { name: /^Εκκαθάριση…/ }).waitFor();
    await page.keyboard.press("Escape");
  });

  await step(run, page, "client record: leaving the open record with an unsaved change asks «Αποθήκευση αλλαγών του πελάτη;» (UXF-03); «Άκυρο» keeps the edit, «Χωρίς αποθήκευση» leaves", async () => {
    await page.goto(`${baseUrl}/restoria/clients`);
    await page.getByRole("button", { name: new RegExp(doctor) }).first().click();
    const panel = page.locator(".cp-clients-panel");
    const contact = panel.getByRole("textbox", { name: "Email πελάτη", exact: true });
    await contact.fill("uxf03-unsaved@example.test");
    // Another client's row asks the question; so does the «Νέα καρτέλα πελάτη» button, but the row is the usual way.
    const otherRow = page.locator(".cp-clients-row").filter({ hasNotText: doctor }).first();
    await otherRow.click();
    const question = openDialog(page);
    await question.getByText("Αποθήκευση αλλαγών του πελάτη;", { exact: true }).waitFor();
    await question.getByRole("button", { name: "Άκυρο", exact: true }).click();
    assert((await contact.inputValue()) === "uxf03-unsaved@example.test", "«Άκυρο» dropped the edit");
    await otherRow.click();
    await openDialog(page).getByRole("button", { name: "Χωρίς αποθήκευση", exact: true }).click();
    await waitUntil(async () => ((await contact.count()) === 0) || (await contact.inputValue()) !== "uxf03-unsaved@example.test", "the other client's panel to replace the discarded edit");
    // The discarded email was never stored.
    const stored = await api(page, "GET", `/restoria/api/clients/${record.id}`);
    assert(stored.json?.client?.email === email, `the discarded edit was stored: «${stored.json?.client?.email}»`);
  });

  await step(run, page, "client record: the editor's «Περισσότερα» and Ctrl K offer «Καρτέλα πελάτη», which opens the record; its panel starts with «Άνοιγμα ιστότοπου», then «Στοιχεία πελάτη», «Εργασίες», «Επικοινωνία»", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    await page.keyboard.press("Control+K");
    const palette = openDialog(page);
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("Καρτέλα πελάτη");
    await palette.getByRole("option", { name: /^Καρτέλα πελάτη/ }).first().waitFor();
    // The first Esc empties the typed text (UX-030), the next closes the search.
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("");
    await closeTop(page);
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitem", { name: "Οδηγός παράδοσης…", exact: true }).waitFor();
    await page.getByRole("menuitem", { name: "Καρτέλα πελάτη", exact: true }).click();
    await page.waitForURL(`**/restoria/clients?client=${record.id}`);
    const panel = page.locator(".cp-clients-panel");
    const top = async (locator) => (await locator.first().boundingBox())?.y ?? Number.NaN;
    const order = [
      await top(panel.getByRole("link", { name: "Άνοιγμα ιστότοπου", exact: true })),
      await top(panel.getByRole("heading", { name: "Στοιχεία πελάτη", exact: true })),
      await top(panel.getByRole("heading", { name: "Εργασίες", exact: true })),
      await top(panel.getByRole("heading", { name: "Επικοινωνία", exact: true })),
    ];
    assert(order.every((y, index) => index === 0 || y > order[index - 1]), `the panel's parts are not in order: ${order.join(", ")}`);
  });

  await step(run, page, "doctor name: «Όνομα ιατρού» in «Ρυθμίσεις ιστότοπου» reaches the preview hero, the header name and identity.seoSiteName; restored", async () => {
    // RS-UX-FIX-02: the sheet leaves the hero's name and the business and search names empty, so they follow «Όνομα ιατρού».
    const changedName = `${doctor} Β`;
    const stored = (await readDraft(page, slug)).base;
    const hero = stored.pages[0].sections.find((section) => section.type === "doctor-hero");
    assert(hero && hero.props.doctorName === undefined && hero.props.specialty === undefined, "the new site's hero holds its own name or specialty");
    assert(!stored.identity.name.el.trim() && !stored.identity.seoSiteName?.el?.trim(), "the new site's business or search name is written, not derived");

    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    const frame = await waitForPreview(page);
    const sheet = await openSiteSettings(page);
    // UXF-14: the fields sit in two cards and only one card is open at a time, so each is looked up (its card opened) when used.
    const doctorField = () => settingsFieldInput(sheet, "practice", "practice.doctorName.el");
    const seoField = () => settingsFieldInput(sheet, "identity", "identity.seoSiteName.el");
    const nameField = () => settingsFieldInput(sheet, "identity", "identity.name.el");
    assert(((await (await seoField()).getAttribute("placeholder")) ?? "").startsWith(doctor), "the search name's hint does not start with the doctor's name");
    // Read before the edit: under load the preview can take longer than the 2 s autosave, and then Ctrl+S saves nothing.
    const before = await revisionOf(page, slug);
    try {
      await (await doctorField()).fill(changedName);
      await frame.locator('[data-section-type="doctor-hero"] h1').filter({ hasText: changedName }).first().waitFor({ timeout: SAVE_TIMEOUT_MS });
      await frame.locator("header").getByText(changedName).first().waitFor({ state: "attached", timeout: SAVE_TIMEOUT_MS });
      await waitUntil(async () => ((await (await seoField()).getAttribute("placeholder")) ?? "").startsWith(changedName), "the search name's hint to follow «Όνομα ιατρού»");
      assert((await (await nameField()).getAttribute("placeholder")) === changedName, "the business name's hint does not follow «Όνομα ιατρού»");
      await page.keyboard.press("Control+S");
      const saved = (await waitForSave(page, slug, before)).base;
      assert(saved.practice.doctorName.el === changedName, "«Όνομα ιατρού» was not saved");
      // Derived, not copied: the document still holds no business or search name of its own.
      assert(!saved.identity.name.el.trim() && !saved.identity.seoSiteName?.el?.trim(), "the name was copied into identity.name or identity.seoSiteName");
    } finally {
      await (await doctorField()).fill(doctor);
      await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean after the doctor's name is restored", SAVE_TIMEOUT_MS);
    }
    assert((await readDraft(page, slug)).base.practice.doctorName.el === doctor, "the doctor's name was not restored");
    await closeTop(page);
  });

  await step(run, page, "address: «Οδός» in «Ρυθμίσεις ιστότοπου» changes the empty «Πλήρης διεύθυνση»'s hint (the readers' line is unit-tested) and the footer's street in the preview; the line stays empty in the document; restored", async () => {
    // RS-UX-FIX-05: a new site stores the whole line empty, so the readers and the editor derive it from the parts.
    const lineFor = (street) => `${street}, ${RECORD_ADDRESS.area}, ${RECORD_ADDRESS.zip} ${RECORD_ADDRESS.city}`;
    const stored = (await readDraft(page, slug)).base.contact.address;
    assert(stored.full === "" && stored.street === RECORD_ADDRESS.street, `the new site's address is ${JSON.stringify(stored)}, not the parts with an empty whole line`);

    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    const frame = await waitForPreview(page);
    const sheet = await openSiteSettings(page);
    await openSettingsCard(sheet, "contact");
    const streetField = sheet.locator('[data-label-path="contact.address.street"] input').first();
    const fullField = sheet.locator('[data-label-path="contact.address.full"] input').first();
    assert((await fullField.getAttribute("placeholder")) === lineFor(RECORD_ADDRESS.street), "the empty «Πλήρης διεύθυνση» does not hint the line its parts make");
    assert((await sheet.locator('[data-label-path="contact.address.full"] [data-derived-from]').count()) === 1, "«Πλήρης διεύθυνση» does not say where its hint comes from");
    // Read before the edit: under load the preview can take longer than the 2 s autosave, and then Ctrl+S saves nothing.
    const before = await revisionOf(page, slug);
    try {
      await streetField.fill(CHANGED_STREET);
      await waitUntil(async () => (await fullField.getAttribute("placeholder")) === lineFor(CHANGED_STREET), "the hint of «Πλήρης διεύθυνση» to follow «Οδός»");
      // The footer draws the street part, not the whole line: this shows the edit reached the preview.
      await frame.locator("footer").getByText(CHANGED_STREET).first().waitFor({ state: "attached", timeout: SAVE_TIMEOUT_MS });
      await page.keyboard.press("Control+S");
      const saved = (await waitForSave(page, slug, before)).base.contact.address;
      assert(saved.street === CHANGED_STREET, "«Οδός» was not saved");
      // Derived, not copied: the document still holds no whole line of its own.
      assert(saved.full === "" && (await fullField.inputValue()) === "", "the derived line was copied into «Πλήρης διεύθυνση»");
    } finally {
      await streetField.fill(RECORD_ADDRESS.street);
      await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean after «Οδός» is restored", SAVE_TIMEOUT_MS);
    }
    assert((await readDraft(page, slug)).base.contact.address.street === RECORD_ADDRESS.street, "«Οδός» was not restored");
    await closeTop(page);
  });

  await step(run, page, "form recipient: «Παραλήπτης φόρμας» sits in «Φόρμα επικοινωνίας» of the Φόρμες card with the switch and a status line, is not required, and hints the contact e-mail while empty (RS-UX-FIX-06, UXF-34)", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    const sheet = await openSiteSettings(page);
    const formsCard = await openSettingsCard(sheet, "forms");
    const recipient = sheet.locator('[data-label-path="integrations.formDelivery.recipient"]');
    assert((await recipient.count()) === 1, "«Παραλήπτης φόρμας» is not (once) in the site settings");
    assert((await formsCard.locator('[data-label-path="integrations.formDelivery.recipient"]').count()) === 1, "«Παραλήπτης φόρμας» is not in the Φόρμες card");
    assert((await recipient.locator("label").first().innerText()).includes("Παραλήπτης φόρμας"), "the field's label is not «Παραλήπτης φόρμας»");
    assert(!(await recipient.locator("label").first().innerText()).includes("*"), "«Παραλήπτης φόρμας» is marked required");
    // One group holds the switch, the recipient and the line saying whether the form sends.
    const delivery = formsCard.locator("[data-forms-delivery]");
    // By its class: the group title's level follows where the form is drawn (h4 inside a card, UXF2-B4-L).
    assert((await delivery.locator(".field-subgroup-title").first().innerText()) === "Φόρμα επικοινωνίας", "the delivery group is not titled «Φόρμα επικοινωνίας»");
    assert((await delivery.locator('input[type="checkbox"]').count()) === 1, "the «Αποστολή φορμών» switch is not in the delivery group");
    assert((await delivery.locator("[data-forms-delivery-status]").innerText()).startsWith("Η φόρμα "), "the delivery group has no status line");
    const recipientInput = recipient.locator("input").first();
    assert((await recipientInput.inputValue()) === "", "a new site's «Παραλήπτης φόρμας» is not empty");
    // Empty: its placeholder is «Email επικοινωνίας»'s value (the draft's), and the line under it says where it comes from.
    const contactEmail = ((await readDraft(page, slug)).base.contact.email ?? "").trim();
    assert((await recipientInput.getAttribute("placeholder")) === (contactEmail || null), "the empty «Παραλήπτης φόρμας» does not hint «Email επικοινωνίας»");
    assert((await recipient.locator("[data-derived-from]").count()) === (contactEmail ? 1 : 0), "«Παραλήπτης φόρμας» does not say where its hint comes from");
    await closeTop(page);
  });

  // UXF-16: a half-typed e-mail no longer stops the other edits from saving.
  await step(run, page, "refused value: a half-typed «Email επικοινωνίας» plus a changed «Οδός» — the street is saved (the server's draft has it), the e-mail is named and left unsaved (UXF-16)", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    const sheet = await openSiteSettings(page);
    // UXF-14: the settings cards open closed, so open «Επικοινωνία» before its fields.
    const emailField = await settingsFieldInput(sheet, "contact", "contact.email");
    const streetField = await settingsFieldInput(sheet, "contact", "contact.address.street");
    const savedEmail = (await readDraft(page, slug)).base.contact.email;
    const before = await revisionOf(page, slug);
    try {
      await emailField.fill("half@");
      await streetField.fill(CHANGED_STREET);
      await page.keyboard.press("Control+S");
      const saved = (await waitForSave(page, slug, before)).base.contact;
      assert(saved.address.street === CHANGED_STREET, "«Οδός» was not saved next to the refused e-mail");
      assert(saved.email === savedEmail, `the refused e-mail was saved: «${saved.email}»`);
      assert((await emailField.inputValue()) === "half@", "the typed e-mail was taken out of the box");
      await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "error", "the status to say the e-mail is not saved", SAVE_TIMEOUT_MS);
      const alert = page.locator(".editor-notices [role=alert]");
      assert((await alert.innerText()).includes("Οι υπόλοιπες αλλαγές αποθηκεύτηκαν"), "the notice does not say the other changes were saved");
      await alert.getByRole("button", { name: "Μετάβαση στο πεδίο" }).waitFor();
      // What a reload would show is what the server holds: read it again (a reload with an unsaved box would ask first).
      const reloaded = (await readDraft(page, slug)).base.contact;
      assert(reloaded.address.street === CHANGED_STREET && reloaded.email === savedEmail, "the server's draft is not the street changed and the e-mail unchanged");
    } finally {
      await emailField.fill(savedEmail ?? "");
      await streetField.fill(RECORD_ADDRESS.street);
      await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean after «Οδός» is restored", SAVE_TIMEOUT_MS);
    }
    await closeTop(page);
  });
}

// --- The quick-start file (RS-QUICKSTART-FILE) -------------------------------------------------------------------

/**
 * The helper the run writes into its temp folder and runs with the project's own tsx: it makes the files with the real
 * writers (an invented doctor only) and, in «inspect» mode, reads a downloaded file with the real reader.
 * Arguments of «make»: <outDir> <stamp> <slug>; of «inspect»: <file>; of «form»: <outDir> <stamp> <formModuleUrl> (the file
 * the intake form's own function makes for an invented doctor, and the photo it names). `@LIB@` is the restoria lib folder.
 */
const QUICKSTART_HELPER = `
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { writeQuickstart } from "@LIB@/quickstart-convert.ts";
import { fullFixture } from "@LIB@/quickstart-fixtures.ts";
import { readQuickstartUpload } from "@LIB@/quickstart-read.ts";

type Entry = [string, string | { el: string; en: string } | null];
const copy = (bundle: any, entries: Entry[], dropPhotos = false) => {
  const values = new Map(bundle.document.values);
  for (const [key, value] of entries) {
    if (value === null) values.delete(key);
    else values.set(key, value);
  }
  return { document: { header: { ...bundle.document.header }, values }, photos: dropPhotos ? new Map() : new Map(bundle.photos) };
};
// The role keeps files of one format apart: two writers of the same format make the same file name.
const save = async (dir: string, bundle: any, format: string, labels: string, role: string) => {
  const made = await writeQuickstart(bundle, { format, labels } as any);
  const file = join(dir, role + "-" + basename(made.fileName));
  writeFileSync(file, made.bytes);
  return { file, name: made.fileName };
};

const [mode, ...args] = process.argv.slice(2);
if (mode === "make") {
  const [dir, stamp, slug] = args;
  mkdirSync(dir, { recursive: true });
  const tag = stamp.slice(-4);
  const base = copy(fullFixture(), [
    ["doctor.name", { el: "Δρ. E2E Αρχείο " + tag, en: "Dr E2E Quickstart " + tag }],
    ["doctor.title", { el: "Διευθύντρια E2E", en: "E2E Head" }],
    ["doctor.bio", { el: "Βιογραφικό E2E " + tag, en: "E2E biography " + tag }],
    ["contact.phone", "2310 555 012"],
    ["contact.email", "e2e-qs-" + stamp + "@example.test"],
    ["site.folder", slug],
    ["site.listName", "E2E QS " + stamp],
  ]);
  const changed = copy(base, [["contact.phone", "2310 555 013"], ["doctor.bio", { el: "", en: "" }]]);
  const noName = copy(base, [["doctor.name", null]], true);
  const convertSource = copy(base, [], true);
  const out = {
    full: await save(dir, base, "docx", "el", "full"),
    changed: await save(dir, changed, "docx", "el", "changed"),
    noName: await save(dir, noName, "csv", "el", "noname"),
    csv: await save(dir, convertSource, "csv", "el", "convert"),
    bio: "Βιογραφικό E2E " + tag,
    name: "Δρ. E2E Αρχείο " + tag,
  };
  console.log(JSON.stringify(out));
} else if (mode === "form") {
  // The intake form's own function (RS-ONBOARD-03), run on the boxes a Doctor would fill: no value is typed in the editor afterwards.
  const [dir, stamp, formModule] = args;
  mkdirSync(dir, { recursive: true });
  const { buildQuickstartFile } = await import(formModule);
  const tag = stamp.slice(-4);
  const picture = new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")], "form-front.png", { type: "image/png" });
  const boxes = {
    "doctor.name.el": "E2E F " + stamp,
    "doctor.name.en": "E2E F " + stamp,
    "doctor.specialty": "Cardiovascular",
    "doctor.bio.el": "Βιογραφικό φόρμας E2E " + tag,
    "contact.phone": "2310 555 321",
    "contact.email": "e2e-form-" + stamp + "@example.test",
    "contact.street.el": "Αγίου Δημητρίου 14",
    "contact.zip": "546 35",
    "contact.area.el": "Λευκός Πύργος",
    "contact.city.el": "Θεσσαλονίκη",
    "hours.monday.open": "true", "hours.monday.start": "09:00", "hours.monday.end": "15:00",
    "services": "Καρδιολογική εξέταση | Πλήρης εξέταση | 30 λεπτά\\nΗλεκτροκαρδιογράφημα",
    "legal.vatNumber": "123456783",
  };
  const built = buildQuickstartFile(boxes, [picture], () => new Date());
  if (!built.ok) throw new Error("the form's function refused its own boxes: " + JSON.stringify(built));
  const out = join(dir, "form-" + stamp + ".json");
  writeFileSync(out, JSON.stringify(built.file, null, 2));
  writeFileSync(join(dir, built.photoNames[0]), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
  console.log(JSON.stringify({ file: out, name: basename(out), photo: join(dir, built.photoNames[0]), doctor: "E2E F " + stamp }));
} else if (mode === "inspect") {
  const [file] = args;
  const upload = { file: { name: basename(file), data: readFileSync(file).toString("base64") } };
  const outcome = await readQuickstartUpload(upload, { purpose: "convert", uiLanguage: "el" });
  const name = outcome.bundle.document.values.get("doctor.name");
  // A blank template reads back every field it holds as emptied, so the design keys show whether the group was written.
  const hasDesign = [...outcome.bundle.document.values.keys()].some((key) => String(key).startsWith("design."));
  console.log(JSON.stringify({ format: outcome.format, labels: outcome.bundle.document.header.labels, refused: outcome.refused, name: typeof name === "string" ? name : name?.el ?? null, hasDesign }));
}
`;

/** Runs the helper with the project's tsx (the repo's tsconfig gives it the «@/» paths); answers its JSON line. */
function runQuickstartHelper(dir, args) {
  // A file URL, because a bare «C:/…» path is no module specifier on Windows.
  const libDir = pathToFileURL(join(REPO_ROOT, "src", "app", "(control-plane)", "restoria", "lib")).href;
  const helper = join(dir, "quickstart-helper.mts");
  writeFileSync(helper, QUICKSTART_HELPER.replaceAll("@LIB@", libDir));
  const tsx = join(REPO_ROOT, "node_modules", "tsx", "dist", "cli.mjs");
  const output = execFileSync(process.execPath, [tsx, "--tsconfig", join(REPO_ROOT, "tsconfig.json"), helper, ...args], { cwd: REPO_ROOT, encoding: "utf8", timeout: 120_000 });
  return JSON.parse(output.trim().split("\n").pop());
}

/** The intake form's folder: INTAKE_FORM_DIR, else the `intake-form` folder beside this repository. */
function intakeFormDir() {
  return process.env.INTAKE_FORM_DIR ?? resolve(REPO_ROOT, "..", "intake-form");
}

/** «Νέος πελάτης…» open on the dashboard: the sheet and its quick-start panel. */
async function openQuickstartPanel(page, baseUrl) {
  await page.goto(`${baseUrl}/restoria`);
  await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
  await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
  const sheet = openDialog(page);
  // UXF-11: the panel sits in the sheet's closed «Λεπτομέρειες».
  await sheet.locator(".cp-file-details > summary").click();
  const panel = sheet.locator(".cp-qs-panel");
  await panel.waitFor();
  return { sheet, panel };
}

/**
 * Opens «Εισαγωγή αρχείου γρήγορης έναρξης…» from Ctrl K (the sheet's panel has no import button of its own: a filled-in
 * file goes through «Επιλογή αρχείου…», and this dialog, with its folder and photo pickers, through the command) and
 * answers the open dialog.
 */
async function openImportDialog(page, baseUrl) {
  const palette = await openDashboardSearch(page, baseUrl);
  await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("Εισαγωγή αρχείου γρήγορης έναρξης");
  await palette.getByRole("option", { name: "Εισαγωγή αρχείου γρήγορης έναρξης…", exact: true }).first().click();
  const dialog = openDialog(page);
  await dialog.locator('input[data-quickstart="file"]').waitFor({ state: "attached" });
  return dialog;
}

/** Clicks `button` and takes the download it starts, saved into `dir`; answers its file name and path. */
async function takeDownload(page, button, dir) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), button.click()]);
  const name = download.suggestedFilename();
  const path = join(dir, `downloaded-${name}`);
  await download.saveAs(path);
  return { name, path };
}

/** The row menu's item of a site on the dashboard. */
async function siteRowMenu(page, slug, item) {
  const row = page.locator(`li[data-site="${slug}"]`);
  await row.getByRole("button", { name: /^Ενέργειες για τον ιστότοπο/ }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

const QUICKSTART_COMMANDS = [
  "Κενό αρχείο γρήγορης έναρξης…",
  "Εισαγωγή αρχείου γρήγορης έναρξης…",
  "Μετατροπή αρχείου γρήγορης έναρξης…",
  "Εξαγωγή αρχείου γρήγορης έναρξης…",
  "Ενημέρωση από αρχείο γρήγορης έναρξης…",
];

/**
 * The files go to E2E_TEMP_DIR when it is set (the PC's work folder), else beside the run's screenshots; either way into
 * a folder of this run alone, and the run removes it at the end, with the helper script inside it, pass or fail.
 */
async function quickstartSteps(run, page) {
  const dir = process.env.E2E_TEMP_DIR ? resolve(process.env.E2E_TEMP_DIR, run.stamp) : join(run.shotDir, "quickstart-files");
  mkdirSync(dir, { recursive: true });
  try {
    await quickstartStepsIn(run, page, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function quickstartStepsIn(run, page, dir) {
  const { baseUrl } = run.config;
  const slug = testSlug("qs", run.stamp);
  // The files come from the real writers; the doctor is invented, and his folder, name and e-mail carry the run's stamp.
  const files = runQuickstartHelper(dir, ["make", dir, run.stamp, slug]);

  await step(run, page, "quickstart: «Νέος πελάτης…» has the panel above its form; «Λήψη κενού αρχείου» downloads Word by default, and an Excel one with «Επιλογές εμφάνισης» ticked", async () => {
    const { sheet, panel } = await openQuickstartPanel(page, baseUrl);
    assert((await sheet.locator("form .cp-qs-panel").count()) === 0, "the quick-start panel is inside the form");
    const format = panel.getByRole("combobox", { name: "Μορφή", exact: true });
    assert((await format.inputValue()) === "docx", "the panel's format is not Word by default");
    assert((await panel.getByRole("radio").count()) === 0, "the panel still offers a label language");
    const design = panel.getByRole("checkbox", { name: "Επιλογές εμφάνισης", exact: true });
    assert(!(await design.isChecked()), "«Επιλογές εμφάνισης» starts ticked");
    const word = await takeDownload(page, panel.getByRole("button", { name: "Λήψη κενού αρχείου", exact: true }), dir);
    assert(word.name.startsWith("stoixeia-iatreiou-") && word.name.endsWith(".docx"), `the Word template is called ${word.name}`);
    // UXF2-B12-C: the status names the saved file.
    await panel.getByRole("status").filter({ hasText: `Το κενό αρχείο αποθηκεύτηκε στις λήψεις ως «${word.name}».` }).waitFor();
    await format.selectOption("xlsx");
    await design.check();
    const excel = await takeDownload(page, panel.getByRole("button", { name: "Λήψη κενού αρχείου", exact: true }), dir);
    assert(excel.name.endsWith(".xlsx"), `the Excel template is called ${excel.name}`);
    const readWord = runQuickstartHelper(dir, ["inspect", word.path]);
    const readExcel = runQuickstartHelper(dir, ["inspect", excel.path]);
    assert(readWord.format === "docx" && readWord.labels === "el", `the Word template reads as ${JSON.stringify(readWord)}`);
    assert(readExcel.format === "xlsx" && readExcel.labels === "el", `the Excel template reads as ${JSON.stringify(readExcel)}`);
    assert(!readWord.hasDesign, "the Word template, «Επιλογές εμφάνισης» unticked, still holds the design fields");
    assert(readExcel.hasDesign, "the Excel template, «Επιλογές εμφάνισης» ticked, has no design fields");
  });

  // The .json template is itself application/json: the panel once read that answer as a refusal and showed «Το αίτημα απέτυχε (200)».
  await step(run, page, "quickstart: «Λήψη κενού αρχείου» as JSON and as CSV downloads with no error text and reads back, and the JSON one picked in «Επιλογή αρχείου…» opens the import dialog on it (UXF-11)", async () => {
    const { sheet, panel } = await openQuickstartPanel(page, baseUrl);
    const format = panel.getByRole("combobox", { name: "Μορφή", exact: true });
    const button = panel.getByRole("button", { name: "Λήψη κενού αρχείου", exact: true });
    const taken = {};
    for (const extension of ["json", "csv"]) {
      await format.selectOption(extension);
      taken[extension] = await takeDownload(page, button, dir);
      assert(taken[extension].name.endsWith(`.${extension}`), `the ${extension} template is called ${taken[extension].name}`);
      await panel.getByRole("status").filter({ hasText: `Το κενό αρχείο αποθηκεύτηκε στις λήψεις ως «${taken[extension].name}».` }).waitFor();
      const shown = await panel.locator('[role="alert"]').allInnerTexts();
      assert(shown.length === 0, `the ${extension} template shows an error: ${shown.join(" | ")}`);
      const read = runQuickstartHelper(dir, ["inspect", taken[extension].path]);
      assert(read.format === extension && read.labels === "el", `the ${extension} template reads as ${JSON.stringify(read)}`);
    }
    await sheet.locator("input[type=file][hidden]").setInputFiles(taken.json.path);
    // The quick-start JSON is no client file: the import dialog opens on it, and no «άγνωστο πεδίο» line is listed.
    const dialog = page.locator("dialog[open]").last();
    await dialog.getByText(taken.json.name, { exact: false }).first().waitFor();
    assert(!(await page.getByText("άγνωστο πεδίο", { exact: false }).count()), "the JSON template lists «άγνωστο πεδίο» problems in «Επιλογή αρχείου…»");
    await closeTop(page);
  });

  await step(run, page, "quickstart: «Εισαγωγή αρχείου γρήγορης έναρξης…» checks the filled Word file, shows what it found, and «Δημιουργία ιστότοπου» opens the new site's editor", async () => {
    const dialog = await openImportDialog(page, baseUrl);
    // UXF-02: no manual check step; the chosen file is checked by itself.
    assert((await dialog.getByRole("button", { name: "Έλεγχος αρχείου", exact: true }).count()) === 0, "«Έλεγχος αρχείου» is shown before a file is chosen");
    await dialog.locator('input[data-quickstart="file"]').setInputFiles(files.full.file);
    await dialog.getByText(files.full.name, { exact: false }).first().waitFor();
    await dialog.getByRole("heading", { name: "Τι βρέθηκε", exact: true }).waitFor({ timeout: 30_000 });
    assert((await dialog.locator(".cp-qs-summary").innerText()).includes(files.name), "the summary does not show the doctor");
    const folder = dialog.getByRole("textbox", { name: /^Όνομα φακέλου/ });
    assert((await folder.inputValue()) === slug, `the proposed folder is «${await folder.inputValue()}», not ${slug}`);
    run.created.add(slug);
    await dialog.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).click();
    await page.waitForURL((url) => url.pathname.includes(slug), { timeout: 60_000 });
    await waitForPreview(page);
    const draft = await readDraft(page, slug);
    assert(JSON.stringify(draft.base).includes(files.name), "the new site does not hold the doctor's name");
    assert(JSON.stringify(draft.base).includes(files.bio), "the new site does not hold the biography");
    const records = (await listClientRecords(page)).filter((client) => client.siteSlug === slug);
    for (const client of records) run.clients.add(client.id);
    assert(records.length === 1, `${records.length} «Πελάτες» records have the site ${slug}`);
  });

  // Restoria's CI checks out only this repository: the step is skipped there, as the dr-deigmatias steps are.
  const formModule = join(intakeFormDir(), "src", "worker", "quickstart-payload.ts");
  if (existsSync(formModule)) {
    await step(run, page, "quickstart: a file made by the intake form's own function is imported with «Εισαγωγή αρχείου γρήγορης έναρξης…» and the new site has 0 rows that stop a publish", async () => {
      const made = runQuickstartHelper(dir, ["form", dir, run.stamp, pathToFileURL(formModule).href]);
      const dialog = await openImportDialog(page, baseUrl);
      // The photos first: the file is what starts the check, so one check sees both (a check started by the file alone would be answered without the photos).
      await dialog.locator('input[data-quickstart="photos"]').setInputFiles(made.photo);
      await dialog.locator('input[data-quickstart="file"]').setInputFiles(made.file);
      await dialog.getByRole("heading", { name: "Τι βρέθηκε", exact: true }).waitFor({ timeout: 30_000 });
      assert((await dialog.locator(".cp-qs-summary").innerText()).includes(made.doctor), "the summary does not show the form's doctor");
      assert((await dialog.locator(".cp-qs-problems li").count()) === 0, "the form's file has problems: " + (await dialog.locator(".cp-qs-problems").innerText().catch(() => "")));
      // Nothing is typed: the proposed folder is the one the file's name gives (the run's own prefix keeps the cleanup safe).
      const formSlug = await dialog.getByRole("textbox", { name: /^Όνομα φακέλου/ }).inputValue();
      assert(formSlug === testSlug("f", run.stamp), "the proposed folder is «" + formSlug + "», not the run's own " + testSlug("f", run.stamp));
      run.created.add(formSlug);
      await dialog.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).click();
      await page.waitForURL((url) => url.pathname.includes(formSlug), { timeout: 60_000 });
      await waitForPreview(page);
      for (const client of (await listClientRecords(page)).filter((client) => client.siteSlug === formSlug)) run.clients.add(client.id);
      const answer = await api(page, "GET", "/restoria/api/sites/" + formSlug + "/missing");
      assert(answer.status === 200, "GET missing answered " + answer.status);
      const blockingRows = answer.json.missing.blocking.reduce((sum, finding) => sum + Math.max(finding.fields.length, 1), 0);
      assert(blockingRows === 0, "«Τι λείπει πριν τη δημοσίευση» has " + blockingRows + " rows that stop a publish: " + answer.json.missing.blocking.map((finding) => finding.id).join(", "));
    });
  } else {
    console.log(`[intake-form] skipped the intake-file step: no intake-form file at ${formModule}.`);
  }

  await step(run, page, "quickstart: the row menu's «Εξαγωγή αρχείου γρήγορης έναρξης…» downloads the site's data as a Word file that reads back", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    await siteRowMenu(page, slug, "Εξαγωγή αρχείου γρήγορης έναρξης…");
    const dialog = openDialog(page);
    assert(!(await dialog.getByRole("combobox", { name: "Ιστότοπος", exact: true }).count()), "the row menu's export asks for the site");
    const exported = await takeDownload(page, dialog.getByRole("button", { name: "Εξαγωγή", exact: true }), dir);
    assert(exported.name.startsWith(slug) && /\.(docx|zip)$/.test(exported.name), `the export is called ${exported.name}`);
    const read = runQuickstartHelper(dir, ["inspect", exported.path]);
    assert(!read.refused && read.name === files.name, `the export reads as ${JSON.stringify(read)}`);
    await closeTop(page);
  });

  await step(run, page, "quickstart: an update file shows its changes; «Κενά στο αρχείο» are unticked, «Εφαρμογή» saves one new version, and the unticked value stays", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    const draftBefore = await readDraft(page, slug);
    const historyBefore = ((await api(page, "GET", historyPath(slug))).json?.commits ?? []).length;
    await siteRowMenu(page, slug, "Ενημέρωση από αρχείο γρήγορης έναρξης…");
    const dialog = openDialog(page);
    // UXF2-B12-C: no check button before a file; the picked file is checked by itself.
    await dialog.getByText("Διαλέξτε πρώτα ένα αρχείο.", { exact: true }).waitFor();
    assert((await dialog.getByRole("button", { name: "Έλεγχος αρχείου", exact: true }).count()) === 0, "the update dialog shows «Έλεγχος αρχείου» before a file is chosen");
    await dialog.locator('input[data-quickstart="file"]').setInputFiles(files.changed.file);
    await dialog.getByRole("heading", { name: "Θα αλλάξουν", exact: true }).waitFor({ timeout: 30_000 });
    assert((await dialog.getByRole("table").first().innerText()).includes("2310 555 013"), "the review does not show the new phone");
    await dialog.getByRole("heading", { name: "Κενά στο αρχείο", exact: true }).waitFor();
    const ticks = dialog.getByRole("checkbox", { name: /^Διαγραφή: / });
    assert((await ticks.count()) >= 1, "the emptied biography has no «Διαγραφή» tick");
    for (const tick of await ticks.all()) assert(!(await tick.isChecked()), "a «Διαγραφή» tick starts ticked");
    await dialog.getByRole("button", { name: "Εφαρμογή", exact: true }).click();
    await dialog.getByText("Οι αλλαγές αποθηκεύτηκαν ως νέα έκδοση.", { exact: false }).first().waitFor({ timeout: 30_000 });
    const after = await readDraft(page, slug);
    assert(after.revision > draftBefore.revision, "the update did not save a new revision");
    assert(JSON.stringify(after.base).includes("2310 555 013"), "the new phone was not saved");
    assert(JSON.stringify(after.base).includes(files.bio), "an unticked emptied biography was deleted");
    const historyAfter = ((await api(page, "GET", historyPath(slug))).json?.commits ?? []).length;
    assert(historyAfter === historyBefore + 1, `the history grew from ${historyBefore} to ${historyAfter}, not by one version`);
    await closeTop(page);
    // «Ιστορικό εκδόσεων…» of the editor lists that version.
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    await more(page, /^Ιστορικό εκδόσεων/);
    await openDialog(page).getByRole("button", { name: /^Επαναφορά έκδοσης/ }).first().waitFor({ timeout: SAVE_TIMEOUT_MS });
    await closeTop(page);
  });

  await step(run, page, "quickstart: «Μετατροπή…» turns a CSV into an OpenDocument spreadsheet that reads back with the same doctor", async () => {
    const { panel } = await openQuickstartPanel(page, baseUrl);
    await panel.getByRole("button", { name: "Μετατροπή…", exact: true }).click();
    const dialog = openDialog(page);
    await dialog.locator('input[data-quickstart="file"]').setInputFiles(files.csv.file);
    await dialog.getByRole("combobox", { name: "Μορφή", exact: true }).selectOption("ods");
    const converted = await takeDownload(page, dialog.getByRole("button", { name: "Μετατροπή", exact: true }), dir);
    assert(converted.name.endsWith(".ods"), `the converted file is called ${converted.name}`);
    await dialog.getByText("Το αρχείο μετατράπηκε και κατέβηκε.", { exact: true }).waitFor();
    const read = runQuickstartHelper(dir, ["inspect", converted.path]);
    assert(read.format === "ods" && !read.refused && read.name === files.name, `the converted file reads as ${JSON.stringify(read)}`);
  });

  await step(run, page, "quickstart: a file with no doctor name is refused, with its place, and nothing is created", async () => {
    const dialog = await openImportDialog(page, baseUrl);
    await dialog.locator('input[data-quickstart="file"]').setInputFiles(files.noName.file);
    await dialog.getByText("Το αρχείο δεν μπορεί να εισαχθεί.", { exact: true }).waitFor({ timeout: 30_000 });
    const problem = dialog.locator(".cp-qs-problems li").first();
    const text = await problem.innerText();
    assert(text.includes("Σφάλμα"), `the first problem is not marked as an error: ${text}`);
    assert(/\([^)]+\)\s*$/.test(text), `the first problem names no place: ${text}`);
    assert(await problem.evaluate((element) => element === document.activeElement), "the first problem does not take the focus");
    assert((await dialog.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).count()) === 0, "a refused file offers «Δημιουργία ιστότοπου»");
  });

  await step(run, page, "quickstart: Ctrl K finds all five commands, and the data commands ask for the site", async () => {
    const palette = await openDashboardSearch(page, baseUrl);
    const search = palette.getByRole("combobox", { name: "Αναζήτηση εντολών" });
    for (const label of QUICKSTART_COMMANDS) {
      await search.fill(label.replace("…", ""));
      await palette.getByRole("option", { name: label, exact: true }).first().waitFor();
    }
    await search.fill("Εξαγωγή αρχείου γρήγορης έναρξης");
    await palette.getByRole("option", { name: "Εξαγωγή αρχείου γρήγορης έναρξης…", exact: true }).first().click();
    const dialog = openDialog(page);
    const choice = dialog.getByRole("combobox", { name: "Ιστότοπος", exact: true });
    await choice.waitFor();
    assert((await choice.locator(`option[value="${slug}"]`).count()) === 1, "the site choice does not list the new site");
    await closeTop(page);
  });
}

/** The places of a non-urology site «Νέος πελάτης…» made that the example's urology texts stay in (UX-035). */
const ABOUT_TEXT_ROW = /^Ο ιατρός → 1\. Παρουσίαση ιατρού → Κείμενο$/;
const HERO_ROW = /^Αρχική → 1\. Κεντρική εικόνα → /;
const SERVICES_ROW = "Υπηρεσίες";
/** The header's one sentence while no key is saved (UXF3-C14-R: «Χρειάζονται προσοχή» has no row for it). */
const KEY_NOT_SAVED = /Κλειδί Cloudflare: δεν έχει αποθηκευτεί· χωρίς αυτό δεν γίνεται δημοσίευση ούτε αντίγραφο ασφαλείας στο GitHub/;

/** The open «Τι λείπει πριν τη δημοσίευση» list. «Μετάβαση» may open the site settings, which are a `<dialog>` too, so a wait
 *  for «the list to close» looks for this dialog, not for any open dialog. */
const MISSING_LIST_TITLE = "Τι λείπει πριν τη δημοσίευση";
function missingListDialog(page) {
  return page.locator("dialog[open]", { has: page.getByRole("heading", { name: MISSING_LIST_TITLE, exact: true }) });
}

/** Waits until the «Τι λείπει» list is closed, whatever other dialog (the site settings) stays open. */
async function waitForMissingListClosed(page) {
  await waitUntil(async () => (await missingListDialog(page).count()) === 0, "the list to close");
}

/** «Μετάβαση» of one row of the editor's list (UXF-12): the button of that row, named «Μετάβαση: <place>» (`place`: its text or an anchored pattern). */
function goButtonOf(scope, place) {
  if (typeof place === "string") return scope.getByRole("button", { name: `Μετάβαση: ${place}`, exact: true });
  return scope.getByRole("button", { name: new RegExp(place.source.replace(/^\^/, "^Μετάβαση: ")) });
}

/**
 * RS-UX-FIX-04, «Τι λείπει πριν τη δημοσίευση»: a site «Νέος πελάτης…» makes for a doctor who is no urologist lists
 * «Ο ιατρός» → text and «Υπηρεσίες» (no hero line: a new site no longer keeps it), every row with «Μετάβαση»; «Πρώτη δημοσίευση…» with no key saved
 * is refused by the route, not offered on the new sheet and held back on the site's row with its reason, and «Ρυθμίσεις
 * δημοσίευσης…» keeps typed input until the close is confirmed; the missing key is said once on the dashboard; and the editor shows the same list from a badge in the task bar and from Ctrl+K. No
 * key is saved in this run's data folder, so the first publish stops before the checks: the check itself is the unit
 * tests' (`site-checks.test.ts`).
 */
async function missingListSteps(run, page) {
  const { baseUrl } = run.config;
  const tag = run.stamp.slice(-4);
  const slug = testSlug("m", run.stamp);
  const doctor = `Δρ. E2E Ρεβιού ${tag}`;

  await step(run, page, "what is left: after «Δημιουργία» every row of a non-urology site has «Μετάβαση», «Ο ιατρός» → text and «Υπηρεσίες» among them, and no hero line", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    await page.getByRole("button", { name: "Νέος πελάτης…", exact: true }).first().click();
    const sheet = openDialog(page);
    await sheet.getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).fill(doctor);
    await sheet.getByRole("combobox", { name: "Ειδικότητα Υποχρεωτικό", exact: true }).selectOption({ value: "Anesthesia" });
    for (let count = 0; count < 3; count++) await sheet.getByRole("button", { name: "Επόμενο", exact: true }).click();
    await sheet.getByRole("textbox", { name: "Όνομα Υποχρεωτικό", exact: true }).fill(`E2E M ${run.stamp}`);
    await sheet.getByRole("textbox", { name: "Όνομα φακέλου Υποχρεωτικό", exact: true }).fill(slug);
    run.created.add(slug);
    await sheet.getByRole("button", { name: "Δημιουργία ιστότοπου", exact: true }).click();
    await sheet.getByText("Ο ιστότοπος δημιουργήθηκε.", { exact: true }).waitFor({ timeout: 30_000 });
    // «Νέος πελάτης…» also makes the «Πελάτες» record of the site: the run removes it with the others.
    const records = await waitUntil(async () => {
      const list = await listClientRecords(page);
      return list.some((client) => client.siteSlug === slug) ? list : null;
    }, `the «Πελάτες» record of ${slug}`);
    for (const client of records.filter((entry) => entry.siteSlug === slug)) run.clients.add(client.id);

    // UXF2-B12-B: five rows show; «Όλα (n)» holds the rest, closed, so its rows have no role until it is opened.
    const moreRows = sheet.locator(".cp-leftovers-more > summary");
    if (await moreRows.count()) await moreRows.click();
    const rows = sheet.locator(".cp-leftovers li");
    const rowCount = await rows.count();
    assert(rowCount > 0, "the new site lists nothing of the example, though it kept its urology texts");
    const linked = await sheet.locator(".cp-leftovers li").getByRole("link", { name: /^Μετάβαση/ }).count();
    assert(linked === rowCount, `${rowCount} rows but ${linked} «Μετάβαση» links: every row needs one`);
    const places = await rows.locator("span").allInnerTexts();
    assert(places.some((place) => ABOUT_TEXT_ROW.test(place)), `no row for «Ο ιατρός» → text in ${JSON.stringify(places)}`);
    // A new client site no longer keeps the example's hero line (RS-UX-FIX-03), so no row names it.
    assert(!places.some((place) => HERO_ROW.test(place)), `a row for the hero's line, which a new site no longer keeps, in ${JSON.stringify(places)}`);
    assert(places.includes(SERVICES_ROW), `no row for «${SERVICES_ROW}» in ${JSON.stringify(places)}`);
  });

  // Changed for UXF2-B12-B (B1-05: the new sheet's answer only opens the site) and AUD-09-a-007 (the row's publish
  // button opens the dialog that explains the missing settings, as the editor's does): without a key the new sheet's
  // answer offers no «Πρώτη δημοσίευση…», so the step checks that, and the settings sheet's typed-input guard is reached from the header's «Ρυθμίσεις
  // δημοσίευσης…» (UXF3-C14-R: «Χρειάζονται προσοχή» has no row, and no button, for a key that is not saved).
  await step(run, page, "what is left: «Πρώτη δημοσίευση…» without a key is refused, not offered on the new sheet, explained from the row with its reason; «Ρυθμίσεις δημοσίευσης…» keeps typed input until the close is confirmed", async () => {
    // The route refuses it before anything else: no key is saved (the checks, which the key lets run, are the unit tests').
    const refused = await api(page, "POST", `/restoria/api/sites/${slug}/provision`, { accountId: "0123456789abcdef0123456789abcdef" });
    assert(refused.status === 409 && refused.json?.error === "not_configured", `the first publish answered ${refused.status} ${JSON.stringify(refused.json?.error)}`);
    assert((await openDialog(page).getByRole("button", { name: "Πρώτη δημοσίευση…", exact: true }).count()) === 0, "the new sheet's answer still offers «Πρώτη δημοσίευση…»");

    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    const rowPublish = page.locator(`li[data-site="${slug}"]`).getByRole("button", { name: /^Πρώτη δημοσίευση του «/ });
    // Changed for AUD-09-a-007: the row's button is no longer held back; it keeps its reason and opens the same
    // first-publish dialog as the editor's item, which says what to do first and publishes nothing.
    assert((await rowPublish.getAttribute("aria-disabled")) === null, "the row's «Πρώτη δημοσίευση…» is held back again without a key");
    assert((await rowPublish.getAttribute("title")) === "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.", "the row button does not say why");
    await rowPublish.click();
    await openDialog(page).getByText("Πρώτα ορίστε τις ρυθμίσεις δημοσίευσης.", { exact: true }).waitFor();
    assert(
      (await openDialog(page).getByRole("button", { name: "Άνοιγμα ρυθμίσεων δημοσίευσης…", exact: true }).count()) === 1,
      "the first-publish dialog does not offer «Άνοιγμα ρυθμίσεων δημοσίευσης…»",
    );
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the first-publish dialog to close");

    await page.locator(".cp-dash-title").getByRole("button", { name: "Ρυθμίσεις δημοσίευσης…", exact: true }).click();
    const settings = page.getByRole("heading", { name: "Ρυθμίσεις δημοσίευσης", exact: true });
    await settings.waitFor();
    // Typed input is not dropped without asking (UXF-07): «Άκυρο» keeps the sheet, «Κλείσιμο» in the question closes it.
    await openDialog(page).getByLabel("Οργανισμός GitHub").fill("x");
    await openDialog(page).getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    const unsaved = page.getByRole("heading", { name: "Κλείσιμο χωρίς αποθήκευση;", exact: true });
    await unsaved.waitFor();
    await openDialog(page).getByRole("button", { name: "Άκυρο", exact: true }).click();
    await unsaved.waitFor({ state: "hidden" });
    await settings.waitFor();
    await openDialog(page).getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    await unsaved.waitFor();
    await openDialog(page).getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    await settings.waitFor({ state: "hidden" });
    // Re-open: the fields are empty again, so the footer button closes without a question.
    await page.locator(".cp-dash-title").getByRole("button", { name: "Ρυθμίσεις δημοσίευσης…", exact: true }).click();
    await settings.waitFor();
    // The footer button (the ✕ in the header has the same name).
    await openDialog(page).getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the settings to close without a question");
  });

  // Changed for UXF3-C14-R (C1-07): the line under the title is the one place that says it; the card has no row for it.
  await step(run, page, "what is left: no key saved is said once on the dashboard, in the line under the title; no card repeats it", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    const title = page.locator(".cp-dash-title");
    await title.getByText(KEY_NOT_SAVED).waitFor();
    await title.getByRole("button", { name: "Ρυθμίσεις δημοσίευσης…", exact: true }).waitFor();
    assert((await page.getByText(KEY_NOT_SAVED).count()) === 1, "the missing key is said more than once");
    assert((await page.locator(".cp-attention").getByText(/Κλειδί Cloudflare: δεν έχει αποθηκευτεί/).count()) === 0, "«Χρειάζονται προσοχή» repeats the missing key");
    assert((await page.getByText(/Δεν έχουν αποθηκευτεί ακόμη ρυθμίσεις δημοσίευσης/).count()) === 0, "the line under the title repeats it");
    const amber = await page.locator(".cp-card-warn").filter({ hasText: "δεν έχει ρυθμιστεί ακόμα" }).count();
    assert(amber === 0, `${amber} cards repeat the missing key's paragraph`);
  });

  await step(run, page, "V3-7: a first open shows one line that points at «Τι λείπει» and goes away for good once closed; «Δημοσίευση» opens the list first while rows are missing", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    const line = page.locator(".editor-notice", { hasText: "Ξεκινήστε από το «Τι λείπει πριν τη δημοσίευση»" });
    await line.waitFor({ timeout: SAVE_TIMEOUT_MS });
    await line.getByRole("button", { name: "Κλείσιμο", exact: true }).click();
    await waitUntil(async () => (await line.count()) === 0, "the first-open line to go");
    await page.reload();
    await waitForPreview(page);
    await page.locator("[data-missing-badge]").waitFor({ timeout: SAVE_TIMEOUT_MS });
    assert((await line.count()) === 0, "the first-open line came back after it was closed");
    // The example's leftovers still stop a publish: the primary button leads to the list, not to the publish dialog.
    await page.locator("[data-publish]").click();
    const list = openDialog(page);
    await list.getByRole("heading", { name: "Τι λείπει πριν τη δημοσίευση", exact: true }).waitFor();
    // UXF2-B5-A: the list ends with the next step: the settings when none are saved (this run saves no key), else
    // «Δοκιμαστική δημοσίευση…» (the example's rows are client data, which a test publish only warns about).
    const nextStep = list.locator("[data-next-step]");
    await nextStep.waitFor({ timeout: SAVE_TIMEOUT_MS });
    const settingsButton = nextStep.getByRole("button", { name: "Ρυθμίσεις δημοσίευσης…", exact: true });
    const testButton = nextStep.getByRole("button", { name: "Δοκιμαστική δημοσίευση…", exact: true });
    assert((await settingsButton.count()) + (await testButton.count()) === 1, "«Τι λείπει» offers neither «Ρυθμίσεις δημοσίευσης…» nor «Δοκιμαστική δημοσίευση…»");
    if ((await testButton.count()) === 1) {
      // A key is saved: the publish opens (a never-published site first asks for its account); a plan shown is ticked.
      await testButton.click();
      await page.getByRole("heading", { name: /^(Πρώτη δημοσίευση|Δημοσίευση): «.*»$/ }).waitFor({ timeout: SAVE_TIMEOUT_MS });
      const box = openDialog(page).getByRole("checkbox", { name: "Δοκιμαστική δημοσίευση", exact: true });
      if ((await box.count()) === 1) assert(await box.isChecked(), "the plan does not open with «Δοκιμαστική δημοσίευση» ticked");
      await openDialog(page).getByRole("button", { name: /^(Κλείσιμο|Άκυρο)$/ }).last().click();
    } else {
      // No key: «Ρυθμίσεις δημοσίευσης…» opens them, and their «Επιστροφή» (UXF3-S: it names the way back) brings the list
      // back with its next step.
      await settingsButton.click();
      const settings = page.getByRole("heading", { name: "Ρυθμίσεις δημοσίευσης", exact: true });
      await settings.waitFor();
      await openDialog(page).getByRole("button", { name: "Επιστροφή", exact: true }).click();
      await settings.waitFor({ state: "hidden" });
      await list.getByRole("heading", { name: "Τι λείπει πριν τη δημοσίευση", exact: true }).waitFor({ timeout: SAVE_TIMEOUT_MS });
      await list.locator("[data-next-step]").getByRole("button", { name: "Ρυθμίσεις δημοσίευσης…", exact: true }).waitFor({ timeout: SAVE_TIMEOUT_MS });
      await list.getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    }
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the list to close");
  });

  await step(run, page, "what is left: the editor's badge and Ctrl+K open «Τι λείπει πριν τη δημοσίευση», every row with «Μετάβαση»; the services too", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    // The count is read once the draft is saved (and clean): nothing was typed here, so it is clean at once.
    await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean", SAVE_TIMEOUT_MS);
    const badge = page.locator("[data-missing-badge]");
    await badge.waitFor({ timeout: SAVE_TIMEOUT_MS });
    const shown = Number(/\d+/.exec(await badge.innerText())?.[0]);
    assert(Number.isInteger(shown) && shown > 0, `the badge says «${await badge.innerText()}»`);
    assert(/^Τι λείπει: \d+$/.test((await badge.innerText()).trim()), "the badge does not say what it counts, with its count");

    await badge.click();
    let list = openDialog(page);
    await list.getByRole("heading", { name: "Τι λείπει πριν τη δημοσίευση", exact: true }).waitFor();
    // The heading shows while the checks still run: count once the rows are there.
    await list.locator(".cp-missing-rows li").first().waitFor({ timeout: SAVE_TIMEOUT_MS });
    const fieldRows = await list.locator(".cp-missing-rows li").count();
    // UXF-12: in the editor «Μετάβαση» is a button that opens the field in place, not a link.
    const goLinks = await list.getByRole("button", { name: /^Μετάβαση: / }).count();
    assert(fieldRows > 0 && goLinks === fieldRows, `${fieldRows} rows but ${goLinks} «Μετάβαση» buttons`);
    // The example's leftovers are a blocking finding: their rows are in the group headed «Σταματούν τη δημοσίευση» (and a test publish
    // would show them under the warnings), which is also the group the badge counts.
    const blocking = list.locator("section").filter({ has: page.getByRole("heading", { name: "Σταματούν τη δημοσίευση", exact: true }) });
    assert(shown >= (await blocking.locator(".cp-missing-rows li").count()), "the badge counts fewer rows than the blocking group lists");
    await goButtonOf(blocking, SERVICES_ROW).waitFor();
    await goButtonOf(blocking, ABOUT_TEXT_ROW).waitFor();
    // UXF-12 review: no heading of a page group is named after a field, and «Γιατί σταματά;» is under the blocking group only.
    const pageHeadings = await list.locator("h4.cp-missing-group").allInnerTexts();
    const rowTexts = await list.locator(".cp-missing-rows li > span").allInnerTexts();
    for (const heading of pageHeadings.filter((text) => text.startsWith("Σελίδα: "))) {
      assert(!rowTexts.includes(heading.slice("Σελίδα: ".length)), `the group «${heading}» is named after a field`);
    }
    assert((await list.locator("summary", { hasText: "Γιατί σταματά;" }).count()) <= 1, "«Γιατί σταματά;» is drawn more than once");
    // UXF-12 review: «Άδειασμα όλων» (a site made from a client file) keeps the keyboard where it was: the question's
    // «Άκυρο» takes the focus, and «Άκυρο» gives it back to «Άδειασμα όλων». Nothing is emptied here.
    const clearAll = list.getByRole("button", { name: "Άδειασμα όλων", exact: true });
    if ((await clearAll.count()) > 0) {
      await clearAll.click();
      await waitUntil(() => page.evaluate(() => document.activeElement?.textContent?.trim() === "Άκυρο" && document.activeElement.hasAttribute("data-clear-focus")), "the focus on the question's «Άκυρο»");
      await list.getByRole("button", { name: "Άκυρο", exact: true }).click();
      await waitUntil(() => page.evaluate(() => document.activeElement?.textContent?.trim() === "Άδειασμα όλων"), "the focus back on «Άδειασμα όλων»");
    }
    await list.getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the list to close");

    // Ctrl+K lists it too; choosing it opens the same list, and its «Υπηρεσίες» row goes to the services field.
    await page.keyboard.press("Control+K");
    const palette = openDialog(page);
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("τι λείπει");
    await palette.getByRole("option", { name: /^Τι λείπει πριν τη δημοσίευση/ }).first().click();
    list = openDialog(page);
    await list.getByRole("heading", { name: "Τι λείπει πριν τη δημοσίευση", exact: true }).waitFor();
    // UXF-12: «Μετάβαση» opens the field in place: no navigation, the list closes and stays as the docked bar.
    const dock = page.locator(".cp-missing-dock");
    let navigations = 0;
    const countNavigation = (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    };
    page.on("framenavigated", countNavigation);
    try {
      await goButtonOf(list, SERVICES_ROW).click();
      await dock.waitFor({ timeout: SAVE_TIMEOUT_MS });
      assert(/Επόμενο που λείπει \(\d+\)/.test((await dock.innerText()).replace(/\s+/g, " ")), "the docked bar does not say how many are missing");
      await waitForMissingListClosed(page);
      assert(navigations === 0, `«Μετάβαση» navigated ${navigations} time(s): it must open the field in place`);
    } finally {
      page.off("framenavigated", countNavigation);
    }
    // UXF-12 review: the field really opened: the «Στοιχεία ιατρείου» card (where the services are) is open in the sheet and
    // holds the keyboard.
    const practiceCard = page.locator('dialog[open] [data-settings-card="practice"]');
    await practiceCard.locator(".settings-card-body").waitFor({ timeout: SAVE_TIMEOUT_MS });
    await waitUntil(() => page.evaluate(() => Boolean(document.activeElement?.closest('[data-settings-card="practice"]'))), "the keyboard to be in the Services field's card");
    // «Επόμενο» of the docked bar opens another field, and the bar still counts what is left.
    await page.evaluate(() => {
      window.__missingFieldBefore = document.activeElement;
    });
    await dock.getByRole("button", { name: "Επόμενο", exact: true }).click();
    await waitUntil(
      () => page.evaluate(() => document.activeElement !== window.__missingFieldBefore && document.activeElement !== document.body && !document.activeElement?.closest(".cp-missing-dock")),
      "«Επόμενο» to open another field",
    );
    assert(/Επόμενο που λείπει \(\d+\)/.test((await dock.innerText()).replace(/\s+/g, " ")), "the docked bar lost its count after «Επόμενο»");
    // «Λίστα» opens the list over the bar and «Κλείσιμο» of the list gives the keyboard back to «Λίστα».
    await dock.getByRole("button", { name: "Λίστα", exact: true }).click();
    list = missingListDialog(page);
    await list.getByRole("heading", { name: "Τι λείπει πριν τη δημοσίευση", exact: true }).waitFor();
    await list.getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
    await waitForMissingListClosed(page);
    await waitUntil(() => page.evaluate(() => document.activeElement?.textContent?.trim() === "Λίστα" && Boolean(document.activeElement.closest(".cp-missing-dock"))), "the keyboard to be back on the bar's «Λίστα»");
    // «Κλείσιμο» of the bar: it goes, and the keyboard is on the task bar's badge.
    await dock.getByRole("button", { name: "Κλείσιμο", exact: true }).click();
    await dock.waitFor({ state: "detached" });
    await waitUntil(() => page.evaluate(() => document.activeElement?.hasAttribute("data-missing-badge") === true), "the keyboard to be on the task bar's badge");
  });
}

/** The route that keeps the editor's settings; the interface language is one of them (RS-EDITOR-EN). */
const EDITOR_SETTINGS_PATH = "/restoria/api/editor-settings";
/** The browser's old per-browser choice, which the setting adopts once while it was never stored. */
const LEGACY_LANGUAGE_KEY = "restoria-admin:ui-language";

/** The words of both interface languages that the language steps look for on the dashboard and in its dialog. */
const UI_WORDS = {
  en: { dashboard: "My sites", more: "More", settings: "Editor settings…", field: "Editor language", saved: "The language was saved.", close: "Close" },
  el: { dashboard: "Οι ιστότοποί μου", more: "Περισσότερα", settings: "Ρυθμίσεις επεξεργαστή…", field: "Γλώσσα επεξεργαστή", saved: "Η γλώσσα αποθηκεύτηκε.", close: "Κλείσιμο" },
};

/** The editor's settings as the route answers them (`{uiLanguage, stored}`), read from the page's own origin. */
async function readEditorSettings(page) {
  const answer = await api(page, "GET", EDITOR_SETTINGS_PATH);
  assert(answer.status === 200 && answer.json?.ok === true, `the editor settings answered ${answer.status}`);
  return answer.json;
}

/** Writes the interface language to the setting, as the dialog and the task bar's ΕΛ/EN shortcut do. */
async function storeInterfaceLanguage(page, language) {
  const answer = await api(page, "POST", EDITOR_SETTINGS_PATH, { uiLanguage: language });
  assert(answer.status === 200 && answer.json?.uiLanguage === language, `storing «${language}» answered ${answer.status}`);
}

/**
 * The dashboard's HTML as the server sends it (no script has run): it is already in `language`, so nothing flashes
 * in the other one before the page hydrates.
 */
async function assertServerRenderedIn(page, baseUrl, language) {
  const response = await page.request.get(`${baseUrl}/restoria`);
  assert(response.ok(), `the dashboard answered ${response.status()}`);
  const html = await response.text();
  assert(new RegExp(`<html[^>]*\\blang="${language}"`).test(html), `the server's <html> is not lang="${language}"`);
  assert(new RegExp(`<h1[^>]*>${UI_WORDS[language].dashboard}</h1>`).test(html), `the server's first HTML has no «${UI_WORDS[language].dashboard}» heading`);
}

/** The dashboard's ⋯ menu → «Editor settings…» → the interface language `to`; closes the dialog. Starts in `from`. */
async function chooseInterfaceLanguageInSettings(page, from, to) {
  await page.getByRole("button", { name: UI_WORDS[from].more, exact: true }).click();
  await page.getByRole("menuitem", { name: UI_WORDS[from].settings, exact: true }).click();
  const dialog = openDialog(page);
  await dialog.getByLabel(UI_WORDS[from].field).selectOption(to);
  await dialog.getByText(UI_WORDS[to].saved).waitFor();
  // The last of the two: the dialog's own button; the «X» in its head has the same name (RS-UI-E05).
  await dialog.getByRole("button", { name: UI_WORDS[to].close, exact: true }).last().click();
  await page.locator("dialog[open]").waitFor({ state: "detached" });
}

/**
 * The editor's interface language at the start of the desktop run: English until chosen, already so in the server's
 * first HTML. A fresh data folder (this script's recommended setup) has nothing stored, so the default is checked,
 * and this browser's old choice («Greek», in `localStorage`) is adopted once into the setting. The run's other steps
 * find buttons by their Greek text, so the run goes on in Greek: chosen through the setting, which is what keeps it
 * (every later page opens in Greek, in this browser or any other). A folder that already stores a language skips
 * the default check and is set to Greek.
 */
async function interfaceLanguageSetupSteps(run, page) {
  const { baseUrl } = run.config;
  await step(run, page, "interface language: English by default in the first HTML; the old browser choice is adopted once; the run continues in Greek", async () => {
    await page.goto(`${baseUrl}/restoria`);
    const settings = await readEditorSettings(page);
    if (settings.stored) {
      console.log("[language] this data folder already stores the interface language: the English default is not checked.");
      await storeInterfaceLanguage(page, "el");
    } else {
      assert(settings.uiLanguage === "en", `nothing is stored, so the interface is English, not «${settings.uiLanguage}»`);
      await page.getByRole("heading", { name: UI_WORDS.en.dashboard }).waitFor();
      await assertServerRenderedIn(page, baseUrl, "en");
      await page.evaluate(([key]) => localStorage.setItem(key, "el"), [LEGACY_LANGUAGE_KEY]);
      await page.reload();
      await page.getByRole("heading", { name: UI_WORDS.el.dashboard }).waitFor();
      await waitUntil(async () => (await readEditorSettings(page)).stored === true, "the old browser choice stored in the setting");
      assert((await readEditorSettings(page)).uiLanguage === "el", "the adopted choice is not Greek");
    }
    await page.reload();
    await page.getByRole("heading", { name: UI_WORDS.el.dashboard }).waitFor();
    await assertServerRenderedIn(page, baseUrl, "el");
  });
}

/**
 * The editor's «Editor language» setting on the dashboard: switched to English, to Greek and back through
 * «Editor settings…»; each choice survives a reload, comes in the server's first HTML, and shows in a second browser
 * (a new context has no `localStorage`, so only the stored setting can tell it). Ends in English.
 */
async function interfaceLanguageSettingSteps(run, page) {
  const { baseUrl } = run.config;
  await step(run, page, "editor settings: the interface language is English, Greek and English again; each is kept after a reload and in another browser", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await chooseInterfaceLanguageInSettings(page, "el", "en");
    await page.getByRole("heading", { name: UI_WORDS.en.dashboard }).waitFor();
    assert((await readEditorSettings(page)).uiLanguage === "en", "the setting did not keep English");
    await page.reload();
    await page.getByRole("heading", { name: UI_WORDS.en.dashboard }).waitFor();
    await assertServerRenderedIn(page, baseUrl, "en");

    const otherContext = await page.context().browser().newContext({ viewport: DESKTOP, locale: "el-GR" });
    try {
      const other = await otherContext.newPage();
      await guardContext(run, otherContext, other);
      other.setDefaultTimeout(STEP_TIMEOUT_MS);
      await other.goto(`${baseUrl}/restoria`);
      await other.getByRole("heading", { name: UI_WORDS.en.dashboard }).waitFor();
    } finally {
      await otherContext.close();
    }

    await chooseInterfaceLanguageInSettings(page, "en", "el");
    await page.reload();
    await page.getByRole("heading", { name: UI_WORDS.el.dashboard }).waitFor();
    await assertServerRenderedIn(page, baseUrl, "el");
    assert((await readEditorSettings(page)).uiLanguage === "el", "the setting did not keep Greek");

    await chooseInterfaceLanguageInSettings(page, "el", "en");
    await page.reload();
    await page.getByRole("heading", { name: UI_WORDS.en.dashboard }).waitFor();
  });
}

// --- RS-EDITOR-REQUIRED: the «*» of a required field and its one legend --------------------------------------------

/** What the legend says and a screen reader hears after a required field's label, in each interface language. */
const REQUIRED_WORD = { el: "Υποχρεωτικό", en: "Required" };
/** The opening hours' own legend (one «*» per open day stands for its times, UXF2-B4-I), in each interface language. */
const HOURS_LEGEND_WORDS = { el: "Οι ώρες είναι υποχρεωτικές για κάθε ανοιχτή μέρα.", en: "Times are required on every open day." };
/** The site settings' tick that shows the business details (ΑΦΜ…), in each interface language. */
const LEGAL_TICK = { el: "Εμφάνιση νομικών στοιχείων", en: "Show legal details" };
/** The dashboard's «New site…» menu and dialog, in each interface language. */
const NEW_SITE_WORDS = {
  el: { button: "Νέος ιστότοπος…", item: "Ιστότοπος χωρίς πελάτη…", change: "Αλλαγή", random: "Τυχαία παραλλαγή", more: "Περισσότερες επιλογές" },
  en: { button: "New site…", item: "Site without a client…", change: "Change", random: "Random look", more: "More options" },
};

/** The dashboard's «New client…» button, in each interface language. */
const NEW_CLIENT_BUTTON = { el: "Νέος πελάτης…", en: "New client…" };

/** What a form, card or field shows of the required mark: the «*» spans, how many are aria-hidden, the legends, the aria-required controls. */
async function requiredMarkReport(scope) {
  return scope.evaluate((root) => ({
    marks: root.querySelectorAll(".required-mark").length,
    hiddenMarks: root.querySelectorAll('.required-mark[aria-hidden="true"]').length,
    legends: [...root.querySelectorAll(".required-legend")].map((legend) => legend.textContent.replace(/\s+/g, " ").trim()),
    requiredControls: root.querySelectorAll('[aria-required="true"]').length,
  }));
}

/** The hidden word after a «*» is really hidden (not drawn in plain sight): absolutely placed, at most 1 × 1 px. */
async function assertHiddenWordHidden(scope, where) {
  const word = scope.locator(".required-mark + .visually-hidden").first();
  await word.waitFor({ state: "attached" });
  const look = await word.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return { position: getComputedStyle(element).position, width: box.width, height: box.height };
  });
  assert(look.position === "absolute" && look.width <= 1 && look.height <= 1, `${where}: the hidden word is shown (${JSON.stringify(look)})`);
}

/** The settings sheet in `language`: the opening hours' times and the services' addresses carry «*», an optional field and a warning-only field carry none, and a card has one legend or none. */
async function assertSiteSettingsMarks(page, language) {
  const word = REQUIRED_WORD[language];
  const sheet = await openSiteSettings(page);
  await assertHiddenWordHidden(sheet, "the site settings");

  // UXF-14: one card is open at a time; each is opened when its marks are read.
  const contact = await openSettingsCard(sheet, "contact");
  const timeCount = await contact.locator('input[data-hours-time]').count();
  assert(timeCount > 0, "the example's opening hours show no time to check");
  const hours = await requiredMarkReport(contact);
  const openDays = await contact.locator('.hours-day:has(input[data-hours-time])').count();
  assert(hours.marks === openDays && hours.hiddenMarks === openDays, `in ${language} the hours: ${hours.marks} marks (${hours.hiddenMarks} aria-hidden) for ${openDays} open days`);
  assert(hours.requiredControls === timeCount, `in ${language} the hours: ${hours.requiredControls} aria-required controls for ${timeCount} times`);
  assert(hours.legends.length === 1 && hours.legends[0] === `* ${HOURS_LEGEND_WORDS[language]}`, `in ${language} the contact card's legend is ${JSON.stringify(hours.legends)}`);
  const email = await requiredMarkReport(contact.locator('[data-label-path="contact.email"]'));
  assert(email.marks === 0 && email.requiredControls === 0, "the optional e-mail field is marked");

  const practice = await openSettingsCard(sheet, "practice");
  const slugs = practice.locator('[data-label-path="practice.services.slug"]');
  const slugCount = await slugs.count();
  assert(slugCount > 0, "the example shows no service to check");
  for (let index = 0; index < slugCount; index++) {
    const slug = await requiredMarkReport(slugs.nth(index));
    assert(slug.marks === 1 && slug.hiddenMarks === 1 && slug.requiredControls === 1, `in ${language} service ${index + 1}'s address is not marked`);
    const spoken = (await slugs.nth(index).locator("label .visually-hidden").textContent())?.trim();
    assert(spoken === word, `in ${language} service ${index + 1}'s label says «${spoken}», not «${word}»`);
  }
  const services = await requiredMarkReport(practice);
  assert(services.legends.length === 1 && services.legends[0] === `* ${word}`, `in ${language} the services' legend is ${JSON.stringify(services.legends)}`);
  // The business details (ΑΦΜ…) show only once «Εμφάνιση νομικών στοιχείων» is ticked; the example has none, so tick it for
  // the check and untick it after, which leaves the draft as it was.
  const identityCard = await openSettingsCard(sheet, "identity");
  const legalTick = identityCard.getByRole("checkbox", { name: LEGAL_TICK[language], exact: true });
  const tickedBefore = await legalTick.isChecked();
  if (!tickedBefore) await legalTick.check();
  const vatField = sheet.locator('[data-label-path="identity.legal.vatNumber"]');
  await vatField.waitFor();
  const vat = await requiredMarkReport(vatField);
  assert(vat.marks === 0 && vat.requiredControls === 0, "the warning-only ΑΦΜ field is marked");
  const identity = await requiredMarkReport(identityCard);
  assert(identity.legends.length === 0, "a card with no required field shows a legend");
  if (!tickedBefore) {
    await legalTick.uncheck();
    // Each tick made a new draft; let it save so the next page change raises no leave-page dialog.
    await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to save after the ΑΦΜ check", SAVE_TIMEOUT_MS);
  }
}

/** The dashboard's new-site dialog in `language`: the name carries «*» (the folder name too once it is shown), the «random look» tick carries none, and the dialog has one legend. */
async function assertNewSiteDialogMarks(page, language) {
  const word = REQUIRED_WORD[language];
  const words = NEW_SITE_WORDS[language];
  await page.getByRole("button", { name: words.button, exact: true }).first().click();
  await page.getByRole("menuitem", { name: words.item, exact: true }).click();
  const dialog = openDialog(page);
  const form = dialog.locator("form");
  await form.waitFor();
  await assertHiddenWordHidden(form, "the new-site dialog");
  const first = await requiredMarkReport(form);
  assert(first.marks === 1 && first.hiddenMarks === 1 && first.requiredControls === 1, `in ${language} the new-site dialog: ${first.marks} marks, ${first.requiredControls} required controls, not one of each`);
  assert(first.legends.length === 1 && first.legends[0] === `* ${word}`, `in ${language} the new-site legend is ${JSON.stringify(first.legends)}`);
  const nameControl = form.locator('input[aria-required="true"]');
  const spoken = await nameControl.evaluate((input) => input.labels[0]?.querySelector(".visually-hidden")?.textContent.trim());
  assert(spoken === word, `in ${language} the name's label says «${spoken}», not «${word}»`);
  // UXF-29: the tick sits under the closed «Περισσότερες επιλογές».
  await form.locator("summary", { hasText: words.more }).click();
  const random = form.getByRole("checkbox", { name: words.random });
  const randomLabel = await requiredMarkReport(random.locator("xpath=ancestor::label"));
  assert(randomLabel.marks === 0, "the optional «random look» tick is marked");
  assert((await random.getAttribute("aria-required")) === null, "the optional «random look» tick is aria-required");
  await form.getByRole("button", { name: words.change, exact: true }).click();
  const second = await requiredMarkReport(form);
  assert(second.marks === 2 && second.requiredControls === 2 && second.legends.length === 1, `in ${language} with the folder name shown: ${JSON.stringify(second)}`);
  await closeTop(page);
}

/**
 * The «Νέος πελάτης…» sheet in `language` (RS-UX-FIX-07): the doctor's name and specialty (step 1) and the site's name and
 * folder (step 4) carry one «*» each and one legend per step; every required label says the word once, and no hint says it again.
 */
async function assertNewClientDialogMarks(page, language) {
  const word = REQUIRED_WORD[language];
  await page.getByRole("button", { name: NEW_CLIENT_BUTTON[language], exact: true }).first().click();
  const dialog = openDialog(page);
  const form = dialog.locator("form");
  await form.waitFor();
  await assertHiddenWordHidden(form, "the new-client dialog");
  const report = await requiredMarkReport(form);
  assert(report.marks === 4 && report.hiddenMarks === 4 && report.requiredControls === 4, `in ${language} the new-client dialog: ${report.marks} marks, ${report.requiredControls} required controls, not four of each`);
  assert(report.legends.length === 2 && report.legends.every((legend) => legend === `* ${word}`), `in ${language} the new-client legends are ${JSON.stringify(report.legends)}`);
  const timesSaid = await form.locator('[aria-required="true"]').evaluateAll((controls, spoken) => controls.map((control) => (control.labels[0]?.textContent ?? "").split(spoken).length - 1), word);
  assert(timesSaid.every((count) => count === 1), `in ${language} a required label says «${word}» ${JSON.stringify(timesSaid)} times`);
  const doubled = await form.evaluate((root, spoken) => [...root.querySelectorAll(".admin-dialog-hint")].map((hint) => hint.textContent).filter((text) => text.includes(spoken)), word);
  assert(doubled.length === 0, `in ${language} a hint says «${word}» again: ${JSON.stringify(doubled)}`);
  await closeTop(page);
}

/**
 * The «*» of a required field and its one legend (RS-EDITOR-REQUIRED), in «Ρυθμίσεις ιστότοπου» and in the new-site dialog,
 * in Greek and in English. The run goes back to Greek, which the later steps need.
 */
async function requiredMarkSteps(run, page, siteA) {
  const { baseUrl } = run.config;
  await step(run, page, "required fields: «*» in the site settings, a legend once per card, nothing on optional fields; Greek and English", async () => {
    try {
      for (const language of ["el", "en"]) {
        await storeInterfaceLanguage(page, language);
        await page.goto(`${baseUrl}/restoria/sites/${siteA.slug}`);
        await page.locator("[data-site-settings-button]").waitFor({ timeout: 30_000 });
        await assertSiteSettingsMarks(page, language);
        await closeTop(page);
      }
    } finally {
      await storeInterfaceLanguage(page, "el");
    }
  });
  await step(run, page, "required fields: «*» in the new-site and the new-client dialogs, one legend per form or step, nothing on optional fields, no doubled word; Greek and English", async () => {
    try {
      for (const language of ["el", "en"]) {
        await storeInterfaceLanguage(page, language);
        await page.goto(`${baseUrl}/restoria`);
        await page.getByRole("heading", { name: UI_WORDS[language].dashboard }).waitFor();
        await assertNewSiteDialogMarks(page, language);
        await assertNewClientDialogMarks(page, language);
      }
    } finally {
      await storeInterfaceLanguage(page, "el");
    }
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
  });
}

/**
 * ΕΛ/EN and light/dark on the new frame: the interface language setting first (above), then, from English, the
 * task bar's ΕΛ/EN shortcut (it writes the same setting), the dashboard and the editor's task bar, toolbar and
 * command search in English (the choice is kept from one page to the next), then back to Greek for the rest of the
 * run; the theme switch turns the dashboard dark, the editor follows the choice, and its switch turns it light again.
 */
async function languageAndThemeSteps(run, page, siteA) {
  const { baseUrl } = run.config;
  await interfaceLanguageSettingSteps(run, page);
  await step(run, page, "ΕΛ/EN: English first, the shortcut writes the setting; the dashboard, the task bar, the toolbar and the command search in English, then Greek again", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: UI_WORDS.en.dashboard }).waitFor();
    await page.locator('[data-ui-language="el"]').first().click();
    await page.getByRole("heading", { name: UI_WORDS.el.dashboard }).waitFor();
    await waitUntil(async () => (await readEditorSettings(page)).uiLanguage === "el", "the shortcut's Greek stored in the setting");
    await page.locator('[data-ui-language="en"]').first().click();
    await waitUntil(async () => (await readEditorSettings(page)).uiLanguage === "en", "the shortcut's English stored in the setting");
    await page.getByRole("heading", { name: "My sites" }).waitFor();
    await page.getByRole("button", { name: "New client…", exact: true }).first().waitFor();
    // The preview frame is named in the interface language too, so the English bar is what is waited for.
    await page.goto(`${baseUrl}/restoria/sites/${siteA.slug}`);
    await page.getByRole("button", { name: "More", exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Site settings", exact: true }).waitFor();
    // UXF-42 (B3-22): the toolbar's «Ενότητες» is "Sections" in English (it was "Outline").
    await page.getByRole("button", { name: "Sections", exact: true }).waitFor();
    await page.getByText("What do you want to change?").first().waitFor();
    await page.keyboard.press("Control+K");
    const palette = openDialog(page);
    const search = palette.getByRole("combobox", { name: "Command search" });
    await search.fill("sections");
    await palette.getByRole("option", { name: /^Sections/ }).first().waitFor();
    // A search field's first Esc only empties it (the browser's own behaviour); an empty field's Esc closes.
    await search.fill("");
    await closeTop(page);
    // Under 1600 px the editor's bar lists its interface-language switch in «Περισσότερα» (here «More», in English).
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Editor language: Greek", exact: true }).click();
    const greekMore = page.getByRole("button", { name: "Περισσότερα", exact: true });
    await greekMore.waitFor();
    await waitUntil(() => greekMore.evaluate((button) => button === document.activeElement), "the focus back on «Περισσότερα» after the switch");
  });

  await step(run, page, "UXF-30: the editor menu has no «Ρυθμίσεις επεξεργαστή…» and lists the help; the site-text switch is on the bar; a language change keeps the preview frame, then Greek again", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitem", { name: "Βοήθεια: από το παράδειγμα στη δημοσίευση…", exact: true }).waitFor();
    assert((await page.getByRole("menuitem", { name: /^Ρυθμίσεις επεξεργαστή/ }).count()) === 0, "the editor's menu still has «Ρυθμίσεις επεξεργαστή…»");
    await page.keyboard.press("Escape");
    // The desktop window (1440 px) keeps the site-text switch on the bar, as two small pills.
    const texts = page.locator(".editor-taskbar").getByRole("group", { name: "Γλώσσα κειμένων" });
    await texts.getByRole("button", { name: "EN — Αγγλικά", exact: true }).waitFor();
    // A mark on the frame's element survives the language change only if the frame was not drawn again.
    const frame = page.locator(".editor-preview iframe");
    await frame.evaluate((element) => element.setAttribute("data-uxf30-kept", "yes"));
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Γλώσσα επεξεργαστή: English", exact: true }).click();
    await page.getByRole("button", { name: "More", exact: true }).waitFor();
    assert((await frame.getAttribute("data-uxf30-kept")) === "yes", "the language change drew the preview frame again");
    // The keyed parts must each replace their own old copy: a second `.editor-taskbar` would be a dead orphan (UXF-30 review).
    assert((await page.locator(".editor-taskbar").count()) === 1, "one task bar after the language change");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Editor language: Greek", exact: true }).click();
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).waitFor();
    assert((await page.locator(".editor-taskbar").count()) === 1, "one task bar after the language change back");
  });

  await step(run, page, "UXF2 V3-5: English version off hides the site-text switch and the ΕΛ/EN pairs, and on again brings them back", async () => {
    await page.goto(`${baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    const sheet = await openSiteSettings(page);
    const identityCard = await openSettingsCard(sheet, "identity");
    const englishTick = identityCard.getByRole("checkbox", { name: /^Αγγλική έκδοση/ });
    const englishWasOn = await englishTick.isChecked();
    const textSwitch = page.getByRole("group", { name: "Γλώσσα κειμένων" });
    const fieldPairs = page.getByRole("toolbar", { name: "Γλώσσα πεδίου" });
    if (!englishWasOn) await englishTick.check();
    await fieldPairs.first().waitFor();
    await textSwitch.first().waitFor();
    await englishTick.uncheck();
    await waitUntil(async () => (await textSwitch.count()) === 0, "the site-text switch to go with English off");
    assert((await fieldPairs.count()) === 0, "a Greek-only site still draws ΕΛ/EN pairs under its fields");
    await englishTick.check();
    await textSwitch.first().waitFor();
    await fieldPairs.first().waitFor();
    if (!englishWasOn) {
      await englishTick.uncheck();
    }
    // Each tick made a new draft; let it save so the next page change raises no leave-page dialog.
    await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to save after the English check", SAVE_TIMEOUT_MS);
  });

  await step(run, page, "light/dark: the switch turns the dashboard dark, the editor follows, and its switch turns it light", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    assert((await shownScheme(page, ".cp-command-field")) === "light", "the dashboard does not start light (the system is light)");
    await switchTheme(page, ".cp-command-field", "dark");
    await page.goto(`${baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    const scheme = await shownScheme(page, ".editor-top");
    assert(scheme === "dark", `the editor does not keep the dark choice: ${scheme}`);
    // Under 1600 px the editor's theme switch is the «Σκούρο θέμα» item of «Περισσότερα».
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    const darkItem = page.getByRole("menuitemcheckbox", { name: "Σκούρο θέμα", exact: true });
    assert((await darkItem.getAttribute("aria-checked")) === "true", "the editor's «Σκούρο θέμα» is not ticked in dark");
    await darkItem.click();
    await waitUntil(async () => (await shownScheme(page, ".editor-top")) === "light", "the light scheme on the editor");
  });
}

/**
 * Widths where the task bar must still fit on one line: the narrowest desktop window (768 px) up to the width where the
 * three preference switches join the bar (1600 px), with the edges of each tier of `task-bar-widths.ts` and the common
 * laptops (the defect of 2026-10-14; UXF-13 review).
 */
const TASK_BAR_WIDTHS = [768, 900, 1024, 1200, 1280, 1440, 1600];
/** How many letters of the site's name stay readable before its «…». */
const READABLE_NAME_LETTERS = 16;
/** A bar under 1024 px with its badge and its longest publish label may squeeze the name to this many letters (the sums of `src/lib/test-fixtures/task-bar-sums.ts`). */
const SQUEEZED_NAME_LETTERS = 8;
/** The phone's name keeps at least this many letters (UXF-13 review). */
const PHONE_NAME_LETTERS = 8;
/** The task bar's own button of a name: the notice line has an «Αναίρεση» too. */
const taskBarButton = (page, name) => page.locator(".editor-taskbar").getByRole("button", { name, exact: true });

/**
 * Measures the task bar in the page: the page's sideways overflow, each shown part's box (in order), and what the
 * site's name and the publish button need to show in full. Runs in the browser.
 */
function measureTaskBar({ letters }) {
  // The bar itself, not its banner: since UXF2-B7-D the one `header.editor-top` holds the task bar, the toolbar row and
  // the notices stacked under each other, so its children are rows, not the bar's side-by-side parts.
  const bar = document.querySelector(".editor-taskbar");
  const heading = bar.querySelector("h1");
  const publish = bar.querySelector("[data-publish]");
  const parts = [...bar.children]
    .map((element) => ({ tag: element.tagName, label: element.getAttribute("aria-label") ?? element.textContent.trim().slice(0, 24), box: element.getBoundingClientRect() }))
    .filter((part) => part.tag !== "STYLE" && part.box.width > 0)
    .map((part) => ({ label: part.label, left: part.box.left, right: part.box.right }));
  // What the name needs: all of it, or its first letters and «…» when it is longer.
  const context = document.createElement("canvas").getContext("2d");
  context.font = getComputedStyle(heading).font;
  const text = heading.textContent.trim();
  const shortText = text.length > letters ? `${text.slice(0, letters)}…` : text;
  // The save status word that shows (the sentence from 1200 px, one short word below) and whether it is cut.
  const statusWordBox = (status) => {
    const word = status.querySelector('.editor-status-short[data-current="true"]');
    const sentence = status.querySelector(".editor-status-words");
    const shown = word && getComputedStyle(word.parentElement).display !== "none" ? word : sentence;
    const slot = status.getBoundingClientRect();
    const wordBox = shown.getBoundingClientRect();
    return { text: shown.textContent.trim(), cut: shown.scrollWidth > shown.clientWidth + 1, outside: wordBox.left < slot.left - 1 || wordBox.right > slot.right + 1 };
  };
  const box = (element) => element && { left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right, cut: element.scrollWidth > element.clientWidth + 1 };
  return {
    viewport: window.innerWidth,
    pageWidth: document.documentElement.scrollWidth,
    parts,
    status: statusWordBox(bar.querySelector(".editor-status")),
    heading: { ...box(heading), shown: heading.clientWidth, needed: Math.min(context.measureText(text).width, context.measureText(shortText).width), tooltip: heading.title, text },
    publish: box(publish),
  };
}

/** The bar's parts never overlap: each starts where the previous one ended or later. */
function overlappingParts(parts) {
  const problems = [];
  for (let index = 1; index < parts.length; index += 1) {
    const previous = parts[index - 1];
    const current = parts[index];
    if (current.left < previous.right - 0.5) problems.push(`«${previous.label}» runs into «${current.label}»`);
  }
  return problems;
}

/**
 * The page tabs' ▾ menu (RS-FIX-PAGE-MENU-CLIP): the strip of tabs scrolls sideways, which clips what hangs out of
 * it, so the menu opens on the window instead. Every item is whole, inside the window, the topmost element at its
 * centre and ready to be clicked (a trial click: nothing is run), the menu hangs from its button, and it keeps
 * hanging from it when the strip scrolls. The page menu's items: «Διπλότυπο σελίδας…», settings, delete, …
 */
/**
 * Opens the page tabs' ▾ menu and checks it (see above). `stripScrolls`: the tabs are wider than the window (a
 * phone), so the strip must scroll: the menu follows its button while it does, and closes once the button has
 * scrolled out of sight. `touch`: the context is a touch phone, so `pointer: coarse` must match and every row is
 * at least 44 px high (without the assertion, a context that stopped matching would skip the row check unseen).
 */
async function assertPageMenuShows(page, at, { stripScrolls, touch = false }) {
  if (touch) assert(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), `${at}: the touch context does not report a coarse pointer`);
  // UXF-31: «+ Νέα σελίδα» is pinned, whole inside the window, however many pages there are (the rest go into «Περισσότερες σελίδες»).
  const addPageBox = await page.getByRole("button", { name: "+ Νέα σελίδα", exact: true }).boundingBox();
  assert(addPageBox && addPageBox.x >= 0 && addPageBox.x + addPageBox.width <= page.viewportSize().width, `${at}: «+ Νέα σελίδα» is not whole inside the window: ${JSON.stringify(addPageBox)}`);
  const trigger = page.getByRole("button", { name: /^Ενέργειες σελίδας:/ });
  await trigger.click();
  const menu = page.locator("ul[role=menu]:not([hidden])");
  await menu.waitFor();
  const items = menu.getByRole("menuitem");
  const count = await items.count();
  assert(count > 0, `${at}: the page menu has no items`);
  const problems = await menu.evaluate((list) => {
    const found = [];
    const minRow = matchMedia("(pointer: coarse)").matches ? 44 : 0;
    const box = list.getBoundingClientRect();
    if (box.top < -1 || box.bottom > window.innerHeight + 1 || box.left < -1 || box.right > window.innerWidth + 1) found.push(`the menu is outside the window: ${JSON.stringify(box)}`);
    if (list.scrollHeight > list.clientHeight + 1) found.push(`the menu scrolls inside (${list.scrollHeight} > ${list.clientHeight})`);
    for (const item of list.querySelectorAll("[role=menuitem]")) {
      const rect = item.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const inside = rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth;
      const topmost = document.elementFromPoint(x, y);
      if (!inside || !topmost || !item.contains(topmost)) found.push(`«${item.textContent.trim()}» is cut or covered (${Math.round(rect.top)}–${Math.round(rect.bottom)})`);
      if (rect.height < minRow - 0.5) found.push(`«${item.textContent.trim()}» is ${Math.round(rect.height)} px high on a touch screen (at least ${minRow})`);
    }
    return found;
  });
  assert(problems.length === 0, `${at}: ${problems.join("; ")}`);
  for (let index = 0; index < count; index++) {
    // A disabled item (aria-disabled) is shown but cannot be clicked: only its place is checked, above.
    if ((await items.nth(index).getAttribute("aria-disabled")) === "true") continue;
    await items.nth(index).click({ trial: true });
  }
  await assertMenuHangsFrom(page, trigger, menu, at);

  // A resize while it is open: the window gets shorter and taller again, the menu stays with its button.
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: size.height - 80 });
  await afterFrames(page);
  await assertMenuHangsFrom(page, trigger, menu, `${at}, after the window got shorter`);
  await page.setViewportSize(size);
  await afterFrames(page);
  await assertMenuHangsFrom(page, trigger, menu, `${at}, after the window got taller`);

  // The strip scrolls when its tabs are wider than the window: the menu follows the button.
  const scrolled = await page.evaluate(() => {
    const strip = document.querySelector(".page-tabs-scroll");
    if (!strip || strip.scrollWidth <= strip.clientWidth) return false;
    strip.scrollLeft += 40;
    return true;
  });
  assert(scrolled || !stripScrolls, `${at}: the page tabs do not scroll sideways, so the follow check cannot run`);
  if (scrolled) {
    await afterFrames(page);
    await assertMenuHangsFrom(page, trigger, menu, `${at}, after the tabs scrolled`);
    // All the way along: once the button is out of the strip's visible part the menu closes.
    const buttonLeft = await page.evaluate(() => {
      const strip = document.querySelector(".page-tabs-scroll");
      const button = document.querySelector(".page-tab-menu");
      strip.scrollLeft = strip.scrollLeft < strip.scrollWidth / 2 ? strip.scrollWidth : 0;
      const stripBox = strip.getBoundingClientRect();
      const buttonBox = button.getBoundingClientRect();
      return buttonBox.right <= stripBox.left || buttonBox.left >= stripBox.right;
    });
    await afterFrames(page);
    assert(buttonLeft || !stripScrolls, `${at}: the button did not scroll out of the strip's visible part`);
    if (buttonLeft) {
      await menu.waitFor({ state: "hidden" });
      return;
    }
  }
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
}

/** The open menu starts within a few pixels under (or ends just above) its button. */
async function assertMenuHangsFrom(page, trigger, menu, at) {
  const buttonBox = await trigger.boundingBox();
  const menuBox = await menu.boundingBox();
  assert(buttonBox && menuBox, `${at}: no boxes to compare`);
  const below = menuBox.y - (buttonBox.y + buttonBox.height);
  const above = buttonBox.y - (menuBox.y + menuBox.height);
  assert((below >= -1 && below <= 12) || (above >= -1 && above <= 12), `${at}: the menu is not attached to its button (below ${Math.round(below)}, above ${Math.round(above)})`);
}

/** Two animation frames: what the page does on a scroll or a resize has happened and been drawn. */
async function afterFrames(page) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function pageTabsMenuSteps(run, page, siteA) {
  await step(run, page, "page tabs: the ⋯ menu shows every item, whole and clickable, at desktop, tablet and phone widths", async () => {
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    try {
      for (const [name, size] of [["desktop", DESKTOP], ["tablet", TABLET], ["phone", PHONE]]) {
        await page.setViewportSize(size);
        await assertPageMenuShows(page, `${name} (${size.width} px)`, { stripScrolls: false });
      }
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });
}

/**
 * UXF-31: a site with 12 pages. «+ Νέα σελίδα» is whole inside the window and the strip, the strip does not scroll
 * sideways, the open page is whole (its tab and its ▾, or the select a too narrow strip draws), and
 * «Περισσότερες σελίδες (n)», when drawn, opens a menu whose items are all whole; choosing its last page makes that page current.
 * V3-2: the rows are radios; the open page may be one of them, checked, so (n) counts the unchecked rows.
 */
async function pageStripManyPagesSteps(run, page, siteA) {
  const WIDTHS = [768, 1024, 1280, 1440];
  await step(run, page, "page tabs: with 12 pages «+ Νέα σελίδα» and the open page stay whole at 768, 1024, 1280 and 1440 px; «Περισσότερες σελίδες» lists the rest", async () => {
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    let count = (await readDraft(page, siteA.slug)).base.pages.length;
    while (count < 12) {
      count += 1;
      await page.getByRole("button", { name: "+ Νέα σελίδα", exact: true }).click();
      const dialog = openDialog(page);
      await dialog.getByLabel("Τίτλος σελίδας").fill(`Δοκιμή σελίδας ${count}`);
      await dialog.getByRole("button", { name: "Δημιουργία", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }
    try {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: DESKTOP.height });
        await afterFrames(page);
        const at = `12 pages at ${width} px`;
        const strip = await page.evaluate(measurePageStrip);
        assert(strip.add && strip.add.left >= 0 && strip.add.right <= strip.window && strip.add.right <= strip.nav.right + 1, `${at}: «+ Νέα σελίδα» is not whole: ${JSON.stringify(strip.add)}`);
        assert(!strip.scrolls, `${at}: the strip of tabs scrolls sideways (${strip.scrollWidth} > ${strip.clientWidth})`);
        assert(strip.active, `${at}: the open page is neither a tab with aria-current nor the select`);
        assert(strip.active.left >= strip.scrollBox.left - 1 && strip.active.right <= strip.scrollBox.right + 1, `${at}: the open page's control is cut: ${JSON.stringify(strip.active)}`);
        if (!strip.more) continue;
        await page.getByRole("button", { name: /^Περισσότερες σελίδες/ }).click();
        const menu = page.locator("ul[role=menu]:not([hidden])");
        await menu.waitFor();
        const problems = await menu.evaluate((list) => {
          const found = [];
          for (const item of list.querySelectorAll("[role=menuitemradio]")) {
            const rect = item.getBoundingClientRect();
            const topmost = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            const inside = rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth;
            if (!inside || !topmost || !item.contains(topmost)) found.push(`«${item.textContent.trim()}» is cut or covered`);
          }
          return found;
        });
        assert(problems.length === 0, `${at}: ${problems.join("; ")}`);
        const checked = menu.locator('[role=menuitemradio][aria-checked="true"]');
        assert((await checked.count()) <= 1, `${at}: ${await checked.count()} rows of «Περισσότερες σελίδες» are checked`);
        if (await checked.count()) {
          // A checked row draws «✓» before its title (RS-UI-E10).
          const checkedName = (await checked.innerText()).replace(/^✓\s*/, "").trim();
          assert(checkedName === strip.activeName, `${at}: the checked row «${checkedName}» is not the open page «${strip.activeName}»`);
        }
        const items = menu.locator('[role=menuitemradio][aria-checked="false"]');
        assert((await items.count()) === strip.more.count, `${at}: the menu lists ${await items.count()} pages, its button says ${strip.more.count}`);
        const lastName = (await items.last().innerText()).trim();
        await items.last().click();
        await afterFrames(page);
        const after = await page.evaluate(measurePageStrip);
        assert(after.activeName === lastName, `${at}: after choosing «${lastName}» the open page is «${after.activeName}»`);
        assert(!after.scrolls && after.add && after.add.right <= after.window, `${at}: after choosing «${lastName}» the strip scrolls or «+ Νέα σελίδα» is cut`);
      }
    } finally {
      await page.setViewportSize(DESKTOP);
    }
    await choosePageTab(page, "home", "Αρχική");
    // The added pages must be on disk before the next step loads the page again: a save still pending makes the
    // editor ask «leave the page?», and that question aborts the next page.goto.
    await waitUntil(async () => (await readDraft(page, siteA.slug)).base.pages.length >= 12, "the 12 pages saved", SAVE_TIMEOUT_MS);
    await waitUntil(async () => /^Αποθηκεύτηκε/.test(await page.locator(".editor-status").innerText()), "status «Αποθηκεύτηκε»", SAVE_TIMEOUT_MS);
  });
}

/** In the page: the boxes of the page strip's parts (`null` for a part that is not drawn). */
function measurePageStrip() {
  const box = (element) => {
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  };
  const nav = document.querySelector("nav.page-tabs");
  const scroll = nav.querySelector(".page-tabs-scroll");
  const select = nav.querySelector(".page-select");
  const tab = nav.querySelector(".page-tab[aria-current=page]");
  const more = nav.querySelector(".page-tab-more");
  const active = tab ?? select;
  return {
    window: window.innerWidth,
    nav: box(nav),
    scrollBox: box(scroll) ?? box(select) ?? box(nav),
    scrolls: scroll ? scroll.scrollWidth > scroll.clientWidth + 1 : false,
    scrollWidth: scroll?.scrollWidth ?? 0,
    clientWidth: scroll?.clientWidth ?? 0,
    add: box(nav.querySelector(".page-tab-add")),
    active: box(active),
    activeName: tab ? tab.textContent.trim() : select ? select.selectedOptions[0]?.textContent.trim() : null,
    more: more ? { count: Number(/\((\d+)\)/.exec(more.textContent)?.[1] ?? 0) } : null,
  };
}

/**
 * The task bar fits at a small laptop's width and a common one (light and dark use one layout): no sideways
 * scroll, no part over another, the publish button whole and on screen, the site's name readable with its full
 * text as a tooltip. Under 1600 px the «Γλώσσα επεξεργαστή» and theme switches live in «Περισσότερα», and under 1200 px
 * «Κείμενα» too.
 */
async function taskBarFitSteps(run, page, siteA) {
  await step(run, page, "task bar: fits at 768, 900, 1024, 1200, 1280, 1440 and 1600 px, nothing overlaps or is cut, the status word whole, switches in «Περισσότερα» below 1600 px (the site-text one only below 1200 px)", async () => {
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    try {
      for (const width of TASK_BAR_WIDTHS) {
        await page.setViewportSize({ width, height: DESKTOP.height });
        const letters = width < 1024 ? SQUEEZED_NAME_LETTERS : READABLE_NAME_LETTERS;
        const sizes = await page.evaluate(measureTaskBar, { letters });
        const at = `at ${width} px`;
        assert(sizes.pageWidth <= sizes.viewport, `${at} the page scrolls sideways (${sizes.pageWidth} > ${sizes.viewport})`);
        const overlaps = overlappingParts(sizes.parts);
        assert(overlaps.length === 0, `${at} ${overlaps.join("; ")}`);
        const { publish, heading } = sizes;
        assert(publish && publish.left >= 0 && publish.right <= sizes.viewport, `${at} the publish button is off screen: ${JSON.stringify(publish)}`);
        assert(!publish.cut, `${at} the publish button's label is cut`);
        assert(heading.left >= 0 && heading.right <= sizes.viewport, `${at} the site's name is off screen`);
        assert(heading.shown + 1 >= heading.needed, `${at} the site's name shows ${heading.shown} px, needs ${Math.ceil(heading.needed)} px`);
        assert(heading.tooltip === heading.text, `${at} the site's name has no full tooltip: «${heading.tooltip}»`);
        assert(sizes.status.text.length > 0 && !sizes.status.cut && !sizes.status.outside, `${at} the save status «${sizes.status.text}» is empty, cut or outside its slot`);
        // The undo and redo icons are named, with a tooltip, at every width.
        for (const name of ["Αναίρεση", "Επανάληψη"]) await taskBarButton(page, name).waitFor();
        // The site-text switch is visible at every width (UXF-30 review): on the bar from 1200 px, in the toolbar row below
        // (the pills are among the measured parts above, so they overlap nothing); exactly one of the two is shown.
        const textsOnBar = width >= 1200;
        const textSwitch = page.getByRole("group", { name: "Γλώσσα κειμένων" });
        assert((await textSwitch.count()) === 1, `${at} the site-text switch is not shown exactly once`);
        const home = page.locator(textsOnBar ? ".editor-taskbar" : ".editor-toolbar").getByRole("group", { name: "Γλώσσα κειμένων" });
        assert(await home.isVisible(), `${at} the site-text switch is missing from the ${textsOnBar ? "task bar" : "toolbar row"}`);
        assert((await home.getByRole("button", { name: "EN — Αγγλικά", exact: true }).getAttribute("aria-pressed")) !== null, `${at} the site-text pills do not say which one is pressed`);
        if (width >= 1600) continue;
        await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
        await page.getByRole("menuitemradio", { name: "Γλώσσα επεξεργαστή: English", exact: true }).waitFor();
        assert((await page.getByRole("menuitemradio", { name: /^Κείμενα:/ }).count()) === 0, `${at} «Περισσότερα» still lists the site-text switch`);
        await page.getByRole("menuitemcheckbox", { name: "Σκούρο θέμα", exact: true }).waitFor();
        await page.keyboard.press("Escape");
      }
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });
}

// --- RS-UX-FIX-08: names and small layouts ---------------------------------------------------------------------

/** The most the phone's task bar and toolbar may take together (UX-028; UXF-30: under 600 px the toolbar has two lines, 34 px each with a mouse, so about 150 px). */
const PHONE_CHROME_MAX_HEIGHT = 160;
// A touch phone has 44 px controls (finger size, WCAG 2.5.5): two task bar rows and two toolbar lines take about 190 px; the bars do not stick there.
const TOUCH_PHONE_CHROME_MAX_HEIGHT = 200;
/** The page select on the strip's own line (UXF-30): the open page's name must read. */
const PHONE_PAGE_SELECT_MIN_WIDTH = 200;

/** The task bar's and the toolbar's heights now, and where the toolbar's parts sit. */
function measurePhoneChrome() {
  const box = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
  const taskBar = box(".editor-taskbar");
  const toolbar = box(".editor-toolbar");
  const tabs = box(".editor-toolbar .page-tabs");
  const tools = box(".editor-toolbar-tools");
  return {
    taskBar: taskBar?.height ?? 0,
    toolbar: toolbar?.height ?? 0,
    tabsTop: tabs?.top ?? null,
    tabsBottom: tabs?.bottom ?? null,
    toolsTop: tools?.top ?? null,
    toolsBottom: tools?.bottom ?? null,
    pageWidth: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    // Every shown control of both bars, and the save word itself: each must lie inside the screen.
    parts: [...document.querySelectorAll('.editor-taskbar > *, .editor-toolbar .page-tabs, .editor-toolbar .page-tabs > *, .editor-toolbar-tools > *, .editor-status-short[data-current="true"]')]
      .map((element) => ({ name: element.className.toString().split(" ")[0] || element.tagName, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.height > 0)
      .map(({ name, box }) => ({ name, left: box.left, right: box.right })),
  };
}

/** At a phone's width: task bar plus toolbar within the ceiling, the page strip on its own toolbar line (select at least 200 px), the tools on the next, one device button, a short save word, no sideways scroll. */
async function assertPhoneChrome(page, where, maxHeight = PHONE_CHROME_MAX_HEIGHT) {
  await page.locator(".editor-toolbar .page-tab, .editor-toolbar .page-select").first().waitFor();
  const sizes = await page.evaluate(measurePhoneChrome);
  const total = sizes.taskBar + sizes.toolbar;
  assert(sizes.taskBar > 0 && sizes.toolbar > 0, `${where}: the task bar or the toolbar was not measured`);
  assert(total <= maxHeight, `${where}: the task bar (${sizes.taskBar} px) and the toolbar (${sizes.toolbar} px) take ${total} px, over ${maxHeight}`);
  assert(sizes.toolsTop >= sizes.tabsBottom - 1, `${where}: the tools are not on a line below the page strip (strip ${Math.round(sizes.tabsTop)}–${Math.round(sizes.tabsBottom)}, tools from ${Math.round(sizes.toolsTop)})`);
  assert(sizes.pageWidth <= sizes.viewport, `${where}: the page scrolls sideways (${sizes.pageWidth} > ${sizes.viewport})`);
  const outside = sizes.parts.filter((part) => part.left < 0 || part.right > sizes.viewport);
  assert(outside.length === 0, `${where}: outside the ${sizes.viewport} px screen: ${outside.map((part) => `${part.name} ${Math.round(part.left)}–${Math.round(part.right)}`).join(", ")}`);
  assert(!(await deviceSwitch(page).isVisible()), `${where}: the three-button device group is still shown`);
  const cycle = page.locator("[data-device-cycle]");
  assert(await cycle.isVisible(), `${where}: no device button`);
  // UXF-30 re-review: the device button is an icon on a phone (its name and tooltip stay), so the page strip keeps its width beside the ΕΛ / EN pills.
  const cycleBox = await cycle.boundingBox();
  assert(cycleBox && cycleBox.width <= 48, `${where}: the device button is ${Math.round(cycleBox?.width ?? 0)} px wide, it should be an icon only`);
  assert(((await cycle.getAttribute("aria-label")) ?? "").startsWith("Προβολή: ") && Boolean(await cycle.getAttribute("title")), `${where}: the device button lost its name or its tooltip`);
  // UXF-30 re-review 2: the strip has a line of its own, so the phone's page select keeps its width and the open page's name reads.
  const selectBox = await page.locator(".editor-toolbar .page-select").boundingBox();
  assert(selectBox && selectBox.width >= PHONE_PAGE_SELECT_MIN_WIDTH, `${where}: the page select is ${Math.round(selectBox?.width ?? 0)} px wide, needs ${PHONE_PAGE_SELECT_MIN_WIDTH}`);
  const status = page.locator('.editor-status-short[data-current="true"]');
  assert(await status.isVisible(), `${where}: the save status has no short word`);
  assert((await status.innerText()).trim().length > 0, `${where}: the save status word is empty`);
  const whole = await status.evaluate((word) => ({ scroll: word.scrollWidth, client: word.clientWidth }));
  assert(whole.scroll <= whole.client, `${where}: the save status word is cut (${whole.scroll} > ${whole.client} px)`);
  // The slot is as wide as the widest word of its states (a stack in one cell), so none is cut when the state changes.
  const stack = await page.evaluate(() => {
    const words = [...document.querySelectorAll(".editor-status-short")].filter((word) => getComputedStyle(word).display !== "none");
    const slot = document.querySelector(".editor-status-shorts").getBoundingClientRect().width;
    return { slot, widest: Math.max(...words.map((word) => word.scrollWidth)), count: words.length };
  });
  assert(stack.count > 1 && stack.slot + 1 >= stack.widest, `${where}: the status slot (${Math.round(stack.slot)} px) is narrower than its widest word (${stack.widest} px)`);
  // The site's name keeps its first letters (UXF-13 review).
  const bar = await page.evaluate(measureTaskBar, { letters: PHONE_NAME_LETTERS });
  assert(bar.heading.shown + 1 >= bar.heading.needed, `${where}: the site's name shows ${bar.heading.shown} px, needs ${Math.ceil(bar.heading.needed)} px for ${PHONE_NAME_LETTERS} letters`);
  // Row 2 never wraps onto a third row: ↶ ↷ «Περισσότερα», the badge and the publish button share one line.
  const rowTops = await page.evaluate(() => [...document.querySelectorAll(".editor-taskbar > *")].filter((part) => part.getBoundingClientRect().height > 0).map((part) => Math.round(part.getBoundingClientRect().top)).sort((one, other) => one - other));
  const rowCount = rowTops.reduce((rows, top, index) => (index > 0 && top - rowTops[index - 1] > 16 ? rows + 1 : rows), 1);
  assert(rowCount <= 2, `${where}: the task bar has more than two rows (tops ${rowTops.join(", ")})`);
}

/** UX-032: a dashboard with no site has the two start buttons and «Βοήθεια» in its box, and no practice start (RS-NO-PRACTICE). */
async function emptyDashboardSteps(run, page) {
  await step(run, page, "empty dashboard: the box offers «Νέος πελάτης…», «Από αρχείο…», «Κενό αρχείο γρήγορης έναρξης…» and «Βοήθεια» and no practice start; the first opens the client sheet", async () => {
    await page.goto(`${run.config.baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    // The run's own sites folder starts empty (E2E_SITES_DIR, and the earlier run's sites are trashed): a site here is a setup error.
    const box = page.locator(".cp-empty");
    assert((await box.count()) === 1, "the dashboard is not empty: run the e2e against an editor whose sites folder holds no site");
    // UXF2-B12-E (B1-04): the blank file for the doctor is the fourth start.
    for (const name of ["Νέος πελάτης…", "Από αρχείο…", "Κενό αρχείο γρήγορης έναρξης…", "Βοήθεια…"]) await box.getByRole("button", { name, exact: true }).waitFor();
    assert((await box.locator('[data-start-button="practice"]').count()) === 0, "the empty dashboard still offers a practice start");
    // UXF-26: the sentence names the button the box has, and day one has no «Κάδος (0)».
    await box.getByText("Ξεκινήστε με «Νέος πελάτης…».").waitFor();
    assert((await page.getByRole("heading", { name: /^Κάδος/ }).count()) === 0, "an empty trash is drawn on day one");
    await box.getByRole("button", { name: "Νέος πελάτης…", exact: true }).click();
    await openDialog(page).getByRole("textbox", { name: "Όνομα ιατρού Υποχρεωτικό", exact: true }).waitFor();
    await closeTop(page);
  });
}

/**
 * UXF-26: the site list comes first (a phone shows a row without scrolling past the standing cards), «Βοήθεια» tells the
 * route, the skip link and the landmarks are there. Read-only: nothing is created or changed.
 */
async function dashboardFirstStartSteps(run, page) {
  await step(run, page, "dashboard (UXF-26): at 390x844 the first site row is above the fold and no standing card stands between the header and the list", async () => {
    await page.setViewportSize(PHONE);
    try {
      await page.goto(`${run.config.baseUrl}/restoria`);
      await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
      const firstRow = page.locator(".cp-site-list > li").first();
      await firstRow.waitFor();
      const box = await firstRow.boundingBox();
      // A message box above the list (the low-disk warning, which a CI runner with under 20 GB free shows, or a notice) is
      // not a standing card: its height and margin are taken off, so the line measures the header and the filter row only.
      const messageSpace = await page.evaluate(() =>
        [...document.querySelectorAll("main .cp-notice")].reduce((total, notice) => {
          const marginBottom = Number.parseFloat(getComputedStyle(notice).marginBottom) || 0;
          return total + notice.getBoundingClientRect().height + marginBottom;
        }, 0),
      );
      const rowTop = box ? box.y - messageSpace : Number.NaN;
      const messageNote = messageSpace > 0 ? ` after ${Math.round(messageSpace)} px of messages above the list are taken off` : "";
      assert(box && rowTop < PHONE_FIRST_ROW_MAX_Y, `the first site row starts at ${box ? Math.round(rowTop) : "?"} px${messageNote}, not under ${PHONE_FIRST_ROW_MAX_Y} px (UXF2-B12-E, B1-11)`);
      const cardsBeforeList = await page.evaluate(() => {
        const list = document.querySelector(".cp-site-list");
        const cards = [...document.querySelectorAll(".cp-attention, .cp-board, .cp-domains")];
        return cards.filter((card) => card.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).length;
      });
      assert(cardsBeforeList === 0, `${cardsBeforeList} standing cards come before the site list`);
      // Nothing is wider than the phone, a row's hidden «⋯» tooltip with the site's name included (RS-UI-E03).
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      assert(pageWidth <= PHONE.width, `the phone's dashboard is ${pageWidth} px wide, not ${PHONE.width} px: it pans sideways`);
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });

  await step(run, page, "dashboard (UXF-26): Tab's first stop is «Μετάβαση στο περιεχόμενο» (it moves the focus to the main); banner, toolbar nav and main exist; «Περισσότερα» → «Βοήθεια» names the route, Esc closes it", async () => {
    await page.goto(`${run.config.baseUrl}/restoria`);
    await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Μετάβαση στο περιεχόμενο", exact: true });
    await waitUntil(() => skip.evaluate((link) => link === document.activeElement), "the skip link to take the first Tab");
    await page.keyboard.press("Enter");
    await waitUntil(() => page.evaluate(() => document.activeElement?.id === "cp-content"), "the focus on the main after the skip link");
    assert((await page.getByRole("banner").count()) === 1, "the dashboard has no single banner");
    assert((await page.getByRole("navigation", { name: "Εντολές", exact: true }).count()) === 1, "the toolbar is not a nav named «Εντολές»");
    assert((await page.getByRole("main").count()) === 1, "the dashboard has no single main");
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitem", { name: "Βοήθεια…", exact: true }).click();
    const help = openDialog(page);
    await help.getByText("Πελάτης → Ιστότοπος → Δημοσίευση → Παράδοση", { exact: true }).waitFor();
    await help.locator(".kit-keycaps", { hasText: "Ctrl" }).waitFor();
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "«Βοήθεια» to close on Esc");
  });

  await step(run, page, "clients page (UXF-26): the skip link, a banner, the toolbar nav and the main are there", async () => {
    await page.goto(`${run.config.baseUrl}/restoria/clients`);
    await page.getByRole("link", { name: "Μετάβαση στο περιεχόμενο", exact: true }).waitFor({ state: "attached" });
    assert((await page.getByRole("banner").count()) === 1, "«Πελάτες» has no single banner");
    assert((await page.getByRole("navigation", { name: "Εντολές", exact: true }).count()) === 1, "«Πελάτες» has no toolbar nav");
    assert((await page.getByRole("main").count()) === 1, "«Πελάτες» has no single main");
  });
}

/** One name per thing and small layouts, in the editor of `siteA` (RS-UX-FIX-08: UX-027, UX-028, UX-030, UX-038). */
async function smallLayoutSteps(run, page, siteA) {
  await step(run, page, "site settings: «Ρυθμίσεις ιστότοπου» opens on «Ιατρείο»; «Ανακοίνωση» comes after the look and the libraries", async () => {
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    const sheet = await openSiteSettings(page);
    const cards = await sheet.locator("[data-settings-card]").evaluateAll((nodes) => nodes.map((node) => node.dataset.settingsCard));
    assert(cards[0] === "practice", `the sheet's first card is «${cards[0]}»`);
    assert((await sheet.locator("[data-settings-card] h3").first().innerText()).trim() === "Ιατρείο", "the first card is not named «Ιατρείο»");
    assert(cards.indexOf("announcement") > cards.indexOf("blocks"), `«Ανακοίνωση» is at ${cards.indexOf("announcement")}, before «Κοινές ενότητες»`);
    assert(cards.indexOf("contact") < cards.indexOf("identity"), "«Επικοινωνία & ωράριο» does not come before «Ταυτότητα»");
    await closeTop(page);
  });

  await step(run, page, "site settings (UXF-35): a bilingual box costs one Tab stop: Tab from the box lands on the pressed ΕΛ/EN button, the next Tab leaves the pair, ← → switch and the box's `lang` follows", async () => {
    const sheet = await openSiteSettings(page);
    const card = await openSettingsCard(sheet, "practice");
    const field = card.locator(".field:has(.locale-tabs)").first();
    const box = field.locator(".field-input").first();
    const pair = field.locator(".locale-tabs");
    const inPair = () => pair.evaluate((group) => group.contains(document.activeElement));
    assert((await box.getAttribute("lang")) === "el", "the Greek box carries no lang=el");
    assert((await pair.locator("button[tabindex='0']").count()) === 1, "the ΕΛ/EN pair has not exactly one tabbable button");
    await box.focus();
    await page.keyboard.press("Tab");
    await waitUntil(inPair, "the first Tab from the box to land on the ΕΛ/EN pair");
    assert((await page.evaluate(() => document.activeElement?.getAttribute("aria-pressed"))) === "true", "the Tab stop of the pair is not the pressed language");
    await page.keyboard.press("ArrowRight");
    await waitUntil(async () => (await box.getAttribute("lang")) === "en", "→ to show the English text (lang=en on the box)");
    assert(await inPair(), "the focus left the pair on →");
    await page.keyboard.press("ArrowLeft");
    await waitUntil(async () => (await box.getAttribute("lang")) === "el", "← to show the Greek text again");
    await page.keyboard.press("Tab");
    await waitUntil(async () => !(await inPair()), "the second Tab to leave the pair (one stop, not two)");
    await closeTop(page);
  });

  await step(run, page, "site settings (UXF-14): at 1440 px the sheet is a panel beside the preview, which stays visible; one card is open at a time; no status chip beside the bar (AUD-09-c-008)", async () => {
    await page.setViewportSize(DESKTOP);
    const sheet = await openSiteSettings(page);
    const panel = await sheet.boundingBox();
    const preview = await page.locator(`iframe[title="${TEXT.previewTitle}"]`).boundingBox();
    assert(panel && preview, "the settings panel or the preview has no box");
    assert(panel.width <= 500, `the settings sheet is ${panel.width} px wide, not a 480 px panel`);
    assert(preview.width >= 400 && preview.x + preview.width <= panel.x + 2, `the preview (${JSON.stringify(preview)}) is hidden behind the panel (${JSON.stringify(panel)})`);
    assert((await page.locator("dialog[open]:modal").count()) === 0, "the settings panel is a modal dialog: the preview is inert");
    await openSettingsCard(sheet, "style");
    assert((await sheet.locator(".settings-card-body").count()) === 1, "more than one settings card body is in the page");
    assert((await sheet.locator('[data-settings-card="practice"] h3 button').getAttribute("aria-expanded")) === "false", "«Ιατρείο» stayed open when «Στυλ» opened");
    // AUD-09-c-008: beside the preview the bar shows the save state once; the chip stays for the modal sheet or a failure.
    assert((await sheet.locator(".settings-save-chip").count()) === 0, "the side sheet draws a save chip beside the bar");
    await closeTop(page);
  });

  await step(run, page, "Ctrl K: Esc empties a typed text first; with the box empty one Esc closes it", async () => {
    const search = openDialog(page).getByRole("combobox", { name: "Αναζήτηση εντολών" });
    await page.keyboard.press("Control+K");
    await search.waitFor();
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "one Esc to close an empty search");
    await page.keyboard.press("Control+K");
    await search.fill("νέα");
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await search.inputValue()) === "", "the first Esc to empty the typed text");
    assert((await page.locator("dialog[open]").count()) === 1, "the first Esc closed the search with a text typed");
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the second Esc to close the search");
  });

  await step(run, page, "Esc in an image picker closes only the picker; Ctrl K over «Ενότητες» closes at once", async () => {
    const sheet = await openSiteSettings(page);
    const opener = await revealPhotoOpener(sheet);
    await opener.click();
    const picker = sheet.locator('[role="dialog"][aria-label="Επιλογή φωτογραφίας"]');
    await picker.waitFor();
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await picker.count()) === 0, "the image picker to close on Esc");
    assert((await page.locator("dialog[open] [data-settings-card]").count()) > 0, "Esc in the image picker closed the whole sheet");
    assert(await opener.evaluate((button) => button === document.activeElement), "the keyboard did not go back to «Επιλογή φωτογραφίας…»");
    await closeTop(page);

    await openOutline(page);
    await page.keyboard.press("Control+K");
    await openDialog(page).getByRole("combobox", { name: "Αναζήτηση εντολών" }).waitFor();
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "one Esc to close the search opened over «Ενότητες»");
    assert((await outlineButton(page).getAttribute("aria-expanded")) === "true", "the first Esc closed «Ενότητες» as well");
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await outlineButton(page).getAttribute("aria-expanded")) !== "true", "the next Esc to close «Ενότητες»");
  });

  await step(run, page, "the photo picker offers «Ανέβασμα φωτογραφίας…» (UXF-05)", async () => {
    const sheet = await openSiteSettings(page);
    const opener = await revealPhotoOpener(sheet);
    await opener.click();
    const picker = sheet.locator('[role="dialog"][aria-label="Επιλογή φωτογραφίας"]');
    await picker.waitFor();
    await picker.getByRole("button", { name: "Ανέβασμα φωτογραφίας…" }).waitFor();
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await picker.count()) === 0, "the image picker to close on Esc");
    await closeTop(page);
  });

  await step(run, page, "a photo field crops its own photo: «Περικοπή / περιστροφή…» → «Αποθήκευση και χρήση» puts the new file in the field (UXF2-B4-F)", async () => {
    const sheet = await openSiteSettings(page);
    const opener = await revealPhotoOpener(sheet);
    const cropName = /^Περικοπή \/ περιστροφή: /;
    if ((await sheet.getByRole("button", { name: cropName }).count()) === 0) {
      // No field holds a photo the editor crops: choose the first JPG, PNG or WebP the library offers.
      await opener.click();
      const picker = sheet.locator('[role="dialog"][aria-label="Επιλογή φωτογραφίας"]');
      await picker.locator('.media-pick[title$=".jpg" i], .media-pick[title$=".jpeg" i], .media-pick[title$=".png" i], .media-pick[title$=".webp" i]').first().click();
    }
    // An inner `has` locator runs inside each field, so it is rooted at the page, not at the sheet.
    const field = sheet.locator("[data-label-path]").filter({ has: page.getByRole("button", { name: cropName }) }).first();
    const cropOpener = field.getByRole("button", { name: cropName });
    await cropOpener.waitFor();
    const pathBox = field.locator("input[data-path-box]");
    const before = await pathBox.inputValue();
    await cropOpener.click();
    const save = sheet.getByRole("button", { name: "Αποθήκευση και χρήση", exact: true });
    await save.waitFor();
    await waitUntil(async () => await save.isEnabled(), "the crop editor to load the photo");
    await save.click();
    await sheet.getByText("Η νέα εικόνα μπήκε στο πεδίο", { exact: false }).waitFor();
    await waitUntil(async () => (await pathBox.inputValue()) !== before, "the field to show the new file's path");
    assert((await sheet.getByRole("button", { name: "Αποθήκευση και χρήση" }).count()) === 0, "the crop editor stayed open after saving");
    await closeTop(page);
  });

  await step(run, page, "site settings: Ctrl+Z and Ctrl+Y act on a switch inside the sheet", async () => {
    const sheet = await openSiteSettings(page);
    const tick = (await openSettingsCard(sheet, "identity")).getByRole("checkbox", { name: LEGAL_TICK.el, exact: true });
    await tick.scrollIntoViewIfNeeded();
    const before = await tick.isChecked();
    await tick.setChecked(!before);
    await page.keyboard.press("Control+Z");
    await waitUntil(async () => (await tick.isChecked()) === before, "Ctrl+Z to undo the switch inside the sheet");
    await page.keyboard.press("Control+Y");
    await waitUntil(async () => (await tick.isChecked()) === !before, "Ctrl+Y to redo the switch inside the sheet");
    await page.keyboard.press("Control+Z");
    await waitUntil(async () => (await tick.isChecked()) === before, "Ctrl+Z to put the switch back");
    await closeTop(page);
  });

  await step(run, page, "site settings: after a colour is removed the keyboard is on the notice's «Αναίρεση»; Enter brings it back and the sheet stays open", async () => {
    const sheet = await openSiteSettings(page);
    const removals = (await openSettingsCard(sheet, "style")).getByRole("button", { name: /^Αφαίρεση χρώματος / });
    await removals.first().scrollIntoViewIfNeeded();
    const before = await removals.count();
    assert(before > 0, "the «Στυλ» card has no colour to remove");
    await removals.first().click();
    await waitUntil(async () => (await removals.count()) === before - 1, "the colour to go");
    // UXF-14: the full (modal) sheet draws the notice in its footer; beside the preview (the side panel) the editor's bar
    // draws it, so the «Αναίρεση» that takes the keyboard is in one of the two, never both.
    const undo = page.locator("dialog[open] .settings-notice, .editor-notice").getByRole("button", { name: "Αναίρεση", exact: true });
    await waitUntil(async () => (await undo.count()) === 1 || null, "one «Αναίρεση» for the removed colour");
    await waitUntil(async () => await undo.evaluate((button) => button === document.activeElement).catch(() => false), "the keyboard to be on the notice's «Αναίρεση»");
    await page.keyboard.press("Enter");
    await waitUntil(async () => (await removals.count()) === before, "Enter on «Αναίρεση» to bring the colour back");
    assert((await page.locator("dialog[open] [data-settings-card]").count()) > 0, "«Αναίρεση» closed the sheet");
    await closeTop(page);
  });

  await step(run, page, "«Ενότητες» stays 6 px under its button on a short phone screen after a scroll", async () => {
    try {
      // Since RS-UX-FIX-08 the phone's editor fills the window exactly (measured at 390x540: nothing scrolls), so the
      // step makes the page taller first: a spacer after the editor gives the document something to scroll, and the
      // step fails when the scroll did not move the button (REGRESSION2-06: it used to pass with nothing scrolling).
      await page.setViewportSize({ width: PHONE.width, height: 540 });
      await openOutline(page);
      await page.evaluate(() => {
        const spacer = document.createElement("div");
        spacer.setAttribute("data-e2e-scroll-spacer", "");
        spacer.style.cssText = "height: 2000px; pointer-events: none;";
        document.body.appendChild(spacer);
      });
      const anchorTop = () => page.evaluate(() => document.querySelector("[data-outline-button]")?.getBoundingClientRect().top ?? null);
      const topBefore = await anchorTop();
      await page.evaluate(() => window.scrollBy(0, 60));
      await waitUntil(async () => {
        const top = await anchorTop();
        return top !== null && topBefore !== null && top < topBefore - 20;
      }, "the page to scroll under the open popover (a step where nothing scrolls proves nothing)");
      await waitUntil(async () => {
        const gap = await page.evaluate(() => {
          const anchor = document.querySelector("[data-outline-button]")?.getBoundingClientRect();
          const popover = document.querySelector("[data-popover]")?.getBoundingClientRect();
          return anchor && popover ? popover.top - anchor.bottom : null;
        });
        return gap !== null && Math.abs(gap - 6) <= 2;
      }, "the popover to stay 6 px under «Ενότητες» after the page scrolled");
    } finally {
      await page.evaluate(() => document.querySelector("[data-e2e-scroll-spacer]")?.remove());
      await closeOutline(page);
      await page.setViewportSize(DESKTOP);
    }
  });

  // EDITOR2-03: under 900 px the frame's canvas toolbar sits at the top, above the settings sheet and clear of the
  // section's own toolbar (same layer); at 1280 px it stays at the bottom. A «Ελεύθερη διάταξη» is inserted first
  // at the top of the page, so its section starts at the top of the frame.
  let inserted = false;
  await step(run, page, "an «Ελεύθερη διάταξη» at the top of the page: its canvas toolbar is at the top above the sheet and clear of the section's toolbar at 390x844 and 768x1024, at the bottom at 1280", async () => {
    // A failing cleanup must not replace the step's real error (RES-CPE-04).
    let failure;
    try {
      await page.setViewportSize(DESKTOP);
      await insertSection(page, 1, "Ελεύθερη", /Ελεύθερη διάταξη/);
      inserted = true;
      const frame = previewFrame(page);
      await frame.locator(".canvas-toolbar").waitFor({ state: "attached" });
      const element = frame.locator(".freeform-section [data-el]").first();
      if ((await element.count()) > 0) await element.click({ force: true });
      const boxes = async () => {
        await frame.locator("body").evaluate(() => window.scrollTo(0, 0));
        const bar = await frame.locator(".canvas-toolbar").boundingBox();
        const sheet = await page.locator(".editor-inspector").boundingBox();
        const preview = await page.locator(`iframe[title="${TEXT.previewTitle}"]`).boundingBox();
        return { bar, sheet, preview };
      };
      for (const size of [PHONE, { width: 768, height: 1024 }]) {
        await page.setViewportSize(size);
        await waitUntil(async () => {
          const { bar, preview } = await boxes();
          return bar !== null && preview !== null && bar.y < preview.y + preview.height / 2;
        }, `the canvas toolbar to move to the top at ${size.width}x${size.height}`);
        const problemAt = async () => {
          const { bar, sheet } = await boxes();
          if (!sheet) return `no bottom sheet at ${size.width}x${size.height}`;
          if (bar.y + bar.height > sheet.y + 1) return `at ${size.width}x${size.height} the canvas toolbar ends at ${bar.y + bar.height}, under the sheet's top ${sheet.y}`;
          // The one check that guards the section toolbar's shift: it must be shown, never skipped.
          const own = await frame.locator(".editor-toolbar:not([hidden])").first().boundingBox({ timeout: 2000 });
          if (!own) return `at ${size.width}x${size.height} the section's toolbar is not shown`;
          const apart = bar.y + bar.height <= own.y + 1 || own.y + own.height <= bar.y + 1 || bar.x + bar.width <= own.x || own.x + own.width <= bar.x;
          return apart ? null : `at ${size.width}x${size.height} the canvas toolbar (${JSON.stringify(bar)}) covers the section's toolbar (${JSON.stringify(own)})`;
        };
        // After a resize both toolbars re-place themselves on later frames (the canvas bar wraps, then unwraps, as the
        // width settles), so one snapshot can catch them mid-move on a busy PC: the layout must settle clear, and the
        // last problem seen is the failure.
        let problem = await problemAt();
        if (problem) await waitUntil(async () => (problem = await problemAt()) === null, "the two toolbars to settle").catch(() => {});
        assert(problem === null, problem);
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await waitUntil(async () => {
        const { bar, preview } = await boxes();
        return bar !== null && preview !== null && bar.y > preview.y + preview.height / 2;
      }, "the canvas toolbar to be at the bottom at 1280 px");
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      try {
        await page.setViewportSize(DESKTOP);
        // RES-CPE-04: the inserted section does not stay in site A's saved home page for the steps after this one.
        if (inserted) {
          await openOutline(page);
          if (/Ελεύθερη διάταξη/.test((await outlineTexts(page))[0] ?? "")) {
            // The insert's own autosave lands first, so the save waited for below is the delete's.
            await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the insert to be saved", SAVE_TIMEOUT_MS);
            const beforeDelete = await revisionOf(page, siteA.slug);
            await rowMenu(page, 0, /^Διαγραφή ενότητας/);
            await waitForSave(page, siteA.slug, beforeDelete);
          }
          await closeOutline(page);
        }
      } catch (cleanupError) {
        if (!failure) throw cleanupError;
        console.error(cleanupError);
      }
    }
  });

  // EDITOR2-07: a press in the preview frame closes «Ενότητες» (the frame never gives the page a pointerdown); the
  // window blurring while the focus stays in the popover (another tab or window) does not.
  await step(run, page, "«Ενότητες» closes on a press in the preview frame and stays open when the window blurs with the focus inside it", async () => {
    try {
      await openOutline(page);
      // A press far from the popover (it is fixed under the toolbar), at the preview's bottom right.
      const preview = await page.locator(`iframe[title="${TEXT.previewTitle}"]`).boundingBox();
      await page.mouse.click(preview.x + preview.width - 24, preview.y + preview.height - 24);
      await waitUntil(async () => (await page.locator("[data-popover]").count()) === 0, "«Ενότητες» to close on a press in the preview");
      await openOutline(page);
      await outlineRows(page).first().focus();
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await page.waitForTimeout(300);
      assert((await page.locator("[data-popover]").count()) === 1, "a window blur with the focus in «Ενότητες» closed it");
    } finally {
      await closeOutline(page);
    }
  });

  await step(run, page, "«Περισσότερα» and Ctrl K: «Οδηγός παράδοσης…» opens the delivery guide; a site with no client record has no «Καρτέλα πελάτη»", async () => {
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    assert((await page.getByRole("menuitem", { name: "Καρτέλα πελάτη", exact: true }).count()) === 0, "a site with no record offers «Καρτέλα πελάτη»");
    await page.getByRole("menuitem", { name: "Οδηγός παράδοσης…", exact: true }).click();
    await openDialog(page).getByText("Οδηγός παράδοσης", { exact: true }).first().waitFor();
    await closeTop(page);
    await page.keyboard.press("Control+K");
    const palette = openDialog(page);
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("παράδοσης");
    await palette.getByRole("option", { name: /^Οδηγός παράδοσης…/ }).first().waitFor();
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("");
    await closeTop(page);
  });

  // RS-ONBOARD-01: with no publishing key and no publish, the check reads nothing it needs a key for: every such line
  // says «δεν διαβάστηκε», none passes, and the step does not tick.
  await step(run, page, "«Οδηγός παράδοσης…» → «Έλεγχος παράδοσης»: with no key every key-dependent line says it cannot be read, and the step stays open", async () => {
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitem", { name: "Οδηγός παράδοσης…", exact: true }).click();
    const dialog = openDialog(page);
    await dialog.getByRole("button", { name: /^Μετά τον τομέα/ }).click();
    await dialog.getByRole("button", { name: "Έλεγχος παράδοσης", exact: true }).click();
    const lines = dialog.locator("[data-verify-line]");
    await waitUntil(async () => (await lines.count()) === 17, "the 17 lines of «Έλεγχος παράδοσης»");
    for (const id of ["online", "seo", "notTest", "account", "members", "builds", "build", "domain", "workersDev", "https", "repo", "collaborators", "pages", "noindex", "canonical", "admin"]) {
      const state = await dialog.locator(`[data-verify-line="${id}"]`).getAttribute("data-verify-state");
      assert(state === "unreadable", `the line ${id} is «${state}» without a key, not «δεν διαβάστηκε»`);
    }
    assert((await dialog.locator('[data-verify-state="pass"]').count()) <= 1, "with no key and no publish only the local «missing» line may pass");
    assert((await dialog.locator(".cp-handover-done").filter({ hasText: "Έλεγχος παράδοσης" }).count()) === 0, "«Έλεγχος παράδοσης» ticked without a pass");
    await closeTop(page);
  });

  // RS-ONBOARD-05: «Δημοσίευση στο Google…» on a new site (no domain, no key): one Greek sentence names the first missing
  // precondition (the domain), no way on to the publish is offered, and the document keeps «Εκτός μηχανών αναζήτησης».
  await step(run, page, "«Οδηγός παράδοσης…» → «Δημοσίευση στο Google…»: with no domain it refuses and names the domain, and offers no way on", async () => {
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitem", { name: "Οδηγός παράδοσης…", exact: true }).click();
    const guide = openDialog(page);
    await guide.getByRole("button", { name: /^Μετά τον τομέα/ }).click();
    await guide.getByRole("button", { name: "Δημοσίευση στο Google…", exact: true }).click();
    const dialog = openDialog(page);
    const refusal = dialog.locator("[data-go-public-refused]");
    await refusal.waitFor();
    assert((await refusal.getAttribute("data-go-public-refused")) === "domain", "the first missing precondition of a new site is not the domain");
    const sentence = await refusal.innerText();
    assert(/ο τομέας δεν έχει συνδεθεί/.test(sentence), `the refusal does not name the domain: ${sentence}`);
    assert((await dialog.getByRole("button", { name: /^Συνέχεια στη/ }).count()) === 0, "a refused «Δημοσίευση στο Google…» offers a way on to the publish");
    // UXF3-M: a dialog the guide opened closes back to the guide, so Esc swaps one dialog for the other.
    await page.keyboard.press("Escape");
    await refusal.waitFor({ state: "detached" });
    await openDialog(page).getByText("Οδηγός παράδοσης", { exact: true }).first().waitFor();
    await closeTop(page);
  });

  // RS-ONBOARD-06: «Κατάλογοι» carries the office's facts to copy, read from the document (the example this site was made
  // from holds every one, so the step names none as missing); on an unpublished site «Προεπισκόπηση συνδέσμου» has no
  // «Έλεγχος προεπισκόπησης» button, asks nothing and is not ticked.
  await step(run, page, "«Οδηγός παράδοσης…» → «Αργότερα»: «Κατάλογοι» shows the office's facts to copy and names the missing ones; «Προεπισκόπηση συνδέσμου» is open with no check on an unpublished site", async () => {
    const draft = (await readDraft(page, siteA.slug)).base;
    const officeName = draft.identity.name.el.trim() || draft.practice.doctorName.el.trim();
    const facts = [
      ["Όνομα ιατρείου", officeName],
      ["Διεύθυνση", draft.contact.address.full.trim() || [draft.contact.address.street, draft.contact.address.area, `${draft.contact.address.zip} ${draft.contact.address.city}`].map((part) => part.trim()).filter(Boolean).join(", ")],
      ["Τηλέφωνο", draft.contact.phone.trim()],
      ["Ώρες λειτουργίας", draft.contact.hours.some((day) => day.open && day.ranges?.length > 0) ? "x" : ""],
      ["Ιστότοπος", (draft.identity.domain ?? "").trim()],
    ];
    const emptyFacts = facts.filter(([, value]) => value === "").map(([label]) => label);
    assert(officeName !== "", "the e2e site has no office name to put in the kit");
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    await page.getByRole("menuitem", { name: "Οδηγός παράδοσης…", exact: true }).click();
    const dialog = openDialog(page);
    await dialog.getByRole("button", { name: /^Αργότερα/ }).click();
    const listings = dialog.locator(".cp-handover-step").filter({ has: page.locator(".cp-handover-title", { hasText: /^Κατάλογοι$/ }) });
    await listings.waitFor();
    // UXF-21: the message and the rest of the text wait in the step's «Βήματα αναλυτικά» fold, closed unless the step is the next one.
    await listings.locator("details.cp-handover-more").evaluate((fold) => {
      fold.open = true;
    });
    await listings.getByText("Στοιχεία ιατρείου για τους καταλόγους", { exact: true }).waitFor();
    const kit = await listings.locator("#cp-handover-message-listings").inputValue();
    assert(kit.includes(`Όνομα ιατρείου: ${officeName}`), `the kit does not name the office «${officeName}»: ${kit}`);
    // The first sentence and the rest are two `.cp-handover-detail` spans: the note names the missing facts in the rest.
    const missing = (await listings.locator(".cp-handover-detail").allInnerTexts()).join(" ").match(/Λείπουν στο περιεχόμενο του ιστότοπου: ([^.]*)\./);
    assert(JSON.stringify(missing ? missing[1].split(", ") : []) === JSON.stringify(emptyFacts), `the step names «${missing?.[1] ?? "nothing"}» as missing, the document's empty facts are «${emptyFacts.join(", ")}»`);
    const preview = dialog.locator(".cp-handover-step").filter({ has: page.locator(".cp-handover-title", { hasText: /^Προεπισκόπηση συνδέσμου$/ }) });
    await preview.waitFor();
    assert((await dialog.getByRole("button", { name: "Έλεγχος προεπισκόπησης", exact: true }).count()) === 0, "an unpublished site offers «Έλεγχος προεπισκόπησης»");
    assert((await dialog.locator(".cp-handover-done").filter({ hasText: "Προεπισκόπηση συνδέσμου" }).count()) === 0, "«Προεπισκόπηση συνδέσμου» is ticked on an unpublished site");
    await closeTop(page);
  });

  await step(run, page, "phone width: the task bar and the toolbar together are within the ceiling, the page strip on its own toolbar line; the one device button goes through the three devices", async () => {
    try {
      await page.setViewportSize(PHONE);
      // A phone starts on the phone preview, so the device button goes to the desktop: reload at this width so the check sees that state.
      await page.reload();
      await waitForPreview(page);
      await assertPhoneChrome(page, "a phone-wide window");
      const cycle = page.locator("[data-device-cycle]");
      const names = [];
      for (let press = 0; press < 3; press++) {
        names.push(await cycle.getAttribute("aria-label"));
        await cycle.click();
      }
      assert(new Set(names).size === 3, `three presses showed ${JSON.stringify(names)}`);
      assert((await cycle.getAttribute("aria-label")) === names[0], "the fourth press did not come back to the first device");
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });

  // 1024 px shows the short status word, 1280 px the sentence: the bar must keep its shape across an autosave at both (UXF-13 review:
  // before the fix the sentence at 1280 px changed the bar's widths with every state).
  await step(run, page, "1024 and 1280 px: the save status shows a word, and the task bar keeps its width and its buttons' places across an autosave (UXF-13)", async () => {
    const barShape = () => page.evaluate(() => [...document.querySelectorAll(".editor-taskbar > *")].map((part) => Math.round(part.getBoundingClientRect().left) + ":" + Math.round(part.getBoundingClientRect().width)).join(" "));
    // The words of the status that are drawn: not hidden (a stacked short word of another state) and wider than a clipped one.
    const statusWord = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".editor-status-words, .editor-status-short")]
          .filter((word) => getComputedStyle(word).visibility === "visible" && getComputedStyle(word.parentElement).display !== "none" && word.getBoundingClientRect().width > 1)
          .map((word) => word.textContent)
          .join("")
          .trim(),
      );
    try {
      for (const width of [1024, 1280]) {
        const at = `at ${width} px`;
        await page.setViewportSize({ width, height: DESKTOP.height });
        await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean", SAVE_TIMEOUT_MS);
        assert((await statusWord()).length > 0, `the save status shows no word ${at}`);
        const calm = await barShape();
        await waitForPreview(page);
        const sheet = await openSiteSettings(page);
        const doctorField = sheet.locator('[data-label-path="practice.doctorName.el"] input').first();
        const doctor = await doctorField.inputValue();
        try {
          await doctorField.fill(`${doctor} `);
          await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) !== "clean", "the status to leave «clean»", SAVE_TIMEOUT_MS);
          assert((await statusWord()).length > 0, `the save status shows no word while it saves ${at}`);
          assert((await barShape()) === calm, `the task bar re-flowed when the draft became dirty ${at}`);
        } finally {
          await doctorField.fill(doctor);
          await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean again", SAVE_TIMEOUT_MS);
        }
        assert((await barShape()) === calm, `the task bar re-flowed across the autosave ${at}`);
        await closeTop(page);
      }
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });

  // The error state has the longest short word («Δεν αποθηκεύτηκε»): it must not be cut on a phone or at 1024 px (UXF-13 review).
  await step(run, page, "task bar: the status word «Δεν αποθηκεύτηκε» of a refused value is whole on a phone and at 1024 px", async () => {
    const statusBox = () => page.evaluate(measureTaskBar, { letters: PHONE_NAME_LETTERS }).then((sizes) => sizes.status);
    const sheet = await openSiteSettings(page);
    // UXF-14: the settings cards open closed, so open «Επικοινωνία» before its e-mail field.
    const emailField = await settingsFieldInput(sheet, "contact", "contact.email");
    const savedEmail = (await readDraft(page, siteA.slug)).base.contact.email;
    try {
      await emailField.fill("half@");
      await page.keyboard.press("Control+S");
      await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "error", "the status to say the e-mail is not saved", SAVE_TIMEOUT_MS);
      await closeTop(page);
      for (const viewport of [PHONE, { width: 1024, height: DESKTOP.height }]) {
        await page.setViewportSize(viewport);
        const status = await statusBox();
        assert(status.text === "Δεν αποθηκεύτηκε", `at ${viewport.width} px the status says «${status.text}»`);
        assert(!status.cut && !status.outside, `at ${viewport.width} px the status word «${status.text}» is cut or outside its slot`);
      }
      await page.setViewportSize(DESKTOP);
    } finally {
      await page.setViewportSize(DESKTOP);
      const restore = await openSiteSettings(page);
      await (await settingsFieldInput(restore, "contact", "contact.email")).fill(savedEmail ?? "");
      await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the draft to be clean after the e-mail is restored", SAVE_TIMEOUT_MS);
      await closeTop(page);
    }
  });

  await step(run, page, "phone width: «Περισσότερα» opens wholly inside the window (UXF-04); Tab from the page start lands on «Μετάβαση στο περιεχόμενο»", async () => {
    try {
      await page.setViewportSize(PHONE);
      await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
      const box = await openMenuBox(page);
      assert(box, "«Περισσότερα» did not open");
      assert(box.left >= 0 && box.right <= box.viewportWidth, `«Περισσότερα» runs past the phone window: ${JSON.stringify(box)}`);
      await page.keyboard.press("Escape");
      await page.evaluate(() => {
        // Move the Tab starting point to the page start (a bare blur() can leave it at the last button).
        document.body.tabIndex = -1;
        document.body.focus();
        document.body.removeAttribute("tabindex");
        window.scrollTo(0, 0);
      });
      await page.keyboard.press("Tab");
      await waitUntil(() => page.evaluate(() => document.activeElement?.textContent?.trim() === "Μετάβαση στο περιεχόμενο"), "the first Tab stop to be the skip link");
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });
}

// --- Desktop scenario ----------------------------------------------------------------------------------------

/**
 * The read-only part of the desktop run: dr-deigmatias opened as a linked site, its banner, the disabled Save and
 * the refused write probes. Returns its slug. Only called when the folder exists (`config.drkAvailable`).
 */
async function readOnlySteps(run, page) {
  const { baseUrl, drkPath } = run.config;
  let readOnlySlug;
  let frame;
  await step(run, page, "open dr-deigmatias read-only", async () => {
    const list = await api(page, "GET", "/restoria/api/sites");
    const wanted = resolve(drkPath).toLowerCase();
    const linked = list.json?.sites?.find((site) => site.link && resolve(site.link.path).toLowerCase() === wanted);
    if (linked) {
      readOnlySlug = linked.slug; // the operator's own link: used, never trashed
    } else {
      readOnlySlug = testSlug("drk", run.stamp);
      await page.goto(`${baseUrl}/restoria`);
      await startFromDashboardMenu(page, "Σύνδεση φακέλου…");
      await fillSiteForm(page, { path: drkPath, name: `E2E DRK ${run.stamp}`, slug: readOnlySlug });
      run.created.add(readOnlySlug);
      await openDialog(page).getByRole("button", { name: "Άνοιγμα", exact: true }).click();
      await page.waitForURL(`**/restoria/sites/${readOnlySlug}`, { timeout: 30_000 });
    }
    if (!page.url().endsWith(`/restoria/sites/${readOnlySlug}`)) await page.goto(`${baseUrl}/restoria/sites/${readOnlySlug}`);
    frame = await waitForPreview(page);
  });

  await step(run, page, "read-only: banner, Save disabled, the doctor's name in the preview", async () => {
    await visibleText(page, TEXT.readOnlyBanner);
    await page.getByRole("button", { name: "Περισσότερα", exact: true }).click();
    const save = page.getByRole("menuitem", { name: /^Αποθήκευση( |$)/ }).first();
    assert((await save.getAttribute("aria-disabled")) === "true", "«Αποθήκευση» is not disabled on a read-only site");
    await page.keyboard.press("Escape");
    const heading = (await frame.locator("h1").first().innerText()).trim();
    const draft = await readDraft(page, readOnlySlug);
    assert(heading.length > 0 && JSON.stringify(draft.base).includes(heading), `preview h1 «${heading}» is not the site's own`);
  });

  await step(run, page, "read-only: unparsable write probes are refused with 403", async () => {
    const draft = await readDraft(page, readOnlySlug);
    const put = await api(page, "PUT", `${draftPath(readOnlySlug)}?reason=manual`, {}, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 403 && put.json?.error === "read_only", `PUT {} answered ${put.status} ${JSON.stringify(put.json)}`);
    const media = await api(page, "POST", `/restoria/sites/${readOnlySlug}/api/media`, { files: [{ path: "../e2e-probe.png", dataUrl: "data:image/png;base64,AAAA" }] });
    assert(media.status === 403, `media probe answered ${media.status} ${JSON.stringify(media.json)}`);
  });
  return readOnlySlug;
}

/**
 * The helpers the step files of `scripts/e2e-steps/` receive (DRK1112), so a stream fills its file in without editing
 * this one: the step runner, the assertion, the editor's API, the waits and the panel helpers its steps use most.
 */
const STEP_HELPERS = Object.freeze({
  step,
  assert,
  api,
  waitUntil,
  waitForPreview,
  waitForSave,
  readDraft,
  openSiteSettings,
  openSettingsCard,
  closeTop,
  chooseRow,
  choosePageTab,
  inspector,
  showInInspector,
  testSlug,
  listClientRecords,
  openDialog,
  openDashboardSearch,
  openQuickstartPanel,
  openImportDialog,
});

async function desktopScenario(run, browser) {
  const context = await browser.newContext({ viewport: DESKTOP, locale: "el-GR" });
  const page = await context.newPage();
  await guardContext(run, context, page);
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  const { baseUrl, drkAvailable } = run.config;
  const marks = {
    name: `E2Ename${run.stamp.slice(-4)}`,
    inline: `E2Einline${run.stamp.slice(-4)}`,
    question: `Ερώτηση E2E ${run.stamp.slice(-4)};`,
    seo: `Συχνές ερωτήσεις — E2E ${run.stamp.slice(-4)}`,
  };
  const png = { name: `e2e-${run.stamp}.png`, stem: `e2e-${run.stamp}` };
  let siteA;
  let siteB;
  let siteC;
  let readOnlySlug = null;

  try {
    await interfaceLanguageSetupSteps(run, page);

    await step(run, page, "dashboard", async () => {
      await page.goto(`${baseUrl}/restoria`);
      await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    });

    await emptyDashboardSteps(run, page);

    await step(run, page, "create A from the doctor example", async () => {
      siteA = await createFromDashboard(run, page, "a");
      // The editor writes the site into its own sites folder: when that is not the script's, stop before more is made.
      if (!existsSync(join(run.config.sitesDir, siteA.slug))) {
        console.error(SITES_DIR_MISMATCH_SENTENCE);
        await cleanup(run, browser);
        process.exit(2);
      }
    });

    let frame;
    await step(run, page, "preview loads", async () => {
      frame = await waitForPreview(page);
    });

    await step(run, page, "phone link and booking CTA do not leave the preview", async () => {
      const editorUrl = page.url();
      const phone = frame.locator('a[href^="tel:"]').first();
      assert(await phone.count(), "no phone link in the preview");
      await phone.click();
      await visibleText(page, TEXT.linkNotice);
      const booking = frame.locator("a, button").filter({ hasText: /ραντεβού|Ραντεβού|ΡΑΝΤΕΒΟΥ|Κράτηση|Κλείστε/ }).first();
      assert(await booking.count(), "no booking call to action in the preview");
      await booking.click();
      await page.waitForTimeout(800);
      assert(page.url() === editorUrl, `the editor navigated to ${page.url()}`);
      await frame.locator("[data-section-index]").first().waitFor();
    });

    // UXF-39: a new site's hero holds no name of its own (the h1 shows the business name as a fallback), so one click on
    // it opens the settings with «Όνομα ιατρού» focused. The hero's short sentence is then written, giving the hero a
    // text of its own for the next step.
    await step(run, page, "one click on the hero's fallback name opens the settings with a field focused; the hero's short sentence is written", async () => {
      await frame.locator('[data-section-type="doctor-hero"] h1').first().click();
      const info = await waitUntil(async () => {
        const now = await focusInfo(page);
        return isField(now) && now.inSettings ? now : null;
      }, "the fallback name's click to focus a settings field");
      assert((await frame.locator("[data-editor-editing]").count()) === 0, "the fallback name was edited in place");
      assert(info.value === "", `the focused «Όνομα ιατρού» field is not empty: ${info.value}`);
      await inspector(page).getByLabel("Σύντομη πρόταση").first().fill(`Σύντομη πρόταση ${run.stamp.slice(-4)}`);
      await frame.locator('[data-section-type="doctor-hero"] [data-field="trustLine"]').first().waitFor();
      await inspector(page).getByRole("button", { name: "Κλείσιμο", exact: true }).click();
      await waitUntil(async () => (await inspector(page).count()) === 0, "the settings to close");
    });

    // UXF-15: one click on a text edits it at once; the settings stay closed (so the preview keeps its size under the
    // pointer) until the section toolbar's «Ρυθμίσεις ενότητας» opens them with that text's field focused.
    await step(run, page, "one click on the hero's short sentence edits in place without resizing the preview; «Ρυθμίσεις ενότητας» then focuses its field", async () => {
      const iframeScale = () => page.locator(`iframe[title="${TEXT.previewTitle}"]`).evaluate((element) => getComputedStyle(element).transform);
      const scaleBefore = await iframeScale();
      await frame.locator('[data-section-type="doctor-hero"] [data-field="trustLine"]').first().click();
      const editing = frame.locator("[data-editor-editing]").first();
      await editing.waitFor();
      const state = await editing.evaluate((element) => ({
        editable: element.isContentEditable,
        focused: element.ownerDocument.activeElement === element,
      }));
      assert(state.editable && state.focused, `the first click did not leave the text editable and focused: ${JSON.stringify(state)}`);
      // The click also selected the section (its toolbar shows), still with no settings column beside the preview.
      await frame.locator(".editor-toolbar:not([hidden])").first().waitFor();
      assert((await inspector(page).count()) === 0, "the first click opened the settings and took room from the preview");
      assert((await iframeScale()) === scaleBefore, "the preview was rescaled by the first click");
      await page.keyboard.press("Escape");
      // A toolbar command on the same section keeps the settings closed (UXF-15 review): no column, no rescale.
      await frame.getByRole("button", { name: "Μετακίνηση κάτω" }).click();
      await waitUntil(async () => (await frame.getByRole("button", { name: "Μετακίνηση πάνω" }).isEnabled()) || null, "the move to land");
      assert((await inspector(page).count()) === 0, "a toolbar move opened the settings under the pointer");
      assert((await iframeScale()) === scaleBefore, "a toolbar move rescaled the preview");
      await frame.getByRole("button", { name: "Μετακίνηση πάνω" }).click();
      // A move clears the text the selection named, and a click inside the selected section does not name it again:
      // the next section is chosen first, so the click on the short sentence selects the hero afresh with its text.
      await frame.locator("[data-section-index]").nth(1).locator("h2").first().click();
      await frame.locator("[data-editor-editing]").first().waitFor();
      await page.keyboard.press("Escape");
      await frame.locator('[data-section-type="doctor-hero"] [data-field="trustLine"]').first().click();
      await frame.locator("[data-editor-editing]").first().waitFor();
      await page.keyboard.press("Escape");
      await frame.getByRole("button", { name: "Ρυθμίσεις ενότητας" }).click();
      const info = await waitUntil(async () => {
        const now = await focusInfo(page);
        return isField(now) && now.inSettings ? now : null;
      }, "a settings field to take the focus");
      assert(info.value.length > 0, "the focused field is empty");
    });

    await step(run, page, "typing in the sidebar updates the preview", async () => {
      await page.keyboard.press("End");
      await page.keyboard.type(` ${marks.name}`);
      await frame.locator('[data-section-type="doctor-hero"]').getByText(marks.name).first().waitFor();
    });

    await step(run, page, "inline edit a title, Enter commits to the sidebar", async () => {
      const slot = frame.locator("[data-section-index]").nth(1);
      const title = slot.locator("h2").first();
      await title.click();
      await title.click({ position: { x: 4, y: 8 } });
      await frame.locator("[data-editor-editing]").first().waitFor();
      const caret = await title.evaluate(() => {
        const selection = window.getSelection();
        return { collapsed: selection?.isCollapsed ?? false, offset: selection?.anchorOffset ?? -1 };
      });
      assert(caret.collapsed, "inline editing selected text instead of placing the caret");
      assert(caret.offset <= 2, `the caret is at ${caret.offset}, not at the click point`);
      await page.keyboard.type(`${marks.inline} `);
      await page.keyboard.press("Enter");
      await waitUntil(
        () =>
          settingsPane(page)
            .locator("input, textarea")
            .evaluateAll((fields, mark) => fields.some((field) => field.value.includes(mark)), marks.inline),
        "the sidebar to show the inline edit",
      );
    });

    await step(run, page, "Ctrl+S with the focus in the preview saves", async () => {
      // Its own small inline edit first, with Ctrl+S right after Enter: the autosave runs 2 s after the last edit, so the
      // previous step's edit may already be saved, and Ctrl+S on a saved draft has nothing to save.
      const before = await revisionOf(page, siteA.slug);
      // The manual snapshot proves Ctrl+S saved: the autosave also moves the revision, about 2 s later.
      const manualSavesBefore = await countHistory(page, siteA.slug, TEXT.manualSaveMessage);
      const title = frame.locator("[data-section-index]").nth(1).locator("h2").first();
      await title.click();
      await title.click({ position: { x: 4, y: 8 } });
      await frame.locator("[data-editor-editing]").first().waitFor();
      // At the end of the title, so the mark the earlier step typed at its start stays whole.
      await page.keyboard.press("Control+End");
      await page.keyboard.type(" ·");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Control+S");
      await waitForSave(page, siteA.slug, before);
      await waitUntil(
        async () => (await countHistory(page, siteA.slug, TEXT.manualSaveMessage)) > manualSavesBefore,
        "the Ctrl+S save's snapshot in the history",
        SAVE_TIMEOUT_MS,
      );
      await waitUntil(async () => /^Αποθηκεύτηκε/.test(await page.locator(".editor-status").innerText()), "status «Αποθηκεύτηκε»");
    });

    // UXF-15: on a phone the settings sheet's handle (↑ ↓) and «Μεγέθυνση» change the height. V3-10: the section was chosen
    // by a tap in the preview (the inline edit above), so the sheet opens low, at 30 dvh, and the preview stays in sight.
    await step(run, page, "phone: the settings sheet opens low after a tap in the preview; its handle and «Μεγέθυνση» change its height (30, 62, 90 dvh)", async () => {
      const size = page.viewportSize();
      await page.setViewportSize(PHONE);
      try {
        const sheet = inspector(page);
        await sheet.waitFor();
        const heightShare = async () => (await sheet.boundingBox()).height / PHONE.height;
        const waitForShare = (expected) =>
          waitUntil(async () => Math.abs((await heightShare()) - expected) < 0.03, `the sheet to be ${expected * 100} dvh high`);
        await waitForShare(0.3);
        const handle = sheet.getByRole("separator", { name: "Ύψος ρυθμίσεων" });
        const handleBox = await handle.boundingBox();
        assert(handleBox.height >= 44 && handleBox.width >= 44, `the sheet's handle is ${handleBox.width}x${handleBox.height}, under 44 px`);
        await handle.focus();
        await page.keyboard.press("ArrowUp");
        await waitForShare(0.62);
        await page.keyboard.press("ArrowUp");
        await waitForShare(0.9);
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowDown");
        await waitForShare(0.3);
        await sheet.getByRole("button", { name: "Μεγέθυνση" }).click();
        await waitForShare(0.9);
        await sheet.getByRole("button", { name: "Κανονικό μέγεθος" }).click();
        await waitForShare(0.62);
      } finally {
        await page.setViewportSize(size);
      }
    });

    await step(run, page, "click a services card puts the keyboard on that service's name button in the settings", async () => {
      const services = frame.locator('[data-section-type="services"]').first();
      assert(await services.count(), "no services section on the first page");
      // A service card is covered by its stretched title link, which is what a real click lands on.
      await clickStillCard(page, services.getByRole("link").first());
      await waitUntil(async () => {
        const now = await focusInfo(page);
        return now.inSettings && now.tag === "BUTTON" && now.item === "0" ? now : null;
      }, "the service's name button (the one a press opens in «Ρυθμίσεις ιστότοπου») to take the focus");
    });

    await step(run, page, "Ctrl+click a service card shows its own page; a chosen section shows the page again (D2)", async () => {
      const card = frame.locator('[data-section-type="services"]').first().getByRole("link").first();
      const href = (await card.getAttribute("href")) ?? "";
      assert(/\/services\/[a-z0-9-]+$/.test(href), `a service card links to «${href}», not to a service page`);
      await clickStillCard(page, card, { modifiers: ["Control"] });
      // The service's page, drawn from the draft: its breadcrumb and its <h1>, and no section of the home page.
      await frame.getByRole("navigation", { name: "Διαδρομή πλοήγησης" }).waitFor({ timeout: STEP_TIMEOUT_MS });
      await frame.locator("main h1").first().waitFor();
      assert((await frame.locator("main [data-section-index]").count()) === 0, "the home page's sections are still drawn");
      await chooseRow(page, "Κεντρική εικόνα");
      await frame.locator('[data-section-type="doctor-hero"]').first().waitFor({ timeout: STEP_TIMEOUT_MS });
    });

    await step(run, page, "switch doctor-hero to text-only", async () => {
      await chooseRow(page, "Κεντρική εικόνα");
      await chooseVariant(page, "Μόνο κείμενο");
      await waitUntil(async () => !(await frame.locator('[data-section-type="doctor-hero"] img').count()), "the hero to lose its photo");
    });

    await step(run, page, "insert FAQ after the hero and add a question", async () => {
      await insertSection(page, 2, "Συχνές", /Συχνές|ερωτήσεις/);
      // The catalogue closed with the insert: its live region went with it, so the page's own region holds the sentence.
      await waitUntil(
        async () =>
          page.evaluate(() => Array.from(document.querySelectorAll('[aria-live="polite"]:not([data-dialog-announcer])')).some((region) => /προστέθηκε/.test(region.textContent ?? ""))),
        "the page's live region to say the section was added",
      );
      await openOutline(page);
      const row = outlineRows(page).nth(1);
      await waitUntil(async () => rowLabel("Συχνές ερωτήσεις").test(await row.innerText()), "the FAQ row at position 2");
      assert((await row.getAttribute("aria-current")) === "true", "the inserted FAQ is not selected");
      await closeOutline(page);
      await settingsPane(page).getByRole("button", { name: /^Προσθήκη: / }).first().click();
      const fields = settingsPane(page).locator("input[type=text], input:not([type]), textarea");
      const info = await focusInfo(page);
      if (isField(info) && info.value === "") await page.keyboard.type(marks.question);
      else await fields.last().fill(marks.question);
    });

    await step(run, page, "drag a row down with the pointer", async () => {
      const before = await rowTexts(page);
      await openOutline(page);
      const handle = outlineHandles(page).nth(2);
      const target = outlineRows(page).nth(3);
      // The sidebar is scrolled down to the FAQ's settings: bring the rows back on screen, as a user would.
      await target.scrollIntoViewIfNeeded();
      await handle.scrollIntoViewIfNeeded();
      const from = await handle.boundingBox();
      const to = await target.boundingBox();
      assert(from && to, "outline rows have no box");
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 10, { steps: 4 });
      await page.mouse.move(from.x + from.width / 2, to.y + to.height - 2, { steps: 10 });
      await page.mouse.up();
      await waitUntil(async () => (await rowTexts(page))[3] === before[2], "the dragged row to land one place lower");
    });

    await step(run, page, "handle menu «Μετακίνηση πάνω» announces the move", async () => {
      await rowMenu(page, 3, /^Μετακίνηση πάνω/);
      await waitUntil(async () => /μετακινήθηκε από τη θέση 4 στη θέση 3/.test(await liveRegion(page).innerText()), "the move announcement");
    });

    await step(run, page, "hide, Ctrl+D and delete are each undone from the notice", async () => {
      await rowMenu(page, 3, /^Απόκρυψη ενότητας/);
      await waitUntil(async () => /Κρυφή/.test((await outlineTexts(page))[3] ?? ""), "the «Κρυφή» badge");
      await noticeUndo(page).click();
      await waitUntil(async () => !/Κρυφή/.test((await outlineTexts(page))[3] ?? ""), "the section to show again");

      // The keys act on the row that has the keyboard in the «Ενότητες» popover, as they did in the side list.
      await openOutline(page);
      const count = await outlineRows(page).count();
      await outlineRows(page).nth(3).focus();
      await page.keyboard.press("Control+D");
      await waitUntil(async () => (await outlineTexts(page)).length === count + 1, "the duplicate row");
      await noticeUndo(page).click();
      await waitUntil(async () => (await outlineTexts(page)).length === count, "the duplicate to be undone");

      await openOutline(page);
      await outlineRows(page).nth(3).focus();
      await page.keyboard.press("Delete");
      await waitUntil(async () => (await outlineTexts(page)).length === count - 1, "the deleted row to go");
      await noticeUndo(page).click();
      await waitUntil(async () => (await outlineTexts(page)).length === count, "the deleted row to come back");
      await closeOutline(page);
    });

    // UXF2-V3-6: the commit line floats over the preview, so the preview does not move; the × closes it.
    await step(run, page, "the notice after Ctrl+D floats: the preview does not move, and «Κλείσιμο ειδοποίησης» closes it", async () => {
      const previewTop = async () => (await page.locator(".editor-preview").boundingBox())?.y;
      const topBefore = await previewTop();
      await openOutline(page);
      const count = await outlineRows(page).count();
      await outlineRows(page).nth(3).focus();
      await page.keyboard.press("Control+D");
      await waitUntil(async () => (await outlineTexts(page)).length === count + 1, "the duplicate row");
      const float = page.locator(".editor-notices-float");
      await float.waitFor();
      assert((await previewTop()) === topBefore, "the preview moved when the notice came");
      await float.getByRole("button", { name: "Κλείσιμο ειδοποίησης", exact: true }).click();
      await float.waitFor({ state: "detached" });
      assert((await previewTop()) === topBefore, "the preview moved when the notice went");
      // The undo stays on Ctrl+Z after the line is closed; the later steps find the outline as it was.
      await page.keyboard.press("Control+Z");
      await openOutline(page);
      await waitUntil(async () => (await outlineTexts(page)).length === count, "Ctrl+Z to take the duplicate back");
      await closeOutline(page);
    });

    let faqPageSlug = "";
    await step(run, page, "add page «Συχνές ερωτήσεις» and set its SEO title", async () => {
      await page.getByRole("button", { name: "+ Νέα σελίδα", exact: true }).click();
      const dialog = openDialog(page);
      await dialog.getByLabel("Τίτλος σελίδας").fill("Συχνές ερωτήσεις");
      const address = await waitUntil(async () => {
        const text = await dialog.innerText();
        return /Διεύθυνση σελίδας: \/el\/([a-z0-9-]+)/.exec(text)?.[1] ?? null;
      }, "the page address derived live");
      faqPageSlug = address;
      await dialog.getByRole("button", { name: "Δημιουργία", exact: true }).click();
      await page.locator(`[data-page-slug="${faqPageSlug}"]`).waitFor();
      await page.getByRole("button", { name: "Ενέργειες σελίδας: Συχνές ερωτήσεις" }).click();
      await page.getByRole("menuitem", { name: "Ρυθμίσεις σελίδας…" }).click();
      // A bilingual field's text box is named with the language shown (plan 65).
      const seo = inspector(page).getByLabel("Τίτλος στο Google (Ελληνικά)", { exact: true });
      assert(await showInInspector(page, seo), "the page's SEO title is not in its settings");
      await seo.first().fill(marks.seo);
      if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");
    });

    await step(run, page, "add a «Πολυμέσα» page: four sections, the audiobook and the social links hidden, kept after reload", async () => {
      await page.getByRole("button", { name: "+ Νέα σελίδα", exact: true }).click();
      const dialog = openDialog(page);
      await dialog.getByLabel("Τύπος σελίδας").selectOption("media");
      // The type proposes its usual title; the address follows it.
      await waitUntil(async () => (await dialog.getByLabel("Τίτλος σελίδας").inputValue()) === "Πολυμέσα", "the proposed title");
      const address = await waitUntil(async () => {
        const text = await dialog.innerText();
        return /Διεύθυνση σελίδας: \/el\/([a-z0-9-]+)/.exec(text)?.[1] ?? null;
      }, "the media page address derived live");
      assert(address === "polymesa", `the media page address is «${address}», not «polymesa»`);
      await dialog.getByRole("button", { name: "Δημιουργία", exact: true }).click();
      await page.locator(`[data-page-slug="${address}"]`).waitFor();
      await waitUntil(async () => /^Αποθηκεύτηκε/.test(await page.locator(".editor-status").innerText()), "status «Αποθηκεύτηκε»", SAVE_TIMEOUT_MS);
      await page.keyboard.press("Control+S");
      await page.waitForTimeout(1_000);
      await page.reload();
      frame = await waitForPreview(page);
      const draft = await readDraft(page, siteA.slug);
      const media = draft.base.pages.find((candidate) => candidate.slug === address);
      assert(media, "after reload the «Πολυμέσα» page is missing");
      assert(
        JSON.stringify(media.sections.map((section) => section.type)) === JSON.stringify(["video-list", "episode-list", "audiobook", "social-links"]),
        `the «Πολυμέσα» sections are ${JSON.stringify(media.sections.map((section) => section.type))}`,
      );
      assert(media.sections[2].hidden === true, "the audiobook section is not hidden");
      assert(media.sections[3].hidden === true, "the social links section is not hidden");
      assert(!media.sections[0].hidden && !media.sections[1].hidden, "the video or podcast section is hidden");
      // A row with a link that is not YouTube's says so under its title (the site would leave it out). The reload
      // opened «Αρχική», so the media page is chosen again first, and «Αρχική» again at the end for the next steps.
      await choosePageTab(page, address, "Πολυμέσα");
      frame = await waitForPreview(page);
      await chooseRow(page, "Βίντεο YouTube");
      await settingsPane(page).getByRole("button", { name: "Προσθήκη: βίντεο", exact: true }).click();
      await settingsPane(page).getByLabel("Σύνδεσμος YouTube προαιρετικό", { exact: true }).last().fill("https://example.org/not-youtube");
      await settingsPane(page).getByText("Δεν είναι σύνδεσμος YouTube", { exact: true }).waitFor();
      await choosePageTab(page, "home", "Αρχική");
      frame = await waitForPreview(page);
    });

    await step(run, page, "site settings: announcement and mobile bar on, the phone preview shows the bar", async () => {
      const sheet = await openSiteSettings(page);
      for (const [group, label] of [
        ["announcement", "Να εμφανίζεται"],
        ["mobileBar", "Να εμφανίζεται"],
      ]) {
        const card = await openSettingsCard(sheet, group);
        await card.scrollIntoViewIfNeeded();
        await card.getByLabel(label).check();
      }
      await closeTop(page);
      // The task bar's pill follows the switch.
      await page.getByRole("button", { name: "Ανακοίνωση: ενεργή · Ρύθμιση…", exact: true }).waitFor();
      await deviceSwitch(page).getByRole("button", { name: "Κινητό", exact: true }).click();
      await frame.locator(`nav[aria-label="${TEXT.mobileBar}"]`).waitFor({ state: "visible" });
      await deviceSwitch(page).getByRole("button", { name: "Υπολογιστής", exact: true }).click();
    });

    await step(run, page, "upload a generated PNG", async () => {
      const sheet = await openSiteSettings(page);
      const media = await openSettingsCard(sheet, "media");
      await media.scrollIntoViewIfNeeded();
      await media.locator('input[type="file"]').first().setInputFiles({ name: png.name, mimeType: "image/png", buffer: await solidPng(320, 240, [37, 99, 235]) });
      await media.getByText(png.stem).first().waitFor({ timeout: 30_000 });
      await closeTop(page);
    });

    await step(run, page, "multi-pick it into a gallery shows the missing-description notice", async () => {
      await choosePageTab(page, "home", "Αρχική");
      await openOutline(page);
      await page.locator("[data-outline-add]").click();
      await pickInCatalogue(page, "Συλλογή", /Συλλογή|φωτογραφ/);
      const many = settingsPane(page).getByRole("button", { name: "Πολλές εικόνες…" });
      assert(await showInInspector(page, many), "the gallery has no «Πολλές εικόνες…»");
      await many.click();
      const picker = page.locator('[aria-label="Πολλές εικόνες"], dialog[open]').last();
      const tile = picker
        .locator("button", { has: page.locator(`img[src*="${png.stem}"]`) })
        .or(picker.getByRole("button", { name: new RegExp(png.stem) }))
        .first();
      await tile.click();
      await picker.getByRole("button", { name: /^Προσθήκη 1 εικόνας$/ }).click();
      await visibleText(page, TEXT.missingAlt);
    });

    await step(run, page, "saved, Ctrl+S, reload keeps every edit", async () => {
      await waitUntil(async () => /^Αποθηκεύτηκε/.test(await page.locator(".editor-status").innerText()), "status «Αποθηκεύτηκε»", SAVE_TIMEOUT_MS);
      await page.keyboard.press("Control+S");
      await page.waitForTimeout(1_000);
      await page.reload();
      frame = await waitForPreview(page);
      const draft = await readDraft(page, siteA.slug);
      const saved = JSON.stringify(draft.base);
      for (const [what, mark] of [
        ["hero text", marks.name],
        ["inline title", marks.inline],
        ["hero layout", "text-only"],
        ["FAQ question", marks.question],
        ["page SEO title", marks.seo],
        ["gallery photo", png.stem],
      ]) {
        assert(saved.includes(mark), `after reload the ${what} edit is missing`);
      }
      assert(draft.base.announcement?.enabled === true, "after reload the announcement is off");
      assert(draft.base.site?.mobileBar?.enabled === true, "after reload the mobile bar is off");
      assert(draft.base.pages.some((page) => page.slug === faqPageSlug), "after reload the new page is missing");
      await frame.locator('[data-section-type="doctor-hero"]').getByText(marks.name).first().waitFor();
    });

    // The «Σύνθεση» builder (plan 42 phase 4): tiles dragged into the preview, a part moved into a box there.
    const built = { text: "", box: "" };
    await step(run, page, "builder: insert «Σύνθεση» and drag two tiles into the preview", async () => {
      await insertSection(page, 2, "Σύνθεση", /Σύνθεση/);
      await frame.locator('[data-section-type="parts"]').first().waitFor({ state: "visible" });
      const start = await partRowIds(page);
      await dragTileIntoParts(page, frame, "text");
      const withText = await waitUntil(async () => {
        const ids = await partRowIds(page);
        return ids.length === start.length + 1 ? ids : null;
      }, "the text tile to land in the «Σύνθεση»");
      built.text = withText.find((id) => !start.includes(id)) ?? "";
      await dragTileIntoParts(page, frame, "box");
      const withBox = await waitUntil(async () => {
        const ids = await partRowIds(page);
        return ids.length === withText.length + 1 ? ids : null;
      }, "the box tile to land in the «Σύνθεση»");
      built.box = withBox.find((id) => !withText.includes(id)) ?? "";
      assert(built.text && built.box, "the new parts have no ids");
      await frame.locator(`[data-part="${built.text}"] > *`).first().waitFor({ state: "visible" });
    });

    await step(run, page, "builder: move the text into the box in the preview", async () => {
      await frame.locator(`[data-part="${built.box}"] > *`).first().waitFor({ state: "visible" });
      await dragPartOnto(page, frame, built.text, built.box);
      // In «Δομή» a part inside the (empty) box is the row right after it, one step further in.
      await waitUntil(async () => {
        const ids = await partRowIds(page);
        const boxRow = ids.indexOf(built.box);
        if (boxRow < 0 || ids[boxRow + 1] !== built.text) return false;
        const indents = await settingsPane(page)
          .locator(".parts-row")
          .evaluateAll((rows) => rows.map((row) => parseFloat(row.style.paddingInlineStart || "0")));
        return indents[boxRow + 1] > indents[boxRow];
      }, "the text to sit inside the box");
    });

    await step(run, page, "builder: saved, reload keeps the box with the text inside", async () => {
      await waitUntil(async () => /^Αποθηκεύτηκε/.test(await page.locator(".editor-status").innerText()), "status «Αποθηκεύτηκε»", SAVE_TIMEOUT_MS);
      await page.keyboard.press("Control+S");
      await page.waitForTimeout(1_000);
      await page.reload();
      frame = await waitForPreview(page);
      const draft = await readDraft(page, siteA.slug);
      assert(savedBoxWith(draft, built.box, built.text), "after reload the «Σύνθεση» box no longer holds the moved text");
      await frame.locator('[data-section-type="parts"]').first().waitFor({ state: "visible" });
    });

    // FR-001: the frame «Ενημέρωση» draws around a component is as tall as the component, not a fixed 260 px. A harness
    // frame is sent the saved «Σύνθεση» the way `ComponentPreview` sends it (bare, view-only), and says how tall it is.
    // (The real «Ενημέρωση» flow writes `data/library`, so it is not driven here.)
    await step(run, page, "component frame: a bare preview is as tall as its component (one small part under 260, two parts taller)", async () => {
      const draft = await readDraft(page, siteA.slug);
      const first = draft.base.pages[0];
      const section = first.sections.find((entry) => entry.type === "parts");
      assert(section, "the saved draft has no «Σύνθεση» section");
      // The saved root holds a box with a text and the section's own parts: take its text part alone, then twice.
      const findPart = (part) => (part.kind === "text" ? part : (part.children ?? []).map(findPart).find(Boolean));
      const text = findPart(section.props.root);
      assert(text, "the saved «Σύνθεση» holds no text part");
      const contentWith = (children) => {
        const root = { ...section.props.root, children };
        const only = { ...section, props: { ...section.props, root } };
        return { ...draft.base, pages: [{ ...first, enabled: true, sections: [only] }] };
      };
      const base = `/restoria/sites/${siteA.slug}`;
      const measure = (content) =>
        page.evaluate(
        ({ content, activePageSlug, mediaBase, publicBase }) =>
          new Promise((resolveHeight, reject) => {
            const frameElement = document.createElement("iframe");
            frameElement.src = "/admin/preview";
            frameElement.style.cssText = "position:fixed;left:0;top:0;width:390px;height:260px;border:0;opacity:0;pointer-events:none";
            const finish = (settle, value) => {
              clearTimeout(timer);
              window.removeEventListener("message", onMessage);
              frameElement.remove();
              settle(value);
            };
            const timer = setTimeout(() => finish(reject, new Error("the bare preview sent no height")), 20_000);
            function onMessage(event) {
              if (event.origin !== window.location.origin || event.source !== frameElement.contentWindow) return;
              if (event.data?.source === "restoria-admin-preview-ready") {
                frameElement.contentWindow.postMessage(
                  {
                    source: "restoria-admin-preview-content",
                    content,
                    activePageSlug,
                    locale: "el",
                    stagedMedia: {},
                    mediaBase,
                    publicBase,
                    liveFonts: true,
                    editor: { editable: false, showOutlines: false, scale: 1, keys: [], inlineFields: {}, mediaFields: {}, emptyHints: {}, bare: true },
                  },
                  window.location.origin,
                );
              } else if (event.data?.source === "restoria-admin-preview-height") {
                finish(resolveHeight, event.data.height);
              }
            }
            window.addEventListener("message", onMessage);
            document.body.append(frameElement);
          }),
        { content, activePageSlug: first.slug, mediaBase: `${base}/media/`, publicBase: `${base}/public/` },
      );
      const one = await measure(contentWith([text]));
      assert(typeof one === "number" && one > 0 && one < 260, `one small part: the bare preview reported ${one}, not between 0 and 260`);
      const two = await measure(contentWith([text, { ...text, id: `${text.id}-second` }]));
      assert(typeof two === "number" && two > one, `a second part did not make the bare preview taller (${one} then ${two})`);
    });

    await step(run, page, "history: restore an older version keeps the current one listed", async () => {
      // An edit inside the autosave pause, then straight to the restore: the pre-restore path (DESIGN §10).
      await chooseRow(page, "Κεντρική εικόνα");
      const field = settingsPane(page).getByRole("textbox").first();
      await field.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" R");
      // What the operator sees when they restore: the restore must keep this text in the history.
      const typed = await field.inputValue();
      await more(page, /^Ιστορικό εκδόσεων/);
      const restoreButtons = openDialog(page).getByRole("button", { name: /^Επαναφορά έκδοσης/ });
      // The list loads by itself and fetches again after every save (UXF-17: no refresh button any more).
      await waitUntil(async () => (await restoreButtons.count()) >= 2, "two versions to restore from");
      await restoreButtons.nth(1).click();
      // The editor asks first, in its own dialog on top of the history list.
      const confirm = page.locator("dialog[open]").filter({ hasText: TEXT.restoreQuestion }).last();
      await confirm.waitFor();
      const restoresBefore = await countHistory(page, siteA.slug, TEXT.restoredMessage);
      await confirm.getByRole("button", { name: "Επαναφορά", exact: true }).click();
      // The restore's own snapshot, not just any save (the edit's autosave may land in the same moment).
      await waitUntil(
        async () => (await countHistory(page, siteA.slug, TEXT.restoredMessage)) > restoresBefore,
        "the restore's snapshot in the history",
        SAVE_TIMEOUT_MS,
      );
      const history = await api(page, "GET", historyPath(siteA.slug));
      const commits = history.json?.commits ?? [];
      if (commits.some((commit) => commit.message === TEXT.preRestore)) return;
      // §3.2: no pre-restore snapshot when the newest one already equals the document; then it must be listed.
      const kept = [];
      for (const commit of commits.slice(0, 4)) {
        const version = await api(page, "GET", `${historyPath(siteA.slug)}?sha=${encodeURIComponent(commit.sha)}`);
        kept.push(JSON.stringify(version.json?.content));
      }
      // The restore saves a pending edit first, so the kept version includes the edit made just before it.
      const needle = JSON.stringify(typed).slice(1, -1);
      assert(kept.some((version) => version.includes(needle)), "the version before the restore is not in the history");
    });
    if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");

    await step(run, page, "history: previewing a version shows its bar, and «Επαναφορά» there says so on screen (UXF-17)", async () => {
      // The document before this step: its «Αναίρεση» must bring it back, so the later steps find the hero and map as they were.
      const before = await readDraft(page, siteA.slug);
      await more(page, /^Ιστορικό εκδόσεων/);
      const previewButtons = openDialog(page).getByRole("button", { name: /^Προεπισκόπηση έκδοσης/ });
      await waitUntil(async () => (await previewButtons.count()) >= 2, "two versions to look at");
      await previewButtons.nth(1).click();
      // The bar names the version and offers both ways out, instead of «Θα αποθηκευτεί σε λίγο…».
      const bar = page.locator(".editor-notice").filter({ hasText: "Προβολή έκδοσης της" });
      await bar.waitFor({ timeout: SAVE_TIMEOUT_MS });
      await bar.getByRole("button", { name: "Επαναφορά", exact: true }).waitFor();
      await bar.getByRole("button", { name: "Πίσω στην τρέχουσα", exact: true }).waitFor();
      const status = await page.locator(".editor-status-words").innerText();
      assert(status.includes("Προβολή έκδοσης") && !status.includes("Θα αποθηκευτεί"), `the status while looking at a version says «${status}»`);
      // «Επαναφορά» of the bar asks, keeps the version and says so in a notice that can be seen.
      await bar.getByRole("button", { name: "Επαναφορά", exact: true }).click();
      const confirm = page.locator("dialog[open]").filter({ hasText: TEXT.restoreQuestion }).last();
      await confirm.waitFor();
      await confirm.getByRole("button", { name: "Επαναφορά", exact: true }).click();
      const restored = page.locator(".editor-notice").filter({ hasText: "Επανήλθε η έκδοση της" });
      await restored.waitFor({ timeout: SAVE_TIMEOUT_MS });
      await restored.getByRole("button", { name: "Αναίρεση", exact: true }).click();
      await waitUntil(async () => {
        const now = await readDraft(page, siteA.slug);
        return JSON.stringify(now.base) === JSON.stringify(before.base);
      }, "«Αναίρεση» of the notice to bring the document back", SAVE_TIMEOUT_MS);
    });
    if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");

    await step(run, page, "site variation: reroll, close, undo", async () => {
      const before = await readDraft(page, siteA.slug);
      await more(page, /^Τυχαία παραλλαγή/);
      // «Άλλη παραλλαγή»: it applies a new variation (one undo step); «Εφαρμογή» after it would re-apply the same seed.
      await openDialog(page).getByRole("button", { name: "Άλλη παραλλαγή", exact: true }).click();
      const changed = await waitForSave(page, siteA.slug, before.revision);
      assert(JSON.stringify(changed.base) !== JSON.stringify(before.base), "the variation changed nothing");
      // The dialog stays open for more rerolls and is modal: the toolbar behind it is inert until it closes.
      await openDialog(page).getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      await taskBarButton(page, "Αναίρεση").click();
      await waitUntil(async () => {
        const now = await readDraft(page, siteA.slug);
        return JSON.stringify(now.base) === JSON.stringify(before.base);
      }, "undo to bring the document back", SAVE_TIMEOUT_MS);
    });

    await step(run, page, "rename A", async () => {
      const newName = `E2E A2 ${run.stamp}`;
      await more(page, /^Μετονομασία/);
      const dialog = openDialog(page);
      await dialog.getByLabel("Όνομα στη λίστα").fill(newName);
      await dialog.getByRole("button", { name: "Μετονομασία", exact: true }).click();
      await waitUntil(async () => {
        const list = await api(page, "GET", "/restoria/api/sites");
        return list.json?.sites?.some((site) => site.slug === siteA.slug && site.displayName === newName);
      }, "the new name in the site list");
    });

    await step(run, page, "duplicate A opens B", async () => {
      siteB = { slug: testSlug("b", run.stamp), name: `E2E B ${run.stamp}` };
      await more(page, /^Διπλότυπο ιστότοπου/);
      await fillSiteForm(page, { name: siteB.name, slug: siteB.slug });
      run.created.add(siteB.slug);
      await openDialog(page).getByRole("button", { name: "Δημιουργία διπλότυπου", exact: true }).click();
      await page.waitForURL(`**/restoria/sites/${siteB.slug}`, { timeout: 30_000 });
      await waitForPreview(page);
    });

    await step(run, page, "delete B (to the trash, one plain question)", async () => {
      await more(page, /^Μεταφορά ιστότοπου στον κάδο/);
      // UXF-29: the move to the trash is a plain question, no typed name.
      await openDialog(page).getByRole("button", { name: "Μεταφορά στον κάδο", exact: true }).click();
      await page.waitForURL(/\/restoria\?trashed=/, { timeout: 30_000 });
    });

    await step(run, page, "restore B from the trash and open it", async () => {
      // B is local, so the «Δημοσιευμένοι» chip hides it: the restore must put the chip back to «Όλοι» and focus B's row (CP2-05).
      // The chips need six sites or a chosen filter (UXF2-B12-E, B1-12): «Δημοσιευμένοι» is chosen through the address, which
      // also keeps the row drawn after the restore.
      const filters = page.getByRole("group", { name: "Φίλτρο", exact: true });
      const chip = (label) => filters.getByRole("button", { name: new RegExp(`^${label} \\(\\d+\\)$`) });
      await page.goto(`${run.config.baseUrl}/restoria?filter=live`);
      await filters.getByRole("button", { name: /^Δημοσιευμένοι \(\d+\)$/, pressed: true }).waitFor();
      // The «Κάδος» is folded (plan 41) and remembered per computer: open it when it is closed.
      const trash = page.locator("section.cp-trash details");
      if (!(await trash.evaluate((node) => node.open))) await trash.locator("summary").click();
      await page.getByRole("button", { name: `Επαναφορά του «${siteB.name}»` }).click();
      const card = page.locator(`[data-site="${siteB.slug}"]`);
      await card.waitFor();
      assert((await chip("Όλοι").getAttribute("aria-pressed")) === "true", "the restore left the «Δημοσιευμένοι» chip on");
      await waitUntil(() => card.locator("h2 a").evaluate((link) => link === document.activeElement), "the focus on the restored site's name");
      await card.locator("h2 a").click();
      await page.waitForURL(`**/restoria/sites/${siteB.slug}`);
      await waitForPreview(page);
    });

    if (drkAvailable) {
      readOnlySlug = await readOnlySteps(run, page);
    } else {
      console.log("[drk] skipped the read-only steps: no dr-deigmatias folder.");
    }

    await step(run, page, "«Διπλότυπο ιστότοπου» makes a writable C that autosaves", async () => {
      siteC = { slug: testSlug("c", run.stamp), name: `E2E C ${run.stamp}` };
      // On the read-only site the copy button is the task bar's primary one; otherwise «Περισσότερα» has it.
      if (readOnlySlug) await page.getByRole("button", { name: "Διπλότυπο ιστότοπου…" }).first().click();
      else await more(page, /^Διπλότυπο ιστότοπου/);
      await fillSiteForm(page, { name: siteC.name, slug: siteC.slug });
      run.created.add(siteC.slug);
      await openDialog(page).getByRole("button", { name: "Δημιουργία διπλότυπου", exact: true }).click();
      await page.waitForURL(`**/restoria/sites/${siteC.slug}`, { timeout: 30_000 });
      await waitForPreview(page);
      assert(!(await page.getByText(TEXT.readOnlyBanner).count()), "the copy still opens read-only");
      const before = await revisionOf(page, siteC.slug);
      await openOutline(page);
      await outlineRows(page).first().click();
      await inspector(page).waitFor();
      const field = settingsPane(page).getByRole("textbox").first();
      await field.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" E2E");
      await waitForSave(page, siteC.slug, before);
    });

    // Back on site A, whose document has the hero and the map the look step looks for.
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    await menusAndLookSteps(run, page);
    await drkDocumentSteps(run, page);
    await dashboardSteps(run, page, siteA);
    await dashboardFirstStartSteps(run, page);
    await clientRecordSteps(run, page);
    await quickstartSteps(run, page);
    await qsFolder17Steps(run, page, STEP_HELPERS);
    await workflowsHubSteps(run, page, STEP_HELPERS);
    await editorFitSteps(run, page, STEP_HELPERS);
    // The DRK1112 streams' steps.
    await drk1112CvHeroSteps(run, page, siteA, STEP_HELPERS);
    await drk1112MediaSteps(run, page, siteA, STEP_HELPERS);
    await drk1112ShapeSteps(run, page, siteA, STEP_HELPERS);
    await drk1112MotionSteps(run, page, siteA, STEP_HELPERS);
    await siteLookSteps(run, page, siteA, STEP_HELPERS);
    await animRuntimeSteps(run, page, siteA, STEP_HELPERS);
    await animPanelSteps(run, page, siteA, STEP_HELPERS);
    await imageFrameSteps(run, page, siteA, STEP_HELPERS);
    await missingListSteps(run, page);
    await languageAndThemeSteps(run, page, siteA);
    await requiredMarkSteps(run, page, siteA);
    await taskBarFitSteps(run, page, siteA);
    await barWordsSteps(run, page, siteA);
    await pageTabsMenuSteps(run, page, siteA);
    await pageStripManyPagesSteps(run, page, siteA);
    await smallLayoutSteps(run, page, siteA);
  } finally {
    await context.close();
  }
}

// --- Phone scenario ------------------------------------------------------------------------------------------

async function phoneScenario(run, browser) {
  // The phone runs in the dark scheme (the system setting), the desktop in the light one.
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, locale: "el-GR", colorScheme: "dark" });
  const page = await context.newPage();
  await guardContext(run, context, page);
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  let site;
  try {
    // The steps below find buttons by their Greek text: the interface is set to Greek through the setting (the
    // desktop run does the same; `--only phone` starts from whatever the data folder stores, English by default).
    await step(run, page, "phone: the interface language is Greek", async () => {
      await page.goto(`${run.config.baseUrl}/restoria`);
      await storeInterfaceLanguage(page, "el");
      await page.reload();
      await page.getByRole("heading", { name: TEXT.dashboard }).waitFor();
    });

    await step(run, page, "phone: create", async () => {
      site = await createFromDashboard(run, page, "p");
    });

    let frame;
    await step(run, page, "phone: the preview shows at once, in the phone layout and the dark scheme", async () => {
      frame = await waitForPreview(page);
      const scheme = await shownScheme(page, ".editor-top");
      assert(scheme === "dark", `a phone set to dark shows ${scheme}`);
      // The toolbar has one device button (RS-UX-FIX-08), named for the device a press goes to (UXF-13): from the phone it is the desktop.
      await page.getByRole("button", { name: "Προβολή: Υπολογιστής", exact: true }).waitFor();
      await page.getByRole("navigation", { name: "Σελίδες", exact: true }).locator("[data-page-slug], .page-select").first().waitFor();
    });

    await step(run, page, "phone: the task bar and the toolbar together are at most 200 px tall (44 px touch controls), the page strip on its own toolbar line", async () => {
      await assertPhoneChrome(page, "a touch phone", TOUCH_PHONE_CHROME_MAX_HEIGHT);
    });

    await step(run, page, "phone: the page tabs' ⋯ menu shows every item, with touch-sized rows", async () => {
      await assertPageMenuShows(page, "phone scenario (touch)", { stripScrolls: false, touch: true });
    });

    await step(run, page, "phone: tap a section opens its settings in the bottom sheet, which takes the focus", async () => {
      await frame.locator("[data-section-index]").nth(1).tap();
      await inspector(page).waitFor();
      // A tap on a data-driven section (a service card) focuses its list row, which is not a field.
      await waitUntil(async () => (await focusInfo(page)).inSettings, "the section's settings to take the focus");
      assert(await page.locator("iframe").first().isVisible(), "the preview is hidden behind the settings");
    });

    // UXF-12 review: the docked bar stands above the section sheet at 390 px, so «Επόμενο» can be pressed (a page row: a
    // field of «Ρυθμίσεις ιστότοπου» opens a modal sheet, which covers everything behind it by design).
    await step(run, page, "phone: after «Μετάβαση» to a page's field the docked bar is in view, above the sheet, and «Επόμενο» works", async () => {
      await page.locator("[data-missing-badge]").click();
      const list = openDialog(page);
      await list.getByRole("heading", { name: "Τι λείπει πριν τη δημοσίευση", exact: true }).waitFor();
      await list.locator(".cp-missing-rows li").first().waitFor({ timeout: SAVE_TIMEOUT_MS });
      const pageRow = list.locator("h4.cp-missing-group", { hasText: /^Σελίδα: / }).first().locator("xpath=following-sibling::ul[1]").locator("button.cp-go").first();
      if ((await pageRow.count()) === 0) {
        console.log("       (no row on a page in this site's list; the docked bar is not checked)");
        await list.getByRole("button", { name: "Κλείσιμο", exact: true }).last().click();
        return;
      }
      await pageRow.click();
      const dock = page.locator(".cp-missing-dock");
      await dock.waitFor({ timeout: SAVE_TIMEOUT_MS });
      await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, "the list to close");
      // The element at the bar's centre is the bar (or inside it): nothing, the sheet included, covers it.
      const covered = await dock.evaluate((bar) => {
        const box = bar.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return !(top && bar.contains(top));
      });
      assert(!covered, "the docked bar is covered (by the sheet?)");
      const next = dock.getByRole("button", { name: "Επόμενο", exact: true });
      if ((await next.count()) > 0) {
        await next.click();
        assert(await dock.isVisible(), "the docked bar went after «Επόμενο»");
      }
      await dock.getByRole("button", { name: "Κλείσιμο", exact: true }).click();
      await dock.waitFor({ state: "detached" });
    });

    await step(run, page, "phone: carousel moves when asked", async () => {
      const carousel = frame.locator('[role="region"][aria-roledescription]').first();
      if (!(await carousel.count())) {
        console.log("       (no carousel on the first page; nothing to move)");
        return;
      }
      // Leave the settings: <body> takes no focus by itself, so the field the tap above focused is blurred instead.
      await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
      await carousel.scrollIntoViewIfNeeded();
      // The carousel region is only the scrolling track; its arrows and dots sit next to it, in the parent box.
      const box = carousel.locator("..");
      // The position: how far the track scrolled, and which dot or thumbnail is current (they carry no text).
      const position = () =>
        box.evaluate((root) => {
          const track = root.querySelector('[role="region"][aria-roledescription]');
          const current = root.querySelector("[aria-current='true'], [aria-pressed='true']");
          return `${track?.scrollLeft ?? 0}|${current?.getAttribute("aria-label") ?? ""}`;
        });
      const before = await position();
      // Each carousel names its own arrow («Επόμενες κριτικές», «Επόμενη φωτογραφία», «Επόμενο»); a touch screen
      // hides the arrows (the carousel's WCAG 2.5.7 rule), so there the run taps a dot or thumbnail that is not current.
      const nextArrow = box.getByRole("button", { name: /^Επόμεν/ }).first();
      // The site's fixed header can cover the control in the short phone preview, and an autoplaying carousel keeps it
      // moving (both seen on Linux CI), so the step clicks the control in the page itself: what it checks is that the
      // carousel moves when asked, not where the pointer lands.
      const centreAndClick = async (control) => {
        await control.evaluate((element) => {
          element.scrollIntoView({ block: "center", inline: "center" });
          element.click();
        });
      };
      if (await nextArrow.isVisible()) {
        await centreAndClick(nextArrow);
      } else {
        const currentPager = box.locator("button[aria-current='true'], button[aria-pressed='true']").first();
        await centreAndClick(currentPager.locator("xpath=../button[not(@aria-current='true') and not(@aria-pressed='true')]").first());
      }
      await waitUntil(async () => (await position()) !== before, "the carousel to move");
      // The tap only moves the slide: the preview stays in view and the keyboard is not moved into the settings (SECTB-01).
      assert(!(await focusInfo(page)).inSettings, "a carousel control moved the focus into the settings");
      assert(await page.locator("iframe").first().isVisible(), "the preview frame is no longer visible after a carousel control");
    });

    // FR-002: a tile picked up by a tap and put down. With the settings sheet open (62dvh, fixed, no handle or minimised
    // state) and the page not scrollable, only about 38 px of the preview (the site's own header) shows above the sheet,
    // so the sheet's «Δομή» is the way a phone puts the tile down: a tap on the box's row. The part lands, the preview
    // stays in view above the sheet and the settings stay open.
    await step(run, page, "phone: tap a tile, then a box row in «Δομή», places it with the preview in view and the settings open", async () => {
      await insertSection(page, 2, "Σύνθεση", /Σύνθεση/);
      await frame.locator('[data-section-type="parts"]').first().waitFor({ state: "visible" });
      const parts = frame.locator('[data-section-type="parts"] [data-part]');
      const beforeInPreview = await parts.count();
      await inspector(page).waitFor();
      const beforeRows = (await partRowIds(page)).length;
      await settingsPane(page).locator('[data-part-tile="text"]').tap();
      // Under the sheet's width the hints name only «Δομή»: a phone cannot drag into or tap the covered preview.
      const hints = settingsPane(page).locator("section.field-group").filter({ has: page.locator('[data-part-tile="text"]') }).locator("> .field-desc, .parts-armed .field-desc");
      await settingsPane(page).locator(".parts-armed").waitFor();
      assert((await hints.count()) >= 2, "the palette's hints were not found");
      for (const text of await hints.allInnerTexts()) assert(!/προεπισκόπηση/.test(text), `a hint in the phone's sheet names the preview: ${text}`);
      assert((await settingsPane(page).locator(".parts-armed .field-desc").innerText()).includes("«Δομή»"), "the pending-tile hint does not name «Δομή»");
      // The first row is the «Σύνθεση»'s root box: a tile goes into a box.
      await settingsPane(page).locator(".parts-row .outline-select").first().tap();
      await waitUntil(async () => (await partRowIds(page)).length === beforeRows + 1, "the tapped tile to land in «Δομή»");
      await waitUntil(async () => (await parts.count()) > beforeInPreview, "the new part to show in the preview");
      assert(await page.locator("iframe").first().isVisible(), "the preview is hidden after a tap-to-place");
      assert(await inspector(page).isVisible(), "the settings closed after a tap-to-place");
    });

    await step(run, page, "phone: move with the handle menu", async () => {
      const before = await rowTexts(page);
      await rowMenu(page, 1, /^Μετακίνηση κάτω/);
      await waitUntil(async () => (await rowTexts(page))[2] === before[1], "the row one place lower");
      await waitUntil(async () => /μετακινήθηκε/.test(await liveRegion(page).innerText()), "the move announcement");
    });

    await step(run, page, "phone: save and reload keep the order", async () => {
      const order = await rowTexts(page);
      const before = await revisionOf(page, site.slug);
      await page.keyboard.press("Control+S");
      await waitForSave(page, site.slug, before).catch(() => null); // the autosave may have saved it already
      await waitUntil(async () => /^Αποθηκεύτηκε/.test(await page.locator(".editor-status").innerText()), "status «Αποθηκεύτηκε»", SAVE_TIMEOUT_MS);
      await page.reload();
      await waitForPreview(page);
      const after = await rowTexts(page);
      assert(after[1] === order[1] && after[2] === order[2], "the moved order did not survive the reload");
    });

    await step(run, page, "phone: delete", async () => {
      await more(page, /^Μεταφορά ιστότοπου στον κάδο/);
      await openDialog(page).getByRole("button", { name: "Μεταφορά στον κάδο", exact: true }).click();
      await page.waitForURL(/\/restoria\?trashed=/, { timeout: 30_000 });
      // RS-UI-E01: the toast of the move stays (it holds «Επαναφορά»), so on a phone it may lie over none of the page's
      // controls, the trash under it included.
      const toast = page.locator(".cp-toast-place .cp-notice.kit-toast");
      await toast.waitFor();
      await page.locator("section.cp-trash summary").waitFor();
      const covered = await toast.evaluate((box) => {
        const own = box.getBoundingClientRect();
        return [...document.querySelectorAll(".cp-dashboard :is(a[href], button, input, select, summary)")]
          .filter((control) => !control.closest(".cp-toast-place"))
          .filter((control) => {
            const other = control.getBoundingClientRect();
            return other.width > 0 && other.height > 0 && other.left < own.right && other.right > own.left && other.top < own.bottom && other.bottom > own.top;
          })
          .map((control) => control.textContent.trim() || control.getAttribute("aria-label") || control.tagName);
      });
      assert(covered.length === 0, `the toast lies over the page's controls: ${covered.join(", ")}`);
    });

    // UXF-29, R-017: the permanent delete asks for the typed name (this walk was the practice site's until RS-NO-PRACTICE).
    await step(run, page, "phone: «Οριστική διαγραφή» from the trash waits for the site's name, then removes it for good", async () => {
      const trash = page.locator("section.cp-trash details");
      if (!(await trash.evaluate((node) => node.open))) await trash.locator("summary").click();
      const deleteForever = page.getByRole("button", { name: `Οριστική διαγραφή του «${site.name}»`, exact: true });
      await deleteForever.click();
      const forever = openDialog(page);
      const confirmForever = forever.getByRole("button", { name: "Οριστική διαγραφή", exact: true });
      assert(await confirmForever.isDisabled(), "«Οριστική διαγραφή» is enabled before the name is typed");
      await forever.getByRole("textbox").fill(site.name);
      await confirmForever.click();
      await deleteForever.waitFor({ state: "detached" });
      // Gone for good: nothing left for the cleanup (and no false «not found» warning).
      run.created.delete(site.slug);
    });
  } finally {
    await context.close();
  }
}

// --- Cleanup and main ----------------------------------------------------------------------------------------

/** Move every site this run made to the trash (404 = already there), then remove those trash entries. */
async function cleanup(run, browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${run.config.baseUrl}/restoria`);
    for (const slug of run.created) {
      const answer = await api(page, "DELETE", `/restoria/api/sites/${slug}`);
      if (answer.status !== 200 && answer.status !== 404) console.warn(`[cleanup] DELETE ${slug} answered ${answer.status}`);
    }
    // The «Πελάτες» records this run made (in the editor's own data folder; a client's site is never deleted with him).
    for (const id of run.clients) {
      const answer = await api(page, "DELETE", `/restoria/api/clients/${id}`);
      if (answer.status !== 200 && answer.status !== 404) console.warn(`[cleanup] DELETE client ${id} answered ${answer.status}`);
    }
  } catch (error) {
    console.warn(`[cleanup] could not reach the editor: ${error?.message ?? error}`);
  } finally {
    await context.close();
  }
  if (run.config.keepTrash) return;
  const removed = purgeOwnTrash(run.config.sitesDir, run.stamp);
  const left = [...run.created].filter((slug) => !removed.some((entry) => trashEntrySlug(entry) === slug));
  console.log(`[cleanup] removed ${removed.length} trash entr${removed.length === 1 ? "y" : "ies"} from ${run.config.sitesDir}`);
  if (left.length) console.warn(`[cleanup] not found there (another sites folder?): ${left.join(", ")} — remove them from its .trash by hand.`);
}

function readConfig(options) {
  const sitesDir = resolve(process.env.E2E_SITES_DIR || process.env.RESTORIA_SITES_DIR);
  const browser = browserPaths(process.env);
  // Missing Chrome (a Linux runner has no Windows path): look for another installed one before giving up.
  const chromePath = existsSync(browser.chromePath) ? browser.chromePath : (installedBrowser(process.env, existsSync) ?? browser.chromePath);
  const drkPath = resolve(process.env.DRK_PATH ?? join(REPO_ROOT, "..", "dr-deigmatias"));
  return {
    ...options,
    baseUrl: (process.env.BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, ""),
    playwrightCore: browser.playwrightCore,
    chromePath,
    noSandbox: process.env.E2E_NO_SANDBOX === "1",
    drkPath,
    // CI has no dr-deigmatias folder: its read-only steps and fingerprint check are skipped then.
    drkAvailable: existsSync(drkPath),
    baselineDir: resolve(process.env.DRK_BASELINE_DIR ?? join(REPO_ROOT, "..", "plans", "34-editor-cms-completion", "baseline")),
    sitesDir,
  };
}

/** One full run: scenarios, cleanup, then the dr-deigmatias comparison. Returns whether it passed. */
async function runOnce(config, playwright, index) {
  const stamp = runStamp(new Date());
  console.log(`\nRun ${index} — stamp ${stamp}, ${config.baseUrl}`);
  const atStart = config.drkAvailable ? captureFingerprint(config.drkPath) : null;
  const browser = await playwright.chromium.launch({
    executablePath: config.chromePath,
    headless: !config.headed,
    args: config.noSandbox ? ["--no-sandbox"] : [],
  });
  let passed = true;
  const runs = [];
  try {
    for (const [label, scenario] of [
      ["desktop", desktopScenario],
      ["phone", phoneScenario],
    ]) {
      if (config.only && config.only !== label) continue;
      const run = createRun(config, stamp, label);
      runs.push(run);
      console.log(`Scenario ${label}`);
      try {
        await scenario(run, browser);
      } catch (error) {
        passed = false;
        // A failed step has printed its error already; one thrown between steps would otherwise fail the run with no reason.
        if (!run.steps.some((entry) => !entry.ok)) console.error(`  FAIL ${label}, between steps: ${error?.stack ?? error}`);
      } finally {
        await cleanup(run, browser);
      }
    }
  } finally {
    await browser.close();
  }
  const problems = atStart ? checkDrDeigmatias(config, atStart) : [];
  if (!atStart) {
    console.log(`[drk] skipped: no dr-deigmatias folder at ${config.drkPath}.`);
  } else if (problems.length) {
    passed = false;
    console.error(`[drk] dr-deigmatias CHANGED:\n  ${problems.join("\n  ")}`);
  } else {
    console.log("[drk] dr-deigmatias unchanged (git state and every tracked file).");
  }
  const failed = runs.flatMap((run) => run.steps.filter((entry) => !entry.ok).map((entry) => `${run.label}: ${entry.name}`));
  console.log(`Run ${index}: ${passed ? "PASSED" : "FAILED"}${failed.length ? ` (${failed.join("; ")})` : ""} — screenshots in ${join(e2eOutDir(process.env, process.platform, homedir(), tmpdir()), stamp)}`);
  return passed;
}

async function main() {
  const envProblem = sitesDirEnvProblem(process.env);
  if (envProblem) {
    console.error(envProblem);
    process.exit(2);
  }
  const config = readConfig(parseArgs(process.argv.slice(2)));
  const sitesProblem = sitesDirProblem(config.sitesDir, REPO_ROOT);
  if (sitesProblem) {
    console.error(sitesProblem);
    process.exit(2);
  }
  assert(existsSync(config.chromePath), `Chrome not found at ${config.chromePath} (set CHROME_PATH)`);
  const playwright = loadPlaywright(config);
  let allPassed = true;
  for (let index = 1; index <= config.runs; index++) {
    const passed = await runOnce(config, playwright, index);
    allPassed = allPassed && passed;
    // A one-second gap so the next run's stamp, and so its folder names, differ.
    await new Promise((done) => setTimeout(done, 1_100));
  }
  console.log(allPassed ? "\nE2E PASSED" : "\nE2E FAILED");
  process.exit(allPassed ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

// --- UXF2 V3-4: bar and menu words ------------------------------------------------------------------------------------

/** The bar and the toolbar say their words: «Κείμενα:», the chip's state, no «Ctrl K» under 1440 px, the tools' words, Esc on a tip. */
async function barWordsSteps(run, page, siteA) {
  await step(run, page, "V3-4: «Κείμενα:» on the bar at 1280 px and in the toolbar row at 1000 px; «Ctrl K» only from 1440 px; the chip shows its state in words or not at all", async () => {
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    try {
      await page.setViewportSize({ width: 1280, height: DESKTOP.height });
      await page.locator(".editor-taskbar .editor-texts-name").waitFor();
      assert(((await page.locator(".editor-taskbar .editor-texts-name").innerText()) ?? "").trim() === "Κείμενα:", "the bar's site-text switch lacks «Κείμενα:» at 1280 px");
      assert(!(await page.locator(".editor-command-field .kit-keycaps").isVisible()), "«Ctrl K» shows in the command field at 1280 px");
      const chip = page.locator("[data-announcement-pill]");
      const chipOn = (await chip.getAttribute("data-on")) === "true";
      if (chipOn) assert(((await chip.innerText()) ?? "").includes("Ανακοίνωση ενεργή"), "the on chip does not say «Ανακοίνωση ενεργή» at 1280 px");
      else assert(!(await chip.isVisible()), "the off chip is shown at 1280 px");
      await page.setViewportSize({ width: 1000, height: DESKTOP.height });
      await page.locator(".editor-toolbar .editor-texts-name").waitFor();
      assert(await page.locator(".editor-toolbar .editor-texts-name").isVisible(), "the toolbar row's site-text switch lacks «Κείμενα:» at 1000 px");
      await page.setViewportSize({ width: 1600, height: DESKTOP.height });
      await page.locator(".editor-command-field .kit-keycaps").waitFor();
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });
  await step(run, page, "V3-4: the tools keep their words at 700 px; under 600 px Esc on a focused tool hides its tip and leaving the tool brings it back", async () => {
    try {
      await page.setViewportSize({ width: 700, height: DESKTOP.height });
      const outline = page.locator("[data-outline-button]");
      assert(await outline.locator(".editor-tool-word").isVisible(), "«Ενότητες» has no visible word at 700 px");
      assert(await page.locator("[data-site-settings-button] .editor-tool-short").isVisible(), "«Ρυθμίσεις» has no visible word at 700 px");
      await page.setViewportSize({ width: 500, height: DESKTOP.height });
      await outline.focus();
      await page.keyboard.press("Escape");
      await waitUntil(async () => (await outline.getAttribute("data-tip-hidden")) !== null, "Esc to hide the tool's tip");
      await outline.blur();
      await waitUntil(async () => (await outline.getAttribute("data-tip-hidden")) === null, "the tip to come back after the focus left");
    } finally {
      await page.setViewportSize(DESKTOP);
    }
  });
  await step(run, page, "V3-4 review: with the chip on and a 40-letter name the bar stays on screen at 1024, 1200, 1280 and 1600 px (the name gives way, ending in «…»)", async () => {
    try {
      // The CSS alone is under test: the chip's state, the name, the badge and the long publish label are set on the
      // drawn bar (the worst case), then the page is loaded again. Without the badge the bar fits even when the name never shrinks.
      await page.evaluate(() => {
        document.querySelector("[data-announcement-pill]")?.setAttribute("data-on", "true");
        const title = document.querySelector(".editor-taskbar .editor-title");
        if (title) title.textContent = "Οδοντιατρείο Παπαδόπουλος και Συνεργάτες";
        const publish = document.querySelector(".editor-taskbar [data-publish]");
        if (publish) publish.textContent = "Πρώτη δημοσίευση…";
        const split = document.querySelector(".editor-taskbar .editor-publish-split");
        if (split && !document.querySelector(".editor-taskbar .editor-missing-badge")) {
          const badge = document.createElement("button");
          badge.type = "button";
          badge.className = "editor-missing-badge";
          badge.innerHTML = '<svg width="18" height="18" aria-hidden="true"></svg><span class="editor-missing-wide">Τι λείπει: 3</span><span class="editor-missing-short">3 λείπουν</span><span class="editor-missing-count" aria-hidden="true">3</span>';
          split.before(badge);
        }
      });
      assert(await page.locator(".editor-taskbar .editor-missing-badge").isVisible(), "the missing badge is drawn for the worst case");
      for (const width of [1024, 1200, 1280, 1600]) {
        await page.setViewportSize({ width, height: DESKTOP.height });
        const sizes = await page.evaluate(() => {
          const publish = document.querySelector(".editor-taskbar .editor-publish-split, .editor-taskbar > .button-primary")?.getBoundingClientRect();
          const chip = document.querySelector("[data-announcement-pill] .editor-pill-short")?.getBoundingClientRect();
          const title = document.querySelector(".editor-taskbar .editor-title")?.getBoundingClientRect();
          return { pageWidth: document.documentElement.scrollWidth, viewport: window.innerWidth, publishRight: publish?.right ?? Infinity, chipWidth: chip?.width ?? 0, titleWidth: title?.width ?? 0 };
        });
        const at = `at ${width} px`;
        assert(sizes.pageWidth <= sizes.viewport, `${at} the page scrolls sideways (${sizes.pageWidth} > ${sizes.viewport})`);
        assert(sizes.publishRight <= sizes.viewport, `${at} the publish button is off screen (${sizes.publishRight})`);
        if (width < 1800) assert(sizes.chipWidth > 0, `${at} the on chip's words are not drawn`);
        assert(sizes.titleWidth >= 80, `${at} the site's name keeps only ${sizes.titleWidth} px`);
        if (width === 1024) assert(sizes.titleWidth < 256, `${at} the long name did not give way (${sizes.titleWidth} px)`);
      }
    } finally {
      await page.setViewportSize(DESKTOP);
      await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
      await waitForPreview(page);
    }
  });
}
