import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { ContentSchema, parseContent } from "@/lib/schema";
import { kitOf, THEME_KITS } from "@/lib/theme-kits";
import { runPrePublishChecks } from "../publish/checks";
import { prePublishInput } from "../publish/site-checks";
import { clientFilesDir } from "./client-files";
import { readSiteClientRecord } from "./clients";
import { QUICKSTART_ORIGIN } from "./dashboard-copy";
import nodeFs, { type PathLike } from "node:fs";
import { bindBundle } from "./quickstart-bind";
import { list, propsOf, rec, sectionsOfType, type Doc } from "./quickstart-smart";
import { createSiteFromBody } from "./site-create";
import type { PrepareContent } from "./sites";
import { syncBuiltinESMExports } from "node:module";
import { fakeEngine, fullDocument, makeDocument, minimalDocument, photo, ANY_UPLOAD } from "./quickstart-test-fixture";
import { detectFormat } from "./quickstart-formats";
import { applyUpdate, checkImport, convertUpload, createImport, exportSite, previewUpdate, QuickstartFlowError, siteToBundle, templateFile } from "./quickstart-server";
import { fullFixture, minimalFixture } from "./quickstart-fixtures";
import { refusalHelp } from "./quickstart-copy";
import { QUICKSTART_FORMATS, type QuickstartBundle } from "./quickstart-types";
import { createSite, readSite, readSiteHandoff, replaceSiteMedia, saveSiteContent, sitesRoot } from "./sites";

/**
 * The four flows with the readers and writers of streams A and B replaced by small fakes (`fakeEngine`): a site is made
 * and updated in a temp sites root, and what the plan promises is checked on the real files.
 */

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-quickstart-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

const backups: string[] = [];
const scheduleBackup = (slug: string) => void backups.push(slug);

function stagingFolders(): string[] {
  return readdirSync(sitesRoot()).filter((name) => name.startsWith(".tmp-"));
}

async function create(t: TestContext, bundle: QuickstartBundle, folder: string) {
  const { engine } = fakeEngine(bundle);
  return createImport({ upload: ANY_UPLOAD, check: false, site: { folder, listName: "Δοκιμή" } }, { engine, scheduleBackup });
}

function blockingIds(slug: string): string[] {
  return runPrePublishChecks(prePublishInput(slug)).blocking.map((finding) => `${finding.id}: ${finding.message.slice(0, 160)} [${(finding.items ?? []).slice(0, 12).join(" | ")}]`);
}

test("a full document makes a valid, hidden site: photos copied, staging gone, backup queued, client file and record kept", async (t) => {
  workspace(t);
  const created = await create(t, fullDocument(), "dr-vlachopoulou");
  assert.equal(created.slug, "dr-vlachopoulou");
  assert.equal(created.editorUrl, "/restoria/sites/dr-vlachopoulou");
  assert.ok(backups.includes("dr-vlachopoulou"));
  assert.deepEqual(stagingFolders(), [], "the staging folder is gone");

  const { content, meta } = readSite("dr-vlachopoulou");
  assert.deepEqual(meta.source, { kind: "preset", ref: QUICKSTART_ORIGIN }, "UXF2-B8-B (B8-02): the card says «Από αρχείο γρήγορης έναρξης»");
  assert.doesNotThrow(() => ContentSchema.parse(content));
  assert.equal(content.identity.noindex, true, "nothing is published: the site starts hidden");
  const media = readdirSync(join(sitesRoot(), "dr-vlachopoulou", "content", "media", "client"));
  assert.ok(media.includes("portrait.jpg") && media.includes("logo.png") && media.includes("gallery-1.png"), media.join(","));
  assert.equal(content.identity.logo, "content/media/client/logo.png");

  const keptPath = join(clientFilesDir(), "dr-vlachopoulou.json");
  const kept = JSON.parse(readFileSync(keptPath, "utf8")) as Record<string, unknown>;
  assert.ok(kept.quickstart, "the kept client file holds the quickstart block");
  assert.equal("photosFolder" in kept, false, "the kept file never names the staging folder");
  assert.deepEqual((kept.quickstart as { formsEmail: string }).formsEmail, "forms@dermatologia-test.gr");

  const record = readSiteClientRecord("dr-vlachopoulou");
  assert.equal(record?.accounts?.cloudflare.login, "info@dermatologia-test.gr");
});

test("both documents give a site the pre-publish checks do not block", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "full-site");
  await create(t, minimalDocument(), "minimal-site");
  assert.deepEqual(blockingIds("full-site"), []);
  assert.deepEqual(blockingIds("minimal-site"), []);
});

/** Every key name of `value`, at any depth. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...keysOf(child)]);
}

test("RS-ANIM-06: a whole site made from a quickstart file, with a seed's variation, holds no animation key and no component defaults", async (t) => {
  workspace(t);
  const bundle = fullDocument();
  bundle.document.header.design.seed = 4242;
  await create(t, bundle, "calm-site");
  const { content } = readSite("calm-site");
  const keys = keysOf(content);
  assert.ok(!keys.includes("animation"), "no animation key in any section, element or part");
  assert.ok(!keys.includes("components"), "no component defaults anywhere");
  assert.ok(!Object.hasOwn(content.theme.motion ?? {}, "components"), "no theme.motion.components");
});

test("the same seed and design make the same site twice", async (t) => {
  workspace(t);
  const bundle = fullDocument();
  bundle.document.header.design.seed = 777;
  bundle.document.header.design.style = THEME_KITS[3].id;
  bundle.document.header.design.phoneMenu = "tabs";
  await create(t, bundle, "same-one");
  await create(t, bundle, "same-two");
  const first = readSite("same-one");
  assert.deepEqual(first.content, readSite("same-two").content);
  assert.equal(kitOf(first.content.theme)?.id, THEME_KITS[3].id, "the file's style wins over the seed's pick");
  assert.equal(first.content.site.header.mobileMenu, "tabs");
  assert.equal(first.meta.variationSeed, 777);
});

test("a folder that exists is a 409 site_exists and nothing is written over it", async (t) => {
  workspace(t);
  await create(t, minimalDocument(), "taken");
  const before = readFileSync(join(sitesRoot(), "taken", "content", "content.json"), "utf8");
  await assert.rejects(create(t, fullDocument(), "taken"), (error) => error instanceof QuickstartFlowError && error.status === 409 && error.body.error === "site_exists");
  assert.equal(readFileSync(join(sitesRoot(), "taken", "content", "content.json"), "utf8"), before);
  assert.deepEqual(stagingFolders(), []);
});

test("a refused file creates nothing; a thrown error after staging leaves no staging folder", async (t) => {
  workspace(t);
  const refusal = { code: "required_missing" as const, severity: "refusal" as const, message: "Λείπει το όνομα." };
  const { engine } = fakeEngine(minimalDocument(), { problems: [refusal] });
  await assert.rejects(createImport({ upload: ANY_UPLOAD, check: false, site: { folder: "refused", listName: "x" } }, { engine, scheduleBackup }), (error) => error instanceof QuickstartFlowError && error.status === 422);
  assert.equal(existsSync(join(sitesRoot(), "refused")), false);
  mkdirSync(sitesRoot(), { recursive: true });

  const broken = fullDocument();
  broken.document.values.set("contact.phone", "not-a-phone!");
  broken.document.values.set("contact.email", "nonsense");
  const result = await create(t, broken, "broken-input").catch((error: unknown) => error);
  assert.deepEqual(stagingFolders(), [], "staging is removed on every exit");
  void result;
});

test("the check answers the summary and the proposed folder, and writes nothing", async (t) => {
  workspace(t);
  const { engine } = fakeEngine(fullDocument());
  const check = await checkImport({ upload: ANY_UPLOAD, check: true }, engine);
  assert.equal(check.ok, true);
  assert.equal(check.summary?.doctorName, "Δρ. Μαρία Βλαχοπούλου");
  assert.equal(check.summary?.counts.services, 2);
  assert.equal(check.proposed.folderExists, false);
  assert.match(check.proposed.folder, /^[a-z][a-z0-9-]*$/);
  assert.deepEqual(existsSync(sitesRoot()) ? readdirSync(sitesRoot()) : [], []);
});

test("export then update with the same file is an empty diff, and an apply of it changes nothing", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "round-trip");
  const exported = await siteToBundle("round-trip");
  const { engine } = fakeEngine(exported);
  const { revision, siteId } = readSite("round-trip").meta;
  const preview = await previewUpdate("round-trip", { upload: ANY_UPLOAD, mode: "preview" }, { engine });
  assert.equal(preview.empty, true);
  assert.deepEqual([preview.diff.changed, preview.diff.added], [[], []]);
  const applied = await applyUpdate("round-trip", { upload: ANY_UPLOAD, mode: "apply", base: { siteId, revision } }, { engine });
  assert.deepEqual(applied, { ok: true, nothingToChange: true, changedCount: 0 }, "no revision field either");
  assert.equal(readSite("round-trip").meta.revision, revision, "no new revision");
});

test("a site with an SVG logo: its own export fed back (the logo as the reader gives it, empty) is an empty diff and an apply changes nothing", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "svg-logo");
  const { meta, content } = readSite("svg-logo");
  const withSvg = structuredClone(content) as unknown as Doc;
  rec(withSvg.identity).logo = "content/media/client/logo.svg";
  saveSiteContent("svg-logo", parseContent(withSvg), { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const exported = await siteToBundle("svg-logo");
  assert.equal(exported.document.values.get("practice.logo"), "logo.svg", "the export names the logo");
  assert.equal(exported.photos.has("logo.svg"), false, "but cannot carry its bytes");
  // The reader treats a photo field whose file did not arrive as empty (`photo_missing`).
  exported.document.values.set("practice.logo", "");
  const { engine } = fakeEngine(exported);
  const { revision, siteId } = readSite("svg-logo").meta;
  const preview = await previewUpdate("svg-logo", { upload: ANY_UPLOAD, mode: "preview" }, { engine });
  assert.deepEqual([preview.diff.changed, preview.diff.added, preview.diff.emptied], [[], [], []]);
  assert.equal(preview.empty, true);
  const applied = await applyUpdate("svg-logo", { upload: ANY_UPLOAD, mode: "apply", base: { siteId, revision }, clear: ["practice.logo"] }, { engine });
  assert.deepEqual(applied, { ok: true, nothingToChange: true, changedCount: 0 });
  assert.equal(readSite("svg-logo").meta.revision, revision, "no new revision");
  assert.equal(readSite("svg-logo").content.identity.logo, "content/media/client/logo.svg");
});

test("with the real reader and writer: a site with an SVG logo, its own export fed back unchanged, is an empty diff in every format", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "svg-real");
  const { meta, content } = readSite("svg-real");
  const withSvg = structuredClone(content) as unknown as Doc;
  rec(withSvg.identity).logo = "content/media/client/logo.svg";
  saveSiteContent("svg-real", parseContent(withSvg), { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  for (const format of QUICKSTART_FORMATS) {
    const exported = await exportSite("svg-real", { format, labels: "el" });
    const upload = { file: { name: exported.fileName, data: Buffer.from(exported.bytes).toString("base64") } };
    const preview = await previewUpdate("svg-real", { upload, mode: "preview" });
    const moved = [...preview.diff.changed, ...preview.diff.added, ...preview.diff.emptied].map((field) => `${field.key}@${field.locale}: ${JSON.stringify(field.before)} → ${JSON.stringify(field.after)}`);
    assert.deepEqual(moved, [], format);
    assert.equal(preview.empty, true, format);
  }
});

test("with the real reader and writer: a copy of the dr-deigmatias content, exported and fed back unchanged, is an empty diff in every format", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "copy-real");
  const { meta } = readSite("copy-real");
  // Read only, parsed in memory: the fixture file itself is never written.
  const fixture = parseContent(JSON.parse(readFileSync(join(process.cwd(), "src", "lib", "test-fixtures", "dr-deigmatias", "content.json"), "utf8")));
  saveSiteContent("copy-real", fixture, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  for (const format of QUICKSTART_FORMATS) {
    const exported = await exportSite("copy-real", { format, labels: "el" });
    const upload = { file: { name: exported.fileName, data: Buffer.from(exported.bytes).toString("base64") } };
    const preview = await previewUpdate("copy-real", { upload, mode: "preview" });
    const moved = [...preview.diff.changed, ...preview.diff.added, ...preview.diff.emptied].map((field) => `${field.key}@${field.locale}: ${JSON.stringify(field.before)} → ${JSON.stringify(field.after)}`);
    assert.deepEqual(moved, [], format);
    assert.deepEqual([preview.diff.removedPlaces, preview.diff.addedPlaces], [[], []], format);
  }
});

test("ticking «Διαγραφή» on a field whose emptying changes nothing answers nothing_to_change and saves no revision", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "tick-nothing");
  const { meta, content } = readSite("tick-nothing");
  const edited = structuredClone(content) as unknown as Doc;
  const privacy = (list(edited.pages) as Doc[]).find((page) => page.slug === "privacy");
  const legal = (list(privacy?.sections) as Doc[]).find((section) => section.type === "legal");
  assert.ok(legal, "the site has a privacy page");
  rec(legal.props).sections = [{ h: { el: "", en: "" }, p: { el: "Το κείμενο.", en: "The text." } }];
  saveSiteContent("tick-nothing", parseContent(edited), { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const exported = await siteToBundle("tick-nothing");
  assert.ok(exported.document.values.has("legal.privacyText"));
  exported.document.values.set("legal.privacyText", "");
  const { engine } = fakeEngine(exported);
  const now = readSite("tick-nothing").meta;
  const applied = await applyUpdate("tick-nothing", { upload: ANY_UPLOAD, mode: "apply", base: { siteId: now.siteId, revision: now.revision }, clear: ["legal.privacyText"] }, { engine });
  assert.deepEqual(applied, { ok: true, nothingToChange: true, changedCount: 0 });
  assert.equal(readSite("tick-nothing").meta.revision, now.revision, "no revision");
});

test("a kept file that cannot be written after the save is logged, and the update is still answered with its revision", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "kept-fails");
  const keptPath = join(clientFilesDir(), "kept-fails.json");
  const exported = await siteToBundle("kept-fails");
  exported.document.values.set("forms.email", "changed-forms@dermatologia-test.gr");
  const { engine } = fakeEngine(exported);
  const { meta } = readSite("kept-fails");

  const realRename = nodeFs.renameSync;
  const failing = t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    if (String(to) === keptPath) throw Object.assign(new Error("disk full"), { code: "EIO" });
    return realRename(from, to);
  });
  const logged = t.mock.method(console, "error", () => {});
  syncBuiltinESMExports();
  let applied;
  try {
    applied = await applyUpdate("kept-fails", { upload: ANY_UPLOAD, mode: "apply", base: { siteId: meta.siteId, revision: meta.revision } }, { engine });
  } finally {
    failing.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(applied && "revision" in applied, "answered as an applied update");
  assert.equal(applied.revision, meta.revision + 1);
  assert.equal(readSite("kept-fails").meta.revision, meta.revision + 1, "the revision is saved");
  assert.equal(logged.mock.calls.some((call) => String(call.arguments[0]).includes("the update was saved, but the client record could not be updated")), true, "the error is logged");
});

test("a failed save leaves none of the photos the update wrote", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "orphans");
  const mediaFolder = join(sitesRoot(), "orphans", "content", "media", "client");
  const before = readdirSync(mediaFolder).sort();
  const file = await siteToBundle("orphans");
  file.document.values.set("doctor.portrait", "fresh-face.png");
  file.photos.set("fresh-face.png", photo("fresh-face.png", "png"));
  const { engine } = fakeEngine(file);
  const { meta } = readSite("orphans");
  const request = { upload: ANY_UPLOAD, mode: "apply" as const, base: { siteId: meta.siteId, revision: meta.revision } };

  const realRename = nodeFs.renameSync;
  const failing = t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    if (String(to).endsWith("content.json")) throw Object.assign(new Error("disk full"), { code: "EIO" });
    return realRename(from, to);
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(applyUpdate("orphans", request, { engine }), /disk full/);
  } finally {
    failing.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(readdirSync(mediaFolder).sort(), before, "exactly the files written for the failed update are gone");
  assert.equal(readSite("orphans").meta.revision, meta.revision, "nothing was saved");

  const applied = await applyUpdate("orphans", request, { engine });
  assert.equal("revision" in applied && applied.revision, meta.revision + 1);
  assert.equal(readdirSync(mediaFolder).length, before.length + 1, "the same update, when the save works, keeps its photo");
});

// ---- the blurred cover photo of a new site and of an update (DRK1112, `practice.heroBlur`) -----------------------------

/** The top section's props of a saved site. */
const savedHero = (slug: string): Doc => propsOf(sectionsOfType(readSite(slug).content as unknown as Doc, "doctor-hero")[0].section);
const HERO_PATH = "content/media/client/hero.jpg";
/** A photo sharp can read, and bytes that pass the photo check (the first bytes of a JPEG) but that sharp cannot read. */
const readablePhoto = () => sharp({ create: { width: 640, height: 360, channels: 3, background: "#4a6fa5" } }).jpeg().toBuffer();
const UNREADABLE_PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const BLUR_WARNING = "practice.heroBlur";

/** The full file with the centred layout: a new site's cover photo is the centred hero's background (a split hero keeps none, RS-HERO-SPLIT-BG). */
function centredDocument(): QuickstartBundle {
  const bundle = fullDocument();
  bundle.document.header.design.home = "centered";
  return bundle;
}

async function createWithBlur(t: TestContext, slug: string, photoBytes: Buffer) {
  const bundle = centredDocument();
  bundle.document.values.set("practice.heroBlur", "soft");
  bundle.photos.set("hero.jpg", { name: "hero.jpg", bytes: photoBytes, mime: "image/jpeg" });
  return create(t, bundle, slug);
}

test("a new site whose blurred cover photo cannot be made keeps the sharp photo, claims no blur and warns", async (t) => {
  workspace(t);
  t.mock.method(console, "error", () => {});
  const created = await createWithBlur(t, "blur-fails", UNREADABLE_PHOTO);
  assert.deepEqual(created.warnings.map((warning) => warning.key), [BLUR_WARNING]);
  const hero = savedHero("blur-fails");
  assert.equal(hero.background, HERO_PATH, "the sharp photo is drawn");
  assert.equal("backgroundBlur" in hero || "backgroundSource" in hero, false, "no blur is claimed");
  assert.equal(existsSync(join(sitesRoot(), "blur-fails", "content", "media", "hero")), false, "no copy was left behind");
});

test("a new site whose blurred cover photo can be made points at the copy and warns of nothing", async (t) => {
  workspace(t);
  const created = await createWithBlur(t, "blur-works", await readablePhoto());
  assert.deepEqual(created.warnings.filter((warning) => warning.key === BLUR_WARNING), []);
  const hero = savedHero("blur-works");
  assert.equal(hero.backgroundBlur, "soft");
  assert.equal(hero.backgroundSource, HERO_PATH);
  assert.match(String(hero.background), /^content\/media\/hero\/hero-[0-9a-f]{8}-blur-soft\.jpg$/);
});

// Seeds whose variation gives the example's hero the centred layout (2) and «Με πορτρέτο» (1): `createSite` picks the layout after the file is
// bound, so the cover photo is kept or dropped on the layout the site ends up with (RS-HERO-SPLIT-BG).
const SEED_CENTRED_HERO = 2;
const SEED_SPLIT_HERO = 1;

async function heroOfSeededSite(t: TestContext, slug: string, seed: number, home?: string): Promise<Doc> {
  const bundle = fullDocument();
  bundle.document.header.design.seed = seed;
  if (home) bundle.document.header.design.home = home;
  bundle.document.values.set("practice.heroBlur", "soft");
  bundle.photos.set("hero.jpg", { name: "hero.jpg", bytes: await readablePhoto(), mime: "image/jpeg" });
  await create(t, bundle, slug);
  return savedHero(slug);
}

test("a new site with a seed and no «home» choice: the cover photo stays on a centred hero and is dropped from a split one", async (t) => {
  workspace(t);
  const centred = await heroOfSeededSite(t, "seed-centred", SEED_CENTRED_HERO);
  assert.equal(centred.layout, "centered");
  assert.equal(centred.backgroundSource, HERO_PATH, "the cover photo (blurred copy) is drawn");
  assert.match(String(centred.background), /^content\/media\/hero\/hero-[0-9a-f]{8}-blur-soft\.jpg$/);
  const split = await heroOfSeededSite(t, "seed-split", SEED_SPLIT_HERO);
  assert.equal(split.layout, "split");
  assert.ok(!("background" in split) && !("backgroundSource" in split) && !("backgroundBlur" in split), "the cover photo and its blur are not carried into the split hero");
  // The file's own «home» choice wins over the seed's pick, and the cover photo follows the layout that results.
  const named = await heroOfSeededSite(t, "seed-named-split", SEED_CENTRED_HERO, "split");
  assert.equal(named.layout, "split");
  assert.ok(!("background" in named), "the file chooses split: the cover photo stays out");
  const namedCentred = await heroOfSeededSite(t, "seed-named-centred", SEED_SPLIT_HERO, "centered");
  assert.equal(namedCentred.layout, "centered");
  assert.equal(namedCentred.backgroundSource, HERO_PATH, "the file chooses centred: the cover photo stays");
});

/** A site made without a blur, then the file chooses «soft» for its cover photo. */
async function updateWithBlur(t: TestContext, slug: string, photoBytes: Buffer) {
  await create(t, centredDocument(), slug);
  replaceSiteMedia(slug, HERO_PATH, photoBytes);
  const file = await siteToBundle(slug);
  file.document.values.set("practice.heroBlur", "soft");
  const { meta } = readSite(slug);
  return { meta, request: { upload: ANY_UPLOAD, mode: "apply" as const, base: { siteId: meta.siteId, revision: meta.revision } }, engine: fakeEngine(file).engine };
}

test("an update whose blurred cover photo cannot be made still saves, drops the strength and answers with a warning", async (t) => {
  workspace(t);
  const { meta, request, engine } = await updateWithBlur(t, "update-blur-fails", UNREADABLE_PHOTO);
  const logged = t.mock.method(console, "error", () => {});
  const applied = await applyUpdate("update-blur-fails", request, { engine });
  assert.ok("revision" in applied && applied.revision === meta.revision + 1, "the revision is saved");
  assert.deepEqual("warnings" in applied ? applied.warnings?.map((warning) => warning.key) : null, [BLUR_WARNING]);
  const hero = savedHero("update-blur-fails");
  assert.equal(hero.background, HERO_PATH);
  assert.equal("backgroundBlur" in hero || "backgroundSource" in hero, false, "no blur is claimed");
  assert.equal(logged.mock.calls.some((call) => String(call.arguments[0]).includes("the update's blurred cover photo could not be made")), true, "logged");
});

test("an update whose blurred cover photo can be made carries no warning; a failed save then removes the copy it made, and a later save keeps it", async (t) => {
  workspace(t);
  const { meta, request, engine } = await updateWithBlur(t, "update-blur-saves", await readablePhoto());
  const heroFolder = join(sitesRoot(), "update-blur-saves", "content", "media", "hero");

  const realRename = nodeFs.renameSync;
  const failing = t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    if (String(to).endsWith("content.json")) throw Object.assign(new Error("disk full"), { code: "EIO" });
    return realRename(from, to);
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(applyUpdate("update-blur-saves", request, { engine }), /disk full/);
  } finally {
    failing.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(existsSync(heroFolder) ? readdirSync(heroFolder) : [], [], "the copy made for the failed update is gone");
  assert.equal(readSite("update-blur-saves").meta.revision, meta.revision, "nothing was saved");

  const applied = await applyUpdate("update-blur-saves", request, { engine });
  assert.ok("revision" in applied && !("warnings" in applied), "no warning when the copy is made");
  assert.equal(readdirSync(heroFolder).length, 1, "the saved update keeps its copy");
  assert.equal(savedHero("update-blur-saves").backgroundBlur, "soft");
});

test("the empty template asks for no design group only when the tick says so", async () => {
  const { engine, calls } = fakeEngine(minimalDocument());
  await templateFile({ format: "csv", labels: "el" }, engine);
  await templateFile({ format: "csv", labels: "el", design: true }, engine);
  await templateFile({ format: "csv", labels: "el", design: false }, engine);
  assert.deepEqual(calls.writes.map((write) => write.includeDesign), [undefined, undefined, false]);
});

test("the handover list keeps the parts a file left out and the site still holds as the example had them", (t) => {
  workspace(t);
  const unfilledOf = (folder: string, prepare: PrepareContent): readonly string[] => {
    const bound = bindBundle(minimalDocument(), { folder, listName: "x" }, null);
    createSiteFromBody({ slug: folder, displayName: "x", source: { kind: "preset", preset: bound.preset } }, { scheduleBackup: () => {}, prepare });
    return readSiteHandoff(folder).unfilled;
  };
  const untouched = unfilledOf("as-example", (content) => content);
  assert.ok(untouched.length > 0, "a hook that fills nothing leaves what the preset left out");
  assert.equal(untouched.includes("identity.legal"), false, "a part that is null in the site is filled");
  const wiped = unfilledOf("wiped", (content) => {
    const doc = structuredClone(content) as unknown as Doc;
    for (const page of list(doc.pages) as Doc[]) page.sections = [];
    doc.practice = { ...rec(doc.practice), services: [] };
    return parseContent(doc);
  });
  assert.ok(wiped.length < untouched.length, `parts the hook replaced are not listed: ${untouched.join(",")} / ${wiped.join(",")}`);
});

test("an update saves one revision; an emptied field stays unless ticked; an absent key is untouched", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "updating");
  const exported = await siteToBundle("updating");
  const file = structuredClone({ document: exported.document, photos: exported.photos }) as QuickstartBundle;
  file.document.values.set("contact.phone", "2310 999 000");
  file.document.values.set("doctor.registrationNo", { el: "", en: "" });
  file.document.values.delete("contact.email");
  file.document.values.set("handover.domain", "elsewhere.gr");
  file.document.values.set("handover.cloudflareAccountId", "0123456789abcdef0123456789abcdef");
  file.document.values.set("site.folder", "other-folder");
  const { engine } = fakeEngine(file);
  const accountBefore = readSiteHandoff("updating").accountId;
  assert.equal(accountBefore, "abcdef0123456789abcdef0123456789", "a create keeps the account id in the handover block");
  assert.equal(readSite("updating").content.identity.domain, "dermatologia-test.gr", "a create writes the domain");
  const { meta } = readSite("updating");
  const base = { siteId: meta.siteId, revision: meta.revision };

  const preview = await previewUpdate("updating", { upload: ANY_UPLOAD, mode: "preview" }, { engine });
  assert.deepEqual(preview.diff.changed.map((field) => field.key).sort(), ["contact.phone", "handover.domain"]);
  // The registration number is in both languages: each language that empties is listed.
  assert.deepEqual(preview.diff.emptied.map((field) => `${field.key}@${field.locale}`), ["doctor.registrationNo@el", "doctor.registrationNo@en"]);
  assert.deepEqual(preview.diff.ignored.map((field) => field.key).sort(), ["handover.cloudflareAccountId", "site.folder"]);

  const applied = await applyUpdate("updating", { upload: ANY_UPLOAD, mode: "apply", base }, { engine });
  assert.ok("revision" in applied, "something changed, so a revision was saved");
  assert.equal(applied.revision, meta.revision + 1, "exactly one new revision");
  const after = readSite("updating").content;
  assert.equal(after.contact.phone, "2310 999 000");
  assert.equal(after.identity.domain, "elsewhere.gr", "the domain is written on an update");
  assert.equal(JSON.stringify(after).includes("0123456789abcdef"), false, "the Cloudflare account id is never written into the content");
  assert.equal(readSiteHandoff("updating").accountId, accountBefore, "the handover account is as it was");
  assert.ok(after.practice.registrationNo, "an emptied field is kept unless ticked");
  assert.equal(after.contact.email, "info@dermatologia-test.gr", "an absent key is untouched");

  const second = await applyUpdate("updating", { upload: ANY_UPLOAD, mode: "apply", base: { siteId: meta.siteId, revision: applied.revision }, clear: ["doctor.registrationNo"] }, { engine });
  assert.ok("revision" in second);
  assert.equal(second.revision, applied.revision + 1);
  assert.equal(readSite("updating").content.practice.registrationNo, null, "a ticked emptying clears it");
});

test("a site saved since the preview is a 409 stale; a linked read-only site is a 403", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "stale-one");
  const exported = await siteToBundle("stale-one");
  exported.document.values.set("contact.phone", "2310 111 222");
  const { engine } = fakeEngine(exported);
  const { meta, content } = readSite("stale-one");
  const base = { siteId: meta.siteId, revision: meta.revision };
  saveSiteContent("stale-one", content, { ifMatch: base, reason: "manual" });
  await assert.rejects(applyUpdate("stale-one", { upload: ANY_UPLOAD, mode: "apply", base }, { engine }), (error) => error instanceof QuickstartFlowError && error.status === 409 && error.body.error === "stale");
});

test("the staging folder is removed even when the creation throws after the photos were staged", async (t) => {
  workspace(t);
  const { engine } = fakeEngine(fullDocument());
  const failing = () => {
    throw new Error("backup queue down");
  };
  await assert.rejects(createImport({ upload: ANY_UPLOAD, check: false, site: { folder: "late-failure", listName: "x" } }, { engine, scheduleBackup: failing }), /backup queue down/);
  assert.deepEqual(stagingFolders(), []);
});

test("a linked read-only site exports but its update is a 403 read_only", async (t) => {
  workspace(t);
  await create(t, fullDocument(), "origin-site");
  const outside = mkdtempSync(join(tmpdir(), "restoria-quickstart-linked-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  mkdirSync(join(outside, "content"), { recursive: true });
  cpSync(join(sitesRoot(), "origin-site", "content", "content.json"), join(outside, "content", "content.json"));
  createSite({ slug: "linked-site", displayName: "Συνδεδεμένος", source: { kind: "link", path: outside } });
  const bundle = await siteToBundle("linked-site");
  assert.equal(bundle.document.values.get("doctor.specialty"), "Dermatology", "a linked site can be exported");
  const { engine } = fakeEngine(bundle);
  await assert.rejects(
    applyUpdate("linked-site", { upload: ANY_UPLOAD, mode: "apply", base: { siteId: "x", revision: 0 } }, { engine }),
    (error) => error instanceof QuickstartFlowError && error.status === 403 && error.body.error === "read_only",
  );
});

test("a smart update adds and removes places and lists them", async (t) => {
  workspace(t);
  await create(t, minimalDocument(), "places");
  const exported = await siteToBundle("places");
  exported.document.values.set("faq.1.question", "Πόσο κοστίζει;");
  exported.document.values.set("faq.1.answer", "Ρωτήστε μας.");
  const { engine } = fakeEngine(exported);
  const preview = await previewUpdate("places", { upload: ANY_UPLOAD, mode: "preview" }, { engine });
  assert.ok(preview.diff.addedPlaces.some((place) => place.sectionType === "faq"), JSON.stringify(preview.diff.addedPlaces));
});

test("a conversion keeps the source's design group: a file without «Επιλογές εμφάνισης» does not gain it, one with it (empty or not) keeps it", async () => {
  const withEmptyField = minimalDocument();
  withEmptyField.document.values.set("design.style", "");
  const sources: [string, QuickstartBundle, boolean | undefined][] = [
    ["no design field and no choice", minimalDocument(), false],
    ["an empty design field", withEmptyField, undefined],
    ["a design choice in the header", fullDocument(), undefined],
  ];
  for (const [name, bundle, expected] of sources) {
    const { engine, calls } = fakeEngine(bundle);
    await convertUpload({ upload: ANY_UPLOAD, format: "csv", labels: "el" }, engine);
    assert.equal(calls.writes[0].includeDesign, expected, name);
  }
});

test("an empty file, or one of only spaces and line breaks, is refused as empty before its format is checked", () => {
  const isEmpty = (error: unknown) => error instanceof Error && "problems" in error && (error.problems as { code: string }[])[0].code === "empty_file";
  assert.throws(() => detectFormat("empty.xlsx", new Uint8Array()), isEmpty);
  assert.throws(() => detectFormat("x.csv", new TextEncoder().encode(" \r\n\t\n")), isEmpty);
  assert.equal(detectFormat("x.csv", new TextEncoder().encode("a,b")), "csv");
});

test("a file with no template value is refused first as such, with what the read found as detail, in check, create, update and convert", async (t) => {
  workspace(t);
  await create(t, minimalDocument(), "no-values");
  const unknown = { code: "unknown_key" as const, severity: "warning" as const, key: "Name", message: "Άγνωστο πεδίο «Name»: αγνοήθηκε." };
  const { engine } = fakeEngine({ document: makeDocument({}, {}, ["el"]), photos: new Map() }, { problems: [unknown] });
  const isNoValues = (error: unknown) =>
    error instanceof QuickstartFlowError && error.status === 422 && error.body.error === "refused" && error.body.problems.length === 2
    && error.body.problems[0].code === "no_template_values" && error.body.problems[1].code === "unknown_key";
  // The check answers instead of throwing (RS-AUD-03-x-ya): the no-template refusal first, then what the read found.
  const checked = await checkImport({ upload: ANY_UPLOAD, check: true }, engine);
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.problems.map((problem) => problem.code), ["no_template_values", "unknown_key"]);
  assert.equal(checked.problems[0].severity, "refusal");
  assert.ok(refusalHelp(checked.problems), "the template hint answers it");
  await assert.rejects(createImport({ upload: ANY_UPLOAD, check: false, site: { folder: "none", listName: "x" } }, { engine, scheduleBackup }), isNoValues);
  await assert.rejects(previewUpdate("no-values", { upload: ANY_UPLOAD, mode: "preview" }, { engine }), isNoValues);
  await assert.rejects(applyUpdate("no-values", { upload: ANY_UPLOAD, mode: "apply", base: { siteId: "x", revision: 1 } }, { engine }), isNoValues);
  await assert.rejects(convertUpload({ upload: ANY_UPLOAD, format: "csv", labels: "el" }, engine), isNoValues);
});

test("a file the read refused as empty keeps that refusal: create answers it first, the check does not add the no-template one", async () => {
  const empty = { code: "empty_file" as const, severity: "refusal" as const, message: "Το αρχείο είναι κενό." };
  const { engine } = fakeEngine({ document: makeDocument({}, {}, ["el"]), photos: new Map() }, { problems: [empty] });
  const checked = await checkImport({ upload: ANY_UPLOAD, check: true }, engine);
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.problems.map((problem) => problem.code), ["empty_file"]);
  await assert.rejects(
    createImport({ upload: ANY_UPLOAD, check: false, site: { folder: "empty", listName: "x" } }, { engine, scheduleBackup }),
    (error) => error instanceof QuickstartFlowError && error.status === 422 && error.message === empty.message && error.body.problems[0].code === "empty_file",
  );
  // Convert too leads with the read's own sentence (RS-AUD-03 z2-002).
  await assert.rejects(
    convertUpload({ upload: ANY_UPLOAD, format: "docx", labels: "el" }, engine),
    (error) => error instanceof QuickstartFlowError && error.status === 422 && error.message === empty.message,
  );
});

test("a file with no template value still says so when the read for a new site also misses the required fields", async () => {
  // The read for «create» adds `required_missing` to any file without a name: that alone must not hide the template sentence (RS-AUD-03 z2-001).
  const unknown = { code: "unknown_key" as const, severity: "warning" as const, key: "Name", message: "Άγνωστο πεδίο «Name»: αγνοήθηκε." };
  const missingName = { code: "required_missing" as const, severity: "refusal" as const, key: "identity.name.el", message: "Λείπει το όνομα." };
  const missingSpecialty = { code: "required_missing" as const, severity: "refusal" as const, key: "identity.specialty.el", message: "Λείπει η ειδικότητα." };
  const { engine } = fakeEngine({ document: makeDocument({}, {}, ["el"]), photos: new Map() }, { problems: [unknown, missingName, missingSpecialty] });
  const checked = await checkImport({ upload: ANY_UPLOAD, check: true }, engine);
  assert.equal(checked.ok, false);
  assert.equal(checked.problems[0].code, "no_template_values");
  await assert.rejects(
    createImport({ upload: ANY_UPLOAD, check: false, site: { folder: "none", listName: "x" } }, { engine, scheduleBackup }),
    (error) => error instanceof QuickstartFlowError && error.status === 422 && error.body.problems[0].code === "no_template_values",
  );
});

test("export names its file by the site and the date and marks design and site as read only", async (t) => {
  workspace(t);
  await create(t, minimalDocument(), "named");
  const { engine, calls } = fakeEngine(minimalDocument());
  const file = await exportSite("named", { format: "docx", labels: "el" }, engine);
  assert.match(file.fileName, /^named-\d{4}-\d{2}-\d{2}\.docx$/);
  assert.deepEqual(calls.writes[0].readOnlyGroups, ["design", "site"]);
  const blank = await templateFile({ format: "csv", labels: "en" }, engine);
  assert.match(blank.fileName, /^stoixeia-iatreiou-\d{4}-\d{2}-\d{2}\.csv$/);
  const converted = await convertUpload({ upload: ANY_UPLOAD, format: "ods", labels: "en" }, engine);
  assert.match(converted.file.fileName, /\.ods$/);
});

// The real fixtures of stream A are stubs in this worktree; the test turns on once they merge.
function fixturesBuilt(): boolean {
  try {
    fullFixture();
    return true;
  } catch {
    return false;
  }
}

test("A's full and minimal fixtures also give sites without blocking findings", { skip: fixturesBuilt() ? false : "stream A's fixtures are still stubs (\"not built yet\")" }, async (t) => {
  workspace(t);
  await create(t, fullFixture(), "fixture-full");
  await create(t, minimalFixture(), "fixture-minimal");
  assert.deepEqual(blockingIds("fixture-full"), []);
  assert.deepEqual(blockingIds("fixture-minimal"), []);
});
