/**
 * «Ρυθμίσεις email» of «Πελάτες» (plan 39 task 6): the rules of the Owner's mailbox settings — server, port, user (his
 * address), the name the recipient sees, and the app password he types — for the form and the route alike. Pure, so a
 * client component may import it; the store is `mail-settings.ts`.
 */
import { OWNER_EMAIL } from "./deploy-settings";
import { ui } from "@/lib/ui-text";

export interface MailSettings {
  readonly host: string;
  readonly port: number;
  /** The mailbox's address, which is also the sender's. */
  readonly user: string;
  /** The name the server's login wants when it is not the address (Brevo); `""` = the address, as before the field existed. */
  readonly login: string;
  readonly senderName: string;
}

/** What the browser may know: the settings, and whether a password is stored (never the password). */
export interface MailSettingsStatus {
  readonly settings: MailSettings | null;
  readonly passwordSet: boolean;
}

export type MailSettingsField = keyof MailSettings | "password";

const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const MAX_PASSWORD = 200;
const MAX_SENDER_NAME = 80;
const MAX_LOGIN = 200;

function messages(): Readonly<Record<MailSettingsField, string>> {
  return {
    host: ui("Γράψτε τη διεύθυνση του διακομιστή αλληλογραφίας, π.χ. smtp.gmail.com."),
    port: ui("Η θύρα είναι αριθμός, συνήθως 465 ή 587."),
    user: ui("Γράψτε τη διεύθυνση email του λογαριασμού σας (π.χ. onoma@gmail.com)."),
    login: ui("Το όνομα χρήστη SMTP δεν φαίνεται σωστό· αφήστε το κενό ή αντιγράψτε το ξανά από τον πάροχό σας."),
    senderName: ui("Το όνομα αποστολέα χωράει έως {maximum} χαρακτήρες.", { maximum: MAX_SENDER_NAME }),
    password: ui("Ο κωδικός εφαρμογής δεν φαίνεται σωστός· αντιγράψτε τον ξανά από τον λογαριασμό σας."),
  };
}

/** The form's field names (1–2 words) and the hints under them. */
export const MAIL_SETTINGS_LABELS: Readonly<Record<MailSettingsField, string>> = {
  host: "Διεύθυνση διακομιστή αλληλογραφίας",
  port: "Θύρα",
  user: "Email",
  login: "Όνομα χρήστη SMTP",
  senderName: "Όνομα",
  password: "Κωδικός",
};

export const MAIL_SETTINGS_HINTS: Readonly<Record<MailSettingsField, string>> = {
  host: "Συμπληρώνεται μόνη της όταν διαλέξετε πάροχο. Αλλάξτε την μόνο αν σας την έδωσε ο τεχνικός σας.",
  port: "Συνήθως 465 ή 587. Συμπληρώνεται μόνη της όταν διαλέξετε πάροχο.",
  user: "Η διεύθυνση του λογαριασμού σας· από αυτήν φεύγουν τα μηνύματα.",
  login: "Μόνο αν ο πάροχός σας δίνει ξεχωριστό όνομα χρήστη (π.χ. το Brevo)· αλλιώς αφήστε το κενό και χρησιμοποιείται το email σας.",
  senderName: "Το όνομα που βλέπει ο παραλήπτης, π.χ. Γιώργος Σωτηρόπουλος.",
  password:
    "Κωδικός εφαρμογής (app password) από τις ρυθμίσεις ασφαλείας του λογαριασμού σας, όχι ο κανονικός κωδικός. Αποθηκεύεται μόνο στο αρχείο κλειδιών αυτού του υπολογιστή· αφήστε το κενό για να μείνει ο αποθηκευμένος.",
};

/** A mail provider the form fills in: the server, the port and whether the connection is TLS from the first byte. */
interface MailProvider {
  readonly id: string;
  readonly label: string;
  readonly host: string;
  readonly port: number;
  /** Port 465 is TLS from the first byte; the sender derives the same from the port (`smtpOptions`). */
  readonly secure: boolean;
  /** Said under the provider choice when the provider needs more than the email and the password. */
  readonly hint?: string;
}

export const MAIL_PROVIDERS: readonly MailProvider[] = [
  { id: "gmail", label: "Gmail", host: "smtp.gmail.com", port: 465, secure: true },
  // No Outlook preset: Microsoft has been retiring password sign-in for SMTP, so it would offer what cannot work.
  // A stored Outlook server still loads, as «Άλλος».
  {
    id: "brevo",
    label: "Brevo SMTP",
    host: "smtp-relay.brevo.com",
    port: 587,
    secure: false,
    hint: "Στο Brevo: SMTP & API → SMTP. Εκεί φαίνονται το «Όνομα χρήστη SMTP» (τελειώνει σε @smtp-brevo.com), που το γράφετε στο «Για προχωρημένους», και το κλειδί SMTP, που είναι ο κωδικός.",
  },
];

/** The provider choice that leaves the server and port to be typed. */
export const OTHER_PROVIDER_ID = "other";

/** The provider whose preset the host and port are, else «other» (the choice is not stored: it follows the two values). */
export function providerIdOf(host: string, port: number): string {
  const provider = MAIL_PROVIDERS.find((candidate) => candidate.host === host.trim().toLowerCase() && candidate.port === port);
  return provider ? provider.id : OTHER_PROVIDER_ID;
}

export interface MailSettingsInput extends MailSettings {
  /** `""` keeps the stored password. */
  readonly password: string;
}

/** The form's values, cleaned: spaces dropped (an app password is often shown in groups of four). */
export function cleanMailSettings(input: Partial<Record<MailSettingsField, unknown>>): MailSettingsInput {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "");
  return {
    host: text(input.host).toLowerCase(),
    port: Number(text(input.port)),
    user: text(input.user).toLowerCase(),
    login: text(input.login),
    senderName: text(input.senderName),
    password: text(input.password).replace(/\s+/g, ""),
  };
}

/** Whether the stored password may be used for `host`: only for the server it was saved with, never for another. */
export function storedPasswordFits(stored: MailSettings | null, host: string): boolean {
  return stored !== null && stored.host === host;
}

/** The form's fields in the order they are shown. */
const MAIL_FIELD_ORDER: readonly MailSettingsField[] = ["host", "port", "user", "senderName", "password", "login"];

function mailFieldIsWrong(input: MailSettingsInput, field: MailSettingsField): boolean {
  switch (field) {
    case "host":
      return !HOST.test(input.host) || input.host.length > 253;
    case "port":
      return !Number.isInteger(input.port) || input.port < 1 || input.port > 65535;
    case "user":
      return !OWNER_EMAIL.test(input.user);
    case "senderName":
      return input.senderName.length > MAX_SENDER_NAME;
    case "login":
      return input.login.length > MAX_LOGIN || /[\x00-\x1f]/.test(input.login);
    case "password":
      return input.password.length > MAX_PASSWORD || /[\x00-\x1f]/.test(input.password);
  }
}

/** Every wrong field of cleaned settings, with its sentence (the form shows each under its field). */
export function mailSettingsProblems(input: MailSettingsInput): Partial<Record<MailSettingsField, string>> {
  const problems: Partial<Record<MailSettingsField, string>> = {};
  for (const field of MAIL_FIELD_ORDER) {
    if (mailFieldIsWrong(input, field)) problems[field] = messages()[field];
  }
  return problems;
}

/**
 * The fields that must be filled (marked «*», RS-EDITOR-REQUIRED): the ones an empty form is refused for, taken
 * from `mailSettingsProblems` itself (the password is only kept when empty).
 */
export function requiredMailSettingsFields(): ReadonlySet<MailSettingsField> {
  return new Set(Object.keys(mailSettingsProblems(cleanMailSettings({}))) as MailSettingsField[]);
}

/** The first wrong field of cleaned settings, or `null`. */
export function mailSettingsProblem(input: MailSettingsInput): { field: MailSettingsField; message: string } | null {
  const problems = mailSettingsProblems(input);
  const field = MAIL_FIELD_ORDER.find((candidate) => problems[candidate] !== undefined);
  return field ? { field, message: problems[field] ?? "" } : null;
}
