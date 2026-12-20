import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { test } from "node:test";
import { MANUALS } from "./docs-map";
import { RESTORIA_ONLY_NPM_SCRIPTS, RESTORIA_ONLY_PATHS, withoutRestoriaOnlyScripts } from "./site-repo-paths";

/**
 * A site repository is the engine without `RESTORIA_ONLY_PATHS` (plan 45, E7: the Owner's control plane and the local
 * editor's own scripts stay with the Owner). These checks run in the engine and in every site repository: nothing a
 * site keeps — its build, its Worker, its own `/admin` — may need a stripped file.
 */

const ROOT = process.cwd();
/** Where a site's code lives; generated and installed folders are not looked at. */
const SCANNED_FOLDERS = ["src", "scripts", "workers"];
const CODE_FILE = /\.(?:ts|tsx|mts|js|mjs)$/;
/** `from "…"`, `import("…")`, `require("…")` and `import "…"`. */
const SPECIFIER = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']([^"']+)["']/g;
/** The npm scripts a site's Cloudflare build and its `npm test` run. */
const SITE_NPM_SCRIPTS = ["postinstall", "prebuild", "build", "postbuild", "pretest", "test"];

function posix(path: string): string {
  return path.split(sep).join("/");
}

function isStripped(repoPath: string): boolean {
  return RESTORIA_ONLY_PATHS.some((path) => repoPath === path || repoPath.startsWith(`${path}/`));
}

function codeFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return codeFiles(path);
    return CODE_FILE.test(name) ? [path] : [];
  });
}

/** The repository path an import names (`@/…` or a relative path), or `null` for a package. */
function importedPath(file: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return `src/${specifier.slice(2)}`;
  if (!specifier.startsWith(".")) return null;
  return posix(relative(ROOT, join(dirname(file), specifier)));
}

test("no file a site repository keeps imports a Restoria-only path (its build, Worker and /admin run without them)", () => {
  const kept = SCANNED_FOLDERS.flatMap((folder) => codeFiles(join(ROOT, folder))).filter((file) => !isStripped(posix(relative(ROOT, file))));
  assert.ok(kept.length > 100, `files looked at: ${kept.length}`);
  const problems: string[] = [];
  for (const file of kept) {
    for (const match of readFileSync(file, "utf8").matchAll(SPECIFIER)) {
      const target = importedPath(file, match[1]);
      if (target !== null && isStripped(target)) problems.push(`${posix(relative(ROOT, file))} → ${match[1]}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the npm scripts a site builds and tests with use no Restoria-only script", () => {
  const scripts = (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
  for (const name of SITE_NPM_SCRIPTS) {
    const command = scripts[name] ?? "";
    for (const match of command.matchAll(/scripts\/[\w.-]+/g)) assert.ok(!isStripped(match[0]), `npm run ${name} uses ${match[0]}`);
  }
});

test("the npm scripts a site drops are exactly the ones that run a Restoria-only file (OPS-011)", () => {
  const scripts = (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
  for (const [name, command] of Object.entries(scripts)) {
    if (SITE_NPM_SCRIPTS.includes(name)) continue;
    const paths = [...command.matchAll(/(?:scripts\/[\w.-]+|workers\/[\w.-]+|tsconfig\.editor\.json)/g)].map((match) => match[0]);
    const runsStripped = paths.some(isStripped);
    assert.equal(RESTORIA_ONLY_NPM_SCRIPTS.includes(name), runsStripped, `npm run ${name}: ${command}`);
  }
});

test("withoutRestoriaOnlyScripts keeps npm's layout and line endings, and the rest of package.json", () => {
  const original = { name: "site", scripts: { build: "node scripts/build-client.mjs", editor: "node scripts/editor.mjs", backup: "x" }, dependencies: { next: "16" } };
  const text = `${JSON.stringify(original, null, 2)}\n`;
  const expected = `${JSON.stringify({ name: "site", scripts: { build: "node scripts/build-client.mjs" }, dependencies: { next: "16" } }, null, 2)}\n`;
  assert.equal(withoutRestoriaOnlyScripts(text), expected);
  assert.equal(withoutRestoriaOnlyScripts(text.replace(/\n/g, "\r\n")), expected.replace(/\n/g, "\r\n"));
  assert.equal(withoutRestoriaOnlyScripts(expected), expected, "nothing to drop: the same text");
});

test("the editor-label check is Restoria-only: its npm script is dropped from a site", () => {
  assert.ok(RESTORIA_ONLY_NPM_SCRIPTS.includes("lint:editor-labels"));
  const text = readFileSync(join(ROOT, "package.json"), "utf8");
  const stripped = JSON.parse(withoutRestoriaOnlyScripts(text)) as { scripts: Record<string, string> };
  assert.ok(!("lint:editor-labels" in stripped.scripts));
});

test("the Owner's control plane and the editor's own scripts are Restoria-only (agreement §6)", () => {
  for (const path of ["src/app/(control-plane)", "scripts/editor.mjs", "scripts/package-editor.mjs", "scripts/e2e-editor.mjs", "scripts/fleet-health.mjs", "scripts/client-backup.mjs", "Restoria.cmd", "scripts/backup-owner-data.ps1", "docs/owner"]) {
    assert.ok(RESTORIA_ONLY_PATHS.includes(path), path);
  }
  assert.ok(isStripped("docs/owner/NEW-CLIENT-CHECKLIST.md"), "the Owner's manuals stay out of a site");
  for (const id of ["editorGuide", "greekGuide", "playbook", "motionAudit"] as const) {
    assert.ok(isStripped(MANUALS[id]), `${MANUALS[id]} is in docs/owner, which a site never carries`);
  }
  // The site's own editor (`/admin`), its Worker and the build stay.
  for (const path of ["src/app/admin", "src/worker", "scripts/build-client.mjs", "src/lib/editor-mode.ts", "docs/developer/TAKEOVER/", MANUALS.doctorGuide, "docs/developer/CONTENT-SCHEMA/"]) {
    assert.ok(!isStripped(path), path);
  }
});
