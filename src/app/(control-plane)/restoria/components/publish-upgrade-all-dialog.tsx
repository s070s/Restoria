"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { ProgressBar } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import { UPGRADE_ALL_DESCRIPTION, UPGRADE_ALL_LABEL, upgradeAllWarning } from "../lib/publish-copy";
import {
  bulkActivity,
  bulkCounts,
  bulkSiteLine,
  bulkStatusLine,
  bulkUpgradeButtonHint,
  bulkTally,
  comparedReadyCount,
  UPGRADE_ALL_POLL_MS,
  type BulkRunView,
  type UpgradeAllAction,
  type UpgradeAllAnswer,
} from "../lib/bulk-upgrade";
import { bulkTrayState, trayView } from "../lib/activity-copy";
import { followBulkRun } from "./activity-store";
import { upgradeAllRequest, upgradeAllStatusRequest } from "./publish-api";
import type { ApiResultWithBody } from "./site-api";
import { CLOSE, SettingsForMessages, menuTitle, useFocusOnChange } from "./publish-dialog-parts";
import { WordsLink } from "./words-dialog";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";
import { TechnicianFold } from "./technician-fold";

// ---------------------------------------------------------------------------------------------------------
// «Αναβάθμιση όλων…»: a run the editor keeps and moves as a background job (`publish/upgrade-queue.ts`, plan 45
// A-08); this dialog only shows it, so closing it never stops the run

/** The run moves on by itself (the editor moves it; this dialog asks for news). */
function isTicking(answer: UpgradeAllAnswer | null): boolean {
  return answer !== null && answer.nextInMs !== null;
}

/** A check or an upgrade that stopped: «Συνέχεια» goes on with it. */
function canResume(run: BulkRunView): boolean {
  return run.phase === "checking" || run.phase === "upgrading";
}

/** The site lines (already in the interface language), in a list that scrolls on its own for hundreds of sites. */
function BulkSiteLines({ run, id }: { run: BulkRunView; id: string }) {
  if (run.sites.length === 0) return null;
  return (
    // Focusable, so a keyboard alone can scroll a long list.
    <div className="cp-bulk-lines" role="region" aria-label={ui("Ιστότοποι")} tabIndex={0}>
      <ul className="cp-sentences" id={id}>
        {run.sites.map((site) => (
          <li key={site.slug}>{bulkSiteLine(site)}</li>
        ))}
      </ul>
    </div>
  );
}

/** The one live region (its text changes as the run moves), the bar and the note that the run goes on without the dialog. */
function UpgradeAllDialogStatus({
  statusText,
  focusable,
  finishing,
  readyCount,
  view,
  ticking,
}: {
  statusText: string;
  focusable: boolean;
  finishing: boolean;
  readyCount: number | null;
  view: ReturnType<typeof trayView> | null;
  ticking: boolean;
}) {
  return (
    <>
      {/* One live region, its text changed as the run moves; it holds the focus while the run moves. */}
      <p className="admin-dialog-text" role="status" {...(focusable ? { tabIndex: -1, [AUTOFOCUS]: "" } : {})}>
        {statusText}
        {finishing ? ` ${ui("Η αναβάθμιση θα σταματήσει μετά από αυτόν.")}` : ""}
        {readyCount !== null ? ` ${bulkUpgradeButtonHint(readyCount)}` : ""}
      </p>
      {view && view.progress !== null ? <ProgressBar value={view.progress} tone={view.tone} label={menuTitle(UPGRADE_ALL_LABEL)} /> : null}
      {ticking ? <p className="admin-dialog-text">{ui("Συνεχίζει και με κλειστό αυτό το παράθυρο· ανοίξτε το ξανά για να δείτε πού βρίσκεται.")}</p> : null}
    </>
  );
}

/** Why the run stopped, the technician's command and a refused request. */
function UpgradeAllDialogAlerts({ stopReason, stopTechnician, error }: { stopReason: string | undefined; stopTechnician: string | null; error: string | null }) {
  return (
    <>
      {stopReason ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(stopReason)}
        </p>
      ) : null}
      <TechnicianFold command={stopTechnician} />
      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <SettingsForMessages messages={[stopReason, error]} alone />
    </>
  );
}

/** The button row: stop, close, a new check, resume and the upgrade. */
function UpgradeAllDialogActions({
  ticking,
  closeFocused,
  resumable,
  newCheck,
  upgradable,
  readyCount,
  linesId,
  warningId,
  close,
  act,
}: {
  ticking: boolean;
  closeFocused: boolean;
  resumable: boolean;
  newCheck: boolean;
  upgradable: boolean;
  readyCount: number;
  linesId: string;
  warningId: string;
  close: () => void;
  act: (action: UpgradeAllAction) => unknown;
}) {
  return (
    <div className="admin-dialog-actions">
      {ticking ? (
        <button type="button" className="admin-dialog-button" onClick={() => void act("stop")}>
          {ui("Διακοπή μετά τον τρέχοντα ιστότοπο")}
        </button>
      ) : null}
      <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={close} {...(closeFocused ? { [AUTOFOCUS]: "" } : {})}>
        {ui(CLOSE)}
      </button>
      {newCheck ? (
        <button type="button" className="admin-dialog-button" onClick={() => void act("start")}>
          {ui("Νέος έλεγχος")}
        </button>
      ) : null}
      {resumable ? (
        // One filled button at most: beside «Αναβάθμιση …», «Συνέχεια» is an outline one.
        <button type="button" className={upgradable ? "admin-dialog-button" : "admin-dialog-button admin-dialog-primary"} onClick={() => void act("resume")} aria-describedby={linesId}>
          {ui("Συνέχεια")}
        </button>
      ) : null}
      {upgradable ? (
        <button
          type="button"
          className="admin-dialog-button admin-dialog-primary"
          onClick={() => void act("upgrade")}
          aria-describedby={`${linesId} ${warningId}`}
        >
          {readyCount === 1 ? ui("Αναβάθμιση 1 ιστότοπου") : ui("Αναβάθμιση {count} ιστότοπων", { count: readyCount })}
        </button>
      ) : null}
    </div>
  );
}

export function UpgradeAllDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const [answer, setAnswer] = useState<UpgradeAllAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = answer?.run ?? null;
  const ticking = isTicking(answer);
  const stage = !run ? "loading" : ticking ? "running" : run.paused ? "paused" : run.phase;
  useFocusOnChange(body, stage);

  // Every answer is shown; a refusal keeps the run as it was shown last.
  const show = (result: ApiResultWithBody<UpgradeAllAnswer>) => {
    if (result.ok) {
      setError(null);
      setAnswer(result.value);
      // A run that moves on keeps a box in the tray once this dialog is closed (UXF-24 review).
      followBulkRun(result.value);
      return;
    }
    setError(result.message);
    setAnswer((current) => (current ? { ...current, nextInMs: null } : current));
  };
  const act = async (action: UpgradeAllAction) => {
    show(await upgradeAllRequest(action));
  };

  // On opening: no run yet, or the last one ended → a new check at once; else the run as it stands.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void upgradeAllStatusRequest().then((result) => {
      const run = result.ok ? result.value.run : null;
      if (result.ok && (run === null || run.phase === "done")) return act("start");
      show(result);
    });
    // `act` and `show` only set this dialog's state: it is mounted per flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // News: while the run moves on (or still finishes a site after «Διακοπή»), its state is read again now and then.
  const watching = isTicking(answer) || run?.working === true;
  useEffect(() => {
    if (!watching) return;
    const timer = window.setTimeout(() => {
      void upgradeAllStatusRequest().then(show);
    }, UPGRADE_ALL_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [answer, watching]);

  // The overview is read again once upgrades were made (the badges, the engine of each site).
  useEffect(() => {
    if (run?.phase === "done") onDone();
    // Once per run end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.phase]);
  // Closing never stops the run: the editor goes on with it, and reopening the dialog shows where it stands.
  const close = () => {
    if (run?.phase === "upgrading") onDone();
    onClose();
  };

  const counts = run ? bulkCounts(run.sites) : null;
  const statusText = !run ? ui("Φόρτωση…") : ticking ? bulkActivity(run.next) : bulkStatusLine(run);
  const finishing = !ticking && run !== null && run.working && canResume(run);
  const resumable = !ticking && run !== null && canResume(run);
  const upgradable = !ticking && run?.phase === "ready" && counts !== null && counts.ready > 0;
  // The answer comes late (the check or an upgrade ends on its own): the focus then goes to «Κλείσιμο», never onto
  // «Συνέχεια» or the upgrade button, which change things (UXF-22). The status line names the button to press.
  const closeFocused = !ticking;
  // The bar its tray row has: the share of the sites done, in the run's tone. A bulk row has no clock, so no time is read.
  const view = run ? trayView(bulkTrayState(run, ticking), 0) : null;
  const linesId = `${id}-lines`;
  const warningId = `${id}-warning`;

  return (
    <Dialog open lightDismiss={false} title={menuTitle(UPGRADE_ALL_LABEL)} description={UPGRADE_ALL_DESCRIPTION} onClose={close} wide>
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <div ref={body}>
        <UpgradeAllDialogStatus
          statusText={statusText}
          focusable={ticking || !run}
          finishing={finishing}
          readyCount={upgradable && counts ? counts.ready : null}
          view={view}
          ticking={ticking}
        />
        <UpgradeAllDialogAlerts stopReason={run?.stopReason} stopTechnician={run?.stopTechnician ?? null} error={error} />
        {run && run.sites.length > 0 && run.phase !== "ready" ? <p className="admin-dialog-text">{bulkTally(run)}</p> : null}
        {run ? <BulkSiteLines run={run} id={linesId} /> : null}
        {upgradable ? (
          <p className="admin-dialog-text" id={warningId}>
            {ui(upgradeAllWarning(counts.ready, comparedReadyCount(run.sites)))}
          </p>
        ) : null}
        <WordsLink />
        <UpgradeAllDialogActions
          ticking={ticking}
          closeFocused={closeFocused}
          resumable={resumable}
          newCheck={resumable || (!ticking && run?.phase === "ready")}
          upgradable={upgradable}
          readyCount={counts?.ready ?? 0}
          linesId={linesId}
          warningId={warningId}
          close={close}
          act={act}
        />
      </div>
    </Dialog>
  );
}
