"use client";

import { useEffect, useRef, useState } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { Banner } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import { WordsLink } from "./words-dialog";
import {
  buildingClockLine,
  canRetryBuild,
  PUBLISH_MENU_LABELS,
  RETRY_BUILD_LABEL,
  RETRY_READ_LABEL,
  STATUS_POLL_MS,
  statusLines,
  statusReadFailedLine,
  statusRetrySeconds,
} from "../lib/publish-copy";
import type { OperationDone } from "../publish/types";
import { rebuildRequest, statusRequest, type StatusAnswer } from "./publish-api";
import { type PublishSite, CLOSE, PublishBadgeChip, Sentences, SettingsForMessages, Working, menuTitle } from "./publish-dialog-parts";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";

// ---------------------------------------------------------------------------------------------------------
// Status

/** The building clock and the retry countdown move once a second. */
const CLOCK_TICK_MS = 1000;

/** «Κατασκευάζεται… 2:10 (συνήθως 4–5 λεπτά)»: the current time, every second while the status builds or a retry counts down. */
function useSecondClock(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}

/** When the next try of a failed read comes: `at` (ms) and the seconds it was set to (the clock may lag a second behind). */
interface ReadRetry {
  readonly at: number;
  readonly seconds: number;
}

/** The seconds left before the retry, never more than it was set to and never below 1 while it is pending. */
function secondsLeft(retry: ReadRetry, now: number): number {
  return Math.max(1, Math.min(retry.seconds, Math.ceil((retry.at - now) / CLOCK_TICK_MS)));
}

export function StatusDialog({
  site,
  afterPublish = false,
  retryOnOpen = false,
  onStatus,
  onRetried,
  onClose,
}: {
  site: PublishSite;
  /** Opened right after a publish: once the build ends, the SEO report is asked for too. */
  afterPublish?: boolean;
  /** Opened by the card's «Νέα κατασκευή»: the build starts again first, then the dialog follows it. */
  retryOnOpen?: boolean;
  onStatus?: (slug: string, status: StatusAnswer) => void;
  /** «Νέα κατασκευή» started a build: the opener shows «Κατασκευάζεται…» meanwhile. */
  onRetried?: (done: OperationDone) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<StatusAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  // A retried build is followed like a publish's: its SEO report comes once it is live.
  const [followBuild, setFollowBuild] = useState(afterPublish);
  const [retrying, setRetrying] = useState(false);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const reportAsked = useRef(false);
  // A failed read is asked again after 5, 10, then 30 s (UXF-23): the failures in a row, and when the next try comes.
  const failedReads = useRef(0);
  const [readRetry, setReadRetry] = useState<ReadRetry | null>(null);
  const now = useSecondClock(status?.building === true || readRetry !== null);

  /** A new round now: a pending retry's countdown goes, it would otherwise stand at «1 δευτ.» while the request runs. */
  const askAgain = () => {
    setReadRetry(null);
    setRound((n) => n + 1);
  };

  // One request per `round`; a building site schedules the next round in 10 s, a failed read in 5 to 30 s.
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const report = followBuild && reportAsked.current;
    void statusRequest(site.slug, report).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.message);
        failedReads.current += 1;
        const seconds = statusRetrySeconds(failedReads.current);
        setReadRetry({ at: Date.now() + seconds * CLOCK_TICK_MS, seconds });
        timer = window.setTimeout(askAgain, seconds * CLOCK_TICK_MS);
        return;
      }
      failedReads.current = 0;
      setReadRetry(null);
      setError(null);
      setStatus(result.value);
      onStatus?.(site.slug, result.value);
      if (result.value.building) {
        timer = window.setTimeout(() => setRound((n) => n + 1), STATUS_POLL_MS);
      } else if (followBuild && !reportAsked.current) {
        // The build is over: ask once more, with the post-deploy report.
        reportAsked.current = true;
        setRound((n) => n + 1);
      }
    });
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
    // `onStatus` may change identity per render; the rounds are what drive this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site.slug, round, followBuild]);

  /** «Νέα κατασκευή»: the published commit is built again, then the status is asked at once and followed. */
  const retry = async () => {
    setRetrying(true);
    setRetryError(null);
    setRetryNotice(null);
    const result = await rebuildRequest(site.slug);
    setRetrying(false);
    if (!result.ok) {
      setRetryError(result.message);
      return;
    }
    if (result.value.kind === "done") {
      setRetryNotice(result.value.warnings[0] ?? null);
      onRetried?.(result.value);
    }
    reportAsked.current = false;
    setFollowBuild(true);
    setRound((n) => n + 1);
  };

  // The card's «Νέα κατασκευή» opens the dialog to do it: once, when the dialog opens.
  const retried = useRef(false);
  useEffect(() => {
    if (!retryOnOpen || retried.current) return;
    retried.current = true;
    void retry();
    // `retry` is stable for the dialog's life: it is mounted per flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryOnOpen]);

  const clockLine = status ? buildingClockLine(status, now, status.liveSha === null) : null;
  const retryOffered = status !== null && canRetryBuild(status) && !retrying;
  const lines = status ? statusLines(status, { refreshing: readRetry === null }) : null;

  return (
    // A side sheet (plan 62 Phase 5): its buttons stay at the bottom, so the focus never goes with a replaced body.
    <Dialog
      open
      lightDismiss={!retrying}
      placement="side"
      title={menuTitle(PUBLISH_MENU_LABELS.status)}
      description={ui("Ο ιστότοπος «{name}» όπως τον βλέπουν τώρα το Cloudflare και το GitHub.", { name: site.displayName })}
      onClose={onClose}
      footer={
        <StatusDialogFooter
          readFailed={readRetry !== null}
          retryOffered={retryOffered}
          onAskAgain={askAgain}
          onRetry={() => void retry()}
          onClose={onClose}
        />
      }
    >
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <div>
        <StatusDialogBadge status={status} error={error} retrying={retrying} retryNotice={retryNotice} readRetry={readRetry} />
        <StatusDialogMessages error={error} readRetry={readRetry} now={now} retryError={retryError} retryNotice={retryNotice} clockLine={clockLine} />
        {status ? <StatusDialogDetails status={status} lines={lines} /> : null}
        <WordsLink />
      </div>
    </Dialog>
  );
}

/** The sheet's buttons: ask again (or try the read again), the new build when it is offered, and «Κλείσιμο». */
function StatusDialogFooter({
  readFailed,
  retryOffered,
  onAskAgain,
  onRetry,
  onClose,
}: {
  readFailed: boolean;
  retryOffered: boolean;
  onAskAgain: () => unknown;
  onRetry: () => unknown;
  onClose: () => unknown;
}) {
  return (
    <>
      <button type="button" className="admin-dialog-button" onClick={onAskAgain}>
        {readFailed ? ui(RETRY_READ_LABEL) : ui("Ανανέωση")}
      </button>
      {retryOffered ? (
        <button type="button" className="admin-dialog-button" onClick={onRetry}>
          {ui(RETRY_BUILD_LABEL)}
        </button>
      ) : null}
      <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose} {...{ [AUTOFOCUS]: "" }}>
        {ui(CLOSE)}
      </button>
    </>
  );
}

/** The one live region: the badge and what is under way, said once. */
function StatusDialogBadge({
  status,
  error,
  retrying,
  retryNotice,
  readRetry,
}: {
  status: StatusAnswer | null;
  error: string | null;
  retrying: boolean;
  retryNotice: string | null;
  readRetry: ReadRetry | null;
}) {
  return (
    // Only the badge is announced, and only when it changes: the lines below change at every 10-second check.
    <div role="status">
      {!status && !error ? <Working text={ui("Γίνεται έλεγχος…")} /> : null}
      {status ? <PublishBadgeChip badge={status.badge} /> : null}
      {retrying ? <p className="admin-dialog-text">{ui("Η κατασκευή ξεκινά ξανά…")}</p> : null}
      {retryNotice ? <p className="admin-dialog-text">{ui(retryNotice)}</p> : null}
      {/* Said once per failed read, with the seconds it was set to; the visible countdown below is not a live region. */}
      {readRetry ? <span className="cp-visually-hidden">{statusReadFailedLine(readRetry.seconds)}</span> : null}
    </div>
  );
}

/** The problems, the retry countdown, the retry's notice and the building clock. */
function StatusDialogMessages({
  error,
  readRetry,
  now,
  retryError,
  retryNotice,
  clockLine,
}: {
  error: string | null;
  readRetry: ReadRetry | null;
  now: number;
  retryError: string | null;
  retryNotice: string | null;
  clockLine: string | null;
}) {
  return (
    <>
      {/* A problem is a banner with its one action inside (E18): the settings when its sentence names them. */}
      {error ? (
        <Banner title={ui("Δεν έγινε: {title}", { title: menuTitle(PUBLISH_MENU_LABELS.status) })} action={<SettingsForMessages messages={[error]} />}>
          {ui(error)}
        </Banner>
      ) : null}
      {readRetry ? <p className="admin-dialog-text">{statusReadFailedLine(secondsLeft(readRetry, now))}</p> : null}
      {retryError ? (
        <Banner title={ui("Δεν έγινε: {title}", { title: ui(RETRY_BUILD_LABEL) })} action={<SettingsForMessages messages={[retryError]} />}>
          {ui(retryError)}
        </Banner>
      ) : null}
      {retryNotice ? <SettingsForMessages messages={[retryNotice]} alone /> : null}
      {clockLine ? <p className="admin-dialog-text">{clockLine}</p> : null}
    </>
  );
}

/** What the status says: the sentences, the technician's closed details and the post-deploy report. */
function StatusDialogDetails({ status, lines }: { status: StatusAnswer; lines: ReturnType<typeof statusLines> | null }) {
  return (
    <>
      <Sentences lines={lines?.lines ?? []} />
      {/* The commits and revisions are for a technician: closed, so the sentence above is what the Owner reads (UXF2-B5-B). */}
      <details className="cp-status-technical">
        <summary>{ui("Τεχνικά στοιχεία")}</summary>
        <Sentences lines={lines?.technical ?? []} />
      </details>
      {status.report && status.report.length > 0 ? (
        <>
          <p className="admin-dialog-label">{ui("Έλεγχος μετά τη δημοσίευση")}</p>
          <Sentences lines={status.report} />
        </>
      ) : null}
    </>
  );
}
