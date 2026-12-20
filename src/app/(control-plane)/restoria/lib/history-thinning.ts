/**
 * Which of a local site's history snapshots stay (plan 40, ROBUSTNESS L1). `.history/` used to keep the newest 20
 * saves and nothing older, so one busy day of editing pushed last week out of reach. Now it keeps:
 *
 * - the snapshot made when the site was created, for ever;
 * - the newest `KEEP_SNAPSHOTS` others, whatever their age: the last hours of work stay fully reachable, and a PC
 *   clock that jumps can never empty the history (the age rules below only ever thin what lies beyond them);
 * - beyond those, the newest snapshot of each hour for 2 days, then the newest of each day for 30 days (hours and
 *   days are UTC calendar hours and days, so a kept snapshot stays the one kept as time goes on);
 * - every «Πριν από την επαναφορά» copy for 30 days, besides the hourly or daily ones: it is the way back from a
 *   restore, so a busy hour must not push it out.
 *
 * Everything else is thinned. Pure: the caller lists the snapshots (newest first) and removes what this names; a
 * snapshot whose time is not a real date is never named, since its age is unknown.
 */

/** The newest snapshots (the creation one apart) that are always kept. */
export const KEEP_SNAPSHOTS = 20;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Within this age, beyond the newest ones, one snapshot per hour stays. */
export const HOURLY_WINDOW_MS = 2 * DAY_MS;
/** Within this age (past the hourly window), one snapshot per day stays. */
export const DAILY_WINDOW_MS = 30 * DAY_MS;
/** How long a copy made just before a restore stays. */
export const PRE_RESTORE_KEEP_MS = 30 * DAY_MS;

const CREATE_REASON = "create";
const PRE_RESTORE_REASON = "pre-restore";

/** What the policy reads of a snapshot. */
export interface ThinnableSnapshot {
  /** When it was written: milliseconds since 1970 (`NaN` when its stamp is not a real date). */
  readonly time: number;
  /** `create`, `pre-restore`, `auto`, `manual` or `restore`. */
  readonly reason: string;
}

/** How old a snapshot is at `now`; a time ahead of the clock (the clock moved back) counts as new. */
function ageOf(snapshot: ThinnableSnapshot, now: number): number {
  return Math.max(0, now - snapshot.time);
}

/** The creation snapshot, and one whose age is unknown. */
function keepAlways(newestFirst: readonly ThinnableSnapshot[], kept: Set<ThinnableSnapshot>): void {
  for (const snapshot of newestFirst) {
    if (snapshot.reason === CREATE_REASON || Number.isNaN(snapshot.time)) kept.add(snapshot);
  }
}

/** The newest `KEEP_SNAPSHOTS` snapshots other than the creation one. */
function keepNewest(newestFirst: readonly ThinnableSnapshot[], kept: Set<ThinnableSnapshot>): void {
  const others = newestFirst.filter((snapshot) => snapshot.reason !== CREATE_REASON);
  for (const snapshot of others.slice(0, KEEP_SNAPSHOTS)) kept.add(snapshot);
}

function keepRecentPreRestore(newestFirst: readonly ThinnableSnapshot[], now: number, kept: Set<ThinnableSnapshot>): void {
  for (const snapshot of newestFirst) {
    if (snapshot.reason === PRE_RESTORE_REASON && ageOf(snapshot, now) < PRE_RESTORE_KEEP_MS) kept.add(snapshot);
  }
}

/** The hour or the day a snapshot is thinned within, or `null` when it is too old to be kept at all. */
function periodOf(snapshot: ThinnableSnapshot, now: number): string | null {
  const age = ageOf(snapshot, now);
  if (age < HOURLY_WINDOW_MS) return `hour-${Math.floor(snapshot.time / HOUR_MS)}`;
  if (age < DAILY_WINDOW_MS) return `day-${Math.floor(snapshot.time / DAY_MS)}`;
  return null;
}

/** The newest snapshot of each hour or day (`periodOf`); the list is newest first, so the first one seen is it. */
function keepOnePerPeriod(newestFirst: readonly ThinnableSnapshot[], now: number, kept: Set<ThinnableSnapshot>): void {
  const seen = new Set<string>();
  for (const snapshot of newestFirst) {
    if (snapshot.reason === CREATE_REASON || snapshot.reason === PRE_RESTORE_REASON) continue;
    const period = periodOf(snapshot, now);
    if (period === null || seen.has(period)) continue;
    seen.add(period);
    kept.add(snapshot);
  }
}

/** The snapshots of `newestFirst` (newest first, as `listSnapshots` gives them) to remove at `now`. */
export function snapshotsToRemove<T extends ThinnableSnapshot>(newestFirst: readonly T[], now: number): T[] {
  const kept = new Set<ThinnableSnapshot>();
  keepAlways(newestFirst, kept);
  keepNewest(newestFirst, kept);
  keepRecentPreRestore(newestFirst, now, kept);
  keepOnePerPeriod(newestFirst, now, kept);
  return newestFirst.filter((snapshot) => !kept.has(snapshot));
}
