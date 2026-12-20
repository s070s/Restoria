"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ui } from "@/lib/ui-text";
import { clientFlowProgress, FLOW_PROGRESS_SENTENCE } from "../lib/handover-workflows";
import {
  BOARD_CHECK_AGAIN,
  BOARD_CHECKING,
  BOARD_FEWER_LABEL,
  BOARD_LOAD_FAILED,
  BOARD_OPEN_GUIDE,
  BOARD_RETRY_LABEL,
  BOARD_RETRYING_LABEL,
  BOARD_TITLE,
  boardAllLabel,
  boardRowLine,
  boardSummary,
  dnsCheckSentence,
  type BoardPage,
  type DnsCheck,
} from "../lib/onboarding-board";
import { checkDnsRequest, fetchBoard } from "./onboarding-board-api";
import { fetchWorkflows, type WorkflowListEntry } from "./workflows-api";

/**
 * The board's problem line; a failed read also offers «Δοκιμή ξανά» (`onRetry`), a failed DNS check does not. While that
 * read runs (`retrying`) the button reads «Γίνεται…» and ignores clicks, `aria-disabled` rather than disabled so it keeps focus.
 */
export function BoardLoadProblem({ problem, onRetry, retrying = false }: { problem: string; onRetry?: () => void; retrying?: boolean }) {
  return (
    <div role="alert" className="cp-notice cp-notice-error">
      <p>{problem}</p>
      {onRetry ? (
        <button
          type="button"
          className="cp-button cp-button-small"
          aria-disabled={retrying || undefined}
          onClick={() => {
            if (!retrying) onRetry();
          }}
        >
          {ui(retrying ? BOARD_RETRYING_LABEL : BOARD_RETRY_LABEL)}
        </button>
      ) : null}
    </div>
  );
}

function OnboardingBoardSectionHeader({ headingId, anyWaitingForDns, busy, onCheckAgain }: { headingId: string; anyWaitingForDns: boolean; busy: boolean; onCheckAgain: () => unknown }) {
  return (
    <div className="cp-board-head">
      <h2 id={headingId}>{ui(BOARD_TITLE)}</h2>
      {anyWaitingForDns ? (
        <button
          type="button"
          className="cp-button cp-button-small"
          // aria-disabled, not disabled: the focus stays on the button while the check runs.
          aria-disabled={busy || undefined}
          onClick={onCheckAgain}
        >
          {ui(BOARD_CHECK_AGAIN)}
        </button>
      ) : null}
    </div>
  );
}

function OnboardingBoardSectionRows({
  rows,
  checks,
  flows,
  onOpenGuide,
}: {
  rows: BoardPage["rows"];
  checks: Readonly<Record<string, DnsCheck>>;
  flows: readonly WorkflowListEntry[];
  onOpenGuide: (slug: string) => unknown;
}) {
  return (
    <ul>
      {rows.map((row) => {
        const progress = row.clientId ? clientFlowProgress(flows, row.clientId) : null;
        return (
          <li key={row.slug} className="cp-board-row" data-board-slug={row.slug} data-board-step={row.stepId} data-board-holder={row.holder}>
            <strong>{row.name}</strong>
            <span>{boardRowLine(row)}</span>
            {progress ? <span className="cp-board-flows">{ui(FLOW_PROGRESS_SENTENCE, { done: progress.done, total: progress.total })}</span> : null}
            {row.dnsDomain && checks[row.slug] ? <span className="cp-board-dns">{dnsCheckSentence(checks[row.slug])}</span> : null}
            <button type="button" className="cp-button cp-button-small" aria-label={`${ui(BOARD_OPEN_GUIDE)}: ${row.name}`} onClick={() => onOpenGuide(row.slug)}>
              {ui(BOARD_OPEN_GUIDE)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function OnboardingBoardSectionMore({ showAll, total, onToggle }: { showAll: boolean; total: number; onToggle: () => unknown }) {
  return (
    <div className="cp-board-more">
      <button type="button" className="cp-button cp-button-small" aria-expanded={showAll} onClick={onToggle}>
        {showAll ? ui(BOARD_FEWER_LABEL) : boardAllLabel(total)}
      </button>
    </div>
  );
}

/**
 * «Πίνακας παράδοσης» (RS-ONBOARD-07): one row per client still in onboarding — his first open guide step, who holds it
 * and since when it waits (one line, `boardRowLine`), the longest wait first — and one read-only «Έλεγχος ξανά» for every site with a planned
 * domain that is not connected yet (public DNS, GET only; running a plan stays per site). A row opens that site's guide. The first rows
 * come with the page (`initialBoard`, read on the server, so nothing arrives after the paint); at most `BOARD_ROW_LIMIT` are drawn, and
 * «Όλα ({n})» reads every row. Nothing is drawn while no client is in onboarding. `version` is bumped by the dashboard whenever it
 * reads its lists again (a site created, a guide closed): the rows are read again with it.
 */
export function OnboardingBoardSection({ version = 0, onOpenGuide, initialBoard }: { version?: number; onOpenGuide: (slug: string) => void; initialBoard?: BoardPage | null }) {
  const headingId = useId();
  const [board, setBoard] = useState<BoardPage | null>(initialBoard ?? null);
  const [showAll, setShowAll] = useState(false);
  /** The page brought the first rows: the first read after the paint would only repeat them. */
  const firstRead = useRef(Boolean(initialBoard));
  const [checks, setChecks] = useState<Readonly<Record<string, DnsCheck>>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Whether the problem is a failed read of the rows (it offers «Δοκιμή ξανά»), and how many times that was tried again. */
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  /** The workflow list, for «Ροές: N/M» of each client; a failed read draws nothing. */
  const [flows, setFlows] = useState<readonly WorkflowListEntry[]>([]);
  const anyClientRecord = board?.rows.some((row) => Boolean(row.clientId)) ?? false;

  useEffect(() => {
    if (!anyClientRecord) return;
    let alive = true;
    void fetchWorkflows().then((result) => {
      if (alive && result.ok) setFlows(result.value);
    });
    return () => {
      alive = false;
    };
  }, [anyClientRecord, version]);

  useEffect(() => {
    if (firstRead.current && !showAll) {
      firstRead.current = false;
      return;
    }
    firstRead.current = false;
    let alive = true;
    void fetchBoard(showAll).then((result) => {
      if (!alive) return;
      setRetrying(false);
      if (!result.ok) {
        setLoadFailed(true);
        return setProblem(ui(BOARD_LOAD_FAILED));
      }
      setBoard(result.value);
      // An answer belongs to the rows it was read for: a new list starts without one.
      setChecks({});
      setLoadFailed(false);
      setProblem(null);
    });
    return () => {
      alive = false;
    };
  }, [version, showAll, attempt]);

  async function checkAgain() {
    if (busy) return;
    setBusy(true);
    setLoadFailed(false);
    setProblem(null);
    const result = await checkDnsRequest();
    setBusy(false);
    if (!result.ok) return setProblem(ui(result.message));
    setChecks(result.value);
  }

  function retryRead() {
    setRetrying(true);
    setAttempt((count) => count + 1);
  }

  const problemLine = problem ? <BoardLoadProblem problem={problem} onRetry={loadFailed ? retryRead : undefined} retrying={retrying} /> : null;
  if (!board || board.total === 0) return problemLine;
  const { rows, total, anyWaitingForDns } = board;
  const hasMore = total > rows.length || showAll;
  return (
    <section className="cp-board" aria-labelledby={headingId} data-onboarding-board="">
      <OnboardingBoardSectionHeader headingId={headingId} anyWaitingForDns={anyWaitingForDns} busy={busy} onCheckAgain={() => void checkAgain()} />
      <p role="status" className="cp-muted">
        {busy ? ui(BOARD_CHECKING) : boardSummary(total)}
      </p>
      {problemLine}
      <OnboardingBoardSectionRows rows={rows} checks={checks} flows={flows} onOpenGuide={onOpenGuide} />
      {hasMore ? <OnboardingBoardSectionMore showAll={showAll} total={total} onToggle={() => setShowAll(!showAll)} /> : null}
    </section>
  );
}
