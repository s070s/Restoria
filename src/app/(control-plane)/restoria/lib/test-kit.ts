import fs, { mkdtempSync, rmSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import type { SiteSummary } from "./sites";

/* Test support shared by the control-plane tests (not a test file: the runner's globs match `*.test.ts` only). */

/** The files `run` reads below `root` (through `readFileSync`, which `sites.ts` uses for every synchronous read). */
export function filesReadBy(root: string, run: () => void): string[] {
  const original = fs.readFileSync;
  const read: string[] = [];
  const counting = ((path: fs.PathOrFileDescriptor, options?: unknown) => {
    if (typeof path === "string" && path.startsWith(root)) read.push(path);
    return original(path, options as never);
  }) as typeof fs.readFileSync;
  fs.readFileSync = counting;
  syncBuiltinESMExports();
  try {
    run();
  } finally {
    fs.readFileSync = original;
    syncBuiltinESMExports();
  }
  return read;
}

/** A temp base folder (named from `prefix`) with the editor's data folders pointed into it; put back when the test ends. */
export function tempWorkspace(t: TestContext, prefix: string): string {
  const base = mkdtempSync(join(tmpdir(), prefix));
  const names = { RESTORIA_SITES_DIR: "sites", RESTORIA_DATA_DIR: "data", RESTORIA_REPOS_DIR: "repos", RESTORIA_AUDIT_DIR: "audit", RESTORIA_SECRETS_FILE: "secrets.json" };
  const previous = new Map<string, string | undefined>();
  for (const [name, folder] of Object.entries(names)) {
    previous.set(name, process.env[name]);
    process.env[name] = join(base, folder);
  }
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(base, { recursive: true, force: true });
  });
  return base;
}

/** A site-list row created an hour and updated three minutes before `now`. */
export function siteSummary(slug: string, now: number, overrides: Partial<SiteSummary> = {}): SiteSummary {
  return {
    slug,
    siteId: `id-${slug}`,
    displayName: slug,
    vertical: "doctor",
    source: { kind: "example", ref: "doctor" },
    createdAt: new Date(now - 60 * 60_000).toISOString(),
    updatedAt: new Date(now - 3 * 60_000).toISOString(),
    revision: 2,
    link: null,
    readOnly: false,
    broken: null,
    ...overrides,
  };
}
