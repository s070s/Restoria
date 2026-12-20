"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent, RefObject } from "react";
import { AUTOFOCUS } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ThemeSwitch } from "@/app/admin/ui-kit";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { UiLanguageSwitch } from "@/app/admin/ui-language-switch";
import { ui } from "@/lib/ui-text";
import { CLIENT_SORT_LABELS, CLIENT_SORTS, type ClientSort } from "../lib/client-list-order";
import { CLIENT_STATUSES, taskDisplayTitle, type Client, type ClientNextStep, type ClientStatus } from "../lib/client-rules";
import {
  ALL_STATUSES_LABEL,
  BACK_TO_SITES,
  CLIENTS_INTRO,
  CLIENTS_TITLE,
  clientsNoticeText,
  clientsScreenParts,
  clientCountSentence,
  dueDateLabel,
  CLEAR_SEARCH_LABEL,
  EMPTY_CLIENTS,
  EMPTY_CLIENTS_TITLE,
  INTAKE_MOVED_LINK_LABEL,
  LEAVE_DISCARD_LABEL,
  MAIL_SETTINGS_BUTTON,
  NEW_CLIENT_LABEL,
  NEW_PROSPECT_HINT,
  NO_MATCH,
  NO_MATCH_TITLE,
  NO_STATUS_MATCH,
  PICK_CLIENT,
  rowNextStepLine,
  rowSiteLine,
  SAVE_LABEL,
  SEARCH_HINT,
  SEARCH_LABEL,
  SORT_LABEL,
  STATUS_FILTER_LABEL,
  statusLabel,
} from "../lib/clients-copy";
import { DASHBOARD_PATH, TOOLBAR_LABEL } from "../lib/dashboard-copy";
import type { DetailPatch } from "../lib/client-selection";
import type { PublishOverview } from "../lib/publish-copy";
import { specialtyById } from "../lib/specialties";
import { specialtyLabel } from "./specialty-label";
import type { ClientPageData } from "./client-api";
import { ClientCleanup, type CleanupNotice } from "./client-cleanup";
import { ClientPanel, type SiteChoice } from "./client-panel";
import { CANCEL } from "./publish-dialog-parts";

/** A link out of the page: the parent asks the save question first when the open client has unsaved changes. */
type GuardedLink = (event: MouseEvent<HTMLAnchorElement>, path: string) => void;

/** Which areas the page draws now (`clientsScreenParts`). */
type ClientsScreenAreas = ReturnType<typeof clientsScreenParts>;

/** The page's banner: the way back, the title, the language and theme switches and the toolbar. */
export function ClientsScreenHeader({
  newHintId,
  parts,
  mailSettingsButton,
  mailSettingsOpen,
  guardedLink,
  onNew,
  onToggleMailSettings,
  onCleanedUp,
  onNotice,
}: {
  newHintId: string;
  parts: ClientsScreenAreas;
  mailSettingsButton: RefObject<HTMLButtonElement | null>;
  mailSettingsOpen: boolean;
  guardedLink: GuardedLink;
  onNew: () => void;
  onToggleMailSettings: () => void;
  onCleanedUp: (ids: number[]) => void;
  onNotice: (notice: CleanupNotice | null) => void;
}) {
  return (
    <header className="cp-dash-header">
      <div className="cp-dash-title">
        <p className="cp-muted">
          <Link href={DASHBOARD_PATH} className="cp-clients-back" onClick={(event) => guardedLink(event, DASHBOARD_PATH)}>
            {ui(BACK_TO_SITES)}
          </Link>
        </p>
        <h1>{ui(CLIENTS_TITLE)}</h1>
        <p className="cp-muted">{ui(CLIENTS_INTRO)}</p>
        <p id={newHintId} className="cp-clients-hint">
          {ui(NEW_PROSPECT_HINT)}
        </p>
      </div>
      {/* Language and theme in the page's order after the title, as on the dashboard (B1-23). */}
      <div className="cp-dash-prefs">
        <UiLanguageSwitch />
        <ThemeSwitch />
      </div>
      <nav className="cp-dash-actions" aria-label={ui(TOOLBAR_LABEL)}>
        {/* While the list is empty the box below holds the one primary «Νέα καρτέλα πελάτη» (UXF3-C14-M). */}
        <button type="button" className={parts.emptyBlock ? "cp-button" : "cp-button cp-button-primary"} aria-describedby={newHintId} onClick={onNew}>
          {ui(NEW_CLIENT_LABEL)}
        </button>
        <button ref={mailSettingsButton} type="button" className="cp-button" aria-expanded={mailSettingsOpen} onClick={onToggleMailSettings}>
          {ui(MAIL_SETTINGS_BUTTON)}
        </button>
        <ClientCleanup onDeleted={onCleanedUp} onNotice={onNotice} />
      </nav>
    </header>
  );
}

/** The status line under the banner: the result of a clean-up, else the note of the old intake address. */
export function ClientsScreenNotice({
  cleanupNotice,
  movedNoticeCode,
  movedNoticeLink,
  guardedLink,
}: {
  cleanupNotice: CleanupNotice | null;
  movedNoticeCode: string | null;
  movedNoticeLink: string | null;
  guardedLink: GuardedLink;
}) {
  return (
    <div role="status">
      {cleanupNotice ? (
        <div className={cleanupNotice.error ? "cp-notice cp-cleanup-notice cp-notice-error" : "cp-notice cp-cleanup-notice"}>
          {cleanupNotice.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : movedNoticeCode ? (
        <div className="cp-notice cp-cleanup-notice">
          <p>
            {clientsNoticeText(movedNoticeCode)}
            {movedNoticeLink ? (
              <>
                {" "}
                <Link href={movedNoticeLink} onClick={(event) => guardedLink(event, movedNoticeLink)}>
                  {ui(INTAKE_MOVED_LINK_LABEL)}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** The search box, the status and sort selects and the count sentence. */
export function ClientsScreenFilters({
  searchId,
  statusId,
  sortId,
  query,
  status,
  sort,
  shownCount,
  clientCount,
  onQuery,
  onStatus,
  onSort,
}: {
  searchId: string;
  statusId: string;
  sortId: string;
  query: string;
  status: ClientStatus | "all";
  sort: ClientSort;
  shownCount: number;
  clientCount: number;
  onQuery: (value: string) => void;
  onStatus: (value: ClientStatus | "all") => void;
  onSort: (value: ClientSort) => void;
}) {
  return (
    <div className="cp-filter" role="search">
      <div className="cp-filter-field">
        <label htmlFor={searchId}>{ui(SEARCH_LABEL)}</label>
        <input
          id={searchId}
          type="search"
          className={`cp-input ${fieldSizeClass("q", "text")}`}
          autoComplete="off"
          aria-describedby={`${searchId}-hint`}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
        <span id={`${searchId}-hint`} className="cp-clients-hint">
          {ui(SEARCH_HINT)}
        </span>
      </div>
      <div className="cp-filter-field cp-clients-status-filter">
        <label htmlFor={statusId}>{ui(STATUS_FILTER_LABEL)}</label>
        <select id={statusId} className={`cp-input ${fieldSizeClass("", "select")}`} value={status} onChange={(event) => onStatus(event.target.value as ClientStatus | "all")}>
          <option value="all">{ui(ALL_STATUSES_LABEL)}</option>
          {CLIENT_STATUSES.map((option) => (
            <option key={option} value={option}>
              {ui(statusLabel(option))}
            </option>
          ))}
        </select>
      </div>
      <div className="cp-filter-field cp-clients-status-filter">
        <label htmlFor={sortId}>{ui(SORT_LABEL)}</label>
        <select id={sortId} className={`cp-input ${fieldSizeClass("", "select")}`} value={sort} onChange={(event) => onSort(event.target.value as ClientSort)}>
          {CLIENT_SORTS.map((option) => (
            <option key={option} value={option}>
              {ui(CLIENT_SORT_LABELS[option])}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="cp-muted cp-filter-status">
        {clientCountSentence(shownCount, clientCount)}
      </p>
    </div>
  );
}

/** The box shown while there is no client and no panel: the one primary «Νέα καρτέλα πελάτη». */
export function ClientsScreenEmptyBlock({ emptyBlockButton, onNew }: { emptyBlockButton: RefObject<HTMLButtonElement | null>; onNew: () => void }) {
  return (
    <section aria-label={ui(CLIENTS_TITLE)} className="cp-clients-empty">
      <EmptyState
        title={EMPTY_CLIENTS_TITLE}
        text={EMPTY_CLIENTS}
        action={
          <button ref={emptyBlockButton} type="button" className="cp-button cp-button-primary" onClick={onNew}>
            {ui(NEW_CLIENT_LABEL)}
          </button>
        }
      />
    </section>
  );
}

/** The site's name in the dashboard, else its folder name (a site that is gone or not listed). */
function siteNameOf(siteSlug: string, sites: readonly SiteChoice[]): string {
  return sites.find((site) => site.slug === siteSlug)?.displayName ?? siteSlug;
}

/** «Κλήση · έως 1/12/2026»: the step's title, with its date when it has one. */
function nextStepText(step: ClientNextStep, today: string): string {
  const title = ui(taskDisplayTitle(step.title));
  if (!step.dueDate) return title;
  return `${title} · ${ui(dueDateLabel(step.dueDate, false, today))}`;
}

/** «Ουρολόγος · Πάτρα» under a row's name. */
function rowDetails(client: Client): string {
  const choice = specialtyById(client.specialtyId);
  const specialty = choice ? specialtyLabel(choice) : "";
  return [specialty, client.city].filter(Boolean).join(" · ");
}

/** One client's button in the list: name, status, his specialty and city, his site and his next step. */
function ClientsScreenRow({
  client,
  current,
  sites,
  today,
  onOpen,
}: {
  client: Client;
  current: boolean;
  sites: readonly SiteChoice[];
  today: string;
  onOpen: () => void;
}) {
  return (
    <li>
      <button type="button" className="cp-clients-row" aria-current={current || undefined} onClick={onOpen}>
        <span className="cp-clients-name">{client.name}</span>
        <span className="cp-clients-meta">
          <span className={`cp-clients-status cp-clients-status-${client.status}`}>{ui(statusLabel(client.status))}</span>
          {rowDetails(client)}
        </span>
        {client.siteSlug ? <span className="cp-clients-meta">{rowSiteLine(siteNameOf(client.siteSlug, sites))}</span> : null}
        {client.nextStep ? <span className="cp-clients-meta">{rowNextStepLine(nextStepText(client.nextStep, today))}</span> : null}
      </button>
    </li>
  );
}

/** The list of the shown clients, or the «no match» block with its «clear search» button. */
export function ClientsScreenList({
  shown,
  selected,
  sites,
  today,
  deferredQuery,
  onOpen,
  setQuery,
  setStatus,
}: {
  shown: readonly Client[];
  selected: number | "new" | null;
  sites: readonly SiteChoice[];
  today: string;
  /** The search words the list answers: the «no match» text names the search, else the status filter. */
  deferredQuery: string;
  onOpen: (id: number) => void;
  setQuery: (value: string) => void;
  setStatus: (value: ClientStatus | "all") => void;
}) {
  return (
    <section aria-label={ui(CLIENTS_TITLE)} className="cp-clients-list">
      {shown.length === 0 ? (
        <EmptyState
          title={NO_MATCH_TITLE}
          text={deferredQuery.trim() ? NO_MATCH : NO_STATUS_MATCH}
          action={
            // An outline button: the page's one filled button is «Νέα καρτέλα πελάτη».
            <button
              type="button"
              className="cp-button"
              onClick={() => {
                setQuery("");
                setStatus("all");
              }}
            >
              {ui(CLEAR_SEARCH_LABEL)}
            </button>
          }
        />
      ) : (
        <ul>
          {shown.map((client) => (
            <ClientsScreenRow key={client.id} client={client} current={selected === client.id} sites={sites} today={today} onOpen={() => onOpen(client.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The chosen client's panel, the «pick a client» line, or the loading line. */
export function ClientsScreenPanel({
  panelRef,
  selected,
  detail,
  panelKey,
  sites,
  overview,
  saveRef,
  onSaved,
  onChanged,
  onDeleted,
  onDirtyChange,
}: {
  panelRef: RefObject<HTMLElement | null>;
  selected: number | "new" | null;
  detail: ClientPageData | null;
  panelKey: string;
  sites: SiteChoice[];
  overview: PublishOverview;
  saveRef: ComponentProps<typeof ClientPanel>["saveRef"];
  onSaved: (next: ClientPageData) => void;
  onChanged: (clientId: number, patch: DetailPatch, nextStep?: ClientNextStep | null) => void;
  onDeleted: (clientId: number) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  return (
    <section ref={panelRef} className="cp-clients-panel" aria-live="off">
      {selected === null ? (
        <p className="cp-muted">{ui(PICK_CLIENT)}</p>
      ) : selected === "new" || detail ? (
        <ClientPanel
          key={panelKey}
          detail={detail}
          sites={sites}
          overview={overview}
          onSaved={onSaved}
          onChanged={onChanged}
          onDeleted={onDeleted}
          onDirtyChange={onDirtyChange}
          saveRef={saveRef}
        />
      ) : (
        <p className="cp-muted">{ui("Φόρτωση…")}</p>
      )}
    </section>
  );
}

/** The buttons of the leave question «Αποθήκευση αλλαγών του πελάτη;»: cancel, discard and save. */
export function ClientsScreenLeaveActions({
  saving,
  onCancel,
  onDiscard,
  onSave,
}: {
  saving: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
}) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button admin-dialog-quiet" aria-disabled={saving || undefined} onClick={onCancel}>
        {ui(CANCEL)}
      </button>
      <button type="button" className="admin-dialog-button" aria-disabled={saving || undefined} onClick={onDiscard}>
        {ui(LEAVE_DISCARD_LABEL)}
      </button>
      <button type="button" className="admin-dialog-button admin-dialog-primary" aria-disabled={saving || undefined} onClick={onSave} {...{ [AUTOFOCUS]: "" }}>
        {ui(SAVE_LABEL)}
      </button>
    </div>
  );
}
