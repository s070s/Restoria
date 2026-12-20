/**
 * «Χρειάζονται προσοχή» of «Οι ιστότοποί μου» (plan 62 Phase 5, option B): the few things the Owner must act on,
 * above the list — the publishing key (not saved, or missing permissions) and each site whose last build failed or
 * never started, with «Νέα κατασκευή». Pure: the dashboard draws the rows and runs their buttons.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ui } from "@/lib/ui-text";
import type { SecretsStatus } from "../publish/secrets";
import type { PublishStatus } from "../publish/types";
import { keyPermissionReport, REQUIRED_KEY_PERMISSIONS } from "./key-permissions";
import { canPublish, canRetryBuild, dashboardSettingsLine, NEEDS_SETTINGS_REASON, type SitePublishInfo } from "./publish-copy";
import type { SiteSummary } from "./sites";

export const ATTENTION_TITLE = "Χρειάζονται προσοχή";

/** The card's heading, which the header's «Δείτε» link moves the focus to (UXF2-B12-E, B1-09). */
export const ATTENTION_HEADING_ID = "cp-attention-heading";
export const SEE_ATTENTION_LABEL = "Δείτε";

/** True while no key is saved: the key line is then a problem message and its «Ρυθμίσεις δημοσίευσης…» button is a «fix this» link (RS-UX-REDUNDANT RD-01). */
export function keyLineNeedsSettings(settings: SecretsStatus): boolean {
  return !settings.configured && !settings.busy;
}

/**
 * The header's key line (B1-09, B1-10): with no key saved it says so in one sentence, so the «Ρυθμίσεις δημοσίευσης…»
 * button beside it is never bare; otherwise the settings' own status line. It is the only place that says the key is
 * not saved: the card has no row for it (UXF3-C14-R, C1-07).
 */
export function dashboardHeaderLine(settings: SecretsStatus): string {
  if (keyLineNeedsSettings(settings)) return ui("Κλειδί Cloudflare: δεν έχει αποθηκευτεί· χωρίς αυτό δεν γίνεται δημοσίευση ούτε αντίγραφο ασφαλείας στο GitHub.");
  return dashboardSettingsLine(settings);
}

/**
 * The header's count line before «Δείτε»: how many things wait in «Χρειάζονται προσοχή»; `null` when none does.
 */
export function dashboardAttentionLine(rows: readonly AttentionRow[]): string | null {
  const count = rows.length;
  if (count === 0) return null;
  return count === 1 ? ui("1 θέμα χρειάζεται προσοχή:") : ui("{count} θέματα χρειάζονται προσοχή:", { count });
}

/**
 * Why a site's build needs the Owner: it ended without deploying («Νέα κατασκευή»), Cloudflare never started it («Νέα κατασκευή»), or
 * Cloudflare refused its build key, deleted or rolled (a new key in «Επισκευή δημοσίευσης…», RS-SCALE-08: «Νέα κατασκευή» cannot help).
 */
export type BuildProblem = "failed" | "not_started" | "key_refused";

export const BUILD_PROBLEM_LABELS: Readonly<Record<BuildProblem, string>> = {
  failed: "Η κατασκευή απέτυχε",
  not_started: "Το Cloudflare δεν ξεκίνησε κατασκευή",
  key_refused: "Το κλειδί κατασκευής του ιατρού δεν γίνεται δεκτό από το Cloudflare (διαγράφηκε ή άλλαξε)· χρειάζεται νέο κλειδί",
};

/** The build problem a status check found (what «Νέα κατασκευή» fixes), or `null` when there is none. */
export function buildProblemOf(status: Pick<PublishStatus, "badge" | "build" | "buildKeyRefused">): BuildProblem | null {
  if (!canRetryBuild(status)) return null;
  if (status.buildKeyRefused) return "key_refused";
  return status.build?.state === "not_started" ? "not_started" : "failed";
}

export type AttentionRow =
  /** The saved key lacks `missing` of the permissions the editor needs. */
  | { readonly kind: "keyPermissions"; readonly missing: number }
  | { readonly kind: "build"; readonly slug: string; readonly displayName: string; readonly problem: BuildProblem }
  /** After an upgrade, `differing` page views of the live site differ from the build checked before the push. */
  | { readonly kind: "liveDiffers"; readonly slug: string; readonly displayName: string; readonly differing: number }
  /** `count` sites that are set up here have no GitHub backup yet (said once here, not on every row: UXF-24); `names` are their names, in the list's order. */
  | { readonly kind: "noBackup"; readonly count: number; readonly names: readonly string[]; readonly slugs: readonly string[] };

/**
 * What the no-backup line's button does (B1-08): one site → its «Αντίγραφο ασφαλείας (GitHub)» status opens on the dashboard,
 * the editor's own dialog with «Αντίγραφο ασφαλείας τώρα»; several → the list shows just those sites.
 */
export function noBackupActionId(row: Extract<AttentionRow, { kind: "noBackup" }>): "openBackup" | "filter" {
  return row.count === 1 ? "openBackup" : "filter";
}
/** It opens that dialog, whose own button sends the backup: hence the dots (UXF2-B12-F review F1). */
export const OPEN_BACKUP_LABEL = "Αντίγραφο ασφαλείας τώρα…";
export const SEE_THEM_LABEL = "Δείτε τα";

/**
 * A first backup goes out `BACKUP_DELAY_MS` after the first publish and, when it fails, again after `BACKUP_RETRY_MS`
 * (`publish/backup-queue.ts`, a server module: a test pins this copy to it). A site published more recently than this
 * is only waiting its turn, so it is not counted.
 */
export const BACKUP_DUE_MS = 8 * 60 * 1000;
/** The names a no-backup line spells out before it says «και N ακόμη». */
const NO_BACKUP_NAMES_SHOWN = 3;

/** The key's row: how many permissions it lacks (unknown groups say nothing: never read yet). A key not saved is the header's sentence, not a row. */
function keyRows(settings: SecretsStatus): AttentionRow[] {
  if (!settings.configured) return [];
  if (!settings.keyPermissionGroups) return [];
  const report = keyPermissionReport(settings.keyPermissionGroups, REQUIRED_KEY_PERMISSIONS);
  const missing = report.ticks.filter((tick) => !tick.granted).length;
  return missing > 0 ? [{ kind: "keyPermissions", missing }] : [];
}

/**
 * The sites with no GitHub backup yet: set up here (they have a repository), never backed up, and no failure of their
 * own to name (a failing backup says why on its row), and not just published (`BACKUP_DUE_MS`). The header's «key not
 * saved» sentence already says no backup goes out without it.
 */
function backupRows(
  sites: readonly Pick<SiteSummary, "slug" | "displayName" | "readOnly" | "broken">[],
  settings: SecretsStatus,
  infoOf: (slug: string) => SitePublishInfo,
  factsReadAt: number,
): AttentionRow[] {
  const due = sitesWithoutBackup(sites, settings, infoOf).filter(({ publishedAt }) => Number.isNaN(publishedAt) || factsReadAt - publishedAt >= BACKUP_DUE_MS);
  const names = due.map(({ site }) => site.displayName);
  return names.length > 0 ? [{ kind: "noBackup", count: names.length, names, slugs: due.map(({ site }) => site.slug) }] : [];
}

/** The sites that are set up here and have no backup and no failure of their own, with the time of their last publish (`NaN`: unknown). */
function sitesWithoutBackup(
  sites: readonly Pick<SiteSummary, "slug" | "displayName" | "readOnly" | "broken">[],
  settings: SecretsStatus,
  infoOf: (slug: string) => SitePublishInfo,
): { site: Pick<SiteSummary, "slug" | "displayName">; publishedAt: number }[] {
  if (!settings.configured) return [];
  const found: { site: Pick<SiteSummary, "slug" | "displayName">; publishedAt: number }[] = [];
  for (const site of sites) {
    if (!canPublish(site)) continue;
    const info = infoOf(site.slug);
    if (!info.provisioned || info.lastBackupAt !== null || info.backupProblem !== null) continue;
    found.push({ site, publishedAt: info.lastPublishedAt ? Date.parse(info.lastPublishedAt) : Number.NaN });
  }
  return found;
}

/**
 * When the first site still within its backup wait (`BACKUP_DUE_MS`) becomes due, or `null` when none waits. The facts
 * were read at `factsReadAt`: the page reads them once more at that time, so a backup made meanwhile is seen and no
 * «Χωρίς αντίγραφο» line shows for it (UXF-24 re-review N2).
 */
export function nextBackupDueAt(
  sites: readonly Pick<SiteSummary, "slug" | "displayName" | "readOnly" | "broken">[],
  settings: SecretsStatus,
  infoOf: (slug: string) => SitePublishInfo,
  factsReadAt: number,
): number | null {
  const dueTimes = sitesWithoutBackup(sites, settings, infoOf)
    .filter(({ publishedAt }) => !Number.isNaN(publishedAt) && factsReadAt - publishedAt < BACKUP_DUE_MS)
    .map(({ publishedAt }) => publishedAt + BACKUP_DUE_MS);
  return dueTimes.length > 0 ? Math.min(...dueTimes) : null;
}

function liveDifferRows(sites: readonly Pick<SiteSummary, "slug" | "displayName">[], infoOf: (slug: string) => SitePublishInfo): AttentionRow[] {
  return sites.flatMap(({ slug, displayName }): AttentionRow[] => {
    const differing = infoOf(slug).liveDiffering;
    return differing === undefined ? [] : [{ kind: "liveDiffers", slug, displayName, differing }];
  });
}

/** The button of that row: the pictures of the differing views. */
export const SEE_PICTURES_LABEL = "Εικόνες…";

/** The row's sentence, which also opens its pictures' screen. */
export function liveDiffersSentence(name: string, count: number): string {
  return ui("{name}: μετά την αναβάθμιση, {count} προβολές του δημοσιευμένου ιστότοπου διαφέρουν.", { name, count });
}

/**
 * Every row, the key first. `problems` holds the build problems the status checks of this page found, per site;
 * a site that cannot publish from here (linked, broken) never has one. `infoOf` (the publishing facts) adds the one «Χωρίς αντίγραφο ασφαλείας» row.
 */
export function attentionRows(
  sites: readonly Pick<SiteSummary, "slug" | "displayName" | "readOnly" | "broken">[],
  settings: SecretsStatus,
  problems: Readonly<Record<string, BuildProblem | null | undefined>>,
  infoOf?: (slug: string) => SitePublishInfo,
  /** When the facts `infoOf` answers with were read: the backup wait counts from then, not from the page's clock (UXF-24 re-review N2). */
  factsReadAt: number = Date.now(),
): AttentionRow[] {
  const publishable = sites.filter((site) => canPublish(site));
  const rows = keyRows(settings);
  for (const site of publishable) {
    const problem = problems[site.slug];
    if (problem) rows.push({ kind: "build", slug: site.slug, displayName: site.displayName, problem });
  }
  if (infoOf) rows.push(...liveDifferRows(publishable, infoOf));
  if (infoOf) rows.push(...backupRows(sites, settings, infoOf, factsReadAt));
  return rows;
}

/** «Νέο κλειδί…» of a row whose build key was refused: it opens «Επισκευή δημοσίευσης…» of that site. */
export const REPAIR_KEY_LABEL = "Νέο κλειδί…";
/** The queue through the refused keys: the repair dialog of the first, then of the next once the first is repaired. */
export const REPAIR_IN_TURN_LABEL = "Επισκευή με τη σειρά ({count})";
/** The printable one-page sheet (Greek and English) the Doctor follows to make a new key (`build-key-sheet.ts`); «…»: it opens the print dialog (R-182). */
export const PRINT_SHEET_LABEL = "Εκτύπωση οδηγίας κλειδιού κατασκευής…";
/** The fleet check's command and its result sentences (the «Περισσότερα» menu and the command search). */
export const KEY_CHECK_LABEL = "Έλεγχος κλειδιών κατασκευής";
export const KEY_CHECK_STOP_LABEL = "Διακοπή ελέγχου κλειδιών";
/** The stop button beside the running check's progress (the menu item above is its second way, UXF-24). */
export const KEY_CHECK_STOP_BUTTON_LABEL = "Διακοπή ελέγχου";
export const KEY_CHECK_HINT = "Ρωτά το Cloudflare για κάθε ιστότοπο αν η τελευταία κατασκευή απέτυχε επειδή το κλειδί κατασκευής του ιατρού δεν γίνεται δεκτό· δεν αλλάζει τίποτα.";

/** The sites whose build key was refused, in the list's order: the queue «Επισκευή με τη σειρά» walks (RS-SCALE-08). */
export function buildKeyQueue(rows: readonly AttentionRow[]): string[] {
  return rows.flatMap((row) => (row.kind === "build" && row.problem === "key_refused" ? [row.slug] : []));
}

/** The row's sentence. */
export function attentionSentence(row: AttentionRow): string {
  if (row.kind === "liveDiffers") return liveDiffersSentence(row.displayName, row.differing);
  if (row.kind === "keyPermissions") {
    return row.missing === 1
      ? ui("Κλειδί Cloudflare: λείπει 1 άδεια.")
      : ui("Κλειδί Cloudflare: λείπουν {count} άδειες.", { count: row.missing });
  }
  if (row.kind === "noBackup") {
    const shown = row.names.slice(0, NO_BACKUP_NAMES_SHOWN).join(", ");
    const more = row.names.length - NO_BACKUP_NAMES_SHOWN;
    const sites = more > 0 ? ui("{names} και {count} ακόμη", { names: shown, count: more }) : shown;
    return row.count === 1
      ? ui("Χωρίς αντίγραφο ασφαλείας: 1 ιστότοπος ({sites}). Το αυτόματο αντίγραφο δεν έγινε· πατήστε για να το κάνετε τώρα.", { sites })
      : ui("Χωρίς αντίγραφο ασφαλείας: {count} ιστότοποι ({sites}).", { count: row.count, sites });
  }
  return ui(BUILD_PROBLEM_LABELS[row.problem]);
}

/** «Δείτε τη λίστα» of the key's rows: it opens «Ρυθμίσεις δημοσίευσης…» at its tick-list. */
export const SEE_LIST_LABEL = "Δείτε τη λίστα";

/** A site's last publish this recent is checked once when the dashboard opens, so a failed build shows here. */
export const ARRIVAL_CHECK_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * The sites whose build the dashboard asks about when it opens (read-only status checks, one at a time): published
 * from here within `ARRIVAL_CHECK_WINDOW_MS` and online. Older publishes were seen by then.
 */
export function sitesToCheckOnArrival(
  sites: readonly Pick<SiteSummary, "slug" | "readOnly" | "broken">[],
  infoOf: (slug: string) => SitePublishInfo,
  now: number,
): string[] {
  return sites
    .filter((site) => {
      if (!canPublish(site)) return false;
      const info = infoOf(site.slug);
      if (!info.provisioned || info.offline || !info.lastPublishedAt) return false;
      const publishedAt = Date.parse(info.lastPublishedAt);
      return Number.isFinite(publishedAt) && now - publishedAt <= ARRIVAL_CHECK_WINDOW_MS;
    })
    .map((site) => site.slug);
}

/** Why a fleet tool of «Περισσότερα» cannot act yet (UXF-28): shown under it, the item disabled. */
const NO_SETTINGS_REASON = NEEDS_SETTINGS_REASON;
const NO_UPGRADABLE_REASON = "Κανένας ιστότοπος δεν είναι έτοιμος για αναβάθμιση.";
const NO_CHECKABLE_REASON = "Κανένας δημοσιευμένος ιστότοπος για έλεγχο.";

/** What the dashboard knows that decides whether a fleet tool has anything to act on. */
interface FleetFacts {
  /** The publishing settings are saved on this computer. */
  settingsConfigured: boolean;
  /** Sites `bulkUpgradable` lists. */
  upgradableSites: number;
  /** Sites `sitesToCheckForBuildKey` lists. */
  checkableSites: number;
}

/**
 * The reason a fleet tool of «Περισσότερα» is disabled, or `null` when it can run. «Αναβάθμιση όλων…» and «Επαναφορά από
 * GitHub…» used to open and be refused by the server (an HTTP 409) when the settings were missing.
 */
export function fleetToolReason(tool: "upgradeAll" | "restoreBackup" | "keyCheck", facts: FleetFacts): string | null {
  if (tool === "keyCheck") return facts.checkableSites === 0 ? NO_CHECKABLE_REASON : null;
  if (!facts.settingsConfigured) return NO_SETTINGS_REASON;
  if (tool === "upgradeAll" && facts.upgradableSites === 0) return NO_UPGRADABLE_REASON;
  return null;
}

/**
 * The sites the fleet check «Έλεγχος κλειδιών κατασκευής» asks about, one at a time (read-only status checks): every
 * site that can publish from here, is set up and is online, however long ago it was published. A refused build key
 * hides until the next build fails, so the arrival check's one-day window would miss most of the fleet.
 */
export function sitesToCheckForBuildKey(
  sites: readonly Pick<SiteSummary, "slug" | "readOnly" | "broken">[],
  infoOf: (slug: string) => SitePublishInfo,
): string[] {
  return sites.filter((site) => canPublish(site) && infoOf(site.slug).provisioned && !infoOf(site.slug).offline).map((site) => site.slug);
}

/**
 * «Επισκευή με τη σειρά» as a small state machine: `queue` (the sites still to repair, the head being the one being
 * repaired), `awaiting` (the head's run was handed to the activity tray: its answer is awaited) and `pending` (the
 * next site, waiting until no dialog is open: a repair never opens over another dialog).
 */
export interface RepairState {
  readonly queue: readonly string[];
  readonly awaiting: string | null;
  readonly pending: string | null;
}

export type RepairEvent =
  /** «Επισκευή με τη σειρά»: the queue starts and its first site opens. */
  | { kind: "start"; queue: readonly string[] }
  /** The head's repair dialog closed because its confirm button handed the run to the tray: not giving up, the answer is awaited. */
  | { kind: "handedOff"; slug: string }
  /** A repair dialog closed without a hand-off: the Owner gave up and the queue ends. */
  | { kind: "closed"; slug: string }
  /** The tray's answer of an operation on `slug`: it moves the queue on only if it is the repair that was handed over. */
  | { kind: "trayAnswered"; slug: string; dialogOpen: boolean }
  /** The answer of a repair run inside its own dialog (step by step): it moves the queue on when `slug` is the head. */
  | { kind: "dialogAnswered"; slug: string; dialogOpen: boolean }
  /** No publishing flow and no dashboard dialog is open any more: a waiting repair opens. */
  | { kind: "dialogsClosed" };

/** The state after `event`, and the site whose repair dialog opens now (`open`), if any. */
export function repairStep(state: RepairState, event: RepairEvent): { state: RepairState; open: string | null } {
  const unchanged = { state, open: null };
  const idle: RepairState = { queue: [], awaiting: null, pending: null };
  const advance = (dialogOpen: boolean) => {
    const rest = state.queue.slice(1);
    const next = rest[0] ?? null;
    if (next === null) return { state: idle, open: null };
    if (dialogOpen) return { state: { queue: rest, awaiting: null, pending: next }, open: null };
    return { state: { queue: rest, awaiting: null, pending: null }, open: next };
  };
  switch (event.kind) {
    case "start":
      return { state: { queue: [...event.queue], awaiting: null, pending: null }, open: event.queue[0] ?? null };
    case "handedOff":
      return state.queue[0] === event.slug ? { state: { ...state, awaiting: event.slug }, open: null } : unchanged;
    case "closed":
      return state.queue[0] === event.slug ? { state: idle, open: null } : unchanged;
    case "trayAnswered":
      return state.awaiting === event.slug && state.queue[0] === event.slug ? advance(event.dialogOpen) : unchanged;
    case "dialogAnswered":
      return state.queue[0] === event.slug ? advance(event.dialogOpen) : unchanged;
    case "dialogsClosed":
      return state.pending === null ? unchanged : { state: { ...state, pending: null }, open: state.pending };
  }
}

/** The progress is read out once, when the check starts; the count that follows is shown but not announced per site (UXF-24). */
export function keyCheckAnnounced(done: number): boolean {
  return done === 0;
}

/** The fleet check's progress, shown while it runs. */
export function keyCheckProgress(done: number, total: number): string {
  return ui("Έλεγχος κλειδιών κατασκευής: {done}/{total}…", { done, total });
}

/** The fleet check was stopped after `done` of `total` sites. */
export function keyCheckStoppedSentence(done: number, total: number): string {
  return ui("Ο έλεγχος κλειδιών διακόπηκε στους {done} από {total} ιστότοπους.", { done, total });
}

/** «Ελέγχθηκε/Ελέγχθηκαν {checked} από {total}· {failed} δεν ελέγχθηκε/ελέγχθηκαν…»: one or several on each side. */
function couldNotCheckSentence(checked: number, total: number, failed: number): string {
  const values = { checked, total, failed };
  if (checked === 1) {
    return failed === 1
      ? ui("Ελέγχθηκε {checked} από {total}· {failed} δεν ελέγχθηκε, δοκιμάστε ξανά.", values)
      : ui("Ελέγχθηκε {checked} από {total}· {failed} δεν ελέγχθηκαν, δοκιμάστε ξανά.", values);
  }
  return failed === 1
    ? ui("Ελέγχθηκαν {checked} από {total}· {failed} δεν ελέγχθηκε, δοκιμάστε ξανά.", values)
    : ui("Ελέγχθηκαν {checked} από {total}· {failed} δεν ελέγχθηκαν, δοκιμάστε ξανά.", values);
}

/**
 * The fleet check's result: how many sites were asked (`checked` of `total`; the others could not be read and are
 * tried again) and how many of those need a new key. «No problem» is never said while some sites were not asked.
 */
export function keyCheckSentence(total: number, checked: number, refused: number): string {
  if (total === 0) return ui("Δεν υπάρχει ιστότοπος για έλεγχο: κανένας δεν έχει δημοσιευτεί και είναι ορατός στο κοινό.");
  const failed = total - checked;
  const parts: string[] = [];
  if (failed > 0) parts.push(couldNotCheckSentence(checked, total, failed));
  else parts.push(checked === 1 ? ui("Ελέγχθηκε 1 ιστότοπος.") : ui("Ελέγχθηκαν {checked} ιστότοποι.", { checked }));
  if (refused > 0) {
    parts.push(refused === 1 ? ui("1 χρειάζεται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).") : ui("{refused} χρειάζονται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).", { refused }));
  } else if (failed === 0) {
    parts.push(checked === 1 ? ui("Δεν έχει πρόβλημα με το κλειδί κατασκευής.") : ui("Κανένας δεν έχει πρόβλημα με το κλειδί κατασκευής."));
  }
  return parts.join(" ");
}
