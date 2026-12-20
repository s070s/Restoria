/**
 * The operator's local publishing credentials (plan 35, DESIGN §2 «Local credentials», WP1). They live in
 * `%USERPROFILE%\.restoria\secrets.json` — outside every repository, never committed, never shown — or in the
 * file `RESTORIA_SECRETS_FILE` names (tests always set it: under a test run the default file is refused, so no
 * test can read the operator's real token by accident). Agents never read that folder.
 *
 * The file holds `{cloudflareApiToken, githubOrg, expectedGithubLogin, checkedAt?, accountCount?, …}`. The token is
 * registered with `redact()` as soon as it is read or written; the dashboard only ever gets `secretsStatus()`
 * («Αποθηκεύτηκε · ελέγχθηκε <ημ/νία> · λογαριασμοί: N»), which does not hold it.
 *
 * Retired with `/admin` (plan 62): an older file's publishing-App and token-broker fields (`githubAppKeyFile`,
 * `githubAppSlug`, `githubAppId`, `brokerUrl`, `brokerMaster`) are ignored when read (the broker's master is still
 * registered with `redact()`) and left out when the settings are saved again.
 *
 * The GitHub token is never stored: `readGithubToken` asks `gh auth token --user <expectedGithubLogin>` each time and keeps it in memory.
 *
 * The same file also keeps the passphrase of the daily client-list backup (RS-SCALE-05) under `backupPassphrase`: written by
 * `writeBackupPassphrase` (`npm run client-backup:passphrase`), read by `readBackupPassphrase`, kept when the publishing
 * settings are saved, registered with `redact()`, never sent to the browser.
 *
 * The same file also keeps the app password of the Owner's mailbox («Ρυθμίσεις email» of «Πελάτες», plan 39 task 6)
 * under its own key, `smtpPassword`: written and read only by `writeMailPassword` / `readMailPassword`, kept when
 * the publishing settings are saved, registered with `redact()` like the token, and never sent to the browser.
 *
 * It also keeps each site's build key and Brevo key under `siteKeys` (RS-AUTO-01-h; read and written only by
 * `site-keys.ts` through `changeSecretsFile`), kept when the publishing settings are saved and never sent to the browser.
 *
 * On Windows the file is encrypted for the current Windows user (DPAPI, `secrets-protection.ts`); a plain JSON file
 * from before still reads, and the next save encrypts it.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { GITHUB_NAME } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { writeFileAtomic } from "../lib/sites";
import { GH_INSTALL, GH_LOGIN, GH_UPDATE } from "../lib/technician-commands";
import { publishError } from "./errors";
import { registerSecret } from "./redact";
import { isDecryptBusy, isUnderTest, protectSecretsText, unprotectSecretsText } from "./secrets-protection";
import { EXIT_NOT_STARTED, type PublishCommandRunner } from "./run-command";
import { ui } from "@/lib/ui-text";

export interface PublishSecrets {
  /** The control-plane Cloudflare user token (DESIGN §4). */
  readonly cloudflareApiToken: string;
  /** The business GitHub organisation every site repository lives in. */
  readonly githubOrg: string;
  /** The GitHub login `gh` must be signed in as; anything else is refused. */
  readonly expectedGithubLogin: string;
  /** When «Αποθήκευση» last verified the token, and how many accounts it reached. */
  readonly checkedAt?: string;
  readonly accountCount?: number;
  /** Whether the key covers «All accounts» (plan 39 task 2b), when its own record could be read at the check. */
  readonly allAccounts?: boolean;
  /** The e-mail of the key's Cloudflare user (not secret): the Doctor invites it as Super Administrator. */
  readonly cloudflareEmail?: string;
  /**
   * The key's permission groups as Cloudflare's API names them («Workers Scripts Write»), read at «Αποθήκευση» from
   * the key's own record (plan 62, item 12); absent when that record could not be read. Not secret.
   */
  readonly keyPermissionGroups?: readonly string[];
}

/** What the dashboard may know: no secret. */
export interface SecretsStatus {
  readonly configured: boolean;
  readonly githubOrg: string | null;
  readonly expectedGithubLogin: string | null;
  readonly checkedAt: string | null;
  readonly accountCount: number | null;
  /** Present only when known (`PublishSecrets.allAccounts`, `.cloudflareEmail`). */
  readonly allAccounts?: boolean;
  readonly cloudflareEmail?: string;
  /** `PublishSecrets.keyPermissionGroups`, when known: «Ρυθμίσεις δημοσίευσης…» ticks the needed permissions with it. */
  readonly keyPermissionGroups?: readonly string[];
  /**
   * The file could not be read just now (Windows' decryption timed out): the settings are most likely saved, and
   * the dashboard says «try again» rather than «not saved» (`configured` is then `true`).
   */
  readonly busy?: true;
}

/** A Cloudflare API token: printable, no whitespace (its exact length is Cloudflare's business). */
const TOKEN_SHAPE = /^[\x21-\x7e]{20,200}$/;
/** Read and write for the operator only. */
const OWNER_ONLY_MODE = 0o600;
/** The mailbox's app password: a key of its own in the same file. */
const MAIL_PASSWORD_KEY = "smtpPassword";
/** The passphrase of the daily client-list backup (RS-SCALE-05): a key of its own in the same file, like the mail password. */
const BACKUP_PASSPHRASE_KEY = "backupPassphrase";
/** The keys of the file that are not publishing settings: saving those keeps them, and a file with only them is "not saved yet". */
const EXTRA_SECRET_KEYS = [MAIL_PASSWORD_KEY, BACKUP_PASSPHRASE_KEY] as const;
/** Each site's build key and Brevo key (RS-AUTO-01-h, `site-keys.ts`): an object of its own in the same file, kept like the extra keys. */
export const SITE_KEYS_KEY = "siteKeys";

const UNREADABLE_FILE =
  "Το αρχείο ρυθμίσεων δημοσίευσης αυτού του υπολογιστή δεν διαβάζεται. Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…» και αποθηκεύστε τις ξανά.";
const INVALID_INPUT =
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: χρειάζονται το κλειδί Cloudflare, ο οργανισμός GitHub και ο λογαριασμός GitHub, γραμμένα σωστά.";
/** The sentence for the field the operator typed wrong; any other field falls back to `INVALID_INPUT`. */
const INVALID_FIELD: Partial<Record<keyof PublishSecrets, string>> = {
  cloudflareApiToken:
    "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: το κλειδί Cloudflare λείπει ή δεν είναι σωστό. Αντιγράψτε το ξανά ολόκληρο από το Cloudflare.",
  githubOrg:
    "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: ο οργανισμός GitHub λείπει ή δεν είναι σωστός. Γράψτε το όνομά του με λατινικά γράμματα, αριθμούς και παύλες.",
  expectedGithubLogin:
    "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: ο λογαριασμός GitHub λείπει ή δεν είναι σωστός. Γράψτε το όνομά του με λατινικά γράμματα, αριθμούς και παύλες.",
};
/** A running editor keeps the PATH of the window it started in, so a new install needs a new window. */
// UXF-18: the Owner is told what happened and who fixes it, never a command (the technician knows the GitHub program).
export const GH_NOT_INSTALLED =
  "Το πρόγραμμα σύνδεσης με το GitHub δεν βρέθηκε σε αυτόν τον υπολογιστή. Ζητήστε από τον τεχνικό σας να το εγκαταστήσει και να συνδεθεί· μετά κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».";
/** `gh auth token --user` exists from gh 2.40; an older gh answers "unknown flag: --user". */
const GH_TOO_OLD = /unknown flag/i;
export const GH_UPDATE_NEEDED =
  "Το πρόγραμμα σύνδεσης με το GitHub σε αυτόν τον υπολογιστή είναι παλιό. Ζητήστε από τον τεχνικό σας να το ενημερώσει· μετά κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».";
/** The account the settings name has no key on this PC (a login as that account puts it there). */
export function ghAccountMissingSentence(login: string): string {
  return ui("Ο υπολογιστής δεν είναι συνδεδεμένος στο GitHub ως «{login}». Ζητήστε από τον τεχνικό σας να συνδέσει αυτόν τον λογαριασμό και δοκιμάστε ξανά.", { login });
}

/**
 * The secrets file: `RESTORIA_SECRETS_FILE`, else `%USERPROFILE%\.restoria\secrets.json`. Read per call, so a
 * test can point it at a temp file; under a test run (`NODE_ENV=test`, or `node --test`) without that variable it
 * throws instead of naming the operator's real file.
 */
export function secretsFilePath(): string {
  const override = process.env.RESTORIA_SECRETS_FILE;
  if (override) return resolve(override);
  if (isUnderTest()) {
    throw new Error("secrets: the default secrets file is refused under test; set RESTORIA_SECRETS_FILE to a temp file");
  }
  return join(process.env.USERPROFILE || homedir(), ".restoria", "secrets.json");
}

/** The first field of `raw` that is missing or malformed, or `null` when every field is right. */
function invalidField(raw: Record<string, unknown>): keyof PublishSecrets | null {
  const { cloudflareApiToken, githubOrg, expectedGithubLogin, checkedAt, accountCount } = raw;
  if (typeof cloudflareApiToken !== "string" || !TOKEN_SHAPE.test(cloudflareApiToken)) return "cloudflareApiToken";
  if (typeof githubOrg !== "string" || !GITHUB_NAME.test(githubOrg)) return "githubOrg";
  if (typeof expectedGithubLogin !== "string" || !GITHUB_NAME.test(expectedGithubLogin)) return "expectedGithubLogin";
  if (checkedAt !== undefined && typeof checkedAt !== "string") return "checkedAt";
  if (accountCount !== undefined && !(Number.isInteger(accountCount) && (accountCount as number) >= 0)) return "accountCount";
  if (raw.allAccounts !== undefined && typeof raw.allAccounts !== "boolean") return "allAccounts";
  if (raw.cloudflareEmail !== undefined && typeof raw.cloudflareEmail !== "string") return "cloudflareEmail";
  if (raw.keyPermissionGroups !== undefined && !isStringList(raw.keyPermissionGroups)) return "keyPermissionGroups";
  return null;
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** `raw` as `PublishSecrets`, or `null` when it is not one. */
function parseSecrets(raw: unknown): PublishSecrets | null {
  if (!isRecord(raw) || invalidField(raw) !== null) return null;
  return toSecrets(raw);
}

/**
 * The known fields of `raw`, which `invalidField` has already found right; empty optional ones are left out, and so
 * are the retired ones (plan 62), so a save drops them from the file.
 */
function toSecrets(raw: Record<string, unknown>): PublishSecrets {
  const { checkedAt, accountCount } = raw;
  return {
    cloudflareApiToken: raw.cloudflareApiToken as string,
    githubOrg: raw.githubOrg as string,
    expectedGithubLogin: raw.expectedGithubLogin as string,
    ...(checkedAt ? { checkedAt: checkedAt as string } : {}),
    ...(accountCount === undefined ? {} : { accountCount: accountCount as number }),
    ...(typeof raw.allAccounts === "boolean" ? { allAccounts: raw.allAccounts } : {}),
    ...(typeof raw.cloudflareEmail === "string" && raw.cloudflareEmail ? { cloudflareEmail: raw.cloudflareEmail } : {}),
    ...(isStringList(raw.keyPermissionGroups) ? { keyPermissionGroups: raw.keyPermissionGroups } : {}),
  };
}

/**
 * The form's values as typed or pasted, cleaned: a token never contains whitespace, so any a paste brought along
 * (spaces, a line break) is dropped; the names lose surrounding spaces.
 */
function cleanInput(secrets: PublishSecrets): Record<string, unknown> {
  const { cloudflareApiToken, githubOrg, expectedGithubLogin } = secrets;
  return {
    ...secrets,
    cloudflareApiToken: typeof cloudflareApiToken === "string" ? cloudflareApiToken.replace(/\s+/g, "") : cloudflareApiToken,
    githubOrg: typeof githubOrg === "string" ? githubOrg.trim() : githubOrg,
    expectedGithubLogin: typeof expectedGithubLogin === "string" ? expectedGithubLogin.trim() : expectedGithubLogin,
  };
}

/**
 * Every secret value of a settings object, registered with `redact()`: the Cloudflare key, and an older file's
 * retired token-broker master, which stays a secret until the next save drops it.
 */
function registerStoredSecrets(raw: Record<string, unknown>): void {
  if (typeof raw.cloudflareApiToken === "string") registerSecret(raw.cloudflareApiToken);
  if (typeof raw.brokerMaster === "string") registerSecret(raw.brokerMaster);
}

/** The stored credentials, or `null` when there is no file yet; `not_configured` when the file is unreadable. */
export async function readSecrets(): Promise<PublishSecrets | null> {
  const file = secretsFilePath();
  if (!existsSync(file)) return null;
  const raw = await readSecretsJson(file);
  // Registered before validating, so even a malformed file's token can never reach a message.
  if (isRecord(raw)) registerStoredSecrets(raw);
  if (isRecord(raw)) {
    for (const key of EXTRA_SECRET_KEYS) if (typeof raw[key] === "string") registerSecret(raw[key]);
  }
  // A file that holds only the mail password, the backup passphrase or site keys: the publishing settings are not saved yet.
  if (isRecord(raw) && raw.cloudflareApiToken === undefined && (EXTRA_SECRET_KEYS.some((key) => typeof raw[key] === "string") || isRecord(raw[SITE_KEYS_KEY]))) return null;
  const secrets = parseSecrets(raw);
  if (!secrets) throw publishError("not_configured", {}, UNREADABLE_FILE);
  return secrets;
}

/** `readSecrets`, refusing with `not_configured` when nothing is stored yet. */
export async function requireSecrets(): Promise<PublishSecrets> {
  const secrets = await readSecrets();
  if (!secrets) throw publishError("not_configured");
  return secrets;
}

/**
 * Store `secrets` (whole, cleaned by `cleanInput`), atomically; `invalid_request` naming the first missing or
 * malformed field (`details.field`) otherwise.
 */
export async function writeSecrets(secrets: PublishSecrets): Promise<void> {
  if (!isRecord(secrets)) throw new SiteError("invalid_request", 400, INVALID_INPUT);
  const cleaned = cleanInput(secrets);
  registerStoredSecrets(cleaned);
  registerStoredSecrets({ ...secrets });
  const field = invalidField(cleaned);
  if (field !== null) throw new SiteError("invalid_request", 400, INVALID_FIELD[field] ?? INVALID_INPUT, { field });
  const valid = toSecrets(cleaned);
  const file = secretsFilePath();
  await withSecretsFileTurn(async () => {
    // The mail password and the backup passphrase are not publishing settings: saving those keeps them. When the file
    // cannot be decrypted now (a timeout) this throws `busy` and nothing is written, so they are not lost.
    const current = await readRawSecrets();
    const kept = Object.fromEntries(EXTRA_SECRET_KEYS.filter((key) => typeof current?.[key] === "string").map((key) => [key, current?.[key]]));
    const siteKeys = current?.[SITE_KEYS_KEY];
    const keptSiteKeys = isRecord(siteKeys) ? { [SITE_KEYS_KEY]: siteKeys } : {};
    await writeSecretsJson(file, { ...valid, ...kept, ...keptSiteKeys });
  });
}

/**
 * Change the secrets file as one serialised read-change-write (every other key kept as `change` returns it):
 * `change` gets the file's JSON object (`{}` when there is no file yet) and returns the object to store. `not_configured`
 * when the file exists but cannot be read, so nothing in it is overwritten. For the keys of their own (`site-keys.ts`).
 */
export async function changeSecretsFile(change: (raw: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
  const file = secretsFilePath();
  await withSecretsFileTurn(async () => {
    const raw = existsSync(file) ? await readRawSecrets() : {};
    if (raw === null) throw publishError("not_configured", {}, UNREADABLE_FILE);
    await writeSecretsJson(file, change(raw));
  });
}

/** The secrets file as a JSON object, or `null` when there is none or it cannot be read; for `site-keys.ts`. */
export function readSecretsObject(): Promise<Record<string, unknown> | null> {
  return readRawSecrets();
}

const TURN_KEY = Symbol.for("restoria.secretsFileTurn");

/**
 * Runs `work` when every earlier read-change-write of the secrets file has finished. A save reads the file, waits for
 * PowerShell and then writes: two saves at the same moment would each write over the other's change. Kept on
 * `globalThis` (Next.js may load this module once per route).
 */
function withSecretsFileTurn<T>(work: () => Promise<T>): Promise<T> {
  const holder = globalThis as typeof globalThis & { [TURN_KEY]?: Promise<unknown> };
  const earlier = holder[TURN_KEY] ?? Promise.resolve();
  const result = earlier.then(work);
  holder[TURN_KEY] = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/** The file's JSON (decrypted first when it is encrypted), or `null` when it cannot be read or decrypted here. */
async function readSecretsJson(file: string): Promise<unknown> {
  try {
    const plainText = await unprotectSecretsText(readFileSync(file, "utf8"));
    return plainText === null ? null : JSON.parse(plainText);
  } catch (err) {
    // «Not readable just now» must not look like «not readable at all» (that one is written anew).
    if (isDecryptBusy(err)) throw err;
    return null;
  }
}

/** Writes `value` as the secrets file, atomically: encrypted on Windows (DPAPI), else plain JSON. */
async function writeSecretsJson(file: string, value: object): Promise<void> {
  const fileText = await protectSecretsText(`${JSON.stringify(value, null, 2)}\n`);
  mkdirSync(dirname(file), { recursive: true });
  // Owner-only on systems that honour the mode; on Windows the user profile's own permissions protect it too.
  writeFileAtomic(file, fileText, OWNER_ONLY_MODE);
}

/** The secrets file as a JSON object, or `null` when there is none or it cannot be read. */
async function readRawSecrets(): Promise<Record<string, unknown> | null> {
  const file = secretsFilePath();
  if (!existsSync(file)) return null;
  const raw = await readSecretsJson(file);
  return isRecord(raw) ? raw : null;
}

/** The mailbox's app password («Ρυθμίσεις email»), registered with `redact()`; `null` when none is stored. */
export async function readMailPassword(): Promise<string | null> {
  const password = (await readRawSecrets())?.[MAIL_PASSWORD_KEY];
  if (typeof password !== "string" || !password) return null;
  registerSecret(password);
  return password;
}

/**
 * Store the mailbox's app password beside the publishing settings (every other key of the file kept as it is);
 * `not_configured` when the file exists but cannot be read, so nothing in it is overwritten.
 */
export async function writeMailPassword(password: string): Promise<void> {
  registerSecret(password);
  const file = secretsFilePath();
  await withSecretsFileTurn(async () => {
    const raw = existsSync(file) ? await readRawSecrets() : {};
    if (raw === null) throw publishError("not_configured", {}, UNREADABLE_FILE);
    await writeSecretsJson(file, { ...raw, [MAIL_PASSWORD_KEY]: password });
  });
}

/** The passphrase of the daily client-list backup, registered with `redact()`; `null` when none is stored. */
export async function readBackupPassphrase(): Promise<string | null> {
  const passphrase = (await readRawSecrets())?.[BACKUP_PASSPHRASE_KEY];
  if (typeof passphrase !== "string" || !passphrase) return null;
  registerSecret(passphrase);
  return passphrase;
}

/** Store the backup passphrase beside the publishing settings (every other key kept); the same rules as `writeMailPassword`. */
export async function writeBackupPassphrase(passphrase: string): Promise<void> {
  registerSecret(passphrase);
  const file = secretsFilePath();
  await withSecretsFileTurn(async () => {
    const raw = existsSync(file) ? await readRawSecrets() : {};
    if (raw === null) throw publishError("not_configured", {}, UNREADABLE_FILE);
    await writeSecretsJson(file, { ...raw, [BACKUP_PASSPHRASE_KEY]: passphrase });
  });
}

/** What the dashboard shows about the stored credentials; an unreadable file counts as not configured. */
export async function secretsStatus(): Promise<SecretsStatus> {
  let secrets: PublishSecrets | null = null;
  try {
    secrets = await readSecrets();
  } catch (err) {
    if (isDecryptBusy(err)) return { configured: true, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null, busy: true };
    secrets = null;
  }
  return {
    configured: secrets !== null,
    githubOrg: secrets?.githubOrg ?? null,
    expectedGithubLogin: secrets?.expectedGithubLogin ?? null,
    checkedAt: secrets?.checkedAt ?? null,
    accountCount: secrets?.accountCount ?? null,
    ...(secrets?.allAccounts === undefined ? {} : { allAccounts: secrets.allAccounts }),
    ...(secrets?.cloudflareEmail ? { cloudflareEmail: secrets.cloudflareEmail } : {}),
    ...(secrets?.keyPermissionGroups ? { keyPermissionGroups: secrets.keyPermissionGroups } : {}),
  };
}

/**
 * The GitHub token `gh` holds for `login` (the settings' `expectedGithubLogin`) from `gh auth token --user`, whichever
 * account is `gh`'s default (memory only, registered with `redact()`); `provider_auth` when `gh` is missing or has
 * no key for that account, with the sentence that tells which (install it, or `gh auth login` as `login`).
 * Checking that it belongs to `login` is the caller's `GET /user` (DESIGN §2 P0).
 */
export async function readGithubToken(run: PublishCommandRunner, login: string): Promise<string> {
  const result = await run({ command: "gh", args: ["auth", "token", "--hostname", "github.com", "--user", login], purpose: "read the GitHub CLI token" });
  const token = result.stdout.trim();
  if (result.exitCode !== 0 || !token || /\s/.test(token)) {
    // The Owner reads the sentence; the technician's command travels as `details.technician` (UXF-18).
    const [message, technician] =
      result.exitCode === EXIT_NOT_STARTED
        ? [GH_NOT_INSTALLED, GH_INSTALL]
        : GH_TOO_OLD.test(result.stderr)
          ? [GH_UPDATE_NEEDED, GH_UPDATE]
          : [ghAccountMissingSentence(login), GH_LOGIN];
    throw publishError("provider_auth", { provider: "github", reason: "gh auth token failed", exitCode: result.exitCode, technician }, message);
  }
  registerSecret(token);
  return token;
}
