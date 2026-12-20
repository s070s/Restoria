/**
 * «Οδηγός παράδοσης…» (plan 36 task 6, regrouped in plan 62 Phase 3): every step of handing a new client's site over,
 * in three groups — «Τώρα» (the session with the Owner at the keyboard), «Μετά τον τομέα» (once the Doctor has bought
 * his domain) and «Αργότερα» — each «έγινε», «αυτόματα» (a command of the editor does it) or «χρειάζεται εσάς» (a
 * person must act, with the exact clicks and a link). It replaces the hand-written handover list for new clients.
 *
 * Built from facts the editor already has without asking anyone: the site's `deploy` block, its `handoff` block (the
 * client preset), the client's «Λογαριασμοί», a few document fields (`noindex`, the legal details, the domain), and —
 * when the dialog has asked Cloudflare — the live badge of «Κατάσταση δημοσίευσης…» and the domain checks
 * (`handover-checks.ts`: «Always Use HTTPS», workers.dev, the Google TXT). A step the editor can check (`checked`)
 * ticks itself; a step only a person can know (`manual`: «Νομικές σελίδες», «Email τομέα») is done only when ticked, in the guide or on the
 * client's record (UXF-20). When every such step is done the guide offers «Εκτύπωση πακέτου παράδοσης…» and «Σήμανση ως παραδομένο». Pure, so a node
 * test pins every state.
 */
import type { PublishBadge } from "../publish/types";
import { CLIENTS_PAGE_PATH, clientRecordPath } from "./clients-copy";
import type { FleetLastReport } from "./fleet-last-report";
import { buildNoteOf } from "./handover-build-note";
import { searchConsoleSteps } from "./go-public";
import { listingKitMessage, missingListingFacts, type ListingFacts } from "./listing-kit";
import { unconfirmedTurnstileHosts } from "./turnstile-hosts";
import { ui } from "@/lib/ui-text";

export type HandoverState = "done" | "automatic" | "needs_you";

export const HANDOVER_STATE_LABELS: Readonly<Record<HandoverState, string>> = {
  done: "έγινε",
  automatic: "αυτόματα",
  needs_you: "χρειάζεται εσάς",
};

/** Who acts in a step: the editor (a command), the operator, the doctor, or a lawyer. */
export type HandoverActor = "editor" | "you" | "doctor" | "lawyer";

/** When a step is done: in the handover session, once the domain is bought, or later. */
export const HANDOVER_GROUPS = ["now", "afterDomain", "later"] as const;
export type HandoverGroup = (typeof HANDOVER_GROUPS)[number];

export const HANDOVER_GROUP_LABELS: Readonly<Record<HandoverGroup, string>> = {
  now: "Τώρα",
  afterDomain: "Μετά τον τομέα",
  later: "Αργότερα",
};

/** What the editor knows about one site, read from disk by `GET /restoria/api/sites/[slug]/handover`. */
export interface HandoverFacts {
  readonly provisioned: boolean;
  /** The account the first publish used, else the one the client preset named. */
  readonly accountId: string | null;
  readonly url: string | null;
  /** The last publish was a test one (the client's own details were not checked). */
  readonly test: boolean;
  /** The custom domain attached to the Worker (`deploy.domain`). */
  readonly attachedDomain: string | null;
  /** The domain the site is meant to have (the document's `identity.domain`, else the preset's). */
  readonly plannedDomain: string | null;
  readonly fromPreset: boolean;
  readonly unfilled: readonly string[];
  /** The document still hides the site from search engines. */
  readonly noindex: boolean;
  /** Every required legal detail of the footer (`REQUIRED_LEGAL_FIELDS`) is filled in. */
  readonly legalDetails: boolean;
  /** The editor's names of the required legal details still empty (`missingLegalDetails`); absent = unknown. */
  readonly legalMissing?: readonly string[];
  /** The e-mail of the editor's Cloudflare user (the settings' check), which the Doctor invites; absent = unknown. */
  readonly developerEmail?: string | null;
  /** The client's «Λογαριασμοί» have the Cloudflare login written (on his «Πελάτες» record or in the client file). */
  readonly accountsRecorded?: boolean;
  /** The id of the «Πελάτες» record linked to this site, `null` when none is: the «Λογαριασμοί» step opens it. */
  readonly clientId?: number | null;
  /**
   * How many fields still stop a real publish (`siteMissing`, the list of «Τι λείπει πριν τη δημοσίευση»): «Στοιχεία ιστότοπου»
   * is done at 0. Absent = not counted, and the step claims nothing.
   */
  readonly blockingCount?: number;
  /**
   * The guide's steps written on the client's record (`RECORDED_STEP_TASKS`): the lawyer and mail steps the Owner ticked,
   * and the last live «Έλεγχος online». Absent = none (or no client on the record).
   */
  readonly recorded?: readonly string[];
  /** A client of this site is «Παραδόθηκε» (set by «Σήμανση ως παραδομένο»). */
  readonly handedOver?: boolean;
  /** A client of this site that is not «Χάθηκε» exists: the one «Σήμανση ως παραδομένο» changes. Absent = none. */
  readonly activeClient?: boolean;
  /**
   * The Turnstile step (RS-TURNSTILE-HANDOVER): `required` when the site shows a form or a newsletter, with the hostnames
   * its widget must list and the ones the Owner confirmed (`turnstile-hosts.ts`). Absent = the step is left out.
   */
  readonly turnstile?: { readonly required: boolean; readonly needed: readonly string[]; readonly confirmed: readonly string[] };
  /**
   * The office facts of the listing kit of «Κατάλογοι» (RS-ONBOARD-06), read from the site's content; absent = the caller did
   * not read them, and the step carries no kit.
   */
  readonly listing?: ListingFacts;
  /**
   * The last fleet-health report (RS-SCALE-04) cut down to this site (RS-ONBOARD-02): `report` `null` = there is none;
   * the field absent = the caller did not read it, and the «Έλεγχος online» step adds no note.
   */
  readonly fleetReport?: { readonly slug: string; readonly report: FleetLastReport | null; readonly publishedAt: string | null; readonly recordedSha?: string | null };
}

/**
 * What the editor checked live for an attached domain (`handover-checks.ts`); each `null` when it could not be read
 * (no key, a lock, Cloudflare unreachable): the step then waits instead of claiming anything.
 */
export interface HandoverChecks {
  /** «Always Use HTTPS» is on for the domain's zone (D6 of «Σύνδεση τομέα…»). */
  readonly https: boolean | null;
  /** The workers.dev and preview addresses are off now (D7) and in `wrangler.jsonc` (D8). */
  readonly workersDevOff: boolean | null;
  /** A `google-site-verification=…` TXT record answers for the domain in public DNS. */
  readonly googleTxt: boolean | null;
}

/** One line of «Έλεγχος παράδοσης» ends in one of these: it passed, it failed, or the editor could not read it. */
export type HandoverVerifyState = "pass" | "fail" | "unreadable";

export const HANDOVER_VERIFY_STATE_LABELS: Readonly<Record<HandoverVerifyState, string>> = {
  pass: "πέρασε",
  fail: "απέτυχε",
  unreadable: "δεν διαβάστηκε",
};

/** One check of `docs/developer/ACCESS-MODEL/` §0b that a machine can make: its line number there, what it found and what to do. */
export interface HandoverVerifyLine {
  readonly id: string;
  /** The line of the §0b list this check belongs to (2 to 10). */
  readonly item: number;
  readonly label: string;
  readonly state: HandoverVerifyState;
  /** What was found, in Greek. Never a key, a token or a provider's raw answer. */
  readonly note: string;
  /** What to do when it did not pass; `null` for a pass. */
  readonly todo: string | null;
  /** The command a technician runs for the `todo` (UXF-18), shown inside «Για τον τεχνικό σας». */
  readonly technician?: string;
}

/** The answer of `POST …/handover/verify` (`handover-verify.ts`): every line, and when it was read. */
export interface HandoverVerification {
  readonly lines: readonly HandoverVerifyLine[];
  readonly checkedAt: string;
}

/** The guide step «Έλεγχος παράδοσης»: done only when the check ran and every line passed. */
export const VERIFY_STEP_ID = "verify";

/** The guide step «Έλεγχος online»: its live answer is recorded on the client's record (`RECORDED_STEP_TASKS`). */
export const ONLINE_STEP_ID = "online";

/** The guide step «Προεπισκόπηση συνδέσμου»: ticks itself when the live home page's link preview reads right. */
export const PREVIEW_STEP_ID = "preview";

/** What the link-preview check found (`publish/link-preview-check.ts`): «πέρασε», «απέτυχε» or «δεν διαβάστηκε», in Greek. */
export interface LinkPreviewCheck {
  readonly state: HandoverVerifyState;
  readonly note: string;
}

/** Every line passed; a line that could not be read is never a pass. */
export function verificationPasses(verification: HandoverVerification | null): boolean {
  return verification !== null && verification.lines.length > 0 && verification.lines.every((line) => line.state === "pass");
}

/** A ready message for the Doctor (plan 39 task 2b), copied with «Αντιγραφή» and sent by the operator. */
export interface HandoverMessage {
  readonly label: string;
  readonly text: string;
}

export interface HandoverStep {
  readonly id: string;
  readonly group: HandoverGroup;
  readonly title: string;
  readonly actor: HandoverActor;
  readonly state: HandoverState;
  /** The editor checks this step itself: it ticks on its own, and the guide is complete when all of them are done. */
  readonly checked: boolean;
  /** What happens or what to do, in Greek, with the exact clicks for a person. */
  readonly detail: string;
  /** The operator's (or the doctor's) minutes for a step a person does; 0 for a command of the editor. */
  readonly minutes: number;
  /** The words the row opens with instead of the actor's (`HANDOVER_ACTOR_HEADS`), for a step two people share (UXF-21). */
  readonly head?: string;
  /** The Owner's own minutes of a step another actor leads: counted in «Περίπου N λεπτά για τα δικά σας βήματα». */
  readonly ownerMinutes?: number;
  /** The command a technician runs when the step's text asks the Owner to ask for one (UXF-18), shown inside «Για τον τεχνικό σας». */
  readonly technician?: string;
  readonly url?: string;
  /** A page of the editor this step is done in, opened in the same tab («Άνοιγμα στους «Πελάτες»»). */
  readonly appLink?: string;
  /** What to send the Doctor so he does his part of this step. */
  readonly message?: HandoverMessage;
  /** A second message for later in the same step (the domain's nameserver change, after «Σύνδεση τομέα…»). */
  readonly laterMessage?: HandoverMessage;
  /** The editor's command that does (the rest of) this step, when it is not a fixed one (`STEP_COMMANDS`). */
  readonly command?: HandoverCommand;
  /** The document field this step is done in: «Μετάβαση» opens the site editor at it (`editorFieldUrl`). */
  readonly field?: readonly string[];
  /** A person ticks this step (the guide's tick box, or the client's checklist): it is done only when ticked, never from a proxy. */
  readonly manual?: boolean;
  /** The account workflow that does this step (`HANDOVER_WORKFLOWS`, set by `withWorkflowTicks`): «Άνοιγμα ροής» opens its run view. */
  readonly workflowId?: string;
}

/** What a manual step says while nobody has ticked it: not «χρειάζεται εσάς», which promises a person is on it. */
const HANDOVER_NOT_DONE_LABEL = "Δεν έγινε ακόμη";

/** The word shown for a step's state: a manual step still open says «Δεν έγινε ακόμη». */
export function handoverStateLabel(step: Pick<HandoverStep, "state" | "manual">): string {
  if (step.manual === true && step.state === "needs_you") return HANDOVER_NOT_DONE_LABEL;
  return HANDOVER_STATE_LABELS[step.state];
}

/** The editor's «Εκτός μηχανών αναζήτησης» switch (`identity.noindex`). */
const NOINDEX_FIELD = ["identity", "noindex"] as const;

/**
 * The legal details the footer needs before the site opens to search engines, with the names the editor's
 * «Νομικά στοιχεία» card shows, and the document field each is typed in («Μετάβαση»). The ΓΕΜΗ number is optional
 * (not every practice has one), so it is not here. An empty seat is not asked for while the office has an address: the
 * footer's contact column already shows that address (`missingLegalDetails`).
 */
export const REQUIRED_LEGAL_FIELDS = [
  { key: "legalName", label: "Επωνυμία", path: ["identity", "legal", "legalName", "el"] },
  { key: "vatNumber", label: "ΑΦΜ", path: ["identity", "legal", "vatNumber"] },
  { key: "doy", label: "ΔΟΥ", path: ["identity", "legal", "doy"] },
  { key: "registeredAddress", label: "Έδρα", path: ["identity", "legal", "registeredAddress"] },
] as const;

type LegalKey = (typeof REQUIRED_LEGAL_FIELDS)[number]["key"];

/** The document's `identity.legal`, as far as the handover reads it. */
interface LegalDetails {
  readonly legalName: { readonly el: string } | null;
  readonly vatNumber: string | null;
  readonly doy: string | null;
  readonly registeredAddress: string | null;
}

/** The text of one legal detail: the Greek half of the business name, the others as they are. */
function legalValue(legal: LegalDetails, key: LegalKey): string {
  if (key === "legalName") return legal.legalName?.el ?? "";
  return legal[key] ?? "";
}

/**
 * The Greek names of the required legal details still empty; all of them when the block is not switched on. The seat
 * counts as given while `officeAddress` (the whole line the site shows) has text: the footer's contact column already shows it.
 */
export function missingLegalDetails(legal: LegalDetails | null | undefined, officeAddress = ""): string[] {
  const seatFollowsOffice = officeAddress.trim() !== "";
  const isEmpty = (field: (typeof REQUIRED_LEGAL_FIELDS)[number]) => !legal || legalValue(legal, field.key).trim() === "";
  const missing = REQUIRED_LEGAL_FIELDS.filter((field) => isEmpty(field) && !(field.key === "registeredAddress" && seatFollowsOffice));
  return missing.map((field) => field.label);
}

const CLOUDFLARE_SIGNUP = "https://dash.cloudflare.com/sign-up";
/**
 * Two Cloudflare logins in one browser mix up easily (test handover finding 17): every step in the doctor's account
 * starts the same way.
 */
const PRIVATE_WINDOW =
  "Κάνετε τα βήματα στον λογαριασμό του ιατρού σε ιδιωτικό παράθυρο του προγράμματος περιήγησης και ελέγξτε πρώτα πάνω αριστερά ότι το όνομα του λογαριασμού είναι το δικό του.";

/** Where the Doctor's messages name the operator's Cloudflare login when the settings' check has not read it. */
export const DEVELOPER_EMAIL_PLACEHOLDER = "[το email σας στο Cloudflare]"; // ui-text-keep: named inside the Greek message to the Doctor

/** The account step's message: the Doctor signs up, invites the operator as Super Administrator, sends the Account ID. */
function accountMessage(developerEmail: string | null | undefined): HandoverMessage {
  const email = developerEmail || DEVELOPER_EMAIL_PLACEHOLDER;
  return {
    label: ui("Μήνυμα για τον ιατρό: λογαριασμός Cloudflare"),
    text: [
      "Καλησπέρα σας. Για τον νέο σας ιστότοπο χρειάζεται ένας δωρεάν λογαριασμός Cloudflare στο όνομά σας (περίπου 5 λεπτά):", // ui-text-keep: the message to the Doctor stays Greek
      `1. Ανοίξτε ${CLOUDFLARE_SIGNUP}, εγγραφείτε με το email του ιατρείου, πατήστε τον σύνδεσμο επιβεβαίωσης που θα λάβετε και ενεργοποιήστε την επαλήθευση σε δύο βήματα (2FA).`, // ui-text-keep: the message to the Doctor stays Greek
      `2. Μέσα στον λογαριασμό: Account settings → Members → Invite members → γράψτε ${email} → Add permission policies → περιοχή «Entire account» → Overall roles → «Super Administrator - All Privileges» → Create policy → Invite members.`, // ui-text-keep: the message to the Doctor stays Greek
      "3. Στείλτε μου το Account ID: οι 32 χαρακτήρες στη διεύθυνση της σελίδας μετά το dash.cloudflare.com/ (ή στην αρχική σελίδα του λογαριασμού, δεξιά, «Account ID»).", // ui-text-keep: the message to the Doctor stays Greek
      "Ο λογαριασμός και ο ιστότοπος είναι δικά σας· εγώ μπαίνω ως διαχειριστής μόνο για να τον στήσω και να τον συντηρώ. Ευχαριστώ!", // ui-text-keep: the message to the Doctor stays Greek
    ].join("\n"),
  };
}

/** The head of a step the Doctor and the Owner do together (the account and the domain). */
const ACCOUNT_SHARED_HEAD = "Ο ιατρός και εσείς";

function accountStep(facts: HandoverFacts): HandoverStep {
  const known = facts.accountId ? ui("Το Account ID {accountId} είναι ήδη γνωστό.", { accountId: facts.accountId }) : "";
  return {
    id: "account",
    group: "now",
    title: ui("Λογαριασμός Cloudflare"),
    actor: "doctor",
    state: facts.provisioned ? "done" : "needs_you",
    checked: true,
    // A lead sentence says who does what; then one short numbered line per step and person (RS-UX-FIX-04, UX-026).
    detail: [
      ui("Ο ιατρός ανοίγει λογαριασμό Cloudflare και σας προσκαλεί· εσείς δέχεστε την πρόσκληση."),
      ui("1. Ο ιατρός: κάνει την εγγραφή στο Cloudflare, σας προσκαλεί ως «Super Administrator» (πλήρης πρόσβαση) και σας στέλνει το «Account ID» (ο κωδικός του λογαριασμού). Στείλτε του το μήνυμα παρακάτω («Αντιγραφή»)."),
      ui("2. Εσείς: δέχεστε την πρόσκληση από το γραμματοκιβώτιό σας και γράφετε το Account ID στην «Πρώτη δημοσίευση…» → «Λογαριασμός Cloudflare». {privateWindow}", { privateWindow: ui(PRIVATE_WINDOW) }),
      ui("3. Εσείς, μία φορά για όλους τους ιστότοπους: αν το κλειδί σας δεν έχει «All accounts», οι «Ρυθμίσεις δημοσίευσης…» δείχνουν πώς να το αλλάξετε. Το κλειδί χρειάζεται επίσης τις άδειες χρήστη «API Tokens: Edit», «User Details: Read» και «Memberships: Edit» (το κλειδί κατασκευής κάθε ιστότοπου το φτιάχνει ο ίδιος ο ιατρός με τη δική του σύνδεση)."),
      known,
    ]
      .filter(Boolean)
      .join("\n"),
    minutes: 3,
    head: ACCOUNT_SHARED_HEAD,
    ownerMinutes: 2,
    url: CLOUDFLARE_SIGNUP,
    message: accountMessage(facts.developerEmail),
  };
}

/** «Λογαριασμοί»: what the pack names for each account (login, where 2FA and recovery codes are kept). */
function accountsStep(facts: HandoverFacts): HandoverStep {
  return {
    id: "accounts",
    group: "now",
    title: ui("Λογαριασμοί"),
    actor: "you",
    state: facts.accountsRecorded ? "done" : "needs_you",
    checked: true,
    detail: ui("Γράψτε στους «Πελάτες» με ποιο email μπαίνει ο ιατρός σε κάθε λογαριασμό.") + " " + ui("Στους «Πελάτες», στον πελάτη του ιστότοπου, γράψτε στους «Λογαριασμοί» (Cloudflare, Google, Brevo, καταχωρητής) με ποιο email ή όνομα μπαίνει ο ιατρός και πού φυλάσσει την 2FA και τους κωδικούς ανάκτησης. Ποτέ κωδικούς: το «Πακέτο παράδοσης» δεν γράφει ποτέ κωδικό· τον ξέρει μόνο ο ιατρός."),
    minutes: 2,
    appLink: facts.clientId ? clientRecordPath(facts.clientId) : CLIENTS_PAGE_PATH,
  };
}

function detailsStep(facts: HandoverFacts): HandoverStep {
  // Done when nothing blocks a real publish any more (the list of «Τι λείπει πριν τη δημοσίευση»), whether or not one happened.
  const checked = facts.blockingCount === 0;
  const start = facts.fromPreset ? "" : ui(" (Πιο γρήγορα: «Νέος ιστότοπος…» → «Νέος πελάτης…».)");
  return {
    id: "details",
    group: "now",
    title: ui("Στοιχεία ιστότοπου"),
    actor: "you",
    state: checked ? "done" : "needs_you",
    checked: true,
    // The list of what is left is read live (`missing-copy.ts`), not the one written at creation, which never follows the Owner's edits.
    detail: ui("Συμπληρώστε στον επεξεργαστή ό,τι κρατά ακόμη το παράδειγμα και βάλτε τις φωτογραφίες στις ενότητες. Το «Τι λείπει πριν τη δημοσίευση» (κουμπί παρακάτω ή Ctrl K) το δείχνει, με «Μετάβαση» σε κάθε γραμμή. Μια κανονική «Δημοσίευση» σταματά όσο μένουν τα στοιχεία του ιατρού του παραδείγματος και, σε ιστότοπο από αρχείο πελάτη, τα κείμενά του· η «Δοκιμαστική δημοσίευση» τα δείχνει μόνο ως προειδοποιήσεις.{start}", { start }),
    minutes: 5,
    command: "missing",
  };
}

/** A step ticked on the client's record: the guide's tick box and the client's checklist write the same task. */
function recordedState(facts: HandoverFacts, stepId: string): HandoverState {
  return facts.recorded?.includes(stepId) ? "done" : "needs_you";
}

function legalStep(facts: HandoverFacts): HandoverStep {
  const missing = facts.legalDetails ? [] : (facts.legalMissing ?? []);
  const left = missing.length > 0 ? ui(" Λείπουν: {fields}.", { fields: missing.map((label) => ui(label)).join(", ") }) : "";
  // «Μετάβαση» opens the first detail still missing: the seat alone sends the Owner to the seat, not to the name.
  const firstMissing = REQUIRED_LEGAL_FIELDS.find((field) => missing.includes(field.label)) ?? REQUIRED_LEGAL_FIELDS[0];
  return {
    id: "legal",
    group: "now",
    title: ui("Νομικά στοιχεία"),
    actor: "you",
    state: facts.legalDetails ? "done" : "needs_you",
    checked: true,
    detail: ui("Επωνυμία, ΑΦΜ, ΔΟΥ και έδρα στο υποσέλιδο. Ο ιατρός τα δίνει· εσείς τα γράφετε στον επεξεργαστή, «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Νομικά στοιχεία» («Εμφάνιση νομικών στοιχείων»), και πατάτε «Δημοσίευση». Η έδρα γράφεται μόνο όταν διαφέρει από τη διεύθυνση του ιατρείου· κενή, δεν εμφανίζεται στο υποσέλιδο.") + left,
    minutes: 2,
    field: firstMissing.path,
  };
}

function firstPublishStep(facts: HandoverFacts): HandoverStep {
  return {
    id: "firstPublish",
    group: "now",
    title: ui("Πρώτη δημοσίευση"),
    actor: "editor",
    state: facts.provisioned ? "done" : "automatic",
    checked: true,
    detail:
      ui("Η «Πρώτη δημοσίευση…» δημοσιεύει τον ιστότοπο στον λογαριασμό του ιατρού (συνήθως 4–5 λεπτά).") +
      " " +
      ui("«Πρώτη δημοσίευση…» εδώ, με τον λογαριασμό του πελάτη: καταχωρεί το κλειδί κατασκευής του ιατρού (το φτιάχνετε μαζί του και το επικολλάτε εσείς), δημιουργεί το ιδιωτικό αποθετήριο και τον Worker με την αυτόματη κατασκευή και τον κατασκευάζει (συνήθως 4–5 λεπτά). Όσο κατασκευάζεται, η «Κατάσταση δημοσίευσης…» δείχνει την πρόοδο και εσείς συνεχίζετε με τα επόμενα βήματα. Αν το Cloudflare ζητήσει μία φορά σύνδεση με το GitHub, η κάρτα «χρειάζεται εσάς» δείχνει το κουμπί."),
    minutes: 1,
  };
}

/** Right after a publish the edge may still serve the previous copy for a moment (test handover finding 20). */
const REFRESH_AFTER_PUBLISH =
  "Αν ανοίξετε τον ιστότοπο αμέσως μετά από μια δημοσίευση, ανανεώστε τη σελίδα σε περίπου 1 λεπτό: το Cloudflare μπορεί για λίγο να δείχνει το προηγούμενο αντίγραφο.";

/**
 * What a live status badge says about «Έλεγχος online»: `true` = the site answers (online, or online with local changes
 * not yet published), `false` = it clearly does not (failed, offline, never published), `null` = nothing clear (a build
 * running, an older version, no answer). The one reading of a badge: the guide shows it, the server records it and
 * checks it before «Σήμανση ως παραδομένο».
 */
export function onlineVerdict(badge: PublishBadge | null): boolean | null {
  if (badge === "online" || badge === "unpublished_changes") return true;
  if (badge === "failed" || badge === "offline" || badge === "local_only") return false;
  return null;
}

function onlineStep(facts: HandoverFacts, liveBadge: PublishBadge | null, now: Date): HandoverStep {
  const verdict = onlineVerdict(liveBadge);
  const failed = liveBadge === "failed";
  // The last answer the guide recorded stands only while there is no live one: a clear live answer, positive or negative, wins.
  const waiting = liveBadge === null || liveBadge === "building";
  const recorded = waiting && facts.recorded?.includes(ONLINE_STEP_ID) === true;
  const state: HandoverState = verdict === true ? "done" : verdict === false ? "needs_you" : recorded ? "done" : "automatic";
  const where = facts.url ? ` (${facts.url})` : "";
  // The note only informs: the step ticks from the live badge, never from a report.
  const buildNote =
    facts.fleetReport === undefined ? null : buildNoteOf(facts.fleetReport.report, facts.fleetReport.slug, now, facts.fleetReport.publishedAt, facts.fleetReport.recordedSha ?? null);
  const note = buildNote === null ? "" : ` ${buildNote.text}`;
  return {
    id: ONLINE_STEP_ID,
    group: "now",
    title: ui("Έλεγχος δημοσιευμένου ιστότοπου"),
    actor: "editor",
    state,
    checked: true,
    detail: failed
      ? ui("Η τελευταία κατασκευή απέτυχε: ανοίξτε «Κατάσταση δημοσίευσης…» για τον λόγο και πατήστε «Νέα κατασκευή».") + note
      : verdict === false
        ? ui("Ο ιστότοπος δεν απαντά τώρα (κρυφός από το κοινό ή χωρίς δημοσίευση): ανοίξτε «Κατάσταση δημοσίευσης…» για τον λόγο.") + note
        : ui("Ο επεξεργαστής ελέγχει ότι η διεύθυνση του ιστότοπου δείχνει την τελευταία έκδοση.") +
          " " +
          ui("Η «Κατάσταση δημοσίευσης…» ελέγχει ότι η διεύθυνση δείχνει την τελευταία έκδοση{where}. {refreshAfterPublish}", { where, refreshAfterPublish: ui(REFRESH_AFTER_PUBLISH) }) + note,
    minutes: 0,
    ...(buildNote?.technician ? { technician: buildNote.technician } : {}),
  };
}

/**
 * Where the domain message names the domain before one is chosen. Part of the message to the Doctor, so it stays
 * Greek whatever the editor's language (a `ui()` here once put English inside the Greek message).
 */
const CHOSEN_DOMAIN_PLACEHOLDER = "τον τομέα που διαλέξαμε"; // ui-text-keep: named inside the Greek message to the Doctor

/** The domain step's message: the Doctor buys the domain in his name (a .gr one at a Greek registrar). */
function domainMessage(plannedDomain: string | null): HandoverMessage {
  const domain = plannedDomain ?? CHOSEN_DOMAIN_PLACEHOLDER;
  return {
    label: ui("Μήνυμα για τον ιατρό: αγορά τομέα"),
    text: [
      `Για τη διεύθυνση του ιστότοπου χρειάζεται να αγοράσετε στο όνομά σας ${domain}:`, // ui-text-keep: the message to the Doctor stays Greek
      `1. Συνδεθείτε στο https://dash.cloudflare.com/ → Domains → Register a domain → γράψτε ${domain} → Purchase → τα στοιχεία σας ως κάτοχος → πληρωμή με την κάρτα σας.`, // ui-text-keep: the message to the Doctor stays Greek
      "2. Αν ο τομέας τελειώνει σε .gr, το Cloudflare δεν τον πουλά: αγοράστε τον από Έλληνα καταχωρητή (π.χ. papaki.gr, pointer.gr ή top.gr) και πείτε μου από πού.", // ui-text-keep: the message to the Doctor stays Greek
      "Πείτε μου όταν ολοκληρωθεί· τη σύνδεση με τον ιστότοπο την κάνω εγώ.", // ui-text-keep: the message to the Doctor stays Greek
    ].join("\n"),
  };
}

/** Where the nameserver message names the two nameservers: the Owner pastes those «Σύνδεση τομέα…» shows. */
const NAME_SERVER_PLACEHOLDERS = ["[1ος nameserver του Cloudflare]", "[2ος nameserver του Cloudflare]"] as const; // ui-text-keep: named inside the Greek message to the Doctor

/**
 * The domain step's later message: a domain bought at another registrar (every .gr one) points at Cloudflare. Papaki
 * first (the usual .gr registrar), then any registrar, with the two nameservers to paste.
 */
function nameServerMessage(plannedDomain: string | null): HandoverMessage {
  const domain = plannedDomain ?? CHOSEN_DOMAIN_PLACEHOLDER;
  const [first, second] = NAME_SERVER_PLACEHOLDERS;
  return {
    label: ui("Μήνυμα για τον ιατρό: nameservers"),
    text: [
      `Τελευταίο βήμα για ${domain}: ο καταχωρητής όπου τον αγοράσατε πρέπει να «δείχνει» στο Cloudflare. Χρειάζονται 5 λεπτά:`, // ui-text-keep: the message to the Doctor stays Greek
      `1. Papaki: συνδεθείτε στο https://www.papaki.com/ → «Domains & προϊόντα» → ${domain} → «Domain & DNS» → «Ρυθμίσεις DNS» → «Έναρξη αλλαγής DNS» → «Συνέχεια» → διαλέξτε εξωτερικούς (δικούς σας) nameservers. Στο παλιό περιβάλλον: καρτέλα «Nameservers» → «Συνέχεια» → «Ενημέρωση nameservers». Αν ζητήσει διευθύνσεις IP, γράψτε 1.1.1.1. Αν έχετε ενεργό Security PIN, θα σας έρθει κωδικός με SMS.`, // ui-text-keep: the message to the Doctor stays Greek
      "   Προσοχή: αν χρησιμοποιείτε το δωρεάν email της Papaki σε αυτόν τον τομέα, θα σταματήσει να λειτουργεί και το περιεχόμενό του θα διαγραφεί σε 7 ημέρες. Πείτε μου πριν κάνετε την αλλαγή.", // ui-text-keep: the message to the Doctor stays Greek
      "2. Άλλος καταχωρητής: στη σελίδα του τομέα βρείτε «Nameservers» ή «DNS servers» και διαλέξτε δικούς σας (custom) nameservers. Τα ονόματα των κουμπιών αλλάζουν λίγο από καταχωρητή σε καταχωρητή.", // ui-text-keep: the message to the Doctor stays Greek
      "3. Σβήστε όσους nameservers υπάρχουν και επικολλήστε ακριβώς αυτούς τους δύο (χωρίς τελεία στο τέλος):", // ui-text-keep: the message to the Doctor stays Greek
      `   ${first}`,
      `   ${second}`,
      "4. Αποθήκευση. Η αλλαγή φτάνει σε λίγα λεπτά έως 48 ώρες· τα υπόλοιπα τα κάνω εγώ. Πείτε μου όταν γίνει.", // ui-text-keep: the message to the Doctor stays Greek
    ].join("\n"),
  };
}

function domainStep(facts: HandoverFacts): HandoverStep {
  const register = facts.accountId ? `https://dash.cloudflare.com/${facts.accountId}/domains/register` : "https://dash.cloudflare.com/";
  return {
    id: "domain",
    group: "now",
    title: facts.plannedDomain ? ui("Τομέας ({domain})", { domain: facts.plannedDomain }) : ui("Τομέας"),
    actor: "doctor",
    state: facts.attachedDomain ? "done" : "needs_you",
    checked: true,
    detail:
      ui("Ο ιατρός αγοράζει τον τομέα στο όνομά του· εσείς του στέλνετε το μήνυμα.") +
      " " +
      ui("Στείλτε στον ιατρό το μήνυμα παρακάτω: αγοράζει τον τομέα στο όνομά του (πληρώνει ο ίδιος). Μόλις τον αγοράσει, «Σύνδεση τομέα…»: τον βάζει στον λογαριασμό του, τον συνδέει με τον ιστότοπο (και το www, που οδηγεί στον τομέα), ανοίγει το «Always Use HTTPS», κλείνει το workers.dev και κατασκευάζει ξανά· για τομέα που αγοράστηκε αλλού δείχνει τους nameservers του Cloudflare που ορίζονται στον καταχωρητή (έως 48 ώρες).") +
      ui(" Για τομέα .gr (ή άλλου καταχωρητή): μετά τη «Σύνδεση τομέα…» στείλτε το μήνυμα «nameservers», αφού βάλετε στις αγκύλες τους δύο nameservers που δείχνει το βήμα «Διευθύνσεις του τομέα (DNS)»."),
    minutes: 3,
    head: ACCOUNT_SHARED_HEAD,
    url: register,
    message: domainMessage(facts.plannedDomain),
    laterMessage: nameServerMessage(facts.plannedDomain),
    ...(facts.provisioned ? { command: "domain" as const } : {}),
  };
}

function lawyerStep(facts: HandoverFacts): HandoverStep {
  return {
    id: "lawyer",
    group: "now",
    title: ui("Νομικές σελίδες"),
    actor: "lawyer",
    state: recordedState(facts, "lawyer"),
    checked: false,
    manual: true,
    detail: ui("Απόρρητο, όροι και cookies ελεγμένα από δικηγόρο. Στείλτε τις σελίδες στον δικηγόρο του ιατρού· οι διορθώσεις μπαίνουν στον επεξεργαστή. Χρειάζεται πριν ανοίξει ο ιστότοπος στο Google."),
    minutes: 5,
  };
}

/** The e-mail check comes before the nameservers move: changing them can cut the practice's mailbox off. */
function mailStep(facts: HandoverFacts): HandoverStep {
  return {
    id: "mail",
    group: "afterDomain",
    title: ui("Email τομέα"),
    actor: "you",
    // Nothing in the files says the mailbox was checked: only the Owner's tick does.
    state: recordedState(facts, "mail"),
    checked: false,
    manual: true,
    detail: ui("Αν ο ιατρός έχει ήδη email σε αυτόν τον τομέα, κρατήστε το πριν αλλάξουν οι nameservers.") + " " + ui("Πριν αλλάξουν οι nameservers: αν στο σχέδιο της «Σύνδεσης τομέα…» γράφει «Υπάρχει email σε αυτόν τον τομέα», αφήστε το να αντιγράψει τις εγγραφές MX/TXT/CNAME και προσθέστε στο Cloudflare (DNS → Records) τα κλειδιά DKIM του παρόχου email του ιατρού. Αλλιώς το email του ιατρείου σταματά. Χωρίς email στον τομέα δεν χρειάζεται τίποτα."),
    minutes: 3,
  };
}

/** The state of a step «Σύνδεση τομέα…» does by itself once the domain is active, from the live check. */
function domainCheckState(attached: boolean, verified: boolean | null): HandoverState {
  if (!attached) return "automatic";
  if (verified === true) return "done";
  if (verified === false) return "needs_you";
  return "automatic";
}

/** The sentence after a domain check: what it found, or that it could not look. */
function domainCheckNote(attached: boolean, verified: boolean | null): string {
  if (!attached) return ui(" Γίνεται μόνο του από τη «Σύνδεση τομέα…», όταν ο τομέας είναι ενεργός.");
  if (verified === true) return ui(" Ελέγχθηκε τώρα.");
  if (verified === false) return ui(" Ο έλεγχος βρήκε ότι δεν έγινε ακόμη: επιλέξτε ξανά «Σύνδεση τομέα…».");
  return ui(" Δεν ελέγχθηκε τώρα (π.χ. χωρίς σύνδεση με το Cloudflare)· ανοίξτε ξανά τον οδηγό σε λίγο.");
}

function httpsStep(facts: HandoverFacts, checks: HandoverChecks | null): HandoverStep {
  const attached = facts.attachedDomain !== null;
  const verified = checks?.https ?? null;
  const state = domainCheckState(attached, verified);
  return {
    id: "https",
    group: "afterDomain",
    title: ui("Πάντα HTTPS"),
    actor: "editor",
    state,
    checked: true,
    detail: ui("«Always Use HTTPS» ανοιχτό στον τομέα (http → https).") + domainCheckNote(attached, verified),
    minutes: 1,
    ...(state === "needs_you" ? { command: "domain" as const } : {}),
  };
}

function workersDevStep(facts: HandoverFacts, checks: HandoverChecks | null): HandoverStep {
  const attached = facts.attachedDomain !== null;
  const verified = checks?.workersDevOff ?? null;
  const state = domainCheckState(attached, verified);
  return {
    id: "workersDev",
    group: "afterDomain",
    title: ui("Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)"),
    actor: "editor",
    state,
    checked: true,
    detail: ui("Ο επεξεργαστής κλείνει τη διεύθυνση workers.dev, ώστε ο ιστότοπος να απαντά μόνο στον τομέα.") + " " + ui("Η διεύθυνση workers.dev και οι προεπισκοπήσεις κλειστές, τώρα και σε κάθε επόμενη δημοσίευση, ώστε ο ιστότοπος να απαντά μόνο στον τομέα.") + domainCheckNote(attached, verified),
    minutes: 1,
    ...(state === "needs_you" ? { command: "domain" as const } : {}),
  };
}

const SEARCH_CONSOLE = "https://search.google.com/search-console";

/** The Google Search Console code goes in with «Σύνδεση τομέα…» (its optional field); the public DNS shows it. */
function searchConsoleStep(facts: HandoverFacts, checks: HandoverChecks | null): HandoverStep {
  const found = checks?.googleTxt === true;
  const command = facts.provisioned && !found ? { command: "domain" as const } : {};
  // The sitemap address to copy into Search Console: «Δημοσίευση στο Google…» closes for good once it has continued.
  const message = facts.attachedDomain ? { message: { label: ui("Διεύθυνση του sitemap"), text: searchConsoleSteps(facts.attachedDomain).sitemapUrl } } : {};
  return {
    id: SEARCH_CONSOLE_STEP_ID,
    group: "afterDomain",
    title: ui("Search Console"),
    actor: "you",
    state: found ? "done" : "needs_you",
    checked: true,
    detail: found
      ? ui("Ο κωδικός επαλήθευσης Google φαίνεται στο δημόσιο DNS. Στο Search Console πατήστε «Verify» και στείλτε το sitemap.xml (Sitemaps).")
      : ui("Συνδέστε τον ιστότοπο με το Google Search Console.") + " " + ui("Μόνο όταν έχει συνδεθεί ο πραγματικός τομέας, με τον λογαριασμό Google του ιατρού: Search Console → Add property → «Domain» → αντιγράψτε την εγγραφή TXT (google-site-verification=…). Μετά «Σύνδεση τομέα…» → «Κωδικός Google»: τη βάζει στο DNS. Ύστερα «Verify» και Sitemaps → sitemap.xml. Ο ιατρός προσθέτει το επαγγελματικό σας Gmail ως «Restricted» χρήστη (Settings → Users and permissions → Add user). Το βήμα σημειώνεται μόνο του όταν ο κωδικός φαίνεται στο δημόσιο DNS."),
    minutes: 5,
    url: SEARCH_CONSOLE,
    ...message,
    ...command,
  };
}

function indexingStep(facts: HandoverFacts): HandoverStep {
  const indexed = !facts.noindex;
  return {
    id: "indexing",
    group: "afterDomain",
    title: ui("Εμφάνιση Google"),
    actor: "you",
    state: indexed ? "done" : "needs_you",
    checked: true,
    detail: ui("Όταν είναι έτοιμα ο τομέας και οι νομικές σελίδες, ανοίξτε τον ιστότοπο στις μηχανές αναζήτησης.") + " " + ui("Μετά τον τομέα, τα νομικά στοιχεία και τον δικηγόρο (ο «Τομέας» να είναι ήδη ο τομέας· δημοσιεύστε και δείτε ότι το canonical και το sitemap τον δείχνουν): στον επεξεργαστή, «Ρυθμίσεις ιστότοπου» → «Ταυτότητα», απενεργοποιήστε το «Εκτός μηχανών αναζήτησης» και πατήστε «Δημοσίευση». Μετά ανοίξτε την «Κατάσταση δημοσίευσης…»: ο έλεγχος για το Google μετά τη δημοσίευση δείχνει αν όλες οι σελίδες είναι έτοιμες για το Google. Ή πατήστε «Δημοσίευση στο Google…»: ελέγχει ότι ο τομέας, τα νομικά στοιχεία και οι νομικές σελίδες είναι έτοιμα, απενεργοποιεί το «Εκτός μηχανών αναζήτησης» και ανοίγει την κανονική «Δημοσίευση», με τα βήματα του Search Console στο τέλος."),
    minutes: 2,
    field: NOINDEX_FIELD,
    command: "goPublic",
  };
}

/** The Turnstile step's id: the dialog gives it the «Επιβεβαίωση Turnstile» button. */
export const TURNSTILE_STEP_ID = "turnstile";

/** The Search Console step: its sitemap address is shown even once the step is done (the Owner copies it then). */
export const SEARCH_CONSOLE_STEP_ID = "searchConsole";

/**
 * Required before handover when the site shows a form or a newsletter (RS-TURNSTILE-HANDOVER): the widget lists the site's
 * addresses and the client's Worker holds `TURNSTILE_SECRET_KEY`. The editor cannot read either (no secret, no Cloudflare
 * call), so the Owner confirms it once; the step is done while every address the site has now is in that confirmation.
 * Left out when the facts do not carry it or the site has no form and no newsletter.
 */
function turnstileStep(facts: HandoverFacts): HandoverStep[] {
  const turnstile = facts.turnstile;
  if (!turnstile?.required) return [];
  const done = turnstile.needed.length > 0 && unconfirmedTurnstileHosts(turnstile).length === 0;
  const hosts = turnstile.needed.length > 0 ? turnstile.needed.join(", ") : ui("η διεύθυνση workers.dev και ο τομέας του ιστότοπου");
  return [
    {
      id: TURNSTILE_STEP_ID,
      group: "afterDomain",
      title: ui("Έλεγχος κατά των spam (Turnstile)"),
      actor: "you",
      state: done ? "done" : "needs_you",
      checked: true,
      // «Ρύθμιση ελέγχου κατά των spam…»: the «Κλειδί Brevo…» dialog with the spam check first (UXF3-M, C3-02). Only once
      // the site is published: before it the dialog can only refuse (its account comes with the first publish).
      ...(facts.provisioned ? { command: "brevoKey" as const } : {}),
      detail: ui("Υποχρεωτικό πριν την παράδοση, γιατί ο ιστότοπος έχει φόρμα ή newsletter. Στον λογαριασμό Cloudflare του ιατρού: 1. Application security → Turnstile → το widget του ιστότοπου (το φτιάχνει το «Κλειδί Brevo…», με το κλειδί ή με «Μόνο έλεγχος Turnstile»· αλλιώς «Add widget manually») → Settings → Hostname Management: να υπάρχουν τα {hosts}, και Save. 2. Workers & Pages → ο Worker του ιστότοπου → Settings → Variables and Secrets: να υπάρχει το TURNSTILE_SECRET_KEY (το βάζει το «Κλειδί Brevo…», με το κλειδί ή με «Μόνο έλεγχος Turnstile»· αλλιώς Add → Type: Secret → Variable name TURNSTILE_SECRET_KEY → Value: το Secret key του widget, από Turnstile → το widget → Settings → Secret key → Deploy). 3. Πατήστε «Επιβεβαίωση Turnstile» εδώ: ο επεξεργαστής δεν διαβάζει μυστικά ούτε ρωτά το Cloudflare, οπότε το επιβεβαιώνετε εσείς. Αν αργότερα αλλάξει ο τομέας, επιβεβαιώστε ξανά.", { hosts }),
      minutes: 5,
    },
  ];
}

/** Brevo is the doctor's own account and optional; without its list and template «Δημοσίευση» only warns (EDITOR-GUIDE §2.15). */
function newsletterStep(facts: HandoverFacts): HandoverStep {
  return {
    id: "newsletter",
    group: "later",
    title: ui("Newsletter"),
    actor: "you",
    state: "needs_you",
    checked: false,
    detail: ui("Προαιρετικό, μόνο αν το θέλει ο ιατρός. Μετά τον τομέα: Email Routing (info@τομέας προς το email του), Email Sending για τον τομέα και ο τομέας πιστοποιημένος στο Brevo (αποστολέας info@τομέας). Brevo: λογαριασμός του ιατρού, στον επεξεργαστή «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Newsletter» → «Λίστα παραληπτών ενημερωτικού» και «Πρότυπο email», μετά στην κάρτα ⋯ → «Κλειδί Brevo…», αφού ο «Τομέας» είναι ο τομέας (προσθέτει και τον έλεγχο Turnstile κατά των bots)· μετά δημοσιεύστε μία φορά. Στο Cloudflare (Workers & Pages → Settings → Variables and Secrets) ελέγξτε ότι υπάρχουν τα TURNSTILE_SECRET_KEY και BREVO_API_KEY. Δοκιμάστε μία εγγραφή με τη δική σας διεύθυνση. Αλλιώς, με τη συναίνεσή του, κλείστε τη στήλη newsletter στο «Κεφαλίδα & υποσέλιδο» (τότε δεν υπάρχει λογαριασμός Brevo ούτε βήμα). Χωρίς λίστα και πρότυπο η «Δημοσίευση» δείχνει προειδοποίηση και η εγγραφή στο newsletter δεν λειτουργεί."),
    minutes: 15,
    // «Κλειδί Brevo…», like the menus, only once the site is published (UXF3-M review).
    ...(facts.provisioned ? { command: "brevoKey" as const } : {}),
  };
}

/**
 * «Έλεγχος παράδοσης» (RS-ONBOARD-01): one read-only action that makes every check of `docs/developer/ACCESS-MODEL/` §0b a
 * machine can make. It ticks only when every line passed; a line that could not be read leaves it «αυτόματα» (waiting),
 * a line that failed sends the Owner back to «χρειάζεται εσάς».
 */
function verifyStep(verification: HandoverVerification | null): HandoverStep {
  const failed = verification?.lines.some((line) => line.state === "fail") === true;
  const state: HandoverState = verificationPasses(verification) ? "done" : failed ? "needs_you" : "automatic";
  return {
    id: VERIFY_STEP_ID,
    group: "afterDomain",
    title: ui("Έλεγχος παράδοσης"),
    actor: "editor",
    state,
    checked: true,
    detail: ui("Μία ανάγνωση ελέγχει αυτόματα ό,τι γίνεται πριν την παράδοση.") + " " + ui("Μία ανάγνωση αντί για 12 ελέγχους με το χέρι: κατάσταση δημοσίευσης, έλεγχος για το Google, κατασκευή, τομέας, αποθετήριο και σελίδες του ιστότοπου. Κάθε γραμμή δείχνει «πέρασε», «απέτυχε» ή «δεν διαβάστηκε», με το τι να κάνετε. Το βήμα γίνεται «έγινε» μόνο όταν περάσουν όλες· ό,τι δεν διαβάστηκε δεν θεωρείται ότι πέρασε. Ό,τι δεν διαβάζεται από εδώ (η σύνδεση του ιατρού στον λογαριασμό του, το όνομα του κλειδιού κατασκευής, το αντίγραφο ασφαλείας του υπολογιστή σας) μένει σε εσάς."),
    minutes: 0,
  };
}

/** «Κατάλογοι»: the guide's words, then the facts the content does not hold yet, and the copy-ready block. */
function listingsStep(facts: HandoverFacts): HandoverStep {
  const detail = ui("Στη συνάντηση παράδοσης ο ιατρός στήνει μαζί σας το Google Business Profile.") + " " + ui("Στη συνάντηση παράδοσης καθοδηγείτε τον ιατρό να στήσει ο ίδιος το Google Business Profile με τον λογαριασμό Google του, και το συνδέετε μαζί με τον ιστότοπο (ο σύνδεσμος του ιστότοπου μπαίνει στο προφίλ). Ίδιο όνομα, διεύθυνση και τηλέφωνο παντού, και στο DoctorAnytime, στον Χρυσό Οδηγό και στο Vrisko: αντιγράψτε τα από το πλαίσιο παρακάτω. Δεν ελέγχεται από εδώ.");
  const missing = facts.listing ? missingListingFacts(facts.listing) : [];
  const left = missing.length > 0 ? ui(" Λείπουν στο περιεχόμενο του ιστότοπου: {fields}.", { fields: missing.join(", ") }) : "";
  // No block at all while the content holds none of the facts: an empty box would only be a place to paste nothing.
  const kit = facts.listing ? listingKitMessage(facts.listing) : null;
  const message = kit && kit.text !== "" ? kit : undefined;
  return { id: "listings", group: "later", title: ui("Κατάλογοι"), actor: "you", state: "needs_you", checked: false, detail: detail + left, minutes: 20, ...(message ? { message } : {}) };
}

/** «Προεπισκόπηση συνδέσμου»: «έγινε» only when the live check passed; a failed or unread check leaves it open, with its note. */
function previewStep(linkPreview: LinkPreviewCheck | null): HandoverStep {
  const detail = ui("Ελέγξτε πώς φαίνεται ο σύνδεσμος του ιστότοπου όταν τον στέλνετε.") + " " + ui("Facebook Sharing Debugger → Scrape Again, μία αποστολή του συνδέσμου στο WhatsApp, και ένα πάτημα WhatsApp/Viber από το δικό σας κινητό (ποτέ δοκιμή προς τον ιατρό). Ο επεξεργαστής διαβάζει μόνος του την αρχική σελίδα και την εικόνα 1200×630· τα κουμπιά WhatsApp/Viber δεν ελέγχονται από εδώ.");
  const note = linkPreview ? ` ${linkPreview.note}` : "";
  return {
    id: PREVIEW_STEP_ID,
    group: "later",
    title: ui("Προεπισκόπηση συνδέσμου"),
    actor: "you",
    state: linkPreview?.state === "pass" ? "done" : "needs_you",
    checked: false,
    detail: detail + note,
    minutes: 5,
    url: "https://developers.facebook.com/tools/debug/",
  };
}

function laterSteps(facts: HandoverFacts, linkPreview: LinkPreviewCheck | null): HandoverStep[] {
  return [
    newsletterStep(facts),
    listingsStep(facts),
    previewStep(linkPreview),
    {
      id: "guide",
      group: "later",
      title: ui("Παράδοση οδηγού"),
      actor: "you",
      state: facts.handedOver ? "done" : "needs_you",
      checked: false,
      detail: ui("Πατήστε «Εκτύπωση πακέτου παράδοσης…» και δώστε το πακέτο στον ιατρό.") + " " + ui("Το «Εκτύπωση πακέτου παράδοσης…» κάτω από τα βήματα ανοίγει για εκτύπωση τους λογαριασμούς του ιατρού (σύνδεση, πού φυλάσσει την 2FA και τους κωδικούς ανάκτησης, ποτέ κωδικός) και τον «ΟΔΗΓΟ ΙΑΤΡΟΥ» (πώς ζητά αλλαγές, οι λογαριασμοί του, το newsletter). Δώστε του τις σελίδες· το «Λήψη ως αρχείο κειμένου (.txt)» αποθηκεύει το ίδιο ως αρχείο κειμένου. Τα στοιχεία ανάκτησης μένουν δικά του. Όταν έχουν γίνει όλα τα βήματα, πατήστε «Σήμανση ως παραδομένο»: στους «Πελάτες» ο πελάτης του ιστότοπου γίνεται «Παραδόθηκε» (η «Αναίρεση» τον γυρίζει πίσω). Το πακέτο μόνο του δεν αλλάζει τίποτα στους «Πελάτες». Ο πλήρης «ΟΔΗΓΟΣ ΔΙΑΧΕΙΡΙΣΗΣ» είναι για εσάς.") + " " + ui("Γράψτε το email ή το τηλέφωνό σας στη γραμμή υποστήριξης πριν το δώσετε."),
      minutes: 5,
    },
    {
      id: "agreement",
      group: "later",
      title: ui("Συμφωνητικό"),
      actor: "you",
      state: "needs_you",
      checked: false,
      detail: ui("Κλείστε με υπογεγραμμένο συμφωνητικό και τιμολόγιο.") + " " + ui("Κλείσιμο: υπογεγραμμένο συμφωνητικό πελάτη (πρόχειρο στο plans/42-page-builder, ελεγμένο από δικηγόρο) και έκδοση του τιμολογίου. Δεν ελέγχεται από εδώ."),
      minutes: 10,
    },
  ];
}

/**
 * Every handover step of one site, grouped and in the order to do them. `liveBadge`: what «Κατάσταση δημοσίευσης…»
 * answered; `checks`: what the editor checked live for the attached domain (`null` = not asked); `verification`: the
 * last «Έλεγχος παράδοσης» (`null` = not run yet); `now`: the time the report age of the build note is counted to;
 * `linkPreview`: the last link-preview check of «Προεπισκόπηση συνδέσμου» (`null` = not run yet).
 */
export function handoverSteps(
  facts: HandoverFacts,
  liveBadge: PublishBadge | null = null,
  checks: HandoverChecks | null = null,
  verification: HandoverVerification | null = null,
  now: Date = new Date(),
  linkPreview: LinkPreviewCheck | null = null,
): HandoverStep[] {
  return [
    accountStep(facts),
    accountsStep(facts),
    detailsStep(facts),
    legalStep(facts),
    firstPublishStep(facts),
    onlineStep(facts, liveBadge, now),
    domainStep(facts),
    lawyerStep(facts),
    mailStep(facts),
    httpsStep(facts, checks),
    workersDevStep(facts, checks),
    searchConsoleStep(facts, checks),
    indexingStep(facts),
    ...turnstileStep(facts),
    verifyStep(verification),
    ...laterSteps(facts, linkPreview),
  ];
}

/** The words a step opens with, saying who does it (UXF-21). */
export const HANDOVER_ACTOR_HEADS: Readonly<Record<HandoverActor, string>> = {
  editor: "Ο επεξεργαστής",
  you: "Εσείς",
  doctor: "Ο ιατρός",
  lawyer: "Ο δικηγόρος",
};

/** A word like this before a full stop is an abbreviation or a list number («π.χ.», "e.g.", «1.»), not the end of a sentence. */
const ABBREVIATION_WORD = /^\d+\.$|\.\S+\.$/;

/** Where the first sentence of `detail` ends: after its full stop, or at its first line break; the whole text when neither fits. */
function firstSentenceEnd(detail: string): number {
  for (const match of detail.matchAll(/[.!?](?=\s)|\n/g)) {
    const isLineBreak = match[0] === "\n";
    const end = match.index + (isLineBreak ? 0 : 1);
    const word = detail.slice(0, end).split(/\s/).pop() ?? "";
    if (isLineBreak || !ABBREVIATION_WORD.test(word)) return end;
  }
  return detail.length;
}

/**
 * A step's text in two parts (UXF-21): the first sentence says what it is about, the rest (the vendor's exact clicks)
 * waits behind «Βήματα αναλυτικά». A text of one sentence has no rest.
 */
export function splitStepDetail(detail: string): { summary: string; rest: string } {
  const text = detail.trim();
  const end = firstSentenceEnd(text);
  return { summary: text.slice(0, end).trim(), rest: text.slice(end).trim() };
}

/** The step the guide opens first: the first one that needs a person, else the first not done; the others stay closed. */
export function nextOpenStepId(steps: readonly HandoverStep[]): string | null {
  const next = steps.find((step) => step.state === "needs_you") ?? steps.find((step) => step.state !== "done");
  return next?.id ?? null;
}

/** The steps of one group, in their order. */
export function stepsOfGroup(steps: readonly HandoverStep[], group: HandoverGroup): HandoverStep[] {
  return steps.filter((step) => step.group === group);
}

/** The steps that must be done before the handover: the ones the editor checks and the ones a person ticks, not yet done. */
export function openRequiredSteps(steps: readonly HandoverStep[]): HandoverStep[] {
  return steps.filter((step) => (step.checked || step.manual === true) && step.state !== "done");
}

/** Every required step (`openRequiredSteps`) is done: «Σήμανση ως παραδομένο» is offered, «Εκτύπωση πακέτου παράδοσης…» becomes the primary button. */
export function handoverComplete(steps: readonly HandoverStep[]): boolean {
  const hasRequired = steps.some((step) => step.checked || step.manual === true);
  return hasRequired && openRequiredSteps(steps).length === 0;
}


/** The command of the editor a step's button opens (the same flows as the card's menu). */
export type HandoverCommand = "publish" | "status" | "domain" | "missing" | "goPublic" | "brevoKey";

const STEP_COMMANDS: Readonly<Partial<Record<string, HandoverCommand>>> = {
  firstPublish: "publish",
  online: "status",
};

/** The button a step offers: when a command of the editor does it and it is not done yet. */
export function handoverCommand(step: Pick<HandoverStep, "id" | "state" | "command">): HandoverCommand | null {
  if (step.state === "done") return null;
  return step.command ?? STEP_COMMANDS[step.id] ?? null;
}

/**
 * «Αυτόματα: 2 · Με το χέρι: 8. Περίπου 40 λεπτά για τα δικά σας βήματα.»: the count of steps done is the ring's
 * headline, said once (UX-026); the minutes are the Owner's own open steps and his share of a shared step
 * (`ownerMinutes`), never the Doctor's or the lawyer's (UXF-21).
 */
export function handoverSummary(steps: readonly HandoverStep[]): string {
  const count = (state: HandoverState) => steps.filter((step) => step.state === state).length;
  const ownerMinutes = (step: HandoverStep) => (step.actor === "you" ? step.minutes : (step.ownerMinutes ?? 0));
  const minutes = steps.filter((step) => step.state === "needs_you").reduce((sum, step) => sum + ownerMinutes(step), 0);
  const counts = ui("Αυτόματα: {automatic} · Με το χέρι: {needsYou}.", { automatic: count("automatic"), needsYou: count("needs_you") });
  if (minutes === 0) return counts;
  return `${counts} ${ui("Περίπου {minutes} λεπτά για τα δικά σας βήματα.", { minutes })}`;
}
