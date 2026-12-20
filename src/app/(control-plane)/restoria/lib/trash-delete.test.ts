import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs, { closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { DELETE as deleteAll } from "../api/trash/route";
import { DELETE as deleteOne } from "../api/trash/[entry]/route";
import { acquireSiteLock } from "../publish/lock";
import { createSite, deleteTrashEntry, listTrash, readSite, restoreSite, SiteError, trashSite, type TrashEntry } from "./sites";

/**
 * Permanent delete from the dashboard's «Κάδος» (plan 41): only an entry folder directly in `.trash` is removed,
 * never a link or anything a link points to (a linked site's repository included); a folder in use or under its
 * folder name's lock stays whole; the routes keep the write guard. Every repository here is a temp fixture, never a
 * real one.
 */

const ORIGIN = "http://127.0.0.1:3200";
const DOCTOR_EXAMPLE = join(process.cwd(), "content", "examples", "doctor.content.json");

/** A fresh temp sites root and repos folder (for the locks), both removed afterwards without following a link. */
function workspace(t: TestContext): { base: string; root: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-trash-delete-"));
  const root = join(base, "sites");
  const previous = { sites: process.env.RESTORIA_SITES_DIR, repos: process.env.RESTORIA_REPOS_DIR };
  process.env.RESTORIA_SITES_DIR = root;
  process.env.RESTORIA_REPOS_DIR = join(base, "repos");
  t.after(() => {
    restoreEnv("RESTORIA_SITES_DIR", previous.sites);
    restoreEnv("RESTORIA_REPOS_DIR", previous.repos);
    removeLinks(base);
    rmSync(base, { recursive: true, force: true });
  });
  return { base, root };
}

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

/** Remove every link below `dir` (never following one) so the temp base can be deleted safely. */
function removeLinks(dir: string): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (!stat.isSymbolicLink()) {
      if (stat.isDirectory()) removeLinks(path);
      continue;
    }
    try {
      unlinkSync(path);
    } catch {
      rmdirSync(path);
    }
  }
}

/** A directory link that needs no privilege on Windows (a junction) and is a plain symlink elsewhere. */
const linkDir = (target: string, path: string) => symlinkSync(target, path, "junction");

/** A stand-in for an existing repository (like dr-deigmatias), outside the sites root. */
function repoFixture(base: string): string {
  const repo = join(base, "linked-repo");
  mkdirSync(join(repo, "content", "media"), { recursive: true });
  writeFileSync(join(repo, "content", "content.json"), readFileSync(DOCTOR_EXAMPLE));
  writeFileSync(join(repo, "content", "media", "a.txt"), "keep me");
  return repo;
}

/** Every path below `dir` with its file's SHA-256: what must stay byte for byte. */
function fingerprint(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      const rel = relative(dir, path);
      if (lstatSync(path).isDirectory()) {
        out[rel] = "dir";
        walk(path);
      } else {
        out[rel] = createHash("sha256").update(readFileSync(path)).digest("hex");
      }
    }
  };
  walk(dir);
  return out;
}

function rejects(run: () => unknown, code: string, status: number): SiteError {
  let caught: unknown;
  try {
    run();
  } catch (err) {
    caught = err;
  }
  assert.ok(caught instanceof SiteError, `expected SiteError ${code}, got ${String(caught)}`);
  assert.equal(caught.code, code, caught.message);
  assert.equal(caught.status, status);
  return caught;
}

const blank = (slug: string, displayName = slug) => createSite({ slug, displayName, source: { kind: "blank", vertical: "doctor" } });

const writeRequest = (headers: Record<string, string> = { Host: "127.0.0.1:3200", Origin: ORIGIN }) =>
  new Request(`${ORIGIN}/restoria/api/trash`, { method: "DELETE", headers });
/** «Άδειασμα κάδου» as the dashboard sends it: the entries the Owner was asked about (CP2-01). */
const emptyRequest = (entries: unknown, headers: Record<string, string> = { Host: "127.0.0.1:3200", Origin: ORIGIN, "Content-Type": "application/json" }) =>
  new Request(`${ORIGIN}/restoria/api/trash`, { method: "DELETE", headers, body: JSON.stringify({ entries }) });
const entryParams = (entry: string) => ({ params: Promise.resolve({ entry }) });

test("a permanent delete removes the whole entry folder, history included, and leaves a live site of the same name", (t) => {
  const { root } = workspace(t);
  blank("dr-a", "Ιατρείο Α");
  const trashed = trashSite("dr-a");
  assert.ok(existsSync(join(root, ".trash", trashed.entry, ".history")), "the history lives inside the entry");
  const live = blank("dr-a", "Νέο Ιατρείο Α");

  const deleted = deleteTrashEntry(trashed.entry);
  assert.equal(deleted.displayName, "Ιατρείο Α");
  assert.ok(!existsSync(join(root, ".trash", trashed.entry)));
  assert.deepEqual(readdirSync(join(root, ".trash")), [], "no half-removed folder is left");
  assert.deepEqual(listTrash(), []);
  assert.equal(readSite("dr-a").meta.siteId, live.siteId, "the live site of the same folder name is untouched");
  rejects(() => deleteTrashEntry(trashed.entry), "not_found", 404);
});

test("the path guard: bad names, a link as the entry and a link inside it are refused, and nothing they point to changes", (t) => {
  const { base, root } = workspace(t);
  const outside = repoFixture(base);
  const before = fingerprint(outside);
  blank("keep");
  const kept = trashSite("keep");

  for (const entry of [
    "../linked-repo--20260101T000000000Z",
    "..%2Flinked-repo--20260101T000000000Z",
    `${outside}--20260101T000000000Z`,
    outside,
    "keep",
    ".trash",
    `${kept.entry}/..`,
    `${kept.entry}\\..`,
    `.deleting-${kept.entry}`,
  ]) {
    rejects(() => deleteTrashEntry(entry), "invalid_request", 400);
  }

  // The entry itself is a junction to a folder outside the trash.
  const linkEntry = "evil--20260101T000000000Z";
  linkDir(outside, join(root, ".trash", linkEntry));
  rejects(() => deleteTrashEntry(linkEntry), "invalid_request", 400);
  assert.ok(lstatSync(join(root, ".trash", linkEntry)).isSymbolicLink(), "the link stays where it was");

  // A real entry folder holding a junction to the outside folder.
  blank("inner");
  const inner = trashSite("inner");
  linkDir(outside, join(root, ".trash", inner.entry, "content", "media", "elsewhere"));
  const refused = rejects(() => deleteTrashEntry(inner.entry), "unsafe_link", 400);
  assert.match(refused.message, /κάδο/);
  assert.ok(existsSync(join(root, ".trash", inner.entry, "site.json")), "the entry stays whole");

  assert.deepEqual(fingerprint(outside), before, "nothing outside the trash changed");
  assert.ok(existsSync(join(root, ".trash", kept.entry)), "the other entry is still there");
});

test("a linked site's entry deletes only its link record, never the repository folder it names", (t) => {
  const { base, root } = workspace(t);
  const repo = repoFixture(base);
  const before = fingerprint(repo);
  createSite({ slug: "linked", displayName: "Συνδεδεμένος", source: { kind: "link", path: repo } });
  const trashed = trashSite("linked");
  const listed = listTrash();
  assert.equal(listed[0]?.linked, true, "the trash list knows it is a link record");

  deleteTrashEntry(trashed.entry);
  assert.ok(!existsSync(join(root, ".trash", trashed.entry)));
  assert.deepEqual(fingerprint(repo), before, "the repository is byte for byte as it was");
});

test("a folder left half-removed by a crash is finished first and never listed", (t) => {
  const { root } = workspace(t);
  blank("dr-b");
  const trashed = trashSite("dr-b");
  const leftover = join(root, ".trash", `.deleting-${trashed.entry}`);
  mkdirSync(join(leftover, "content"), { recursive: true });
  writeFileSync(join(leftover, "content", "x.txt"), "x");
  assert.deepEqual(listTrash().map((entry) => entry.entry), [trashed.entry], "the leftover is not an entry");
  deleteTrashEntry(trashed.entry);
  assert.deepEqual(readdirSync(join(root, ".trash")), []);
});

test("an entry another program holds open stays whole (Windows refuses the rename)", { skip: process.platform !== "win32" }, (t) => {
  const { root } = workspace(t);
  blank("dr-c");
  const trashed = trashSite("dr-c");
  const handle = openSync(join(root, ".trash", trashed.entry, "site.json"), "r");
  try {
    const refused = rejects(() => deleteTrashEntry(trashed.entry), "io_error", 500);
    assert.match(refused.message, /άλλο πρόγραμμα/);
  } finally {
    closeSync(handle);
  }
  assert.deepEqual(listTrash().map((entry) => entry.entry), [trashed.entry], "still listed, still whole");
  assert.ok(existsSync(join(root, ".trash", trashed.entry, "site.json")));
});

test("DELETE /restoria/api/trash/[entry]: the write guard, the answer, a bad name and a held lock", async (t) => {
  const { root } = workspace(t);
  blank("dr-d", "Ιατρείο Δ");
  const trashed = trashSite("dr-d");

  const noOrigin = await deleteOne(writeRequest({ Host: "127.0.0.1:3200" }), entryParams(trashed.entry));
  assert.equal(noOrigin.status, 403);
  const foreign = await deleteOne(writeRequest({ Host: "127.0.0.1:3200", Origin: "http://evil.example" }), entryParams(trashed.entry));
  assert.equal(foreign.status, 403);
  assert.ok(existsSync(join(root, ".trash", trashed.entry)), "a refused request removes nothing");

  const bad = await deleteOne(writeRequest(), entryParams("../dr-d--20260101T000000000Z"));
  assert.equal(bad.status, 400);

  const release = acquireSiteLock("dr-d", "publish");
  try {
    const busy = await deleteOne(writeRequest(), entryParams(trashed.entry));
    assert.equal(busy.status, 409);
    assert.ok(existsSync(join(root, ".trash", trashed.entry)), "nothing removed under a held lock");
  } finally {
    release();
  }

  const done = await deleteOne(writeRequest(), entryParams(trashed.entry));
  assert.equal(done.status, 200);
  const body = (await done.json()) as { ok: boolean; deleted: TrashEntry };
  assert.equal(body.ok, true);
  assert.equal(body.deleted.displayName, "Ιατρείο Δ");
  assert.deepEqual(listTrash(), []);

  const gone = await deleteOne(writeRequest(), entryParams(trashed.entry));
  assert.equal(gone.status, 404);
});

test("DELETE /restoria/api/trash: an entry restored while the bin empties is neither deleted nor kept (CP-SITES-05)", async (t) => {
  workspace(t);
  blank("dr-h", "Ιατρείο Η");
  blank("dr-i", "Ιατρείο Θ");
  const restored = trashSite("dr-h");
  const trashed = trashSite("dr-i");

  // A backup holds dr-h's lock, so the empty waits for it; meanwhile the entry is restored.
  const release = acquireSiteLock("dr-h", "backup");
  const pending = deleteAll(emptyRequest([restored.entry, trashed.entry]));
  // Let the request list the bin and start waiting on the lock before the restore takes the entry.
  await new Promise((done) => setTimeout(done, 100));
  restoreSite(restored.entry);
  release();

  const response = await pending;
  assert.equal(response.status, 200);
  const body = (await response.json()) as { deleted: TrashEntry[]; kept: unknown[] };
  assert.deepEqual(body.deleted.map((entry) => entry.slug), ["dr-i"]);
  assert.deepEqual(body.kept, [], "the restored site is not reported as a refusal");
  assert.equal(readSite("dr-h").meta.displayName, "Ιατρείο Η", "the restored site is live");
});

/**
 * The trash entries' `site.json` files `run` reads (through `readFileSync`, which `sites.ts` uses for every read).
 * With `failFirstRead`, the first such read fails as a file held open by another program does.
 */
function trashSiteJsonReads(root: string, run: () => void, failFirstRead = false): string[] {
  const original = fs.readFileSync;
  const trash = join(root, ".trash");
  const read: string[] = [];
  let failed = !failFirstRead;
  const counting = ((path: fs.PathOrFileDescriptor, options?: unknown) => {
    if (typeof path === "string" && path.startsWith(trash) && path.endsWith("site.json")) {
      read.push(path);
      if (!failed) {
        failed = true;
        throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" });
      }
    }
    return original(path, options as never);
  }) as typeof fs.readFileSync;
  fs.readFileSync = counting;
  // `sites.ts` imports `readFileSync` by name: this carries the swap into that binding (and back below).
  syncBuiltinESMExports();
  try {
    run();
  } finally {
    fs.readFileSync = original;
    syncBuiltinESMExports();
  }
  return read;
}

test("listTrash does not keep the folder-name fallback of a site.json that failed to read once (CP-SITES-04)", (t) => {
  const { root } = workspace(t);
  blank("dr-l", "Ιατρείο Λ");
  const entry = trashSite("dr-l").entry;

  let failed: TrashEntry[] = [];
  trashSiteJsonReads(root, () => {
    failed = listTrash();
  }, true);
  assert.equal(failed[0].displayName, "dr-l", "the unreadable site.json is listed under its folder name");

  let next: TrashEntry[] = [];
  const reads = trashSiteJsonReads(root, () => {
    next = listTrash();
  });
  assert.equal(reads.length, 1, "the fallback was not cached: the file is read again");
  assert.equal(next[0].displayName, "Ιατρείο Λ", "and its real facts are listed");

  const again = trashSiteJsonReads(root, () => {
    listTrash();
  });
  assert.equal(again.length, 0, "the real facts are cached");
  assert.equal(entry, next[0].entry);
});

test("listTrash keeps each entry's facts between calls, and reads an entry again once its site.json changes (CP-SITES-04)", (t) => {
  const { root } = workspace(t);
  blank("dr-j", "Ιατρείο Ι");
  blank("dr-k", "Ιατρείο Κ");
  const changed = trashSite("dr-j");
  trashSite("dr-k");

  const first = listTrash();
  const secondReads = trashSiteJsonReads(root, () => {
    assert.deepEqual(listTrash(), first, "a second call answers the same");
  });
  assert.equal(secondReads.length, 0, "a second call reads no site.json");
  first[0].displayName = "changed by the caller";
  assert.deepEqual(listTrash().map((entry) => entry.displayName).sort(), ["Ιατρείο Ι", "Ιατρείο Κ"], "callers get copies");

  const file = join(root, ".trash", changed.entry, "site.json");
  writeFileSync(file, readFileSync(file, "utf8").replace("Ιατρείο Ι", "Ιατρείο Ιωάννου"));
  const editedReads = trashSiteJsonReads(root, () => {
    assert.deepEqual(listTrash().map((entry) => entry.displayName).sort(), ["Ιατρείο Ιωάννου", "Ιατρείο Κ"], "a changed site.json is read again");
  });
  assert.equal(editedReads.length, 1, "only the edited entry's site.json is read");

  deleteTrashEntry(changed.entry);
  assert.deepEqual(listTrash().map((entry) => entry.displayName), ["Ιατρείο Κ"], "a deleted entry leaves the list");
});

test("DELETE /restoria/api/trash: every entry goes, one that is refused stays and is named", async (t) => {
  const { base, root } = workspace(t);
  const outside = repoFixture(base);
  const before = fingerprint(outside);
  blank("dr-e");
  blank("dr-f");
  blank("dr-g", "Με συντόμευση");
  const first = trashSite("dr-e");
  const second = trashSite("dr-f");
  const linked = trashSite("dr-g");
  const asked = [first.entry, second.entry, linked.entry];
  linkDir(outside, join(root, ".trash", linked.entry, "elsewhere"));

  const refused = await deleteAll(emptyRequest(asked, { Host: "127.0.0.1:3200", "Content-Type": "application/json" }));
  assert.equal(refused.status, 403);
  assert.equal(listTrash().length, 3);

  const response = await deleteAll(emptyRequest(asked));
  assert.equal(response.status, 200);
  const body = (await response.json()) as { deleted: TrashEntry[]; kept: { entry: string; displayName: string; message: string }[] };
  assert.deepEqual(body.deleted.map((entry) => entry.slug).sort(), ["dr-e", "dr-f"]);
  assert.deepEqual(body.kept.map((entry) => entry.displayName), ["Με συντόμευση"]);
  assert.deepEqual(listTrash().map((entry) => entry.entry), [linked.entry]);
  assert.deepEqual(fingerprint(outside), before);
});

test("DELETE /restoria/api/trash: only the entries the Owner was asked about go; one trashed since stays and is reported (CP2-01)", async (t) => {
  const { root } = workspace(t);
  blank("dr-m", "Ιατρείο Μ");
  blank("dr-n", "Ιατρείο Ν");
  const asked = trashSite("dr-m");
  // Another tab trashes a site after the question was drawn, before the request arrives.
  const later = trashSite("dr-n");

  const response = await deleteAll(emptyRequest([asked.entry]));
  assert.equal(response.status, 200);
  const body = (await response.json()) as { deleted: TrashEntry[]; kept: unknown[]; notListed: TrashEntry[] };
  assert.deepEqual(body.deleted.map((entry) => entry.entry), [asked.entry]);
  assert.deepEqual(body.kept, []);
  assert.deepEqual(body.notListed.map((entry) => entry.entry), [later.entry], "the newer entry is reported as not asked about");
  assert.deepEqual(listTrash().map((entry) => entry.entry), [later.entry], "and it is still in the trash");
  assert.ok(existsSync(join(root, ".trash", later.entry, "site.json")));

  // An entry that was listed but is gone meanwhile is neither deleted nor kept.
  const gone = await deleteAll(emptyRequest([asked.entry, later.entry]));
  const goneBody = (await gone.json()) as { deleted: TrashEntry[]; kept: unknown[]; notListed: unknown[] };
  assert.deepEqual(goneBody.deleted.map((entry) => entry.entry), [later.entry]);
  assert.deepEqual([goneBody.kept, goneBody.notListed], [[], []]);
});

test("DELETE /restoria/api/trash: a body that is not sent as JSON is refused with 415 and deletes nothing (route-guards)", async (t) => {
  workspace(t);
  blank("dr-p", "Ιατρείο Π");
  trashSite("dr-p");
  const entry = listTrash()[0].entry;
  const headers = { Host: "127.0.0.1:3200", Origin: ORIGIN, "Content-Type": "text/plain" };
  const refused = await deleteAll(new Request(`${ORIGIN}/restoria/api/trash`, { method: "DELETE", headers, body: JSON.stringify({ entries: [entry] }) }));
  assert.equal(refused.status, 415);
  assert.deepEqual(await refused.json(), { error: "unsupported_media_type" });
  assert.equal(listTrash().length, 1, "nothing was deleted");
});

test("DELETE /restoria/api/trash: a request without a valid list of entries deletes nothing (CP2-01)", async (t) => {
  workspace(t);
  blank("dr-o", "Ιατρείο Ο");
  trashSite("dr-o");
  const headers = { Host: "127.0.0.1:3200", Origin: ORIGIN, "Content-Type": "application/json" };
  const noBody = await deleteAll(new Request(`${ORIGIN}/restoria/api/trash`, { method: "DELETE", headers }));
  assert.equal(noBody.status, 400);
  for (const entries of [undefined, "all", [42], ["../x--20260101T000000000Z"], Array.from({ length: 1001 }, () => "dr-o--20260101T000000000Z")]) {
    assert.equal((await deleteAll(emptyRequest(entries))).status, 400, JSON.stringify(entries)?.slice(0, 40));
  }
  assert.equal(listTrash().length, 1, "nothing was deleted");
});
