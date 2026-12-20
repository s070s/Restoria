/**
 * The browser side of the component library's routes (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3): the editor's
 * `LibraryCommands` for one site (`libraryCommands`), and the dashboard's batch «Ενημέρωση» and backup line.
 * Every refusal is the route's own Greek sentence (`requestJson`), with its details (`confirm_drop` lists the
 * instance changes an update would drop).
 *
 * Imports only types from the server modules: this file ships to the browser.
 */
import type { ComponentUpdate, LibraryAnswer, LibraryCommands, LibraryEntry, LibraryListEntry, LookCommands, SavedLook } from "@/app/admin/host";
import { isRecord } from "@/lib/is-record";
import type { MediaLibraryEntry } from "@/lib/media-library";
import type { BatchUpdateOutcome, BatchUpdatePlanEntry } from "../lib/component-library";
import type { LibraryBackupStatus } from "../publish/library-backup";
import { requestJson, type ApiResultWithBody } from "./site-api";

const LIBRARY = "/restoria/api/library";
const BACKUP = "/restoria/api/library-backup";
const siteComponents = (slug: string) => `/restoria/api/sites/${encodeURIComponent(slug)}/components`;

/** A `requestJson` result as the editor's `LibraryAnswer`. */
function answer<T>(result: ApiResultWithBody<T>): LibraryAnswer<T> {
  if (result.ok) return result;
  const details = result.body && isRecord(result.body.details) ? result.body.details : result.body;
  return { ok: false, message: result.message, code: result.code, details };
}

/** The site's fresh media list a library route answers with, or undefined from a route that sends none. */
function mediaOf(body: Record<string, unknown>): MediaLibraryEntry[] | undefined {
  return Array.isArray(body.media) ? (body.media as MediaLibraryEntry[]) : undefined;
}

/** `body[name]` as `T` (the route's own shape: the server answers it). */
function field<T>(name: string) {
  return (body: Record<string, unknown>) => body[name] as T;
}

/** The library's components, by name. */
export async function listLibraryRequest(): Promise<LibraryAnswer<LibraryListEntry[]>> {
  return answer(await requestJson(LIBRARY, { method: "GET" }, field<LibraryListEntry[]>("components")));
}

/** One version (the newest without `version`) with its tree. */
async function libraryEntryRequest(id: string, version?: number): Promise<LibraryAnswer<LibraryEntry>> {
  const query = `?version=${version ?? "latest"}`;
  return answer(await requestJson(`${LIBRARY}/${encodeURIComponent(id)}${query}`, { method: "GET" }, field<LibraryEntry>("entry")));
}

/** The saved looks of the Στυλ tab (`kind: "style-combo"`), shared by every site of this computer. */
const looksCommands: LookCommands = {
  async list() {
    return answer(await requestJson(`${LIBRARY}?kind=style-combo`, { method: "GET" }, field<SavedLook[]>("looks")));
  },
  async save(look) {
    return answer(await requestJson(LIBRARY, { method: "POST", body: { kind: "style-combo", name: look.name, theme: look.theme } }, field<SavedLook>("look")));
  },
};

/** The editor's library requests for site `slug`. */
export function libraryCommands(slug: string): LibraryCommands {
  return {
    looks: looksCommands,
    list: listLibraryRequest,
    entry: libraryEntryRequest,
    async publish({ blockId, note, ifMatch }) {
      const result = await requestJson(LIBRARY, { method: "POST", body: { slug, blockId, note, ifMatch } }, (body) => ({
        id: String(body.id),
        version: Number(body.version),
        revision: Number(body.revision),
      }));
      return answer(result);
    },
    async insert({ id, ifMatch }) {
      const result = await requestJson(siteComponents(slug), { method: "POST", body: { action: "insert", id, ifMatch } }, (body) => ({
        blockId: String(body.blockId),
        revision: Number(body.revision),
        media: mediaOf(body),
      }));
      return answer(result);
    },
    async updates() {
      return answer(await requestJson(siteComponents(slug), { method: "GET" }, field<ComponentUpdate[]>("updates")));
    },
    async update({ blockId, confirmDrop, ifMatch }) {
      const result = await requestJson(siteComponents(slug), { method: "POST", body: { action: "update", blockId, confirmDrop, ifMatch } }, (body) => ({
        revision: Number(body.revision),
        version: Number(body.version),
        media: mediaOf(body),
      }));
      return answer(result);
    },
  };
}

/** «Ενημέρωση όλων», step one: the site components of library component `id` that would be updated (nothing is written). */
export async function planSitesRequest(id: string): Promise<LibraryAnswer<BatchUpdatePlanEntry[]>> {
  return answer(await requestJson(`${LIBRARY}/${encodeURIComponent(id)}/update-sites`, { method: "POST", body: { dryRun: true } }, field<BatchUpdatePlanEntry[]>("plan")));
}

/**
 * «Ενημέρωση όλων», step two: the planned sites (`slugs`) whose copy of library component `id` is older, one site at a
 * time, to the plan's `version`; the route answers 409 when the library has a newer one by now.
 */
export async function updateSitesRequest(id: string, slugs: readonly string[], version: number): Promise<LibraryAnswer<BatchUpdateOutcome[]>> {
  return answer(await requestJson(`${LIBRARY}/${encodeURIComponent(id)}/update-sites`, { method: "POST", body: { slugs, version } }, field<BatchUpdateOutcome[]>("outcomes")));
}

/** The library backup's last outcome. */
export async function libraryBackupRequest(): Promise<LibraryAnswer<LibraryBackupStatus>> {
  return answer(await requestJson(BACKUP, { method: "GET" }, field<LibraryBackupStatus>("backup")));
}

/** «Αντίγραφο ασφαλείας τώρα»: back the library up now. */
export async function libraryBackupNowRequest(): Promise<LibraryAnswer<{ outcome: string; backup: LibraryBackupStatus }>> {
  const result = await requestJson(BACKUP, { method: "POST", body: {} }, (body) => ({ outcome: String(body.outcome), backup: body.backup as LibraryBackupStatus }));
  return answer(result);
}
