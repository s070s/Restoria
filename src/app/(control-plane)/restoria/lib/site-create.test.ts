import assert from "node:assert/strict";
import nodeFs, { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { clientFilesDir } from "./client-files";
import { INTAKE_ORIGIN, JSON_ORIGIN, QUICKSTART_ORIGIN, SAMPLE_ORIGIN, WIZARD_ORIGIN } from "./dashboard-copy";
import { createSiteFromBody } from "./site-create";
import { listSites, SiteError } from "./sites";

/** What the sites route and «Δείγμα ιστότοπου από την εγγραφή» share: one function from the request body to a site. */

function workspace(t: TestContext): string[] {
  const base = mkdtempSync(join(tmpdir(), "restoria-site-create-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return [];
}

const PRESET = { presetVersion: 1, vertical: "doctor", displayName: "Ιατρείο Α", slug: "dr-a", practice: { name: "Ιατρείο Α" } };

test("a site from the doctor example: made, its backup queued, no client file and no preset answer", (t) => {
  const backups = workspace(t);
  const created = createSiteFromBody({ slug: "dr-a", displayName: "Ιατρείο Α", source: { kind: "example", name: "doctor" } }, { scheduleBackup: (slug) => backups.push(slug) });
  assert.equal(created.site.slug, "dr-a");
  assert.equal(created.url, "/restoria/sites/dr-a");
  assert.equal("preset" in created, false);
  assert.equal("clientFile" in created, false);
  assert.deepEqual(backups, ["dr-a"]);
  assert.equal(listSites().length, 1);
});

test("a site from a preset with saveClientFile: the preset answer and the kept file's path come back", (t) => {
  const backups = workspace(t);
  const created = createSiteFromBody({ slug: "dr-a", displayName: "Ιατρείο Α", source: { kind: "preset", preset: PRESET }, saveClientFile: true }, { scheduleBackup: (slug) => backups.push(slug) });
  assert.ok(created.preset && created.preset.unfilled.includes("practice.doctorName"));
  assert.equal(created.clientFile, join(clientFilesDir(), "dr-a.json"));
  assert.ok(existsSync(join(clientFilesDir(), "dr-a.json")));
  assert.deepEqual(backups, ["dr-a"]);
  const without = createSiteFromBody({ slug: "dr-b", displayName: "Ιατρείο Β", source: { kind: "preset", preset: { ...PRESET, slug: "dr-b" } } }, { scheduleBackup: () => {} });
  assert.equal("clientFile" in without, false, "no file unless the body asked");
});

test("AUD-17-a-004: a kept client file is never left half-written", (t) => {
  workspace(t);
  const realRename = nodeFs.renameSync;
  let failed = false;
  t.mock.method(nodeFs, "renameSync", (...args: Parameters<typeof realRename>) => {
    // Only the first rename into the clients folder fails; the site's own files are written first and must pass.
    if (!failed && String(args[1]).startsWith(clientFilesDir())) {
      failed = true;
      throw Object.assign(new Error("EIO: i/o error, rename"), { code: "EIO" });
    }
    return realRename(...args);
  });
  syncBuiltinESMExports();
  try {
    const created = createSiteFromBody({ slug: "dr-a", displayName: "Ιατρείο Α", source: { kind: "preset", preset: PRESET }, saveClientFile: true }, { scheduleBackup: () => {} });
    assert.ok(failed, "the rename was reached");
    assert.equal(created.clientFile, null, "the file could not be kept, so no path comes back");
    assert.deepEqual(readdirSync(clientFilesDir()), [], "no dr-a.json and no *.tmp-* remain");
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("a refused body or a taken folder throws a SiteError and queues nothing", (t) => {
  const backups = workspace(t);
  const deps = { scheduleBackup: (slug: string) => backups.push(slug) };
  assert.throws(() => createSiteFromBody({ slug: "dr-a", displayName: "A", source: { kind: "preset", preset: { ...PRESET, vertical: "salon" } } }, deps), SiteError);
  createSiteFromBody({ slug: "dr-a", displayName: "A", source: { kind: "example", name: "doctor" } }, deps);
  assert.throws(() => createSiteFromBody({ slug: "dr-a", displayName: "A", source: { kind: "example", name: "doctor" } }, deps), (error) => error instanceof SiteError && error.code === "exists");
  assert.deepEqual(backups, ["dr-a"], "only the one site that was made");
});

test("a preset's origin: only «intake» is kept as the site's source.ref; any other value, or none, leaves it empty (UX-024)", (t) => {
  workspace(t);
  const deps = { scheduleBackup: () => {} };
  const refOf = (slug: string, origin?: unknown) => {
    const made = createSiteFromBody({ slug, displayName: "Ιατρείο", source: { kind: "preset", preset: { ...PRESET, slug }, ...(origin === undefined ? {} : { origin }) } }, deps);
    return made.site.source;
  };
  assert.deepEqual(refOf("dr-a", INTAKE_ORIGIN), { kind: "preset", ref: INTAKE_ORIGIN });
  assert.deepEqual(refOf("dr-b"), { kind: "preset", ref: null });
  assert.deepEqual(refOf("dr-c", "somewhere"), { kind: "preset", ref: null });
  // UXF2-B8-B (B8-02): every door of a new site keeps its own origin; the stored value is the origin itself.
  assert.deepEqual(refOf("dr-d", WIZARD_ORIGIN), { kind: "preset", ref: "wizard" });
  assert.deepEqual(refOf("dr-e", QUICKSTART_ORIGIN), { kind: "preset", ref: "quickstart" });
  assert.deepEqual(refOf("dr-f", SAMPLE_ORIGIN), { kind: "preset", ref: "sample" });
  assert.deepEqual(refOf("dr-g", JSON_ORIGIN), { kind: "preset", ref: "json" });
});
