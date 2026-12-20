/**
 * The browser side of the workspace routes (plan 34, DESIGN §3.3): one small function per request of the
 * dashboard and of the editor's File menu, each answering either the value or the Greek sentence to show.
 *
 * - Every body is JSON with `Content-Type: application/json` (the routes answer 415 otherwise); the browser adds
 *   `Origin` to every non-GET `fetch`, which the routes require for a write.
 * - A refusal is described by `describeRequestFailure(…)`: the route's own Greek sentence when it sent
 *   one (which folder name, which file), else the code's sentence.
 * - No answer at all is the local editor's «δεν απαντά» sentence (the server is not running).
 *
 * Imports only types from `../lib/sites` (the disk layer): this module ships to the browser.
 */
import { loadFailureMessage, readJsonBody } from "@/app/admin/host";
import { describeRequestFailure, type DraftSaveFailureBody } from "@/lib/publish-status";
import type { SiteOrigin } from "../lib/dashboard-copy";
import type { CreateSource, KeptTrashEntry, PresetReport, SiteMeta, SiteSummary, TrashEntry } from "../lib/sites";
import { isRecord } from "@/lib/is-record";
import { technicianCommandOf } from "../lib/technician-commands";

export type ApiResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      /** `null` when nothing answered. */
      status: number | null;
      /** The route's `error` code, e.g. `exists`. */
      code: string | null;
      /** A full Greek sentence. */
      message: string;
      /** The command the technician runs (`details.technician` of the refusal), when the refusal has one (UXF-18). */
      technician?: string | null;
    };

/** `ApiResult`, whose refusal also keeps its whole body (`{error, message, …details}`; `null` when not JSON): a
 *  publishing refusal carries what the dialog shows next, e.g. the new plan or the steps reached (plan 35). */
export type ApiResultWithBody<T> = { ok: true; value: T } | (Extract<ApiResult<T>, { ok: false }> & { body: Record<string, unknown> | null });

/** The workspace routes answer `{ok: true, …}`; the publishing operations answer their value as it is. */
const SAYS_OK = (body: Record<string, unknown>) => body.ok === true;

/**
 * One JSON request to a local route: the value `pick` takes from a success body (one `accept` agrees with), else the
 * Greek sentence of the refusal, with its body (a publishing refusal carries `details`, e.g. the new plan).
 */
export async function requestJson<T>(
  url: string,
  init: { method: string; body?: unknown },
  pick: (body: Record<string, unknown>) => T,
  accept: (body: Record<string, unknown>) => boolean = SAYS_OK,
): Promise<ApiResultWithBody<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method,
      cache: "no-store",
      headers: init.body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return { ok: false, status: null, code: null, message: loadFailureMessage({ kind: "unavailable" }), body: null };
  }
  const body = await readJsonBody(response);
  if (response.ok && isRecord(body) && accept(body)) return { ok: true, value: pick(body) };
  const technician = technicianCommandOf(isRecord(body) ? body : null);
  const failure: DraftSaveFailureBody | null = isRecord(body) && typeof body.error === "string" ? (body as DraftSaveFailureBody) : null;
  return {
    ok: false,
    status: response.status,
    code: failure?.error ?? null,
    message: describeRequestFailure(response.status, failure),
    ...(technician === null ? {} : { technician }),
    body: isRecord(body) ? body : null,
  };
}

/** `requestJson` for the workspace routes, without the refusal's body. */
async function call<T>(url: string, init: { method: string; body?: unknown }, pick: (body: Record<string, unknown>) => T): Promise<ApiResult<T>> {
  const result = await requestJson(url, init, pick);
  if (result.ok) return result;
  const { body: _body, ...failure } = result;
  return failure;
}

const site = (slug: string) => `/restoria/api/sites/${encodeURIComponent(slug)}`;

/** Every site of the workspace, most recently saved first. */
export function fetchSites(): Promise<ApiResult<SiteSummary[]>> {
  return call("/restoria/api/sites", { method: "GET" }, (body) => body.sites as SiteSummary[]);
}

/** The trash, most recently deleted first. */
export function fetchTrash(): Promise<ApiResult<TrashEntry[]>> {
  return call("/restoria/api/trash", { method: "GET" }, (body) => body.entries as TrashEntry[]);
}

/** Create a site; `url` is its editor. */
export function createSiteRequest(request: {
  slug: string;
  displayName: string;
  /** A preset travels as the raw client file: the server checks it again (`presetOf` in site-requests.ts). */
  source: Exclude<CreateSource, { kind: "preset" }> | { kind: "preset"; preset: unknown; origin?: SiteOrigin };
  /** «Τυχαία παραλλαγή»: the new site starts varied by this seed (`variation.ts`), kept in its `site.json`. */
  variationSeed?: number;
  /** «Νέος πελάτης…»: keep the client file beside the sites (`client-files.ts`). */
  saveClientFile?: boolean;
}): Promise<ApiResult<{ site: SiteMeta; url: string; preset?: PresetReport; clientFile?: string | null }>> {
  return call("/restoria/api/sites", { method: "POST", body: request }, (body) => ({
    site: body.site as SiteMeta,
    url: body.url as string,
    // Only a site made from a client preset answers it (plan 36 task 6).
    ...(isRecord(body.preset) ? { preset: body.preset as unknown as PresetReport } : {}),
    // Only «Νέος πελάτης…» asks for it: where the file went, or `null` when it could not be written.
    ...("clientFile" in body ? { clientFile: typeof body.clientFile === "string" ? body.clientFile : null } : {}),
  }));
}

/** Upload one photo into a site's media library (the editor's own route, one file per request). */
export function uploadSiteMediaRequest(slug: string, file: { path: string; dataUrl: string }): Promise<ApiResult<true>> {
  return call(`/restoria/sites/${encodeURIComponent(slug)}/api/media`, { method: "POST", body: { files: [file] } }, () => true as const);
}

/** «Αντίγραφο ασφαλείας τώρα» of one site: its waiting changes go to the GitHub backup now (`POST /backup`). */
export function backUpSiteNowRequest(slug: string): Promise<ApiResult<true>> {
  return call(`${site(slug)}/backup`, { method: "POST", body: {} }, () => true as const);
}

/** Change a site's display name. */
export function renameSiteRequest(slug: string, displayName: string): Promise<ApiResult<SiteMeta>> {
  return call(site(slug), { method: "PATCH", body: { displayName } }, (body) => body.site as SiteMeta);
}

/** What «Επεξεργασία εδώ…» answers: the now editable site, its editor and its repository. */
export interface AttachedSite {
  site: SiteMeta;
  url: string;
  repo: string;
  cloudflareAccess: boolean;
}

/** Turn a linked read-only site into an editable one that publishes to its own GitHub repository (plan 36). */
export function attachSiteRequest(slug: string): Promise<ApiResult<AttachedSite>> {
  return call(`${site(slug)}/attach`, { method: "POST", body: {} }, (body) => ({
    site: body.site as SiteMeta,
    url: body.url as string,
    repo: body.repo as string,
    cloudflareAccess: body.cloudflareAccess === true,
  }));
}

/** Move a site to the trash. */
export function trashSiteRequest(slug: string): Promise<ApiResult<TrashEntry>> {
  return call(site(slug), { method: "DELETE" }, (body) => body.trash as TrashEntry);
}

/** Bring a trashed site back, under its own folder name or under `slug`. */
export function restoreSiteRequest(entry: string, slug?: string): Promise<ApiResult<SiteMeta>> {
  return call(
    `/restoria/api/trash/${encodeURIComponent(entry)}`,
    { method: "POST", body: slug === undefined ? {} : { slug } },
    (body) => body.site as SiteMeta,
  );
}

/** Remove one trash entry from this computer for good (online copies are not touched). */
export function deleteTrashEntryRequest(entry: string): Promise<ApiResult<TrashEntry>> {
  return call(`/restoria/api/trash/${encodeURIComponent(entry)}`, { method: "DELETE" }, (body) => body.deleted as TrashEntry);
}

/**
 * «Άδειασμα κάδου» for `entries`, the ones the Owner was asked about: what was removed, what stayed with the reason,
 * and what came into the trash after the question (it stays untouched).
 */
export async function emptyTrashRequest(entries: readonly string[]): Promise<ApiResult<{ deleted: TrashEntry[]; kept: KeptTrashEntry[]; notListed: TrashEntry[] }>> {
  const total = { deleted: [] as TrashEntry[], kept: [] as KeptTrashEntry[], notListed: [] as TrashEntry[] };
  // The route answers every entry outside its own chunk as not listed: only one the Owner was not asked about came in
  // later, and it is named once, however many chunks name it.
  const asked = new Set(entries);
  const named = new Set<string>();
  // The route refuses a longer list or body, so a big trash goes in several requests; the first refusal stops the rest.
  for (const chunk of chunkTrashEntries(entries)) {
    const result = await call("/restoria/api/trash", { method: "DELETE", body: { entries: chunk } }, (body) => ({
      deleted: body.deleted as TrashEntry[],
      kept: body.kept as KeptTrashEntry[],
      notListed: body.notListed as TrashEntry[],
    }));
    if (!result.ok) return result;
    total.deleted.push(...result.value.deleted);
    total.kept.push(...result.value.kept);
    for (const item of result.value.notListed) {
      if (asked.has(item.entry) || named.has(item.entry)) continue;
      named.add(item.entry);
      total.notListed.push(item);
    }
  }
  return { ok: true, value: total };
}

/** Most entries of one «Άδειασμα κάδου» request: half of the route's list cap (`MAX_EMPTY_TRASH_ENTRIES`). */
const EMPTY_TRASH_CHUNK_ENTRIES = 500;
/** Most bytes of one request's entries: under the route's 64 KB body cap (`MAX_SMALL_BODY_BYTES`), leaving room for `{"entries":[]}`. */
const EMPTY_TRASH_CHUNK_BYTES = 48 * 1024;

/** `entries` in order, cut into runs that each fit both caps (an entry alone over the byte cap still goes alone). */
function chunkTrashEntries(entries: readonly string[]): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentBytes = 0;
  const encoder = new TextEncoder();
  for (const entry of entries) {
    // The entry as JSON text plus its comma.
    const entryBytes = encoder.encode(JSON.stringify(entry)).length + 1;
    if (current.length > 0 && (current.length >= EMPTY_TRASH_CHUNK_ENTRIES || currentBytes + entryBytes > EMPTY_TRASH_CHUNK_BYTES)) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(entry);
    currentBytes += entryBytes;
  }
  // An empty list still sends one request, as before: the route answers what stayed.
  if (current.length > 0 || chunks.length === 0) chunks.push(current);
  return chunks;
}
