/**
 * «Εκκαθάριση…» of «Πελάτες» (plan 56): a prospect's personal data is kept `PROSPECT_RETENTION_DAYS` after his last
 * activity, then deleted (the Owner's decision of 2026-10-10, pending a lawyer's check). The candidates follow
 * `isCleanupCandidate`; the delete removes their rows in one transaction, then (after the commit) their sample files
 * and sample sites, each client's failure said on its own. One line with counts only (never a name) goes to the
 * editor's activity log (`data/audit/_workspace.jsonl`).
 */
import type { DatabaseSync } from "node:sqlite";
import { ui } from "@/lib/ui-text";
import { appendAuditSafely, WORKSPACE_LOG } from "../publish/audit";
import { auditAction } from "../publish/audit-actions";
import { isCleanupCandidate, MAX_CLIENTS, type ClientStatus } from "./client-rules";
import { removeKeptClientFiles } from "./client-files";
import { deleteClients, listClientActivity, type ClientActivity } from "./clients";
import { getControlPlaneDb } from "./db";
import { isRecord } from "./is-record";
import { isSampleRunning, removeProspectSample } from "./prospect-sample";
import { SiteError } from "./site-error";
import { listSites, listTrash } from "./sites";

/** One client the dialog lists: what it shows, never his contact details. */
export interface CleanupCandidate {
  readonly id: number;
  readonly name: string;
  readonly status: ClientStatus;
  readonly lastActivity: string;
}

/** A deleted client whose files or sample site could not all be removed, with the sentence saying why. */
interface CleanupProblem {
  readonly name: string;
  readonly message: string;
}

export interface CleanupResult {
  readonly deletedIds: number[];
  /** Chosen in the dialog but kept: changed since, no longer old enough, or his sample is being made. */
  readonly skipped: number;
  readonly problems: CleanupProblem[];
}

const NO_IDS = "Δεν στάλθηκε ποιοι πελάτες να διαγραφούν. Ανοίξτε ξανά την «Εκκαθάριση…».";
const FILES_LEFT = "Τα αρχεία του δεν διαγράφηκαν όλα: {message}";

/** The clients «Εκκαθάριση…» may delete at `now`, with their records, the oldest activity first. */
function candidateActivities(now: Date, given?: DatabaseSync): ClientActivity[] {
  // The sites are read only when a client of a cleanable stage names one (a link to a site deleted for good is no site;
  // one in the trash is still one: «Επαναφορά» needs his client file to rebuild it from).
  let folders: ReadonlySet<string> | null = null;
  const siteExists = (slug: string) => (folders ??= new Set([...listSites().map((site) => site.slug), ...listTrash().map((entry) => entry.slug)])).has(slug);
  return listClientActivity(given)
    .filter(({ client, lastActivity }) => isCleanupCandidate(client, lastActivity, now, siteExists))
    .sort((first, second) => first.lastActivity.localeCompare(second.lastActivity));
}

/** The clients «Εκκαθάριση…» may delete at `now`, as its dialog lists them. */
export function listCleanupCandidates(now: Date, given?: DatabaseSync): CleanupCandidate[] {
  return candidateActivities(now, given).map(({ client, lastActivity }) => ({ id: client.id, name: client.name, status: client.status, lastActivity }));
}

/** The body `{ids: [1, 2]}`: the clients the dialog showed; `invalid_request` otherwise. */
export function parseCleanupBody(body: unknown): number[] {
  const ids = isRecord(body) ? body.ids : undefined;
  const valid = Array.isArray(ids) && ids.length > 0 && ids.length <= MAX_CLIENTS && ids.every((id) => Number.isSafeInteger(id) && id > 0);
  if (!valid) throw new SiteError("invalid_request", 400, NO_IDS);
  return [...new Set(ids as number[])];
}

/** Removes one deleted client's files and sample site: the sentence of what was left, or `null`. */
type SampleRemover = (clientId: number, sampleSlug: string) => Promise<string | null>;

interface CleanupOptions {
  /** A test's database; the editor's own otherwise. */
  readonly db?: DatabaseSync;
  /** A test's remover (to make one client's files fail); `removeProspectSample` otherwise. */
  readonly removeSample?: SampleRemover;
}

/**
 * Delete the clients of `ids` that are still candidates at `now` (the list is read again, so one changed since the
 * dialog opened stays): their rows in one transaction, then their files and sample sites.
 */
export async function cleanUpProspects(ids: readonly number[], now: Date, options: CleanupOptions = {}): Promise<CleanupResult> {
  const { db: given, removeSample = removeProspectSample } = options;
  const chosen = new Set(ids);
  const deletable = candidateActivities(now, given)
    .map(({ client }) => client)
    .filter((client) => chosen.has(client.id) && !isSampleRunning(client.id));
  const deletedIds = deletable.map((client) => client.id);
  deleteClients(deletedIds, given);
  // Files only after the rows are gone: a failed file never leaves a client half-deleted in the list.
  const problems: CleanupProblem[] = [];
  for (const client of deletable) {
    const problem = await removeFiles(removeSample, client.id, client.sampleSlug, given ?? getControlPlaneDb());
    if (problem) problems.push({ name: client.name, message: problem });
  }
  const result = { deletedIds, skipped: chosen.size - deletable.length, problems };
  auditCleanup(result);
  return result;
}

/** One deleted client's files (the client file of his site too, CP-SITES-03) and sample site; the sentence of what was left, or `null`. */
async function removeFiles(removeSample: SampleRemover, clientId: number, sampleSlug: string, db: DatabaseSync): Promise<string | null> {
  // Each step has its own try: a sample that cannot be removed never keeps the client file, and both failures are said.
  const sentences: string[] = [];
  const attempt = async (step: () => Promise<string | null> | string | null) => {
    try {
      const problem = await step();
      if (problem) sentences.push(problem);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[restoria/clients] cleanup of client ${clientId}'s files failed:`, message);
      sentences.push(ui(FILES_LEFT, { message }));
    }
  };
  await attempt(() => removeSample(clientId, sampleSlug));
  await attempt(() => {
    removeKeptClientFiles(db, clientId);
    return null;
  });
  return sentences.length > 0 ? sentences.join(" ") : null;
}

/** Counts only: the log must never hold a prospect's name. */
function auditCleanup(result: CleanupResult): void {
  appendAuditSafely(WORKSPACE_LOG, {
    operation: "clients",
    action: auditAction.prospectsCleaned(result.deletedIds.length, result.skipped, result.problems.length),
    ok: result.problems.length === 0,
  });
}
