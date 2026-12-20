"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { Dialog } from "@/app/admin/dialogs";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { localDateString } from "@/lib/editor-values";
import { ui } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { sortClients, type ClientSort } from "../lib/client-list-order";
import { clientMatches, type Client, type ClientNextStep, type ClientStatus } from "../lib/client-rules";
import { CLIENTS_PAGE_PATH, clientsNoticeLink, clientsScreenParts, LEAVE_MESSAGE, LEAVE_TITLE } from "../lib/clients-copy";
import {
  answerIfLatest,
  clientsAfterSave,
  closePanelAfterCleanup,
  closePanelAfterDelete,
  createRequestGate,
  panelAfterSave,
  patchDetail,
  type DetailPatch,
} from "../lib/client-selection";
import { armBackGuard, watchBack } from "../lib/back-guard";
import { CONTENT_ID } from "../lib/dashboard-copy";
import { SkipLink } from "./skip-link";
import {
  ClientsScreenEmptyBlock,
  ClientsScreenFilters,
  ClientsScreenHeader,
  ClientsScreenLeaveActions,
  ClientsScreenList,
  ClientsScreenNotice,
  ClientsScreenPanel,
} from "./clients-screen-parts";
import { createLeaveQuestion, type PendingLeave } from "../lib/leave-question";
import type { PublishOverview } from "../lib/publish-copy";
import { clientRequest, type ClientPageData } from "./client-api";
import type { CleanupNotice } from "./client-cleanup";
import type { SiteChoice } from "./client-panel";
import { MailSettingsPanel } from "./mail-settings-panel";
import { DASHBOARD_STYLES } from "./dashboard-styles";

/**
 * «Πελάτες» (plan 39 task 6): the list (search, a status filter) beside the chosen client's panel (`client-panel.tsx`).
 * On a phone the panel comes under the list, and choosing a client moves the focus to it.
 */

type Selection = number | "new" | null;

export function ClientsScreen({
  initialClients,
  sites,
  initialOverview,
  openClientId = null,
  noticeCode = null,
}: {
  initialClients: Client[];
  /** The dashboard's sites, for the «Ιστότοπος» dropdown. */
  sites: SiteChoice[];
  /** Each site's publishing facts, read from disk with the page. */
  initialOverview: PublishOverview;
  /** The client the page opens on (`?client=`), `null` for none. */
  openClientId?: number | null;
  /** The code of a notice the page was sent here to show (the old intake address, UXF-11): worded here, when drawn, in the interface language of the moment. */
  noticeCode?: string | null;
}) {
  // The page is outside the editor frame: it draws again when the interface language switches.
  useUiLanguage();
  const searchId = useId();
  const statusId = useId();
  const sortId = useId();
  const newHintId = useId();
  const router = useRouter();
  const [clients, setClients] = useState(initialClients);
  const [selected, setSelected] = useState<Selection>(null);
  const [detail, setDetail] = useState<ClientPageData | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [mailSettingsOpen, setMailSettingsOpen] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<CleanupNotice | null>(null);
  // Kept in state: the address loses `?notice=` after the first draw, and the notice stays until the page is left.
  const [movedNoticeCode] = useState(noticeCode);
  useEffect(() => {
    // A reload must not show the notice again.
    if (movedNoticeCode) router.replace(CLIENTS_PAGE_PATH);
  }, [movedNoticeCode, router]);
  const movedNoticeLink = clientsNoticeLink(movedNoticeCode);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ClientStatus | "all">("all");
  const deferredQuery = useDeferredValue(query);
  const today = localDateString(new Date());
  const [sort, setSort] = useState<ClientSort>("recent");
  const shown = useMemo(
    () => sortClients(clients.filter((client) => clientMatches(client, deferredQuery, status)), sort),
    [clients, deferredQuery, status, sort],
  );
  /** The open client's form has changes that are not saved: leaving asks first (UXF-03). */
  const [dirty, setDirty] = useState(false);
  /** What the open question («Αποθήκευση αλλαγών του πελάτη;») does once the changes are saved or discarded. */
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const [savingLeave, setSavingLeave] = useState(false);
  /** The question's own state: the answers read it, so a late save answer cannot act on a question that moved on. */
  const [leaveQuestion] = useState(createLeaveQuestion);
  const saveOpenClient = useRef<(() => Promise<boolean>) | null>(null);
  const panel = useRef<HTMLElement>(null);
  const mailSettingsButton = useRef<HTMLButtonElement>(null);
  /** The panel's identity: kept when a new client's first save gives him his id, so the panel is not drawn anew. */
  const [panelKey, setPanelKey] = useState("");
  const newPanels = useRef(0);
  /** The latest choice wins: an answer for an earlier one is dropped (CP-SITES-02), whatever order they arrive in. */
  const [requests] = useState(createRequestGate);
  /** The ticket of the choice that opened the panel: a save or delete answer of an earlier panel only updates the list. */
  const [panelTicket, setPanelTicket] = useState(0);
  /** Moves the focus to the panel once the chosen client is drawn there. */
  const focusPanel = useRef(false);
  /** Moves the focus to the empty block's «Νέα καρτέλα πελάτη» once the last client's delete has drawn it. */
  const focusEmptyBlock = useRef(false);
  const emptyBlockButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!focusPanel.current) return;
    const heading = panel.current?.querySelector<HTMLElement>("h2");
    if (!heading) return;
    focusPanel.current = false;
    heading.focus();
  }, [detail, selected]);

  // Arriving with `?client=<id>` (from the handover guide): that client's panel opens at once.
  useEffect(() => {
    if (openClientId === null) return;
    let current = true;
    const ticket = requests.begin();
    void answerIfLatest(requests, ticket, clientRequest(openClientId)).then((answer) => {
      if (!current || !answer.current) return;
      const result = answer.value;
      if (!result.ok) return setProblem(result.message);
      setSelected(openClientId);
      setPanelKey(`client-${openClientId}`);
      setPanelTicket(ticket);
      focusPanel.current = true;
      setDetail(result.value);
    });
    return () => {
      current = false;
    };
  }, [openClientId, requests]);

  // Closing the tab or reloading with unsaved changes: the browser asks.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // The browser's Back button: a history entry of ours takes the press, and the question comes first.
  useEffect(() => {
    if (!dirty) return;
    return watchBack(window, () => setPendingLeave(leaveQuestion.ask(() => router.back())));
  }, [dirty, router, leaveQuestion]);
  // Armed again after «Άκυρο» (the Back press used the entry up); not while the question is open.
  useEffect(() => {
    if (dirty && pendingLeave === null) armBackGuard(window);
  }, [dirty, pendingLeave]);

  /** Runs `go` now, or after the Owner answers the save question when the open client has unsaved changes. */
  function leaveOpenClient(go: () => void) {
    if (!dirty) return go();
    setPendingLeave(leaveQuestion.ask(go));
  }

  /** A link out of the page (a plain click only): same question first. */
  function guardedLink(event: MouseEvent<HTMLAnchorElement>, path: string) {
    const plainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0;
    if (!dirty || !plainClick) return;
    event.preventDefault();
    leaveOpenClient(() => router.push(path));
  }

  async function answerSave() {
    if (!leaveQuestion.current() || leaveQuestion.saving()) return;
    setSavingLeave(true);
    const go = await leaveQuestion.save(async () => (await saveOpenClient.current?.()) === true);
    setSavingLeave(false);
    // Only when this question is still the open one: `go` is null after a later answer closed or replaced it.
    setPendingLeave(leaveQuestion.current());
    go?.();
  }

  function answerDiscard() {
    const go = leaveQuestion.discard();
    if (!go) return;
    setPendingLeave(null);
    setDirty(false);
    go();
  }

  /** «Άκυρο» and Esc: nothing while the save of the question runs. */
  function answerCancel() {
    if (!leaveQuestion.cancel()) return;
    setPendingLeave(null);
  }

  async function open(id: number) {
    setProblem(null);
    setSelected(id);
    setDetail(null);
    setPanelKey(`client-${id}`);
    const ticket = requests.begin();
    setPanelTicket(ticket);
    const answer = await answerIfLatest(requests, ticket, clientRequest(id));
    if (!answer.current) return;
    const result = answer.value;
    if (!result.ok) return setProblem(result.message);
    focusPanel.current = true;
    setDetail(result.value);
  }

  function startNew() {
    setPanelTicket(requests.begin());
    setProblem(null);
    focusPanel.current = true;
    setSelected("new");
    setDetail(null);
    newPanels.current += 1;
    setPanelKey(`new-${newPanels.current}`);
  }

  function closeMailSettings() {
    setMailSettingsOpen(false);
    mailSettingsButton.current?.focus();
  }

  /**
   * A save answered the client as stored: his row moves to the top of the list. The panel takes the answer only while it
   * is still the one that sent the save (`ticket`): another client chosen meanwhile keeps his own detail.
   */
  function saved(next: ClientPageData, ticket: number) {
    // The answer's client carries his «next step» as the list reads it (UXF2-B12-A), the board's step while he is in onboarding.
    setClients((current) => clientsAfterSave(current, next.client));
    const panel = panelAfterSave(requests, ticket, next);
    if (!panel) return;
    setDetail(panel.detail);
    setSelected(panel.selected);
  }

  /** «Διαγραφή» removed the client: his row leaves the list, and the panel is empty again when it still showed him (`ticket`). */
  function deleted(clientId: number, ticket: number) {
    setClients((current) => current.filter((client) => client.id !== clientId));
    if (!closePanelAfterDelete(requests, ticket)) return;
    // The last one: the empty block replaces the panel and its «Διαγραφή», so the focus goes to the block's button.
    focusEmptyBlock.current = clients.every((client) => client.id === clientId);
    setSelected(null);
    setDetail(null);
  }

  /** «Εκκαθάριση…» deleted these clients: their rows leave the list, and the panel too when it showed one of them. */
  function cleanedUp(ids: number[]) {
    const gone = new Set(ids);
    setClients((current) => current.filter((client) => !gone.has(client.id)));
    if (closePanelAfterCleanup(requests, selected, ids)) {
      setSelected(null);
      setDetail(null);
    }
  }

  /**
   * A task, a sample or an email changed client `clientId`: his row keeps its place, with the new facts. The panel takes
   * the change only while it still shows that client, and onto the detail as it is now (CP-SITES-09).
   */
  function changed(clientId: number, patch: DetailPatch, nextStep?: ClientNextStep | null) {
    setDetail((current) => patchDetail(current, clientId, patch));
    // The row's «next step» changes only with one the server sent (a tasks answer, or a client read with it): a tick shown
    // at once keeps the row as it was until the stored answer comes (UXF2-B12-A).
    setClients((current) =>
      current.map((client) => {
        if (client.id !== clientId) return client;
        const record = patch.client ?? client;
        const sent = nextStep !== undefined ? nextStep : patch.client?.nextStep;
        return { ...record, nextStep: sent !== undefined ? sent : client.nextStep };
      }),
    );
  }

  const parts = clientsScreenParts(clients.length, selected !== null);
  useEffect(() => {
    if (!parts.emptyBlock || !focusEmptyBlock.current) return;
    focusEmptyBlock.current = false;
    emptyBlockButton.current?.focus();
  }, [parts.emptyBlock]);

  return (
    // A div, not the main: the header is the page's banner, the toolbar a nav, and only what follows is the main (UXF-26).
    <div className="cp-dashboard cp-clients">
      <SkipLink />
      <style href="cp-dashboard" precedence="default">
        {DASHBOARD_STYLES}
      </style>
      <style href="cp-clients" precedence="default">
        {CLIENTS_STYLES}
      </style>
      <ClientsScreenHeader
        newHintId={newHintId}
        parts={parts}
        mailSettingsButton={mailSettingsButton}
        mailSettingsOpen={mailSettingsOpen}
        guardedLink={guardedLink}
        onNew={() => leaveOpenClient(startNew)}
        onToggleMailSettings={() => setMailSettingsOpen(!mailSettingsOpen)}
        onCleanedUp={cleanedUp}
        onNotice={setCleanupNotice}
      />
      <main id={CONTENT_ID} tabIndex={-1}>
        <ClientsScreenNotice cleanupNotice={cleanupNotice} movedNoticeCode={movedNoticeCode} movedNoticeLink={movedNoticeLink} guardedLink={guardedLink} />
        {mailSettingsOpen ? <MailSettingsPanel onClose={closeMailSettings} /> : null}

        {parts.filters ? (
          <ClientsScreenFilters
            searchId={searchId}
            statusId={statusId}
            sortId={sortId}
            query={query}
            status={status}
            sort={sort}
            shownCount={shown.length}
            clientCount={clients.length}
            onQuery={setQuery}
            onStatus={setStatus}
            onSort={setSort}
          />
        ) : null}
        <div role="alert">{problem ? <p className="cp-notice cp-notice-error">{ui(problem)}</p> : null}</div>

        {parts.emptyBlock ? (
          <ClientsScreenEmptyBlock emptyBlockButton={emptyBlockButton} onNew={startNew} />
        ) : (
          <div className="cp-clients-layout">
            {parts.list ? (
              <ClientsScreenList
                shown={shown}
                selected={selected}
                sites={sites}
                today={today}
                deferredQuery={deferredQuery}
                onOpen={(id) => leaveOpenClient(() => void open(id))}
                setQuery={setQuery}
                setStatus={setStatus}
              />
            ) : null}
            <ClientsScreenPanel
              panelRef={panel}
              selected={selected}
              detail={detail}
              panelKey={panelKey}
              sites={sites}
              overview={initialOverview}
              saveRef={saveOpenClient}
              onSaved={(next) => saved(next, panelTicket)}
              onChanged={changed}
              onDeleted={(clientId) => deleted(clientId, panelTicket)}
              onDirtyChange={setDirty}
            />
          </div>
        )}
      </main>
      <Dialog open={pendingLeave !== null} lightDismiss={false} title={ui(LEAVE_TITLE)} description={ui(LEAVE_MESSAGE)} onClose={answerCancel}>
        <ClientsScreenLeaveActions saving={savingLeave} onCancel={answerCancel} onDiscard={answerDiscard} onSave={() => void answerSave()} />
      </Dialog>
    </div>
  );
}

const CLIENTS_STYLES = `
.cp-clients-hint { font-weight: 400; font-size: var(--rs-text-sm); color: ${P.muted}; }
/* Top-aligned, so the search box's hint does not push «Κατάσταση» down; on a phone it fills the width like search. */
.cp-clients .cp-filter { align-items: flex-start; }
.cp-clients-status-filter { flex: 1 1 14rem; }
/* «Διαγραφή» of a client leaves the save row's start for its end, away from «Αποθήκευση» (B1-21). */
.cp-clients-delete { margin-inline-start: auto; }
/* A fact the linked site answers: text, not an input-looking box (UXF-03). */
.cp-clients-locked { margin: 0; }
.cp-clients-locked dt { font-weight: 600; }
.cp-clients-locked dd { margin: 0; overflow-wrap: anywhere; }
.cp-clients-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--rs-space-4); align-items: start; }
@media (min-width: 900px) { .cp-clients-layout { grid-template-columns: minmax(16rem, 22rem) minmax(0, 1fr); } .cp-clients-layout > :only-child { grid-column: 1 / -1; width: 100%; max-width: 48rem; } }
.cp-clients-list ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--rs-space-2); }
.cp-clients-row { display: flex; flex-direction: column; align-items: flex-start; gap: 0.15rem; width: 100%; box-sizing: border-box; min-height: 44px; padding: 0.6rem 0.8rem; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); background: ${P.surface}; color: ${P.ink}; font: inherit; text-align: left; cursor: pointer; }
.cp-clients-row:hover { border-color: ${P.border}; background: ${P.surfaceAlt}; }
.cp-clients-row[aria-current="true"] { border-color: ${P.accent}; background: ${P.accentBg}; }
.cp-clients-row:focus-visible, .cp-clients :is(select, textarea, h2):focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
.cp-clients-name { font-weight: 600; overflow-wrap: anywhere; }
.cp-clients-meta { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2); font-size: var(--rs-text-sm); color: ${P.muted}; }
.cp-clients-status { padding: 0.05rem 0.5rem; border-radius: var(--rs-radius-pill); background: ${P.surfaceAlt}; color: ${P.ink}; font-weight: 600; }
.cp-clients-status-client { background: ${P.accentBg}; }
.cp-clients-status-handedOver { background: ${P.accentBg}; color: ${P.ok}; }
.cp-clients-status-offer { background: ${P.warnBg}; color: ${P.warnInk}; }
.cp-clients-status-lost { background: ${P.dangerBg}; color: ${P.danger}; }
.cp-clients-panel { min-width: 0; padding: var(--rs-space-4); border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); background: ${P.surface}; box-shadow: var(--rs-shadow-1); }
.cp-clients-panel h2 { margin: 0 0 var(--rs-space-3); font-size: var(--rs-text-lg); overflow-wrap: anywhere; }
.cp-clients-panel h3 { margin: var(--rs-space-5) 0 var(--rs-space-1); font-size: var(--rs-text-md); }
.cp-clients-panel h4 { margin: var(--rs-space-4) 0 var(--rs-space-1); font-size: var(--rs-text-base); }
.cp-clients-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--rs-space-3); }
@media (min-width: 640px) { .cp-clients-form { grid-template-columns: repeat(2, minmax(0, 1fr)); } .cp-clients-wide { grid-column: 1 / -1; } }
.cp-clients-field { display: flex; flex-direction: column; gap: var(--rs-space-1); min-width: 0; font-size: var(--rs-text-md); }
.cp-clients-field label { font-weight: 600; }
.cp-clients-advanced { min-width: 0; padding: var(--rs-space-2) var(--rs-space-3); border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); }
.cp-clients-advanced summary { cursor: pointer; font-weight: 600; }
.cp-clients-advanced[open] summary { margin-bottom: var(--rs-space-3); }
.cp-clients-field textarea { min-height: 6rem; }
.cp-clients-error { margin: 0; color: ${P.danger}; font-size: var(--rs-text-md); }
.cp-clients-tasks { list-style: none; margin: var(--rs-space-2) 0; padding: 0; display: grid; gap: var(--rs-space-1); }
.cp-clients-tasks li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2); min-height: 40px; padding: 0.25rem 0.5rem; border-radius: var(--rs-radius-sm); background: ${P.surfaceAlt}; }
.cp-clients-tasks label { display: flex; align-items: center; gap: var(--rs-space-2); flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; cursor: pointer; }
.cp-clients-tasks input[type="checkbox"] { width: 1.15rem; height: 1.15rem; flex: none; }
.cp-clients-done { text-decoration: line-through; color: ${P.muted}; }
.cp-clients-due { font-size: var(--rs-text-sm); color: ${P.muted}; }
.cp-clients-add { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--rs-space-2); }
.cp-clients-add .cp-clients-field { flex: 1 1 12rem; }
.cp-clients-row-hint { margin: var(--rs-space-1) 0 0; }
.cp-clients-check { display: inline-flex; align-items: center; gap: var(--rs-space-2); min-height: 40px; cursor: pointer; }
.cp-clients-files { list-style: none; margin: var(--rs-space-2) 0; padding: 0; display: grid; gap: var(--rs-space-2); }
.cp-clients-files li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rs-space-2); }
.cp-clients-shot { display: block; max-width: 100%; height: auto; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-sm); }
/* The publish badge is a paragraph: as wide as its words, never the panel's whole width. */
.cp-clients-panel .cp-publish-badge { width: fit-content; max-width: 100%; }
/* «Πίσω στους ιστότοπούς μου»: a 24 px target at least (WCAG 2.5.8). */
.cp-clients-back { display: inline-flex; align-items: center; min-height: 24px; }
.cp-clients-facts { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: var(--rs-space-1) var(--rs-space-3); margin: var(--rs-space-2) 0; font-size: var(--rs-text-md); }
.cp-clients-facts dt { font-weight: 600; }
.cp-clients-facts dd { margin: 0; overflow-wrap: anywhere; }
.cp-clients-fact { display: contents; }
.cp-clients-log { list-style: none; margin: var(--rs-space-2) 0 0; padding: 0; display: grid; gap: var(--rs-space-1); font-size: var(--rs-text-md); }
.cp-clients-log li { overflow-wrap: anywhere; }
.cp-clients-mail { margin: 0 0 var(--rs-space-4); }
.cp-cleanup-notice { flex-direction: column; align-items: flex-start; }
.cp-cleanup-notice p { margin: 0; overflow-wrap: anywhere; }
.cp-cleanup-list { max-height: 40vh; overflow-y: auto; margin: 0 0 var(--rs-space-3); padding-left: 1.2rem; overflow-wrap: anywhere; }
.cp-clients-mail-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--rs-space-2); }
`;
