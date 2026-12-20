"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GreekDateLine, greekDateText } from "@/app/admin/greek-date-line";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { formatDate } from "@/lib/format";
import { ui, uiLanguage } from "@/lib/ui-text";
import {
  AUTO_RENEW_CHOICES,
  AUTO_RENEW_LABEL,
  autoRenewChoiceOf,
  autoRenewText,
  autoRenewValueOf,
  CHANGE_LABEL,
  CHECK_NOW_LABEL,
  CHECKED_SENTENCE,
  CHECKING_SENTENCE,
  daysSentence,
  DOMAINS_TITLE,
  EXPIRES_LABEL,
  NO_DATE_SENTENCE,
  sourceLine,
  stateBadge,
  type AutoRenewChoice,
} from "../lib/domain-copy";
import { daysLeft, expiryState } from "../lib/domain-rules";
import { checkDomainsRequest, fetchDomains, typeExpiryRequest, type DomainRow } from "./domain-api";

/** The row being changed and what is typed so far. */
interface Draft {
  readonly domain: string;
  readonly expires: string;
  readonly autoRenew: AutoRenewChoice;
}

/** What `loadDomainRows` asks the server; the section passes the real requests, a test passes fakes. */
export interface DomainsApi {
  readonly fetch: typeof fetchDomains;
  readonly check: typeof checkDomainsRequest;
}

/**
 * Read the rows, then ask the server to check the stale ones (only the domain names go out) and show those answers.
 * Nothing is shown once `isAlive()` is false: an answer for a load that a later load replaced must not overwrite it.
 */
export async function loadDomainRows(
  api: DomainsApi,
  isAlive: () => boolean,
  show: { rows: (rows: readonly DomainRow[]) => void; problem: (message: string) => void },
): Promise<void> {
  const first = await api.fetch();
  if (!isAlive()) return;
  if (!first.ok) return show.problem(first.message);
  show.rows(first.value);
  if (!first.value.some((row) => row.needsCheck)) return;
  const checked = await api.check(true);
  if (isAlive() && checked.ok) show.rows(checked.value);
}

/** Starts a load of the rows; the returned function drops its answers (the effect's cleanup). */
function watchDomainRows(setRows: (rows: readonly DomainRow[]) => void, setProblem: (problem: string | null) => void): () => void {
  let alive = true;
  void loadDomainRows({ fetch: fetchDomains, check: checkDomainsRequest }, () => alive, {
    // A load that worked clears the error an earlier one left.
    rows: (next) => {
      setRows(next);
      setProblem(null);
    },
    problem: (message) => setProblem(ui(message)),
  });
  return () => {
    alive = false;
  };
}

/**
 * «Τομείς» (plan 66, D66-5): one row per connected domain with its expiry date, the days left, the auto-renew
 * choice, where the date came from and a state (ok / notice / warning / danger) that turns louder at 60, 30 and 7
 * days. The rows load after the page is drawn; a domain not checked for a week is asked about once, by the server
 * (public RDAP, only the domain name goes out), while the page stays usable. Nothing is drawn without a domain.
 * `version` is bumped by the dashboard whenever it reads its lists again (a domain connected, a site trashed): the rows
 * are read again with it (CP2-02).
 */
export function DomainsSection({ now, version = 0 }: { now: number; version?: number }) {
  const headingId = useId();
  const [rows, setRows] = useState<readonly DomainRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The domain whose «Αλλαγή» takes the focus back once its form has closed (CP2-03). */
  const focusAfterForm = useRef<string | null>(null);

  useEffect(() => watchDomainRows(setRows, setProblem), [version]);

  // The form unmounts on «Αποθήκευση» and «Άκυρο», and the focus with it: it goes to that row's «Αλλαγή».
  useEffect(() => {
    const domain = focusAfterForm.current;
    if (draft !== null || !domain) return;
    focusAfterForm.current = null;
    document.querySelector<HTMLElement>(`[data-change-domain="${CSS.escape(domain)}"]`)?.focus();
  }, [draft, rows]);

  async function checkNow() {
    setBusy(true);
    setProblem(null);
    setStatus(ui(CHECKING_SENTENCE));
    const result = await checkDomainsRequest(false);
    setBusy(false);
    if (!result.ok) {
      setStatus(null);
      return setProblem(ui(result.message));
    }
    setRows(result.value);
    setStatus(ui(CHECKED_SENTENCE));
  }

  async function saveDraft() {
    if (!draft) return;
    setProblem(null);
    const result = await typeExpiryRequest(draft.domain, draft.expires, autoRenewValueOf(draft.autoRenew));
    if (!result.ok) return setProblem(ui(result.message));
    setRows(result.value);
    focusAfterForm.current = draft.domain;
    setDraft(null);
    setStatus(null);
  }

  const cancelDraft = () => {
    focusAfterForm.current = draft?.domain ?? null;
    setDraft(null);
  };

  const startDraft = (row: DomainRow) =>
    setDraft({ domain: row.domain, expires: row.record?.expires ?? "", autoRenew: autoRenewChoiceOf(row.record?.autoRenew ?? null) });

  if (!rows || rows.length === 0) return problem ? <p role="alert" className="cp-notice cp-notice-error">{problem}</p> : null;
  return (
    <DomainsPanel
      headingId={headingId}
      rows={rows}
      now={now}
      busy={busy}
      status={status}
      problem={problem}
      draft={draft}
      onCheck={() => void checkNow()}
      onStartDraft={startDraft}
      onDraftChange={setDraft}
      onSave={() => void saveDraft()}
      onCancel={cancelDraft}
    />
  );
}

/** A click handler that does nothing while `busy` (the button stays focusable, so it is not `disabled`). */
export const unlessBusy = (busy: boolean, action: () => void) => () => {
  if (!busy) action();
};

interface DomainsPanelProps {
  readonly headingId: string;
  readonly rows: readonly DomainRow[];
  readonly now: number;
  readonly busy: boolean;
  readonly status: string | null;
  readonly problem: string | null;
  readonly draft: Draft | null;
  readonly onCheck: () => void;
  readonly onStartDraft: (row: DomainRow) => void;
  readonly onDraftChange: (draft: Draft) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}

/** The drawn «Τομείς»: no state of its own, so a test draws it in any state. */
export function DomainsPanel({ headingId, rows, now, busy, status, problem, draft, onCheck, onStartDraft, onDraftChange, onSave, onCancel }: DomainsPanelProps) {
  return (
    <section className="cp-domains" aria-labelledby={headingId}>
      <div className="cp-domains-head">
        <h2 id={headingId}>{ui(DOMAINS_TITLE)}</h2>
        <button
          type="button"
          className="cp-button cp-button-small"
          // aria-disabled, not disabled: the focus stays on the button while the check runs (CP2-03).
          aria-disabled={busy || undefined}
          onClick={unlessBusy(busy, onCheck)}
        >
          {ui(CHECK_NOW_LABEL)}
        </button>
      </div>
      <p role="status" className="cp-muted">
        {status}
      </p>
      {problem ? (
        <p role="alert" className="cp-notice cp-notice-error">
          {problem}
        </p>
      ) : null}
      <ul>
        {rows.map((row) => {
          const days = daysLeft(row.record?.expires ?? null, now);
          const state = expiryState(days);
          const badge = stateBadge(state, days);
          const source = sourceLine(row.record, row.lastCheck === "failed");
          return (
            <li key={row.domain} className={`cp-domain cp-domain-${state}`}>
              <div className="cp-domain-main">
                <strong>{row.domain}</strong>
                <span className="cp-muted">{row.siteName}</span>
                {badge ? <span className={`cp-domain-badge cp-domain-badge-${state}`}>{badge}</span> : null}
              </div>
              {days === null ? (
                <p className="cp-domain-line">{ui(NO_DATE_SENTENCE)}</p>
              ) : (
                <p className="cp-domain-line">
                  {ui(EXPIRES_LABEL)}: {formatDate(row.record?.expires, uiLanguage())} · {daysSentence(days)}
                </p>
              )}
              <p className="cp-domain-line cp-muted">
                {ui(AUTO_RENEW_LABEL)}: {autoRenewText(row.record?.autoRenew ?? null)}
                {source ? ` · ${source}` : ""}
              </p>
              {draft?.domain === row.domain ? (
                <DraftForm draft={draft} onChange={onDraftChange} onSave={onSave} onCancel={onCancel} />
              ) : (
                <button
                  type="button"
                  className="cp-button cp-button-small"
                  data-change-domain={row.domain}
                  aria-label={`${ui(CHANGE_LABEL)} ${row.domain}`}
                  onClick={() => onStartDraft(row)}
                >
                  {ui(CHANGE_LABEL)}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DraftForm({ draft, onChange, onSave, onCancel }: { draft: Draft; onChange: (draft: Draft) => void; onSave: () => void; onCancel: () => void }) {
  const dateId = useId();
  const expiresText = greekDateText(draft.expires);
  const renewId = useId();
  return (
    <form
      className="cp-domain-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <RequiredLegend />
      <label htmlFor={dateId}>
        {ui(EXPIRES_LABEL)}
        <RequiredMark />
      </label>
      {/* The form opens in place of the «Αλλαγή» that was pressed, which took the focus with it: the next key belongs here (CP2-03). */}
      <input id={dateId} type="date" lang="el" className={fieldSizeClass("", "date")} required autoFocus value={draft.expires} aria-describedby={expiresText !== null ? `${dateId}-date` : undefined} onChange={(event) => onChange({ ...draft, expires: event.target.value })} />
      <GreekDateLine id={`${dateId}-date`} text={expiresText} />
      <label htmlFor={renewId}>{ui(AUTO_RENEW_LABEL)}</label>
      <select id={renewId} className={fieldSizeClass("", "select")} value={draft.autoRenew} onChange={(event) => onChange({ ...draft, autoRenew: event.target.value as AutoRenewChoice })}>
        {AUTO_RENEW_CHOICES.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {ui(choice.label)}
          </option>
        ))}
      </select>
      <button type="submit" className="cp-button cp-button-small cp-button-primary">
        {ui("Αποθήκευση")}
      </button>
      <button type="button" className="cp-button cp-button-small" onClick={onCancel}>
        {ui("Άκυρο")}
      </button>
    </form>
  );
}
