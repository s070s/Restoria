/**
 * The optional email package of «Αποστολή» (plan 39 task 6), and why a send or a draft failed. Pure: the screen
 * reads it too. A failure is stored on the client's email log as its code (`MailProblem`) and turned into a sentence
 * when it is shown, so it reads in the editor's language of the moment.
 */
import { ui } from "@/lib/ui-text";

export const MAILER_PACKAGE = "nodemailer";
export function mailerMissingSentence(): string {
  // The Owner never runs a command: the package comes back with `npm ci`, which is the technician's job (OPS-023).
  return ui("Η αποστολή email χρειάζεται μια ρύθμιση από τον τεχνικό σας.");
}

export const SETTINGS_MISSING = "Η αποστολή χρειάζεται τις «Ρυθμίσεις email» (διακομιστής, θύρα, email) και τον κωδικό εφαρμογής.";
const SEND_FAILED = "Το μήνυμα δεν στάλθηκε. Ελέγξτε τις «Ρυθμίσεις email» και τον κωδικό εφαρμογής, και ότι υπάρχει σύνδεση στο internet.";
export const OPEN_FAILED = "Το πρόγραμμα email δεν άνοιξε. Στους «Άλλους τρόπους» πατήστε «Αποθήκευση ως αρχείο (.eml)» και ανοίξτε το αρχείο, ή «Άνοιγμα με το πρόγραμμα περιήγησης».";

/** «Δοκιμή σύνδεσης»: what the test of the connection says, in plain words. */
const CONNECTION_WORKS = "Η σύνδεση λειτουργεί.";
export function mailConnectionWorks(): string {
  return ui(CONNECTION_WORKS);
}
const WRONG_PASSWORD = "Λάθος κωδικός ή όνομα χρήστη.";
const NO_CONNECTION = "Δεν έγινε σύνδεση με τον διακομιστή. Ελέγξτε τη διεύθυνση, τη θύρα και το internet.";
export const TIMED_OUT = "Ο διακομιστής δεν απάντησε εγκαίρως. Ελέγξτε τη διεύθυνση, τη θύρα και το internet.";
const TEST_FAILED = "Η δοκιμή δεν πέτυχε. Ελέγξτε τις ρυθμίσεις και τον κωδικό εφαρμογής.";
const TEST_PASSWORD_MISSING = "Γράψτε πρώτα τον κωδικό εφαρμογής.";

/** The panel's own texts: the provider choice, the test button and the notices about the stored password. */
export const PROVIDER_LABEL = "Πάροχος";
export const OTHER_PROVIDER_LABEL = "Άλλος";
export const PROVIDER_HINT = "Διαλέξτε το email σας· ο διακομιστής και η θύρα συμπληρώνονται μόνοι τους.";
export const TEST_LABEL = "Δοκιμή σύνδεσης";
export const TESTING_LABEL = "Γίνεται δοκιμή…";
/** A stored password belongs to the server it was saved for: another server asks for it again. */
export const PASSWORD_FOR_OTHER_SERVER = "Αλλάξατε τον διακομιστή· γράψτε ξανά τον κωδικό εφαρμογής.";

/** Why the test of the connection failed (not stored anywhere, so no older sentences to read). */
export type ConnectionProblem = "mailer_missing" | "settings_missing" | "wrong_password" | "no_connection" | "timed_out" | "test_failed";

export function connectionProblemSentence(problem: ConnectionProblem): string {
  if (problem === "mailer_missing") return mailerMissingSentence();
  if (problem === "settings_missing") return ui(TEST_PASSWORD_MISSING);
  if (problem === "wrong_password") return ui(WRONG_PASSWORD);
  if (problem === "no_connection") return ui(NO_CONNECTION);
  if (problem === "timed_out") return ui(TIMED_OUT);
  return ui(TEST_FAILED);
}

/** nodemailer's error codes that mean the server could not be reached (or would not talk), by `error.code`. */
const NO_CONNECTION_CODES: ReadonlySet<string> = new Set(["ECONNECTION", "ESOCKET", "EDNS", "ETLS", "ECONNREFUSED", "ENOTFOUND"]);

/** The problem a failed `verify()` stands for. */
export function connectionProblemOf(error: unknown): ConnectionProblem {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  if (code === "EAUTH") return "wrong_password";
  // nodemailer reports its connection, greeting and socket timeouts alike as ETIMEDOUT.
  if (code === "ETIMEDOUT") return "timed_out";
  if (typeof code === "string" && NO_CONNECTION_CODES.has(code)) return "no_connection";
  return "test_failed";
}

/** Why an email did not leave: the package is missing, the settings are, the server refused, the program did not open. */
const MAIL_PROBLEMS = ["mailer_missing", "settings_missing", "send_failed", "open_failed"] as const;
export type MailProblem = (typeof MAIL_PROBLEMS)[number];

function isMailProblem(value: string): value is MailProblem {
  return (MAIL_PROBLEMS as readonly string[]).includes(value);
}

/** The sentence of a stored failure: a code in the editor's language; an older row's Greek sentence as it was stored. */
export function mailProblemSentence(detail: string): string {
  if (!isMailProblem(detail)) return ui(detail);
  if (detail === "mailer_missing") return mailerMissingSentence();
  if (detail === "settings_missing") return ui(SETTINGS_MISSING);
  if (detail === "send_failed") return ui(SEND_FAILED);
  return ui(OPEN_FAILED);
}
