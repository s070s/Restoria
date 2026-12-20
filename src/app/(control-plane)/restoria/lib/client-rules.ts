/**
 * «Πελάτες» (plan 39 task 6): the one set of rules for a prospect or client and his tasks, used by the screen and by
 * the routes (`clients.ts`). Pure, so a client component may import it.
 */
import { accountsProblem, cleanAccounts, EMPTY_ACCOUNTS, hasAnyAccount, type ClientAccounts } from "./client-accounts";
import { OWNER_EMAIL } from "./deploy-settings";
import { specialtyById } from "./specialties";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { isPhoneNumber } from "@/lib/value-formats";

/** In the order a cooperation moves; «Παραδόθηκε» is set by «Σήμανση ως παραδομένο» (UXF-20) or by hand. */
export const CLIENT_STATUSES = ["prospect", "contact", "offer", "client", "handedOver", "lost"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_STATUS_LABELS: Readonly<Record<ClientStatus, string>> = {
  prospect: "Υποψήφιος",
  contact: "Επαφή",
  offer: "Προσφορά",
  client: "Πελάτης",
  handedOver: "Παραδόθηκε",
  lost: "Χαμένος",
};

/** What the Owner types about one prospect or client. */
export interface ClientFields {
  readonly name: string;
  readonly status: ClientStatus;
  /** A `SPECIALTY_CHOICES` id, `""` when not chosen yet. */
  readonly specialtyId: string;
  readonly city: string;
  readonly email: string;
  readonly phone: string;
  readonly notes: string;
  /** The folder name of the dashboard's site that is his, `""` when none yet. */
  readonly siteSlug: string;
  /**
   * «Λογαριασμοί» (plan 62 Phase 3): logins and where 2FA/recovery codes are kept; never a password. Always set by
   * `cleanClient` and by the store; optional only for callers from before it (they keep the stored accounts empty).
   */
  readonly accounts?: ClientAccounts;
}

export type ClientField = keyof ClientFields;

/**
 * The fields a linked site answers (RS-UX-FIX-01): the record shows what the site says, so the Owner types them once,
 * in the editor. «Email πελάτη», the status, the notes and the accounts are the record's own.
 */
const SITE_FACT_FIELDS = ["name", "specialtyId", "city", "phone"] as const;
export type SiteFactField = (typeof SITE_FACT_FIELDS)[number];

/** What the linked site says about the client; `""` where it says nothing (the record's own value then stays). */
export type ClientSiteFacts = Readonly<Record<SiteFactField, string>>;

/** A stored client: his fields, and what Restoria keeps about his sample site. */
export interface Client extends ClientFields {
  readonly id: number;
  /** The fields now read from his linked site (`applySiteFacts`); absent or empty when none is linked or readable. */
  readonly fromSite?: readonly SiteFactField[];
  /** The draft site «Δείγμα» made (`prospect-<name>`), `""` before the first one. */
  readonly sampleSlug: string;
  /** The variation number of that sample's look, so the same look can be made again. */
  readonly sampleSeed: number | null;
  readonly sampleMadeAt: string | null;
  /** His «next step» (`nextStepOfGuide` in `clients.ts`): set by the list and the detail, absent where only the record is read. */
  readonly nextStep?: ClientNextStep | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type ClientTaskKind = "handoff" | "own";

export interface ClientTask {
  readonly id: number;
  readonly title: string;
  readonly kind: ClientTaskKind;
  /** `YYYY-MM-DD`, `""` when none. */
  readonly dueDate: string;
  readonly done: boolean;
  /** A handover step the linked site answers (`HANDOVER_TASK_STEPS`): `done` is read from it and cannot be ticked. */
  readonly auto?: boolean;
}

/** How an email left: a draft in the mail program, or sent by Restoria through the Owner's mailbox. */
export type ClientEmailWay = "draft" | "send";

export interface ClientEmailLog {
  readonly id: number;
  readonly way: ClientEmailWay;
  readonly recipient: string;
  readonly subject: string;
  readonly ok: boolean;
  readonly detail: string;
  readonly createdAt: string;
}

export const MAX_CLIENT_NAME = 80;
const MAX_CLIENT_TEXT = 120;
export const MAX_CLIENT_NOTES = 4000;
const MAX_TASK_TITLE = 160;
/** A list nobody could read any more; the screen pages nothing, so the store refuses more. */
export const MAX_CLIENTS = 5000;

/** The form's field names (1–2 words) and the hints under them (the UX rule of plan 39 task 4). */
export const CLIENT_LABELS: Readonly<Record<ClientField, string>> = {
  name: "Όνομα",
  status: "Κατάσταση",
  specialtyId: "Ειδικότητα",
  city: "Πόλη",
  // Not the practice's e-mail (the site's «Email επικοινωνίας»): the address the Owner writes to the prospect.
  email: "Email πελάτη",
  phone: "Τηλέφωνο",
  notes: "Σημειώσεις",
  siteSlug: "Ιστότοπος",
  accounts: "Λογαριασμοί",
};

export const CLIENT_HINTS: Readonly<Record<ClientField, string>> = {
  name: "Το ονοματεπώνυμο του ιατρού, π.χ. Δρ. Ελένη Ιωαννίδου.",
  status: "Πού βρίσκεται η συνεργασία: από υποψήφιος ως πελάτης και παράδοση (ή χαμένος).",
  specialtyId: "Χρειάζεται για το «Δείγμα ιστότοπου».",
  city: "Η πόλη του ιατρείου.",
  email: "Η διεύθυνση όπου στέλνετε το δείγμα.",
  phone: "Το τηλέφωνο του ιατρείου.",
  notes: "Ό,τι θέλετε να θυμάστε: πότε μιλήσατε, τι ζήτησε, τι του προτείνατε.",
  siteSlug: "Ο ιστότοπός του από «Οι ιστότοποί μου», όταν υπάρχει.",
  accounts: "Για το «Πακέτο παράδοσης»: με ποιο email ή όνομα μπαίνει σε κάθε λογαριασμό και πού φυλάσσει την 2FA και τους κωδικούς ανάκτησης. Ποτέ κωδικοί.",
};

/** The handover task the Owner ticks once the lawyer has checked the legal pages («Δημοσίευση στο Google…» reads it). */
export const LEGAL_PAGES_TASK = "Νομικές σελίδες";

/** The handover task of the guide's «Email τομέα» step, ticked by hand (in the guide or here). */
export const MAIL_TASK = "Email τομέα";

/** The handover task of the guide's «Έλεγχος online» step: the guide records its live answer, so it is a state here. */
export const ONLINE_TASK = "Έλεγχος online";

/** The last handover step: «Σήμανση ως παραδομένο» ticks it (`handOverSite`). */
export const GUIDE_HANDOFF_TASK = "Παράδοση οδηγού";

/**
 * How a stored handover title is shown (UXF2-B8-C): the stored words are the key of every record already saved and never
 * change, but two of them are not the names the screens use now («online», «επιχείρησης»). Other titles pass through.
 */
const SHOWN_TASK_TITLES: ReadonlyMap<string, string> = new Map([
  [ONLINE_TASK, "Έλεγχος δημοσιευμένου ιστότοπου"],
  ["Στοιχεία επιχείρησης", "Νομικά στοιχεία"],
]);

export function taskDisplayTitle(title: string): string {
  return SHOWN_TASK_TITLES.get(title) ?? title;
}

/**
 * The guide's steps that are written on the client's record (UXF-20), by the id of the guide's step → the title of the
 * handover task that holds them: the one field the guide's tick box and this checklist both read and write.
 * `lawyer` and `mail` are ticked by hand (in either place); `online` is the guide's own live check, recorded.
 */
export const RECORDED_STEP_TASKS: Readonly<Record<string, string>> = {
  lawyer: LEGAL_PAGES_TASK,
  mail: MAIL_TASK,
  online: ONLINE_TASK,
};

/** What «Αναίρεση» needs to put a «Σήμανση ως παραδομένο» back: each client's status and time, and the guide tasks it ticked. */
export interface HandoverUndo {
  readonly clients: readonly { id: number; status: ClientStatus; updatedAt: string }[];
  /** The ids of the «Παράδοση οδηγού» tasks that were open before the mark. */
  readonly ticked: readonly number[];
}

/** The recorded steps a person ticks (the guide shows a tick box for them); `online` is never ticked by hand. */
export const MANUAL_RECORDED_STEPS: readonly string[] = ["lawyer", "mail"];

/**
 * The handover steps (`handover.ts`, «Οδηγός παράδοσης…»), short: every new client starts with them as his checklist
 * (plan 62: «Διαχείριση ιατρού» went with /admin; older clients keep the task they had). The ones the guide checks
 * (`HANDOVER_TASK_STEPS`) follow the site once it is linked, «Έλεγχος online» follows the guide's recorded live check, and the others are
 * ticked by hand (the guide's tick box writes the same task, `RECORDED_STEP_TASKS`). The guide itself, with the
 * exact clicks, stays in the site's ⋯ menu.
 */
export const HANDOFF_TASKS: readonly string[] = [
  "Λογαριασμός Cloudflare",
  "Λογαριασμοί",
  "Στοιχεία ιστότοπου",
  "Πρώτη δημοσίευση",
  ONLINE_TASK,
  "Τομέας",
  "Στοιχεία επιχείρησης",
  LEGAL_PAGES_TASK,
  MAIL_TASK,
  "Εμφάνιση Google",
  GUIDE_HANDOFF_TASK,
];

/**
 * The handover steps «Οδηγός παράδοσης…» checks from the site's own facts (`handover-facts.ts`), by the id of the
 * guide's step. While the client has a readable site, these tasks are read-only states (`auto`), and so is «Έλεγχος online»
 * (the guide records its live Cloudflare answer, `ONLINE_TASK`); the rest («Νομικές σελίδες» and «Email τομέα» are ticked by hand,
 * «Παράδοση οδηγού» by «Σήμανση ως παραδομένο») stay tickable.
 */
export const HANDOVER_TASK_STEPS: Readonly<Record<string, string>> = {
  "Λογαριασμός Cloudflare": "account",
  "Λογαριασμοί": "accounts",
  "Στοιχεία ιστότοπου": "details",
  "Πρώτη δημοσίευση": "firstPublish",
  "Τομέας": "domain",
  "Στοιχεία επιχείρησης": "legal",
  "Εμφάνιση Google": "indexing",
};

/** Whether a task of this kind and title is a state the site answers. */
export function isAutoTaskTitle(kind: ClientTaskKind, title: string): boolean {
  return kind === "handoff" && Object.hasOwn(HANDOVER_TASK_STEPS, title);
}

/** Whether a task is «Έλεγχος online», the guide's recorded live check (a state while the site is readable). */
export function isOnlineTaskTitle(kind: ClientTaskKind, title: string): boolean {
  return kind === "handoff" && title === ONLINE_TASK;
}

/** The first task of a client that is still open, as a row of the list shows it. */
export interface ClientNextStep {
  readonly title: string;
  /** `YYYY-MM-DD`, `""` when none. */
  readonly dueDate: string;
}

/**
 * The first open task in the client's own order, `null` when none is left: the row's step of a client «Πίνακας
 * παράδοσης» does not list (no site with a guide, or out of onboarding; `nextStepOfGuide` in `clients.ts` gives the
 * board's step to the others, UXF2-B12-A). `tasks` are the tasks as the panel shows them (`shownTask`): a step the site
 * answers (`auto`) counts by its `done`. «Έλεγχος online» while the site answers it is the editor's own check, never a
 * person's next step (the guide shows it «αυτόματα»), so it is passed over.
 */
export function nextOpenStep(tasks: readonly ClientTask[]): ClientNextStep | null {
  const open = tasks.find((task) => !task.done && !(task.auto === true && isOnlineTaskTitle(task.kind, task.title)));
  return open ? { title: open.title, dueDate: open.dueDate } : null;
}

function messages() {
  return {
    name: ui("Γράψτε το όνομα του ιατρού (έως {maximum} χαρακτήρες).", { maximum: MAX_CLIENT_NAME }),
    status: ui("Διαλέξτε μια κατάσταση από τη λίστα."),
    specialtyId: ui("Διαλέξτε μια ειδικότητα από τη λίστα."),
    city: ui("Η πόλη χωράει έως {maximum} χαρακτήρες.", { maximum: MAX_CLIENT_TEXT }),
    email: ui("Η διεύθυνση email δεν είναι σωστά γραμμένη (π.χ. onoma@gmail.com)."),
    phone: ui("Το τηλέφωνο έχει μόνο ψηφία, κενά, παύλες και ένα + στην αρχή."),
    notes: ui("Οι σημειώσεις χωράνε έως {maximum} χαρακτήρες.", { maximum: MAX_CLIENT_NOTES }),
    siteSlug: ui("Διαλέξτε έναν ιστότοπο από τη λίστα."),
  } as const;
}

function taskTitleProblem(): string {
  return ui("Γράψτε την εργασία (έως {maximum} χαρακτήρες).", { maximum: MAX_TASK_TITLE });
}
function taskDateProblem(): string {
  return ui("Η ημερομηνία δεν είναι σωστή· διαλέξτε την από το ημερολόγιο.");
}

/** The sheet's own limit (the preset reader cuts a phone at 40): a phone the sheet accepts is one the record accepts (UXF3-C14-N). */
const MAX_PHONE_LENGTH = 40;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface ClientProblem {
  readonly field: ClientField;
  readonly message: string;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isStatus(value: unknown): value is ClientStatus {
  return (CLIENT_STATUSES as readonly unknown[]).includes(value);
}

/** The form's values as typed, cleaned: surrounding spaces dropped, the address in lower case. */
export function cleanClient(input: Partial<Record<ClientField, unknown>>): ClientFields {
  return {
    name: text(input.name),
    status: isStatus(input.status) ? input.status : "prospect",
    specialtyId: text(input.specialtyId),
    city: text(input.city),
    email: text(input.email).toLowerCase(),
    phone: text(input.phone),
    // The notes keep their own line breaks; only the ends are trimmed.
    notes: typeof input.notes === "string" ? input.notes.trim() : "",
    siteSlug: text(input.siteSlug),
    accounts: cleanAccounts(input.accounts),
  };
}

/** The form's fields in the order they are shown, so the first problem is the first one on the screen. */
export const CLIENT_FIELD_ORDER: readonly ClientField[] = ["name", "status", "specialtyId", "city", "email", "phone", "notes", "siteSlug", "accounts"];

/** Whether the cleaned client's field is wrong. `rawStatus` is the status as sent (cleaning defaults it). */
function fieldIsWrong(client: ClientFields, field: ClientField, rawStatus: unknown): boolean {
  switch (field) {
    case "name":
      return !client.name || client.name.length > MAX_CLIENT_NAME;
    case "status":
      return !isStatus(rawStatus);
    case "specialtyId":
      return client.specialtyId !== "" && !specialtyById(client.specialtyId);
    case "city":
      return client.city.length > MAX_CLIENT_TEXT;
    case "email":
      return client.email !== "" && (client.email.length > MAX_CLIENT_TEXT || !OWNER_EMAIL.test(client.email));
    case "phone":
      return client.phone !== "" && (client.phone.length > MAX_PHONE_LENGTH || !isPhoneNumber(client.phone));
    case "notes":
      return client.notes.length > MAX_CLIENT_NOTES;
    case "siteSlug":
      // The one slug shape of the sites (`src/lib/slug.ts`): a folder no site can have is no «Ιστότοπος».
      return client.siteSlug !== "" && (client.siteSlug.length > SLUG_MAX_LENGTH || !SLUG_PATTERN.test(client.siteSlug));
    case "accounts":
      return accountsProblem(client.accounts ?? EMPTY_ACCOUNTS) !== null;
  }
}

/** Every problem of a cleaned client, by field (the form shows each under its field). */
export function clientProblems(client: ClientFields, rawStatus: unknown = client.status): Partial<Record<ClientField, string>> {
  const problems: Partial<Record<ClientField, string>> = {};
  for (const field of CLIENT_FIELD_ORDER) {
    if (!fieldIsWrong(client, field, rawStatus)) continue;
    problems[field] = field === "accounts" ? (accountsProblem(client.accounts ?? EMPTY_ACCOUNTS)?.message ?? "") : messages()[field];
  }
  return problems;
}

/**
 * The fields of a client that must be filled (marked «*», RS-EDITOR-REQUIRED): the ones an empty form is refused
 * for, taken from `clientProblems` itself.
 */
export function requiredClientRecordFields(): ReadonlySet<ClientField> {
  return new Set(Object.keys(clientProblems(cleanClient({}))) as ClientField[]);
}

/** The first problem of a cleaned client, or `null`. `rawStatus` is the status as sent (cleaning defaults it). */
export function clientProblem(client: ClientFields, rawStatus: unknown = client.status): ClientProblem | null {
  const problems = clientProblems(client, rawStatus);
  const field = CLIENT_FIELD_ORDER.find((candidate) => problems[candidate] !== undefined);
  return field ? { field, message: problems[field] ?? "" } : null;
}

/** Whether `value` is a real calendar day written `YYYY-MM-DD` (what `<input type="date">` gives). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

/** The problem of a task as typed (title, optional date), or `null`. */
export function taskProblem(title: string, dueDate: string): { field: "title" | "dueDate"; message: string } | null {
  if (!title || title.length > MAX_TASK_TITLE) return { field: "title", message: taskTitleProblem() };
  if (dueDate && !isIsoDate(dueDate)) return { field: "dueDate", message: taskDateProblem() };
  return null;
}

/** Whether an empty task title is refused (so the field is marked «*», RS-EDITOR-REQUIRED): from `taskProblem` itself. */
export const TASK_TITLE_REQUIRED: boolean = taskProblem("", "")?.field === "title";

// ---------------------------------------------------------------------------------------------------------
// «Εκκαθάριση…» (plan 56): a prospect's personal data is kept 12 months after his last activity (the Owner's
// decision of 2026-10-10, pending a lawyer's check), then deleted.

/** How long a prospect with no activity is kept. */
export const PROSPECT_RETENTION_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The only stages «Εκκαθάριση…» may delete: never «Προσφορά», «Πελάτης» or «Παραδόθηκε». */
export const CLEANUP_STATUSES: readonly ClientStatus[] = ["prospect", "contact", "lost"];

/** The dates that tell when someone last did something with a client (ISO times, `null` when there is none). */
interface ClientActivityFacts {
  readonly updatedAt: string;
  /** When a task was last added, ticked or removed (`tasks_changed_at`). */
  readonly tasksChangedAt: string | null;
  /** The newest task's creation (rows from before `tasks_changed_at` existed). */
  readonly newestTaskAt: string | null;
  /** The newest line of his email log: a draft opened or a message sent. */
  readonly newestEmailAt: string | null;
  readonly sampleMadeAt: string | null;
}

/**
 * A client's last activity: the latest of his last change, any task change, any email to him and his last sample.
 * ISO times written by `new Date().toISOString()` compare as text.
 */
export function lastActivityAt(facts: ClientActivityFacts): string {
  const dates = [facts.tasksChangedAt, facts.newestTaskAt, facts.newestEmailAt, facts.sampleMadeAt];
  let latest = facts.updatedAt;
  for (const date of dates) {
    if (date && date > latest) latest = date;
  }
  return latest;
}

/**
 * Whether «Εκκαθάριση…» may delete this client: a «Υποψήφιος», «Επαφή» or «Χαμένος» with no linked site, whose last
 * activity is more than `PROSPECT_RETENTION_DAYS` days before `now` (exactly 365 days is kept one more day). A link to a
 * site that no longer exists (deleted for good, not just trashed; `siteExists` says, all exist when it is not given) is no site.
 */
export function isCleanupCandidate(
  client: Pick<ClientFields, "status" | "siteSlug">,
  lastActivity: string,
  now: Date,
  siteExists: (slug: string) => boolean = () => true,
): boolean {
  if (!CLEANUP_STATUSES.includes(client.status)) return false;
  if (client.siteSlug !== "" && siteExists(client.siteSlug)) return false;
  const cutoff = now.getTime() - PROSPECT_RETENTION_DAYS * DAY_MS;
  const last = new Date(lastActivity).getTime();
  // A date that cannot be read is never old enough: nothing is deleted on a doubt.
  if (Number.isNaN(last)) return false;
  return last < cutoff;
}

/** Lower case without accents, so «ελενη» finds «Ελένη». */
function folded(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("el");
}

/** Whether `client` matches the search words (name, city, email, phone, notes) and the status filter. */
export function clientMatches(client: ClientFields, query: string, status: ClientStatus | "all"): boolean {
  if (status !== "all" && client.status !== status) return false;
  const words = folded(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = folded([client.name, client.city, client.email, client.phone, client.notes].join(" "));
  return words.every((word) => haystack.includes(word));
}

// ---------------------------------------------------------------------------------------------------------
// One client record (RS-UX-FIX-01): «Νέος πελάτης…», the intake import and the linked site share it.

/**
 * The client with the fields his linked site answers read from the site (a fact the site leaves empty keeps the
 * record's own value). The stored record is not changed: it is what shows again when the site goes away.
 */
export function applySiteFacts<T extends ClientFields>(client: T, facts: ClientSiteFacts | null): T & { readonly fromSite: readonly SiteFactField[] } {
  // A fact the record's own rules would refuse (too long, a phone of another shape) stays the record's: the form then still saves.
  const usable = (field: SiteFactField) => facts !== null && facts[field] !== "" && clientProblems({ ...client, [field]: facts[field] })[field] === undefined;
  const fromSite = SITE_FACT_FIELDS.filter(usable);
  const read: Partial<Record<SiteFactField, string>> = {};
  for (const field of fromSite) read[field] = facts?.[field];
  return { ...client, ...read, fromSite };
}

/** What finding a client's record needs of a stored one. */
interface ClientIdentity {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly siteSlug: string;
}

/** A phone as its digits, without the country code, so «+30 2310 123456» and «2310123456» are the same number. */
function phoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 && digits.startsWith("30") ? digits.slice(2) : digits;
}

/** Whether both sides have the fact written and it differs: such a pair is two different clients. */
function differs(first: string, second: string): boolean {
  return first !== "" && second !== "" && first !== second;
}

/**
 * Whether a record linked to the facts' site is the facts' client: the e-mails agree when both are written, else the
 * names or the phones do (an intake form re-sent with a corrected name is matched by its phone, as `isSameForm` does).
 */
function isSameClient(client: ClientIdentity, email: string, name: string, phone: string): boolean {
  if (email !== "" && client.email !== "") return client.email.trim().toLowerCase() === email;
  if (name !== "" && folded(client.name.trim()) === name) return true;
  return phone !== "" && phoneKey(client.phone) === phone;
}

/**
 * The record that already is this client, or `null` so a new one is made (a wrong merge is worse than a second
 * record, which the Owner can delete). In order:
 * 1. the record linked to the same site, when it is also this client: his e-mail is the written one or, when either side has
 *    none, his name or his phone is the same (a folder name used again by another person, e.g. after a delete, never merges him into the
 *    client who was linked to it);
 * 2. a record with no site yet and his e-mail, when it is the only one and neither its phone nor its name differs
 *    (two doctors can share a practice e-mail);
 * 3. a record with no site yet and his name (accents and case ignored), when it is the only one with that name and
 *    neither its e-mail nor its phone differs.
 * A record linked to another site is never taken over.
 */
export function findClientForFacts(clients: readonly ClientIdentity[], facts: Pick<ClientFields, "name" | "email" | "phone" | "siteSlug">): ClientIdentity | null {
  const email = facts.email.trim().toLowerCase();
  const name = folded(facts.name.trim());
  const phone = phoneKey(facts.phone);
  if (facts.siteSlug !== "") {
    const linked = clients.find((client) => client.siteSlug === facts.siteSlug && isSameClient(client, email, name, phone));
    if (linked) return linked;
  }
  const free = clients.filter((client) => client.siteSlug === "");
  const phoneDiffers = (client: ClientIdentity) => differs(phoneKey(client.phone), phone);
  if (email !== "") {
    const sameEmail = free.filter((client) => client.email === email);
    const [only] = sameEmail;
    if (sameEmail.length === 1 && !phoneDiffers(only) && !differs(folded(only.name.trim()), name)) return only;
  }
  if (name === "") return null;
  const sameName = free.filter((client) => folded(client.name.trim()) === name);
  const [only] = sameName;
  if (sameName.length === 1 && !differs(only.email, email) && !phoneDiffers(only)) return only;
  return null;
}

/**
 * The notes with each line of `addition` they do not hold yet after them, in order, while they fit: an import and then
 * its demo add the form's notes and reference once, and the demo only its photo line.
 */
function notesWith(notes: string, addition: string): string {
  let joined = notes;
  for (const line of addition.split("\n")) {
    if (line.trim() === "" || joined.split("\n").includes(line)) continue;
    const next = joined === "" ? line : `${joined}\n${line}`;
    if (next.length > MAX_CLIENT_NOTES) break;
    joined = next;
  }
  return joined;
}

/**
 * The record of a client already known, with what a new site or import says added: only empty fields are filled,
 * the name and the status stay, the notes grow, the site is set, and written accounts replace the record's.
 */
export function mergeClientFacts(current: ClientFields, facts: ClientFields): ClientFields {
  const accounts = facts.accounts && hasAnyAccount(facts.accounts) ? facts.accounts : current.accounts;
  return {
    ...current,
    specialtyId: current.specialtyId || facts.specialtyId,
    city: current.city || facts.city,
    email: current.email || facts.email,
    phone: current.phone || facts.phone,
    notes: notesWith(current.notes, facts.notes),
    siteSlug: facts.siteSlug || current.siteSlug,
    ...(accounts ? { accounts } : {}),
  };
}
