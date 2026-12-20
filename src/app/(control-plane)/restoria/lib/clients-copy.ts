/**
 * The Greek texts of «Πελάτες» (plan 39 task 6) that are not a field's label or hint (those are `client-rules.ts`).
 * Pure: the screen, the page and the tests read it.
 */
import { CLIENT_STATUS_LABELS, PROSPECT_RETENTION_DAYS, type ClientStatus } from "./client-rules";
import { NEW_FILE_PATH } from "./dashboard-copy";
import { DATABASE_DAMAGED_SENTENCE } from "./database-errors";
import { mailProblemSentence } from "./mail-send-copy";
import { fileSizeText } from "@/lib/number-format";
import { formatOperatorDate, formatOperatorDateTime } from "@/lib/site-time";
import { ui, uiLanguage } from "@/lib/ui-text";

export const CLIENTS_TITLE = "Πελάτες";
export const CLIENTS_PAGE_PATH = "/restoria/clients";
/** The dashboard header's link. */
export const CLIENTS_LINK_LABEL = "Πελάτες";
export const CLIENTS_INTRO = "Υποψήφιοι και πελάτες, με τις εργασίες, τα δείγματα και τα email τους.";
export const BACK_TO_SITES = "Πίσω στους ιστότοπούς μου";
const CLIENTS_NOTICE_PARAM = "notice";
const INTAKE_MOVED_NOTICE = "intake-moved";
/** Set by the page itself when the client database cannot be read (AUD-17-d-002); never taken from the address (`clientsNoticeCode`). */
export const DATABASE_UNREADABLE_NOTICE = "database-unreadable";
/** Set by the page when the client database was started empty from an existing file (AUD-17-d-003): the prefix, then the ISO time. */
const STARTED_EMPTY_PREFIX = "started-empty:";
const STARTED_EMPTY_SENTENCE =
  "Η λίστα πελατών ξεκίνησε άδεια στις {date}, επειδή το αρχείο της (control-plane.db) δεν είχε δεδομένα. Αν είχατε πελάτες, κλείστε τον επεξεργαστή και επαναφέρετε τη λίστα από το ημερήσιο αντίγραφο ασφαλείας (npm run client-restore).";
/** The page's notice code for a database started empty at `isoTime`; never taken from the address (`clientsNoticeCode`). */
export function startedEmptyNotice(isoTime: string): string {
  return `${STARTED_EMPTY_PREFIX}${isoTime}`;
}
/**
 * Where the old intake import page (UXF-11, `/restoria/intake`) redirects: «Πελάτες» with a notice, because the legacy
 * intake JSON is now read by «Από αρχείο…» (`client-file-kind.ts`). Old links and bookmarks keep working.
 */
export const INTAKE_MOVED_PATH = `${CLIENTS_PAGE_PATH}?${CLIENTS_NOTICE_PARAM}=${INTAKE_MOVED_NOTICE}`;
const INTAKE_MOVED_TEXT = "Η εισαγωγή φόρμας γίνεται πλέον στην αρχική σελίδα: «Νέος ιστότοπος…» → «Από αρχείο…».";
export const INTAKE_MOVED_LINK_LABEL = "Άνοιγμα";
/** The link beside a notice: the dashboard with the sheet's file row focused (`?new=file`), `null` for none or an unknown code. */
export function clientsNoticeLink(code: unknown): string | null {
  return code === INTAKE_MOVED_NOTICE ? NEW_FILE_PATH : null;
}
/** The page's `?notice=` value when it is one «Πελάτες» knows, else `null`: the page passes only this code, the screen words it. */
export function clientsNoticeCode(value: unknown): string | null {
  return value === INTAKE_MOVED_NOTICE ? INTAKE_MOVED_NOTICE : null;
}
/** The sentence for a notice code, in the interface language of the moment (the screen calls it when it draws), `null` for none or an unknown code. */
export function clientsNoticeText(code: unknown): string | null {
  if (code === DATABASE_UNREADABLE_NOTICE) return ui(DATABASE_DAMAGED_SENTENCE);
  if (typeof code === "string" && code.startsWith(STARTED_EMPTY_PREFIX)) {
    return ui(STARTED_EMPTY_SENTENCE, { date: formatOperatorDate(code.slice(STARTED_EMPTY_PREFIX.length)) });
  }
  return code === INTAKE_MOVED_NOTICE ? ui(INTAKE_MOVED_TEXT) : null;
}
export const NEW_CLIENT_LABEL = "Νέα καρτέλα πελάτη";
/** Not the dashboard's «Νέος πελάτης…» (which makes a site): said under the button, so the two are not confused. */
export const NEW_PROSPECT_HINT = "Μόνο μια καρτέλα επαφής· τον ιστότοπο τον φτιάχνει η «Δημιουργία ιστότοπου».";
/** A saved client's site: made from him («Νέος πελάτης…» filled from the record), or opened once linked. */
export const CREATE_SITE_LABEL = "Δημιουργία ιστότοπου";
export const CREATE_SITE_HINT = "Ανοίγει τον «Νέος πελάτης…» με τα στοιχεία του· ο νέος ιστότοπος γίνεται ο «Ιστότοπος» του.";
export const OPEN_SITE_LABEL = "Άνοιγμα ιστότοπου";
/** The groups of a client's panel besides «Εργασίες» (`TASKS_TITLE`): his record and his site, and the sample and the email (UX-031). */
export const CLIENT_DETAILS_TITLE = "Στοιχεία πελάτη";
export const CLIENT_COMMUNICATION_TITLE = "Επικοινωνία";
/** The editor's «Περισσότερα» and Ctrl K: the site's client record in «Πελάτες» (RS-UX-FIX-08, UX-038). */
export const CLIENT_RECORD_LABEL = "Καρτέλα πελάτη";
/** «Πελάτες» with the client `clientId` open (`?client=`, as the handover guide's «Λογαριασμοί» step links to it). */
export function clientRecordPath(clientId: number): string {
  return `${CLIENTS_PAGE_PATH}?client=${clientId}`;
}
/** The list's sort select and a row's site and next step (UXF-03); the sort names are `CLIENT_SORT_LABELS` (`client-list-order.ts`). */
export const SORT_LABEL = "Ταξινόμηση";
export function rowSiteLine(site: string): string {
  return ui("Ιστότοπος: {site}", { site });
}
export function rowNextStepLine(step: string): string {
  return ui("Επόμενο βήμα: {step}", { step });
}
/** Asked before the open client's unsaved changes would be lost (a row, «Νέα καρτέλα πελάτη», «Πίσω στους ιστότοπούς μου»). */
export const LEAVE_TITLE = "Αποθήκευση αλλαγών του πελάτη;";
export const LEAVE_MESSAGE = "Η καρτέλα έχει αλλαγές που δεν έχουν αποθηκευτεί.";
export const LEAVE_DISCARD_LABEL = "Χωρίς αποθήκευση";
export const SEARCH_LABEL = "Αναζήτηση";
export const SEARCH_HINT = "Όνομα, πόλη, email, τηλέφωνο ή σημειώσεις.";
export const STATUS_FILTER_LABEL = "Κατάσταση";
export const ALL_STATUSES_LABEL = "Όλοι";
/** With no client at all the screen is this sentence and the «Νέα καρτέλα πελάτη» button, nothing else (UXF2-B12-G). */
export const EMPTY_CLIENTS = "Δεν υπάρχει ακόμη καμία καρτέλα πελάτη.";
/** The title of that empty block, over `EMPTY_CLIENTS`. */
export const EMPTY_CLIENTS_TITLE = "Έτοιμοι για τον πρώτο πελάτη";

/** Which parts of «Πελάτες» are drawn: with no client the filters, the list and the «Διαλέξτε…» panel give way to one empty block (a new card still shows its panel). */
export function clientsScreenParts(clientCount: number, panelOpen = false) {
  const hasClients = clientCount > 0;
  return { filters: hasClients, list: hasClients, panel: hasClients || panelOpen, emptyBlock: !hasClients && !panelOpen };
}

/** The fold's heading: «Λογαριασμοί (2 συμπληρωμένοι)», for one «(1 συμπληρωμένος)»; the count is `filledAccountCount`. */
export function accountsSummary(filledCount: number): string {
  if (filledCount === 1) return ui("Λογαριασμοί (1 συμπληρωμένος)");
  return ui("Λογαριασμοί ({count} συμπληρωμένοι)", { count: filledCount });
}
export const NO_MATCH = "Κανένας πελάτης δεν ταιριάζει με την αναζήτηση.";
/** The title over `NO_MATCH` or `NO_STATUS_MATCH`, and the button that empties the search box and the status filter. */
export const NO_MATCH_TITLE = "Καμία αντιστοίχιση";
export const CLEAR_SEARCH_LABEL = "Καθαρισμός αναζήτησης";
/** With an empty search box only the status filter narrows the list. */
export const NO_STATUS_MATCH = "Κανένας πελάτης δεν έχει αυτή την κατάσταση.";
export const PICK_CLIENT = "Διαλέξτε έναν πελάτη από τη λίστα, ή πατήστε «Νέα καρτέλα πελάτη».";
export const NO_SPECIALTY = "— Καμία ακόμη —";
export const NO_SITE = "— Κανένας ακόμη —";
/** Under a field the linked site answers (RS-UX-FIX-01): it is read from the site, so it is changed there. */
export const FROM_SITE_HINT = "Διαβάζεται από τον ιστότοπό του· αλλάξτε το στον επεξεργαστή.";
/** An «Εργασίες» step the linked site answers: shown as done or not, never ticked by hand. */
export const AUTO_TASK_NOTE = "αυτόματα, από τον ιστότοπο";

/** A site in the «Ιστότοπος» list: the name, then the folder, so two sites of the same name can be told apart (UX-024). */
export function siteOptionLabel(site: { displayName: string; slug: string }): string {
  return `${site.displayName} · ${site.slug}`;
}
export const SAVE_LABEL = "Αποθήκευση";
export const SAVING_LABEL = "Αποθηκεύεται…";
export const SAVED_NOTICE = "Αποθηκεύτηκε.";
export const DELETE_CLIENT_LABEL = "Διαγραφή";
export const DELETING_LABEL = "Διαγράφεται…";

/** The question before «Διαγραφή» of a client: what goes with him, and that his site stays. */
export function deleteClientQuestion(name: string): string {
  return ui("Να διαγραφεί ο πελάτης «{name}»; Διαγράφονται και οι εργασίες του, το ιστορικό email και τα αρχεία του δείγματος. Ο ιστότοπός του δεν αλλάζει.", { name });
}

// «Εκκαθάριση…» (plan 56): old prospects deleted after `PROSPECT_RETENTION_DAYS` without activity.
export const CLEANUP_LABEL = "Εκκαθάριση…";
export const CLEANUP_HINT = "Διαγράφει υποψήφιους χωρίς ιστότοπο που δεν είχαν καμία ενέργεια για πάνω από {days} ημέρες· πρώτα δείχνει ποιους.";
export const CANCEL_LABEL = "Άκυρο";
/** Where the technician runs `INGEST_PURGE` (shown inside «Για τον τεχνικό σας»). */
export const INGEST_PURGE_WHERE = "Στον φάκελο του restoria-ingest.";
/** The scraping tool keeps its own copy of what it found: the Owner runs its purge too. */
export const INGEST_PURGE_NOTE = "Το πρόγραμμα συλλογής δημόσιων στοιχείων ιατρών κρατά δικά του στοιχεία: ζητήστε από τον τεχνικό σας να τα διαγράψει και εκεί.";

/** Nothing to delete: one sentence instead of an empty dialog. */
export function nothingToCleanSentence(): string {
  return ui("Δεν υπάρχει κανείς για εκκαθάριση: κανένας «Υποψήφιος», «Επαφή» ή «Χαμένος» χωρίς ιστότοπο δεν έμεινε χωρίς ενέργεια πάνω από {days} ημέρες.", {
    days: PROSPECT_RETENTION_DAYS,
  });
}

/** The dialog's first sentence: how many, why, and what goes with them. */
export function cleanupIntro(count: number): string {
  const what =
    count === 1
      ? ui("Αυτός ο πελάτης δεν είχε καμία ενέργεια για πάνω από {days} ημέρες.", { days: PROSPECT_RETENTION_DAYS })
      : ui("Αυτοί οι {count} πελάτες δεν είχαν καμία ενέργεια για πάνω από {days} ημέρες.", { count, days: PROSPECT_RETENTION_DAYS });
  const gone = ui("Η «Διαγραφή» διαγράφει τα στοιχεία, τις εργασίες, το ιστορικό email, τα αρχεία και τους ιστότοπους-δείγματα, και δεν αναιρείται.");
  return `${what} ${gone}`;
}

/** One row of the dialog: «Δρ. Ελένη Ιωαννίδου · Επαφή · τελευταία ενέργεια 3/9/2025». */
export function cleanupRow(candidate: { name: string; status: ClientStatus; lastActivity: string }): string {
  const date = dateLabel(candidate.lastActivity);
  return `${candidate.name} · ${ui(statusLabel(candidate.status))} · ${ui("τελευταία ενέργεια {date}", { date })}`;
}

/** What «Διαγραφή» did: how many went, and how many stayed because they changed meanwhile. */
export function cleanupDoneSentence(deleted: number, skipped: number): string {
  const done = deleted === 1 ? ui("Διαγράφηκε 1 πελάτης.") : ui("Διαγράφηκαν {deleted} πελάτες.", { deleted });
  if (skipped === 0) return done;
  return `${done} ${ui("{skipped} έμειναν, γιατί άλλαξαν στο μεταξύ ή φτιάχνεται το δείγμα τους.", { skipped })}`;
}

export const TASKS_TITLE = "Εργασίες";
/** Its last sentence: unlike the form above, a task is stored the moment it is ticked, added or removed (UXF2-B12-G). */
export const TASKS_HINT = "Τα βήματα παράδοσης που ελέγχει ο ιστότοπος του πελάτη φαίνονται μόνα τους· τα άλλα τα σημειώνετε εσείς. Προσθέστε και δικές σας, με ημερομηνία αν θέλετε. Οι εργασίες αποθηκεύονται αμέσως.";
export const TASK_LABEL = "Εργασία";
export const TASK_DATE_LABEL = "Ημερομηνία";
export const TASK_DATE_HINT = "Προαιρετική: ως πότε πρέπει να γίνει.";
export const ADD_TASK_LABEL = "Προσθήκη";
export const REMOVE_TASK_LABEL = "Αφαίρεση";

export const SAMPLE_TITLE = "Δείγμα ιστότοπου";
export const SAMPLE_BUTTON = "Δείγμα ιστότοπου";
export const SAMPLE_AGAIN_BUTTON = "Νέο δείγμα";
/** The glossary's name for this number is «Παραλλαγή εμφάνισης» (UXF3-C14-S, C1-20). */
export const SAME_LOOK_LABEL = "Ίδια παραλλαγή εμφάνισης";
export const SAMPLE_HINT =
  "Φτιάχνει έναν ιστότοπο-πρόχειρο από το παράδειγμα ιατρού με τα στοιχεία του πελάτη και τυχαία εμφάνιση, και βγάζει δύο εικόνες (υπολογιστής, κινητό) και ένα αρχείο HTML που ανοίγει χωρίς internet. Ένα νέο δείγμα στέλνει το προηγούμενο στον Κάδο. Διαρκεί περίπου 10–20 δευτερόλεπτα.";
export const SAMPLE_RUNNING = "Φτιάχνεται το δείγμα· μην κλείσετε τον επεξεργαστή…";
export const SAMPLE_DONE = "Το δείγμα είναι έτοιμο.";
export const OPEN_LABEL = "Άνοιγμα";
export const EDIT_SAMPLE_LABEL = "Επεξεργασία";
export const VIEW_SAMPLE_LABEL = "Προβολή";

/** «Παραλλαγή εμφάνισης #1234 · Όνομα φακέλου: prospect-eleni-ioannidou»: which look and which folder the sample has. */
export function sampleLine(seed: number | null, slug: string): string {
  const look = seed === null ? "" : ui("Παραλλαγή εμφάνισης #{seed} · ", { seed });
  return ui("{look}Όνομα φακέλου: {slug}", { look, slug });
}

/** A file's size as people read it: «420 KB», «1,8 MB» (English: "1.8 MB"). */
export function fileSizeLabel(bytes: number): string {
  return fileSizeText(bytes, uiLanguage());
}

/** «Υποψήφιοι: 3 από 12.» — the polite count under the filter. */
export function clientCountSentence(shown: number, total: number): string {
  if (shown === total) return ui("Πελάτες: {total}.", { total });
  return ui("Εμφανίζονται {shown} από {total}.", { shown, total });
}

export function statusLabel(status: ClientStatus): string {
  return CLIENT_STATUS_LABELS[status];
}

/** `2026-11-21` → «21/11/2026», the way the Greek calendar writes a date; anything else is kept as it came. */
export function dayMonthYear(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${Number(match[3])}/${Number(match[2])}/${match[1]}`;
}

/** A due date as the Greek calendar writes it («12/10/2026»), and whether it has passed for an unticked task. */
export function dueDateLabel(dueDate: string, done: boolean, today: string): string {
  if (!dueDate) return "";
  const written = dayMonthYear(dueDate);
  return !done && dueDate < today ? ui("έως {written} · έληξε", { written }) : ui("έως {written}", { written });
}

/** The email templates (`client-email.ts` writes them), by the names the «Μήνυμα» dropdown shows. */
export const EMAIL_TEMPLATE_IDS = ["sample", "followUp", "askFacts"] as const;
export type EmailTemplateId = (typeof EMAIL_TEMPLATE_IDS)[number];

export const EMAIL_TEMPLATE_LABELS: Readonly<Record<EmailTemplateId, string>> = {
  sample: "Δείγμα ιστότοπου",
  followUp: "Υπενθύμιση",
  askFacts: "Στοιχεία για τον ιστότοπο",
};

export const EMAIL_TITLE = "Email";
export const EMAIL_HINT =
  "Ένα μήνυμα κάθε φορά, μόνο προς αυτόν τον πελάτη. «Άνοιγμα email» ανοίγει έτοιμο μήνυμα (με το αρχείο ή την εικόνα που χρειάζεται) στο πρόγραμμα email σας· για Gmail ή Outlook στο πρόγραμμα περιήγησης, δείτε τους «Άλλους τρόπους».";
export const TEMPLATE_LABEL = "Μήνυμα";
export const TEMPLATE_HINT = "Το κείμενο που θα σταλεί· στο τέλος λέει πάντα πώς απαντά κανείς «Όχι».";
export const DRAFT_BUTTON = "Άνοιγμα email";
export const DOWNLOAD_BUTTON = "Αποθήκευση ως αρχείο (.eml)";
export const OTHER_WAYS_LABEL = "Άλλοι τρόποι";
/** «Στοιχεία για τον ιστότοπο» only: the blank Word template to attach by hand (copied text, browser link). */
export const TEMPLATE_DOWNLOAD_BUTTON = "Λήψη κενού αρχείου (.docx)";
export const DOWNLOADED_NOTICE = "Το μήνυμα αποθηκεύτηκε ως αρχείο .eml στις λήψεις σας· ανοίξτε το με το πρόγραμμα email σας.";
export const COPY_BUTTON = "Αντιγραφή κειμένου";
export const COPIED_NOTICE = "Το κείμενο αντιγράφηκε· επικολλήστε το σε νέο μήνυμα.";
export const COPY_NOTICE_FALLBACK = "Η αντιγραφή δεν επιτράπηκε από το πρόγραμμα περιήγησης· χρησιμοποιήστε το «Άνοιγμα με το πρόγραμμα περιήγησης».";
/** The `mailto:` link: Gmail or Outlook on the web when the Owner chose one for mail links (once «Webmail»). */
export const WEBMAIL_LINK = "Άνοιγμα με το πρόγραμμα περιήγησης";
export const SEND_BUTTON = "Αποστολή";
export const SENDING_LABEL = "Αποστέλλεται…";
export const NEEDS_EMAIL = "Γράψτε πρώτα το email του πελάτη στα στοιχεία του και πατήστε «Αποθήκευση».";
export const EMAIL_LOG_TITLE = "Ιστορικό email";
export const EMAIL_LOG_EMPTY_TITLE = "Κανένα email ακόμη";
export const EMAIL_LOG_EMPTY = "Δεν έχει φύγει ακόμη κανένα email προς αυτόν τον πελάτη.";

export const MAIL_SETTINGS_BUTTON = "Ρυθμίσεις email";
export const MAIL_SETTINGS_TITLE = "Ρυθμίσεις email";
export const MAIL_SETTINGS_INTRO =
  "Ο λογαριασμός email σας, για την «Αποστολή» από τη Restoria. Για το «Άνοιγμα email» δεν χρειάζεται τίποτα εδώ.";
export const PASSWORD_STORED = "Ο κωδικός εφαρμογής είναι αποθηκευμένος.";
export const PASSWORD_MISSING = "Δεν έχει αποθηκευτεί κωδικός εφαρμογής.";

/** The fold above the buttons that shows the drafted message's text (UXF3-C14-S, C1-19). */
export const SEE_MESSAGE_LABEL = "Δείτε το μήνυμα";

/** «Να σταλεί τώρα το μήνυμα…;» — the confirmation before «Αποστολή»; it points to the text the Owner can read first. */
export function sendQuestion(recipient: string, subject: string): string {
  return ui("Να σταλεί τώρα το μήνυμα «{subject}» στο {recipient}; Το κείμενο φαίνεται στο «Δείτε το μήνυμα». Φεύγει από τον λογαριασμό σας και δεν παίρνεται πίσω.", { subject, recipient });
}

/** What a log line says happened. */
function wayLabel(way: "draft" | "send", ok: boolean): string {
  if (way === "draft") return ok ? ui("Πρόχειρο") : ui("Δεν άνοιξε");
  return ok ? ui("Στάλθηκε") : ui("Δεν στάλθηκε");
}

/**
 * One line of the email log: «6/10/2026 14:25 · Πρόχειρο · Δείγμα ιστότοπου για το ιατρείο σας». A failure's reason
 * is stored as a code and said in the editor's language (an older row's Greek sentence as it was stored).
 */
export function emailLogLine(entry: { way: "draft" | "send"; ok: boolean; subject: string; detail: string; createdAt: string }): string {
  const date = dateTimeLabel(entry.createdAt);
  const way = wayLabel(entry.way, entry.ok);
  const detail = entry.ok || !entry.detail ? "" : ` (${mailProblemSentence(entry.detail)})`;
  return `${date} · ${way} · ${entry.subject}${detail}`;
}

export const CLOUDFLARE_TITLE = "Cloudflare";
export const CLOUDFLARE_HINT = "Ο ιστότοπος του πελάτη στον δικό του λογαριασμό Cloudflare· τα κουμπιά έχουν τα ίδια ονόματα με το μενού «⋯» στο «Οι ιστότοποί μου».";
export const NO_LINKED_SITE = "Διαλέξτε τον ιστότοπο του πελάτη στο πεδίο «Ιστότοπος» και πατήστε «Αποθήκευση».";
export const SITE_GONE = "Ο ιστότοπος που διαλέξατε δεν υπάρχει πια στο «Οι ιστότοποί μου».";
export const READ_ONLY_SITE = "Αυτός ο ιστότοπος είναι μόνο για ανάγνωση εδώ, οπότε δεν δημοσιεύεται από αυτόν τον υπολογιστή.";
export const NOT_PUBLISHED_YET = "Δεν έχει δημοσιευτεί ακόμη· «Πρώτη δημοσίευση…» τον ανεβάζει στον λογαριασμό του.";
// The buttons «Κατάσταση δημοσίευσης…» and «Επαναφορά έκδοσης…» are named by `PUBLISH_MENU_LABELS`, as on the dashboard (UXF2-B5-G).
/** Why rollback is off for a site hidden from the public: the way out is the dashboard's own menu item. */
export const ROLLBACK_HIDDEN_REASON = "Ο ιστότοπος είναι κρυφός από το κοινό· πρώτα «{name}».";
const WORKER_FACT_LABEL = "Ιστότοπος στο Cloudflare (Worker)";
// No «↗» of its own: the link's `NewTabNote` draws the arrow and says «ανοίγει σε νέα καρτέλα» (UXF2-B7-C review).
export const CLOUDFLARE_LINK = "Cloudflare";

/** The site's Worker in the Cloudflare dashboard, or `null` before it has one. */
export function cloudflareWorkerUrl(accountId: string | null, workerName: string | null | undefined): string | null {
  if (!accountId || !workerName) return null;
  return `https://dash.cloudflare.com/${encodeURIComponent(accountId)}/workers/services/view/${encodeURIComponent(workerName)}/production`;
}

/** «06/10/2026» (Athens), or «—» for none. */
export function dateLabel(iso: string | null | undefined): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return "—";
  return formatOperatorDate(iso);
}

/** «06/10/2026 14:25» (Athens, the one style of every operator date), or «—» for none. */
export function dateTimeLabel(iso: string | null | undefined): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return "—";
  return formatOperatorDateTime(iso);
}

interface CloudflareFact {
  readonly label: string;
  readonly value: string;
  /** The address, as a link. */
  readonly href?: string;
}

/** The rows of the Cloudflare facts: account, Worker, address, last publish (each «—» while unknown). */
export function cloudflareFacts(info: { accountId: string | null; workerName?: string | null; url: string | null; lastPublishedAt?: string | null }): CloudflareFact[] {
  return [
    { label: ui("Λογαριασμός"), value: info.accountId ?? "—" },
    { label: ui(WORKER_FACT_LABEL), value: info.workerName ?? "—" },
    info.url ? { label: ui("Διεύθυνση"), value: info.url, href: info.url } : { label: ui("Διεύθυνση"), value: "—" },
    { label: ui("Τελευταία δημοσίευση"), value: dateTimeLabel(info.lastPublishedAt) },
  ];
}

