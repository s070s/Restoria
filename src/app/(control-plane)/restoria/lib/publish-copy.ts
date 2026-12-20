/**
 * The publishing UI's words and small decisions (plan 35, DESIGN §3 «Greek UI», §2 settings, §7 backup; work
 * package WP7), pure so a node test pins them: what a site card says about publishing (its badge, its backup
 * line, its button and its ⋯ menu), the header's commands, the settings status line, and how a plan or a status
 * is put into Greek sentences.
 *
 * Imported by client components, so it imports **types only** from server modules (`control-plane-gate.test.ts`).
 */
import type { ConfirmOptions } from "@/app/admin/dialogs";
import { changeSentence, elapsedPhrase, formatHistoryDate } from "@/lib/history";
import type { AuditEntry } from "../publish/audit";
// Client-safe (no server import): the one list of the audit log's action lines.
import { auditActionKind, auditCallParts, auditCommandParts, liveCompareSkipOf, type AuditActionKind, type AuditProvider, type LiveCompareSkip } from "../publish/audit-actions";
import type { SecretsStatus } from "../publish/secrets";
import type { RollbackVersion } from "../publish/site-rollback";
import {
  PUBLISH_BADGE_LABELS,
  type OperationDone,
  type OperationPlan,
  type PublishBadge,
  type PublishOperation,
  type PublishStatus,
  type StepReport,
} from "../publish/types";
import { FIRST_WAVE_SITES } from "./bulk-upgrade";
import { deleteDialog, SITE_CARD_ACTION_LABELS } from "./dashboard-copy";
import { ACCOUNT_ID } from "./deploy-settings";
import type { SiteSummary } from "./sites";
import { ui } from "@/lib/ui-text";

/** What the dashboard and the editor know about a site's publishing without asking Cloudflare or GitHub: the
 *  `site.json` `deploy` block, cut to what the UI shows (`publish-overview.ts` builds it). No secret, no token. */
export interface SitePublishInfo {
  /** The site has its repository, its Cloudflare account and its Worker (what every operation but the first needs). */
  readonly provisioned: boolean;
  /** The site's own Cloudflare account, once chosen («Πρώτη δημοσίευση…»). */
  readonly accountId: string | null;
  readonly url: string | null;
  /** `https://github.com/<org>/<slug>`, once the repository exists (backup or publishing). */
  readonly repoUrl: string | null;
  readonly offline: boolean;
  /** The local revision last published; `null` before the first publish. */
  readonly publishedRevision: number | null;
  /** When the GitHub backup last pushed (DESIGN §7), else `null`. */
  readonly lastBackupAt: string | null;
  /** Why the last backup attempt failed (offline, signed out, not configured…), while it waits to retry; else `null`. */
  readonly backupProblem: string | null;
  /** The command a technician runs for `backupProblem` (UXF-18), else `null`. */
  readonly backupTechnician: string | null;
  /** The last publish was a test publish (`deploy.test`): the card says «Δοκιμαστική» and the dialogs start ticked. */
  readonly test: boolean;
  /** The account a client preset named (`site.json` `handoff`, plan 36 task 6): «Πρώτη δημοσίευση…» starts on it. */
  readonly suggestedAccountId?: string | null;
  /** An existing site attached here («Επεξεργασία εδώ…»): its publish is a push to `main`. */
  readonly attached?: boolean;
  /** Why «Επαναφορά έκδοσης…» and «Απόκρυψη από το κοινό…» are off (an attached site the key cannot reach), else absent. */
  readonly cloudflareProblem?: string | null;
  /** Why «Αναβάθμιση μηχανής…» is off for an attached site, else absent. */
  readonly upgradeProblem?: string | null;
  /** The site's Worker in its Cloudflare account, once named («Πελάτες», plan 39 task 6); absent before. */
  readonly workerName?: string | null;
  /** When this editor last pushed a publish (`deploy.github.lastPublishedAt`); absent before the first. */
  readonly lastPublishedAt?: string | null;
  /** The custom domain once connected (`deploy.domain`); absent before (the spam check needs it, UXF2-B5-C). */
  readonly domain?: string | null;
  /** The verified engine «Επαναφορά προηγούμενης μηχανής…» goes back to (`previousVerifiedEngine`); absent when none. */
  readonly previousEngine?: string | null;
  /** How many page views of the live site differed after the last upgrade (RS-UPG-SAFE); absent when none did. */
  readonly liveDiffering?: number;
}

/** A site with no `deploy` block at all. */
export const UNPUBLISHED_INFO: SitePublishInfo = {
  provisioned: false,
  accountId: null,
  url: null,
  repoUrl: null,
  offline: false,
  publishedRevision: null,
  lastBackupAt: null,
  backupProblem: null,
  backupTechnician: null,
  test: false,
};

/** Every publishing fact of the workspace the dashboard needs, keyed by site folder name. */
export interface PublishOverview {
  readonly settings: SecretsStatus;
  readonly sites: Readonly<Record<string, SitePublishInfo>>;
  /** The free space of the disk the editor writes to (`publish/disk-budget.ts`); absent or `null` when it cannot be read. */
  readonly disk?: DiskStatus | null;
}

/** The free space on the drive holding the sites and their working copies, and the limit under which the dashboard warns. */
export interface DiskStatus {
  readonly freeBytes: number;
  readonly limitBytes: number;
}

const BYTES_PER_GB = 1024 ** 3;

/**
 * The free-space limit (RS-SCALE-06, DEVELOPER-GUIDE §9). About 0.4 GB is what one site needs at its busiest, a shallow
 * working copy with its build output (measured: 0.14 + 0.12 + 0.11 GB image cache), and about 0.13 GB is what each new
 * site keeps for good (site folder and backup history). 20 GB holds a «Αναβάθμιση όλων…» wave of 3 builds (3 × 0.4 =
 * 1.2 GB), 100 new sites (100 × 0.13 = 13 GB) and the copies of 41 sites waiting for their upgrade in a bulk run
 * (41 × 0.14 = 5.7 GB; the sweep removes the rest): 1.2 + 13 + 5.7 = 19.9 GB. Under it the PC is better cleaned before
 * the next publish.
 */
export const MIN_FREE_DISK_GB = 20;

export const DISK_LOW_SENTENCE =
  "Ο ελεύθερος χώρος του δίσκου είναι μόνο {free} GB, κάτω από το όριο των {limit} GB· ελευθερώστε χώρο, αλλιώς οι δημοσιεύσεις και τα αντίγραφα ασφαλείας μπορεί να αποτύχουν.";

/** The warning sentence in the interface language when the free space is under the limit, else `null` (also when unknown). */
export function diskLowSentence(disk: DiskStatus | null | undefined): string | null {
  if (!disk || disk.freeBytes >= disk.limitBytes) return null;
  return ui(DISK_LOW_SENTENCE, { free: Math.floor(disk.freeBytes / BYTES_PER_GB), limit: Math.floor(disk.limitBytes / BYTES_PER_GB) });
}

/** The editor polls the status this often, and only while the site is building (DESIGN §3 «Status»). */
export const STATUS_POLL_MS = 10_000;

// ---------------------------------------------------------------------------------------------------------
// Labels (DESIGN §3 «Greek UI», verbatim)

export const PUBLISH_LABEL = "Δημοσίευση";
export const FIRST_PUBLISH_LABEL = "Πρώτη δημοσίευση…";
/** «Πρώτη δημοσίευση…» on a phone's task bar, where the full words do not fit beside ↶ ↷, «Περισσότερα» and the badge. */
export const FIRST_PUBLISH_PHONE_LABEL = "Δημοσίευση…";
export const SETTINGS_LABEL = "Ρυθμίσεις δημοσίευσης…";

/** «Ρυθμίσεις δημοσίευσης…» as a sentence names it: also «των Ρυθμίσεων δημοσίευσης…», and the English «Publish settings…». */
const SETTINGS_NAME = /Ρυθμίσε(?:ις|ων) δημοσίευσης|Publish settings/i; // ui-text-keep: a match key, never shown

/**
 * Whether one of the messages names the «Ρυθμίσεις δημοσίευσης…» dialog, so the dialog showing it offers a button that
 * opens it (RS-UX-FIX-04, UX-022): a sentence that sends the Owner to a place must not leave them to find it.
 */
export function namesPublishSettings(messages: readonly (string | null | undefined)[]): boolean {
  return messages.some((message) => Boolean(message) && (SETTINGS_NAME.test(message as string) || SETTINGS_NAME.test(ui(message as string))));
}
export const UPGRADE_ALL_LABEL = "Αναβάθμιση όλων…";
export const RESTORE_FROM_GITHUB_LABEL = "Επαναφορά από GitHub…";
export const REBUILD_LABEL = "Νέα κατασκευή";
export const IMPORT_REMOTE_LABEL = "Λήψη αλλαγών";
export const STEP_BY_STEP_LABEL = "Βήμα-βήμα";
/**
 * The operations whose route runs one step and answers the new plan when the request says `stepByStep`
 * (`provision.ts`, `site-offline.ts`). The others run every step, so the dialog must not offer the choice for them.
 */
const STEP_BY_STEP_OPERATIONS: readonly PublishOperation[] = ["provision", "offline"];

/** Whether the plan of `operation` honours «Βήμα-βήμα». */
export function offersStepByStep(operation: PublishOperation): boolean {
  return STEP_BY_STEP_OPERATIONS.includes(operation);
}
/** A refused publish's fields (plan 39 task 2b): each opens the editor at itself. */
export const GO_TO_FIELD_LABEL = "Μετάβαση";
export const FIELD_LINKS_INTRO =
  "Πεδία προς διόρθωση. Το «Μετάβαση» ανοίγει τον επεξεργαστή στο πεδίο· μετά τη διόρθωση πατήστε ξανά το ίδιο κουμπί στην κάρτα του ιστότοπου.";

/** The same list inside the editor: «Μετάβαση» opens the field there, and the publish button is the editor's own (UXF2-B5-A, B5-33). */
export const FIELD_LINKS_EDITOR_INTRO =
  "Πεδία προς διόρθωση. Το «Μετάβαση» ανοίγει το πεδίο εδώ· μετά τη διόρθωση πατήστε ξανά «Δημοσίευση».";

/** The same list under a plan's warnings (sale audit C3, C5): the publish may go on, the fields are only worth a look. */
export const WARNING_LINKS_INTRO =
  "Πεδία με προειδοποίηση. Το «Μετάβαση» ανοίγει τον επεξεργαστή στο πεδίο· η δημοσίευση μπορεί να συνεχιστεί και χωρίς διόρθωση.";

// «Δοκιμαστική δημοσίευση» (the operator's request, plan 35): a site made from the example can be published to try it.
export const TEST_PUBLISH_LABEL = "Δοκιμαστική δημοσίευση";
/** The menu entry and the list's button that open the publish plan with that box ticked (UXF2-B5-A). */
export const TEST_PUBLISH_COMMAND_LABEL = "Δοκιμαστική δημοσίευση…";
export const DOCTOR_KEY_LABEL = "Κλειδί κατασκευής του ιατρού";
export const DOCTOR_KEY_HINT =
  "Μόνο όταν το βήμα «Κλειδί κατασκευής του ιστότοπου» το ζητά, ή για να αντικαταστήσετε ένα κλειδί που δεν δουλεύει. Δεν αποθηκεύεται πουθενά· πηγαίνει κατευθείαν στο Cloudflare.";
export const DOCTOR_KEY_CHECK = "Έλεγχος κλειδιού";
/** The fold that holds the key field while no step asks for it (UXF2-B5-F, B5-15). */
export const DOCTOR_KEY_FOLD_LABEL = "Έχω νέο κλειδί από τον ιατρό";
/** The refusal's `field` for a Doctor's key Cloudflare did not accept. */
const DOCTOR_KEY_FIELD = "doctorBuildKey";
/** The provision step that needs the Doctor's key (`provision-steps.ts`, «Κλειδί κατασκευής του ιστότοπου»). */
const DOCTOR_KEY_STEP_ID = "P3";

/**
 * Whether the Doctor's key field is drawn open: its step asks for it, the refusal names it, or a key went with the
 * request this plan or refusal answers (`sent`: a key just checked stays in view when the plan says the step is done).
 * Else it is in a closed fold, so a first publish does not show a password box nobody needs. Decided per answer, never
 * per keystroke: a field that switched between fold and no fold while typed in would be drawn anew and lose the focus.
 */
export function doctorKeyOpen(facts: { steps: readonly StepReport[]; field: string | null; sent: boolean }): boolean {
  if (facts.sent || facts.field === DOCTOR_KEY_FIELD) return true;
  return facts.steps.some((step) => step.id === DOCTOR_KEY_STEP_ID && step.state === "needs_you");
}

// A refused or lost operation (UXF2-B5-F, B5-12, B5-20)

/** The error line when a confirmed run got no answer at all: the action may or may not have run. */
export const LOST_ANSWER_MESSAGE = "Η ενέργεια μπορεί να έγινε· ελέγξτε την κατάσταση.";
/** «Έλεγχος ξανά» after a lost answer: the check that finds out what the action did. */
export const CHECK_STATUS_LABEL = "Έλεγχος κατάστασης";

/**
 * The error sentence of a failed request. A confirmed run whose answer never came (`status === null`) says the action
 * may have happened; a dry run that got none changed nothing, so it keeps the request's own words.
 */
export function operationErrorWords(failure: { status: number | null; message: string }, options: { confirmed: boolean }): string {
  return options.confirmed && failure.status === null ? LOST_ANSWER_MESSAGE : failure.message;
}

const REPAIR_DESCRIPTION =
  "Κάθε βήμα της πρώτης δημοσίευσης ελέγχεται ξανά, και όποιο λείπει ή άλλαξε γίνεται πάλι (π.χ. μετά από αλλαγή του κλειδιού κατασκευής). Πρώτα θα δείτε τι θα γίνει· τίποτα δεν αλλάζει πριν επιβεβαιώσετε.";
const FIRST_PUBLISH_DESCRIPTION =
  "Ο ιστότοπος δημοσιεύεται στον δικό του λογαριασμό Cloudflare. Πρώτα θα δείτε τι θα γίνει· τίποτα δεν αλλάζει πριν επιβεβαιώσετε.";
/** While publishing is not set up on this PC no plan can be shown, so the dialog does not promise one (B5-19). */
export const EVERY_PUBLISH_NEEDS_SETTINGS = "Κάθε δημοσίευση, και η δοκιμαστική, χρειάζεται πρώτα τις ρυθμίσεις δημοσίευσης αυτού του υπολογιστή (μία φορά).";
const NO_SETTINGS_DESCRIPTION = EVERY_PUBLISH_NEEDS_SETTINGS;

/** The menu label a provision dialog is named after: the repair, the test publish (opened from «Δοκιμαστική δημοσίευση…») or the first publish. */
export function provisionLabel(facts: { repair: boolean; test: boolean }): string {
  if (facts.repair) return PUBLISH_MENU_LABELS.provision;
  return facts.test ? TEST_PUBLISH_COMMAND_LABEL : FIRST_PUBLISH_LABEL;
}

/** The description of «Πρώτη δημοσίευση…» / «Επισκευή δημοσίευσης…» (`repair`) while the account form is shown. */
export function provisionDescription(facts: { repair: boolean; noSettings: boolean }): string {
  if (facts.noSettings) return NO_SETTINGS_DESCRIPTION;
  return facts.repair ? REPAIR_DESCRIPTION : FIRST_PUBLISH_DESCRIPTION;
}

/** The commands a refusal can send the Owner to (opened by the flows, the way the handover guide's buttons are). */
export type RefusalCommand = "publish" | "online" | "status";

/** The `busy` reasons whose way on is the site's status: a build under way, or another action holding the site (no reason). */
const BUSY_REASONS_FOR_STATUS: ReadonlySet<string | null> = new Set([null, "build_running"]);

/**
 * The command that is the next step after a refusal of `code` with the refusal's `reason` (`publish-status.ts` words
 * each code): not set up → the first publish, hidden from the public → showing it again, building or busy → the status.
 * A reason that names another cause keeps «Έλεγχος ξανά» (`null`): `not_provisioned` for an attached site the settings'
 * key cannot reach (its sentence says what to do, a first publish would not help), `busy` while Windows had not read the
 * settings yet or all sites are being upgraded (trying again is the way on).
 */
export function refusalNextStep(code: string | null, reason: string | null = null): { command: RefusalCommand; label: string } | null {
  if (code === "not_provisioned") return reason === null ? { command: "publish", label: FIRST_PUBLISH_LABEL } : null;
  if (code === "offline") return { command: "online", label: PUBLISH_MENU_LABELS.online };
  if (code === "busy") return BUSY_REASONS_FOR_STATUS.has(reason) ? { command: "status", label: PUBLISH_MENU_LABELS.status } : null;
  return null;
}
export const TEST_PUBLISH_HINT = "Για δοκιμές: τα στοιχεία του παραδείγματος δεν εμποδίζουν τη δημοσίευση· ο ιστότοπος ανοίγει σε όποιον έχει τη διεύθυνσή του, αλλά δεν εμφανίζεται στο Google.";
/** The card's badge, and the status dialog's line, while the last publish was a test one. */
const TEST_BADGE_LABEL = "Δοκιμαστική";
export const TEST_STATUS_LINE = "Δοκιμαστική: η τελευταία δημοσίευση έγινε χωρίς έλεγχο των στοιχείων του πελάτη και ο ιστότοπος είναι κρυφός από τις μηχανές αναζήτησης.";

/** The card's «Δοκιμαστική» badge: shown for a site set up here whose last publish was a test one, else `null`. */
export function testBadgeLabel(site: Pick<SiteSummary, "readOnly" | "broken">, info: Pick<SitePublishInfo, "provisioned" | "test">): string | null {
  return canPublish(site) && info.provisioned && info.test ? TEST_BADGE_LABEL : null;
}

/** The publishing commands of a site's ⋯ menu (and, the first four, of the editor's Αρχείο menu). */
export type PublishMenuAction =
  | "status"
  | "rollback"
  | "engineRollback"
  | "offline"
  | "online"
  | "upgrade"
  | "invite"
  | "provision"
  | "domain"
  | "brevoKey"
  | "openSite"
  | "openRepo"
  | "audit"
  | "handover";

export const PUBLISH_MENU_LABELS: Readonly<Record<PublishMenuAction, string>> = {
  status: "Κατάσταση δημοσίευσης…",
  rollback: "Επαναφορά έκδοσης…",
  // RS-UPG-SAFE: the engine before the last upgrade, with the site's content as it is now.
  engineRollback: "Επαναφορά προηγούμενης μηχανής…",
  offline: "Απόκρυψη από το κοινό…",
  online: "Επανεμφάνιση στο κοινό…",
  upgrade: "Αναβάθμιση μηχανής…",
  // Plan 39 task 1: «Συνεργάτες» invited into the Doctor's Cloudflare account.
  invite: "Πρόσκληση συνεργατών…",
  // Not a DESIGN label: the set-up run again on a site already set up (RUNBOOK §2c, a rotated deploy key).
  provision: "Επισκευή δημοσίευσης…",
  domain: "Σύνδεση τομέα…",
  // Plan 39 task 3: the newsletter's Brevo key, written into the site's own Worker.
  brevoKey: "Κλειδί Brevo…",
  openSite: "Προβολή δημοσιευμένου ιστότοπου",
  openRepo: "Προβολή αποθετηρίου στο GitHub",
  audit: "Αρχείο ενεργειών…",
  // Plan 36 task 6: every handover step of the site and where it stands.
  handover: "Οδηγός παράδοσης…",
};

/** The editor's Αρχείο menu items (DESIGN §3): the first publish until the site is set up; all shown, disabled
 *  for a linked, read-only folder. */
type EditorPublishAction = "publish" | "status" | "rollback" | "offline" | "online";

interface EditorPublishItem {
  readonly action: EditorPublishAction;
  readonly label: string;
  /** The publish button's words on a phone's task bar, when shorter than `label` (`SiteMenuItem.phoneLabel`). */
  readonly phoneLabel?: string;
  readonly disabled: boolean;
  /** Why the item is off, shown as its second line and read as its description (UXF-22); absent while it is on. */
  readonly hint?: string;
}

/** Why an item of the publish menu is off: a linked folder, a site not published yet, a hidden site, a key that cannot reach Cloudflare. */
export const PUBLISH_ITEM_REASONS = {
  readOnly: "Ο φάκελος είναι συνδεδεμένος μόνο για ανάγνωση",
  needsFirstPublish: "Χρειάζεται πρώτη δημοσίευση",
  hidden: "Ο ιστότοπος είναι κρυφός από το κοινό· πρώτα επανεμφανίστε τον",
} as const;

export function editorPublishItems(readOnly: boolean, info: SitePublishInfo): EditorPublishItem[] {
  const needsSetup = readOnly || !info.provisioned;
  // An attached site the settings' key cannot reach on Cloudflare: rollback and offline stay off (`cloudflareProblem`).
  const noCloudflare = Boolean(info.cloudflareProblem);
  const offlineAction: EditorPublishAction = info.offline ? "online" : "offline";
  const setupReason = readOnly ? PUBLISH_ITEM_REASONS.readOnly : PUBLISH_ITEM_REASONS.needsFirstPublish;
  const publishReason = readOnly ? setupReason : info.offline ? PUBLISH_ITEM_REASONS.hidden : null;
  const publishItem = info.provisioned
    ? { action: "publish" as const, label: PUBLISH_LABEL, reason: publishReason }
    : { action: "publish" as const, label: FIRST_PUBLISH_LABEL, phoneLabel: FIRST_PUBLISH_PHONE_LABEL, reason: publishReason };
  const items: { action: EditorPublishAction; label: string; phoneLabel?: string; reason: string | null }[] = [
    publishItem,
    { action: "status", label: PUBLISH_MENU_LABELS.status, reason: needsSetup ? setupReason : null },
    {
      action: "rollback",
      label: PUBLISH_MENU_LABELS.rollback,
      reason: needsSetup ? setupReason : info.offline ? PUBLISH_ITEM_REASONS.hidden : noCloudflare ? (info.cloudflareProblem ?? null) : null,
    },
    { action: offlineAction, label: PUBLISH_MENU_LABELS[offlineAction], reason: needsSetup ? setupReason : noCloudflare ? (info.cloudflareProblem ?? null) : null },
  ];
  return items.map(({ reason, ...item }) => (reason === null ? { ...item, disabled: false } : { ...item, disabled: true, hint: reason }));
}

// ---------------------------------------------------------------------------------------------------------
// «Επεξεργασία εδώ…» (plan 36): a linked read-only site becomes editable and publishable

export const ATTACH_LABEL = SITE_CARD_ACTION_LABELS.attach;
/** What the dialog says before anything happens. */
export const ATTACH_DESCRIPTION =
  "Ο ιστότοπος αντιγράφεται σε αυτόν τον υπολογιστή και γίνεται επεξεργάσιμος στη Restoria· ο φάκελος από τον οποίο ανοίχτηκε δεν αλλάζει ποτέ. Από εκεί και πέρα η «Δημοσίευση» αποθηκεύει τις αλλαγές στο αποθετήριο GitHub του ιστότοπου και η υπάρχουσα κατασκευή του στο Cloudflare τον δημοσιεύει· κρατά συνήθως 2–3 λεπτά. Πριν από κάθε δημοσίευση βλέπετε τι θα σταλεί και το επιβεβαιώνετε.";
/** What it needs first, said under the description. */
export const ATTACH_REQUIREMENTS =
  "Χρειάζονται αποθηκευμένες «Ρυθμίσεις δημοσίευσης…», ο υπολογιστής συνδεδεμένος στο GitHub με τον λογαριασμό τους, και ο φάκελος ενημερωμένος με το GitHub (αν δεν είναι, ζητήστε το από τον τεχνικό σας).";
export const ATTACH_CONFIRM_LABEL = "Σύνδεση";

/** What the dialog says once it is done, before the editor opens the site (now editable). */
export function attachedNotice(result: { repo: string; cloudflareAccess: boolean }, cloudflareProblem: string): string {
  const done = ui("Ο ιστότοπος συνδέθηκε με το αποθετήριο {repo} και είναι πλέον επεξεργάσιμος.", { repo: result.repo });
  return result.cloudflareAccess ? done : `${done} ${cloudflareProblem}`;
}

/** A site the workspace may publish: its own, writable and readable (a linked repository never is). */
export function canPublish(site: Pick<SiteSummary, "readOnly" | "broken">): boolean {
  return !site.readOnly && !site.broken;
}

/** The card's publishing button: «Δημοσίευση» once set up, «Πρώτη δημοσίευση…» before; none for a linked site,
 *  nor while the site is offline (publishing is refused then; its menu offers «Επανεμφάνιση στο κοινό…»). */
export function publishButtonLabel(site: Pick<SiteSummary, "readOnly" | "broken">, info: SitePublishInfo): string | null {
  if (!canPublish(site) || info.offline) return null;
  return info.provisioned ? PUBLISH_LABEL : FIRST_PUBLISH_LABEL;
}

/** Why publishing cannot finish yet while no publish settings are saved (UXF2-B12-F, B1-26); the button stays on and opens the explaining dialog (AUD-09-a-007). */
export const NEEDS_SETTINGS_REASON = "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.";
/** The short form under the button of each row: the sentence above is said once, in «Χρειάζονται προσοχή». */
export const NEEDS_SETTINGS_SHORT = "Χρειάζονται ρυθμίσεις";

/** The row's publish button as it is drawn: its label, and the reason shown beside it until the settings are saved. It is never off. */
interface PublishButtonState {
  readonly label: string;
  readonly reason: string | null;
}

export function publishButtonState(site: Pick<SiteSummary, "readOnly" | "broken">, info: SitePublishInfo, settingsConfigured: boolean): PublishButtonState | null {
  const label = publishButtonLabel(site, info);
  if (label === null) return null;
  return { label, reason: settingsConfigured ? null : NEEDS_SETTINGS_REASON };
}

/**
 * The menu's three parts (UXF2-B12-F, B1-07), in the order they are drawn: what is done often, what is done rarely, and
 * what changes the live site (just above «Μεταφορά στον κάδο…»). Each lists its items in this order.
 */
const DAILY_ACTIONS: readonly PublishMenuAction[] = ["status", "openSite", "openRepo", "handover", "audit"];
const RARE_ACTIONS: readonly PublishMenuAction[] = ["domain", "invite", "brevoKey", "upgrade", "provision"];
const SITE_CHANGING_ACTIONS: readonly PublishMenuAction[] = ["rollback", "engineRollback", "online", "offline"];
/** The three parts in order; a test keeps every action in exactly one of them, so a new one never drops out of the menu. */
export const PUBLISH_MENU_PARTS: readonly (readonly PublishMenuAction[])[] = [DAILY_ACTIONS, RARE_ACTIONS, SITE_CHANGING_ACTIONS];
/** The items drawn in the danger colour: they take the live site back or down. «Επανεμφάνιση» only puts it back, so it is not one. */
export const DANGEROUS_PUBLISH_ACTIONS: readonly PublishMenuAction[] = ["rollback", "engineRollback", "offline"];

/** `publishMenuActions` in its three parts; a part with no item is left out. */
export function publishMenuGroups(site: Pick<SiteSummary, "readOnly" | "broken">, info: SitePublishInfo): PublishMenuAction[][] {
  const offered = publishMenuActions(site, info);
  const groups = PUBLISH_MENU_PARTS.map((order) => order.filter((action) => offered.includes(action)));
  return groups.filter((group) => group.length > 0);
}

/** The ways back of a site that is not hidden: a Worker version, and the engine before the last upgrade when one is verified. */
function rollbackActions(info: SitePublishInfo): PublishMenuAction[] {
  if (info.offline) return [];
  return info.previousEngine ? ["rollback", "engineRollback"] : ["rollback"];
}

/** The publishing items of a card's ⋯ menu, in order. A site not set up yet offers only its handover guide and its log
 *  (and its backup repository, once it has one); a linked or broken site offers none. */
export function publishMenuActions(site: Pick<SiteSummary, "readOnly" | "broken">, info: SitePublishInfo): PublishMenuAction[] {
  if (!canPublish(site)) return [];
  if (!info.provisioned) return info.repoUrl ? ["handover", "openRepo", "audit"] : ["handover", "audit"];
  if (info.attached) return attachedMenuActions(info);
  const actions: PublishMenuAction[] = ["status", ...rollbackActions(info)];
  // An offline site keeps «Απόκρυψη από το κοινό…» too: the status may find it reachable again, and it closes it again.
  actions.push(...(info.offline ? (["online", "offline"] as const) : (["offline"] as const)), "upgrade", "invite");
  // An offline site has its domain detached on purpose: «Σύνδεση τομέα…» would attach it again (`connectSiteDomain` refuses).
  actions.push("provision", ...(info.offline ? [] : (["domain"] as const)), "brevoKey");
  if (info.url && !info.offline) actions.push("openSite");
  if (info.repoUrl) actions.push("openRepo");
  actions.push("handover", "audit");
  return actions;
}

/**
 * An attached site's menu (plan 56): everything but the set-up run («Επισκευή δημοσίευσης…», whose P-steps would make a
 * second Worker and repository) and «Πρόσκληση συνεργατών…». Its Worker and build were made outside Restoria, so
 * `publishActionProblem` says in one sentence when an item cannot run: the key cannot reach its Cloudflare account, or
 * (the engine upgrade) its Worker and repository are named differently.
 */
function attachedMenuActions(info: SitePublishInfo): PublishMenuAction[] {
  const actions: PublishMenuAction[] = ["status", ...rollbackActions(info)];
  actions.push(...(info.offline ? (["online", "offline"] as const) : (["offline"] as const)), "upgrade", ...(info.offline ? [] : (["domain"] as const)), "brevoKey");
  if (info.url && !info.offline) actions.push("openSite");
  if (info.repoUrl) actions.push("openRepo");
  actions.push("handover", "audit");
  return actions;
}

/** Why a card's menu item is off, in Greek, or `null`: only an attached site's Cloudflare operations ever are. */
export function publishActionProblem(action: PublishMenuAction, info: SitePublishInfo): string | null {
  if (action === "rollback" || action === "offline" || action === "online" || action === "brevoKey" || action === "domain") return info.cloudflareProblem ?? null;
  if (action === "upgrade" || action === "engineRollback") return info.upgradeProblem ?? null;
  return null;
}

/** A card's menu item as shown. */
export function publishMenuLabel(action: PublishMenuAction): string {
  return PUBLISH_MENU_LABELS[action];
}

/**
 * The card's badge before anyone asks Cloudflare (the status check replaces it): «Μόνο στον υπολογιστή» until the first
 * publish, «Κρυφός από το κοινό», «Μη δημοσιευμένες αλλαγές» while the local revision is ahead, else «Δημοσιευμένος» (what the
 * last publish left, so it is shown as a guess: `guessOnlineLabel`, UXF-24; `null` for a linked or broken site, which is never published from here).
 */
export function localBadge(site: Pick<SiteSummary, "readOnly" | "broken" | "revision">, info: SitePublishInfo): PublishBadge | null {
  if (!canPublish(site)) return null;
  if (!info.provisioned) return "local_only";
  if (info.offline) return "offline";
  if (info.publishedRevision === null || info.publishedRevision < site.revision) return "unpublished_changes";
  return "online";
}

/**
 * The card's badge right after an operation, until a status check replaces it: a rollback leaves an older version
 * online (`site.json` does not record it), and a publish leaves its build running on Cloudflare. `null` when the
 * local guess (`localBadge`) is right again.
 */
export function badgeAfter(done: Pick<OperationDone, "operation" | "steps" | "imported">): PublishBadge | null {
  if (done.operation === "rollback") return "older_version_online";
  if (buildStillRunning(done)) return "building";
  return null;
}

/** The steps whose «σε εξέλιξη» means a build still running on Cloudflare: a publish's U3, a first publish's P7, an engine upgrade's U7. */
export const BUILD_STEP_OF: Readonly<Partial<Record<OperationDone["operation"], string>>> = { publish: "U3", provision: "P7", upgrade: "U7" };

/** A plan's build step as the progress names it: «Βήμα 3 από 3 · …», the same total as the steps before it (E13). */
export interface BuildStepPosition {
  readonly number: number;
  readonly total: number;
  readonly title: string;
}

/** The place of the plan's build step among its steps, `null` for an operation that builds nothing. */
export function buildStepPosition(plan: Pick<OperationPlan, "operation" | "steps">): BuildStepPosition | null {
  const buildStep = BUILD_STEP_OF[plan.operation as OperationDone["operation"]];
  const index = buildStep ? plan.steps.findIndex((step) => step.id === buildStep) : -1;
  if (index < 0) return null;
  return { number: index + 1, total: plan.steps.length, title: plan.steps[index].title };
}

/**
 * A finished publish or first publish whose build still runs on Cloudflare (plan 62 H1): the dialog hands over to
 * «Κατάσταση δημοσίευσης…», which follows the build while the operator goes on working.
 */
export function buildStillRunning(done: Pick<OperationDone, "operation" | "steps" | "imported">): boolean {
  const buildStep = BUILD_STEP_OF[done.operation];
  if (!buildStep || done.imported) return false;
  return done.steps.some((step) => step.id === buildStep && step.state === "running");
}

export function badgeLabel(badge: PublishBadge): string {
  return PUBLISH_BADGE_LABELS[badge];
}

const MINUTE_MS = 60_000;

/** «Έλεγχος τώρα»: asks Cloudflare for the real state of a site whose «Δημοσιευμένος» is only the last publish's word (UXF-24). */
export const CHECK_NOW_LABEL = "Έλεγχος τώρα";

/** The tooltip of a guessed «Online»: where it comes from. */
export const GUESS_ONLINE_HINT = "Αυτή η κατάσταση προέρχεται από την τελευταία δημοσίευση από αυτόν τον υπολογιστή· δεν έχει ρωτηθεί το Cloudflare τώρα.";
/** Added to the tooltip only where «Έλεγχος τώρα» is on the screen (a chip without that button must not name it, UXF-24 review). */
const GUESS_CHECK_SENTENCE = "Πατήστε «Έλεγχος τώρα».";

/** The tooltip of a guessed «Online»; `checkable`: the button that reads the real state is beside it. */
export function guessOnlineHint(checkable: boolean): string {
  return checkable ? `${ui(GUESS_ONLINE_HINT)} ${ui(GUESS_CHECK_SENTENCE)}` : ui(GUESS_ONLINE_HINT);
}

/** What «Έλεγχος τώρα» says once it has read the state: the site and its state, in a live region. */
export function checkedNowNotice(siteName: string, badge: PublishBadge): string {
  return ui("Κατάσταση του «{name}»: {state}", { name: siteName, state: ui(badgeLabel(badge)) });
}

/**
 * What «Έλεγχος τώρα» does with the notice box once it has the answer (`said`: `checkedNowNotice`). A running key check's
 * count and a deletion's «Επαναφορά» stay in the box, so the answer is then spoken by a hidden line (`spoken`) and the
 * box keeps its content (`notice: null`); any other box is replaced by the answer (UXF-24 re-review N5).
 */
export function noticeAfterCheckNow(current: { readonly checking?: boolean; readonly undo?: unknown } | null, said: string): { notice: { text: string } | null; spoken: string | null } {
  if (current?.checking || current?.undo) return { notice: null, spoken: said };
  return { notice: { text: said }, spoken: null };
}

/**
 * The words of an «Online» nobody has checked (`localBadge` is a guess: the last publish left the site online): they
 * name the time of that publish, so the state is never read as something seen just now (UXF-24). `now` is `null`
 * where there is no clock to count from: the source alone is named.
 */
export function guessOnlineLabel(info: Pick<SitePublishInfo, "lastPublishedAt">, now: number | null): string {
  const publishedAt = info.lastPublishedAt ? Date.parse(info.lastPublishedAt) : Number.NaN;
  if (now === null) return ui("Δημοσιευμένος (από την τελευταία δημοσίευση)");
  if (Number.isNaN(publishedAt)) return ui("Δημοσιευμένος (δεν έχει ελεγχθεί)");
  // The same minimum as the backup line: never «πριν από 0 λεπτά».
  const minutes = Math.max(1, Math.floor((now - publishedAt) / MINUTE_MS));
  // The time is the publish's (a real fact), so the word is «δημοσιεύτηκε»: «έλεγχος» would claim somebody looked (UXF2-B5-B, B5-02).
  return ui("Δημοσιευμένος {elapsedPhrase}", { elapsedPhrase: elapsedPhrase(minutes) });
}

/** A badge in words: a guessed «Online» (`checked` false: no status read it) says so; every other badge is its own label. */
export function badgeText(badge: PublishBadge, checked: boolean, info: Pick<SitePublishInfo, "lastPublishedAt">, now: number | null): string {
  if (badge === "online" && !checked) return guessOnlineLabel(info, now);
  return ui(badgeLabel(badge));
}

/**
 * The badge's colour family, as the kit's `StatusPill` tones (plan 62 Phase 5): green online, indigo while it builds,
 * red failed, grey only on this computer, amber anything that waits for the operator.
 */
export function badgeTone(badge: PublishBadge): "ok" | "build" | "fail" | "warn" | "local" {
  if (badge === "online") return "ok";
  if (badge === "building") return "build";
  if (badge === "failed") return "fail";
  if (badge === "local_only") return "local";
  return "warn";
}

// ---------------------------------------------------------------------------------------------------------
// GitHub backup (DESIGN §7)

export const NO_BACKUP = "Χωρίς αντίγραφο ασφαλείας";

/**
 * The one chip of a site's row that has no publish badge: a site that can be published and was never backed up says so in
 * amber; any other is only on this computer.
 */
export function rowChipWithoutBadge(site: Pick<SiteSummary, "readOnly" | "broken">, info: Pick<SitePublishInfo, "lastBackupAt">): { tone: "warn" | "local"; label: string } {
  return canPublish(site) && !info.lastBackupAt ? { tone: "warn", label: NO_BACKUP } : { tone: "local", label: PUBLISH_BADGE_LABELS.local_only };
}

/** The card's backup line: «Αντίγραφο ασφαλείας: πριν από N λεπτά», or «Χωρίς αντίγραφο ασφαλείας». */
export function backupLabel(lastBackupAt: string | null, now: number): string {
  const time = lastBackupAt ? Date.parse(lastBackupAt) : Number.NaN;
  if (Number.isNaN(time)) return NO_BACKUP;
  // A backup counts as one minute old from the start, so the line never says «0 λεπτά».
  const minutes = Math.max(1, Math.floor((now - time) / MINUTE_MS));
  return ui("Αντίγραφο ασφαλείας: {elapsedPhrase}", { elapsedPhrase: elapsedPhrase(minutes) });
}

/** The title of the dialog that says how the site's GitHub backup stands (R-093, R-148: a backup is «Αντίγραφο ασφαλείας»). */
export const BACKUP_STATUS_LABEL = "Αντίγραφο ασφαλείας (GitHub)";
/** The editor's publish-menu item that opens that dialog: «…», as every item that opens a dialog (R-182, UXF-42 review). */
export const BACKUP_STATUS_MENU_LABEL = "Αντίγραφο ασφαλείας (GitHub)…";

/** The status message's button: sends the waiting changes to the backup at once (a library's own backup has the same name). */
export const BACKUP_NOW_LABEL = "Αντίγραφο ασφαλείας τώρα";
/** The same button while the backup is being sent (it takes seconds), and the line that says it arrived (UXF-41). */
export const BACKUP_BUSY_LABEL = "Γίνεται αντίγραφο ασφαλείας…";
export const BACKUP_SENT_SENTENCE = "Το αντίγραφο ασφαλείας στάλθηκε.";

/** When a backup is made without anyone asking (`publish/backup-queue.ts`), so «Αντίγραφο ασφαλείας τώρα» is never a chore (UXF2-B5-E, B5-26). */
const BACKUP_AUTOMATIC_SENTENCE = "Γίνεται αυτόματα λίγα λεπτά μετά από κάθε αποθήκευση και όταν κλείνετε τον επεξεργαστή.";
/** Said when there are no publishing settings yet: no backup can go out, so «Γίνεται αυτόματα» would be untrue (AUD-09-d-001). The server's refusal (`publish/backup.ts`) says the same words. */
export const BACKUP_NOT_CONFIGURED_SENTENCE =
  "Το αντίγραφο ασφαλείας στο GitHub δεν έχει ρυθμιστεί ακόμα. Συμπληρώστε τις «Ρυθμίσεις δημοσίευσης…» και το αντίγραφο θα σταλεί αυτόματα.";

/** What that item says: when the last backup reached GitHub, why the next one is failing if it is, and when backups happen by themselves (or that none can until the settings are filled in). */
export function backupStatusMessage(info: Pick<SitePublishInfo, "lastBackupAt" | "backupProblem">, now: number, settingsConfigured: boolean): string {
  // Every part in the editor's language: the dialog finds no English entry for the joined sentence (UXF2-B5-E review).
  const label = backupLabel(info.lastBackupAt, now);
  const line = `${label === NO_BACKUP ? ui(NO_BACKUP) : label}.`;
  const status = info.backupProblem ? `${line} ${ui(info.backupProblem)}` : line;
  // With no settings nothing goes out by itself: no «Γίνεται αυτόματα», and the not-set-up sentence once (the server
  // already names it as the problem when it is the reason).
  if (!settingsConfigured) return info.backupProblem ? status : `${status} ${ui(BACKUP_NOT_CONFIGURED_SENTENCE)}`;
  return `${status} ${ui(BACKUP_AUTOMATIC_SENTENCE)}`;
}

/** Αρχείο → Δημοσίευση when the latest edits could not be saved: nothing is planned, and the operator is told why. */
export const PUBLISH_NOT_STARTED_TITLE = "Η δημοσίευση δεν ξεκίνησε";
export const PUBLISH_NEEDS_SAVE =
  "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, ή είναι ανοιχτή μια παλαιότερη έκδοση μόνο για προβολή, οπότε η δημοσίευση δεν ξεκίνησε: θα έστελνε την προηγούμενη αποθηκευμένη έκδοση. Αποθηκεύστε τις αλλαγές (ή κλείστε την προβολή) και επιλέξτε ξανά «Δημοσίευση».";

// ---------------------------------------------------------------------------------------------------------
// Settings (DESIGN §2 «Local credentials»)

/** «Αποθηκεύτηκε · ελέγχθηκε <ημ/νία> · λογαριασμοί: N» — never the key itself, which the dashboard never gets. */
export function settingsStatusLine(status: SecretsStatus): string {
  if (status.busy) return ui("Οι ρυθμίσεις δημοσίευσης δεν διαβάστηκαν αυτή τη στιγμή: τα Windows άργησαν να απαντήσουν. Δοκιμάστε ξανά σε λίγο.");
  if (!status.configured) return ui("Δεν έχουν αποθηκευτεί ακόμη ρυθμίσεις δημοσίευσης σε αυτόν τον υπολογιστή.");
  if (!status.checkedAt) return ui("Αποθηκεύτηκε · δεν έχει ελεγχθεί ακόμη");
  const accounts = status.accountCount === null ? "" : ui(" · λογαριασμοί: {accountCount}", { accountCount: status.accountCount });
  return ui("Αποθηκεύτηκε · ελέγχθηκε {formatHistoryDate}{accounts}", { formatHistoryDate: formatHistoryDate(status.checkedAt), accounts });
}

/** The dashboard's line about the settings: the key that «Αποθηκεύτηκε» (singular, as the dialog's line), or the
 *  dialog's own sentence alone when nothing is saved yet (it names the settings itself). */
export function dashboardSettingsLine(status: SecretsStatus): string {
  if (!status.configured) return settingsStatusLine(status);
  return ui("Κλειδί Cloudflare: {settingsStatusLine}", { settingsStatusLine: settingsStatusLine(status) });
}

/** «Συνεργάτες» of the settings (plan 39 task 1): who else publishes the Owner's client sites. */
export const COLLEAGUES_LABEL = "Συνεργάτες";
export const COLLEAGUES_HINT =
  "Όσοι φτιάχνουν και δημοσιεύουν ιστότοπους με το δικό τους αντίγραφο του επεξεργαστή, τον δικό τους λογαριασμό GitHub και το δικό τους κλειδί Cloudflare. Η Restoria τους προσκαλεί ως Administrator στον λογαριασμό Cloudflare κάθε ιατρού, στην «Πρώτη δημοσίευση…» και με «Πρόσκληση συνεργατών…». Η λίστα μένει μόνο σε αυτόν τον υπολογιστή.";

/** What «Πρόσκληση συνεργατών…» says before its plan. */
export const INVITE_DESCRIPTION =
  "Κάθε συνεργάτης των «Ρυθμίσεων δημοσίευσης…» που δεν είναι ακόμη μέλος του λογαριασμού Cloudflare του ιατρού παίρνει πρόσκληση ως Administrator. Πρώτα θα δείτε ποιοι· τίποτα δεν στέλνεται πριν επιβεβαιώσετε.";

/** After a refused new key the field is empty again, and an empty field means «keep the stored key». */
export const NEW_KEY_NOT_SAVED =
  "Το νέο κλειδί Cloudflare δεν αποθηκεύτηκε. Επικολλήστε το ξανά στο πεδίο «Κλειδί Cloudflare» πριν πατήσετε «Αποθήκευση», ή κλείστε το παράθυρο για να μείνει το προηγούμενο.";

/** A problem of one of the settings' fields, said under that field (the field takes the focus). */
export interface SettingsFieldProblem {
  readonly field: SettingsField;
  readonly message: string;
}

/** The settings' fields a problem can name: the same names as the settings file's keys (`details.field` of a refusal). */
export const SETTINGS_FIELDS = [
  "cloudflareApiToken",
  "githubOrg",
  "expectedGithubLogin",
] as const;
export type SettingsField = (typeof SETTINGS_FIELDS)[number];

/** The problems by field, the first sentence of a field winning (the form shows one sentence under each field). */
export function settingsProblemsByField(problems: readonly SettingsFieldProblem[]): Map<SettingsField, string> {
  const byField = new Map<SettingsField, string>();
  for (const problem of problems) {
    if (!byField.has(problem.field)) byField.set(problem.field, problem.message);
  }
  return byField;
}

/** Whether a refusal's `details.field` names one of the settings' fields. */
export function isSettingsField(value: unknown): value is SettingsField {
  return typeof value === "string" && (SETTINGS_FIELDS as readonly string[]).includes(value);
}

/**
 * What the settings form refuses before sending, with the field it is about (the server checks the shapes again,
 * with its own sentences). `newKeyRefused`: the last save sent a new key that was not stored, so an empty field
 * would only check the old one.
 */
export function settingsFormFieldProblems(
  input: { token: string; githubOrg: string; githubLogin: string },
  configured: boolean,
  newKeyRefused: boolean = false,
): SettingsFieldProblem[] {
  const problems: SettingsFieldProblem[] = [];
  const tokenEmpty = !input.token.trim();
  if (!configured && tokenEmpty) problems.push({ field: "cloudflareApiToken", message: ui("Επικολλήστε το κλειδί Cloudflare (API token) που δημιουργήσατε.") });
  else if (newKeyRefused && tokenEmpty) problems.push({ field: "cloudflareApiToken", message: NEW_KEY_NOT_SAVED });
  if (!input.githubOrg.trim()) {
    problems.push({ field: "githubOrg", message: ui("Γράψτε το όνομα του οργανισμού GitHub όπου θα μπαίνουν τα αποθετήρια των ιστότοπων.") });
  }
  if (!input.githubLogin.trim()) {
    problems.push({ field: "expectedGithubLogin", message: ui("Γράψτε το όνομα του λογαριασμού GitHub με τον οποίο δημοσιεύει ο επεξεργαστής.") });
  }
  return problems;
}

/**
 * The settings' fields that must be filled (marked «*», RS-EDITOR-REQUIRED): the ones the form refuses when empty.
 * The Cloudflare key only while none is stored (an empty field then keeps the stored one).
 */
export function requiredSettingsFields(configured: boolean): ReadonlySet<SettingsField> {
  const empty = { token: "", githubOrg: "", githubLogin: "" };
  return new Set(settingsFormFieldProblems(empty, configured).map((problem) => problem.field));
}

// ---------------------------------------------------------------------------------------------------------
// «Πρώτη δημοσίευση…»: the form before the plan

/** A problem of one field of the form, said next to that field. */
export interface FormProblem {
  readonly field: "accountId";
  readonly message: string;
}

/**
 * The account the form starts on (UXF3-R, C3-07): the client preset's, else the only one the key reaches; with several
 * and no preset the field starts empty, so the Owner never publishes into an account he did not choose.
 */
export function initialAccount(suggested: string | null, accounts: readonly { readonly id: string }[]): string {
  if (suggested) return suggested;
  return accounts.length === 1 ? accounts[0].id : "";
}

/** What the provisioning form refuses before it leaves for the plan, by the route's own rule (`ACCOUNT_ID`). */
export function provisionFormProblem(accountId: string): FormProblem | null {
  const account = accountId.trim().toLowerCase();
  if (!account) return { field: "accountId", message: ui("Διαλέξτε τον λογαριασμό Cloudflare του ιστότοπου.") };
  if (!ACCOUNT_ID.test(account)) {
    return {
      field: "accountId",
      message: ui("Το αναγνωριστικό λογαριασμού (Account ID) δεν είναι σωστό: έχει 32 χαρακτήρες, μόνο ψηφία και γράμματα a έως f. Αντιγράψτε το ξανά ολόκληρο από το Cloudflare."),
    };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Plans and steps

/** A plan with a step that deletes, detaches or replaces something: the slug must be typed (`isConfirmedExecution`). */
export function needsTypedConfirmation(plan: Pick<OperationPlan, "steps">): boolean {
  return plan.steps.some((step) => step.destructive === true);
}

/** Steps that confirming would run. */
export function pendingSteps(plan: Pick<OperationPlan, "steps">): StepReport[] {
  return plan.steps.filter((step) => step.state === "will_create");
}

/** Steps that wait for the operator (DESIGN §2 step H). */
export function manualSteps(steps: readonly StepReport[]): StepReport[] {
  return steps.filter((step) => step.state === "needs_you");
}

/** The plan dialogs that confirm something: each names its own action (UXF-22), the same words as the command that opens it. */
export type ConfirmFlow =
  | "publish"
  | "firstPublish"
  | "repair"
  | "upgrade"
  | "rollback"
  | "engineRollback"
  | "offline"
  | "online"
  | "invite"
  | "restoreBackup"
  | "domain"
  | "import"
  | "rebuild";

// Written out (the interface-text check finds English only for a text that stands in the source); the test compares
// «offline» and «online» with the menu entries that open the dialogs.
const EXECUTE_LABELS: Readonly<Record<ConfirmFlow, string>> = {
  publish: PUBLISH_LABEL,
  firstPublish: PUBLISH_LABEL,
  repair: "Επισκευή",
  upgrade: "Αναβάθμιση",
  rollback: "Επαναφορά",
  engineRollback: "Επαναφορά",
  offline: "Απόκρυψη από το κοινό",
  online: "Επανεμφάνιση στο κοινό",
  invite: "Αποστολή προσκλήσεων",
  restoreBackup: "Επαναφορά",
  domain: "Σύνδεση",
  import: IMPORT_REMOTE_LABEL,
  rebuild: REBUILD_LABEL,
};

/** The confirm button of a plan dialog: its own action, never a generic «Run» (UXF-22). */
export function executeLabelFor(flow: ConfirmFlow): string {
  return EXECUTE_LABELS[flow];
}

/** Which control takes the focus when a plan arrives: the folder name to type for a destructive plan, else «Άκυρο». */
export function planFocusTarget(plan: Pick<OperationPlan, "steps">): "typed" | "cancel" {
  return pendingSteps(plan).length > 0 && needsTypedConfirmation(plan) ? "typed" : "cancel";
}

/**
 * What the dialog's live region says when a plan arrives: the focus stays on «Άκυρο» (a late answer must not put it on
 * the button that changes things), so the button to press is named here. Nothing when there is nothing to confirm.
 */
export function planReadyAnnouncement(plan: Pick<OperationPlan, "steps">, executeLabel: string): string {
  if (pendingSteps(plan).length === 0) return "";
  // The focus is on the folder-name field of a destructive plan, so the announcement says to type it first.
  if (needsTypedConfirmation(plan)) return ui("Το σχέδιο είναι έτοιμο. Γράψτε το όνομα του φακέλου και πατήστε «{executeLabel}».", { executeLabel: ui(executeLabel) });
  return ui("Το σχέδιο είναι έτοιμο. Για να προχωρήσετε, πατήστε «{executeLabel}».", { executeLabel: ui(executeLabel) });
}

/** After this long the dry run says it is slower than usual. */
export const DRY_RUN_SLOW_MS = 20_000;

/** «Πέρασαν 0:07»: how long the dry run has taken. */
export function dryRunLine(elapsedMs: number): string {
  return ui("Πέρασαν {clock}", { clock: clockText(elapsedMs) });
}

/** The note a dry run shows from `DRY_RUN_SLOW_MS` on; `null` before. */
export function dryRunSlowNote(elapsedMs: number): string | null {
  return elapsedMs >= DRY_RUN_SLOW_MS ? ui("Αργεί περισσότερο από συνήθως· συνεχίζει.") : null;
}

const FINAL_NU_STARTS = /^(?:[αεηιουω]|[κπτξψ]|γκ|μπ|ντ|τσ|τζ)/;

/** Whether the article «τη(ν)» before `label` keeps its ν (Greek final-ν rule), judged from the label's first letters. */
function keepsFinalNu(label: string): boolean {
  const plain = label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return FINAL_NU_STARTS.test(plain);
}

/** The sentence under a plan's steps, saying what the dialog's action button (`executeLabel`) would do. */
export function planSummary(plan: Pick<OperationPlan, "steps">, executeLabel: string): string {
  const pending = pendingSteps(plan).length;
  const manual = manualSteps(plan.steps).length;
  if (pending === 0 && manual === 0) return ui("Όλα είναι ήδη στη θέση τους· δεν υπάρχει κάτι να γίνει.");
  if (pending === 0) return ui("Πρώτα χρειάζεται να κάνετε εσείς τα βήματα που σημειώνονται. Μετά πατήστε «Έλεγχος ξανά».");
  const steps = pending === 1 ? ui("θα γίνει 1 βήμα") : ui("θα γίνουν {pending} βήματα", { pending });
  const label = ui(executeLabel);
  // Greek keeps the final ν of «την» before a vowel and κ π τ ξ ψ γκ μπ ντ τσ τζ: «τη Δημοσίευση», «την Επαναφορά».
  return keepsFinalNu(label)
    ? ui("Με την «{executeLabel}» {steps}. Τίποτα δεν έχει αλλάξει ακόμη.", { executeLabel: label, steps })
    : ui("Με τη «{executeLabel}» {steps}. Τίποτα δεν έχει αλλάξει ακόμη.", { executeLabel: label, steps });
}

/** A finished operation whose build still runs on Cloudflare: not «Ολοκληρώθηκε» next to a step «σε εξέλιξη». */
export const DONE_BUILD_RUNNING_NOTICE = "Η ενέργεια έγινε· η κατασκευή συνεχίζεται στο Cloudflare και ο δημοσιευμένος ιστότοπος ενημερώνεται σε λίγα λεπτά.";

/** What a finished operation says first: done, that its build still runs, or that a step failed or waits for the operator. */
export function doneNotice(steps: readonly Pick<StepReport, "state">[]): string {
  if (steps.some((step) => step.state === "failed")) return ui("Η ενέργεια τελείωσε, αλλά κάποια βήματα απέτυχαν· δείτε ποια παρακάτω.");
  if (steps.some((step) => step.state === "needs_you")) return ui("Η ενέργεια σταμάτησε σε ένα βήμα που χρειάζεται εσάς· δείτε το παρακάτω.");
  if (steps.some((step) => step.state === "running")) return DONE_BUILD_RUNNING_NOTICE;
  return ui("Ολοκληρώθηκε.");
}

/** The label of the type-to-confirm field of a destructive plan. */
export function typedConfirmationLabel(slug: string): string {
  return ui("Για επιβεβαίωση γράψτε το όνομα φακέλου «{slug}»:", { slug });
}

/** Whether the typed confirmation matches (the server trims too). */
export function typedConfirmationMatches(typed: string, slug: string): boolean {
  return typed.trim() === slug;
}

// ---------------------------------------------------------------------------------------------------------
// Status (DESIGN §3 «Status»)

const SHORT_SHA = 7;

function shortSha(sha: string | null): string | null {
  return sha ? sha.slice(0, SHORT_SHA) : null;
}

/** What the status says when there is no live commit to name: why there is none. */
function noLiveLine(status: PublishStatus): string {
  // An offline site is not asked at all: nothing failed.
  if (status.badge === "offline") return ui("Ο ιστότοπος είναι κρυφός από το κοινό, οπότε δεν ελέγχθηκε ποια έκδοση δείχνει.");
  if (status.badge === "local_only") return ui("Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη.");
  return ui("Ο δημοσιευμένος ιστότοπος δεν απάντησε με την έκδοσή του.");
}

/**
 * The one sentence of what visitors see, from the same facts as the badge; `null` when the live commit is not known
 * (the other lines then say why). UXF2-B5-B (B5-03).
 */
function visitorsLine(status: PublishStatus): string | null {
  if (!status.liveSha) return null;
  // A live commit, but no publish recorded here (an attached site): its commit is only in the fold, so say it in words.
  if (!status.publishedSha) return ui("Οι επισκέπτες βλέπουν μια έκδοση που δεν δημοσιεύτηκε από αυτόν τον υπολογιστή.");
  if (status.liveSha !== status.publishedSha) return ui("Οι επισκέπτες βλέπουν ακόμη παλαιότερη έκδοση.");
  if (status.revision === status.publishedRevision) return ui("Οι επισκέπτες βλέπουν ό,τι έχετε αποθηκεύσει.");
  return ui("Οι επισκέπτες βλέπουν την τελευταία δημοσίευση· όσα αποθηκεύσατε μετά δεν έχουν δημοσιευτεί ακόμη.");
}

/** The commits and revisions, for the closed «Τεχνικά στοιχεία» fold: a technician reads them, the Owner does not need to. */
function technicalLines(status: PublishStatus): string[] {
  const technical: string[] = [];
  const live = shortSha(status.liveSha);
  if (live) technical.push(ui("Δημοσιευμένη έκδοση: {live}.", { live }));
  const published = shortSha(status.publishedSha);
  if (published) technical.push(ui("Τελευταία δημοσίευση από εδώ: {published}.", { published }));
  technical.push(
    status.publishedRevision === null
      ? ui("Τοπική αναθεώρηση {revision}· δεν έχει δημοσιευτεί ακόμη.", { revision: status.revision })
      : ui("Τοπική αναθεώρηση {revision}· δημοσιευμένη αναθεώρηση {publishedRevision}.", { revision: status.revision, publishedRevision: status.publishedRevision }),
  );
  return technical;
}

/** An older version is online that is hidden from search engines while this computer's setting is not (AUD-07-d-001). */
const OLDER_VERSION_HIDDEN_LINE =
  "Η έκδοση που δείχνει τώρα ο ιστότοπος είναι κρυφή από τις μηχανές αναζήτησης, ενώ η ρύθμιση σε αυτόν τον υπολογιστή δεν είναι. Η επόμενη «Δημοσίευση» φέρνει ξανά τη δική σας ρύθμιση.";

/**
 * The status dialog's lines, in Greek, after the badge: `lines` read by the Owner (the address, one sentence of what
 * visitors see, a failure, the check time), `technical` for the closed fold (commits, revisions; UXF2-B5-B, B5-03).
 * `refreshing`: the dialog asks again by itself (false while a read has failed and it is waiting to retry), so
 * «ανανεώνεται μόνη της» is never said when it is not true (UXF-23).
 */
export function statusLines(status: PublishStatus, { refreshing = true }: { refreshing?: boolean } = {}): { lines: string[]; technical: string[] } {
  const lines: string[] = [];
  if (status.url) lines.push(ui("Διεύθυνση: {url}", { url: status.url }));
  const visitors = visitorsLine(status);
  if (visitors) lines.push(visitors);
  // With no live commit the sentence that says why is the Owner's (an offline site is not asked at all).
  if (!status.liveSha) lines.push(noLiveLine(status));
  if (status.test) lines.push(TEST_STATUS_LINE);
  if (status.olderVersionHidden) lines.push(OLDER_VERSION_HIDDEN_LINE);
  if (status.building && refreshing) lines.push(ui("Η κατασκευή συνεχίζεται· η κατάσταση ανανεώνεται μόνη της κάθε 10 δευτερόλεπτα."));
  if (status.building && !refreshing) lines.push(ui("Η κατασκευή συνεχίζεται."));
  if (status.failure) lines.push(status.failure);
  // The Greek date can already end with a full stop («3:34 μ.μ.»); the sentence must not get a second one.
  const checkedAt = formatHistoryDate(status.checkedAt);
  lines.push(checkedAt.endsWith(".") ? ui("Ελέγχθηκε {checkedAt}", { checkedAt }) : ui("Ελέγχθηκε {checkedAt}.", { checkedAt }));
  return { lines, technical: technicalLines(status) };
}

/** «Νέα κατασκευή» (plan 62 item 20): builds the published commit again after a build that failed or never started. */
export const RETRY_BUILD_LABEL = REBUILD_LABEL;

/** The build states «Νέα κατασκευή» is offered for: it ended without deploying, or Cloudflare never started it. */
const RETRYABLE_BUILD_STATES: ReadonlySet<string> = new Set(["failed", "cancelled", "not_started"]);

/** Whether the status offers «Νέα κατασκευή»: the site is «Αποτυχία δημοσίευσης» because of its last build. */
export function canRetryBuild(status: Pick<PublishStatus, "badge" | "build">): boolean {
  if (status.badge !== "failed" || !status.build) return false;
  return RETRYABLE_BUILD_STATES.has(status.build.state);
}

/**
 * How long a Workers Build usually takes (UXF2-B8-C: one wording everywhere). The first build of a site is the slow one
 * (measured in the first handover, plan 61: about 4.5 minutes); every later build reuses the build cache. The texts that
 * name a build time keep these words (`publish-copy.test.ts` checks them).
 */
export const FIRST_BUILD_TIME = "συνήθως 4–5 λεπτά";
export const LATER_BUILD_TIME = "συνήθως 2–3 λεπτά";

const SECOND_MS = 1000;

/** A duration as a clock, «2:10» (minutes:seconds); «0:00» for a negative or unknown one. */
export function clockText(durationMs: number): string {
  const totalSeconds = Number.isFinite(durationMs) ? Math.max(0, Math.floor(durationMs / SECOND_MS)) : 0;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** The usual duration the build texts name: the first build of a site is the slow one (UXF3-O, C3-04). */
export function usualBuildDuration(firstBuild: boolean): string {
  return firstBuild ? FIRST_BUILD_TIME : LATER_BUILD_TIME;
}

/**
 * The status dialog's clock while a build runs: «Κατασκευάζεται… 2:10 (συνήθως 2–3 λεπτά)», counted from when Cloudflare
 * created the build; without that time only the usual duration. `firstBuild`: the site has no live version yet, so
 * the slow first build is meant. `null` while nothing builds.
 */
export function buildingClockLine(status: Pick<PublishStatus, "building" | "build">, now: number, firstBuild: boolean): string | null {
  if (!status.building) return null;
  const startedAt = Date.parse(status.build?.startedAt ?? "");
  const usual = ui(usualBuildDuration(firstBuild));
  if (Number.isNaN(startedAt)) return ui("Κατασκευάζεται… ({usual})", { usual });
  return ui("Κατασκευάζεται… {clock} ({usual})", { clock: clockText(now - startedAt), usual });
}

// ---------------------------------------------------------------------------------------------------------
// Progress of a confirmed operation (plan 62 item 14)

/** How often the running dialog reads the audit log for the step under way. */
export const PROGRESS_POLL_MS = 2_000;

/** How long each operation usually runs (only those that take long enough to wonder). */
const USUAL_RUN_DURATIONS: Readonly<Partial<Record<OperationPlan["operation"], string>>> = {
  provision: "συνήθως 1–3 λεπτά",
  publish: "συνήθως λιγότερο από 1 λεπτό",
  upgrade: "οι σελίδες συγκρίνονται πρώτα, κάτι που μπορεί να κρατήσει πάνω από 20 λεπτά",
  engine_rollback: "συνήθως 2–4 λεπτά",
};

/** One audit line as the progress needs it (`publish/audit.ts` `AuditEntry`). */
interface ProgressEntry {
  readonly at: string;
  readonly operation: string;
  readonly step?: string;
}

/**
 * «Βήμα 5 από 8 · <title>»: the plan's step that the newest audit line of this run names (`auditStepStarted` writes
 * one as each step begins); `null` before the first. `since` (ms) leaves out the lines of earlier runs.
 */
export function progressStepLine(plan: Pick<OperationPlan, "operation" | "steps">, entries: readonly ProgressEntry[], since: number): string | null {
  const position = progressStepIndex(plan, entries, since);
  if (position === null) return null;
  return ui("Βήμα {number} από {total} · {title}", { number: position + 1, total: plan.steps.length, title: ui(plan.steps[position].title) });
}

/**
 * The position (0-based) in the plan of the step the newest audit line of this run names; `null` before the first.
 * `since` (ms) leaves out the lines of earlier runs. The running dialog's line and the activity tray's steps read it.
 */
export function progressStepIndex(plan: Pick<OperationPlan, "operation" | "steps">, entries: readonly ProgressEntry[], since: number): number | null {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (entry.operation !== plan.operation || !entry.step || Date.parse(entry.at) < since) continue;
    const position = plan.steps.findIndex((step) => step.id === entry.step);
    if (position >= 0) return position;
  }
  return null;
}

/** «Πέρασαν 0:42 (συνήθως 1–3 λεπτά)»: how long the confirmed run has taken, and its usual time when known. */
export function elapsedRunLine(operation: OperationPlan["operation"], startedAt: number, now: number): string {
  const clock = clockText(now - startedAt);
  const usual = USUAL_RUN_DURATIONS[operation];
  return usual ? ui("Πέρασαν {clock} ({usual})", { clock, usual: ui(usual) }) : ui("Πέρασαν {clock}", { clock });
}

// ---------------------------------------------------------------------------------------------------------
// Bulk engine upgrade (DESIGN §3 «Engine upgrade»)

/**
 * The sites «Αναβάθμιση όλων…» goes through: every one set up for publishing here. An attached site (built outside
 * Restoria) is upgraded only from its own menu, after its own plan was read. The one rule for the dashboard and the
 * run (`publish/upgrade-queue.ts`).
 */
export function bulkUpgradable(site: Pick<SiteSummary, "readOnly" | "broken">, info: SitePublishInfo | undefined): boolean {
  return canPublish(site) && info?.provisioned === true && info.attached !== true;
}

/** How many of the sites will have their pages compared (RS-UPG-SAFE): all of them, or the sample. */
function upgradeAllComparison(count: number, compared: number): string {
  if (compared < count) {
    return ui("Θα συγκριθούν οι σελίδες σε {compared} από τους {count} ιστότοπους (δείγμα: οι πρώτοι, ένας για κάθε διαφορετική διάταξη ή εμφάνιση και λίγοι στην τύχη)· οι υπόλοιποι αναβαθμίζονται χωρίς σύγκριση.", { compared, count });
  }
  if (count === 1) return ui("Οι σελίδες του θα συγκριθούν πριν σταλεί.");
  return ui("Θα συγκριθούν οι σελίδες και των {count} ιστότοπων, του καθενός πριν σταλεί.", { count });
}

/** The warning before the upgrades start (Workers Builds per site, DESIGN §7): one at a time, the first wave first. */
export function upgradeAllWarning(count: number, compared: number = count, firstWave: number = FIRST_WAVE_SITES): string {
  const sites = count === 1 ? ui("1 ιστότοπος") : ui("{count} ιστότοποι", { count });
  const order =
    count > firstWave
      ? ui("Θα αναβαθμιστούν {sites}, ένας κάθε φορά με μικρή παύση ανάμεσα. Πρώτα οι {firstWave}· οι υπόλοιποι συνεχίζουν μόνο αφού αυτοί δημοσιευτούν.", { sites, firstWave })
      : ui("Θα αναβαθμιστούν {sites}, ένας κάθε φορά με μικρή παύση ανάμεσα.", { sites });
  const safety = ui("Αν η νέα έκδοση ενός ιστότοπου δεν δημοσιευτεί, η αναβάθμιση σταματά μόνη της. Κάθε ιστότοπος χρειάζεται συνήθως 2–3 λεπτά κατασκευής στο Cloudflare.");
  const compareRules = ui("Κάθε σύγκριση ενός μεγάλου ιστότοπου κρατά πάνω από 20 λεπτά και γίνεται ξανά στον δημοσιευμένο ιστότοπο· αν βρεθεί διαφορά, η αναβάθμιση σταματά για να τη δείτε.");
  return `${order} ${upgradeAllComparison(count, compared)} ${compareRules} ${safety}`;
}

/** The bulk upgrade's description: each site is checked before anything changes, and the progress is kept. */
export const UPGRADE_ALL_DESCRIPTION =
  "Κάθε ιστότοπος ελέγχεται πρώτα και βλέπετε τι θα αλλάξει στον καθένα· τίποτα δεν αλλάζει πριν πατήσετε «Αναβάθμιση». Συνεχίζει και με κλειστό το παράθυρο· αν κλείσει ο επεξεργαστής, η «Συνέχεια» προχωρά από εκεί που έμεινε.";

/** The behind sentence and git's summary line («N files changed, …») of an upgrade plan's files step. */
function upgradeSummary(detail: string): string {
  const lines = detail.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  return lines.length > 1 ? `${lines[0]} ${lines[lines.length - 1]}` : (lines[0] ?? "");
}

/** What one site's dry run means for «Αναβάθμιση όλων…» (`upgradeCheckOf`). */
interface UpgradeCheck {
  /** `ready`: confirming would upgrade it; else up to date, or it needs its own menu. */
  readonly state: "ready" | "up_to_date" | "needs_you" | "needs_typed";
  /** The plan's summary line (`ready` only). */
  readonly summary: string;
  /** The plan hash to confirm (`ready` only). */
  readonly planHash: string | null;
}

/**
 * One site's dry run for «Αναβάθμιση όλων…»: `ready` with its summary and plan hash when confirming would upgrade
 * it; otherwise up to date, or it needs its own menu — a step for the operator (`needs_you`), or a destructive one
 * that needs the folder name typed (`needs_typed`).
 */
export function upgradeCheckOf(plan: Pick<OperationPlan, "steps" | "planHash">): UpgradeCheck {
  if (manualSteps(plan.steps).length > 0) return { state: "needs_you", summary: "", planHash: null };
  if (pendingSteps(plan).length === 0) return { state: "up_to_date", summary: "", planHash: null };
  if (needsTypedConfirmation(plan)) return { state: "needs_typed", summary: "", planHash: null };
  const files = plan.steps.find((step) => step.id === "U2")?.detail ?? "";
  return { state: "ready", summary: upgradeSummary(files), planHash: plan.planHash };
}

/** The sentence a delete dialog adds for a site that is online (DESIGN §3 «Trash», verbatim). */
export const PUBLISHED_DELETE_NOTE = "Ο ιστότοπος παραμένει δημοσιευμένος· διαγράφεται μόνο το αντίγραφο σε αυτόν τον υπολογιστή.";

/**
 * Said after `PUBLISHED_DELETE_NOTE` (audit 37 D-9): how to close the online site too, since once in the trash the site
 * leaves the dashboard and nothing reminds the operator of it.
 */
export function takeOfflineFirstNote(): string {
  return ui("Για να κλείσει και ο δημοσιευμένος ιστότοπος, επιλέξτε πρώτα «{name}» από το μενού ⋯ του ιστότοπου.", { name: ui(PUBLISH_MENU_LABELS.offline) });
}

/** The same sentence for a published site that is offline now: it stays on Cloudflare, still offline. */
export const OFFLINE_DELETE_NOTE =
  "Ο ιστότοπος μένει στο Cloudflare, κρυφός από το κοινό όπως είναι τώρα· διαγράφεται μόνο το αντίγραφο σε αυτόν τον υπολογιστή.";

/** A site's «Μεταφορά στον κάδο» dialog (`deleteDialog`), saying first, for a published site, what stays on Cloudflare. */
export function withPublishedNote(dialog: ConfirmOptions, published: boolean, offline: boolean = false): ConfirmOptions {
  if (!published) return dialog;
  // Each sentence is translated alone: the joined Greek text has no English entry.
  const note = offline ? ui(OFFLINE_DELETE_NOTE) : `${ui(PUBLISHED_DELETE_NOTE)} ${takeOfflineFirstNote()}`;
  return { ...dialog, message: `${note} ${String(dialog.message)}` };
}

/** The one «Μεταφορά στον κάδο» dialog of a site, for the dashboard's card and the editor's Αρχείο menu alike. */
export function siteDeleteDialog(
  site: { displayName: string; slug: string; readOnly?: boolean },
  info: Pick<SitePublishInfo, "provisioned" | "offline">,
): ConfirmOptions {
  return withPublishedNote(deleteDialog(site), info.provisioned, info.offline);
}

// «Σύνδεση τομέα…» (plan 39 task 2b, `publish/site-domain.ts`).
export const DOMAIN_DESCRIPTION =
  "Ο τομέας του ιατρού μπαίνει στον λογαριασμό Cloudflare του ιστότοπου και συνδέεται με τον ιστότοπο. Πρώτα θα δείτε τι θα γίνει· τίποτα δεν αλλάζει πριν επιβεβαιώσετε.";
export const DOMAIN_FIELD_LABEL = "Τομέας";
export const DOMAIN_FIELD_HINT = "Ο τομέας που αγόρασε ο ιατρός, χωρίς https:// και www, π.χ. dr-onoma.gr. Δεν χρειάζεται να τον ξαναγράψετε στις επόμενες φορές.";
/** The plan's button that opens the form: another domain, or the Google code (plan 62). */
export const OTHER_DOMAIN_LABEL = "Άλλος τομέας ή κωδικός Google…";
/** When the site already names its domain, the field may stay empty. */
export const DOMAIN_FIELD_OPTIONAL_HINT = "Αφήστε το κενό για τον τομέα του ιστότοπου, ή γράψτε άλλον χωρίς https:// και www, π.χ. dr-onoma.gr.";
export const GOOGLE_FIELD_LABEL = "Κωδικός Google";
export const GOOGLE_FIELD_HINT =
  "Προαιρετικό. Google Search Console → Προσθήκη ιδιότητας → «Τομέας» → αντιγράψτε την εγγραφή TXT (google-site-verification=…) και επικολλήστε την εδώ· μπαίνει στο DNS του τομέα.";

/** What the domain form refuses before sending (the server normalizes and checks it again), or `null`. */
export function domainFormProblem(typed: string): string | null {
  const bare = typed.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  if (bare === "" || !bare.includes(".") || /\s/.test(bare)) return ui("Γράψτε τον τομέα του ιστότοπου χωρίς https:// και χωρίς www, π.χ. dr-onoma.gr.");
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// «Κατάσταση δημοσίευσης», «Αρχείο ενεργειών» and «Επαναφορά έκδοσης» in words the Owner reads (UXF-23)

/** A status that cannot be read is asked again after these seconds, the last one for every later failure. */
const STATUS_RETRY_SECONDS = [5, 10, 30] as const;

/** Seconds to wait before asking again after `failures` failed reads in a row (1 = the first failure). */
export function statusRetrySeconds(failures: number): number {
  const index = Math.min(Math.max(failures, 1), STATUS_RETRY_SECONDS.length) - 1;
  return STATUS_RETRY_SECONDS[index];
}

/** The line under a failed status read: it says what the dialog does next. */
export function statusReadFailedLine(seconds: number): string {
  return ui("Δεν ήταν δυνατή η ανάγνωση. Νέα προσπάθεια σε {n} δευτ.", { n: seconds });
}

/** The button that asks at once (the glossary's «retry a failed read»). */
export const RETRY_READ_LABEL = "Δοκιμή ξανά";

/** The version visitors see now. The one place this name is written: the glossary's published state (UXF-42 may rename it here). */
export const PUBLISHED_NOW_LABEL = "Δημοσιευμένη τώρα";

/** What each kind of audit line belongs to, as a noun (the sentence starts with it). */
const AUDIT_OPERATION_NAMES: Readonly<Record<AuditEntry["operation"], string>> = {
  provision: "Ρύθμιση δημοσίευσης",
  publish: "Δημοσίευση",
  status: "Έλεγχος κατάστασης",
  rollback: "Επαναφορά έκδοσης",
  // One operation hides the site and shows it again (`offline: true | false`).
  offline: "Απόκρυψη από το κοινό ή επανεμφάνιση",
  upgrade: "Αναβάθμιση μηχανής",
  engine_rollback: "Επαναφορά προηγούμενης μηχανής",
  domain: "Σύνδεση τομέα",
  invite: "Πρόσκληση συνεργατών",
  backup: "Αντίγραφο ασφαλείας",
  attach: "Σύνδεση φακέλου",
  brevo_key: "Κλειδί Brevo",
  staff: "Συνεργάτες",
  clients: "Πελάτες",
  workflow: "Λογαριασμοί και κλειδιά",
};
const PROVIDER_NAMES: Readonly<Record<AuditProvider, string>> = { cloudflare: "Cloudflare", github: "GitHub" };
const READ_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
/** The git subcommands that bring files from GitHub to this computer. */
const GIT_DOWNLOADS: ReadonlySet<string> = new Set(["clone", "fetch", "pull", "ls-remote"]);

/** The words for a line no builder of `audit-actions.ts` writes (an older or foreign line): never its English. */
function unknownActionSentence(): string {
  return ui("έγινε μια ενέργεια");
}

/** What a command (`git …`, `gh …`) did, in words. */
function commandSentence(action: string): string {
  const { program, subcommand } = auditCommandParts(action);
  if (program === "gh") return subcommand === "auth" ? ui("ελέγχθηκε ο λογαριασμός GitHub") : ui("έγινε ενέργεια στο GitHub");
  if (subcommand === "push") return ui("οι αλλαγές στάλθηκαν στο GitHub");
  if (subcommand === "commit") return ui("οι αλλαγές καταγράφηκαν σε αυτόν τον υπολογιστή");
  if (subcommand !== null && GIT_DOWNLOADS.has(subcommand)) return ui("διαβάστηκαν τα αρχεία από το GitHub");
  return ui("ετοιμάστηκαν τα αρχεία σε αυτόν τον υπολογιστή");
}

/** What a call to Cloudflare or GitHub did: a read or a change. */
function callSentence(action: string): string {
  const parts = auditCallParts(action);
  if (!parts) return unknownActionSentence();
  const provider = PROVIDER_NAMES[parts.provider];
  return READ_METHODS.has(parts.method) ? ui("διαβάστηκαν στοιχεία από το {provider}", { provider }) : ui("έγινε αλλαγή στο {provider}", { provider });
}

/** A publish's own line: the new version, and what it changed when the publish knew it. */
function publishedSentence(entry: AuditEntry): string {
  const recorded = ui("καταγράφηκε η νέα έκδοση");
  return entry.changed ? `${recorded}. ${changeSentence(entry.changed)}` : recorded;
}

function pagesComparedSentence(entry: AuditEntry): string {
  const [identical = "", views = ""] = entry.action.match(/\d+/g) ?? [];
  return ui("Σύγκριση σελίδων: {identical} από {views} προβολές ίδιες.", { identical, views });
}

function differencesFoundSentence(entry: AuditEntry): string {
  const [count = ""] = entry.action.match(/\d+/) ?? [];
  return ui("Βρέθηκαν διαφορές σε {count} προβολές σελίδων· δεν στάλθηκε τίποτα.", { count });
}

function liveDifferencesFoundSentence(entry: AuditEntry): string {
  const [count = ""] = entry.action.match(/\d+/) ?? [];
  return ui("Η αναβάθμιση στάλθηκε· ο δημοσιευμένος ιστότοπος διαφέρει από τη δοκιμασμένη κατασκευή (σελίδες με διαφορές: {count}).", { count });
}

function differencesAcceptedSentence(entry: AuditEntry): string {
  const views = entry.action.slice(entry.action.indexOf(": ") + 2);
  return ui("Αποδεχτήκατε τις διαφορές σελίδων: {views}.", { views });
}

function livePagesIdenticalSentence(entry: AuditEntry): string {
  const [views = ""] = entry.action.match(/\d+/) ?? [];
  return ui("Έλεγχος σελίδων μετά τη δημοσίευση: και οι {views} προβολές είναι ίδιες με τη δοκιμασμένη κατασκευή.", { views });
}

/** Why the live pages of a pushed upgrade were not compared, in words (`liveCompareSkipped`). */
const LIVE_COMPARE_SKIP_WORDS: Readonly<Record<LiveCompareSkip, string>> = {
  not_online: "η νέα έκδοση δεν εμφανίστηκε στον δημοσιευμένο ιστότοπο μέσα σε 15 λεπτά",
  build_failed: "η κατασκευή στο Cloudflare απέτυχε ή σταμάτησε",
  no_kept_build: "η δοκιμασμένη κατασκευή δεν βρέθηκε σε αυτόν τον υπολογιστή",
  no_browser: "δεν βρέθηκε Chrome ή Edge σε αυτόν τον υπολογιστή",
  no_address: "ο ιστότοπος δεν έχει διεύθυνση",
  site_changed: "ο δημοσιευμένος ιστότοπος άλλαξε στο μεταξύ (άλλη δημοσίευση ή επαναφορά)",
  replaced: "ξεκίνησε νεότερη αναβάθμιση του ιστότοπου",
  editor_closed: "ο επεξεργαστής έκλεισε πριν από τον έλεγχο",
  error: "παρουσιάστηκε ένα απρόσμενο σφάλμα",
};

function liveCompareSkippedSentence(entry: AuditEntry): string {
  const reason = liveCompareSkipOf(entry.action);
  const why = reason === null ? ui(LIVE_COMPARE_SKIP_WORDS.error) : ui(LIVE_COMPARE_SKIP_WORDS[reason]);
  return ui("Έλεγχος σελίδων μετά τη δημοσίευση: δεν έγινε, γιατί {why}. Η νέα έκδοση της μηχανής μένει χωρίς έλεγχο.", { why });
}

/** The words after the operation's name, one per kind of line `auditAction` writes (UXF-23): a new kind needs one here. */
const AUDIT_ACTION_SENTENCES: Readonly<Record<AuditActionKind, (entry: AuditEntry) => string>> = {
  call: (entry) => callSentence(entry.action),
  command: (entry) => commandSentence(entry.action),
  confirmed: (entry) => (entry.test ? ui("εγκρίθηκε από εσάς (δοκιμαστική δημοσίευση)") : ui("εγκρίθηκε από εσάς")),
  unexpectedError: () => ui("σταμάτησε από ένα απρόσμενο σφάλμα"),
  stepStarted: () => ui("ξεκίνησε ένα βήμα"),
  stepFailed: () => ui("ένα βήμα απέτυχε"),
  stepDone: () => ui("ένα βήμα ολοκληρώθηκε"),
  stepWaiting: () => ui("ένα βήμα περιμένει"),
  provisionFinished: () => ui("ολοκληρώθηκε"),
  provisionStopped: () => ui("σταμάτησε· χρειάζεται κάτι από εσάς"),
  buildStartedAgain: () => ui("ξεκίνησε νέα κατασκευή"),
  buildStartedByHand: () => ui("η κατασκευή δεν ξεκίνησε μόνη της· την ξεκίνησε ο επεξεργαστής"),
  buildListed: () => ui("ελέγχθηκε αν η κατασκευή εμφανίστηκε στο Cloudflare"),
  published: publishedSentence,
  pushedNotRecorded: () => ui("οι αλλαγές στάλθηκαν, αλλά δεν καταγράφηκαν σε αυτόν τον υπολογιστή"),
  liveVersionRead: () => ui("ελέγχθηκε ποια έκδοση δείχνει ο δημοσιευμένος ιστότοπος"),
  seoReportRead: () => ui("ελέγχθηκαν οι σελίδες του δημοσιευμένου ιστότοπου («Έλεγχος μετά τη δημοσίευση»)"),
  handoverPagesRead: () => ui("ελέγχθηκαν οι σελίδες του δημοσιευμένου ιστότοπου («Έλεγχος παράδοσης»)"),
  handoverAdminRead: () => ui("ελέγχθηκε αν ο δημοσιευμένος ιστότοπος δείχνει τον επεξεργαστή («Έλεγχος παράδοσης»)"),
  linkPreviewRead: () => ui("ελέγχθηκε η προεπισκόπηση συνδέσμου (αρχική σελίδα και εικόνα κοινοποίησης)"),
  siteAttached: () => ui("ο φάκελος συνδέθηκε για επεξεργασία και δημοσίευση"),
  securityAlertsOff: () => ui("οι ειδοποιήσεις ασφαλείας του GitHub δεν ενεργοποιήθηκαν"),
  prospectsCleaned: () => ui("διαγράφηκαν παλιοί υποψήφιοι χωρίς ιστότοπο"),
  workerSecretSaved: () => ui("το κλειδί αποθηκεύτηκε στον ιστότοπο"),
  turnstileWidget: () => ui("ετοιμάστηκε η προστασία της φόρμας (Turnstile)"),
  turnstileSiteKeySaved: () => ui("το κλειδί προστασίας της φόρμας αποθηκεύτηκε στον ιστότοπο"),
  pagesCompared: pagesComparedSentence,
  differencesFound: differencesFoundSentence,
  liveDifferencesFound: liveDifferencesFoundSentence,
  differencesAccepted: differencesAcceptedSentence,
  liveCompareStarted: () => ui("Έλεγχος σελίδων μετά τη δημοσίευση: η νέα έκδοση είναι δημοσιευμένη· οι σελίδες της συγκρίνονται με τη δοκιμασμένη κατασκευή."),
  livePagesIdentical: livePagesIdenticalSentence,
  liveCompareSkipped: liveCompareSkippedSentence,
};

/**
 * One audit line as a Greek sentence («Δημοσίευση: οι αλλαγές στάλθηκαν στο GitHub»): the Owner reads it; the raw call
 * stays in the row's «Λεπτομέρειες» (`AuditRow`). Never echoes the English action.
 */
export function auditSentence(entry: AuditEntry): string {
  const operation = ui(AUDIT_OPERATION_NAMES[entry.operation] ?? "Ενέργεια"); // ui-text-keep
  const kind = auditActionKind(entry.action);
  const what = kind === null ? unknownActionSentence() : AUDIT_ACTION_SENTENCES[kind](entry);
  return `${operation}: ${what}`;
}

/** A rollback choice's lines: its title (number and date), who published it and what changed, the commit small. */
export function rollbackVersionLines(version: RollbackVersion): { title: string; detail: string | null; hash: string | null } {
  const number = version.number === null ? ui("Έκδοση") : ui("Έκδοση {number}", { number: version.number });
  const title = version.createdOn ? `${number} · ${formatHistoryDate(version.createdOn)}` : number;
  const parts = [
    version.publishedBy ? ui("Δημοσιεύτηκε από {account}", { account: version.publishedBy }) : null,
    version.changed ? changeSentence(version.changed) : null,
  ].filter((part): part is string => part !== null);
  return { title, detail: parts.length > 0 ? parts.join(" · ") : null, hash: shortSha(version.sha) };
}

// ---------------------------------------------------------------------------------------------------------
// The page differences that stop an engine upgrade (RS-UPG-SAFE)

export const DIFFERENCES_TITLE = "Διαφορές σελίδων";
export const ACCEPT_DIFFERENCES_LABEL = "Αποδοχή αυτών των διαφορών";
export const BEFORE_CAPTION = "Πριν";
export const AFTER_CAPTION = "Μετά";

const SCHEME_WORDS: Readonly<Record<"light" | "dark", string>> = { light: "φωτεινό", dark: "σκοτεινό" };

export function differencesIntro(count: number, views: number): string {
  return ui("Η αναβάθμιση σταμάτησε: {count} από {views} προβολές σελίδων διαφέρουν από τον ιστότοπο όπως είναι τώρα. Δεν στάλθηκε τίποτα.", { count, views });
}

/** «/el · 390 px · σκοτεινό»: one differing view. */
export function differenceHeading({ path, width, scheme }: { path: string; width: number; scheme: "light" | "dark" }): string {
  return ui("{path} · {width} px · {scheme}", { path, width, scheme: ui(SCHEME_WORDS[scheme]) });
}

export function beforeAlt(path: string): string {
  return ui("Πριν: {path}", { path });
}

export function afterAlt(path: string): string {
  return ui("Μετά: {path}", { path });
}

/** The allowed differences the compare set aside; `labels` are Greek (`ALLOWED_DIFFERENCES`). */
export function allowedDifferencesLine(labels: readonly string[]): string {
  return ui("Επιτρεπόμενες διαφορές (δεν μετράνε): {labels}", { labels: labels.map((label) => ui(label)).join(", ") });
}

/** Where the editor serves one picture of a site's last compare. */
export function pictureUrl(slug: string, name: string, live = false): string {
  const url = `/restoria/api/sites/${encodeURIComponent(slug)}/upgrade/pictures/${encodeURIComponent(name)}`;
  return live ? `${url}?kind=live` : url;
}
