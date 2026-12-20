/**
 * «Αρχείο γρήγορης έναρξης», the four flows on the server (plan §5): import (check, then create a new draft site), export,
 * update (preview, then one saved revision), and convert/template. The routes only guard, read the body and call these.
 *
 * The reader and writer of the formats (`quickstart-read.ts`, `quickstart-convert.ts`, streams A and B) are handed in as
 * `QuickstartEngine`, so a test runs every flow with small fakes; `REAL_ENGINE` is the one the routes use.
 *
 * Nothing here publishes: an import makes a hidden draft site and queues the usual first backup, an update saves one
 * revision that «Ιστορικό εκδόσεων…» can undo.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ui, uiLanguage, type UiLanguage } from "@/lib/ui-text";
import type { Content } from "@/lib/schema";
import { cleanAccounts, type ClientAccounts } from "./client-accounts";
import { assignKeptClientFile, clientFilesDir, recordKeptClientFile, saveClientFile } from "./client-files";
import { clientFormFromPreset, clientRecordFromForm } from "./client-form";
import { clientPhotoName, parseClientPreset } from "./client-preset";
import { linkOrCreateClient, readSiteClientRecord, updateClient } from "./clients";
import { QUICKSTART_ORIGIN } from "./dashboard-copy";
import { getControlPlaneDb } from "./db";
import { greeklishSlug } from "@/lib/slug";
import { createSiteFromBody, type CreatedSite } from "./site-create";
import { isRecord } from "./is-record";
import { handle, json, readJson } from "./route-guards";
import { SiteError } from "./site-error";
import { bindBundle } from "./quickstart-bind";
import { blankBundle, writeQuickstart } from "./quickstart-convert";
import { dropHeroBlur, settleHeroBlur } from "./hero-blur-site";
import { downloadName, mimeFor, namedDownload, type DownloadFile } from "./quickstart-download";
import { readQuickstartUpload } from "./quickstart-read";
import { propsOf, sectionsOfType, type Doc } from "./quickstart-smart";
import { diffOf, planUpdate, siteToDocument, type SiteExtras } from "./quickstart-update";
import {
  QUICKSTART_FORMATS,
  QUICKSTART_LIMITS,
  TEMPLATE_FILE_STEM,
  QuickstartRefusal,
  type QuickstartFormat,
  type QuickstartUpload,
  type UploadedFile,
  type ConvertRequest,
  type ExportQuery,
  type ImportCheck,
  type ImportCreated,
  type ImportRequest,
  type QuickstartBundle,
  type QuickstartPhoto,
  type QuickstartProblem,
  type QuickstartRefused,
  type ReadOutcome,
  type UpdateApplied,
  type UpdateNothing,
  type UpdatePreview,
  type UpdateRequest,
} from "./quickstart-types";
import { listSiteMedia, readSite, resolveSiteFile, saveSiteContent, siteDir, sitesRoot, validateSiteSlug, writeFileAtomic, writeSiteMedia, type SiteMeta } from "./sites";
import { ACCOUNT_KINDS } from "./client-accounts";

/** What the flows need from streams A and B; tests hand in fakes. */
export interface QuickstartEngine {
  readonly read: typeof readQuickstartUpload;
  /** `includeDesign: false` asks for a template without the «Επιλογές εμφάνισης» group. */
  readonly write: typeof writeQuickstart;
  readonly blank: typeof blankBundle;
}

const REAL_ENGINE: QuickstartEngine = { read: readQuickstartUpload, write: writeQuickstart, blank: blankBundle };

/** A flow's refusal, as the routes answer it (`QuickstartRefused`, 409/403/422). */
export class QuickstartFlowError extends Error {
  constructor(
    readonly status: 403 | 409 | 422,
    readonly body: QuickstartRefused,
  ) {
    super(body.message);
    this.name = "QuickstartFlowError";
  }
}

function refused(status: 403 | 409 | 422, error: QuickstartRefused["error"], message: string, problems: QuickstartProblem[] = []): QuickstartFlowError {
  return new QuickstartFlowError(status, { ok: false, error, message, problems });
}

const STAGING_PREFIX = ".tmp-create-qs";
const PHOTO_FOLDER = "content/media/client";
const MIME_OF: Readonly<Record<string, QuickstartPhoto["mime"]>> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
/** The groups the export marks «Δεν αλλάζει με την εισαγωγή». */
const READ_ONLY_GROUPS = ["design", "site"] as const;

function refusals(problems: readonly QuickstartProblem[]): QuickstartProblem[] {
  return problems.filter((problem) => problem.severity === "refusal");
}

function warnings(problems: readonly QuickstartProblem[]): QuickstartProblem[] {
  return problems.filter((problem) => problem.severity === "warning");
}

function assertNotRefused(problems: readonly QuickstartProblem[]): void {
  const blocking = refusals(problems);
  if (blocking.length > 0) throw refused(422, "refused", blocking[0].message, [...problems]);
}

/** The read's own refusals (empty, a corrupt zip), without the `required_missing` every file with no template value gets. */
function readRefusals(problems: readonly QuickstartProblem[]): QuickstartProblem[] {
  return refusals(problems).filter((problem) => problem.code !== "required_missing");
}

/** Runs before `assertHasTemplateValues`, so an empty or damaged file leads with its own sentence, not the template one. */
function assertReadNotRefused(problems: readonly QuickstartProblem[]): void {
  const blocking = readRefusals(problems);
  if (blocking.length > 0) throw refused(422, "refused", blocking[0].message, [...problems]);
}

// ---------------------------------------------------------------------------------------------------------
// Template and convert

const NO_TEMPLATE_VALUES_MESSAGE = "Στο αρχείο δεν βρέθηκε κανένα στοιχείο του προτύπου γρήγορης έναρξης. Κατεβάστε το πρότυπο και συμπληρώστε το.";

/** The problems of a file with no template value in it (empty, or other columns): that refusal first, what the read found as detail. */
function noTemplateValues(outcome: ReadOutcome): QuickstartProblem[] | null {
  if (outcome.bundle.document.values.size > 0) return null;
  return [{ code: "no_template_values", severity: "refusal", message: ui(NO_TEMPLATE_VALUES_MESSAGE) }, ...outcome.problems];
}

/** Runs after `assertReadNotRefused`, so a file the read already refused (empty, a corrupt zip) keeps its own sentence. */
function assertHasTemplateValues(outcome: ReadOutcome): void {
  const problems = noTemplateValues(outcome);
  if (problems) throw refused(422, "refused", ui(NO_TEMPLATE_VALUES_MESSAGE), problems);
}

/** A blank template in `format` and `labels` (no site read, nothing written). */
export async function templateFile(query: ExportQuery, engine: QuickstartEngine = REAL_ENGINE): Promise<DownloadFile> {
  const written = await engine.write(engine.blank(query.labels), { format: query.format, labels: query.labels, ...(query.design === false ? { includeDesign: false } : {}) });
  return namedDownload(TEMPLATE_FILE_STEM, written);
}

/** Whether a file carries the «Επιλογές εμφάνισης» group: a design field (empty or not) or a design choice in its header. */
function holdsDesign(bundle: QuickstartBundle): boolean {
  return Object.keys(bundle.document.header.design).length > 0 || [...bundle.document.values.keys()].some((key) => key.startsWith("design."));
}

/**
 * `upload` converted to another format and/or labels language. Only an unreadable input stops it (D, §4.5). The design
 * group follows the source: a Doctor's file made without «Επιλογές εμφάνισης» does not gain it by being converted.
 */
export async function convertUpload(request: ConvertRequest, engine: QuickstartEngine = REAL_ENGINE): Promise<{ file: DownloadFile; problems: QuickstartProblem[] }> {
  const outcome = await engine.read(request.upload, { purpose: "convert", uiLanguage: uiLanguage() });
  // A file with values converts even when the read flagged it; only one with none stops, with the read's own sentence first.
  if (outcome.bundle.document.values.size === 0) assertReadNotRefused(outcome.problems);
  assertHasTemplateValues(outcome);
  const written = await engine.write(outcome.bundle, { format: request.format, labels: request.labels, ...(holdsDesign(outcome.bundle) ? {} : { includeDesign: false }) });
  return { file: namedDownload(null, written), problems: outcome.problems };
}

// ---------------------------------------------------------------------------------------------------------
// Photos of a site

/** Hands out one export name per site photo path, unique across the file. */
export function photoNamer(): { name: (path: string) => string; paths: Map<string, string> } {
  const byPath = new Map<string, string>();
  const paths = new Map<string, string>();
  return {
    paths,
    name(path: string): string {
      const known = byPath.get(path);
      if (known !== undefined) return known;
      // Every media path of the site has a name, so an update recognises it as the site's own. A format the file cannot hold
      // (an SVG logo) is named but its bytes are left out of the export (`readSitePhoto`).
      const base = basename(path);
      let name = base;
      for (let n = 2; paths.has(name); n++) name = base.replace(/(\.[^.]+)$/, `-${n}$1`);
      byPath.set(path, name);
      paths.set(name, path);
      return name;
    },
  };
}

/** The file and type of a site photo by its `content/media/…` path, or `null` when the export cannot carry it (missing, a link, an SVG …). */
function exportableSitePhoto(slug: string, path: string): { file: string; mime: QuickstartPhoto["mime"] } | null {
  if (!path.startsWith("content/media/")) return null;
  const file = resolveSiteFile(slug, "media", path.slice("content/media/".length).split("/"));
  if (!file) return null;
  const mime = MIME_OF[/\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ""];
  return mime ? { file, mime } : null;
}

/** The bytes of a site photo by its `content/media/…` path, or `null` when the export cannot carry it. */
function readSitePhoto(slug: string, path: string): QuickstartPhoto | null {
  const found = exportableSitePhoto(slug, path);
  return found ? { name: basename(path), bytes: new Uint8Array(readFileSync(found.file)), mime: found.mime } : null;
}

// ---------------------------------------------------------------------------------------------------------
// The kept client file and the linked record

interface KeptFile {
  readonly path: string;
  readonly data: Record<string, unknown>;
}

/** The site's most recent kept client file, `null` when it has none or it cannot be read. */
function keptFileOf(slug: string): KeptFile | null {
  const row = getControlPlaneDb().prepare(`SELECT file_name FROM client_files WHERE site_slug = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(slug) as { file_name?: unknown } | undefined;
  if (!row || typeof row.file_name !== "string") return null;
  const path = join(clientFilesDir(), basename(row.file_name));
  try {
    const data: unknown = JSON.parse(readFileSync(path, "utf8"));
    return data !== null && typeof data === "object" && !Array.isArray(data) ? { path, data: data as Record<string, unknown> } : null;
  } catch {
    return null;
  }
}

interface QuickstartBlock {
  readonly seed?: number;
  readonly formsEmail?: string;
}

function blockOf(kept: KeptFile | null): QuickstartBlock {
  const block = kept?.data.quickstart;
  return block !== null && typeof block === "object" ? (block as QuickstartBlock) : {};
}

/** Everything the export and the update read about a site besides its content. */
interface SiteView {
  readonly meta: SiteMeta;
  readonly content: Content;
  readonly readOnly: boolean;
  readonly extras: SiteExtras;
  readonly photoPaths: Map<string, string>;
  /** The names the export gives without bytes: a file that lacks them has not emptied those fields. */
  readonly unexportablePhotoNames: ReadonlySet<string>;
}

function viewOfSite(slug: string, labels: SiteExtras["labels"]): SiteView {
  const { meta, content, readOnly } = readSite(slug);
  const kept = keptFileOf(slug);
  const block = blockOf(kept);
  const record = readSiteClientRecord(slug);
  const namer = photoNamer();
  const extras: SiteExtras = {
    labels,
    folder: slug,
    listName: meta.displayName,
    accounts: record?.accounts,
    formsEmail: block.formsEmail,
    seed: block.seed ?? meta.variationSeed,
    photoName: namer.name,
  };
  // The document is read once here only to register the photo names; the callers read it again with these `extras`.
  siteToDocument(content, extras);
  const unexportablePhotoNames = new Set([...namer.paths].filter(([, path]) => exportableSitePhoto(slug, path) === null).map(([name]) => name));
  return { meta, content, readOnly, extras, photoPaths: namer.paths, unexportablePhotoNames };
}

/** The site as a bundle: its document and the photos the fields name (`siteToBundle`, plan §7.1). */
export async function siteToBundle(slug: string): Promise<QuickstartBundle> {
  const view = viewOfSite(slug, uiLanguage());
  const document = siteToDocument(view.content, view.extras);
  const photos = new Map<string, QuickstartPhoto>();
  for (const [name, path] of view.photoPaths) {
    const photo = readSitePhoto(slug, path);
    if (photo) photos.set(name, { ...photo, name });
  }
  return { document, photos };
}

// ---------------------------------------------------------------------------------------------------------
// Export

/** The site's file in `format` (a read-only linked site exports too). */
export async function exportSite(slug: string, query: ExportQuery, engine: QuickstartEngine = REAL_ENGINE): Promise<DownloadFile> {
  const bundle = await siteToBundle(slug);
  const written = await engine.write(bundle, { format: query.format, labels: query.labels, readOnlyGroups: [...READ_ONLY_GROUPS] });
  const named = namedDownload(slug, written);
  return { ...named, mime: mimeFor(named.fileName, written.mime) };
}

// ---------------------------------------------------------------------------------------------------------
// Import

interface ImportDeps {
  readonly engine?: QuickstartEngine;
  readonly scheduleBackup: (slug: string) => void;
}

const MAX_LIST_NAME = 80;

/** The folder and the list name the file proposes (`site.folder`, `site.listName`, else from the practice's or doctor's name). */
function proposedSite(bundle: QuickstartBundle): { folder: string; listName: string } {
  const { values } = bundle.document;
  const text = (key: string): string => {
    const value = values.get(key);
    return (typeof value === "string" ? value : (value?.el ?? "")).trim();
  };
  const name = text("practice.name") || text("doctor.name");
  const listName = (text("site.listName") || name).slice(0, MAX_LIST_NAME);
  const given = text("site.folder");
  const folder = given || greeklishSlug(name);
  return { folder, listName };
}

function folderExists(folder: string): boolean {
  try {
    validateSiteSlug(folder);
    return existsSync(join(sitesRoot(), folder));
  } catch {
    return false;
  }
}

/** `{upload, check:true}`: what the file would make, nothing written. */
export async function checkImport(request: ImportRequest, engine: QuickstartEngine = REAL_ENGINE): Promise<ImportCheck> {
  const outcome = await engine.read(request.upload, { purpose: "create", uiLanguage: uiLanguage() });
  // No template value is an answer, not a throw: the screens read `{ok:false, problems}` without a failed request.
  const empty = noTemplateValues(outcome);
  if (empty) {
    const problems = readRefusals(outcome.problems).length > 0 ? outcome.problems : empty;
    return { ok: false, problems, proposed: { folder: "", listName: "", folderExists: false } };
  }
  const proposed = proposedSite(outcome.bundle);
  const bound = bindBundle(outcome.bundle, proposed, null);
  const problems = [...outcome.problems, ...bound.problems];
  const missing = problems.filter((problem) => problem.code === "photo_missing").length;
  return {
    ok: refusals(problems).length === 0,
    problems,
    summary: { ...bound.summary, photosMissing: missing },
    proposed: { ...proposed, folderExists: folderExists(proposed.folder) },
  };
}

function stagingFolder(folder: string): string {
  return join(sitesRoot(), `${STAGING_PREFIX}-${folder}-${randomBytes(4).toString("hex")}`);
}

/** Writes the photos into the staging folder under the names the site will hold; every name is generated, never the file's own. */
function stagePhotos(staging: string, photos: readonly { name: string; bytes: Uint8Array }[]): void {
  mkdirSync(staging, { recursive: true });
  for (const photo of photos) writeFileSync(join(staging, photo.name), photo.bytes, { flag: "wx" });
}

/** The 409 `site_exists` answer of an import: only a new site's folder can exist already (an update never answers it). */
function existingFolder(folder: string): QuickstartFlowError {
  const message = ui("Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «{folder}».", { folder });
  return refused(409, "site_exists", message, [{ code: "site_exists", severity: "refusal", key: "site.folder", message }]);
}

/** `{upload, check:false, site}`: reads again, refuses on any refusal, makes the site (hidden, never published). */
export async function createImport(request: ImportRequest, deps: ImportDeps): Promise<ImportCreated> {
  const engine = deps.engine ?? REAL_ENGINE;
  if (!request.site) throw new SiteError("invalid_request", 400, ui("Λείπουν το όνομα φακέλου και το όνομα στη λίστα."));
  const outcome = await engine.read(request.upload, { purpose: "create", uiLanguage: uiLanguage() });
  assertReadNotRefused(outcome.problems);
  assertHasTemplateValues(outcome);
  assertNotRefused(outcome.problems);
  if (outcome.bundle.photos.size > QUICKSTART_LIMITS.maxPhotos) {
    throw refused(422, "refused", ui("Το αρχείο έχει περισσότερες από {max} φωτογραφίες.", { max: QUICKSTART_LIMITS.maxPhotos }), [
      { code: "too_many_photos", severity: "refusal", message: ui("Το αρχείο έχει περισσότερες από {max} φωτογραφίες.", { max: QUICKSTART_LIMITS.maxPhotos }) },
    ]);
  }
  const { folder, listName } = request.site;
  validateSiteSlug(folder);
  if (folderExists(folder)) throw existingFolder(folder);
  const staging = stagingFolder(folder);
  try {
    const first = bindBundle(outcome.bundle, { folder, listName }, staging);
    assertNotRefused(first.problems);
    stagePhotos(staging, first.stagedPhotos);
    let created: CreatedSite;
    try {
      created = createSiteFromBody(
        { slug: folder, displayName: listName, source: { kind: "preset", preset: first.preset, origin: QUICKSTART_ORIGIN } },
        { scheduleBackup: deps.scheduleBackup, prepare: first.prepare, keptClientFile: first.keptFile },
      );
    } catch (err) {
      // The folder appeared between the check above and the creation: the same answer as the check's.
      if (err instanceof SiteError && err.code === "exists") throw existingFolder(folder);
      throw err;
    }
    linkRecord(created, first.keptFile);
    const blurProblems = await blurNewSite(created.site.slug);
    return { ok: true, slug: created.site.slug, editorUrl: created.url, warnings: warnings([...outcome.problems, ...first.problems, ...blurProblems]) };
  } finally {
    // Only this call's own staging folder (a generated name inside the sites root, holding only the photos written above).
    rmSync(staging, { recursive: true, force: true });
  }
}

/** The warning of a blurred cover photo that could not be made: the photo is drawn as it is, with no blur claimed. */
function heroBlurWarning(): QuickstartProblem {
  return { code: "invalid_value", severity: "warning", key: "practice.heroBlur", message: ui("Το θολό αντίγραφο της φωτογραφίας εξωφύλλου δεν φτιάχτηκε· η φωτογραφία φαίνεται όπως είναι. Διαλέξτε ξανά το θόλωμα στον επεξεργαστή.") };
}

/**
 * The blurred copy of the cover photo of a new site, when the file chose a blur (`practice.heroBlur`): the site is made
 * from the file's texts and photos, so the copy is made after it, from the photo the site now holds, and saved as the
 * site's next revision. A copy that cannot be made leaves the photo as it is, removes the strength the file stored (the
 * site never claims a blur it does not show) and says so; the site exists either way.
 */
async function blurNewSite(slug: string): Promise<QuickstartProblem[]> {
  try {
    const { meta, content } = readSite(slug);
    const draft = structuredClone(content) as unknown as Doc;
    const blurred = sectionsOfType(draft, "doctor-hero").some(({ section }) => propsOf(section).backgroundBlur !== undefined);
    if (!blurred) return [];
    const failures: unknown[] = [];
    // A section whose copy cannot be made has dropped its strength in `draft`, so the revision saved below claims no blur.
    const copies = await settleHeroBlur(slug, draft, (err) => failures.push(err));
    try {
      saveSiteContent(slug, draft, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
    } catch (err) {
      removeWrittenPhotos(slug, copies);
      throw err;
    }
    for (const err of failures) console.error("[restoria/quickstart] the new site's blurred cover photo could not be made", slug, err);
    return failures.length > 0 ? [heroBlurWarning()] : [];
  } catch (err) {
    console.error("[restoria/quickstart] the new site's blurred cover photo could not be saved", slug, err);
    unclaimNewSiteBlur(slug);
    return [heroBlurWarning()];
  }
}

/** Saves the new site again with the strength and the source of its top sections removed; a failure only logs: the site exists. */
function unclaimNewSiteBlur(slug: string): void {
  try {
    const { meta, content } = readSite(slug);
    const draft = structuredClone(content) as unknown as Doc;
    dropHeroBlur(draft);
    saveSiteContent(slug, draft, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  } catch (err) {
    console.error("[restoria/quickstart] the new site's blur strength could not be removed", slug, err);
  }
}

/** The «Πελάτες» record of the new site (made or linked), and the kept client file assigned to it. A failure only logs: the site exists. */
function linkRecord(created: CreatedSite, keptFile: Record<string, unknown>): void {
  try {
    const parsed = parseClientPreset(keptFile);
    if (!parsed.ok) return;
    const { detail } = linkOrCreateClient(clientRecordFromForm(clientFormFromPreset(parsed.preset), created.site.slug));
    assignKeptClientFile(getControlPlaneDb(), detail.client.id, created.site.slug, created.clientFile);
  } catch (err) {
    console.error("[restoria/quickstart] the site was created, but its client record could not be linked", created.site.slug, err);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Update

interface UpdateDeps {
  readonly engine?: QuickstartEngine;
}

function photoDataUrl(photo: QuickstartPhoto): string {
  return `data:${photo.mime};base64,${Buffer.from(photo.bytes).toString("base64")}`;
}

/** The media names already in the site, so a new photo never takes one (`writeSiteMedia` never overwrites). */
function usedMediaNames(slug: string): Set<string> {
  return new Set(listSiteMedia(slug).map((entry) => entry.path.toLowerCase()));
}

/** Writes the photos the update needs that the site lacks; answers the path each file name got. */
function writeNewPhotos(slug: string, names: readonly string[], photos: ReadonlyMap<string, QuickstartPhoto>): Map<string, string> {
  const used = usedMediaNames(slug);
  const paths = new Map<string, string>();
  const files: { path: string; dataUrl: string }[] = [];
  names.forEach((name, index) => {
    const photo = photos.get(name);
    if (!photo) return;
    const taken = new Set([...used].map((path) => basename(path)));
    const staged = clientPhotoName(name, index, taken);
    const path = `${PHOTO_FOLDER}/${staged}`;
    used.add(path.toLowerCase());
    paths.set(name, path);
    files.push({ path, dataUrl: photoDataUrl(photo) });
  });
  if (files.length === 0) return paths;
  try {
    writeSiteMedia(slug, files);
  } catch (err) {
    // `exists` is answered before any file is written; any other failure may have left some of them.
    if (!(err instanceof SiteError && err.code === "exists")) removeWrittenPhotos(slug, paths.values());
    throw err;
  }
  return paths;
}

/** Deletes the media files this import or update wrote, by their exact paths; one that is gone already is not an error. */
function removeWrittenPhotos(slug: string, paths: Iterable<string>): void {
  const dir = siteDir(slug);
  for (const path of paths) {
    try {
      unlinkSync(join(dir, ...path.split("/")));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error("[restoria/quickstart] a photo of the failed update could not be removed", slug, path, err);
    }
  }
}

interface UpdateWork {
  readonly view: SiteView;
  readonly problems: QuickstartProblem[];
  readonly photos: ReadonlyMap<string, QuickstartPhoto>;
  readonly plan: ReturnType<typeof planUpdate>;
}

/** The file read once (a refusal stops here), then the plan against the site as it is now. */
async function readForUpdate(request: UpdateRequest, engine: QuickstartEngine): Promise<ReadOutcome> {
  const outcome = await engine.read(request.upload, { purpose: "update", uiLanguage: uiLanguage() });
  assertReadNotRefused(outcome.problems);
  assertHasTemplateValues(outcome);
  assertNotRefused(outcome.problems);
  return outcome;
}

function planFor(slug: string, request: UpdateRequest, outcome: ReadOutcome, stand: (name: string) => string | null): UpdateWork {
  const view = viewOfSite(slug, outcome.bundle.document.header.labels);
  const current = siteToDocument(view.content, view.extras);
  const plan = planUpdate({
    content: view.content,
    current,
    file: outcome.bundle.document,
    clear: new Set(request.clear ?? []),
    existingPhotoPaths: view.photoPaths,
    photoPathFor: stand,
    unexportablePhotoNames: view.unexportablePhotoNames,
  });
  return { view, problems: outcome.problems, photos: outcome.bundle.photos, plan };
}

/** The path a new photo would get; a preview writes nothing, so this is only the stand-in the diff is computed with. */
function standInPath(name: string): string {
  return `${PHOTO_FOLDER}/${clientPhotoName(name, 0, new Set())}`;
}

function assertWritable(work: UpdateWork): void {
  if (work.view.readOnly) throw refused(403, "read_only", ui("Ο ιστότοπος αυτός είναι μόνο για ανάγνωση: ανοίγει από συνδεδεμένο φάκελο."));
}

/** `{upload, mode:"preview"}`: the diff against the site as it is now. */
export async function previewUpdate(slug: string, request: UpdateRequest, deps: UpdateDeps = {}): Promise<UpdatePreview> {
  const engine = deps.engine ?? REAL_ENGINE;
  // A preview writes nothing: a new photo gets the path it would get.
  const work = planFor(slug, request, await readForUpdate(request, engine), standInPath);
  assertWritable(work);
  const base = { siteId: work.view.meta.siteId, revision: work.view.meta.revision };
  return { ok: true, diff: diffOf(work.plan, warnings(work.problems), base), empty: work.plan.empty };
}

/** The accounts a merged document holds, as the record keeps them. */
function mergedAccounts(plan: UpdateWork["plan"]): ClientAccounts {
  const raw: Record<string, { login: string; recovery: string }> = {};
  for (const kind of ACCOUNT_KINDS) {
    const text = (part: string): string => {
      const value = plan.merged.values.get(`handover.accounts.${kind}.${part}`);
      return typeof value === "string" ? value : (value?.el ?? "");
    };
    raw[kind] = { login: text("login"), recovery: text("recovery") };
  }
  return cleanAccounts(raw);
}

/** The kept client file's forms e-mail, written (or made when the site has no kept file yet). */
function keepFormsEmail(slug: string, email: string): void {
  const kept = keptFileOf(slug);
  if (kept) {
    const quickstart = { ...blockOf(kept), ...(email ? { formsEmail: email } : {}) };
    if (!email) delete (quickstart as { formsEmail?: string }).formsEmail;
    writeFileAtomic(kept.path, `${JSON.stringify({ ...kept.data, quickstart }, null, 2)}\n`);
    return;
  }
  if (!email) return;
  const path = saveClientFile(slug, { presetVersion: 1, vertical: "doctor", slug, quickstart: { formsEmail: email } });
  const db = getControlPlaneDb();
  recordKeptClientFile(db, slug, path);
  const record = readSiteClientRecord(slug, db);
  if (record) assignKeptClientFile(db, record.id, slug, path);
}

function updateRecord(slug: string, work: UpdateWork): void {
  const record = readSiteClientRecord(slug);
  if (record && work.plan.merged.values && [...work.plan.merged.values.keys()].some((key) => key.startsWith("handover.accounts."))) {
    const accounts = mergedAccounts(work.plan);
    if (JSON.stringify(accounts) !== JSON.stringify(record.accounts)) updateClient(record.id, { ...record, accounts });
  }
  const formsEmail = work.plan.merged.values.get("forms.email");
  // Only when the update wrote it: a file without the key leaves the kept address as it is.
  if (work.plan.writtenKeys.includes("forms.email") && formsEmailChanged(work, formsEmail)) keepFormsEmail(slug, typeof formsEmail === "string" ? formsEmail : (formsEmail?.el ?? ""));
}

function formsEmailChanged(work: UpdateWork, now: unknown): boolean {
  const before = work.view.extras.formsEmail ?? "";
  const after = typeof now === "string" ? now : ((now as { el?: string } | undefined)?.el ?? "");
  return before !== after;
}

/**
 * `{upload, mode:"apply", base, clear}`: recomputes the plan, refuses a site saved in between (`stale` 409), writes the new
 * photos, saves one revision and updates the record. Nothing to change answers as such and writes nothing.
 */
export async function applyUpdate(slug: string, request: UpdateRequest, deps: UpdateDeps = {}): Promise<UpdateApplied | UpdateNothing> {
  const engine = deps.engine ?? REAL_ENGINE;
  if (!request.base) throw new SiteError("invalid_request", 400, ui("Λείπει η βάση του ελέγχου· κάντε ξανά τον έλεγχο."));
  const outcome = await readForUpdate(request, engine);
  const first = planFor(slug, request, outcome, standInPath);
  assertWritable(first);
  const { meta } = first.view;
  if (request.base.siteId !== meta.siteId || request.base.revision !== meta.revision) {
    throw refused(409, "stale", ui("Ο ιστότοπος άλλαξε στο μεταξύ. Κάντε ξανά τον έλεγχο."));
  }
  // Nothing to change: no revision, no photo, no record write.
  if (first.plan.empty) return { ok: true, nothingToChange: true, changedCount: 0 };
  const paths = writeNewPhotos(slug, first.plan.newPhotoNames, first.photos);
  let work: UpdateWork;
  let saved: ReturnType<typeof saveSiteContent>;
  const blurWarnings: QuickstartProblem[] = [];
  let copies: string[] = [];
  try {
    work = planFor(slug, request, outcome, (name) => paths.get(name) ?? null);
    // A cover photo or blur the file changed: the copy is made (and the section points at it) before the revision is saved.
    // A copy that cannot be made drops that section's strength and warns; it never fails the update.
    copies = await settleHeroBlur(slug, work.plan.content as unknown as Doc, (err) => {
      console.error("[restoria/quickstart] the update's blurred cover photo could not be made", slug, err);
      blurWarnings.push(heroBlurWarning());
    });
    saved = saveSiteContent(slug, work.plan.content, { ifMatch: request.base, reason: "manual" });
  } catch (err) {
    // The revision was not saved: the photos and blurred copies written for it go again, exactly those files.
    removeWrittenPhotos(slug, [...paths.values(), ...copies]);
    throw err;
  }
  // The revision is saved: a record that cannot be updated is logged, never answered as a failed update.
  try {
    updateRecord(slug, work);
  } catch (err) {
    console.error("[restoria/quickstart] the update was saved, but the client record could not be updated", slug, err);
  }
  const { diff } = work.plan;
  const changedCount = diff.changed.length + diff.added.length + diff.emptied.filter((field) => (request.clear ?? []).includes(field.key)).length;
  return { ok: true, revision: saved.revision, changedCount, ...(blurWarnings.length > 0 ? { warnings: blurWarnings.slice(0, 1) } : {}) };
}

// ---------------------------------------------------------------------------------------------------------
// Request bodies and error answers (the routes' own checks)

function invalid(message: string): SiteError {
  return new SiteError("invalid_request", 400, message);
}

const BASE64_RATIO = 3 / 4;
const MAX_FILE_NAME = 200;
const MAX_CLEAR_KEYS = 5000;
const MAX_KEY_LENGTH = 200;

/** One uploaded file: a name without any path, and base64 whose decoded size stays within `maxBytes` (checked before decoding). */
function parseFile(value: unknown, maxBytes: number): UploadedFile {
  if (!isRecord(value) || typeof value.name !== "string" || typeof value.data !== "string") throw invalid(ui("Το αρχείο δεν διαβάστηκε σωστά· διαλέξτε το ξανά."));
  if (value.name === "" || value.name.length > MAX_FILE_NAME || /[\\/\u0000]/.test(value.name)) throw invalid(ui("Το όνομα του αρχείου δεν είναι έγκυρο."));
  if (value.data.length * BASE64_RATIO > maxBytes) {
    throw new SiteError("invalid_request", 413, ui("Το αρχείο «{name}» είναι πολύ μεγάλο.", { name: value.name.slice(0, 80) }));
  }
  return { name: value.name, data: value.data };
}

/** The upload of a body: the file, an optional zip and optional extra photos, each within its cap. */
function parseUpload(value: unknown): QuickstartUpload {
  if (!isRecord(value)) throw invalid(ui("Λείπει το αρχείο."));
  const upload: QuickstartUpload = { file: parseFile(value.file, QUICKSTART_LIMITS.maxFileBytes) };
  if (value.zip !== undefined && value.zip !== null) upload.zip = parseFile(value.zip, QUICKSTART_LIMITS.maxZipBytes);
  if (value.photos !== undefined && value.photos !== null) {
    if (!Array.isArray(value.photos) || value.photos.length > QUICKSTART_LIMITS.maxPhotos) throw invalid(ui("Οι φωτογραφίες είναι πάρα πολλές ή δεν διαβάστηκαν σωστά."));
    upload.photos = value.photos.map((photo) => parseFile(photo, QUICKSTART_LIMITS.maxPhotoBytes));
  }
  return upload;
}

function labelsOf(value: unknown): UiLanguage {
  if (value === "el" || value === "en") return value;
  throw invalid(ui("Η γλώσσα των ετικετών πρέπει να είναι «el» ή «en»."));
}

function formatOf(value: unknown): QuickstartFormat {
  if (typeof value === "string" && (QUICKSTART_FORMATS as readonly string[]).includes(value)) return value as QuickstartFormat;
  throw invalid(ui("Άγνωστη μορφή αρχείου."));
}

/** `?format=&labels=` of the template and export routes. */
export function parseExportQuery(url: string): ExportQuery {
  const params = new URL(url).searchParams;
  const design = params.get("design");
  if (design !== null && design !== "0" && design !== "1") throw invalid(ui("Η επιλογή εμφάνισης πρέπει να είναι «0» ή «1»."));
  return { format: formatOf(params.get("format")), labels: labelsOf(params.get("labels")), ...(design === null ? {} : { design: design === "1" }) };
}

export function parseConvertRequest(body: unknown): ConvertRequest {
  if (!isRecord(body)) throw invalid(ui("Το αίτημα δεν είναι έγκυρο."));
  return { upload: parseUpload(body.upload), format: formatOf(body.format), labels: labelsOf(body.labels) };
}

export function parseImportRequest(body: unknown): ImportRequest {
  if (!isRecord(body)) throw invalid(ui("Το αίτημα δεν είναι έγκυρο."));
  const check = body.check !== false;
  const request: ImportRequest = { upload: parseUpload(body.upload), check };
  if (!check) {
    const site = body.site;
    if (!isRecord(site) || typeof site.folder !== "string" || typeof site.listName !== "string") throw invalid(ui("Λείπουν το όνομα φακέλου και το όνομα στη λίστα."));
    request.site = { folder: site.folder, listName: site.listName };
  }
  return request;
}

export function parseUpdateRequest(body: unknown): UpdateRequest {
  if (!isRecord(body)) throw invalid(ui("Το αίτημα δεν είναι έγκυρο."));
  if (body.mode !== "preview" && body.mode !== "apply") throw invalid(ui("Η ενέργεια πρέπει να είναι «preview» ή «apply»."));
  const request: UpdateRequest = { upload: parseUpload(body.upload), mode: body.mode };
  const { base } = body;
  if (base !== undefined) {
    if (!isRecord(base) || typeof base.siteId !== "string" || typeof base.revision !== "number" || !Number.isInteger(base.revision)) throw invalid(ui("Η βάση του ελέγχου δεν είναι έγκυρη."));
    request.base = { siteId: base.siteId, revision: base.revision };
  }
  if (body.clear !== undefined) {
    const valid = Array.isArray(body.clear) && body.clear.length <= MAX_CLEAR_KEYS && body.clear.every((key) => typeof key === "string" && key.length <= MAX_KEY_LENGTH);
    if (!valid) throw invalid(ui("Η λίστα των πεδίων προς διαγραφή δεν είναι έγκυρη."));
    request.clear = body.clear as string[];
  }
  return request;
}

/** A refusal of a flow, a refused file or a stale/read-only/existing site as the `QuickstartRefused` answer; `null` for anything else. */
export function quickstartErrorResponse(err: unknown): Response | null {
  if (err instanceof QuickstartFlowError) return json(err.body, err.status);
  if (err instanceof QuickstartRefusal) {
    const body: QuickstartRefused = { ok: false, error: "refused", message: err.message, problems: [...err.problems] };
    return json(body, 422);
  }
  if (err instanceof SiteError && (err.code === "stale" || err.code === "read_only")) {
    const body: QuickstartRefused = { ok: false, error: err.code, message: err.message, problems: [] };
    return json(body, err.status);
  }
  return null;
}

/** `handle` with the quick-start answers: a refusal is a 4xx `QuickstartRefused`, every other error the usual one. */
export function quickstartHandle(run: () => Response | Promise<Response>): Promise<Response> {
  return handle(async () => {
    try {
      return await run();
    } catch (err) {
      const mapped = quickstartErrorResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}

/** The body of a quick-start POST, capped at `maxBodyBytes`. */
export function readQuickstartBody(request: Request): ReturnType<typeof readJson> {
  return readJson(request, QUICKSTART_LIMITS.maxBodyBytes);
}
