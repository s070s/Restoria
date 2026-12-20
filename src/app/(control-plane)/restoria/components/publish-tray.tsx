"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityTray } from "@/app/admin/ui-kit";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { NARROW_QUERY, Z_LAYERS, BOTTOM_SHEET_HEIGHT } from "@/lib/admin-layout";
import { ui } from "@/lib/ui-text";
import { answerOfBuiltRun, BUILD_POLL_MS, DETAILS_LABEL, FOLD_TRAYS_LABEL, stateAfterBuildPoll, stateAfterRetryRefusal, trayButtons, traySummary, trayView, type TrayButtonAction, type TrayState } from "../lib/activity-copy";
import { UPGRADE_ALL_POLL_MS } from "../lib/bulk-upgrade";
import { PROGRESS_POLL_MS, progressStepIndex, UPGRADE_ALL_LABEL } from "../lib/publish-copy";
import type { OperationDone } from "../publish/types";
import { bulkRunEnded, BULK_SLUG, clearStoredActivity, closeTray, currentTrays, followBulkRun, followNewBuild, noTrays, resumeStoredActivities, subscribeAnswers, subscribeTray, updateTray, type TrayModel } from "./activity-store";
import { auditRequest, rebuildRequest, statusRequest, upgradeAllStatusRequest, type StatusAnswer } from "./publish-api";
import { menuTitle, type PublishFlow } from "./publish-dialog-parts";

/**
 * The publish progress boxes (plan 62 Phase 5, option B, contract §3.10), bottom right on the dashboard and in the
 * editor: one box per running activity, the newest on top (UXF-24). A confirmed operation's dialog hands its request
 * over (`activity-store.ts`, which holds the boxes' state) and closes: its box shows the plan's steps and a clock while the request runs, then — when a build runs on Cloudflare —
 * reads the status every `BUILD_POLL_MS` until the site is online or the build failed («Νέα κατασκευή»). «Λεπτομέρειες» opens
 * the operation's dialog on its answer, or «Κατάσταση δημοσίευσης…». A page change keeps the build: the next page
 * follows it from sessionStorage. Leaving the page while the request itself runs asks first (its answer would be lost).
 */

/** The audit log is read this often while the request runs (the step under way). */
const AUDIT_POLL_MS = PROGRESS_POLL_MS;
/** Audit lines written just before the click still count (the server's clock and this one may differ slightly). */
const CLOCK_MARGIN_MS = 5000;
/** The clock moves once a second. */
const CLOCK_TICK_MS = 1000;

/** The time now, every second while `ticking`. */
function useClock(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, [ticking]);
  return now;
}

/** While the request runs, leaving the page asks first (as the running dialog did, `RUNNING_KEPT_OPEN`). */
function useLeaveWarning(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers show the dialog only when this is set.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}

/** `change` applied to the row's state while it is still in `phase` (a late poll answer changes nothing else). */
function updateStateIn(id: number, phase: TrayState["phase"], change: (current: TrayModel) => TrayState): void {
  updateTray(id, (current) => (current.state.phase === phase ? { ...current, state: change(current) } : current));
}

/** While the request runs: the step under way, from the site's audit log. */
function useAuditPolling(tray: TrayModel): void {
  const running = tray.state.phase === "running" ? tray.state : null;
  const slug = running ? tray.site.slug : undefined;
  const plan = running?.plan;
  const startedAt = running?.startedAt;
  const trayId = tray.id;
  useEffect(() => {
    if (!slug || !plan || startedAt === undefined) return;
    let cancelled = false;
    const look = async () => {
      const result = await auditRequest(slug);
      if (cancelled || !result.ok) return;
      const stepIndex = progressStepIndex(plan, result.value, startedAt - CLOCK_MARGIN_MS);
      updateStateIn(trayId, "running", (current) => ({ ...current.state, stepIndex }) as TrayState);
    };
    void look();
    const timer = window.setInterval(() => void look(), AUDIT_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [slug, plan, startedAt, trayId]);
}

/** While Cloudflare builds: the status at once, then every `BUILD_POLL_MS` until the build ends. */
function useBuildPolling(slug: string | undefined, trayId: number, onStatus: ((slug: string, status: StatusAnswer) => void) | undefined): void {
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    let timer: number | undefined;
    void statusRequest(slug).then((result) => {
      if (cancelled) return;
      if (result.ok) onStatus?.(slug, result.value);
      // A check that fails is tried again at the next round: the build goes on whatever this page hears.
      if (!result.ok || result.value.building) {
        if (result.ok) updateStateIn(trayId, "building", (current) => ({ ...current.state, status: result.value }) as TrayState);
        timer = window.setTimeout(() => setRound((count) => count + 1), BUILD_POLL_MS);
        return;
      }
      clearStoredActivity(slug);
      // A request found again whose first status shows no build says no answer came, unless the site is online (UXF-24 review).
      updateStateIn(trayId, "building", (current) => stateAfterBuildPoll(current.state, result.value));
    });
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
    // `onStatus` may change identity per render; the rounds drive this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, trayId, round]);
}

/** While the bulk upgrade moves on: the editor is asked for its state every `UPGRADE_ALL_POLL_MS`, until it ends or stops. */
function useBulkPolling(tray: TrayModel, onChanged: (slug: string) => void): void {
  const ticking = tray.state.phase === "bulk" && tray.state.ticking;
  const [round, setRound] = useState(0);
  // The page's latest handler: its identity changes with every render, which must not restart the wait.
  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  });
  useEffect(() => {
    if (!ticking) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void upgradeAllStatusRequest().then((result) => {
        if (cancelled) return;
        // Every answer updates the row in place (which starts the next wait); a failed one is asked again.
        if (!result.ok) return setRound((count) => count + 1);
        followBulkRun(result.value);
        // The run ended with its window closed: nobody else tells the page (UXF-24 re-review N3).
        if (bulkRunEnded(result.value)) changed.current(BULK_SLUG);
      });
    }, UPGRADE_ALL_POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [ticking, tray.state, round]);
}

export function PublishTray({
  nameOf,
  onChanged,
  onFlow,
  onStatus,
}: {
  /** A site's name for a build found on arrival (only its folder name is stored). */
  nameOf: (slug: string) => string | null;
  /** The request answered (or «Νέα κατασκευή» started a build): the page reads its facts again. */
  onChanged: (slug: string, done?: OperationDone) => void;
  /** «Λεπτομέρειες», «Κατάσταση δημοσίευσης…», «Οδηγός παράδοσης…». */
  onFlow: (flow: PublishFlow) => void;
  /** Every status the box read, so the page's badges follow it. */
  onStatus?: (slug: string, status: StatusAnswer) => void;
}) {
  const trays = useSyncExternalStore(subscribeTray, currentTrays, noTrays);
  // Leaving the page loses the answer of every request that still runs.
  useLeaveWarning(trays.some((tray) => tray.state.phase === "running"));

  // The page's latest `onChanged`, for answers that arrive later.
  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  });

  // On arrival: a build (or a request) the last page left is followed; each answer makes the page read its facts again.
  useEffect(() => {
    resumeStoredActivities(nameOf);
    // The bulk upgrade lives on the editor: a run that still moves on gets its row here too (UXF-24 review).
    void upgradeAllStatusRequest().then((result) => {
      if (result.ok) followBulkRun(result.value);
    });
    return subscribeAnswers((slug, answer) => {
      if (answer.ok && answer.value.kind === "done") changed.current(slug, answer.value);
    });
    // Once, with the names the page arrived with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (trays.length === 0) return null;
  return (
    <>
      <style href="cp-publish-tray" precedence="default">
        {TRAY_STYLES}
      </style>
      <TrayList trays={trays} onChanged={onChanged} onFlow={onFlow} onStatus={onStatus} />
    </>
  );
}

/**
 * The boxes, newest on top. The wrapper is always there, so a second box appearing (or one of two closing) never
 * re-creates the others: their focus, live region and polls stay (UXF-24 review). One box stays where the kit puts it;
 * several are stacked in one corner column.
 */
export function TrayList({
  trays,
  onChanged,
  onFlow,
  onStatus,
}: {
  trays: readonly TrayModel[];
  onChanged: (slug: string, done?: OperationDone) => void;
  onFlow: (flow: PublishFlow) => void;
  onStatus?: (slug: string, status: StatusAnswer) => void;
}) {
  // On a phone two or more boxes fold into one summary line (B1-31): the style hides the boxes, they are not removed, so their polls go on.
  const [boxesShown, setBoxesShown] = useState(false);
  const stacked = trays.length > 1;
  const stackClass = stacked ? (boxesShown ? "cp-tray-stack" : "cp-tray-stack cp-tray-folded") : undefined;
  return (
    <div className={stackClass}>
      {stacked ? (
        <div className="cp-tray-summary">
          {/* A live line: on a phone the boxes' own live lines are hidden with them, so this one says when one ends. */}
          <p role="status">{traySummary(trays.map((tray) => tray.state))}</p>
          <button type="button" className="cp-tray-button" aria-expanded={boxesShown} onClick={() => setBoxesShown(!boxesShown)}>
            {ui(boxesShown ? FOLD_TRAYS_LABEL : DETAILS_LABEL)}
          </button>
        </div>
      ) : null}
      {trays.map((tray) => (
        <TrayRow key={tray.id} tray={tray} onChanged={onChanged} onFlow={onFlow} onStatus={onStatus} />
      ))}
    </div>
  );
}

/** One activity's box: its clock, its polls, its buttons. */
function TrayRow({
  tray,
  onChanged,
  onFlow,
  onStatus,
}: {
  tray: TrayModel;
  onChanged: (slug: string, done?: OperationDone) => void;
  onFlow: (flow: PublishFlow) => void;
  onStatus?: (slug: string, status: StatusAnswer) => void;
}) {
  const phase = tray.state.phase;
  const running = phase === "running";
  const now = useClock(running || phase === "building");
  useAuditPolling(tray);
  useBulkPolling(tray, onChanged);
  useBuildPolling(phase === "building" ? tray.site.slug : undefined, tray.id, onStatus);
  // «Νέα κατασκευή» was pressed and has no answer yet: the button waits and the box says so (UXF2-B5-B, B5-28).
  const [retrying, setRetrying] = useState(false);
  const view = trayView(tray.state, now, { retrying });
  const { site } = tray;

  const close = () => closeTray(tray.id);
  const toggle = () => updateTray(tray.id, (current) => ({ ...current, expanded: !current.expanded }));
  const showStatus = () => onFlow({ kind: "status", site, info: tray.info, afterPublish: true });
  const showDetails = () => {
    if (tray.flowKind && tray.answered) {
      const answered = tray.state.phase === "built" ? answerOfBuiltRun(tray.answered) : tray.answered;
      // A stopped run is resolved in the dialog: its choice comes back to this row (`fromTray`).
      onFlow({ kind: tray.flowKind, site, info: tray.info, answered, fromTray: { trayId: tray.id, plan: tray.plan } });
    } else showStatus();
  };
  /** «Νέα κατασκευή»: the published commit is built again, and the box follows that build. */
  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      const result = await rebuildRequest(site.slug);
      if (!result.ok) {
        updateTray(tray.id, (current) => ({ ...current, state: stateAfterRetryRefusal(current.state, result) }));
        return;
      }
      if (result.value.kind === "done") onChanged(site.slug, result.value);
      followNewBuild(tray.id, site);
    } finally {
      setRetrying(false);
    }
  };

  // A first publish that is online: what is left of the handover is the next thing to see (plan 39 task 2b).
  const offersHandover = tray.state.phase === "built" && tray.state.badge === "online" && tray.flowKind === "publish" && !tray.info.provisioned;
  const selectAction: Record<TrayButtonAction, () => void> = {
    bulkDetails: () => onFlow({ kind: "upgradeAll" }),
    status: showStatus,
    retry: () => void retry(),
    handover: () => onFlow({ kind: "handover", site, info: tray.info }),
    answer: showDetails,
    // The same flow without the old answer: its dialog starts with a new dry run.
    again: () => {
      if (tray.flowKind) onFlow({ kind: tray.flowKind, site, info: tray.info });
    },
  };
  const buttons = trayButtons(tray.state, { retrying, offersHandover, canRunAgain: tray.flowKind !== null, hasAnswer: tray.flowKind !== null && tray.answered?.ok === true });

  const actions = view.note || buttons.length > 0 ? <TrayRowActions note={view.note} buttons={buttons} selectAction={selectAction} /> : null;

  return (
    <ActivityTray
      title={view.title}
      tone={view.tone}
      progress={view.progress}
      clock={view.clock}
      steps={view.steps}
      actions={actions}
      label={ui("Δραστηριότητα: {name}", { name: tray.state.phase === "bulk" ? menuTitle(UPGRADE_ALL_LABEL) : site.displayName })}
      expanded={tray.expanded}
      onToggle={toggle}
      onClose={view.closable === false ? undefined : close}
    />
  );
}

/** The note and the button row of one box. */
function TrayRowActions({
  note,
  buttons,
  selectAction,
}: {
  note: ReturnType<typeof trayView>["note"];
  buttons: ReturnType<typeof trayButtons>;
  selectAction: Record<TrayButtonAction, () => void>;
}) {
  return (
    <>
      {note ? <p className="cp-tray-note">{note}</p> : null}
      {buttons.length > 0 ? (
        <div className="cp-tray-actions">
          {buttons.map((button) => (
            <button key={button.label} type="button" className="cp-tray-button" aria-disabled={button.disabled || undefined} onClick={button.disabled ? undefined : selectAction[button.action]}>
              {ui(button.label)}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** The tray's own lines: the note and the button row (the box itself is the kit's). */
export const TRAY_STYLES = `
.cp-tray-stack { position: fixed; right: 16px; bottom: 16px; z-index: ${Z_LAYERS.tray}; box-sizing: border-box; width: min(380px, calc(100% - 32px)); max-height: min(60dvh, calc(100dvh - 32px)); overflow-y: auto; display: grid; gap: var(--rs-space-2); }
.cp-tray-stack .kit-tray { position: static; width: auto; }
@media (max-width: 767px) { .cp-tray-stack { left: 8px; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom)); width: auto; max-height: min(45dvh, calc(100dvh - 32px)); } }
@media ${NARROW_QUERY} { body:has(.editor-inspector) .cp-tray-stack { bottom: calc(${BOTTOM_SHEET_HEIGHT} + 8px); max-height: min(45dvh, calc(100dvh - 40px - ${BOTTOM_SHEET_HEIGHT})); } }
.cp-tray-summary { display: none; }
@media (max-width: 767px) { .cp-tray-folded .kit-tray { display: none; } .cp-tray-summary { display: flex; align-items: center; justify-content: space-between; gap: var(--rs-space-2); padding: 0.5rem 0.8rem; border: 1px solid ${P.border}; border-radius: var(--rs-radius-lg); background: ${P.surface}; color: ${P.ink}; font-size: var(--rs-text-sm); } .cp-tray-summary p { margin: 0; } }
.cp-tray-note { margin: 0; font-size: var(--rs-text-sm); overflow-wrap: anywhere; }
.cp-tray-actions { display: flex; flex-wrap: wrap; gap: var(--rs-space-2); margin-top: var(--rs-space-1); }
.cp-tray-button { display: inline-flex; align-items: center; min-height: 34px; padding: 0.2rem 0.8rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; font: inherit; font-size: var(--rs-text-sm); cursor: pointer; }
.cp-tray-button:hover:not([aria-disabled="true"]) { background: ${P.surfaceAlt}; }
/* «Νέα κατασκευή» waiting for its answer: greyed, but still focusable (aria-disabled), as the kit's buttons. */
.cp-tray-button[aria-disabled="true"] { opacity: 0.55; cursor: progress; }
.cp-tray-button:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
@media (pointer: coarse) { .cp-tray-button { min-height: 44px; } }
`;
