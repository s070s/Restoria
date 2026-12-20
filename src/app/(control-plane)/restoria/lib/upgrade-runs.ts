/**
 * The rows of «Αναβάθμιση όλων…» in the control-plane SQLite (`db.ts`, tables `upgrade_runs` and
 * `upgrade_run_sites`, plan 40): one run at a time (a new one replaces the last), each site's progress, and a short
 * lease so only one request at a time works on the run. Plain reads and writes; what they mean is
 * `publish/upgrade-queue.ts`. Every function takes the database, so a test can hand in `new DatabaseSync(":memory:")`.
 */
import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { BulkPhase, BulkSite, BulkSiteState } from "./bulk-upgrade";

export interface UpgradeRunRow {
  readonly id: number;
  readonly phase: BulkPhase;
  readonly paused: boolean;
  readonly stopReason: string;
  /** The engine commit the run was checked against ("" before the first check). */
  readonly engineSha: string;
  readonly firstWave: number;
  /** When the last site's upgrade ended (the pause before the next is counted from it). */
  readonly lastUpgradeAt: string | null;
  /** Until when the run waits because GitHub asked it to (a rate limit), else `null`. */
  readonly backoffUntil: string | null;
  /** GitHub's rate-limit answers in a row: each wait is twice the last. */
  readonly backoffCount: number;
  readonly leaseUntil: string | null;
  readonly updatedAt: string;
}

export interface UpgradeSiteRow {
  readonly position: number;
  readonly slug: string;
  readonly displayName: string;
  readonly state: BulkSiteState;
  readonly detail: string;
  /** The plan hash of its check, confirmed by its upgrade ("" when it has none). */
  readonly planHash: string;
  /** The commit its upgrade pushed ("" before). */
  readonly pushedSha: string;
  readonly pushedAt: string | null;
  /** When its live site was last asked for the new commit. */
  readonly checkedAt: string | null;
  /** The PC builds the upgraded tree before its push (the sample); else only its Cloudflare build checks it. */
  readonly localBuild: boolean;
}

type RunPatch = Partial<Pick<UpgradeRunRow, "phase" | "paused" | "stopReason" | "engineSha" | "firstWave" | "lastUpgradeAt" | "backoffUntil" | "backoffCount">>;
export type SitePatch = Partial<Pick<UpgradeSiteRow, "state" | "detail" | "planHash" | "pushedSha" | "pushedAt" | "checkedAt" | "localBuild">>;

/** The column of each field a patch may change: a fixed list, so no text from outside ever becomes SQL. */
const RUN_COLUMNS: Readonly<Record<keyof RunPatch, string>> = {
  phase: "phase",
  paused: "paused",
  stopReason: "stop_reason",
  engineSha: "engine_sha",
  firstWave: "first_wave",
  lastUpgradeAt: "last_upgrade_at",
  backoffUntil: "backoff_until",
  backoffCount: "backoff_count",
};
const SITE_COLUMNS: Readonly<Record<keyof SitePatch, string>> = {
  state: "state",
  detail: "detail",
  planHash: "plan_hash",
  pushedSha: "pushed_sha",
  pushedAt: "pushed_at",
  checkedAt: "checked_at",
  localBuild: "local_build",
};

interface RunRecord {
  id: number;
  phase: string;
  paused: number;
  stop_reason: string;
  engine_sha: string;
  first_wave: number;
  last_upgrade_at: string | null;
  backoff_until: string | null;
  backoff_count: number;
  lease_until: string | null;
  updated_at: string;
}

interface SiteRecord {
  position: number;
  slug: string;
  display_name: string;
  state: string;
  detail: string;
  plan_hash: string;
  pushed_sha: string;
  pushed_at: string | null;
  checked_at: string | null;
  local_build: number;
}

function toRun(record: RunRecord): UpgradeRunRow {
  return {
    id: record.id,
    phase: record.phase as BulkPhase,
    paused: record.paused === 1,
    stopReason: record.stop_reason,
    engineSha: record.engine_sha,
    firstWave: record.first_wave,
    lastUpgradeAt: record.last_upgrade_at,
    backoffUntil: record.backoff_until,
    backoffCount: record.backoff_count,
    leaseUntil: record.lease_until,
    updatedAt: record.updated_at,
  };
}

function toSite(record: SiteRecord): UpgradeSiteRow {
  return {
    position: record.position,
    slug: record.slug,
    displayName: record.display_name,
    state: record.state as BulkSiteState,
    detail: record.detail,
    planHash: record.plan_hash,
    pushedSha: record.pushed_sha,
    pushedAt: record.pushed_at,
    checkedAt: record.checked_at,
    localBuild: record.local_build === 1,
  };
}

/** The current run (the newest), or `null` when none was ever started. */
export function latestRun(database: DatabaseSync): UpgradeRunRow | null {
  const record = database.prepare(`SELECT * FROM upgrade_runs ORDER BY id DESC LIMIT 1`).get() as RunRecord | undefined;
  return record ? toRun(record) : null;
}

/** The run's sites, in their order. */
export function runSites(database: DatabaseSync, runId: number): UpgradeSiteRow[] {
  const records = database.prepare(`SELECT * FROM upgrade_run_sites WHERE run_id = ? ORDER BY position`).all(runId) as unknown as SiteRecord[];
  return records.map(toSite);
}

/** The run's sites in `state`, in their order (a step reads these instead of the whole run). */
export function sitesInState(database: DatabaseSync, runId: number, state: BulkSiteState): UpgradeSiteRow[] {
  const records = database.prepare(`SELECT * FROM upgrade_run_sites WHERE run_id = ? AND state = ? ORDER BY position`).all(runId, state) as unknown as SiteRecord[];
  return records.map(toSite);
}

/** The run's first site in `state`, or `undefined`. */
export function firstSiteInState(database: DatabaseSync, runId: number, state: BulkSiteState): UpgradeSiteRow | undefined {
  const record = database.prepare(`SELECT * FROM upgrade_run_sites WHERE run_id = ? AND state = ? ORDER BY position LIMIT 1`).get(runId, state) as SiteRecord | undefined;
  return record ? toSite(record) : undefined;
}

/** How many of the run's sites are in `state`. */
export function countSitesInState(database: DatabaseSync, runId: number, state: BulkSiteState): number {
  const row = database.prepare(`SELECT COUNT(*) AS count FROM upgrade_run_sites WHERE run_id = ? AND state = ?`).get(runId, state) as { count: number };
  return row.count;
}

/** A new run over `sites` in their order, replacing every earlier run; its id. */
export function createRun(database: DatabaseSync, sites: readonly BulkSite[], phase: BulkPhase, now: string): number {
  database.exec("BEGIN");
  try {
    database.exec("DELETE FROM upgrade_run_sites");
    database.exec("DELETE FROM upgrade_runs");
    const created = database.prepare(`INSERT INTO upgrade_runs (phase, created_at, updated_at) VALUES (?, ?, ?)`).run(phase, now, now);
    const runId = Number(created.lastInsertRowid);
    const insert = database.prepare(`INSERT INTO upgrade_run_sites (run_id, position, slug, display_name, state) VALUES (?, ?, ?, ?, 'pending')`);
    sites.forEach((site, position) => insert.run(runId, position, site.slug, site.displayName));
    database.exec("COMMIT");
    return runId;
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
}

/** `firstSiteInState` among the sites this PC compares (`local_build`). */
export function firstComparedSiteInState(database: DatabaseSync, runId: number, state: BulkSiteState): UpgradeSiteRow | undefined {
  const record = database.prepare(`SELECT * FROM upgrade_run_sites WHERE run_id = ? AND state = ? AND local_build = 1 ORDER BY position LIMIT 1`).get(runId, state) as SiteRecord | undefined;
  return record ? toSite(record) : undefined;
}

/** `countSitesInState` among the sites this PC compares. */
export function countComparedSitesInState(database: DatabaseSync, runId: number, state: BulkSiteState): number {
  const row = database.prepare(`SELECT COUNT(*) AS count FROM upgrade_run_sites WHERE run_id = ? AND state = ? AND local_build = 1`).get(runId, state) as { count: number };
  return row.count;
}

/**
 * `work` as one write transaction: its writes commit together (one disk sync instead of one each) or not at all.
 * `work` is synchronous, so no transaction is ever open across an `await`; another window's write waits only for it.
 */
export function inTransaction(database: DatabaseSync, work: () => void): void {
  database.exec("BEGIN IMMEDIATE");
  try {
    work();
    database.exec("COMMIT");
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
}

/** The SQL value of a patch field (SQLite has no booleans). */
function sqlValue(value: string | number | boolean | null): SQLInputValue {
  return typeof value === "boolean" ? Number(value) : value;
}

/** `SET` clauses and values of the fields `patch` names, through `columns`. */
function assignments<T extends object>(patch: T, columns: Readonly<Record<keyof T, string>>): { sets: string[]; values: SQLInputValue[] } {
  const named = (Object.keys(patch) as (keyof T)[]).filter((key) => patch[key] !== undefined);
  return {
    sets: named.map((key) => `${columns[key]} = ?`),
    values: named.map((key) => sqlValue(patch[key] as string | number | boolean | null)),
  };
}

/** Change the run's fields `patch` names; `updated_at` is always set (the run moved). */
export function updateRun(database: DatabaseSync, runId: number, patch: RunPatch, now: string): void {
  const { sets, values } = assignments(patch, RUN_COLUMNS);
  database.prepare(`UPDATE upgrade_runs SET ${[...sets, "updated_at = ?"].join(", ")} WHERE id = ?`).run(...values, now, runId);
}

/** Change one site's fields `patch` names. */
export function updateSite(database: DatabaseSync, runId: number, position: number, patch: SitePatch): void {
  const { sets, values } = assignments(patch, SITE_COLUMNS);
  if (sets.length === 0) return;
  database.prepare(`UPDATE upgrade_run_sites SET ${sets.join(", ")} WHERE run_id = ? AND position = ?`).run(...values, runId, position);
}

/** Hold the run until `until` unless someone else holds it now; the holder's id, or `null`. */
export function claimLease(database: DatabaseSync, runId: number, now: string, until: string): string | null {
  const owner = randomUUID();
  const claimed = database
    .prepare(`UPDATE upgrade_runs SET lease_owner = ?, lease_until = ? WHERE id = ? AND (lease_until IS NULL OR lease_until < ?)`)
    .run(owner, until, runId, now);
  return claimed.changes === 1 ? owner : null;
}

/** Keep holding the run until `until`, while `owner` still holds it. */
export function renewLease(database: DatabaseSync, runId: number, owner: string, until: string): void {
  database.prepare(`UPDATE upgrade_runs SET lease_until = ? WHERE id = ? AND lease_owner = ?`).run(until, runId, owner);
}

/** Let go of the run, while `owner` still holds it. */
export function releaseLease(database: DatabaseSync, runId: number, owner: string): void {
  database.prepare(`UPDATE upgrade_runs SET lease_owner = '', lease_until = NULL WHERE id = ? AND lease_owner = ?`).run(runId, owner);
}
