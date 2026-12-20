/**
 * The activities of this browser tab (plan 62 Phase 5, contract §3.10; a list since UXF-24): each confirmed site
 * operation whose request runs while the Owner keeps working, then its build, has its own row. A site's state lives
 * here, in the page's memory and outside React, so closing the dialog that started it loses nothing; the tray
 * (`publish-tray.tsx`) draws the rows through `useSyncExternalStore`. What must survive a page change — the dashboard
 * ↔ the editor are full page loads — is kept in sessionStorage (`restoria:activity` = a list of
 * `{ slug, kind, startedAt }`, one per site): the next page follows the builds from there.
 */
import { readStorage, writeStorage } from "@/lib/safe-storage";
import {
  bulkTrayState,
  parseStoredActivities,
  refusedState,
  stateAfterCancel,
  stoppedState,
  trayListWith,
  withoutStoredActivity,
  withStoredActivity,
  type StoredActivity,
  type TrayState,
} from "../lib/activity-copy";
import type { UpgradeAllAnswer } from "../lib/bulk-upgrade";
import { buildStepPosition, type BuildStepPosition, buildStillRunning, UNPUBLISHED_INFO, UPGRADE_ALL_LABEL, type SitePublishInfo } from "../lib/publish-copy";
import type { OperationPlan, OperationResponse } from "../publish/types";
import type { PublishSite, SiteFlowKind } from "./publish-dialog-parts";
import type { ApiResultWithBody } from "./site-api";

export const ACTIVITY_STORAGE_KEY = "restoria:activity";

/** The bulk upgrade's row is not a site's: it has this slug and this name. */
export const BULK_SLUG = "*bulk";
const BULK_NAME = UPGRADE_ALL_LABEL.replace("…", "");

/** A confirmed request handed to the tray by its dialog (its confirm button). */
export interface HandOff {
  readonly plan: OperationPlan;
  readonly startedAt: number;
  readonly request: Promise<ApiResultWithBody<OperationResponse>>;
}

/** What a tray row shows: its site, the flow «Λεπτομέρειες» reopens (none for a build found on arrival), and where it stands. */
export interface TrayModel {
  /** Names the row for its own updates and its React key (never reused). */
  readonly id: number;
  /** Tells one run from the next: an answer that comes after a newer run started is not shown. */
  readonly runId: number | null;
  readonly site: PublishSite;
  readonly flowKind: SiteFlowKind | null;
  readonly info: SitePublishInfo;
  /** The request's answer, for «Λεπτομέρειες» (`null` while it runs, or for a build found on arrival). */
  readonly answered: ApiResultWithBody<OperationResponse> | null;
  /**
   * The plan the run confirmed (`null` for a build found on arrival): «Αποδοχή αυτών των διαφορών» in «Λεπτομέρειες»
   * runs it again, so its run comes back to the tray with the same steps.
   */
  readonly plan: OperationPlan | null;
  readonly state: TrayState;
  /** The steps and buttons are shown (a new run opens it; the head's toggle folds it). */
  readonly expanded: boolean;
}

type AnswerListener = (slug: string, answer: ApiResultWithBody<OperationResponse>) => void;

/** The rows, newest first: a second activity is a second row, never a replacement of the first (UXF-24). */
let trays: readonly TrayModel[] = [];
let nextRunId = 1;
let nextTrayId = 1;
const listeners = new Set<() => void>();
const answerListeners = new Set<AnswerListener>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** For `useSyncExternalStore`. */
export function subscribeTray(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function currentTrays(): readonly TrayModel[] {
  return trays;
}

const NO_TRAYS: readonly TrayModel[] = [];

/** The server never has an activity (it draws no tray). */
export function noTrays(): readonly TrayModel[] {
  return NO_TRAYS;
}

/** Each request's answer, once, e.g. so the page reads its facts again. */
export function subscribeAnswers(listener: AnswerListener): () => void {
  answerListeners.add(listener);
  return () => answerListeners.delete(listener);
}

/** Replaces one row's model (the polls' results, a fold, «Νέα κατασκευή»); a row that is gone changes nothing. */
export function updateTray(id: number, change: (current: TrayModel) => TrayModel): void {
  if (!trays.some((tray) => tray.id === id)) return;
  trays = trays.map((tray) => (tray.id === id ? change(tray) : tray));
  notify();
}

/** What the last page left: the requests and builds to follow, when young enough (`ACTIVITY_MAX_AGE_MS`). */
export function readStoredActivities(now: number = Date.now()): StoredActivity[] {
  return parseStoredActivities(readStorage("session", ACTIVITY_STORAGE_KEY), now);
}

function writeStoredActivities(activities: readonly StoredActivity[]): void {
  writeStorage("session", ACTIVITY_STORAGE_KEY, activities.length > 0 ? JSON.stringify(activities) : "");
}

/** A site's request or build is followed from now on (it replaces that site's earlier entry). */
function storeActivity(activity: StoredActivity): void {
  writeStoredActivities(withStoredActivity(readStoredActivities(), activity));
}

/** That site has nothing left to follow (its build ended, or the Owner closed its row). */
export function clearStoredActivity(slug: string): void {
  writeStoredActivities(withoutStoredActivity(readStoredActivities(), slug));
}

/** A row that ends or closes clears its site's entry only when no other row of that site still runs or builds (UXF-24 re-review N1). */
function clearStoredUnlessFollowed(slug: string, exceptId: number): void {
  const stillFollowed = trays.some((tray) => tray.id !== exceptId && tray.site.slug === slug && (tray.state.phase === "running" || tray.state.phase === "building"));
  if (stillFollowed) return;
  clearStoredActivity(slug);
}

/** The tray's state once the request answered: a build to follow, done, stopped for the Owner's choice, or refused. */
function stateAfterAnswer(title: string, siteName: string, answer: ApiResultWithBody<OperationResponse>, firstBuild: boolean, step: BuildStepPosition | null): TrayState {
  if (!answer.ok) return refusedState(title, answer);
  if (answer.value.kind !== "done") return stoppedState(title, answer.value);
  if (buildStillRunning(answer.value)) return { phase: "building", siteName, startedAt: Date.now(), status: null, firstBuild, ...(step ? { step } : {}) };
  return { phase: "done", title };
}

/** Start following `input`'s request in a row of its own (on top; that site's earlier row is replaced only once it ended, never while its request runs); its answer arrives here whatever page part is open. */
export function startLiveRun(input: { site: PublishSite; flowKind: SiteFlowKind; info: SitePublishInfo; title: string } & HandOff): void {
  const runId = nextRunId++;
  const { site, flowKind, info, title, plan, startedAt, request } = input;
  const row: TrayModel = { id: nextTrayId++, runId, site, flowKind, info, answered: null, plan, state: { phase: "running", title, plan, startedAt, stepIndex: null }, expanded: true };
  // The boxes already shown fold, so a stack of them never covers the page (UXF-24 review).
  trays = trayListWith(trays.map(folded), row);
  const step = buildStepPosition(plan);
  storeActivity({ slug: site.slug, kind: "publish", startedAt, ...(step ? { step } : {}) });
  notify();
  void request.then((answer) => {
    // A newer run of this site took over meanwhile (or its row was closed): this answer is not shown.
    const own = trays.find((tray) => tray.runId === runId);
    if (!own) return;
    // A first build: the provision flow, or a site that was never published before this request.
    const firstBuild = flowKind === "provision" || !info.lastPublishedAt;
    const state = stateAfterAnswer(title, site.displayName, answer, firstBuild, step);
    if (state.phase === "building") storeActivity({ slug: site.slug, kind: "build", startedAt: Date.now(), ...(step ? { step } : {}) });
    else clearStoredUnlessFollowed(site.slug, own.id);
    updateTray(own.id, (current) => ({ ...current, answered: answer, state }));
    for (const listener of answerListeners) listener(site.slug, answer);
  });
}

/** On arrival: each build (or request) the last page left gets its row, followed from its status; `nameOf` names its site. */
export function resumeStoredActivities(nameOf: (slug: string) => string | null): void {
  for (const stored of readStoredActivities()) {
    if (trays.some((tray) => tray.site.slug === stored.slug)) continue;
    const site = { slug: stored.slug, displayName: nameOf(stored.slug) ?? stored.slug };
    // A request whose page was left may have ended long ago: its row says it is checked until the first status answers (UXF-24).
    const state: TrayState = { phase: "building", siteName: site.displayName, startedAt: stored.startedAt, status: null, unconfirmed: stored.kind === "publish", ...(stored.step ? { step: stored.step } : {}) };
    // In the stored order, newest first: the newest of them is on top and open, the older ones are folded.
    trays = [...trays, { id: nextTrayId++, runId: null, site, flowKind: null, info: UNPUBLISHED_INFO, answered: null, plan: null, state, expanded: trays.length === 0 }];
  }
  notify();
}

/**
 * The editor's bulk upgrade («Αναβάθμιση όλων…») runs in the background whatever dialog is open, so it has a row of its
 * own while it moves on (`nextInMs` not `null`) — started by its dialog, or found on arrival. An existing row is updated
 * in place, also when the run ended or stopped (its row then says how it stands); an absent or ended run opens none.
 */
export function followBulkRun(answer: UpgradeAllAnswer): void {
  const { run, nextInMs } = answer;
  if (!run) return;
  // A stopped run still finishes the site it works on: the row follows it until that one is done (UXF-24 re-review N4).
  const ticking = nextInMs !== null || run.working;
  const state = bulkTrayState(run, ticking);
  const existing = trays.find((tray) => tray.site.slug === BULK_SLUG);
  if (existing) {
    updateTray(existing.id, (current) => ({ ...current, state }));
    return;
  }
  if (!ticking) return;
  const row: TrayModel = { id: nextTrayId++, runId: null, site: { slug: BULK_SLUG, displayName: BULK_NAME }, flowKind: null, info: UNPUBLISHED_INFO, answered: null, plan: null, state, expanded: false };
  trays = trayListWith(trays, row);
  notify();
}

/** The run ended (nothing moves on, nothing is being built): the page's lists and badges are out of date (UXF-24 re-review N3). */
export function bulkRunEnded(answer: UpgradeAllAnswer): boolean {
  return answer.nextInMs === null && !answer.run?.working && answer.run?.phase === "done";
}

function folded(tray: TrayModel): TrayModel {
  return tray.expanded ? { ...tray, expanded: false } : tray;
}

/** «Νέα κατασκευή» started a new build of `site`: its row follows it (here and on the next page). */
export function followNewBuild(trayId: number, site: PublishSite): void {
  const startedAt = Date.now();
  storeActivity({ slug: site.slug, kind: "build", startedAt });
  updateTray(trayId, (current) => ({ ...current, runId: null, flowKind: null, answered: null, state: { phase: "building", siteName: site.displayName, startedAt, status: null } }));
}

/** «Άκυρο» on a stopped run's «Λεπτομέρειες» (the page differences): its row says it was cancelled and nothing was sent. */
export function cancelStoppedRun(trayId: number): void {
  updateTray(trayId, (current) => ({ ...current, state: stateAfterCancel(current.state) }));
}

/** A row was closed: it is not followed any more (a request still running ends unseen); the other rows stay. */
export function closeTray(trayId: number): void {
  const closed = trays.find((tray) => tray.id === trayId);
  if (!closed) return;
  trays = trays.filter((tray) => tray.id !== trayId);
  clearStoredUnlessFollowed(closed.site.slug, closed.id);
  notify();
}
