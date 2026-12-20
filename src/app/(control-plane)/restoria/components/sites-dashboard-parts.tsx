"use client";

import type { ComponentProps, ReactNode, Ref } from "react";
import { EditorSettingsDialog } from "@/app/admin/editor-settings-dialog";
import { fieldSizeClass } from "@/app/admin/field-size";
import { MenuButton } from "@/app/admin/menubar";
import { Chips, MORE_LABEL, ThemeSwitch } from "@/app/admin/ui-kit";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { KeyCaps } from "@/app/admin/ui-kit/key-caps";
import { ToastIcon } from "@/app/admin/ui-kit/toast";
import { UiLanguageSwitch } from "@/app/admin/ui-language-switch";
import { TOAST_TITLES } from "@/lib/toast-rules";
import { ui } from "@/lib/ui-text";
import { Ellipsis, Search } from "lucide-react";
import { ATTENTION_HEADING_ID, keyLineNeedsSettings, SEE_ATTENTION_LABEL, type BuildProblem } from "../lib/attention-copy";
import { DRAFT_KEPT_SENTENCE } from "../lib/client-wizard-copy";
import { CLIENTS_LINK_LABEL, CLIENTS_PAGE_PATH, SORT_LABEL } from "../lib/clients-copy";
import { COMMAND_FIELD_LABEL, COMMAND_SHORTCUT_TEXT, FROM_FILE_COMMAND_HINT, FROM_FILE_COMMAND_LABEL } from "../lib/dashboard-command-copy";
import { DASHBOARD_TITLE, EMPTY_FILTER_TEXT, EMPTY_FILTER_TITLE, EMPTY_SITES, EMPTY_SITES_TITLE, NEW_CLIENT_HINT, TOOLBAR_LABEL } from "../lib/dashboard-copy";
import { HELP_MENU_LABEL } from "../lib/dashboard-help";
import { backupNowAction } from "../lib/message-action";
import { BACKUP_STATUS_LABEL, backupStatusMessage, namesPublishSettings, SETTINGS_LABEL, type PublishOverview, type SitePublishInfo } from "../lib/publish-copy";
import { TEMPLATE_COMMAND_HINT, TEMPLATE_COMMAND_LABEL } from "../lib/quickstart-copy";
import { MORE_SITES_LABEL, parseSiteSort, SITE_FILTER_LABELS, SITE_FILTER_TITLES, SITE_FILTERS, SITE_SORT_LABELS, SITE_SORTS, type SiteFilter, type SiteSort } from "../lib/site-filter";
import type { SiteSummary } from "../lib/sites";
import type { PublishBadge } from "../publish/types";
import { AttentionSection } from "./attention-section";
import { CLIENT_BUTTON_LABEL, ClientSiteDialog } from "./client-dialog";
import { DashboardHelpDialog } from "./dashboard-help-dialog";
import { DomainsSection } from "./domains-section";
import { LibraryDialog } from "./library-dialog";
import { WorkflowsDialog, type SheetSite } from "./workflows-dialog";
import { OnboardingBoardSection } from "./onboarding-board-section";
import { RemindersCard } from "./reminders-card";
import { QuickstartConvertDialog, QuickstartImportDialog, QuickstartTemplateDialog } from "./quickstart-dialogs";
import { QuickstartExportDialog, QuickstartUpdateDialog } from "./quickstart-site-dialogs";
import { backUpSiteNowRequest } from "./site-api";
import { AttachSiteDialog, DuplicateSiteDialog, LinkSiteDialog, MessageDialog, NewSiteDialog } from "./site-dialogs";
import { SiteRow } from "./site-row";
import { WordsDialog } from "./words-dialog";
import type { ClientStartRecord, Notice, OpenDialog } from "./sites-dashboard";
import { clientFormFromRecord, type ClientFormValues } from "../lib/client-form";

/** What the client sheet's link step answers with (the problem it could not show, or null). */
type LinkedClientRecord = ReturnType<NonNullable<ComponentProps<typeof ClientSiteDialog>["onSiteCreated"]>>;

/** The filter chips: Όλοι · Δημοσιευμένοι · Σε εκκρεμότητα · Δεν φαίνονται στο κοινό, each with its count and, where the name is short, a tooltip (`site-filter.ts`). */
const filterOptions = (counts: Record<SiteFilter, number>) =>
  SITE_FILTERS.map((value) => ({ value, label: SITE_FILTER_LABELS[value], values: { n: counts[value] }, title: SITE_FILTER_TITLES[value] }));

/** The sort select's choices: Πρόσφατα · Όνομα · Κατάσταση. */
const SORT_CHOICES = SITE_SORTS.map((value) => ({ value, label: SITE_SORT_LABELS[value] }));

/** The title block: the page's h1, the key line with its «fix this» button, and the count of the other things that need the Owner. */
export function SitesDashboardTitle({
  titleRef,
  headerLine,
  settings,
  attentionLine,
  onOpenSettings,
}: {
  titleRef: Ref<HTMLHeadingElement>;
  headerLine: string;
  settings: PublishOverview["settings"];
  attentionLine: string | null;
  onOpenSettings: () => unknown;
}) {
  return (
    <div className="cp-dash-title">
      <h1 ref={titleRef} tabIndex={-1}>
        {ui(DASHBOARD_TITLE)}
      </h1>
      {/* The key line: with no key saved it says so in one sentence and its button is a «fix this» link (B1-09, B1-10); with a key saved «Ρυθμίσεις δημοσίευσης…» is only in the ⋯ menu (RS-UX-REDUNDANT RD-01). */}
      <p className="cp-muted">
        {ui(headerLine)}
        {keyLineNeedsSettings(settings) ? (
          <>
            {" "}
            <button type="button" className="cp-button cp-button-small" onClick={onOpenSettings}>
              {ui(SETTINGS_LABEL)}
            </button>
          </>
        ) : null}
      </p>
      {/* The other things that need the Owner are counted here and listed under the list; the link takes the focus to that card. */}
      {attentionLine ? (
        <p className="cp-muted">
          {attentionLine}{" "}
          <a
            href={`#${ATTENTION_HEADING_ID}`}
            onClick={(event) => {
              event.preventDefault();
              document.getElementById(ATTENTION_HEADING_ID)?.focus();
            }}
          >
            {ui(SEE_ATTENTION_LABEL)}
          </a>
        </p>
      ) : null}
    </div>
  );
}

/** The toolbar: the command search field, «Νέος πελάτης…», the «Νέος ιστότοπος…» menu, «Πελάτες» and the ⋯ menu. */
export function SitesDashboardToolbar({
  sites,
  startMenu,
  moreItems,
  onOpenSearch,
  openClientForm,
}: {
  sites: readonly SiteSummary[];
  startMenu: ReactNode;
  moreItems: ComponentProps<typeof MenuButton>["items"];
  onOpenSearch: () => unknown;
  openClientForm: () => unknown;
}) {
  return (
    <nav className="cp-dash-actions" aria-label={ui(TOOLBAR_LABEL)}>
      <button type="button" className="cp-command-field" aria-keyshortcuts="Control+K" aria-label={ui(COMMAND_FIELD_LABEL)} onClick={onOpenSearch}>
        <Search aria-hidden="true" size={18} />
        <span className="cp-command-text" aria-hidden="true">
          {ui(COMMAND_FIELD_LABEL)}
        </span>
        <KeyCaps shortcut={COMMAND_SHORTCUT_TEXT} className="cp-kbd" />
      </button>
      {/* While the list is empty the box below holds the one primary «Νέος πελάτης…» (UXF3-C14-M). */}
      <button type="button" className={sites.length === 0 ? "cp-button" : "cp-button cp-button-primary"} onClick={openClientForm}>
        {ui(CLIENT_BUTTON_LABEL)}
      </button>
      {startMenu}
      <a className="cp-button" href={CLIENTS_PAGE_PATH}>
        {ui(CLIENTS_LINK_LABEL)}
      </a>
      <MenuButton label={MORE_LABEL} items={moreItems} className="admin-menu-trigger cp-more-menu" tooltip>
        <Ellipsis aria-hidden="true" size={18} />
      </MenuButton>
    </nav>
  );
}

/** The page's banner: the title block, the language and theme switches, and the toolbar. */
export function SitesDashboardHeader({
  onLanguageSaved,
  ...parts
}: ComponentProps<typeof SitesDashboardTitle> & ComponentProps<typeof SitesDashboardToolbar> & { onLanguageSaved: ComponentProps<typeof UiLanguageSwitch>["onSaved"] }) {
  return (
    <header className="cp-dash-header">
      <SitesDashboardTitle titleRef={parts.titleRef} headerLine={parts.headerLine} settings={parts.settings} attentionLine={parts.attentionLine} onOpenSettings={parts.onOpenSettings} />
      {/* Language and theme come right after the title, outside the toolbar (B1-11): on a phone the row under the title,
            on a wide screen the title's line, at its end. In the page's order, so Tab and a screen reader meet them where
            they are drawn (no CSS `order`). */}
      <div className="cp-dash-prefs">
        <UiLanguageSwitch onSaved={onLanguageSaved} />
        <ThemeSwitch />
      </div>
      <SitesDashboardToolbar sites={parts.sites} startMenu={parts.startMenu} moreItems={parts.moreItems} onOpenSearch={parts.onOpenSearch} openClientForm={parts.openClientForm} />
    </header>
  );
}

/** The refusal toast: its message in the alert region, a «Ρυθμίσεις δημοσίευσης…» button when the refusal names them, and «Κλείσιμο». */
export function SitesDashboardProblem({
  problem,
  problemText,
  openFlow,
  closeProblem,
}: {
  problem: string | null;
  problemText: string;
  openFlow: (flow: { kind: "settings" }) => unknown;
  closeProblem: () => unknown;
}) {
  return (
    <div className={problem ? "cp-notice cp-notice-error kit-toast" : undefined} data-tone={problem ? "error" : undefined}>
      {problem ? <ToastIcon tone="error" /> : null}
      <div className="kit-toast-body">
        {problem ? <strong className="kit-toast-title">{ui(TOAST_TITLES.error)}</strong> : null}
        <div role="alert">{problem ? <span id={problemText}>{ui(problem)}</span> : null}</div>
      </div>
      {namesPublishSettings([problem]) ? (
        <button type="button" className="cp-button cp-button-small" onClick={() => openFlow({ kind: "settings" })}>
          {ui(SETTINGS_LABEL)}
        </button>
      ) : null}
      {problem ? (
        <button type="button" className="cp-button cp-notice-close" aria-describedby={problemText} onClick={closeProblem}>
          {ui("Κλείσιμο")}
        </button>
      ) : null}
    </div>
  );
}

/** The box for an empty list: the one primary «Νέος πελάτης…» and the other ways to start, each with its one-line hint. */
export function SitesDashboardEmptySites({
  clientHintId,
  fileHintId,
  templateHintId,
  openClientForm,
  openFileDoor,
  openQuickstart,
  openHelp,
}: {
  clientHintId: string;
  fileHintId: string;
  templateHintId: string;
  openClientForm: () => unknown;
  openFileDoor: () => unknown;
  openQuickstart: (kind: "quickstartTemplate") => unknown;
  openHelp: () => unknown;
}) {
  return (
    // The sentence names the first way to start, «Νέος πελάτης…», and the box has it as a button (UX-032, UXF-26).
    <section className="cp-empty">
      <EmptyState
        title={EMPTY_SITES_TITLE}
        text={EMPTY_SITES}
        action={
          <div className="cp-start-option">
            <button type="button" className="cp-button cp-button-primary" aria-describedby={clientHintId} data-start-button="client" onClick={openClientForm}>
              {ui(CLIENT_BUTTON_LABEL)}
            </button>
            <span id={clientHintId} className="cp-muted">
              {ui(NEW_CLIENT_HINT)}
            </span>
          </div>
        }
      />
      <div className="cp-dash-actions">
        {/* Each way to start says in one line what it does (UXF-28), read as the button's description. */}
        <div className="cp-start-option">
          <button type="button" className="cp-button" aria-describedby={fileHintId} data-start-button="fromFile" onClick={openFileDoor}>
            {ui(FROM_FILE_COMMAND_LABEL)}
          </button>
          <span id={fileHintId} className="cp-muted">
            {ui(FROM_FILE_COMMAND_HINT)}
          </span>
        </div>
        <div className="cp-start-option">
          <button type="button" className="cp-button" aria-describedby={templateHintId} data-start-button="template" onClick={() => openQuickstart("quickstartTemplate")}>
            {ui(TEMPLATE_COMMAND_LABEL)}
          </button>
          <span id={templateHintId} className="cp-muted">
            {ui(TEMPLATE_COMMAND_HINT)}
          </span>
        </div>
        <button type="button" className="cp-button" data-start-button="help" onClick={openHelp}>
          {ui(HELP_MENU_LABEL)}
        </button>
      </div>
    </section>
  );
}

/** The filter row: the chips with their counts, the sort select, the status line and, for a narrowed list, «Εμφάνιση όλων». */
export function SitesDashboardFilterBar({
  filterCounts,
  filter,
  sort,
  sortId,
  filterSentence,
  onlySlugs,
  changeFilter,
  changeSort,
}: {
  filterCounts: Record<SiteFilter, number>;
  filter: SiteFilter;
  sort: SiteSort;
  sortId: string;
  filterSentence: string;
  onlySlugs: readonly string[] | null;
  changeFilter: (value: SiteFilter) => unknown;
  changeSort: (value: SiteSort) => unknown;
}) {
  return (
    <div className="cp-filter">
      <Chips label="Φίλτρο" options={filterOptions(filterCounts)} value={filter} onChange={changeFilter} />
      <div className="cp-filter-field cp-sort-field">
        <label htmlFor={sortId}>{ui(SORT_LABEL)}</label>
        <select id={sortId} className={`cp-input ${fieldSizeClass("", "select")}`} value={sort} onChange={(event) => changeSort(parseSiteSort(event.target.value))}>
          {SORT_CHOICES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {ui(choice.label)}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="cp-muted cp-filter-status">
        {filterSentence}
      </p>
      {onlySlugs ? (
        <p className="cp-muted cp-filter-status">
          {ui("Μόνο οι ιστότοποι χωρίς αντίγραφο ασφαλείας.")}{" "}
          <button type="button" className="cp-button cp-button-small" onClick={() => changeFilter("all")}>
            {ui("Εμφάνιση όλων")}
          </button>
        </p>
      ) : null}
    </div>
  );
}

/** The box for a filter that matches no site, with «Εμφάνιση όλων». */
export function SitesDashboardNoMatches({ changeFilter }: { changeFilter: (value: SiteFilter) => unknown }) {
  return (
    <section className="cp-empty">
      {/* The sentence «Κανένας ιστότοπος σε αυτό το φίλτρο.» is the status line above, said once (UXF-27). */}
      <EmptyState
        title={EMPTY_FILTER_TITLE}
        text={EMPTY_FILTER_TEXT}
        action={
          <button type="button" className="cp-button" onClick={() => changeFilter("all")}>
            {ui("Εμφάνιση όλων")}
          </button>
        }
      />
    </section>
  );
}

/** The list: one row per drawn site. */
export function SitesDashboardList({
  drawnSites,
  now,
  nameOf,
  act,
  infoOf,
  badgeOf,
  liveBadges,
  checkNow,
  checkingNow,
  buildProblems,
  retryBuild,
  publishAct,
  openingSlug,
  openFlow,
  settingsConfigured,
  twinFolders,
}: {
  drawnSites: readonly SiteSummary[];
  now: number;
  nameOf: ComponentProps<typeof SiteRow>["nameOf"];
  act: ComponentProps<typeof SiteRow>["onAction"];
  infoOf: (slug: string) => SitePublishInfo;
  badgeOf: (site: SiteSummary) => PublishBadge | null;
  liveBadges: Readonly<Record<string, PublishBadge>>;
  checkNow: ComponentProps<typeof SiteRow>["onCheckNow"];
  checkingNow: { has: (slug: string) => boolean };
  buildProblems: Readonly<Record<string, BuildProblem | null>>;
  retryBuild: (slug: string) => unknown;
  publishAct: ComponentProps<typeof SiteRow>["onPublishAction"];
  openingSlug: string | null;
  openFlow: (flow: { kind: "settings" }) => unknown;
  settingsConfigured: boolean;
  twinFolders: { has: (slug: string) => boolean };
}) {
  return (
    <ul className="cp-site-list" aria-label={ui(DASHBOARD_TITLE)}>
      {drawnSites.map((site) => (
        <SiteRow
          key={site.slug}
          site={site}
          now={now}
          nameOf={nameOf}
          onAction={act}
          info={infoOf(site.slug)}
          badge={badgeOf(site)}
          badgeChecked={site.slug in liveBadges}
          onCheckNow={checkNow}
          checkingNow={checkingNow.has(site.slug)}
          onRetryBuild={buildProblems[site.slug] && buildProblems[site.slug] !== "key_refused" ? (row) => retryBuild(row.slug) : undefined}
          onPublishAction={publishAct}
          publishOpening={openingSlug === site.slug}
          onOpenSettings={() => openFlow({ kind: "settings" })}
          settingsConfigured={settingsConfigured}
          showFolder={twinFolders.has(site.slug)}
        />
      ))}
    </ul>
  );
}

/** Under a long list: how many are drawn and the button for the next page. */
export function SitesDashboardMore({ pageSentence, moreText, showMore }: { pageSentence: string; moreText: string; showMore: () => unknown }) {
  return (
    <div className="cp-more">
      <p id={moreText} className="cp-muted">
        {ui(pageSentence)}
      </p>
      <button type="button" className="cp-button" aria-describedby={moreText} onClick={showMore}>
        {ui(MORE_SITES_LABEL)}
      </button>
    </div>
  );
}

/** The standing cards under the list: what needs attention, the hand-over board and the domains. */
export function SitesDashboardCards({
  attention,
  openFlow,
  retryBuild,
  openDialog,
  showOnly,
  openLiveDifferences,
  repairKey,
  repairInTurn,
  printKeySheet,
  listsVersion,
  openGuide,
  initialBoard,
  now,
}: {
  attention: ComponentProps<typeof AttentionSection>["rows"];
  openFlow: (flow: { kind: "settings" }) => unknown;
  retryBuild: (slug: string) => unknown;
  openDialog: (dialog: { kind: "backup"; slug: string }) => unknown;
  showOnly: (slugs: readonly string[]) => unknown;
  openLiveDifferences: (slug: string) => unknown;
  repairKey: (slug: string) => unknown;
  repairInTurn: () => unknown;
  printKeySheet: () => unknown;
  listsVersion: number;
  openGuide: ComponentProps<typeof OnboardingBoardSection>["onOpenGuide"];
  initialBoard: ComponentProps<typeof OnboardingBoardSection>["initialBoard"];
  now: number;
}) {
  return (
    <>
      {/* The standing cards sit under the list: a phone shows its first site row without scrolling past them (UXF-26). */}
      <AttentionSection
        rows={attention}
        onOpenSettings={() => openFlow({ kind: "settings" })}
        onRetryBuild={retryBuild}
        onBackUpSite={(slug) => openDialog({ kind: "backup", slug })}
        onFilterSites={showOnly}
        onSeeLiveDifferences={openLiveDifferences}
        buildKey={{ onRepair: repairKey, onRepairInTurn: repairInTurn, onPrintSheet: () => void printKeySheet() }}
      />
      <OnboardingBoardSection version={listsVersion} onOpenGuide={openGuide} initialBoard={initialBoard} />
      <DomainsSection now={now} version={listsVersion} />
      <RemindersCard version={listsVersion} />
    </>
  );
}

/** The dialogs of a new, linked, client, duplicated, attached site and the library. */
export function SitesDashboardSiteDialogs({
  dialog,
  sites,
  closeDialog,
  created,
  linkClientRecord,
  fail,
  setNotice,
  openFlow,
  reload,
  sheetSites,
}: {
  dialog: OpenDialog | null;
  sites: SiteSummary[];
  closeDialog: () => unknown;
  created: ComponentProps<typeof NewSiteDialog>["onCreated"];
  linkClientRecord: (record: ClientStartRecord | null, slug: string, values: ClientFormValues, clientFile: string | null | undefined, notes: string) => LinkedClientRecord;
  fail: (text: string) => unknown;
  setNotice: (notice: Notice) => unknown;
  openFlow: (flow: { kind: "settings" }) => unknown;
  reload: () => unknown;
  /** The sites with their published address, for the Doctor's link sheet in «Λογαριασμοί και κλειδιά…». */
  sheetSites: readonly SheetSite[];
}) {
  return (
    <>
      <NewSiteDialog open={dialog?.kind === "new"} sites={sites} onCancel={closeDialog} onCreated={created} />
      <LinkSiteDialog open={dialog?.kind === "link"} sites={sites} onCancel={closeDialog} onCreated={created} />
      {dialog?.kind === "client" ? (
        <ClientSiteDialog
          open
          sites={sites}
          initialValues={dialog.from ? clientFormFromRecord(dialog.from) : undefined}
          onCancel={closeDialog}
          onCreated={created}
          onSiteCreated={(site, values, clientFile, notes) => linkClientRecord(dialog.from, site.slug, values, clientFile, notes)}
          onRecordProblemUnshown={fail}
          focusFileRow={dialog.focusFileRow}
          onDraftKept={() => setNotice({ text: ui(DRAFT_KEPT_SENTENCE) })}
        />
      ) : null}
      {dialog?.kind === "duplicate" ? (
        <DuplicateSiteDialog open source={dialog.site} sites={sites} onCancel={closeDialog} onCreated={created} />
      ) : null}
      {dialog?.kind === "attach" ? (
        <AttachSiteDialog open site={dialog.site} onCancel={closeDialog} onAttached={created} onDoneClose={closeDialog} onOpenSettings={() => openFlow({ kind: "settings" })} />
      ) : null}
      {dialog?.kind === "library" ? <LibraryDialog onClose={closeDialog} onChanged={() => void reload()} /> : null}
      {dialog?.kind === "workflows" ? <WorkflowsDialog onClose={closeDialog} siteSlugs={sites.map((site) => site.slug)} sheetSites={sheetSites} /> : null}
    </>
  );
}

/** The quick-start file dialogs (template, import, folder import with its hidden picker, convert, export, update). */
export function SitesDashboardQuickstartDialogs({
  dialog,
  sites,
  closeDialog,
  dismissDialog,
  openDialog,
  setFolderPicker,
  reload,
}: {
  dialog: OpenDialog | null;
  sites: SiteSummary[];
  closeDialog: () => unknown;
  dismissDialog: () => unknown;
  openDialog: (dialog: { kind: "quickstartFolder"; files: readonly File[] }) => unknown;
  setFolderPicker: Ref<HTMLInputElement>;
  reload: () => unknown;
}) {
  return (
    <>
      {dialog?.kind === "quickstartTemplate" ? <QuickstartTemplateDialog open onClose={dismissDialog} /> : null}
      {dialog?.kind === "quickstartImport" ? <QuickstartImportDialog open sites={sites} onClose={closeDialog} /> : null}
      {dialog?.kind === "quickstartFolder" ? <QuickstartImportDialog open sites={sites} initialFolder={dialog.files} onClose={closeDialog} /> : null}
      <input
        ref={setFolderPicker}
        type="file"
        multiple
        hidden
        tabIndex={-1}
        data-quickstart="dashboard-folder"
        {...{ webkitdirectory: "", directory: "" }}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length > 0) openDialog({ kind: "quickstartFolder", files });
        }}
      />
      {dialog?.kind === "quickstartConvert" ? <QuickstartConvertDialog open onClose={dismissDialog} /> : null}
      {dialog?.kind === "siteExport" ? <QuickstartExportDialog open sites={sites} site={dialog.site} onClose={dismissDialog} /> : null}
      {dialog?.kind === "siteUpdate" ? (
        <QuickstartUpdateDialog open sites={sites} site={dialog.site} onClose={closeDialog} onApplied={() => void reload()} />
      ) : null}
    </>
  );
}

/** The editor settings, help, words and backup-status dialogs. */
export function SitesDashboardInfoDialogs({
  dialog,
  closeDialog,
  dismissDialog,
  refreshServerTexts,
  nameOf,
  infoOf,
  now,
  overview,
  reload,
}: {
  dialog: OpenDialog | null;
  closeDialog: () => unknown;
  dismissDialog: () => unknown;
  refreshServerTexts: () => unknown;
  nameOf: (slug: string) => string | null;
  infoOf: (slug: string) => SitePublishInfo;
  now: number;
  overview: PublishOverview;
  reload: () => unknown;
}) {
  return (
    <>
      {dialog?.kind === "editorSettings" ? <EditorSettingsDialog onClose={dismissDialog} onSaved={refreshServerTexts} /> : null}
      {dialog?.kind === "help" ? <DashboardHelpDialog onClose={dismissDialog} /> : null}
      {dialog?.kind === "words" ? <WordsDialog onClose={dismissDialog} /> : null}
      {dialog?.kind === "backup" ? (
        // The editor's «Αντίγραφο ασφαλείας (GitHub)» dialog, with the site's name since the dashboard holds every site; closing it reads the lists again.
        <MessageDialog
          open
          title={ui("{action} του «{name}»", { action: ui(BACKUP_STATUS_LABEL), name: nameOf(dialog.slug) ?? dialog.slug })}
          message={backupStatusMessage(infoOf(dialog.slug), now, overview.settings.configured)}
          action={backupNowAction(() => backUpSiteNowRequest(dialog.slug), async () => {
            await reload();
          })}
          onClose={closeDialog}
        />
      ) : null}
    </>
  );
}
