import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import nodeFs, { type PathLike } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { errorSentence } from "@/lib/publish-status";
import { isSupportedVertical, type Content } from "@/lib/schema";
import { slugFormatProblem } from "@/lib/slug";
import {
  AUTO_SNAPSHOT_MIN_AGE_MS,
  createSite,
  listHistory,
  listSiteMedia,
  listSites,
  listTrash,
  META_BACKUP_FILE,
  PREVIOUS_DEPLOYS_KEY,
  readHistory,
  readSite,
  RENAME_RETRY_DELAYS_MS,
  renameSite,
  renameWithRetry,
  resolveSiteFile,
  restoreSite,
  saveSiteContent,
  newSiteFolderProblem,
  siteDir,
  SiteError,
  STALE_SAVE_LOCK_MS,
  sweepLeftovers,
  trashSite,
  updateSiteDeploy,
  validateSiteSlug,
  writeFileAtomic,
  writeSiteMedia,
  type SiteMeta,
} from "./sites";
import { FOLDER_TOO_SHORT, folderProblem } from "./dashboard-copy";
import { acquireSiteLock, withSiteLockAfterBackup } from "../publish/lock";
import { parseClientPresetText } from "./client-preset";
import { DAILY_WINDOW_MS, KEEP_SNAPSHOTS } from "./history-thinning";
import type { SiteErrorCode } from "./site-error";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";

/** The engine's template library (`templates/`) is not shipped to a site repository (`RESTORIA_ONLY_PATHS`). */
const TEMPLATES_SKIP = skipInSiteRepository("templates/ is engine-only and not shipped (RESTORIA_ONLY_PATHS)");

/**
 * The local sites workspace (plan 34, DESIGN §3.2): every operation round-trips in a temp sites root
 * (`RESTORIA_SITES_DIR`), and every refusal leaves the disk as it was. The linked repository is always a temp
 * fixture beside that root — never a real repository — whose bytes and mtimes are compared after each operation.
 */

const ENGINE = process.cwd();
const DOCTOR_EXAMPLE = join(ENGINE, "content", "examples", "doctor.content.json");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const pngDataUrl = (bytes: Buffer = PNG) => `data:image/png;base64,${bytes.toString("base64")}`;

/** A fresh temp base holding the sites root (`<base>/sites`, not created yet) and room for fixtures. */
function workspace(t: TestContext): { base: string; root: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-sites-"));
  const root = join(base, "sites");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    removeLinks(base);
    rmSync(base, { recursive: true, force: true });
  });
  return { base, root };
}

/** Remove every link below `dir` (never following one) so the temp base can be deleted safely. */
function removeLinks(dir: string): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) {
      try {
        unlinkSync(path);
      } catch {
        rmdirSync(path);
      }
    } else if (stat.isDirectory()) removeLinks(path);
  }
}

/** A directory link that needs no privilege on Windows (a junction) and is a plain symlink elsewhere. */
function linkDir(target: string, path: string): void {
  symlinkSync(target, path, "junction");
}

/** A stand-in for an existing repository (like dr-deigmatias): a document, media and public images. */
function linkedFixture(base: string, name = "linked-repo"): string {
  const repo = join(base, name);
  mkdirSync(join(repo, "content", "media", "gallery"), { recursive: true });
  mkdirSync(join(repo, "public", "images"), { recursive: true });
  copyFileSync(DOCTOR_EXAMPLE, join(repo, "content", "content.json"));
  writeFileSync(join(repo, "content", "media", "logo.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  writeFileSync(join(repo, "content", "media", "gallery", "a.png"), PNG);
  writeFileSync(join(repo, "content", "media", "_index.json"), "{}\n");
  writeFileSync(join(repo, "public", "images", "poster.jpg"), JPG);
  writeFileSync(join(repo, "public", "images", "intro.mp4"), "mp4");
  return repo;
}

/**
 * `dir` and every entry below it: relative path → kind and mtime, and for files their SHA-256. A folder's mtime
 * changes when an entry is created in it or removed, so a failed write that cleaned up its temp file still shows.
 */
function fingerprint(dir: string): Record<string, string> {
  const out: Record<string, string> = { ".": `dir ${lstatSync(dir).mtimeMs}` };
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      const stat = lstatSync(path);
      const rel = relative(dir, path).split("\\").join("/");
      if (stat.isDirectory()) {
        out[rel] = `dir ${stat.mtimeMs}`;
        walk(path);
      } else {
        out[rel] = `${createHash("sha256").update(readFileSync(path)).digest("hex")} ${stat.mtimeMs}`;
      }
    }
  };
  walk(dir);
  return out;
}

function rejects(run: () => unknown, code: SiteErrorCode, status?: number): SiteError {
  let caught: unknown;
  try {
    run();
  } catch (err) {
    caught = err;
  }
  assert.ok(caught instanceof SiteError, `expected SiteError ${code}, got ${String(caught)}`);
  assert.equal(caught.code, code, caught.message);
  if (status !== undefined) assert.equal(caught.status, status);
  return caught;
}

const blank = (slug: string, displayName = slug): SiteMeta =>
  createSite({ slug, displayName, source: { kind: "blank", vertical: "doctor" } });

/** A copy of `content` with another identity name — a real edit. */
function renamed(content: Content, name: string): unknown {
  return JSON.parse(JSON.stringify({ ...content, identity: { ...content.identity, name: { el: name, en: name } } }));
}

function save(slug: string, raw: unknown, reason: "auto" | "manual" | "restore" = "manual") {
  const { meta } = readSite(slug);
  return saveSiteContent(slug, raw, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason });
}

/** Move every snapshot of a site `ms` into the past (keeping their order), as if they were written earlier. */
function ageSnapshots(slug: string, ms: number): void {
  const history = join(siteDir(slug), ".history");
  for (const file of readdirSync(history)) {
    const [stamp, rest] = file.split("--");
    const [day, time] = stamp.split("T");
    const [h, m, s, milli] = time.slice(0, -1).split("-");
    const date = new Date(Date.parse(`${day}T${h}:${m}:${s}.${milli}Z`) - ms);
    renameSync(join(history, file), join(history, `${date.toISOString().replace(/[:.]/g, "-")}--${rest}`));
  }
}

// ---------------------------------------------------------------------------------------------------------

test("create from each of the five sources round-trips through list and read", { skip: TEMPLATES_SKIP }, (t) => {
  const { base, root } = workspace(t);
  const repo = linkedFixture(base);

  const example = createSite({ slug: "dr-example", displayName: " Δρ. Παράδειγμα ", source: { kind: "example", name: "doctor" } });
  assert.equal(example.displayName, "Δρ. Παράδειγμα");
  assert.deepEqual(example.source, { kind: "example", ref: "doctor" });
  assert.equal(example.revision, 0);
  assert.equal(example.link, null);
  assert.match(example.siteId, /^[0-9a-f-]{36}$/);
  const exampleSite = readSite("dr-example");
  assert.deepEqual(exampleSite.content.pages.map((page) => page.slug), JSON.parse(readFileSync(DOCTOR_EXAMPLE, "utf8")).pages.map((p: { slug: string }) => p.slug));
  assert.equal(exampleSite.readOnly, false);
  // UXF-39 (A6-05, R-155): a site made from the example starts with the phone bar on and its own booking text.
  assert.deepEqual(exampleSite.content.site.mobileBar, { enabled: true, items: ["call", "book", "directions"], bookLabel: { el: "Ραντεβού", en: "Book" } });
  assert.ok(existsSync(join(root, "dr-example", "content", "media", "_index.json")));
  const logo = listSiteMedia("dr-example").find((entry) => entry.path === "content/media/logo.svg");
  assert.equal(logo?.url, "/restoria/sites/dr-example/media/logo.svg");
  assert.deepEqual(listHistory("dr-example").map((entry) => [entry.message, entry.author]), [["Δημιουργία ιστότοπου", null]]);

  const starter = createSite({ slug: "dr-starter", displayName: "Starter", source: { kind: "starter", vertical: "doctor" } });
  assert.deepEqual(starter.source, { kind: "starter", ref: null });
  assert.equal(listSiteMedia("dr-starter").filter((entry) => entry.path.startsWith("content/media/stock/")).length, 3);
  // The stock photos' source note travels into the site (AUD-24-c-002) but is not listed as media.
  assert.ok(existsSync(join(root, "dr-starter", "content", "media", "stock", "LICENSE-NOTE.md")));
  assert.ok(!listSiteMedia("dr-starter").some((entry) => entry.path.endsWith(".md")));
  const starterContent = readSite("dr-starter").content;
  assert.ok(starterContent.vertical === "doctor" && starterContent.practice.services.length === 3);
  // UXF-39 review (M1): «Έτοιμο πρότυπο» and a blank site start with the phone bar too, written at creation.
  const newSiteBar = { enabled: true, items: ["call", "book", "directions"], bookLabel: { el: "Ραντεβού", en: "Book" } };
  assert.deepEqual(starterContent.site.mobileBar, newSiteBar);

  blank("dr-blank", "Κενός");
  assert.deepEqual(readSite("dr-blank").content.pages.map((page) => page.slug), ["home", "privacy", "terms", "cookies"]);
  assert.deepEqual(readSite("dr-blank").content.site.mobileBar, newSiteBar);
  assert.deepEqual(readFileSync(join(root, "dr-blank", "content", "media", "_index.json"), "utf8"), "{}\n");

  const duplicate = createSite({ slug: "dr-copy", displayName: "Αντίγραφο", source: { kind: "duplicate", from: "dr-example" } });
  assert.deepEqual(duplicate.source, { kind: "duplicate", ref: "dr-example" });
  assert.notEqual(duplicate.siteId, example.siteId);
  assert.deepEqual(readSite("dr-copy").content, exampleSite.content);
  assert.deepEqual(
    listSiteMedia("dr-copy").map((entry) => entry.path),
    listSiteMedia("dr-example").map((entry) => entry.path),
  );
  assert.equal(listHistory("dr-copy").length, 1, "history is not copied; the copy has its own create snapshot");

  const linked = createSite({ slug: "linked", displayName: "Συνδεδεμένος", source: { kind: "link", path: repo } });
  assert.deepEqual(linked.link, { path: repo });
  assert.deepEqual(linked.source, { kind: "link", ref: repo });
  assert.equal(linked.vertical, "doctor");
  assert.deepEqual(readdirSync(join(root, "linked")), ["site.json"], "a linked site is a stub holding only site.json");
  const linkedSite = readSite("linked");
  assert.equal(linkedSite.readOnly, true);
  assert.equal(linkedSite.content.vertical, "doctor");
  assert.equal(linkedSite.mediaDir, join(repo, "content", "media"));
  assert.deepEqual(listHistory("linked"), []);

  const listed = listSites();
  assert.deepEqual(listed.map((site) => site.slug).sort(), ["dr-blank", "dr-copy", "dr-example", "dr-starter", "linked"]);
  assert.deepEqual(
    listed.filter((site) => site.readOnly).map((site) => site.slug),
    ["linked"],
  );
  assert.ok(listed.every((site) => site.broken === null));
  assert.ok(!readdirSync(root).some((name) => name.startsWith(".tmp-")), "no staging folder is left behind");
});

test("a taken slug, a bad source or a bad link creates nothing", (t) => {
  const { base, root } = workspace(t);
  blank("taken");
  rejects(() => blank("taken"), "exists", 409);
  rejects(() => createSite({ slug: "dup", displayName: "D", source: { kind: "duplicate", from: "missing" } }), "not_found", 404);
  rejects(() => createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: "relative/path" } }), "invalid_request", 400);
  rejects(() => createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: join(base, "nowhere") } }), "not_found", 404);
  rejects(() => createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: join(root, "taken") } }), "invalid_request", 400);
  rejects(() => createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: base } }), "invalid_request", 400);
  const empty = join(base, "empty-repo");
  mkdirSync(empty);
  rejects(() => createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: empty } }), "not_found", 404);
  const broken = join(base, "broken-repo");
  mkdirSync(join(broken, "content"), { recursive: true });
  writeFileSync(join(broken, "content", "content.json"), JSON.stringify({ vertical: "doctor", pages: [{ slug: 5 }] }));
  rejects(() => createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: broken } }), "invalid_content", 400);
  rejects(() => createSite({ slug: "x", displayName: "   ", source: { kind: "blank", vertical: "doctor" } }), "invalid_request", 400);
  assert.deepEqual(readdirSync(root).sort(), ["taken"]);
});

test("a network folder is refused as a link before any file call, and a stored network link is never opened (AUD-15-f-001)", (t) => {
  const { root } = workspace(t);
  blank("kept");
  const touched: string[] = [];
  const watched = ["existsSync", "statSync", "lstatSync", "realpathSync", "readdirSync", "readFileSync", "accessSync"] as const;
  for (const name of watched) {
    const real = nodeFs[name] as (...args: unknown[]) => unknown;
    t.mock.method(nodeFs, name, (...args: unknown[]) => {
      if (/host/.test(String(args[0]))) touched.push(`${name} ${String(args[0])}`);
      return real(...args);
    });
  }
  syncBuiltinESMExports();
  try {
    for (const path of ["\\\\host\\share", "//host/share", "\\\\?\\host\\share"]) {
      rejects(() => createSite({ slug: "net", displayName: "N", source: { kind: "link", path } }), "invalid_request", 400);
    }
    assert.deepEqual(touched, [], "no file call names the network path");
    assert.deepEqual(readdirSync(root).sort(), ["kept"], "nothing was created");

    // A site.json that already names a network folder: listed as unreadable, the folder itself never touched.
    const siteFile = join(root, "kept", "site.json");
    const stored = JSON.parse(readFileSync(siteFile, "utf8"));
    writeFileSync(siteFile, `${JSON.stringify({ ...stored, link: { path: "\\\\host\\share" } }, null, 2)}\n`);
    touched.length = 0;
    const listed = listSites().find((site) => site.slug === "kept");
    assert.ok(listed, "still listed");
    assert.notEqual(listed.broken, null, "treated as unreadable, not as a linked site");
    assert.deepEqual(touched, [], "the stored network path is never opened");
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("a save needs the tab's siteId:revision; a trashed and re-created slug is a new incarnation", (t) => {
  workspace(t);
  const first = blank("site-a");
  const original = readSite("site-a").content;

  const saved = saveSiteContent("site-a", renamed(original, "Νέο όνομα"), { ifMatch: { siteId: first.siteId, revision: 0 }, reason: "manual" });
  assert.equal(saved.revision, 1);
  const after = readSite("site-a");
  assert.equal(after.content.identity.name.el, "Νέο όνομα");
  assert.equal(after.meta.revision, 1);
  assert.equal(after.meta.updatedAt, saved.savedAt);

  const stale = rejects(
    () => saveSiteContent("site-a", renamed(original, "Άλλο"), { ifMatch: { siteId: first.siteId, revision: 0 }, reason: "auto" }),
    "stale",
    409,
  );
  assert.deepEqual(stale.details, { revision: 1 });
  assert.match(stale.message, /άλλη καρτέλα/);
  rejects(() => saveSiteContent("site-a", original, { ifMatch: { siteId: "someone-else", revision: 1 }, reason: "manual" }), "stale", 409);
  assert.equal(readSite("site-a").content.identity.name.el, "Νέο όνομα", "a refused save wrote nothing");

  trashSite("site-a");
  const second = blank("site-a");
  assert.notEqual(second.siteId, first.siteId);
  assert.equal(second.revision, 0);
  rejects(() => saveSiteContent("site-a", original, { ifMatch: { siteId: first.siteId, revision: 0 }, reason: "manual" }), "stale", 409);
  assert.equal(saveSiteContent("site-a", original, { ifMatch: { siteId: second.siteId, revision: 0 }, reason: "manual" }).revision, 1);
});

test("a save refuses a document the schema refuses, or one it would silently shorten, and writes nothing", (t) => {
  const { root } = workspace(t);
  blank("site-v");
  const before = readFileSync(join(root, "site-v", "content", "content.json"), "utf8");
  const content = readSite("site-v").content;

  const invalid = rejects(() => save("site-v", { ...JSON.parse(JSON.stringify(content)), pages: [{ slug: 5 }] }), "invalid_content", 400);
  assert.match(invalid.message, /"path"/, "zod's message, which describeInvalidContent reads");
  const dropped = rejects(() => save("site-v", { ...JSON.parse(JSON.stringify(content)), bogus: 1 }), "dropped_keys", 400);
  assert.match(dropped.message, /bogus/);
  assert.equal(readFileSync(join(root, "site-v", "content", "content.json"), "utf8"), before);
  assert.equal(readSite("site-v").meta.revision, 0);
});

test("a document the engine cannot read opens as invalid_content with a short field path", (t) => {
  const { root } = workspace(t);
  blank("site-bad");
  const file = join(root, "site-bad", "content", "content.json");
  const doc = JSON.parse(readFileSync(file, "utf8"));
  doc.pages[0].slug = 5;
  writeFileSync(file, JSON.stringify(doc));
  assert.equal(rejects(() => readSite("site-bad"), "invalid_content", 400).message, "pages.0.slug");
  writeFileSync(file, "{ not json");
  assert.equal(rejects(() => readSite("site-bad"), "invalid_content", 400).message, "content/content.json");
  assert.match(listSites()[0].broken ?? "", /κατεστραμμένο/);
});

test("a local site holding a key this engine does not know is refused on open, never opened shortened and saved over", (t) => {
  const { base, root } = workspace(t);
  blank("site-new");
  const file = join(root, "site-new", "content", "content.json");
  const doc = JSON.parse(readFileSync(file, "utf8"));
  doc.site.someNewField = true;
  doc.pages[0].sections[0].futureProp = "x";
  writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
  const bytes = readFileSync(file);

  assert.equal(rejects(() => readSite("site-new"), "invalid_content", 400).message, "site.someNewField");
  assert.deepEqual(readFileSync(file), bytes, "nothing was written");

  // A snapshot with such a key cannot be restored either: restoring would drop it just the same.
  const snapshot = "2020-01-01T00-00-00-000Z--manual";
  writeFileSync(join(root, "site-new", ".history", `${snapshot}.json`), JSON.stringify(doc));
  assert.match(rejects(() => readHistory("site-new", snapshot), "incompatible_version", 422).message, /: site\.someNewField\.$/);

  // A linked repository is only read, never saved, so it still opens (read-only).
  const repo = linkedFixture(base);
  const linkedDoc = JSON.parse(readFileSync(join(repo, "content", "content.json"), "utf8"));
  linkedDoc.site.someNewField = true;
  writeFileSync(join(repo, "content", "content.json"), JSON.stringify(linkedDoc));
  createSite({ slug: "linked-new", displayName: "L", source: { kind: "link", path: repo } });
  assert.equal(readSite("linked-new").readOnly, true);
});

test("snapshots: identical saves write none, autosaves at most one per 10 minutes, and create is never pruned", (t) => {
  workspace(t);
  blank("snap");
  const original = readSite("snap").content;

  for (let i = 0; i < 20; i++) save("snap", original, "manual");
  assert.equal(readSite("snap").meta.revision, 20);
  assert.deepEqual(listHistory("snap").map((entry) => entry.message), ["Δημιουργία ιστότοπου"], "twenty saves without edits write nothing");

  save("snap", renamed(original, "Ένα"), "manual");
  save("snap", renamed(original, "Δύο"), "auto");
  assert.deepEqual(listHistory("snap").map((entry) => entry.message), ["Αποθήκευση", "Δημιουργία ιστότοπου"], "an autosave right after a snapshot writes none");
  // UXF-17: a row says what changed since the version before it; the first version has nothing before it.
  const [saved, created] = listHistory("snap");
  assert.deepEqual(saved.changed, { groups: ["identity"], fields: 2, firstPath: ["identity", "name", "el"] }, "the name in both languages (V3-8: and where the first change is)");
  assert.equal(created.changed, undefined);

  ageSnapshots("snap", AUTO_SNAPSHOT_MIN_AGE_MS + 60_000);
  save("snap", renamed(original, "Τρία"), "auto");
  const history = listHistory("snap");
  assert.deepEqual(history.map((entry) => entry.message), ["Αυτόματη αποθήκευση", "Αποθήκευση", "Δημιουργία ιστότοπου"]);
  assert.match(history[0].sha, /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z--auto$/);
  assert.ok(!Number.isNaN(Date.parse(history[0].date)));
  assert.equal(readHistory("snap", history[0].sha).identity.name.el, "Τρία");

  // Past the 30-day window, so only the count rule decides below. Without it the result hung on the clock: in the
  // first minutes of a UTC hour, «Αποθήκευση» (11 minutes old) was the previous hour's newest and stayed (L1).
  ageSnapshots("snap", DAILY_WINDOW_MS);
  for (let i = 0; i < KEEP_SNAPSHOTS + 5; i++) save("snap", renamed(original, `Έκδοση ${i}`), "manual");
  const pruned = listHistory("snap");
  assert.equal(pruned.length, KEEP_SNAPSHOTS + 1);
  assert.deepEqual(pruned.filter((entry) => entry.message === "Δημιουργία ιστότοπου").length, 1);
  assert.equal(pruned[pruned.length - 1].message, "Δημιουργία ιστότοπου", "the create snapshot outlives every other");
  assert.equal(readHistory("snap", pruned[0].sha).identity.name.el, `Έκδοση ${KEEP_SNAPSHOTS + 4}`);
  assert.equal(readHistory("snap", pruned[KEEP_SNAPSHOTS - 1].sha).identity.name.el, "Έκδοση 5");
});

test("listHistory reads each snapshot file once, however many rows it lists (UXF-17 review L5)", (t) => {
  workspace(t);
  blank("reads");
  const original = readSite("reads").content;
  for (let version = 0; version < 4; version++) save("reads", renamed(original, `Έκδοση ${version}`), "manual");
  // Counted from the folder, not from a first listing: that listing would fill the summaries' memory and read nothing the second time.
  const rowCount = readdirSync(join(siteDir("reads"), ".history")).length;
  assert.ok(rowCount >= 4, "several rows, so a second read per row would show");

  const readHistoryFiles: string[] = [];
  const realRead = nodeFs.readFileSync;
  t.mock.method(nodeFs, "readFileSync", (...args: Parameters<typeof nodeFs.readFileSync>) => {
    if (String(args[0]).includes(".history")) readHistoryFiles.push(String(args[0]));
    return realRead(...args);
  });
  syncBuiltinESMExports();
  try {
    const first = listHistory("reads");
    assert.equal(readHistoryFiles.length, rowCount);
    assert.equal(new Set(readHistoryFiles).size, rowCount, "no file twice");
    // The listing after the next save: the pairs worked out already are remembered, a snapshot file never changes.
    readHistoryFiles.length = 0;
    assert.deepEqual(listHistory("reads"), first);
    assert.equal(readHistoryFiles.length, 0, "nothing is read again for the same pairs");
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("the history is thinned by age: one per hour for 2 days, one per day for 30, a before-restore copy for 30 (L1)", (t) => {
  const { root } = workspace(t);
  blank("thin");
  const original = readSite("thin").content;
  const history = join(root, "thin", ".history");
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  // Hours and days are UTC calendar ones; times are given from the start of today and of this hour, so the test
  // does not depend on when it runs.
  const startOfHour = Math.floor(Date.now() / HOUR) * HOUR;
  const startOfDay = Math.floor(Date.now() / DAY) * DAY;
  const written = (time: number, reason: string) => {
    const name = `${new Date(time).toISOString().replace(/[:.]/g, "-")}--${reason}.json`;
    writeFileSync(join(history, name), JSON.stringify(original));
    return name;
  };
  // The newest 20 of all (with the save below) fill the always-kept ones, so the older ones are judged by age.
  const fresh = Array.from({ length: KEEP_SNAPSHOTS - 1 }, (_, index) => written(Date.now() - (index + 1) * 1000, "manual"));
  const sameHourEarlier = written(startOfHour - 30 * HOUR + 10 * 60_000, "manual");
  const sameHourLater = written(startOfHour - 30 * HOUR + 40 * 60_000, "manual");
  const morning = written(startOfDay - 5 * DAY + 8 * HOUR, "manual");
  const noon = written(startOfDay - 5 * DAY + 13 * HOUR, "auto");
  const evening = written(startOfDay - 5 * DAY + 21 * HOUR, "manual");
  const tooOld = written(startOfDay - 40 * DAY + 10 * HOUR, "manual");
  const beforeRestore = written(startOfDay - 20 * DAY + 10 * HOUR, "pre-restore");
  const oldBeforeRestore = written(startOfDay - 40 * DAY + 12 * HOUR, "pre-restore");
  // Not a snapshot: a media copy kept by an import (L8) and a note, which thinning never touches.
  mkdirSync(join(history, "media", "2026-01-01T00-00-00-000Z"), { recursive: true });
  writeFileSync(join(history, "media", "2026-01-01T00-00-00-000Z", "keep.png"), PNG);
  writeFileSync(join(history, "notes.txt"), "mine");

  save("thin", renamed(original, "Νέα έκδοση"), "manual");

  const left = new Set(readdirSync(history));
  for (const name of [...fresh, sameHourLater, evening, beforeRestore]) assert.ok(left.has(name), `${name} stays`);
  for (const name of [sameHourEarlier, morning, noon, tooOld, oldBeforeRestore]) assert.ok(!left.has(name), `${name} is thinned`);
  assert.ok(left.has("media") && left.has("notes.txt"), "what is not a snapshot is never touched");
  assert.ok(existsSync(join(history, "media", "2026-01-01T00-00-00-000Z", "keep.png")));
  const messages = listHistory("thin").map((entry) => entry.message);
  assert.equal(messages.filter((message) => message === "Δημιουργία ιστότοπου").length, 1, "the creation snapshot stays");
  assert.equal(messages.length, KEEP_SNAPSHOTS + 1 + 3, "the newest 20, the creation one, an hour, a day and a before-restore copy");
});

test("a save on disk answers its new revision even when the snapshot after it fails; a pre-restore failure stops a restore", (t) => {
  const { root } = workspace(t);
  blank("snapfail");
  const original = readSite("snapfail").content;
  const history = join(root, "snapfail", ".history");
  const logged: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void logged.push(args));

  // Pruning is best effort: the oldest "snapshot" is a folder, which cannot be unlinked (like a file another
  // program holds open on Windows). The save still answers, and the other old snapshot is pruned.
  mkdirSync(join(history, "2000-01-01T00-00-00-000Z--manual.json"));
  for (let i = 0; i < KEEP_SNAPSHOTS; i++) {
    writeFileSync(join(history, `2001-01-01T00-00-${String(i).padStart(2, "0")}-000Z--manual.json`), JSON.stringify(original));
  }
  assert.equal(save("snapfail", renamed(original, "Ένα")).revision, 1);
  assert.equal(readSite("snapfail").content.identity.name.el, "Ένα");
  assert.ok(existsSync(join(history, "2000-01-01T00-00-00-000Z--manual.json")));
  assert.ok(!existsSync(join(history, "2001-01-01T00-00-00-000Z--manual.json")), "the prunable one is pruned");
  assert.equal(logged.length, 1, "the folder that could not be pruned is logged");

  // An autosave within 10 minutes of the newest snapshot never reads it (the cheap age check comes first).
  const newest = listHistory("snapfail")[0].sha;
  unlinkSync(join(history, `${newest}.json`));
  mkdirSync(join(history, `${newest}.json`));
  assert.equal(save("snapfail", renamed(original, "Δύο"), "auto").revision, 2);
  assert.equal(logged.length, 1, "nothing was read, so nothing failed");

  // The snapshot cannot be written at all (`.history` is a file): the save is on disk and answers revision 3,
  // so the tab's next save (If-Match revision 3) is not refused as stale.
  rmSync(history, { recursive: true, force: true });
  writeFileSync(history, "not a folder");
  assert.equal(save("snapfail", renamed(original, "Τρία")).revision, 3);
  assert.equal(readSite("snapfail").meta.revision, 3);
  assert.equal(logged.length, 2);
  assert.equal(save("snapfail", renamed(original, "Τέσσερα"), "auto").revision, 4);

  // A restore keeps the version it replaces first; when that copy fails, nothing is written.
  assert.throws(() => save("snapfail", original, "restore"));
  assert.equal(readSite("snapfail").content.identity.name.el, "Τέσσερα");
  assert.equal(readSite("snapfail").meta.revision, 4);
});

test("a restore first keeps the current document as «Πριν από την επαναφορά» unless the newest snapshot already holds it", (t) => {
  workspace(t);
  blank("rest");
  const original = readSite("rest").content;
  const createId = listHistory("rest")[0].sha;

  save("rest", renamed(original, "Χειροκίνητη"), "manual");
  save("rest", renamed(original, "Αυτόματη"), "auto"); // newer than the newest snapshot, and not snapshotted
  save("rest", readHistory("rest", createId), "restore");
  const history = listHistory("rest");
  assert.deepEqual(history.map((entry) => entry.message), [
    "Επαναφορά παλαιότερης έκδοσης",
    "Πριν από την επαναφορά",
    "Αποθήκευση",
    "Δημιουργία ιστότοπου",
  ]);
  assert.equal(readHistory("rest", history[1].sha).identity.name.el, "Αυτόματη", "the unsnapshotted autosave was kept");
  assert.equal(readSite("rest").content.identity.name.el, original.identity.name.el);

  // Restoring again: the current document is the newest snapshot already, so no second «before» copy.
  save("rest", readHistory("rest", history[2].sha), "restore");
  assert.deepEqual(listHistory("rest").map((entry) => entry.message).slice(0, 3), [
    "Επαναφορά παλαιότερης έκδοσης",
    "Επαναφορά παλαιότερης έκδοσης",
    "Πριν από την επαναφορά",
  ]);
});

test("history ids are checked; an unreadable snapshot is incompatible_version with its field", (t) => {
  const { root } = workspace(t);
  blank("hist");
  rejects(() => readHistory("hist", "../site"), "invalid_sha", 400);
  rejects(() => readHistory("hist", "2026-09-29T10-11-12-345Z--evil"), "invalid_sha", 400);
  rejects(() => readHistory("hist", "2026-09-29T10-11-12-345Z--manual"), "not_found", 404);
  writeFileSync(join(root, "hist", ".history", "2020-01-01T00-00-00-000Z--manual.json"), JSON.stringify({ vertical: "doctor", pages: [{ slug: 5 }] }));
  assert.match(rejects(() => readHistory("hist", "2020-01-01T00-00-00-000Z--manual"), "incompatible_version", 422).message, /: /);
});

test("trash, restore, and a restore onto a taken slug", (t) => {
  const { root } = workspace(t);
  const original = blank("tr", "Κάδος");
  const entry = trashSite("tr");
  assert.match(entry.entry, /^tr--\d{8}T\d{9}Z$/);
  assert.equal(entry.displayName, "Κάδος");
  assert.ok(!Number.isNaN(Date.parse(entry.trashedAt)));
  assert.deepEqual(listSites(), []);
  assert.deepEqual(listTrash(), [entry]);
  assert.ok(existsSync(join(root, ".trash", entry.entry, "content", "content.json")), "moved, never deleted");

  const restored = restoreSite(entry.entry);
  assert.equal(restored.slug, "tr");
  assert.equal(restored.siteId, original.siteId);
  assert.deepEqual(listTrash(), []);
  assert.equal(readSite("tr").meta.displayName, "Κάδος");

  const again = trashSite("tr");
  blank("tr", "Νέος");
  rejects(() => restoreSite(again.entry), "exists", 409);
  const moved = restoreSite(again.entry, { slug: "tr-2" });
  assert.equal(moved.slug, "tr-2");
  assert.equal(JSON.parse(readFileSync(join(root, "tr-2", "site.json"), "utf8")).slug, "tr-2");
  assert.deepEqual(listSites().map((site) => site.slug).sort(), ["tr", "tr-2"]);
  rejects(() => restoreSite("tr--20200101T000000000Z"), "not_found", 404);
  rejects(() => trashSite("missing"), "not_found", 404);
});

test("every write is flushed to the disk before its rename, and its temp file is gone after a failure", (t) => {
  const { base } = workspace(t);
  const calls: string[] = [];
  const realFsync = nodeFs.fsyncSync;
  const realRename = nodeFs.renameSync;
  t.mock.method(nodeFs, "fsyncSync", (handle: number) => {
    calls.push("fsync");
    return realFsync(handle);
  });
  t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    calls.push("rename");
    return realRename(from, to);
  });
  syncBuiltinESMExports();
  try {
    const file = join(base, "a.json");
    writeFileAtomic(file, "{}\n");
    assert.deepEqual(calls, ["fsync", "rename"]);
    assert.equal(readFileSync(file, "utf8"), "{}\n");
    // A target that cannot be replaced (a folder): the error comes through and no temp file stays.
    mkdirSync(join(base, "folder"));
    assert.throws(() => writeFileAtomic(join(base, "folder"), "x"));
    assert.deepEqual(readdirSync(base).filter((name) => name.includes(".tmp-")), []);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("a save waits for another editor process's save of the same site; a dead one's lock is taken over", (t) => {
  const { root } = workspace(t);
  blank("two", "Δύο");
  const lock = join(root, ".save-locks", "two.lock");
  const before = readFileSync(join(root, "two", "content", "content.json"), "utf8");

  // Another process is in the middle of a save: this one waits briefly, then refuses and writes nothing.
  mkdirSync(join(root, ".save-locks"));
  // A live process's pid: its fresh lock is respected (a gone process's lock is taken over at once, AUD-17-a-002).
  writeFileSync(lock, `${process.pid}\n`);
  const started = Date.now();
  assert.match(rejects(() => save("two", renamed(readSite("two").content, "Αλλαγή")), "io_error", 500).message, /άλλο παράθυρο/);
  assert.ok(Date.now() - started >= 1_500, "it waited for the other save first");
  rejects(() => renameSite("two", "Άλλο"), "io_error", 500);
  assert.equal(readFileSync(join(root, "two", "content", "content.json"), "utf8"), before);
  assert.equal(readSite("two").meta.displayName, "Δύο");

  // That process died mid-save: its lock goes stale and the next save takes it over, then releases it.
  const old = new Date(Date.now() - STALE_SAVE_LOCK_MS - 1_000);
  utimesSync(lock, old, old);
  assert.equal(save("two", renamed(readSite("two").content, "Αλλαγή")).revision, 1);
  assert.equal(existsSync(lock), false, "released after the save");
  assert.deepEqual(listSites().map((site) => site.slug), ["two"], "the lock folder is never listed as a site");

  // Another process is taking a stale lock over right now (its takeover file is fresh): this save never removes
  // the lock under it, it waits and is refused (L5).
  // A live process's pid in both files: a gone owner's takeover file is cleared at once (AUD-17-a-002 re-audit).
  writeFileSync(lock, `${process.pid}\n`);
  utimesSync(lock, old, old);
  writeFileSync(`${lock}.takeover`, `${process.pid}\n`);
  rejects(() => save("two", renamed(readSite("two").content, "Δεύτερη")), "io_error", 500);
  assert.equal(existsSync(lock), true, "the lock under takeover is left alone");
  // A takeover file left by a process stopped mid-takeover goes stale too, and the save goes on.
  utimesSync(`${lock}.takeover`, old, old);
  assert.equal(save("two", renamed(readSite("two").content, "Τρίτη")).revision, 2);
  assert.equal(existsSync(`${lock}.takeover`), false);
});

test("AUD-17-a-001: a save renames site.json before the document", (t) => {
  workspace(t);
  blank("order");
  const realRename = nodeFs.renameSync;
  const targets: string[] = [];
  t.mock.method(nodeFs, "renameSync", (source: PathLike, target: PathLike) => {
    targets.push(String(target).replaceAll("\\", "/"));
    return realRename(source, target);
  });
  syncBuiltinESMExports();
  try {
    save("order", renamed(readSite("order").content, "Νέο"));
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  const metaAt = targets.findIndex((target) => target.endsWith("/order/site.json"));
  const documentAt = targets.findIndex((target) => target.endsWith("/order/content/content.json"));
  assert.ok(metaAt >= 0 && documentAt >= 0, targets.join(", "));
  assert.ok(metaAt < documentAt, "site.json first");
});

test("AUD-17-a-001: revision one ahead of the document (a stopped save)", (t) => {
  const { root } = workspace(t);
  const first = blank("site-a");
  save("site-a", renamed(readSite("site-a").content, "Ένα"));
  const metaFile = join(root, "site-a", "site.json");
  const record = JSON.parse(readFileSync(metaFile, "utf8")) as Record<string, unknown>;
  writeFileSync(metaFile, `${JSON.stringify({ ...record, revision: 2, lastSaveId: "lost-1", lastSaveBase: 1 }, null, 2)}
`);
  const ifMatch = { siteId: first.siteId, revision: 1 };
  rejects(() => saveSiteContent("site-a", renamed(readSite("site-a").content, "Δύο"), { ifMatch, reason: "auto" }), "stale", 409);
  const next = saveSiteContent("site-a", renamed(readSite("site-a").content, "Δύο"), { ifMatch, reason: "auto", unansweredSaveId: "lost-1" });
  assert.equal(next.revision, 3);
});

test("a save whose document cannot be written puts site.json back", (t) => {
  const { root } = workspace(t);
  blank("keep", "Πριν");
  const metaFile = join(root, "keep", "site.json");
  const documentFile = join(root, "keep", "content", "content.json");
  const metaBefore = readFileSync(metaFile, "utf8");
  const documentBefore = readFileSync(documentFile, "utf8");
  const realRename = nodeFs.renameSync;
  t.mock.method(nodeFs, "renameSync", (source: PathLike, target: PathLike) => {
    if (String(target).replaceAll("\\", "/").endsWith("/keep/content/content.json")) throw Object.assign(new Error("disk"), { code: "EIO" });
    return realRename(source, target);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => save("keep", renamed(readSite("keep").content, "Μετά")));
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.equal(readFileSync(metaFile, "utf8"), metaBefore, "the revision is back");
  assert.equal(readFileSync(documentFile, "utf8"), documentBefore);
  assert.equal(readSite("keep").meta.revision, 0);
});

test("AUD-17-a-002: a save lock whose process is gone is taken over at once", (t) => {
  const { root } = workspace(t);
  blank("gone");
  mkdirSync(join(root, ".save-locks"));
  writeFileSync(join(root, ".save-locks", "gone.lock"), `${2 ** 30}
`);
  const started = Date.now();
  assert.equal(save("gone", renamed(readSite("gone").content, "Νέο")).revision, 1);
  assert.ok(Date.now() - started < 1_000, "no wait for the 10 s rule");
});

test("a fresh save lock of a live process is still refused", (t) => {
  const { root } = workspace(t);
  blank("live");
  mkdirSync(join(root, ".save-locks"));
  writeFileSync(join(root, ".save-locks", "live.lock"), `${process.pid}
`);
  rejects(() => save("live", renamed(readSite("live").content, "Νέο")), "io_error", 500);
});

test("AUD-17-a-002 re-audit: a takeover file whose process is gone does not block the takeover", (t) => {
  const { root } = workspace(t);
  blank("halfway");
  mkdirSync(join(root, ".save-locks"));
  writeFileSync(join(root, ".save-locks", "halfway.lock"), `${2 ** 30}\n`);
  writeFileSync(join(root, ".save-locks", "halfway.lock.takeover"), `${2 ** 30 + 1}\n`);
  const started = Date.now();
  assert.equal(save("halfway", renamed(readSite("halfway").content, "Νέο")).revision, 1);
  assert.ok(Date.now() - started < 1_000, "no wait for the 10 s rule");
});

test("AUD-17-a-002 re-audit: a save leaves no lock or pending lock file behind", (t) => {
  const { root } = workspace(t);
  blank("tidy");
  save("tidy", renamed(readSite("tidy").content, "Νέο"));
  assert.deepEqual(readdirSync(join(root, ".save-locks")), []);
});

test("site.json keeps its previous version as site.json.bak, used when site.json is emptied by a crash", (t) => {
  const { root } = workspace(t);
  blank("crash", "Πριν");
  const metaFile = join(root, "crash", "site.json");
  const backupFile = join(root, "crash", META_BACKUP_FILE);
  assert.equal(existsSync(backupFile), false, "a new site has no earlier version");
  const created = readFileSync(metaFile, "utf8");
  renameSite("crash", "Μετά");
  assert.equal(readFileSync(backupFile, "utf8"), created, "the version the rename replaced");

  // A power cut right after a write: the file is there, full of zeros.
  writeFileSync(metaFile, Buffer.alloc(200));
  const logged = t.mock.method(console, "error", () => {});
  const recovered = readSite("crash").meta;
  assert.equal(recovered.displayName, "Πριν", "opened from the copy");
  assert.equal(listSites()[0].broken, null);
  // Said on the editor's console, once, not on every read (L3).
  assert.equal(logged.mock.callCount(), 1);
  assert.match(String(logged.mock.calls[0].arguments[0]), /crash: site\.json cannot be read/);
  save("crash", renamed(readSite("crash").content, "Αλλαγή"), "manual");
  assert.equal(JSON.parse(readFileSync(metaFile, "utf8")).revision, 1, "the next write puts a whole site.json back");
  assert.equal(readFileSync(backupFile, "utf8"), created, "the broken file never replaced the good copy");

  // Both unreadable: the site is broken as before.
  writeFileSync(metaFile, "");
  writeFileSync(backupFile, "{ not json");
  rejects(() => readSite("crash"), "invalid_content", 400);
});

test("a restore under another folder name keeps the old publishing record aside; a failed move changes nothing", (t) => {
  const { root } = workspace(t);
  blank("live", "Online");
  const deploy = { github: { repo: "RestoriaTest03Oct/live" }, cloudflare: { workerName: "live" } };
  const metaFile = join(root, "live", "site.json");
  writeFileSync(metaFile, `${JSON.stringify({ ...JSON.parse(readFileSync(metaFile, "utf8")), deploy }, null, 2)}\n`);
  const entry = trashSite("live");
  const trashedMeta = join(root, ".trash", entry.entry, "site.json");
  const trashedBytes = readFileSync(trashedMeta, "utf8");

  // The folder cannot move (another program holds it): the trashed site stays exactly as it went in.
  const realRename = nodeFs.renameSync;
  t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    if (String(to) === join(root, "live-2")) throw Object.assign(new Error("busy"), { code: "EBUSY" });
    return realRename(from, to);
  });
  syncBuiltinESMExports();
  rejects(() => restoreSite(entry.entry, { slug: "live-2" }), "io_error", 500);
  t.mock.restoreAll();
  syncBuiltinESMExports();
  assert.equal(existsSync(join(root, "live-2")), false);
  assert.equal(readFileSync(trashedMeta, "utf8"), trashedBytes, "site.json put back as it was");

  restoreSite(entry.entry, { slug: "live-2" });
  const moved = JSON.parse(readFileSync(join(root, "live-2", "site.json"), "utf8"));
  assert.equal(moved.slug, "live-2");
  assert.equal("deploy" in moved, false, "unpublished under the new folder name");
  assert.equal(moved[PREVIOUS_DEPLOYS_KEY].length, 1);
  assert.equal(moved[PREVIOUS_DEPLOYS_KEY][0].slug, "live");
  assert.deepEqual(moved[PREVIOUS_DEPLOYS_KEY][0].deploy, deploy, "the only local record of the live site is kept");
  assert.ok(!Number.isNaN(Date.parse(moved[PREVIOUS_DEPLOYS_KEY][0].retiredAt)));

  // A second restore-as adds to the list; a site without a deploy block gets none.
  writeFileSync(join(root, "live-2", "site.json"), `${JSON.stringify({ ...moved, deploy }, null, 2)}\n`);
  const again = trashSite("live-2");
  restoreSite(again.entry, { slug: "live-3" });
  assert.equal(JSON.parse(readFileSync(join(root, "live-3", "site.json"), "utf8"))[PREVIOUS_DEPLOYS_KEY].length, 2);
  blank("plain");
  restoreSite(trashSite("plain").entry, { slug: "plain-2" });
  assert.equal(PREVIOUS_DEPLOYS_KEY in JSON.parse(readFileSync(join(root, "plain-2", "site.json"), "utf8")), false);
});

test("trash, restore and rename wait for a publishing operation; a deploy write refuses a re-created site", async (t) => {
  const { base, root } = workspace(t);
  const previousRepos = process.env.RESTORIA_REPOS_DIR;
  process.env.RESTORIA_REPOS_DIR = join(base, "repos");
  t.after(() => {
    if (previousRepos === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previousRepos;
  });
  const isBusy = (err: unknown) => err instanceof SiteError && err.code === "busy" && err.status === 409;
  const original = blank("pub", "Δημοσίευση");
  const releasePublish = acquireSiteLock("pub", "publish");
  await assert.rejects(withSiteLockAfterBackup("pub", "trash", () => trashSite("pub")), isBusy);
  await assert.rejects(withSiteLockAfterBackup("pub", "rename", () => renameSite("pub", "Άλλο")), isBusy);
  assert.equal(readSite("pub").meta.displayName, "Δημοσίευση", "nothing changed while the publish runs");
  releasePublish();

  const entry = await withSiteLockAfterBackup("pub", "trash", () => trashSite("pub"));
  const releaseAgain = acquireSiteLock("pub", "publish");
  await assert.rejects(withSiteLockAfterBackup("pub", "restore", () => restoreSite(entry.entry)), isBusy);
  releaseAgain();
  assert.ok(existsSync(join(root, ".trash", entry.entry)), "still in the trash");

  // A publish that read the old site's id never writes into a new site made under the same folder name.
  const recreated = blank("pub", "Νέος");
  assert.notEqual(recreated.siteId, original.siteId);
  rejects(() => updateSiteDeploy("pub", { github: { repo: "RestoriaTest03Oct/pub" } }, original.siteId), "stale", 409);
  assert.equal("deploy" in JSON.parse(readFileSync(join(root, "pub", "site.json"), "utf8")), false);
  assert.equal(updateSiteDeploy("pub", { github: { repo: "RestoriaTest03Oct/pub" } }, recreated.siteId).github?.repo, "RestoriaTest03Oct/pub");
});

test("rename changes only the display name", (t) => {
  workspace(t);
  const meta = blank("ren", "Παλιό");
  const next = renameSite("ren", "  Καινούριο  ");
  assert.equal(next.displayName, "Καινούριο");
  assert.deepEqual({ ...next, displayName: meta.displayName }, meta);
  assert.equal(readSite("ren").meta.displayName, "Καινούριο");
  rejects(() => renameSite("ren", ""), "invalid_request", 400);
  rejects(() => renameSite("ren", "x".repeat(81)), "invalid_request", 400);
  rejects(() => renameSite("nope", "x"), "not_found", 404);
});

test("the list name follows the site's name until «Μετονομασία…» makes them differ, and the public name is never written by a rename (RS-UX-FIX-02)", (t) => {
  workspace(t);
  blank("follow", "Πρώτο");
  const original = readSite("follow").content;
  save("follow", renamed(original, "Δεύτερο"));
  assert.equal(readSite("follow").meta.displayName, "Δεύτερο", "the list name followed the site's name");
  renameSite("follow", "Δικό μου όνομα");
  assert.equal(readSite("follow").content.identity.name.el, "Δεύτερο", "«Μετονομασία…» left the public name");
  save("follow", renamed(original, "Τρίτο"));
  assert.equal(readSite("follow").meta.displayName, "Δικό μου όνομα", "a list name of its own is left alone");
  assert.equal(readSite("follow").content.identity.name.el, "Τρίτο");
});

test("an empty business name is the doctor's name, so the list name follows the doctor's name too", (t) => {
  workspace(t);
  blank("derived", "Δρ. Αρχικός");
  const original = readSite("derived").content;
  const emptyName = { el: "", en: "" };
  const doctor = (name: string) => ({ ...original, identity: { ...original.identity, name: emptyName }, practice: { ...(original as { practice: object }).practice, doctorName: { el: name, en: "" } } });
  // The name the document had on disk was «Δρ. Αρχικός»: the first save with an empty name and another doctor changes it.
  save("derived", JSON.parse(JSON.stringify(doctor("Δρ. Νέος"))));
  assert.equal(readSite("derived").meta.displayName, "Δρ. Νέος");
  save("derived", JSON.parse(JSON.stringify(doctor("Δρ. Νεότερος"))));
  assert.equal(readSite("derived").meta.displayName, "Δρ. Νεότερος");
});

test("media: validated like the Worker's staged media, written atomically, never over an existing file", (t) => {
  const { root } = workspace(t);
  blank("med");
  const media = writeSiteMedia("med", [{ path: "content/media/uploads/photo-1.png", dataUrl: pngDataUrl() }]);
  const entry = media.find((file) => file.path === "content/media/uploads/photo-1.png");
  assert.equal(entry?.url, "/restoria/sites/med/media/uploads/photo-1.png");
  assert.deepEqual(readFileSync(join(root, "med", "content", "media", "uploads", "photo-1.png")), PNG);
  assert.equal(resolveSiteFile("med", "media", ["uploads", "photo-1.png"]), join(root, "med", "content", "media", "uploads", "photo-1.png"));

  rejects(() => writeSiteMedia("med", [{ path: "content/media/uploads/photo-1.png", dataUrl: pngDataUrl() }]), "exists", 409);
  rejects(
    () =>
      writeSiteMedia("med", [
        { path: "content/media/uploads/photo-2.png", dataUrl: pngDataUrl() },
        { path: "content/media/uploads/photo-1.png", dataUrl: pngDataUrl() },
      ]),
    "exists",
    409,
  );
  assert.ok(!existsSync(join(root, "med", "content", "media", "uploads", "photo-2.png")), "a refused batch writes none of its files");
  rejects(
    () =>
      writeSiteMedia("med", [
        { path: "content/media/twice.png", dataUrl: pngDataUrl() },
        { path: "content/media/twice.png", dataUrl: pngDataUrl() },
      ]),
    "exists",
    409,
  );
  for (const file of [
    { path: "content/media/logo.svg", dataUrl: `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}` },
    { path: "content/media/a.jpg", dataUrl: pngDataUrl() },
    { path: "content/media/a.png", dataUrl: `data:image/png;base64,${Buffer.from("<html>").toString("base64")}` },
    { path: "content/media/../site.png", dataUrl: pngDataUrl() },
    { path: "content/site.png", dataUrl: pngDataUrl() },
    { path: "content/media/page.html", dataUrl: pngDataUrl() },
    { path: "content/media/a\\b.png", dataUrl: pngDataUrl() },
  ]) {
    rejects(() => writeSiteMedia("med", [file]), "invalid_media", 400);
  }
  // 51 valid images: the refusal names the 50-per-upload limit (the editor's own sentence), not a bad file.
  const many = Array.from({ length: 51 }, (_, i) => ({ path: `content/media/many-${i}.png`, dataUrl: pngDataUrl() }));
  const tooMany = rejects(() => writeSiteMedia("med", many), "invalid_media", 400);
  assert.equal(tooMany.message, errorSentence("invalid_media"));
  assert.match(tooMany.message, /το πολύ 50 και περίπου 45 MB όλες μαζί τη φορά/);
  assert.deepEqual(readdirSync(join(root, "med", "content", "media")).sort(), ["_index.json", "uploads"]);
});

test("the control plane's refusals are the editor's own sentences, word for word", (t) => {
  const { base } = workspace(t);
  blank("same");
  assert.equal(rejects(() => blank("same"), "exists", 409).message, errorSentence("exists"));
  const repo = linkedFixture(base);
  linkDir(join(repo, "public"), join(repo, "content", "media", "shortcut"));
  createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: repo } });
  assert.equal(rejects(() => saveSiteContent("lnk", {}, { ifMatch: { siteId: "x", revision: 0 }, reason: "manual" }), "read_only", 403).message, errorSentence("read_only"));
  assert.equal(
    rejects(() => createSite({ slug: "copy", displayName: "C", source: { kind: "duplicate", from: "lnk" } }), "unsafe_link", 400).message,
    errorSentence("unsafe_link"),
  );
});

test("served files stay inside the site's media or public/images: traversal, encodings, backslashes, absolutes, NUL", (t) => {
  const { base, root } = workspace(t);
  createSite({ slug: "srv", displayName: "S", source: { kind: "example", name: "doctor" } });
  createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: linkedFixture(base) } });
  writeFileSync(join(root, "secret.png"), PNG);

  assert.equal(resolveSiteFile("srv", "media", ["logo.svg"]), join(root, "srv", "content", "media", "logo.svg"));
  // MEDIA-09: a favicon the library lists is served too, or its thumbnail is a broken image.
  mkdirSync(join(root, "srv", "content", "media", "icons"), { recursive: true });
  writeFileSync(join(root, "srv", "content", "media", "icons", "favicon.ico"), "x");
  assert.equal(resolveSiteFile("srv", "media", ["icons", "favicon.ico"]), join(root, "srv", "content", "media", "icons", "favicon.ico"));
  assert.equal(resolveSiteFile("srv", "media", ["gallery", "placeholder-1.svg"]), join(root, "srv", "content", "media", "gallery", "placeholder-1.svg"));
  // RS-UI-HERO-VIDEO: the preview plays the site's cut-out video.
  mkdirSync(join(root, "srv", "content", "media", "video"), { recursive: true });
  for (const clip of ["clip.webm", "clip.mp4", "clip.mov"]) {
    writeFileSync(join(root, "srv", "content", "media", "video", clip), "x");
    assert.equal(resolveSiteFile("srv", "media", ["video", clip]), join(root, "srv", "content", "media", "video", clip));
  }
  assert.equal(resolveSiteFile("lnk", "media", ["gallery", "a.png"]), join(base, "linked-repo", "content", "media", "gallery", "a.png"));
  assert.equal(resolveSiteFile("lnk", "public", ["images", "poster.jpg"]), join(base, "linked-repo", "public", "images", "poster.jpg"));
  assert.equal(resolveSiteFile("lnk", "public", ["images", "intro.mp4"]), join(base, "linked-repo", "public", "images", "intro.mp4"));

  for (const segments of [
    [],
    [".."],
    ["..", "secret.png"],
    ["..", "..", "secret.png"],
    ["%2e%2e", "%2e%2e", "secret.png"],
    ["gallery", "..", "..", "..", "..", "secret.png"],
    ["..%2F..%2Fsecret.png"],
    ["gallery%2Fplaceholder-1.svg"],
    ["..%5C..%5Csecret.png"],
    ["..\\..\\secret.png"],
    [join(root, "secret.png")],
    ["C:", "secret.png"],
    ["/etc", "passwd.png"],
    ["logo.svg\u0000.png"],
    ["%00logo.svg"],
    ["%zz.png"],
    ["_index.json"],
    ["missing.png"],
    ["gallery"],
    ["..", "site.json"],
  ]) {
    assert.equal(resolveSiteFile("srv", "media", segments), null, JSON.stringify(segments));
  }
  for (const segments of [["poster.jpg"], ["images", "..", "..", "content", "content.json"], ["images", "logo.svg"], ["images"], ["content", "media", "logo.svg"]]) {
    assert.equal(resolveSiteFile("lnk", "public", segments), null, JSON.stringify(segments));
  }
  for (const slug of ["..", "../srv", "%2e%2e", "srv/..", "srv\\..", "SRV", "", "con"]) {
    assert.equal(resolveSiteFile(slug, "media", ["logo.svg"]), null, slug);
  }
});

test("folder names: the pattern, 63 characters, no Windows device name, never .trash", (t) => {
  const { root } = workspace(t);
  for (const slug of ["con", "prn", "aux", "nul", "com1", "lpt9", ".trash", ".history", "a".repeat(64), "../x", "a\\b", "a/b", "A", "a_b", "-a", "a-", "a--b", ""]) {
    rejects(() => validateSiteSlug(slug), "invalid_slug", 400);
    rejects(() => siteDir(slug), "invalid_slug", 400);
    rejects(() => readSite(slug), "invalid_slug", 400);
  }
  assert.match(rejects(() => validateSiteSlug("demo-site"), "invalid_slug").message, /demo- ή template-/);
  assert.match(rejects(() => validateSiteSlug("a".repeat(64)), "invalid_slug").message, /63/);
  // The server refuses a shape with the New-site dialog's own sentence (one rule, `src/lib/slug.ts`).
  for (const slug of ["a".repeat(64), "A", "a--b", ""]) {
    assert.equal(rejects(() => validateSiteSlug(slug), "invalid_slug").message, slugFormatProblem(slug), slug);
  }
  assert.equal(siteDir("a".repeat(63)), join(root, "a".repeat(63)));
  assert.equal(siteDir("com10"), join(root, "com10"));
});

test("RS-UX-FIX-03: one rule for the folder of a new site: the validator's sentences, plus two characters, the same in the dialogs, the intake import and the demo", () => {
  for (const slug of ["con", "demo-site", "A", "a--b", "", "a".repeat(64)]) {
    assert.equal(newSiteFolderProblem(slug), rejects(() => validateSiteSlug(slug), "invalid_slug").message, slug);
  }
  assert.equal(newSiteFolderProblem("x"), FOLDER_TOO_SHORT, "one letter passes the shape, not the rule of a new name");
  assert.equal(newSiteFolderProblem("dr"), null);
  assert.equal(newSiteFolderProblem("dr-deigmatias"), null);
  assert.equal(newSiteFolderProblem("x"), folderProblem("x", new Set()), "the dialogs' own check says the same");
});

test("a restore entry can never point outside .trash: bad names, absolutes and links are refused, the target untouched", (t) => {
  const { base, root } = workspace(t);
  const repo = linkedFixture(base);
  blank("keep");
  trashSite("keep");
  const before = fingerprint(repo);

  for (const entry of [
    "../linked-repo--20260101T000000000Z",
    "..%2Flinked-repo--20260101T000000000Z",
    `${repo}--20260101T000000000Z`,
    repo,
    "linked-repo",
    "linked-repo--20260101T000000000Z/..",
    "linked-repo--20260101T000000000Z\\..",
  ]) {
    rejects(() => restoreSite(entry), "invalid_request", 400);
  }
  linkDir(repo, join(root, ".trash", "evil--20260101T000000000Z"));
  rejects(() => restoreSite("evil--20260101T000000000Z"), "invalid_request", 400);
  rejects(() => restoreSite("evil--20260101T000000000Z", { slug: "evil-2" }), "invalid_request", 400);
  assert.ok(!existsSync(join(root, "evil")) && !existsSync(join(root, "evil-2")));
  assert.ok(lstatSync(join(root, ".trash", "evil--20260101T000000000Z")).isSymbolicLink(), "the link stays where it was");
  assert.deepEqual(listTrash().map((entry) => entry.slug), ["keep"], "a link in the trash is not listed");
  assert.deepEqual(fingerprint(repo), before);
});

test("a link inside a duplicate's source stops the copy before anything is copied", (t) => {
  const { base, root } = workspace(t);
  const outside = join(base, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "private.png"), PNG);
  const outsideBefore = fingerprint(outside);

  createSite({ slug: "src", displayName: "S", source: { kind: "example", name: "doctor" } });
  linkDir(outside, join(root, "src", "content", "media", "evil"));
  assert.match(
    rejects(() => createSite({ slug: "copy", displayName: "C", source: { kind: "duplicate", from: "src" } }), "unsafe_link", 400).message,
    /συντομεύσεις/,
  );

  const repo = linkedFixture(base);
  createSite({ slug: "lnk", displayName: "L", source: { kind: "link", path: repo } });
  linkDir(outside, join(repo, "public", "images", "evil"));
  rejects(() => createSite({ slug: "copy", displayName: "C", source: { kind: "duplicate", from: "lnk" } }), "unsafe_link", 400);

  assert.deepEqual(readdirSync(root).sort(), ["lnk", "src"], "no copy and no staging folder");
  assert.deepEqual(fingerprint(outside), outsideBefore);
});

test("a duplicate carries the blog folder byte-equal, and a link inside it stops the copy", (t) => {
  const { base, root } = workspace(t);
  const outside = join(base, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "private.md"), "private");

  createSite({ slug: "src", displayName: "S", source: { kind: "example", name: "doctor" } });
  const blogDir = join(root, "src", "content", "blog");
  mkdirSync(blogDir, { recursive: true });
  const indexBytes = Buffer.from('{"posts":["first"]}');
  const postBytes = Buffer.from("# Πρώτο άρθρο");
  writeFileSync(join(blogDir, "_index.json"), indexBytes);
  writeFileSync(join(blogDir, "first.md"), postBytes);

  createSite({ slug: "copy", displayName: "C", source: { kind: "duplicate", from: "src" } });
  assert.deepEqual(readFileSync(join(root, "copy", "content", "blog", "_index.json")), indexBytes);
  assert.deepEqual(readFileSync(join(root, "copy", "content", "blog", "first.md")), postBytes);

  linkDir(outside, join(blogDir, "evil"));
  rejects(() => createSite({ slug: "copy2", displayName: "C2", source: { kind: "duplicate", from: "src" } }), "unsafe_link", 400);
  assert.deepEqual(readdirSync(root).sort(), ["copy", "src"], "no second copy and no staging folder");
});

test("a link inside a site cannot carry a write out of it, nor serve a file from outside", (t) => {
  const { base, root } = workspace(t);
  const outside = join(base, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "x.png"), PNG);
  copyFileSync(DOCTOR_EXAMPLE, join(outside, "content.json"));
  const outsideBefore = fingerprint(outside);

  blank("w");
  linkDir(outside, join(root, "w", "content", "media", "evil"));
  rejects(() => writeSiteMedia("w", [{ path: "content/media/evil/y.png", dataUrl: pngDataUrl() }]), "outside_root", 403);
  rejects(() => writeSiteMedia("w", [{ path: "content/media/evil/sub/y.png", dataUrl: pngDataUrl() }]), "outside_root", 403);
  assert.equal(resolveSiteFile("w", "media", ["evil", "x.png"]), null);
  assert.ok(!listSiteMedia("w").some((entry) => entry.path.includes("evil")), "the media list does not follow the link");

  blank("w2");
  const content = readSite("w2").content;
  const meta = readSite("w2").meta;
  renameSync(join(root, "w2", "content"), join(base, "w2-content-away"));
  linkDir(outside, join(root, "w2", "content"));
  rejects(() => saveSiteContent("w2", content, { ifMatch: { siteId: meta.siteId, revision: 0 }, reason: "manual" }), "outside_root", 403);
  rejects(() => readSite("w2"), "outside_root", 403);
  assert.equal(resolveSiteFile("w2", "media", ["x.png"]), null);

  assert.deepEqual(fingerprint(outside), outsideBefore);
});

test("a linked repository is never written: its bytes and mtimes survive every operation, failed writes included", (t) => {
  const { base, root } = workspace(t);
  const repo = linkedFixture(base);
  const before = fingerprint(repo);
  const unchanged = (step: string) => assert.deepEqual(fingerprint(repo), before, step);

  const meta = createSite({ slug: "drk", displayName: "Συνδεδεμένος", source: { kind: "link", path: repo } });
  unchanged("link");
  const { content } = readSite("drk");
  listSites();
  listSiteMedia("drk");
  resolveSiteFile("drk", "media", ["logo.svg"]);
  resolveSiteFile("drk", "public", ["images", "poster.jpg"]);
  unchanged("reads");

  rejects(() => saveSiteContent("drk", content, { ifMatch: { siteId: meta.siteId, revision: 0 }, reason: "manual" }), "read_only", 403);
  rejects(() => saveSiteContent("drk", {}, { ifMatch: { siteId: meta.siteId, revision: 0 }, reason: "manual" }), "read_only", 403);
  rejects(() => saveSiteContent("drk", content, { ifMatch: { siteId: meta.siteId, revision: 0 }, reason: "restore" }), "read_only", 403);
  rejects(() => writeSiteMedia("drk", [{ path: "content/media/new.png", dataUrl: pngDataUrl() }]), "read_only", 403);
  rejects(() => writeSiteMedia("drk", [{ path: "../x", dataUrl: "" }]), "read_only", 403);
  assert.deepEqual(listHistory("drk"), []);
  rejects(() => readHistory("drk", "2026-09-29T10-11-12-345Z--create"), "not_found", 404);
  unchanged("refused writes");

  const copy = createSite({ slug: "drk-copy", displayName: "Αντίγραφο", source: { kind: "duplicate", from: "drk" } });
  assert.equal(readSite("drk-copy").readOnly, false);
  assert.deepEqual(readSite("drk-copy").content, content);
  assert.deepEqual(readFileSync(join(root, "drk-copy", "public", "images", "poster.jpg")), JPG);
  assert.equal(saveSiteContent("drk-copy", renamed(content, "Επεξεργασμένο"), { ifMatch: { siteId: copy.siteId, revision: 0 }, reason: "manual" }).revision, 1);
  writeSiteMedia("drk-copy", [{ path: "content/media/new.png", dataUrl: pngDataUrl() }]);
  unchanged("duplicate and edits of the copy");

  renameSite("drk", "Νέο όνομα");
  const trashed = trashSite("drk");
  // The stub is site.json and, after the rename, its recovery copy.
  assert.deepEqual(readdirSync(join(root, ".trash", trashed.entry)), ["site.json", META_BACKUP_FILE], "only the stub moved");
  restoreSite(trashed.entry);
  assert.equal(readSite("drk").meta.displayName, "Νέο όνομα");
  unchanged("rename, trash and restore of the stub");
});

test("the list: most recently saved first, broken links explained, what is no site folder skipped", (t) => {
  const { base, root } = workspace(t);
  const gone = linkedFixture(base, "gone-repo");
  createSite({ slug: "gone", displayName: "G", source: { kind: "link", path: gone } });
  blank("older");
  blank("newer");
  save("older", renamed(readSite("older").content, "Αλλαγή"), "manual");
  mkdirSync(join(root, "not-a-site"));
  mkdirSync(join(root, ".tmp-create-x-1234"));
  mkdirSync(join(root, "Bad_Name"));
  removeLinks(gone);
  rmSync(gone, { recursive: true, force: true });

  const sites = listSites();
  assert.equal(sites.filter((site) => !site.broken)[0].slug, "older");
  // A temp folder and a name no site can have are skipped; a folder without site.json is listed as broken (below).
  assert.deepEqual(sites.map((site) => site.slug).sort(), ["gone", "newer", "not-a-site", "older"]);
  assert.match(sites.find((site) => site.slug === "gone")?.broken ?? "", /δεν βρέθηκε/);
  rejects(() => readSite("gone"), "not_found", 404);
  assert.ok(statSync(join(root, "not-a-site")).isDirectory());
});

test("site.json keeps the keys this engine does not know through a save, a rename and a restore", (t) => {
  const { root } = workspace(t);
  blank("keep", "Κράτα");
  const file = join(root, "keep", "site.json");
  const future = { note: "from a newer engine", nested: { a: 1 } };
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), futureKey: future }, null, 2)}\n`);

  save("keep", renamed(readSite("keep").content, "Αλλαγή"), "manual");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).futureKey, future, "kept by a save");
  assert.equal(JSON.parse(readFileSync(file, "utf8")).revision, 1);

  renameSite("keep", "Νέο όνομα");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).futureKey, future, "kept by a rename");

  const entry = trashSite("keep");
  const restored = restoreSite(entry.entry, { slug: "keep-2" });
  const moved = JSON.parse(readFileSync(join(root, "keep-2", "site.json"), "utf8"));
  assert.equal(moved.slug, "keep-2");
  assert.deepEqual(moved.futureKey, future, "kept by a restore under another folder name");
  assert.equal("futureKey" in restored, false, "the API answer stays the SiteMeta shape");
  assert.equal(readSite("keep-2").meta.displayName, "Νέο όνομα");
});

test("site.json keeps unknown keys inside source and link too, while the engine's own values win", (t) => {
  const { base, root } = workspace(t);
  blank("nest", "Φωλιά");
  const file = join(root, "nest", "site.json");
  const stored = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, `${JSON.stringify({ ...stored, source: { ...stored.source, importedAt: "2026-09-01" } }, null, 2)}\n`);
  save("nest", renamed(readSite("nest").content, "Αλλαγή"), "manual");
  renameSite("nest", "Νέα φωλιά");
  const entry = trashSite("nest");
  restoreSite(entry.entry, { slug: "nest-2" });
  const moved = JSON.parse(readFileSync(join(root, "nest-2", "site.json"), "utf8"));
  assert.deepEqual(moved.source, { kind: "blank", ref: null, importedAt: "2026-09-01" }, "kept through a save, a rename and a restore");
  assert.equal(moved.link, null);
  assert.deepEqual(readSite("nest-2").meta.source, { kind: "blank", ref: null }, "the API answer stays the SiteMeta shape");

  const repo = linkedFixture(base, "nest-repo");
  createSite({ slug: "nest-link", displayName: "Σύνδεση", source: { kind: "link", path: repo } });
  const linkFile = join(root, "nest-link", "site.json");
  const linked = JSON.parse(readFileSync(linkFile, "utf8"));
  writeFileSync(linkFile, `${JSON.stringify({ ...linked, link: { ...linked.link, branch: "main" } }, null, 2)}\n`);
  renameSite("nest-link", "Άλλο όνομα");
  assert.deepEqual(JSON.parse(readFileSync(linkFile, "utf8")).link, { path: repo, branch: "main" });
});

test("a site whose site.json cannot be read is listed as broken, holds its name, and can go to the trash and back", (t) => {
  const { root } = workspace(t);
  blank("bad", "Χαλασμένο");
  blank("half");
  writeFileSync(join(root, "bad", "site.json"), "{ not json");
  writeFileSync(join(root, "half", "site.json"), `${JSON.stringify({ displayName: "Μισό" })}\n`);
  mkdirSync(join(root, "no-meta"));

  const listed = listSites();
  assert.deepEqual(listed.map((site) => site.slug).sort(), ["bad", "half", "no-meta"], "a folder with no site.json at all too");
  for (const slug of ["bad", "half", "no-meta"]) {
    const site = listed.find((candidate) => candidate.slug === slug);
    assert.equal(site?.displayName, slug, "listed under its folder name");
    assert.equal(site?.vertical, "doctor", "the document's vertical");
    assert.equal(site?.siteId, "");
    assert.match(site?.broken ?? "", /site\.json.*κάδο/);
    assert.ok(!Number.isNaN(Date.parse(site?.updatedAt ?? "")));
  }
  for (const slug of ["bad", "half"]) assert.match(rejects(() => readSite(slug), "invalid_content", 400).message, /site\.json\) είναι κατεστραμμένο/);
  assert.match(listed.find((site) => site.slug === "no-meta")?.broken ?? "", /δεν έχει αρχείο στοιχείων/);
  rejects(() => readSite("no-meta"), "not_found", 404);
  rejects(() => blank("bad"), "exists", 409);
  rejects(() => blank("no-meta"), "exists", 409);

  const entry = trashSite("bad");
  assert.equal(entry.displayName, "bad");
  assert.deepEqual(listSites().map((site) => site.slug).sort(), ["half", "no-meta"]);
  assert.deepEqual(listTrash().map((trashed) => trashed.entry), [entry.entry]);
  assert.equal(readFileSync(join(root, ".trash", entry.entry, "site.json"), "utf8"), "{ not json", "moved as it was");

  const back = restoreSite(entry.entry);
  assert.equal(back.slug, "bad");
  assert.equal(readFileSync(join(root, "bad", "site.json"), "utf8"), "{ not json", "restored as it was");
  assert.ok(listSites().find((site) => site.slug === "bad")?.broken);

  // The folder without site.json frees its name the same way, and comes back as it went.
  const bare = trashSite("no-meta");
  assert.equal(bare.displayName, "no-meta");
  assert.deepEqual(readdirSync(join(root, ".trash", bare.entry)), []);
  blank("no-meta", "Νέος");
  rejects(() => restoreSite(bare.entry), "exists", 409);
  const elsewhere = restoreSite(bare.entry, { slug: "no-meta-2" });
  assert.equal(elsewhere.slug, "no-meta-2");
  assert.deepEqual(readdirSync(join(root, "no-meta-2")), [], "nothing written into it");
  rejects(() => trashSite("never-there"), "not_found", 404);
});

test("a site of a vertical this engine does not support is listed with the Greek reason, holds its name, can go to the trash and back, and never opens", (t) => {
  // A kind of site outside SUPPORTED_VERTICALS (one removed, or one a newer engine added) in site.json and content.json.
  const unsupported = "observatory";
  assert.equal(isSupportedVertical(unsupported), false);
  const { root } = workspace(t);
  blank("other-kind", "Άλλο είδος");
  const metaFile = join(root, "other-kind", "site.json");
  const contentFile = join(root, "other-kind", "content", "content.json");
  const otherMeta = `${JSON.stringify({ ...JSON.parse(readFileSync(metaFile, "utf8")), vertical: unsupported }, null, 2)}\n`;
  writeFileSync(metaFile, otherMeta);
  const otherDocument = { ...JSON.parse(readFileSync(contentFile, "utf8")), vertical: unsupported, telescopes: [] };
  writeFileSync(contentFile, JSON.stringify(otherDocument));
  const reason = errorSentence("unsupported_site");
  assert.ok(reason);
  assert.match(reason, /^Ο επεξεργαστής δεν υποστηρίζει αυτό το είδος ιστότοπου/);

  const listed = listSites().find((site) => site.slug === "other-kind");
  assert.equal(listed?.broken, reason, "listed, with the reason in Greek");
  assert.equal(listed?.displayName, "other-kind");
  assert.equal(rejects(() => readSite("other-kind"), "unsupported_site", 400).message, reason, "never opened, never a crash");
  rejects(() => blank("other-kind"), "exists", 409);

  const entry = trashSite("other-kind");
  assert.deepEqual(listSites().map((site) => site.slug), []);
  assert.equal(readFileSync(join(root, ".trash", entry.entry, "site.json"), "utf8"), otherMeta, "moved as it was");
  assert.equal(restoreSite(entry.entry).slug, "other-kind");
  assert.equal(readFileSync(metaFile, "utf8"), otherMeta, "restored as it was");
  assert.equal(listSites()[0].broken, reason);

  // A doctor site.json over such a document (a hand-edited folder) is refused the same way when opened.
  blank("mixed");
  writeFileSync(join(root, "mixed", "content", "content.json"), JSON.stringify(otherDocument));
  assert.equal(rejects(() => readSite("mixed"), "unsupported_site", 400).message, reason);
});

test("autosave snapshots go on after the PC clock moves backwards", (t) => {
  workspace(t);
  blank("clock");
  const original = readSite("clock").content;
  save("clock", renamed(original, "Ένα"), "manual");
  // Written while the clock was an hour ahead: the stamps and the files' write times both lie in the future now.
  const hourAhead = 60 * 60 * 1000;
  ageSnapshots("clock", -hourAhead);
  const history = join(siteDir("clock"), ".history");
  const touch = (file: string, time: number) => utimesSync(join(history, file), time / 1000, time / 1000);
  for (const file of readdirSync(history)) touch(file, Date.now() + hourAhead);
  const before = listHistory("clock");

  save("clock", renamed(original, "Δύο"), "auto");
  const after = listHistory("clock");
  assert.equal(after.length, before.length + 1, "not skipped until the clock catches up");
  assert.equal(after[0].message, "Αυτόματη αποθήκευση");
  assert.ok(after[0].sha > before[0].sha, "still the newest: the order holds");
  assert.equal(readHistory("clock", after[0].sha).identity.name.el, "Δύο");

  save("clock", renamed(original, "Τρία"), "auto");
  assert.equal(listHistory("clock").length, after.length, "the next autosave within 10 minutes of that write still writes none");

  touch(`${after[0].sha}.json`, Date.now() - AUTO_SNAPSHOT_MIN_AGE_MS - 60_000);
  save("clock", renamed(original, "Τέσσερα"), "auto");
  const later = listHistory("clock");
  assert.equal(later.length, after.length + 1, "ten minutes after it was written, the next one");
  assert.equal(readHistory("clock", later[0].sha).identity.name.el, "Τέσσερα");
});

test("a folder change waits for a running backup but not for a publish (audit 37 D-1 follow-up)", async (t) => {
  const { base } = workspace(t);
  const previousRepos = process.env.RESTORIA_REPOS_DIR;
  process.env.RESTORIA_REPOS_DIR = join(base, "repos");
  t.after(() => {
    if (previousRepos === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previousRepos;
  });
  const isBusy = (err: unknown) => err instanceof SiteError && err.code === "busy";
  blank("bak", "Αντίγραφο");
  const releaseBackup = acquireSiteLock("bak", "backup");
  setTimeout(releaseBackup, 300);
  const renamed = await withSiteLockAfterBackup("bak", "rename", () => renameSite("bak", "Νέο όνομα"));
  assert.equal(renamed.displayName, "Νέο όνομα", "the rename ran once the backup ended");

  const releasePublish = acquireSiteLock("bak", "publish");
  await assert.rejects(withSiteLockAfterBackup("bak", "trash", () => trashSite("bak")), isBusy);
  releasePublish();

  const releaseLongBackup = acquireSiteLock("bak", "backup");
  await assert.rejects(withSiteLockAfterBackup("bak", "trash", () => trashSite("bak"), 400), isBusy, "a backup that outlasts the wait");
  releaseLongBackup();
});

test("a save whose answer was lost does not make the same tab's next save «stale» (M3)", (t) => {
  workspace(t);
  const first = blank("site-a");
  const original = readSite("site-a").content;
  const base = { siteId: first.siteId, revision: 0 };
  // The save reached the disk; the tab never heard back, so it still names revision 0.
  saveSiteContent("site-a", renamed(original, "Πρώτη"), { ifMatch: base, reason: "auto", saveId: "save-aaaa-1" });
  const next = saveSiteContent("site-a", renamed(original, "Δεύτερη"), {
    ifMatch: base,
    reason: "auto",
    saveId: "save-bbbb-2",
    unansweredSaveId: "save-aaaa-1",
  });
  assert.equal(next.revision, 2);
  assert.equal(readSite("site-a").content.identity.name.el, "Δεύτερη");
  // Another tab's save in between is still refused, whatever id the late tab names.
  saveSiteContent("site-a", renamed(original, "Άλλη καρτέλα"), { ifMatch: { siteId: first.siteId, revision: 2 }, reason: "auto", saveId: "save-cccc-3" });
  rejects(
    () => saveSiteContent("site-a", renamed(original, "Αργή"), { ifMatch: { siteId: first.siteId, revision: 2 }, reason: "auto", unansweredSaveId: "save-bbbb-2" }),
    "stale",
    409,
  );
});

test("DATA-006: several saves in a row whose answers were lost are still the same tab's, not «stale»", (t) => {
  workspace(t);
  const first = blank("site-a");
  const original = readSite("site-a").content;
  // Every answer is lost, so the tab keeps naming revision 0 and the save before as the unanswered one.
  const base = { siteId: first.siteId, revision: 0 };
  saveSiteContent("site-a", renamed(original, "A"), { ifMatch: base, reason: "auto", saveId: "save-aaaa-1" });
  saveSiteContent("site-a", renamed(original, "B"), { ifMatch: base, reason: "auto", saveId: "save-bbbb-2", unansweredSaveId: "save-aaaa-1" });
  const third = saveSiteContent("site-a", renamed(original, "C"), { ifMatch: base, reason: "auto", saveId: "save-cccc-3", unansweredSaveId: "save-bbbb-2" });
  assert.equal(third.revision, 3);
  assert.equal(readSite("site-a").content.identity.name.el, "C");
  // A tab that heard back revision 3 meanwhile, naming the chain's last id with an older base, is refused.
  rejects(
    () => saveSiteContent("site-a", renamed(original, "D"), { ifMatch: { siteId: first.siteId, revision: 1 }, reason: "auto", unansweredSaveId: "save-cccc-3" }),
    "stale",
    409,
  );
});

test("a rename held by a scanner is tried again with growing waits, about 1.5 s in all (L10)", () => {
  const total = RENAME_RETRY_DELAYS_MS.reduce((sum, wait) => sum + wait, 0);
  assert.ok(total >= 1000 && total <= 2000, `${total} ms`);
  assert.ok(RENAME_RETRY_DELAYS_MS.every((wait, index) => index === 0 || wait > RENAME_RETRY_DELAYS_MS[index - 1]), "growing");
});

test("a rename refused for a moment (a scanner holds the file) is tried again and goes through (L7, L10)", (t) => {
  const { base } = workspace(t);
  const from = join(base, "staging");
  const to = join(base, "target");
  mkdirSync(from);
  const realRename = nodeFs.renameSync;
  let refusals = 2;
  const rename = t.mock.method(nodeFs, "renameSync", (source: PathLike, target: PathLike) => {
    if (refusals-- > 0) throw Object.assign(new Error("busy"), { code: "EPERM" });
    return realRename(source, target);
  });
  syncBuiltinESMExports();
  try {
    renameWithRetry(from, to);
    assert.equal(rename.mock.callCount(), 3);
    assert.equal(existsSync(to), true);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("a save whose site.json cannot be written puts the document back, so it never changes without its revision (L4)", (t) => {
  const { root } = workspace(t);
  blank("meta", "Πριν");
  const documentFile = join(root, "meta", "content", "content.json");
  const before = readFileSync(documentFile, "utf8");
  // A folder where site.json's previous copy goes: writing site.json fails.
  mkdirSync(join(root, "meta", META_BACKUP_FILE));
  assert.throws(() => save("meta", renamed(readSite("meta").content, "Μετά")));
  assert.equal(readFileSync(documentFile, "utf8"), before, "the document it replaced is back");
  assert.equal(readSite("meta").meta.revision, 0);
});

test("leftovers of stopped runs older than an hour are swept; the trash and every other file stay (L12)", (t) => {
  const { root } = workspace(t);
  blank("site-a");
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const make = (path: string, folder = false) => {
    mkdirSync(folder ? path : dirname(path), { recursive: true });
    if (!folder) writeFileSync(path, "x");
    utimesSync(path, old, old);
    return path;
  };
  const tempFile = make(join(root, "site-a", "content", "content.json.tmp-1234-abcdef01"));
  const staging = make(join(root, ".restore-site-b-0123abcd"), true);
  const fresh = join(root, "site-a", "site.json.tmp-1234-abcdef02");
  writeFileSync(fresh, "x");
  const trashed = make(join(root, ".trash", "site-c--20260101T000000000Z", "site.json.tmp-1-abcdef03"));
  const other = make(join(root, "site-a", "content", "media", "photo.tmp-old.png"));

  const removed = sweepLeftovers(root, Date.now() - 60 * 60 * 1000);
  assert.deepEqual(removed.sort(), [staging, tempFile].sort());
  for (const kept of [fresh, trashed, other]) assert.equal(existsSync(kept), true, kept);
  assert.equal(readSite("site-a").meta.slug, "site-a");
});

// ---- plan 40 A21: a new site is hidden from search engines, explicitly ------------------------------------------------

test("A21: every source of a new site writes identity.noindex: true into its file; a copy of a launched site is hidden again", { skip: TEMPLATES_SKIP }, (t) => {
  const { root } = workspace(t);
  /** What the site's `content.json` says, as stored — the key itself, never the schema's default. */
  const stored = (slug: string): unknown => (JSON.parse(readFileSync(join(root, slug, "content", "content.json"), "utf8")) as { identity: Record<string, unknown> }).identity.noindex;

  createSite({ slug: "dr-example", displayName: "Παράδειγμα", source: { kind: "example", name: "doctor" } });
  createSite({ slug: "dr-starter", displayName: "Starter", source: { kind: "starter", vertical: "doctor" } });
  blank("dr-blank");
  const parsed = parseClientPresetText(readFileSync(join(ENGINE, "templates", "clients", "example-doctor.json"), "utf8"));
  assert.ok(parsed.ok);
  createSite({ slug: "dr-preset", displayName: "Πελάτης", source: { kind: "preset", preset: parsed.preset } });
  for (const slug of ["dr-example", "dr-starter", "dr-blank", "dr-preset"]) assert.equal(stored(slug), true, slug);

  // The Owner launched a site: its file says false. A copy of it is a new site and starts hidden; the original is untouched.
  const launched = JSON.parse(JSON.stringify(readSite("dr-blank").content)) as { identity: Record<string, unknown> };
  launched.identity.noindex = false;
  save("dr-blank", launched);
  assert.equal(stored("dr-blank"), false);
  createSite({ slug: "dr-copy", displayName: "Αντίγραφο", source: { kind: "duplicate", from: "dr-blank" } });
  assert.equal(stored("dr-copy"), true);
  assert.equal(stored("dr-blank"), false, "the launched site itself is never changed by a copy of it");
  const original = readSite("dr-blank").content;
  assert.deepEqual(readSite("dr-copy").content, { ...original, identity: { ...original.identity, noindex: true } }, "the copy is the original, hidden, and nothing else");
});
