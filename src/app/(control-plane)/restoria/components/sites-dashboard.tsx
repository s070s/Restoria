"use client";

import { useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import { useDialogs } from "@/app/admin/dialogs";
import { EDITOR_SETTINGS_LABEL } from "@/app/admin/editor-settings-label";
import { MenuButton, type MenuCommand } from "@/app/admin/menubar";
import { CommandPalette, KitStyles } from "@/app/admin/ui-kit";
import { ToastIcon, useToastPlace } from "@/app/admin/ui-kit/toast";
import { TOAST_TITLES, type ToastTone } from "@/lib/toast-rules";
import { COMMAND_FIELD_LABEL, dashboardCommands, FROM_FILE_COMMAND_HINT, FROM_FILE_COMMAND_LABEL, isCommandShortcut, siteStateText } from "../lib/dashboard-command-copy";
import { ui } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import {
  attentionRows,
  dashboardAttentionLine,
  dashboardHeaderLine,
  keyCheckAnnounced,
  KEY_CHECK_STOP_BUTTON_LABEL,
  buildKeyQueue,
  buildProblemOf,
  fleetToolReason,
  KEY_CHECK_HINT,
  KEY_CHECK_LABEL,
  KEY_CHECK_STOP_LABEL,
  keyCheckProgress,
  keyCheckSentence,
  nextBackupDueAt,
  keyCheckStoppedSentence,
  PRINT_SHEET_LABEL,
  sitesToCheckForBuildKey,
  sitesToCheckOnArrival,
  type BuildProblem,
} from "../lib/attention-copy";
import {
  BLANK_OR_EXAMPLE_HINT,
  BLANK_OR_EXAMPLE_LABEL,
  CONTENT_ID,
  COPYRIGHT_NOTICE,
  DASHBOARD_PATH,
  folderLineShown,
  deletedForeverNotice,
  deleteForeverDialog,
  emptyTrashDialog,
  folderProblem,
  freeFolderName,
  emptyTrashOutcome,
  LINK_FOLDER_HINT,
  LINK_FOLDER_LABEL,
  NEW_CLIENT_HINT,
  NEW_SITE_MENU_LABEL,
  NOTICE_FADE_MS,
  noticeFadeDelay,
  renameDialog,
  renamedNotice,
  restoredNotice,
  restoreUnlinksNote,
  siteEditorPath,
  TRASH_LABEL,
  trashedNotice,
  type SiteCardAction,
} from "../lib/dashboard-copy";
import { HELP_MENU_LABEL } from "../lib/dashboard-help";
import { WORDS_COMMAND_KEYWORDS, WORDS_MENU_LABEL } from "../lib/words-copy";
import type { BoardPage } from "../lib/onboarding-board";
import {
  badgeAfter,
  badgeText,
  bulkUpgradable,
  checkedNowNotice,
  diskLowSentence,
  localBadge,
  noticeAfterCheckNow,
  RESTORE_FROM_GITHUB_LABEL,
  SETTINGS_LABEL,
  UNPUBLISHED_INFO,
  UPGRADE_ALL_LABEL,
  siteDeleteDialog,
  type PublishMenuAction,
  type PublishOverview,
  type SitePublishInfo,
} from "../lib/publish-copy";
import {
  filterRowShown,
  filterSites,
  parseSiteFilter,
  parseSiteSort,
  restoredSiteReveal,
  SITE_PAGE_SIZE,
  FILTER_PARAM,
  siteFilterCounts,
  siteFilterSentence,
  siteListSearch,
  sitePageSentence,
  sortSites,
  SORT_PARAM,
  type SiteFilter,
  type SiteSort,
} from "../lib/site-filter";
import type { SiteSummary, TrashEntry } from "../lib/sites";
import type { OperationDone, PublishBadge, PublishStatus } from "../publish/types";
import { BULK_SLUG } from "./activity-store";
import { printBuildKeySheet } from "./build-key-sheet-print";
import { PRINT_FAILED_SENTENCE } from "./print-html";
import { DASHBOARD_STYLES } from "./dashboard-styles";
import { SkipLink } from "./skip-link";
import { freshPublishInfo, publishOverviewRequest, statusRequest } from "./publish-api";
import { PublishDialogs, type PublishFlow } from "./publish-dialogs";
import { PublishTray } from "./publish-tray";
import { useKeyCheckControl } from "./use-key-check-control";
import { useRepairQueue } from "./use-repair-queue";
import {
  deleteTrashEntryRequest,
  emptyTrashRequest,
  fetchSites,
  fetchTrash,
  renameSiteRequest,
  restoreSiteRequest,
  trashSiteRequest,
} from "./site-api";
import { openTrashSection, TrashSection } from "./trash-section";
import { linkClientSiteRequest, linkOrCreateClientRequest } from "./client-api";
import { CLIENT_BUTTON_LABEL } from "./client-dialog";
import { clientRecordFromForm, type ClientFormValues, type ClientRecordStart } from "../lib/client-form";
import { CLIENTS_LINK_LABEL, CLIENTS_PAGE_PATH } from "../lib/clients-copy";
import { LIBRARY_LABEL } from "./library-dialog";
import { WORKFLOWS_LABEL } from "./workflows-dialog";
import { FOLDER_IMPORT_COMMAND_HINT, FOLDER_IMPORT_COMMAND_LABEL, quickstartCommands, TEMPLATE_COMMAND_HINT, TEMPLATE_COMMAND_LABEL, type QuickstartDialogKind } from "../lib/quickstart-copy";
import {
  SitesDashboardCards,
  SitesDashboardEmptySites,
  SitesDashboardFilterBar,
  SitesDashboardHeader,
  SitesDashboardInfoDialogs,
  SitesDashboardList,
  SitesDashboardMore,
  SitesDashboardNoMatches,
  SitesDashboardProblem,
  SitesDashboardQuickstartDialogs,
  SitesDashboardSiteDialogs,
} from "./sites-dashboard-parts";

/**
 * «Οι ιστότοποί μου» — the local workspace's dashboard (plan 34, DESIGN §2.1/§4.7; a list since plan 62 Phase 5,
 * option B). The header holds the primary «Νέος πελάτης…», the «Νέος ιστότοπος…» menu (Owner decision 2026-10-07:
 * «Ιστότοπος χωρίς πελάτη…», «Από αρχείο…» (UXF-11), «Σύνδεση φακέλου…») and «Περισσότερα» (⋯) with the workspace's other
 * commands — «Πελάτες», «Ρυθμίσεις δημοσίευσης…», «Ρυθμίσεις επεξεργαστή…», «Αναβάθμιση όλων…», «Επαναφορά από GitHub…», «Βιβλιοθήκη…», «Λογαριασμοί και κλειδιά…»,
 * «Κάδος». Under it «Χρειάζονται προσοχή» (the publishing key, builds that failed, `attention-copy.ts`), the filter
 * chips «Όλοι · Δημοσιευμένοι · Σε εκκρεμότητα · Δεν φαίνονται στο κοινό» (`site-filter.ts`) and one row per site (`site-row.tsx`): its name opens
 * the editor, «Άνοιγμα» (an outline button) is its first action, publishing comes after it and the ⋯ menu holds the rest. The Κάδος
 * lists deleted sites with «Επαναφορά» and «Οριστική διαγραφή».
 *
 * The server page hands over the first lists; every action then goes through the workspace routes (`site-api`)
 * and reloads both lists from them, so the page always shows what is on disk. A deletion's notice carries its
 * own «Επαναφορά», and keyboard focus moves onto it (the row it came from is gone); a restore puts focus on
 * the restored site's row (its trash row is gone). Opening a site — its name, its menu, or once it is created — is a
 * full page load, as every way into and out of the editor is.
 *
 * Publishing (plan 35, DESIGN §3 «Greek UI» and §7, WP7): what the dashboard knows without asking a provider comes
 * from the `deploy` blocks (`PublishOverview`); a status check («Κατάσταση δημοσίευσης…», or the ones run on arrival
 * for sites published in the last day) replaces a row's badge with the live one and, after a failed build, offers
 * «Νέα κατασκευή». The dialogs are `publish-dialogs.tsx`.
 *
 * Many sites (audit 37): the first `SITE_PAGE_SIZE` matching rows are drawn, «Περισσότεροι ιστότοποι» draws the
 * next ones (focus moves to the first new row). A trash row's «Επαναφορά» stays disabled until its restore and the
 * reload after it end, and a refusal shows in the alert region without removing a deletion's «Επαναφορά» notice.
 */

/** The toast stands at the lower right of the whole window (the dashboard has no preview pane). */
const WHOLE_WINDOW = () => null;

/** A done action's sentence; a deletion's carries «Επαναφορά». Refusals go to the alert region (`problem`). */
export type Notice = {
  text: string;
  undo?: TrashEntry;
  /** The running fleet check's count: it has its own «Διακοπή ελέγχου» beside it (UXF-24). */
  checking?: boolean;
  /** Shown, not read out again: the check's count after its first line (UXF-24). */
  quiet?: boolean;
};

/**
 * The notice's text and, while the fleet check runs, its own «Διακοπή ελέγχου» (UXF-24). The text is a live region, except
 * the check's count after the first line, which is shown but not read out per site. After the first click the button says
 * it is working (`aria-disabled`, not `disabled`, so the focus stays on it).
 */
export function NoticeProgress({
  notice,
  keyChecking,
  stopping,
  textId,
  onStop,
  stopRef,
}: {
  notice: Notice | null;
  keyChecking: boolean;
  stopping: boolean;
  textId: string;
  onStop: () => void;
  stopRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <>
      <div role="status">{notice && !notice.quiet ? <span id={textId}>{ui(notice.text)}</span> : null}</div>
      {notice?.quiet ? <span id={textId}>{ui(notice.text)}</span> : null}
      {notice?.checking && keyChecking ? (
        <button ref={stopRef} type="button" className="cp-button cp-button-small" aria-describedby={textId} aria-disabled={stopping || undefined} onClick={onStop}>
          {ui(KEY_CHECK_STOP_BUTTON_LABEL)}
        </button>
      ) : null}
    </>
  );
}

/** The focus on a row's «Έλεγχος τώρα» moves to the row's link before that button goes (the checked badge ends the guess), so it never falls to the page's start. */
function moveFocusOffCheckNow(slug: string): void {
  const row = document.querySelector<HTMLElement>(`[data-site="${CSS.escape(slug)}"]`);
  if (!row?.contains(document.activeElement) || !document.activeElement?.hasAttribute("data-check-now")) return;
  row.querySelector<HTMLElement>("a[href]")?.focus();
}
/** A «Πελάτες» record the client form starts from: its id (to link the new site) and the fields the form has. */
export type ClientStartRecord = ClientRecordStart & { readonly id: number };
export type OpenDialog =
  | { kind: "new" }
  | { kind: "link" }
  /** `focusFileRow`: «Από αρχείο…» opens the sheet with the focus on its file row. */
  | { kind: "client"; from: ClientStartRecord | null; focusFileRow?: boolean }
  | { kind: "duplicate" | "attach"; site: SiteSummary }
  /** «Βιβλιοθήκη…»: the Owner's components, «Ενημέρωση όλων», the library's backup (plan 42 phase 4). */
  | { kind: "library" }
  /** «Λογαριασμοί και κλειδιά…»: the account workflows and their run view (RS-AUTO-01). */
  | { kind: "workflows" }
  /** «Ρυθμίσεις επεξεργαστή…»: the editor's own settings (RS-EDITOR-EN). */
  | { kind: "editorSettings" }
  /** «Βοήθεια»: the route client → site → publish → handover and the keys (UXF-26). */
  | { kind: "help" }
  /** «Γλωσσάρι…»: the vendor and technical words of the publish dialogs, one line each (UXF-41). */
  | { kind: "words" }
  /** The quick-start file (RS-QUICKSTART-FILE): the blank template, an import, a convert; a site's export or update (`site`: the row's, or none from Ctrl K, which asks). */
  | { kind: "quickstartTemplate" | "quickstartImport" | "quickstartConvert" }
  /** «Εισαγωγή φακέλου…»: the folder the picker returned, imported as a batch (RS-QS-FOLDER-UI). */
  | { kind: "quickstartFolder"; files: readonly File[] }
  | { kind: "siteExport" | "siteUpdate"; site: SiteSummary | null }
  /** «Αντίγραφο ασφαλείας τώρα…» of «Χρειάζονται προσοχή»: the editor's backup status of one site, opened here (UXF2-B12-F, B1-08). */
  | { kind: "backup"; slug: string };

/** Before the server has said anything about publishing (and in a test that renders the plain dashboard). */
const EMPTY_OVERVIEW: PublishOverview = {
  settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null },
  sites: {},
};


/** A fleet tool's menu fields when it has nothing to act on: disabled, with the reason as its hint (UXF-28). */
const reasonOf = (reason: string | null) => (reason ? { disabled: true, hint: reason } : {});


/** The dashboard's address with its filter and sort as the address holds them, and nothing else of the arrival (UXF-27). */
function dashboardPathKeepingList(): string {
  const params = new URLSearchParams(window.location.search);
  return DASHBOARD_PATH + siteListSearch("", parseSiteFilter(params.get(FILTER_PARAM)), parseSiteSort(params.get(SORT_PARAM)));
}

export function SitesDashboard({
  initialSites,
  initialTrash,
  initialOverview = EMPTY_OVERVIEW,
  now: initialNow,
  justTrashed = null,
  startClientForm = null,
  initialBoard = null,
  initialFilter = "all",
  initialSort = "recent",
}: {
  initialSites: SiteSummary[];
  initialTrash: TrashEntry[];
  /** Each site's publishing facts and the settings' status, read from disk with the lists. */
  initialOverview?: PublishOverview;
  /** The server's clock when it read the lists, so the first render's «πριν …» matches on both sides. */
  now: number;
  /** The site the editor just moved to the trash (File → «Μεταφορά ιστότοπου στον κάδο…»): shown in the notice with «Επαναφορά». */
  justTrashed?: TrashEntry | null;
  /** `?new=client`: «Νέος πελάτης…» opens on arrival, filled from the «Πελάτες» record when one was named; `?new=file`: the same sheet with the focus on its file row. */
  startClientForm?: { from: ClientStartRecord | null; focusFileRow?: boolean } | null;
  /** «Πίνακας παράδοσης»: its first rows and the whole count, read on the server (UXF-26); `null`: the section reads them itself. */
  initialBoard?: BoardPage | null;
  /** `?filter=` and `?sort=` of the address (UXF-27), read on the server so a reload shows the same list. */
  initialFilter?: SiteFilter;
  initialSort?: SiteSort;
}) {
  // Draws the dashboard again when «Γλώσσα επεξεργαστή: ΕΛ | EN» changes (plan 39 W3).
  useUiLanguage();
  // A stored language choice also draws the server-built sentences again (the publish overview's details…).
  // The lists hold server-built sentences; reading them again applies the stored language.
  const refreshServerTexts = () => void reload();
  const dialogs = useDialogs();
  const [sites, setSites] = useState(initialSites);
  const [trash, setTrash] = useState(initialTrash);
  const [now, setNow] = useState(initialNow);
  /** When the publishing facts were last read: «Χωρίς αντίγραφο» counts its wait from then, not from the clock (UXF-24 re-review N2). */
  const [factsReadAt, setFactsReadAt] = useState(initialNow);
  /** The answer of «Έλεγχος τώρα» while the notice box holds something else: said by a hidden line, then dropped (N5). */
  const [checkedSaid, setCheckedSaid] = useState("");
  const [notice, setNotice] = useState<Notice | null>(() =>
    justTrashed ? { text: trashedNotice(justTrashed.displayName), undo: justTrashed } : null,
  );
  /** The last refusal, kept apart from the notice: a reload that fails after a deletion keeps its «Επαναφορά» (E-8). */
  const [problem, setProblem] = useState<string | null>(null);
  /** Trash entries whose restore is running: their «Επαναφορά» waits, so a double click sends one request (E-3). */
  const [restoring, setRestoring] = useState<readonly string[]>([]);
  const restoringNow = useRef(new Set<string>());
  /** A permanent delete from the trash is running (plan 41): its buttons wait, so a double click sends one request. */
  const [deleting, setDeleting] = useState(false);
  /** The notice as the last render drew it, for answers that come later. */
  const noticeRef = useRef(notice);
  useEffect(() => {
    noticeRef.current = notice;
  });
  const noticeText = useId();
  const problemText = useId();
  const [dialog, setDialog] = useState<OpenDialog | null>(() => (startClientForm ? { kind: "client", from: startClientForm.from, focusFileRow: startClientForm.focusFileRow } : null));
  const [overview, setOverview] = useState(initialOverview);
  /** Badges a status check brought back from Cloudflare, per site; they replace the local guess. */
  const [liveBadges, setLiveBadges] = useState<Readonly<Record<string, PublishBadge>>>({});
  /** Sites whose last status check found a build that failed or never started: «Νέα κατασκευή» on the row and above the list. */
  const [buildProblems, setBuildProblems] = useState<Readonly<Record<string, BuildProblem | null>>>({});
  const [flow, setFlow] = useState<PublishFlow | null>(null);
  /** «Επισκευή με τη σειρά» (RS-SCALE-08): the sites still to repair; `repairStep` is its rule. */
  const repair = useRepairQueue();
  /** The fleet check of the build keys is running (one site at a time). */
  const [keyChecking, setKeyChecking] = useState(false);
  /** The sites whose «Έλεγχος τώρα» is running (one entry per site: a second check does not end the first's wait). */
  const [checkingNow, setCheckingNow] = useState<ReadonlySet<string>>(() => new Set());
  /** The row whose publish dialog is being prepared: its button shows a spinner and ignores clicks (RS-UI-E06-c). */
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);
  /** «Διακοπή ελέγχου» was pressed: the button says so until the check ends. */
  const [keyStopping, setKeyStopping] = useState(false);
  const stopButton = useRef<HTMLButtonElement>(null);
  /** «Διακοπή ελέγχου κλειδιών» was chosen, or the page was left: the fleet check stops after the site it is asking. */
  const keyCheck = useKeyCheckControl();
  /** «Βρείτε ιστότοπο ή ενέργεια…» is open (the field or Ctrl K). */
  const [searchOpen, setSearchOpen] = useState(false);
  const undoButton = useRef<HTMLButtonElement>(null);
  /** The title takes the focus a closed notice or an emptied trash leaves behind (its button is gone). */
  const titleRef = useRef<HTMLHeadingElement>(null);
  const trashCount = useRef(initialTrash.length);
  /** The notice's box: the fade must not take the focus with it. */
  const noticeBox = useRef<HTMLDivElement>(null);
  /** The fixed place of the toast: the notice or the refusal, at the lower right above the docked trays (RS-UI-E01). */
  const toastPlace = useRef<HTMLDivElement>(null);
  /** The focus or the pointer is on the notice (its «Κλείσιμο»): it stays until they leave (UXF-26). */
  const [noticeHeld, setNoticeHeld] = useState(false);
  /** Set by «Οριστική διαγραφή» and «Άδειασμα κάδου» only: those are what may leave the trash empty under the Owner's hand. */
  const focusTitleWhenTrashEmpty = useRef(false);
  /** A site just restored from the trash: its row takes the focus the gone trash row had. */
  const focusSite = useRef<string | null>(null);
  /** Counts every read of the lists: «Τομείς» reads its rows again with it (CP2-02). */
  const [listsVersion, setListsVersion] = useState(0);
  const [filter, setFilter] = useState<SiteFilter>(initialFilter);
  const [sort, setSort] = useState<SiteSort>(initialSort);
  /** The filter row (shown from six sites up) stays once a chip, the sort or «Δείτε τα» narrowed the list, so the button just pressed does not vanish under the focus (B1-12). */
  const [filterRowKept, setFilterRowKept] = useState(initialFilter !== "all" || initialSort !== "recent");
  /** How many matching rows are drawn (`SITE_PAGE_SIZE` more per «Περισσότεροι ιστότοποι»). */
  const [pageLimit, setPageLimit] = useState(SITE_PAGE_SIZE);
  const infoOf = (slug: string): SitePublishInfo => overview.sites[slug] ?? UNPUBLISHED_INFO;
  const badgeOf = (site: SiteSummary): PublishBadge | null => liveBadges[site.slug] ?? localBadge(site, infoOf(site.slug));
  /** «Δείτε τα» of «Χωρίς αντίγραφο ασφαλείας»: the list shows only these folders until the Owner shows all (UXF2-B12-F, B1-08). */
  const [onlySlugs, setOnlySlugs] = useState<readonly string[] | null>(null);
  const filteredSites = sortSites(filterSites(sites, filter, badgeOf), sort, badgeOf);
  const shownSites = onlySlugs ? filteredSites.filter((site) => onlySlugs.includes(site.slug)) : filteredSites;
  const filterCounts = siteFilterCounts(sites, badgeOf);
  const drawnSites = shownSites.slice(0, pageLimit);
  const pageSentence = sitePageSentence(drawnSites.length, shownSites.length);
  const moreText = useId();
  const clientHintId = useId();
  const fileHintId = useId();
  const templateHintId = useId();
  const sortId = useId();
  const filterSentence = siteFilterSentence(shownSites.length, sites.length, filter !== "all" || onlySlugs !== null);
  const namesBySlug = useMemo(() => new Map(sites.map((site) => [site.slug, site.displayName])), [sites]);
  /** The folders whose name another site shares (B1-28): worked out once per list, not on every render of every row. */
  const twinFolders = useMemo(() => new Set(sites.filter((site) => folderLineShown(site, sites)).map((site) => site.slug)), [sites]);
  const attention = attentionRows(sites, overview.settings, buildProblems, infoOf, factsReadAt);
  /** The header's two lines (UXF2-B12-E): the key's own sentence, and a count with a link to the card for the other rows. */
  const headerLine = dashboardHeaderLine(overview.settings);
  const attentionLine = dashboardAttentionLine(attention);
  /** The free disk space is under the limit (RS-SCALE-06): builds and backups would fail on a full disk. */
  const diskWarning = diskLowSentence(overview.disk);
  /** Keeps the chosen filter and sort in the address, so a reload (or a bookmark) shows the same list. */
  const rememberInAddress = (nextFilter: SiteFilter, nextSort: SiteSort) => {
    window.history.replaceState(null, "", `${window.location.pathname}${siteListSearch(window.location.search, nextFilter, nextSort)}`);
  };
  const changeFilter = (value: SiteFilter) => {
    setFilterRowKept(true);
    setOnlySlugs(null);
    setFilter(value);
    setPageLimit(SITE_PAGE_SIZE);
    rememberInAddress(value, sort);
  };
  const changeSort = (value: SiteSort) => {
    setFilterRowKept(true);
    setSort(value);
    setPageLimit(SITE_PAGE_SIZE);
    rememberInAddress(filter, value);
  };
  /** «Δείτε τα»: all sites, narrowed to these folders; the first of them takes the focus, so the page scrolls up to the list. */
  const showOnly = (slugs: readonly string[]) => {
    changeFilter("all");
    setOnlySlugs(slugs);
    focusSite.current = slugs[0] ?? null;
  };
  /** Draw the next page; its first row takes the focus (the button may move below it). */
  const showMore = () => {
    focusSite.current = shownSites[drawnSites.length]?.slug ?? null;
    setPageLimit(pageLimit + SITE_PAGE_SIZE);
  };

  // Ctrl K opens the command search, unless a dialog is open (its own keys come first).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isCommandShortcut(event) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // «πριν 3 λεπτά» keeps counting while the page stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // A first backup is made a few minutes after a first publish: when the wait of the first such site ends, the facts are read
  // once more, so a backup made meanwhile is seen and no line shows for it (UXF-24 re-review N2).
  useEffect(() => {
    const dueAt = nextBackupDueAt(sites, overview.settings, (slug) => overview.sites[slug] ?? UNPUBLISHED_INFO, factsReadAt);
    if (dueAt === null) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void publishOverviewRequest().then((result) => {
        if (cancelled || !result.ok) return;
        setOverview(result.value);
        setFactsReadAt(Date.now());
      });
    }, Math.max(dueAt - Date.now(), 0));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sites, overview, factsReadAt]);

  // A deleted site's row is gone, and focus with it: put it on the notice's «Επαναφορά» (also when the editor
  // deleted it and came here).
  useEffect(() => {
    if (notice?.undo) undoButton.current?.focus();
  }, [notice]);

  // A done action's notice goes after a while (UXF-26); an offer with «Επαναφορά», a running check and every refusal stay.
  useEffect(() => {
    const delay = notice && !noticeHeld ? noticeFadeDelay(notice, keyChecking) : null;
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      // Not reached while the focus is inside; kept as a guard so the focus never falls to the page's start.
      if (noticeBox.current?.contains(document.activeElement)) titleRef.current?.focus();
      setNotice((current) => (current === notice ? null : current));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [notice, keyChecking, noticeHeld]);

  // The trash is not drawn while it is empty: the last entry's «Επαναφορά» or «Οριστική διαγραφή» (or «Άδειασμα κάδου») is gone
  // with it, so the title takes the focus. A restore puts the focus on the restored row instead (the effect below).
  useEffect(() => {
    const hadEntries = trashCount.current > 0;
    trashCount.current = trash.length;
    // The wish is spent by the first read of the lists after the deletion, whatever it found.
    const wanted = focusTitleWhenTrashEmpty.current;
    focusTitleWhenTrashEmpty.current = false;
    if (wanted && hadEntries && trash.length === 0 && !focusSite.current) titleRef.current?.focus();
  }, [trash]);

  // Arrived from the editor's deletion: the notice is shown once; a reload shows the plain dashboard.
  useEffect(() => {
    if (justTrashed) window.history.replaceState(null, "", dashboardPathKeepingList());
  }, [justTrashed]);

  // Arrived from «Δημιουργία ιστότοπου»: a reload must not open the form again.
  useEffect(() => {
    if (startClientForm) window.history.replaceState(null, "", dashboardPathKeepingList());
  }, [startClientForm]);

  // Once the restored site's row (or the first row «Περισσότεροι ιστότοποι» drew) is there, focus its name (or,
  // for a site that cannot open, its menu).
  useEffect(() => {
    const slug = focusSite.current;
    if (!slug) return;
    const row = document.querySelector<HTMLElement>(`[data-site="${CSS.escape(slug)}"]`);
    const target = row?.querySelector<HTMLElement>("a[href], button");
    if (!target) return;
    focusSite.current = null;
    target.focus();
  }, [sites, pageLimit, filter, onlySlugs]);

  const nameOf = (slug: string) => namesBySlug.get(slug) ?? null;
  const fail = (text: string) => setProblem(text);
  const clearMessages = () => {
    setNoticeHeld(false);
    setNotice(null);
    setProblem(null);
  };
  const noticeTone: ToastTone = notice?.checking ? "info" : "ok";
  useToastPlace(toastPlace, WHOLE_WINDOW, notice !== null || problem !== null);
  // On a phone the toast stands in the page's flow (dashboard-styles.ts), so a message that arrives while the page is
  // scrolled down is brought into view; a fixed toast is in view already and nothing moves. A running check scrolls once,
  // not at each line of its progress.
  const arrivedMessage = problem ?? (notice?.checking ? "checking" : (notice?.text ?? null));
  useEffect(() => {
    if (arrivedMessage !== null) toastPlace.current?.scrollIntoView({ block: "nearest" });
  }, [arrivedMessage]);
  /** The close button of a notice: it is gone with the message, so the title takes the focus (UXF-26). */
  const closeMessage = () => {
    clearMessages();
    titleRef.current?.focus();
  };
  /** The refusal's own close button: the notice it hid (a deletion's «Επαναφορά») shows again. */
  const closeProblem = () => {
    setProblem(null);
    titleRef.current?.focus();
  };

  /** Read both lists and the publishing facts again; answers the sites read (`null` when that failed). */
  async function reload(): Promise<SiteSummary[] | null> {
    const [nextSites, nextTrash, nextOverview] = await Promise.all([fetchSites(), fetchTrash(), publishOverviewRequest()]);
    if (nextSites.ok) setSites(nextSites.value);
    if (nextTrash.ok) setTrash(nextTrash.value);
    if (nextOverview.ok) {
      setOverview(nextOverview.value);
      setFactsReadAt(Date.now());
    }
    setNow(Date.now());
    setListsVersion((current) => current + 1);
    if (!nextSites.ok) fail(nextSites.message);
    else if (!nextTrash.ok) fail(nextTrash.message);
    else if (!nextOverview.ok) fail(nextOverview.message);
    return nextSites.ok ? nextSites.value : null;
  }

  async function rename(site: SiteSummary) {
    const next = await dialogs.prompt(renameDialog(site));
    if (next === null || next === site.displayName) return;
    const result = await renameSiteRequest(site.slug, next);
    if (!result.ok) return fail(result.message);
    setNotice({ text: renamedNotice(result.value.displayName) });
    await reload();
  }

  async function remove(site: SiteSummary) {
    const confirmed = await dialogs.confirm(siteDeleteDialog(site, infoOf(site.slug)));
    if (!confirmed) return;
    const result = await trashSiteRequest(site.slug);
    if (!result.ok) return fail(result.message);
    setNotice({ text: trashedNotice(site.displayName), undo: result.value });
    await reload();
  }

  const markRestoring = (entry: string, running: boolean) => {
    if (running) restoringNow.current.add(entry);
    else restoringNow.current.delete(entry);
    setRestoring([...restoringNow.current]);
  };

  /** Restore `entry` once at a time: a second click while it runs (or asks for a folder name) does nothing. */
  async function restore(entry: TrashEntry): Promise<void> {
    if (restoringNow.current.has(entry.entry)) return;
    markRestoring(entry.entry, true);
    try {
      await restoreAs(entry);
    } finally {
      markRestoring(entry.entry, false);
    }
  }

  /**
   * Draw the restored site's row so it can take the focus: a chip that hides it goes back to «Όλοι», and enough pages
   * open. A site that is not in the lists has no row to focus: the pending focus is dropped, never kept for later (CP2-05).
   */
  const revealSite = (slug: string, fresh: readonly SiteSummary[] | null) => {
    const reveal = fresh ? restoredSiteReveal(fresh, slug, filter, badgeOf, 0, sort) : null;
    if (!reveal) {
      focusSite.current = null;
      return;
    }
    setFilter(reveal.filter);
    rememberInAddress(reveal.filter, sort);
    setPageLimit((current) => Math.max(current, reveal.pageLimit));
  };

  /** Restore `entry` (under `slug`, when given); when a site has taken its folder name since, ask for another one. */
  async function restoreAs(entry: TrashEntry, slug?: string): Promise<void> {
    const result = await restoreSiteRequest(entry.entry, slug);
    if (result.ok) {
      setNotice({ text: restoredNotice(result.value.displayName) });
      focusSite.current = result.value.slug;
      revealSite(result.value.slug, await reload());
      return;
    }
    if (result.code !== "exists") return fail(result.message);
    const [current, trashNow] = await Promise.all([fetchSites(), fetchTrash()]);
    const taken = new Set((current.ok ? current.value : sites).map((site) => site.slug));
    // Only the trash list knows whether the entry was set up for publishing (E-4); a deletion's own answer does not.
    const listed = trashNow.ok ? trashNow.value.find((item) => item.entry === entry.entry) : undefined;
    const published = (listed ?? entry).published === true;
    const other = await dialogs.prompt({
      title: "Επαναφορά με άλλο όνομα φακέλου",
      message: published ? `${ui(result.message)} ${ui(restoreUnlinksNote(entry.slug))}` : result.message,
      label: "Όνομα φακέλου",
      initialValue: freeFolderName(entry.slug, taken),
      confirmLabel: "Επαναφορά",
      validate: (value) => folderProblem(value, taken),
    });
    if (other) await restoreAs(entry, other);
  }

  /** «Οριστική διαγραφή»: the site's name typed, then the entry leaves this computer and the lists are read again. */
  async function deleteForever(entry: TrashEntry): Promise<void> {
    clearMessages();
    const confirmed = await dialogs.typeToConfirm(deleteForeverDialog(entry));
    if (!confirmed) return;
    setDeleting(true);
    try {
      const result = await deleteTrashEntryRequest(entry.entry);
      if (!result.ok) return fail(result.message);
      setNotice({ text: deletedForeverNotice(entry.displayName) });
      focusTitleWhenTrashEmpty.current = true;
      await reload();
    } finally {
      setDeleting(false);
    }
  }

  /** «Άδειασμα κάδου»: the word typed; an entry that could not go stays listed, named in the alert. */
  async function emptyTrash(): Promise<void> {
    clearMessages();
    // The list the question is about is the list the request names: an entry another tab trashed since stays.
    const asked = trash;
    const confirmed = await dialogs.typeToConfirm(emptyTrashDialog(asked));
    if (!confirmed) return;
    setDeleting(true);
    try {
      const result = await emptyTrashRequest(asked.map((item) => item.entry));
      // A failed request can follow chunks that went through (`emptyTrashRequest`): the list is read again either way.
      focusTitleWhenTrashEmpty.current = true;
      if (!result.ok) {
        fail(result.message);
        await reload();
        return;
      }
      const { problem, notice: said } = emptyTrashOutcome(result.value);
      if (problem) fail(problem);
      if (said) setNotice({ text: said });
      await reload();
    } finally {
      setDeleting(false);
    }
  }

  function act(action: SiteCardAction, site: SiteSummary) {
    clearMessages();
    if (action === "open") window.location.assign(siteEditorPath(site.slug));
    else if (action === "duplicate" || action === "attach") setDialog({ kind: action, site });
    else if (action === "exportData") setDialog({ kind: "siteExport", site });
    else if (action === "importData") setDialog({ kind: "siteUpdate", site });
    else if (action === "rename") void rename(site);
    else void remove(site);
  }

  /** A row's publishing button or menu item. «Προβολή δημοσιευμένου ιστότοπου» / «Προβολή αποθετηρίου στο GitHub» open a new tab. */
  function publishAct(action: PublishMenuAction | "publish", site: SiteSummary) {
    clearMessages();
    const info = infoOf(site.slug);
    const target = { slug: site.slug, displayName: site.displayName };
    if (action === "openSite" || action === "openRepo") {
      const url = action === "openSite" ? info.url : info.repoUrl;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    if (openingSlug === site.slug) return;
    setOpeningSlug(site.slug);
    // Read again: another tab (the editor) may have published meanwhile, e.g. a test publish that ticks the next one.
    void freshPublishInfo(site.slug, info)
      .then((fresh) => setFlow({ kind: action, site: target, info: fresh }))
      .finally(() => setOpeningSlug((current) => (current === site.slug ? null : current)));
  }

  /** «Έλεγχος τώρα» beside a guessed «Δημοσιευμένος»: reads the real state; the badge then says what Cloudflare answered. */
  const checkNow = async (site: SiteSummary) => {
    if (checkingNow.has(site.slug)) return;
    // Only a refusal is cleared: a running key check's progress and a deletion's «Επαναφορά» stay (UXF-24 review).
    setProblem(null);
    setCheckingNow((current) => new Set(current).add(site.slug));
    const result = await statusRequest(site.slug);
    setCheckingNow((current) => {
      const rest = new Set(current);
      rest.delete(site.slug);
      return rest;
    });
    if (!result.ok) return fail(result.message);
    moveFocusOffCheckNow(site.slug);
    rememberStatus(site.slug, result.value);
    // Said in the notice's live region, unless that holds something the Owner still needs (a running check, an offer).
    const said = checkedNowNotice(site.displayName, result.value.badge);
    const after = noticeAfterCheckNow(noticeRef.current, said);
    if (after.notice) setNotice(after.notice);
    if (after.spoken) {
      setCheckedSaid(after.spoken);
      window.setTimeout(() => setCheckedSaid((current) => (current === after.spoken ? "" : current)), NOTICE_FADE_MS);
    }
  };

  const rememberStatus = (slug: string, status: Pick<PublishStatus, "badge"> & Partial<Pick<PublishStatus, "build" | "buildKeyRefused">>) => {
    setLiveBadges((current) => ({ ...current, [slug]: status.badge }));
    setBuildProblems((current) => ({
      ...current,
      [slug]: buildProblemOf({ badge: status.badge, build: status.build ?? null, buildKeyRefused: status.buildKeyRefused }),
    }));
  };

  // Sites published in the last day are asked about once, one at a time: a build that failed meanwhile shows above
  // the list with its «Νέα κατασκευή». Read-only checks; a check that fails says nothing (the row keeps its local guess).
  const arrivalChecked = useRef(false);
  useEffect(() => {
    if (arrivalChecked.current) return;
    arrivalChecked.current = true;
    const slugs = sitesToCheckOnArrival(initialSites, (slug) => initialOverview.sites[slug] ?? UNPUBLISHED_INFO, Date.now());
    let cancelled = false;
    const checkInTurn = async () => {
      for (const slug of slugs) {
        const result = await statusRequest(slug);
        if (cancelled) return;
        if (result.ok) rememberStatus(slug, result.value);
      }
    };
    void checkInTurn();
    return () => {
      cancelled = true;
    };
    // Once, with the lists the page arrived with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A live badge is only as fresh as the check that brought it: an operation on the site makes it stale. */
  const forgetLiveBadge = (slug: string) => {
    setBuildProblems((current) => ({ ...current, [slug]: null }));
    setLiveBadges((current) => {
      if (!(slug in current)) return current;
      const next = { ...current };
      delete next[slug];
      return next;
    });
  };
  /** «Νέο κλειδί…»: the repair dialog of that site (the Doctor's new build key is pasted there). */
  const repairKey = (slug: string) => {
    const site = sites.find((candidate) => candidate.slug === slug);
    if (site) publishAct("provision", site);
  };
  /** «Επισκευή με τη σειρά»: the repair dialog of each site whose build key was refused, the next one when the last is repaired. */
  const repairInTurn = () => {
    const first = repair.dispatch({ kind: "start", queue: buildKeyQueue(attention) });
    if (first) repairKey(first);
  };
  /** The site whose run the confirm button just handed to the tray: its dialog closes at once, which is not giving up. */
  const handedOffSlug = useRef<string | null>(null);
  /** A flow or a dashboard dialog is open: the next repair waits for it (it never opens over one). */
  const dialogOpen = flow !== null || dialog !== null;
  /** A dashboard dialog closed (the lists are not read again, unlike `closeDialog`). */
  const dismissDialog = () => {
    setDialog(null);
    openWaitingRepair(flow !== null);
  };
  /** A dialog closed: when it was the last one open, the repair that waited for it opens (`stillOpen`: the other kind). */
  const openWaitingRepair = (stillOpen: boolean) => {
    if (stillOpen) return;
    const waiting = repair.dispatch({ kind: "dialogsClosed" });
    if (waiting) repairKey(waiting);
  };
  /** «Διακοπή ελέγχου»: the check ends after the site it is asking; the button says it has heard (a second press does nothing). */
  const stopKeyCheck = () => {
    if (keyStopping) return;
    setKeyStopping(true);
    keyCheck.stop();
  };

  /** Prints the build-key sheet; a print that did not open says so (UXF-21), never nothing. */
  const printKeySheet = async () => {
    const printed = await printBuildKeySheet();
    if (!printed.ok) setNotice({ text: ui(PRINT_FAILED_SENTENCE) });
  };

  /**
   * «Έλεγχος κλειδιών κατασκευής»: a read-only status check of every set-up, online site, one at a time (no site is
   * changed); a refused key joins «Χρειάζονται προσοχή». A check that fails says nothing about its site.
   */
  const checkBuildKeys = async () => {
    clearMessages();
    const slugs = sitesToCheckForBuildKey(sites, infoOf);
    keyCheck.reset();
    setKeyStopping(false);
    setKeyChecking(true);
    let checked = 0;
    let refused = 0;
    let done = 0;
    try {
      for (const slug of slugs) {
        if (keyCheck.isStopped()) break;
        setNotice({ text: keyCheckProgress(done, slugs.length), checking: true, quiet: !keyCheckAnnounced(done) });
        const result = await statusRequest(slug);
        done += 1;
        if (!result.ok) continue;
        checked += 1;
        rememberStatus(slug, result.value);
        if (result.value.buildKeyRefused) refused += 1;
      }
    } finally {
      // The stop button goes with the check: a focus on it moves to the title, not to the page's start (UXF-24 review).
      if (stopButton.current && document.activeElement === stopButton.current) titleRef.current?.focus();
      setKeyChecking(false);
      setKeyStopping(false);
    }
    // Left the page: nothing more is said. Stopped before the last site: where it stopped; stopped on the last: the result.
    if (keyCheck.hasLeft()) return;
    if (keyCheck.isStopped() && done < slugs.length) {
      setNotice({ text: keyCheckStoppedSentence(done, slugs.length) });
      return;
    }
    setNotice({ text: keyCheckSentence(slugs.length, checked, refused) });
  };
  /** «Νέα κατασκευή» (a row's or «Χρειάζονται προσοχή»'s): the status dialog opens and builds the published commit again first. */
  const retryBuild = (slug: string) => {
    clearMessages();
    const site = { slug, displayName: nameOf(slug) ?? slug };
    setFlow({ kind: "status", site, info: infoOf(slug), retry: true });
  };
  /**
   * After an operation: that site's live badge is stale (all of them after a header command), then read again. A
   * rollback or a publish whose build runs shows what it left (`badgeAfter`) until a status check replaces it.
   */
  const changed = (slug?: string, done?: OperationDone) => {
    // The repair run's answer (the tray's, or the dialog's own): «Επισκευή με τη σειρά» moves on to the next site.
    // Only the answer of the repair that the confirm button handed to the tray moves «Επισκευή με τη σειρά» on (never a publish or a «Νέα κατασκευή»).
    if (slug && done) {
      const next = repair.dispatch({ kind: "trayAnswered", slug, dialogOpen });
      if (next) repairKey(next);
    }
    const after = done ? badgeAfter(done) : null;
    // A header command, or the bulk upgrade that ended with its window closed, changed every site (N3).
    if (!slug || slug === BULK_SLUG) setLiveBadges({});
    else if (after) rememberStatus(slug, { badge: after });
    else forgetLiveBadge(slug);
    void reload();
  };
  /** «Κατασκευάζεται…» lasts only while the status dialog keeps checking: closed mid-build, the row goes back to its guess. */
  const closeFlow = () => {
    if (flow?.kind === "status" && liveBadges[flow.site.slug] === "building") forgetLiveBadge(flow.site.slug);
    // A run handed to the tray closed its dialog on purpose (whatever the dialog was): the mark is used up here.
    const handedOff = flow !== null && "site" in flow && handedOffSlug.current === flow.site.slug;
    handedOffSlug.current = null;
    if (flow?.kind === "provision") {
      // The queue waits for the handed-over run's answer (`changed`); a plain close ends it.
      repair.dispatch({ kind: handedOff ? "handedOff" : "closed", slug: flow.site.slug });
    }
    // Work in the handover guide (a tick, a connected domain) moves clients on the board: it reads its rows again.
    if (flow?.kind === "handover") setListsVersion((current) => current + 1);
    setFlow(null);
    openWaitingRepair(dialog !== null);
  };

  /** A created site opens in the editor; the first publish comes later, from its «Τι λείπει» (UXF-02, UXF2-B12-B B1-05). */
  const created = ({ url }: { url: string }) => window.location.assign(url);
  const openDialog = (next: OpenDialog) => {
    clearMessages();
    setDialog(next);
  };
  const openFlow = (next: PublishFlow) => {
    clearMessages();
    setFlow(next);
  };
  /** «Εικόνες…» of «Χρειάζονται προσοχή»: the site's live differences, to look at only. */
  const openLiveDifferences = (slug: string) => {
    const site = sites.find((candidate) => candidate.slug === slug);
    if (site) openFlow({ kind: "liveDifferences", site, info: infoOf(slug) });
  };
  /** A row of «Πίνακας παράδοσης» opens that site's handover guide (a site no longer in the list opens nothing). */
  const openGuide = (slug: string) => {
    const site = sites.find((candidate) => candidate.slug === slug);
    if (site) openFlow({ kind: "handover", site, info: infoOf(slug) });
  };
  /**
   * The client form's site exists (RS-UX-FIX-01): the «Πελάτες» record it started from now names it as his «Ιστότοπος»,
   * with the «Λογαριασμοί» typed in the form; a form that started from no record makes his record, or links the one
   * that is already him (same e-mail or name), from the same values, so nothing is typed twice.
   * Answers the record's refusal (or `null`): the sheet is modal and says it under «Ο ιστότοπος δημιουργήθηκε.», where a `fail()` of
   * this page would be hidden behind it (UXF3-C14-N).
   */
  const linkClientRecord = (record: ClientStartRecord | null, slug: string, values: ClientFormValues, clientFile: string | null | undefined, notes: string): Promise<string | null> => {
    // The client file the site's creation kept goes with the record, so deleting him removes it (CP-SITES-03).
    // `notes`: a loaded legacy intake file's own note goes into a new record (UXF-11); a record the form started from keeps its own.
    const request = record ? linkClientSiteRequest(record.id, slug, values.accounts, clientFile) : linkOrCreateClientRequest(clientRecordFromForm(values, slug, notes), clientFile);
    return request.then((result) => (result.ok ? null : result.message));
  };
  // A dialog closed while its request ran closes once the answer came (`useRequestGuard`): the site it made or
  // attached is then on disk, so the lists are read again (E-5/E-6).
  const closeDialog = () => {
    dismissDialog();
    void reload();
  };
  // The ways to start, each one action: the menu, the command search and the empty dashboard's buttons all use these.
  const openNewSite = () => openDialog({ kind: "new" });
  const openClientForm = () => openDialog({ kind: "client", from: null });
  /** «Πελάτες» is the header's own button; Ctrl K still finds it. */
  const openClientsPage = () => window.location.assign(CLIENTS_PAGE_PATH);
  /** «Από αρχείο…»: the same sheet, with the focus on its «Επιλογή αρχείου…» (one click to the task). */
  const openFileDoor = () => openDialog({ kind: "client", from: null, focusFileRow: true });
  /** «Εισαγωγή φακέλου…»: the system folder picker opens at once (the click of the menu item or Ctrl K counts as the person's own); the dialog follows the pick. */
  const [folderPicker, setFolderPicker] = useState<HTMLInputElement | null>(null);
  const pickImportFolder = () => folderPicker?.click();
  const startItems: MenuCommand[] = [
    { id: "new", label: BLANK_OR_EXAMPLE_LABEL, hint: BLANK_OR_EXAMPLE_HINT, onSelect: openNewSite },
    // The one file door (UXF-11): the sheet's file row reads a quick-start file, a client file and the legacy intake JSON.
    { id: "fromFile", label: FROM_FILE_COMMAND_LABEL, hint: FROM_FILE_COMMAND_HINT, onSelect: openFileDoor },
    { id: "folderImport", label: FOLDER_IMPORT_COMMAND_LABEL, hint: FOLDER_IMPORT_COMMAND_HINT, onSelect: pickImportFolder },
    { id: "link", label: LINK_FOLDER_LABEL, hint: LINK_FOLDER_HINT, onSelect: () => openDialog({ kind: "link" }) },
  ];
  const openHelp = () => openDialog({ kind: "help" });
  const openQuickstart = (kind: QuickstartDialogKind) => openDialog(kind === "siteExport" || kind === "siteUpdate" ? { kind, site: null } : { kind });
  /** «Περισσότερα» (⋯): the workspace's other commands, one list for the menu and the command search. */
  // A fleet tool with nothing to act on is disabled with the reason under it, not opened and refused (UXF-28).
  const fleetFacts = {
    settingsConfigured: overview.settings.configured,
    upgradableSites: sites.filter((site) => bulkUpgradable(site, overview.sites[site.slug])).length,
    checkableSites: sitesToCheckForBuildKey(sites, infoOf).length,
  };
  const upgradeReason = fleetToolReason("upgradeAll", fleetFacts);
  const restoreReason = fleetToolReason("restoreBackup", fleetFacts);
  const keyCheckReason = fleetToolReason("keyCheck", fleetFacts);
  const moreItems: MenuCommand[] = [
    { id: "settings", label: SETTINGS_LABEL, onSelect: () => openFlow({ kind: "settings" }) },
    { id: "editorSettings", label: EDITOR_SETTINGS_LABEL, onSelect: () => openDialog({ kind: "editorSettings" }) },
    // The run lists its sites itself (`bulkUpgradable`), so a run kept from before a restart lists the same ones.
    { id: "upgradeAll", label: UPGRADE_ALL_LABEL, ...reasonOf(upgradeReason), onSelect: () => openFlow({ kind: "upgradeAll" }) },
    { id: "restoreBackup", label: RESTORE_FROM_GITHUB_LABEL, ...reasonOf(restoreReason), onSelect: () => openFlow({ kind: "restoreBackup" }) },
    keyChecking
      ? { id: "keyCheckStop", label: KEY_CHECK_STOP_LABEL, onSelect: stopKeyCheck }
      : { id: "keyCheck", label: KEY_CHECK_LABEL, hint: KEY_CHECK_HINT, ...reasonOf(keyCheckReason), onSelect: () => void checkBuildKeys() },
    { id: "keySheet", label: PRINT_SHEET_LABEL, onSelect: () => void printKeySheet() },
    { id: "quickstartTemplate", label: TEMPLATE_COMMAND_LABEL, hint: TEMPLATE_COMMAND_HINT, separatorBefore: true, onSelect: () => openQuickstart("quickstartTemplate") },
    { id: "library", label: LIBRARY_LABEL, onSelect: () => openDialog({ kind: "library" }) },
    { id: "workflows", label: WORKFLOWS_LABEL, onSelect: () => openDialog({ kind: "workflows" }) },
    // The trash is not drawn while it is empty (a day-one dashboard has no «Κάδος (0)»), so there is nothing to open.
    ...(trash.length > 0 ? [{ id: "trash", label: TRASH_LABEL, onSelect: openTrashSection }] : []),
    { id: "help", label: HELP_MENU_LABEL, separatorBefore: true, onSelect: openHelp },
    { id: "words", label: WORDS_MENU_LABEL, onSelect: () => openDialog({ kind: "words" }) },
  ];
  /** The command search: «Νέος πελάτης…», «Πελάτες», both menus' commands and every site (the menus' own lists), each site with its folder and state. */
  const commands = dashboardCommands(
    [
      { id: "client-primary", label: CLIENT_BUTTON_LABEL, hint: NEW_CLIENT_HINT, onSelect: openClientForm },
      { id: "clients", label: CLIENTS_LINK_LABEL, onSelect: openClientsPage },
      ...startItems,
      ...moreItems,
      ...quickstartCommands(sites, openQuickstart),
      // Same label as the menu entry, so it is one row; this listing only adds the former name as search words.
      { id: "wordsFormerName", label: WORDS_MENU_LABEL, keywords: WORDS_COMMAND_KEYWORDS, onSelect: () => openDialog({ kind: "words" }) },
    ],
    sites.map((site) => {
      const badge = badgeOf(site);
      return { slug: site.slug, displayName: site.displayName, state: siteStateText(site, badge ? badgeText(badge, site.slug in liveBadges, infoOf(site.slug), now) : null) };
    }),
    (slug) => window.location.assign(siteEditorPath(slug)),
  );
  // The «Νέος ιστότοπος…» menu stays as it was (Owner decision 2026-10-07); its keys and focus are `MenuButton`'s.
  // «Νέος πελάτης…» left it on 2026-11-26 (RS-UX-REDUNDANT RD-02); the top-bar button is its place.
  const startMenu = (
    <MenuButton label={NEW_SITE_MENU_LABEL} items={startItems} className="cp-button">
      {ui(NEW_SITE_MENU_LABEL)}
    </MenuButton>
  );

  return (
    // The container is a div: the header is the page's banner (a header inside a main is not one), the toolbar a nav, and
    // only the part under them is the main, which the skip link reaches (UXF-26).
    <div className="cp-dashboard">
      <SkipLink />
      <KitStyles />
      <style href="cp-dashboard" precedence="default">
        {DASHBOARD_STYLES}
      </style>
      <SitesDashboardHeader
        titleRef={titleRef}
        headerLine={headerLine}
        settings={overview.settings}
        attentionLine={attentionLine}
        onOpenSettings={() => openFlow({ kind: "settings" })}
        onLanguageSaved={refreshServerTexts}
        sites={sites}
        startMenu={startMenu}
        moreItems={moreItems}
        onOpenSearch={() => setSearchOpen(true)}
        openClientForm={openClientForm}
      />
      {searchOpen ? <CommandPalette commands={commands} placeholder={COMMAND_FIELD_LABEL} onClose={() => setSearchOpen(false)} /> : null}

      <main id={CONTENT_ID} tabIndex={-1}>
        <div role="alert">{diskWarning ? <p className="cp-notice cp-notice-error">{diskWarning}</p> : null}</div>
        {/* A done action and a refusal are one toast at the lower right, the refusal first (RS-UI-E01). Both boxes stay in the page, empty, so their live
            regions are there before a message arrives; the notice box is hidden only while a refusal stands over it.
            The live region holds only the message; the buttons sit beside it, so a screen reader does not read «Κλείσιμο» with every message.
            While the focus or the pointer is on the box, the notice does not fade (UXF-26). */}
        <div className="cp-toast-place" ref={toastPlace}>
          <SitesDashboardNotice
            notice={notice}
            noticeTone={noticeTone}
            problem={problem}
            checkedSaid={checkedSaid}
            keyChecking={keyChecking}
            keyStopping={keyStopping}
            noticeText={noticeText}
            noticeBox={noticeBox}
            stopButton={stopButton}
            undoButton={undoButton}
            setNoticeHeld={setNoticeHeld}
            stopKeyCheck={stopKeyCheck}
            clearMessages={clearMessages}
            restore={restore}
            closeMessage={closeMessage}
          />
          <SitesDashboardProblem problem={problem} problemText={problemText} openFlow={openFlow} closeProblem={closeProblem} />
        </div>

        {sites.length === 0 ? (
          <SitesDashboardEmptySites
            clientHintId={clientHintId}
            fileHintId={fileHintId}
            templateHintId={templateHintId}
            openClientForm={openClientForm}
            openFileDoor={openFileDoor}
            openQuickstart={openQuickstart}
            openHelp={openHelp}
          />
        ) : (
          <>
            {filterRowShown(sites.length, filterRowKept || filter !== "all" || sort !== "recent" || onlySlugs !== null) ? (
              <SitesDashboardFilterBar
                filterCounts={filterCounts}
                filter={filter}
                sort={sort}
                sortId={sortId}
                filterSentence={filterSentence}
                onlySlugs={onlySlugs}
                changeFilter={changeFilter}
                changeSort={changeSort}
              />
            ) : null}
            {shownSites.length === 0 ? (
              <SitesDashboardNoMatches changeFilter={changeFilter} />
            ) : (
              <SitesDashboardList
                drawnSites={drawnSites}
                now={now}
                nameOf={nameOf}
                act={act}
                infoOf={infoOf}
                badgeOf={badgeOf}
                liveBadges={liveBadges}
                checkNow={checkNow}
                checkingNow={checkingNow}
                buildProblems={buildProblems}
                retryBuild={retryBuild}
                publishAct={publishAct}
                openingSlug={openingSlug}
                openFlow={openFlow}
                settingsConfigured={overview.settings.configured}
                twinFolders={twinFolders}
              />
            )}
            {pageSentence ? <SitesDashboardMore pageSentence={pageSentence} moreText={moreText} showMore={showMore} /> : null}
          </>
        )}


        <SitesDashboardCards
          attention={attention}
          openFlow={openFlow}
          retryBuild={retryBuild}
          openDialog={openDialog}
          showOnly={showOnly}
          openLiveDifferences={openLiveDifferences}
          repairKey={repairKey}
          repairInTurn={repairInTurn}
          printKeySheet={printKeySheet}
          listsVersion={listsVersion}
          openGuide={openGuide}
          initialBoard={initialBoard}
          now={now}
        />

        <TrashSection
          trash={trash}
          now={now}
          restoring={restoring}
          deleting={deleting}
          onRestore={(entry) => {
            clearMessages();
            void restore(entry);
          }}
          onDeleteForever={(entry) => void deleteForever(entry)}
          onEmpty={() => void emptyTrash()}
        />
      </main>

      <footer className="cp-dash-footer">
        <p className="cp-muted">{ui(COPYRIGHT_NOTICE)}</p>
      </footer>

      {dialogs.element}
      <SitesDashboardSiteDialogs
        dialog={dialog}
        sites={sites}
        closeDialog={closeDialog}
        created={created}
        linkClientRecord={linkClientRecord}
        fail={fail}
        setNotice={setNotice}
        openFlow={openFlow}
        reload={reload}
        sheetSites={sites.map((site) => ({ slug: site.slug, displayName: site.displayName, address: infoOf(site.slug).url }))}
      />
      <SitesDashboardQuickstartDialogs
        dialog={dialog}
        sites={sites}
        closeDialog={closeDialog}
        dismissDialog={dismissDialog}
        openDialog={openDialog}
        setFolderPicker={setFolderPicker}
        reload={reload}
      />
      <SitesDashboardInfoDialogs
        dialog={dialog}
        closeDialog={closeDialog}
        dismissDialog={dismissDialog}
        refreshServerTexts={refreshServerTexts}
        nameOf={nameOf}
        infoOf={infoOf}
        now={now}
        overview={overview}
        reload={reload}
      />
      <PublishDialogs flow={flow} onClose={closeFlow} onChanged={changed} onFlow={setFlow} onStatus={rememberStatus} onHandedOff={(slug) => (handedOffSlug.current = slug)}
        onRepairAnswered={(slug) => {
          const next = repair.dispatch({ kind: "dialogAnswered", slug, dialogOpen: true });
          if (next) repairKey(next);
        }}
      />
      <PublishTray nameOf={nameOf} onChanged={changed} onFlow={openFlow} onStatus={rememberStatus} />
    </div>
  );
}

/** The done-action toast: its box with the message and, while the fleet check runs, its «Διακοπή ελέγχου», and the toast's buttons. */
function SitesDashboardNotice({
  notice,
  noticeTone,
  problem,
  checkedSaid,
  keyChecking,
  keyStopping,
  noticeText,
  noticeBox,
  stopButton,
  undoButton,
  setNoticeHeld,
  stopKeyCheck,
  clearMessages,
  restore,
  closeMessage,
}: {
  notice: Notice | null;
  noticeTone: ToastTone;
  problem: string | null;
  checkedSaid: string;
  keyChecking: boolean;
  keyStopping: boolean;
  noticeText: string;
  noticeBox: Ref<HTMLDivElement>;
  stopButton: Ref<HTMLButtonElement>;
  undoButton: Ref<HTMLButtonElement>;
  setNoticeHeld: (held: boolean) => unknown;
  stopKeyCheck: () => void;
  clearMessages: () => unknown;
  restore: (entry: TrashEntry) => unknown;
  closeMessage: () => unknown;
}) {
  return (
    <div
      ref={noticeBox}
      className={notice ? "cp-notice kit-toast" : undefined}
      data-tone={notice ? noticeTone : undefined}
      hidden={problem !== null && notice !== null}
      onFocus={() => setNoticeHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setNoticeHeld(false);
      }}
      onMouseEnter={() => setNoticeHeld(true)}
      onMouseLeave={() => setNoticeHeld(false)}
    >
      {notice ? <ToastIcon tone={noticeTone} /> : null}
      <div className="kit-toast-body">
        {notice ? <strong className="kit-toast-title">{ui(TOAST_TITLES[noticeTone])}</strong> : null}
        <NoticeProgress notice={notice} keyChecking={keyChecking} stopping={keyStopping} textId={noticeText} onStop={stopKeyCheck} stopRef={stopButton} />
        {checkedSaid ? (
          <span className="kit-visually-hidden" role="status">
            {checkedSaid}
          </span>
        ) : null}
      </div>
      <SitesDashboardNoticeButtons notice={notice} noticeText={noticeText} undoButton={undoButton} clearMessages={clearMessages} restore={restore} closeMessage={closeMessage} />
    </div>
  );
}

/** The toast's «Επαναφορά» (a deletion's undo) and «Κλείσιμο». */
function SitesDashboardNoticeButtons({
  notice,
  noticeText,
  undoButton,
  clearMessages,
  restore,
  closeMessage,
}: {
  notice: Notice | null;
  noticeText: string;
  undoButton: Ref<HTMLButtonElement>;
  clearMessages: () => unknown;
  restore: (entry: TrashEntry) => unknown;
  closeMessage: () => unknown;
}) {
  return (
    <>
      {notice?.undo ? (
        <button
          ref={undoButton}
          type="button"
          className="cp-button"
          aria-describedby={noticeText}
          onClick={() => {
            const entry = notice.undo;
            clearMessages();
            if (entry) void restore(entry);
          }}
        >
          {ui("Επαναφορά")}
        </button>
      ) : null}
      {notice ? (
        <button type="button" className="cp-button cp-notice-close" aria-describedby={noticeText} onClick={closeMessage}>
          {ui("Κλείσιμο")}
        </button>
      ) : null}
    </>
  );
}
