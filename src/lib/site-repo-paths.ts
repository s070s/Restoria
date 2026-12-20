/**
 * Values shared by the control plane and the engine's tests (plan 43): the tests read them without importing
 * `(control-plane)` code, which the site build moves aside. The control-plane modules re-export them.
 *
 * `RESTORIA_ONLY_PATHS`: the engine files a client repository never carries (`provisioning/repo-seed.ts` explains
 * each). Since plan 45 (E7) that includes the Owner's whole control plane — the client list, provisioning and publishing
 * (`src/app/(control-plane)`) — and the local editor's own scripts and their tests: «Restoria remains the
 * Manufacturer's» (agreement §6), so a handed-over or leaked site repository never carries the product. A site's build,
 * its Worker and its own `/admin` import none of them (`site-repo-paths.test.ts` checks). `UNPROVISIONED_PLACEHOLDER`: the value `wrangler.jsonc` holds until provisioning fills it
 * (`provisioning/wrangler-config.ts`).
 */
export const RESTORIA_ONLY_PATHS: readonly string[] = [
  ".github/workflows/ci.yml",
  ".github/dependabot.yml",
  "templates",
  // The Owner's control plane (plan 45, E7). The site build already ran without it (`scripts/build-client.mjs`).
  "src/app/(control-plane)",
  // The local editor's launcher, build, lock, packaging and E2E run, its shortcut icon writer, and their tests.
  "Restoria.cmd",
  "tsconfig.editor.json",
  // The Owner's encrypted backup of his own PC (plan 53, OPS-011): it names the Owner's repositories and folders.
  "scripts/backup-owner-data.ps1",
  "scripts/browser-paths.mjs",
  "scripts/check-dead-space.mjs",
  "scripts/check-section-focus.mjs",
  // The Owner's cleanup of old e2e output in his data/ folder (RS-SIZE-SLIM): a site has no such folder.
  "scripts/clean-e2e-leftovers.mjs",
  "scripts/e2e-editor.mjs",
  "scripts/e2e-steps",
  "scripts/editor.mjs",
  "scripts/editor-build-stamp.mjs",
  "scripts/editor-lock.mjs",
  "scripts/engine-ci-state.mjs",
  "scripts/ico-writer.mjs",
  // The editor-label check and the keep-set rules: they test and sort the editor, so a site never runs them (RS-SITE-LEAN-FILES).
  "scripts/lint-editor-labels.mjs",
  "scripts/site-keep-set.mjs",
  "scripts/installed-packages.mjs",
  "scripts/launch-editor.ps1",
  "scripts/make-icon.mjs",
  "scripts/measure-editor-reload.mjs",
  "scripts/measure-hero-contrast.mjs",
  "scripts/make-shortcut.ps1",
  "scripts/package-editor.mjs",
  "scripts/package-editor-files.mjs",
  "scripts/scale-fleet.mjs",
  "scripts/fleet-health.mjs",
  "scripts/renewals.mjs",
  // The Owner's daily encrypted backup of the client list (RS-SCALE-05): it names the Owner's organisation and folders.
  "scripts/client-backup.mjs",
  // The Owner's measuring of a site's Cloudflare build phases (RS-P62-BUILDSPEED-b): it reads his publishing key.
  "scripts/build-phases.mjs",
  // The technician's switch of a site to the direct road (RS-SCALE-10): a site repository carries no such switch.
  "scripts/site-direct-deploy.mjs",
  "scripts/snapshot-database.mjs",
  "scripts/zip-writer.mjs",
  "src/lib/e2e-editor.test.ts",
  "src/lib/editor-build-stamp.test.ts",
  "src/lib/editor-lock.test.ts",
  "src/lib/ico-writer.test.ts",
  "src/lib/installed-packages.test.ts",
  "src/lib/measure-hero-contrast.test.ts",
  "src/lib/package-editor.test.ts",
  "src/lib/site-keep-set.test.ts",
  "src/lib/snapshot-database.test.ts",
  "src/lib/client-backup.test.ts",
  "src/lib/build-phases-script.test.ts",
  "src/lib/site-direct-deploy.test.ts",
  "src/lib/clean-e2e-leftovers.test.ts",
  // Every manual of the Owner and the colleagues who run the local editor (plan 53, OPS-011; plan 68): the editor guide, the
  // Greek everyday guide, the client delivery playbook, the motion audit, the new-client checklist, quickstart and human-only
  // steps. They name the studio's accounts and clients, so a client's repository never carries them. A site keeps README,
  // docs/developer/ (DEVELOPER-GUIDE, TAKEOVER, CONTENT-SCHEMA, and ACCESS-MODEL and RUNBOOK, which TAKEOVER's steps point
  // into) and docs/doctor/ (ΟΔΗΓΟΣ-ΙΑΤΡΟΥ).
  "docs/owner",
  // The commands of the Owner's own steps (the owner pages link here): the Owner's, so a client's repository never carries them.
  "docs/developer/OWNER-COMMANDS",
  // Checks the publishing docs above, so it fails in a site repository that does not carry them.
  "src/lib/publish-docs.test.ts",
  // The unchanged-sites check (RS-UPG-GUARD): it pins the engine's own doctor example, never a site's pages.
  "scripts/css-rules.mjs",
  "scripts/pinned-pages.mjs",
  "src/lib/css-rules.test.ts",
  "src/lib/pinned-pages.test.ts",
  "src/lib/test-fixtures/pinned-pages",
];

/**
 * npm scripts that only run a Restoria-only file (plan 53, OPS-011): the seed and the engine upgrade drop them from a
 * site's `package.json`, so a developer who takes a site over never meets a script that fails with «Cannot find
 * module».
 */
export const RESTORIA_ONLY_NPM_SCRIPTS: readonly string[] = ["editor", "editor:dev", "shortcut", "backup", "package-editor", "measure:reload", "fleet-health", "renewals", "client-backup", "client-backup:passphrase", "client-restore", "lint:editor-labels", "typecheck"];

/** `package.json`'s text without `RESTORIA_ONLY_NPM_SCRIPTS` (same line endings), or the same text when none is there. */
export function withoutRestoriaOnlyScripts(packageJsonText: string): string {
  const parsed = JSON.parse(packageJsonText) as { scripts?: Record<string, string> };
  const scripts = parsed.scripts;
  if (!scripts || !RESTORIA_ONLY_NPM_SCRIPTS.some((name) => name in scripts)) return packageJsonText;
  for (const name of RESTORIA_ONLY_NPM_SCRIPTS) delete scripts[name];
  // npm's own layout: two spaces and a final newline.
  const text = `${JSON.stringify(parsed, null, 2)}\n`;
  return packageJsonText.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text;
}

export const UNPROVISIONED_PLACEHOLDER = "REPLACE-AT-PROVISIONING";
