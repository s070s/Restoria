/**
 * Runtime validators for everything a browser sends the local sites routes (plan 34, DESIGN §3.2 "Request
 * validation"): JSON bodies, the `?reason=` query, the `If-Match` header and the trash entry of a path (a
 * history id is checked by `readHistory` itself, which is its only reader). Types
 * are not enough here — the body is whatever arrived — so each parser returns a checked value or throws a
 * `SiteError` 400 with a Greek sentence. Slugs and display names reuse `lib/sites.ts`'s own rules.
 */
import { SEED_MAX, SEED_MIN } from "@/lib/variation";
import { parseClientPreset, type ClientPreset } from "./client-preset";
import { siteOriginOf } from "./dashboard-copy";
import type { HeroBlurLevel } from "./hero-blur";
import { SiteError } from "./site-error";
import { exampleNames, SITE_VERTICALS, type SiteVertical } from "./site-seeds";
import {
  engineRoot,
  newSiteFolderProblem,
  normalizeDisplayName,
  SAVE_REASONS,
  TRASH_ENTRY_RE,
  validateSiteSlug,
  type CreateSource,
  type SaveReason,
} from "./sites";
import { ui } from "@/lib/ui-text";
import { isRecord } from "@/lib/is-record";

type ThemeTokens = NonNullable<Extract<CreateSource, { kind: "preset" }>["themeTokens"]>;

function invalid(message: string): SiteError {
  return new SiteError("invalid_request", 400, message);
}

/** The folder name of a request body: a string that passes `validateSiteSlug` (`invalid_slug` 400 otherwise). */
function slugOf(value: unknown): string {
  if (typeof value !== "string") throw new SiteError("invalid_slug", 400, ui("Δώστε ένα όνομα φακέλου."));
  validateSiteSlug(value);
  return value;
}

/**
 * The folder name of a NEW site (a create, or a restore under another name): `slugOf`'s checks, then the dialogs'
 * two-character minimum (`newSiteFolderProblem`, one rule). A folder that already exists is still opened by `slugOf`.
 */
function newSlugOf(value: unknown): string {
  const slug = slugOf(value);
  const problem = newSiteFolderProblem(slug);
  if (problem) throw new SiteError("invalid_slug", 400, problem);
  return slug;
}

function verticalOf(value: unknown): SiteVertical {
  if (!SITE_VERTICALS.includes(value as SiteVertical)) throw invalid(ui("Ο επεξεργαστής φτιάχνει ιστότοπους ιατρείων. Διαλέξτε είδος: ιατρείο."));
  return value as SiteVertical;
}

/** A client preset (`client-preset.ts`), checked as the dialog checked it; every problem is in `details.problems`. */
function presetOf(value: unknown): ClientPreset {
  const result = parseClientPreset(value);
  if (result.ok) return result.preset;
  const first = result.problems[0];
  throw new SiteError("invalid_request", 400, ui("Το αρχείο πελάτη έχει λάθη. {message}", { message: first.message }), { field: first.field, problems: result.problems });
}

/** The intake demo's colours: a group of `{light, dark}` pairs (the document's own check names a bad colour name or value later). */
function themeTokensOf(value: unknown): ThemeTokens {
  const isPair = (pair: unknown) => isRecord(pair) && typeof pair.light === "string" && typeof pair.dark === "string";
  if (!isRecord(value) || !Object.values(value).every(isPair)) throw invalid(ui("Τα χρώματα του ιστότοπου δεν είναι έγκυρα. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  return value as ThemeTokens;
}

function sourceOf(value: unknown): CreateSource {
  if (!isRecord(value)) throw invalid(ui("Διαλέξτε από πού θα ξεκινήσει ο νέος ιστότοπος."));
  switch (value.kind) {
    case "example":
      if (value.name !== "doctor" || !exampleNames(engineRoot()).includes(value.name)) {
        throw invalid(ui("Το παράδειγμα που ζητήθηκε δεν υπάρχει σε αυτή την εγκατάσταση του επεξεργαστή."));
      }
      return { kind: "example", name: "doctor" };
    case "starter":
    case "blank":
      return { kind: value.kind, vertical: verticalOf(value.vertical) };
    case "duplicate":
      return { kind: "duplicate", from: slugOf(value.from) };
    case "link":
      if (typeof value.path !== "string" || !value.path.trim() || value.path.length > 1024) {
        throw invalid(ui("Δώστε τη διαδρομή του φακέλου του αποθετηρίου."));
      }
      return { kind: "link", path: value.path.trim() };
    case "preset": {
      // Only a known origin is kept (UX-024, UXF2-B8-B); any other value is no origin.
      const origin = siteOriginOf(value.origin);
      return {
        kind: "preset",
        preset: presetOf(value.preset),
        ...(value.themeTokens === undefined ? {} : { themeTokens: themeTokensOf(value.themeTokens) }),
        ...(origin ? { origin } : {}),
      };
    }
    default:
      throw invalid(ui("Διαλέξτε από πού θα ξεκινήσει ο νέος ιστότοπος."));
  }
}

/** An optional `variationSeed` (`variation.ts`): absent, or a whole number in the seed range. */
function variationSeedOf(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < SEED_MIN || value > SEED_MAX) {
    throw invalid(ui("Η παραλλαγή εμφάνισης πρέπει να είναι ακέραιος αριθμός από {seedMin} έως {seedMax}.", { seedMin: SEED_MIN, seedMax: SEED_MAX }));
  }
  return value;
}

/** What a create request asks: the site, and (from «Νέος πελάτης…») the client file to keep. */
interface CreateRequest {
  slug: string;
  displayName: string;
  source: CreateSource;
  variationSeed?: number;
  /** `saveClientFile: true` of a preset source: its raw file, which `saveClientFile` keeps (plan 39 task 2a). */
  clientFile?: Record<string, unknown>;
}

/**
 * `POST /restoria/api/sites`: `{slug, displayName, source, variationSeed?, saveClientFile?}` with one of the six
 * source kinds; `saveClientFile` only means something for a preset source.
 */
export function parseCreateRequest(body: unknown): CreateRequest {
  if (!isRecord(body)) throw invalid(ui("Το αίτημα δημιουργίας ιστότοπου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  const request: CreateRequest = { slug: newSlugOf(body.slug), displayName: normalizeDisplayName(body.displayName), source: sourceOf(body.source) };
  const variationSeed = variationSeedOf(body.variationSeed);
  if (variationSeed !== undefined) request.variationSeed = variationSeed;
  const rawPreset = isRecord(body.source) ? body.source.preset : undefined;
  // Checked already by `sourceOf` (a broken file never gets here).
  if (body.saveClientFile === true && request.source.kind === "preset" && isRecord(rawPreset)) request.clientFile = rawPreset;
  return request;
}

/** `PATCH /restoria/api/sites/[slug]`: `{displayName}` (1–80 characters, trimmed). */
export function parseRenameRequest(body: unknown): { displayName: string } {
  if (!isRecord(body)) throw invalid(ui("Το αίτημα μετονομασίας δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  return { displayName: normalizeDisplayName(body.displayName) };
}

/** The most entries one «Άδειασμα κάδου» may name. */
export const MAX_EMPTY_TRASH_ENTRIES = 1000;

/**
 * `DELETE /restoria/api/trash`: `{entries: string[]}`, the trash entries the Owner was asked about. A request that names
 * none (a missing list, a wrong type, a bad entry) is refused, never read as «everything» (CP2-01).
 */
export function parseEmptyTrashRequest(body: unknown): { entries: string[] } {
  if (!isRecord(body) || !Array.isArray(body.entries) || body.entries.length > MAX_EMPTY_TRASH_ENTRIES) {
    throw invalid(ui("Το αίτημα αδειάσματος του κάδου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  }
  return { entries: [...new Set(body.entries.map((entry) => parseTrashEntry(entry as string).entry))] };
}

/** `POST /restoria/api/trash/[entry]`: `{}` or `{slug}` — restore under another folder name. */
export function parseRestoreRequest(body: unknown): { slug?: string } {
  if (!isRecord(body)) throw invalid(ui("Το αίτημα επαναφοράς δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  return body.slug === undefined ? {} : { slug: newSlugOf(body.slug) };
}

/** `POST /restoria/sites/[slug]/api/media`: `{files:[{path, dataUrl}]}` (the file rules are `writeSiteMedia`'s). */
export function parseMediaRequest(body: unknown): { files: { path: string; dataUrl: string }[] } {
  const files = isRecord(body) ? body.files : undefined;
  if (
    !Array.isArray(files) ||
    files.length === 0 ||
    !files.every((file) => isRecord(file) && typeof file.path === "string" && typeof file.dataUrl === "string")
  ) {
    throw invalid(ui("Δεν στάλθηκε κανένα αρχείο για ανέβασμα."));
  }
  return { files: files.map((file) => ({ path: file.path as string, dataUrl: file.dataUrl as string })) };
}

/** `DELETE /restoria/sites/[slug]/api/media`: `{path}`, the photo's `content/media/…` path. */
export function parseMediaDeleteRequest(body: unknown): { path: string } {
  const path = isRecord(body) ? body.path : undefined;
  if (typeof path !== "string" || path.length === 0 || path.length > 300) throw invalid(ui("Λείπει η φωτογραφία που θα διαγραφεί."));
  return { path };
}

/** `POST /restoria/sites/[slug]/api/media/restore`: `{path}`, the deleted photo's `content/media/…` path (UXF3-E). */
export function parseMediaRestoreRequest(body: unknown): { path: string } {
  const path = isRecord(body) ? body.path : undefined;
  if (typeof path !== "string" || path.length === 0 || path.length > 300) throw invalid(ui("Λείπει η φωτογραφία που θα επανέλθει."));
  return { path };
}

/** `PATCH /restoria/sites/[slug]/api/media`: `{path, newPath}`, the photo's `content/media/…` path and the one it is renamed to. */
export function parseMediaRenameRequest(body: unknown): { path: string; newPath: string } {
  const path = isRecord(body) ? body.path : undefined;
  const newPath = isRecord(body) ? body.newPath : undefined;
  const usable = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 300;
  if (!usable(path) || !usable(newPath)) throw invalid(ui("Λείπει η φωτογραφία ή το νέο της όνομα."));
  return { path, newPath };
}

/** `POST /restoria/sites/[slug]/api/media/blur`: `{source, level}`, the photo's `content/media/…` path and `soft` or `strong`. */
export function parseBlurRequest(body: unknown): { source: string; level: HeroBlurLevel } {
  const source = isRecord(body) ? body.source : undefined;
  const level = isRecord(body) ? body.level : undefined;
  if (typeof source !== "string" || source.length === 0 || source.length > 300 || (level !== "soft" && level !== "strong")) {
    throw invalid(ui("Λείπει η φωτογραφία ή η ένταση του θολώματος (απαλό ή έντονο)."));
  }
  return { source, level };
}

/** `POST /restoria/sites/[slug]/api/media/youtube-thumb`: `{url}`, the address of the YouTube video (the route finds its id). */
export function parseYoutubeThumbRequest(body: unknown): { url: string } {
  const url = isRecord(body) ? body.url : undefined;
  if (typeof url !== "string" || url.trim().length === 0 || url.length > 2000) {
    throw invalid(ui("Λείπει ο σύνδεσμος του βίντεο YouTube."));
  }
  return { url: url.trim() };
}

/**
 * `?reason=` of a save: one of `SAVE_REASONS`, required (DESIGN §3.2/§3.3). It picks the snapshot policy — an
 * autosave snapshots at most every 10 minutes, a manual save always — so a request that names none is refused
 * rather than guessed as manual, which would snapshot every two-second autosave of a client that forgot it.
 */
export function parseSaveReason(query: string | null): SaveReason {
  if (query === null || !(SAVE_REASONS as readonly string[]).includes(query)) throw invalid(ui("Ο λόγος αποθήκευσης δεν είναι έγκυρος. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  return query as SaveReason;
}

/** The `If-Match: <siteId>:<revision>` header of a save — which incarnation and revision the tab edited. */
export function parseIfMatch(header: string | null): { siteId: string; revision: number } {
  const match = /^([A-Za-z0-9-]{1,64}):(0|[1-9]\d{0,9})$/.exec((header ?? "").trim());
  if (!match) throw invalid(ui("Λείπει η έκδοση του ιστότοπου από το αίτημα αποθήκευσης· φορτώστε ξανά τη σελίδα."));
  return { siteId: match[1], revision: Number(match[2]) };
}

/** A save's own id (`SAVE_ID_HEADER`, `UNANSWERED_SAVE_HEADER`): letters, digits and `-`, else none. */
export function parseSaveId(header: string | null): string | undefined {
  const value = (header ?? "").trim();
  return /^[A-Za-z0-9-]{8,64}$/.test(value) ? value : undefined;
}

/** A trash entry of a path: `<slug>--<YYYYMMDDTHHmmssSSSZ>`, whose slug part is a valid folder name. */
export function parseTrashEntry(entry: string): { entry: string; slug: string } {
  if (typeof entry !== "string" || !TRASH_ENTRY_RE.test(entry)) throw invalid(ui("Το στοιχείο του κάδου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."));
  const slug = entry.slice(0, entry.lastIndexOf("--"));
  validateSiteSlug(slug);
  return { entry, slug };
}
