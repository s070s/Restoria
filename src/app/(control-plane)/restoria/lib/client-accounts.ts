/**
 * «Λογαριασμοί» of a client (plan 62 Phase 3, Owner decision 2026-10-13): for each account of his site — Cloudflare,
 * Google, Brevo and the domain's registrar — the login (e-mail or username) and where his 2FA and recovery codes are
 * kept. Typed in «Νέος πελάτης…» or on his «Πελάτες» record, written into «Πακέτο παράδοσης». Never a password: there
 * is no field for one, no line to write one, and the hints say so.
 *
 * Pure, so the dialog, the «Πελάτες» panel, the client file reader and the routes share one set of rules.
 */
import { isRecord } from "./is-record";
import { ui } from "@/lib/ui-text";

export const ACCOUNT_KINDS = ["cloudflare", "google", "brevo", "registrar"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** The two things written about one account: never its password. */
export const ACCOUNT_PARTS = ["login", "recovery"] as const;
export type AccountPart = (typeof ACCOUNT_PARTS)[number];

interface ClientAccount {
  /** The login e-mail or username (for the registrar, its name too). */
  readonly login: string;
  /** Where the 2FA app and the recovery codes are kept, e.g. «κινητό ιατρού· χαρτί στο ιατρείο». */
  readonly recovery: string;
}

export type ClientAccounts = Readonly<Record<AccountKind, ClientAccount>>;

const EMPTY_ACCOUNT: ClientAccount = { login: "", recovery: "" };

export const EMPTY_ACCOUNTS: ClientAccounts = {
  cloudflare: EMPTY_ACCOUNT,
  google: EMPTY_ACCOUNT,
  brevo: EMPTY_ACCOUNT,
  registrar: EMPTY_ACCOUNT,
};

export const MAX_ACCOUNT_LOGIN = 120;
export const MAX_ACCOUNT_RECOVERY = 200;

const MAX_LENGTH: Readonly<Record<AccountPart, number>> = { login: MAX_ACCOUNT_LOGIN, recovery: MAX_ACCOUNT_RECOVERY };

/** The account names as the form and the pack show them. */
export const ACCOUNT_NAMES: Readonly<Record<AccountKind, string>> = {
  cloudflare: "Cloudflare",
  google: "Google",
  brevo: "Brevo",
  registrar: "Καταχωρητής",
};

/** What each account is for, in the form's group and in the pack. */
export const ACCOUNT_PURPOSES: Readonly<Record<AccountKind, string>> = {
  cloudflare: "φιλοξενία του ιστότοπου και του τομέα",
  google: "Search Console και Google Business Profile",
  brevo: "newsletter",
  registrar: "αγορά και ανανέωση του τομέα",
};

export const ACCOUNT_PART_LABELS: Readonly<Record<AccountPart, string>> = {
  login: "Στοιχεία εισόδου",
  recovery: "Ανάκτηση",
};

export const ACCOUNT_PART_HINTS: Readonly<Record<AccountPart, string>> = {
  login: "Το email ή το όνομα χρήστη· για τον καταχωρητή και το όνομά του, π.χ. papaki.gr · info@iatreio.gr. Ποτέ κωδικός.",
  recovery: "Πού φυλάσσονται η εφαρμογή 2FA και οι κωδικοί ανάκτησης, π.χ. κινητό ιατρού · χαρτί στο ιατρείο. Ποτέ οι ίδιοι οι κωδικοί.",
};

/** One problem of the accounts: which account and part, and the sentence. */
interface AccountsProblem {
  readonly kind: AccountKind;
  readonly part: AccountPart;
  readonly message: string;
}

/** One line of text: surrounding spaces dropped and every line break made one space. */
function oneLine(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s*[\r\n]+\s*/g, " ").trim() : "";
}

function cleanAccount(raw: unknown): ClientAccount {
  if (!isRecord(raw)) return EMPTY_ACCOUNT;
  return { login: oneLine(raw.login), recovery: oneLine(raw.recovery) };
}

/** The accounts as typed or sent, cleaned; anything that is not one reads as empty (lenient, like old records). */
export function cleanAccounts(raw: unknown): ClientAccounts {
  const record = isRecord(raw) ? raw : {};
  return {
    cloudflare: cleanAccount(record.cloudflare),
    google: cleanAccount(record.google),
    brevo: cleanAccount(record.brevo),
    registrar: cleanAccount(record.registrar),
  };
}

/** The first part that is too long, or `null`. */
export function accountsProblem(accounts: ClientAccounts): AccountsProblem | null {
  for (const kind of ACCOUNT_KINDS) {
    for (const part of ACCOUNT_PARTS) {
      const maximum = MAX_LENGTH[part];
      if (accounts[kind][part].length <= maximum) continue;
      const message = ui("{account} · {part}: έως {maximum} χαρακτήρες.", { account: ui(ACCOUNT_NAMES[kind]), part: ui(ACCOUNT_PART_LABELS[part]), maximum });
      return { kind, part, message };
    }
  }
  return null;
}

/** Whether anything is written about this account (a login or where the recovery codes are). */
function accountIsFilled(account: ClientAccount): boolean {
  return account.login !== "" || account.recovery !== "";
}

/** Whether anything is written about any account. */
export function hasAnyAccount(accounts: ClientAccounts): boolean {
  return ACCOUNT_KINDS.some((kind) => accountIsFilled(accounts[kind]));
}

/** How many of the four accounts have anything written («Λογαριασμοί (2 συμπληρωμένοι)» of «Πελάτες», UXF2-B12-G). */
export function filledAccountCount(accounts: ClientAccounts): number {
  return ACCOUNT_KINDS.filter((kind) => accountIsFilled(accounts[kind])).length;
}

/** `base` with every empty login and recovery text filled from `extra`: nothing already written is replaced. */
export function mergeAccounts(base: ClientAccounts, extra: ClientAccounts): ClientAccounts {
  const merged = {} as Record<AccountKind, ClientAccount>;
  for (const kind of ACCOUNT_KINDS) {
    merged[kind] = { login: base[kind].login || extra[kind].login, recovery: base[kind].recovery || extra[kind].recovery };
  }
  return merged;
}

/** The accounts as the client file and `site.json` hold them: only the accounts and parts that are filled in. */
export function accountsForFile(accounts: ClientAccounts): Record<string, Record<string, string>> | undefined {
  const file: Record<string, Record<string, string>> = {};
  for (const kind of ACCOUNT_KINDS) {
    const filled = ACCOUNT_PARTS.filter((part) => accounts[kind][part] !== "");
    if (filled.length > 0) file[kind] = Object.fromEntries(filled.map((part) => [part, accounts[kind][part]]));
  }
  return Object.keys(file).length > 0 ? file : undefined;
}

/** The text stored in the «Πελάτες» database: JSON of the filled parts, `""` when nothing is written. */
export function storedAccountsText(accounts: ClientAccounts): string {
  const file = accountsForFile(accounts);
  return file ? JSON.stringify(file) : "";
}

/** The stored text read back; anything unreadable reads as no accounts (never a reason to refuse a record). */
export function accountsFromStoredText(text: string): ClientAccounts {
  if (!text) return EMPTY_ACCOUNTS;
  try {
    return cleanAccounts(JSON.parse(text));
  } catch {
    return EMPTY_ACCOUNTS;
  }
}
