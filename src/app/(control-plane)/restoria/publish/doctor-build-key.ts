/**
 * The Doctor's own build key (plan 66, D66-1): every new site builds with a key made under the Doctor's own
 * Cloudflare login, so the Owner's login never runs into Cloudflare's 50-keys-per-user limit. The Doctor logs in on
 * the Owner's screen (password and 2FA typed by the Doctor), the Owner makes the key, copies it and pastes it into
 * «Πρώτη δημοσίευση…» (or «Επισκευή δημοσίευσης…» to replace it). Here the pasted key is checked with its own
 * calls (active, reaches the site's account and its Workers) and registered as the account's build key under the
 * name `restoria-build-<slug>`. Its value goes from the request straight to Cloudflare: registered as a secret the
 * moment it arrives, never written anywhere.
 */
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { buildTokensCall } from "./builds";
import { cloudflareClient, isLastingRefusal, type CloudflareClient, type HttpFetch } from "./http";
import { createBuildToken } from "./provision-builds";
import { registerSecret } from "./redact";
import type { ExternalCallRecord } from "./types";
import { ui } from "@/lib/ui-text";
import { BUILD_KEY_NAME, buildTemplateKeys } from "../lib/build-key-template";
import { deepLink } from "../lib/deep-links";

/** The request field «Πρώτη δημοσίευση…» sends the pasted key in. */
export const DOCTOR_KEY_FIELD = "doctorBuildKey";

/** Where the Doctor makes the key: his profile's «API Tokens» page (the printed guide's address). */
export const DOCTOR_TOKENS_URL = "https://dash.cloudflare.com/profile/api-tokens";

/** The same page with Cloudflare's form filled in: the name and every permission ticked (RS-AUTO live run 2026-12-10). */
export const DOCTOR_KEY_FORM_URL = deepLink("cf-token-template", { keys: buildTemplateKeys(), name: BUILD_KEY_NAME });

/** A Cloudflare API key: letters, digits, `_` and `-` (40 today; a range, so a longer format still passes). */
const KEY_SHAPE = /^[A-Za-z0-9_-]{30,200}$/;

const KEY_SHAPE_SENTENCE =
  "Αυτό δεν μοιάζει με κλειδί του Cloudflare. Αντιγράψτε ολόκληρο το κλειδί με το κουμπί «Copy» της σελίδας που το έδειξε.";
const KEY_NOT_ACCEPTED =
  "Το Cloudflare δεν δέχεται αυτό το κλειδί (λάθος, διαγραμμένο ή ληγμένο). Ο ιατρός συνδέεται ξανά και φτιάχνετε νέο κλειδί.";
const KEY_OTHER_ACCOUNT =
  "Το κλειδί δεν φτάνει στον λογαριασμό Cloudflare του ιστότοπου ή δεν έχει την άδεια «Account Settings: Read». Φτιάξτε το ξανά με τις άδειες της οδηγίας και, στο «Account Resources», τον λογαριασμό του ιατρού.";
const KEY_NO_WORKERS =
  "Το κλειδί δεν έχει την άδεια «Workers Scripts: Edit» για τον λογαριασμό του ιστότοπου. Φτιάξτε το ξανά με τις άδειες της οδηγίας.";

export function doctorBuildTokenName(slug: string): string {
  return `restoria-build-${slug}`;
}

/** The step's instructions while the site has no build key: what the Owner does with the Doctor, in order. */
export const DOCTOR_KEY_NEEDED =
  "Χρειάζεται το κλειδί κατασκευής του ιατρού. Ο ιατρός συνδέεται στο Cloudflare και ανοίγετε τη σελίδα του βήματος: όλα τα δικαιώματα είναι ήδη επιλεγμένα. Πατήστε «Continue to summary» και «Create Token», επικολλήστε το κλειδί στο «Κλειδί κατασκευής του ιατρού» και πατήστε «Έλεγχος κλειδιού». Αν το φτιάχνει μόνος του: «Εκτύπωση οδηγίας κλειδιού κατασκευής…».";

/**
 * The pasted key from the request record, trimmed and registered as a secret before it is checked (so no refusal can
 * echo it); `undefined` when none was sent; `invalid_request` on the field when it is not shaped like a key.
 */
export function parseDoctorBuildKey(record: Readonly<Record<string, unknown>>): string | undefined {
  const raw = record[DOCTOR_KEY_FIELD];
  if (raw === undefined || raw === null || raw === "") return undefined;
  const key = typeof raw === "string" ? raw.trim() : "";
  registerSecret(key);
  if (!KEY_SHAPE.test(key)) throw new SiteError("invalid_request", 400, ui(KEY_SHAPE_SENTENCE), { field: DOCTOR_KEY_FIELD });
  return key;
}

interface ListedBuildToken {
  readonly uuid: string;
  readonly tokenId: string;
  readonly name: string;
}

function listedBuildTokens(raw: readonly unknown[]): ListedBuildToken[] {
  const tokens: ListedBuildToken[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const { build_token_uuid: uuid, cloudflare_token_id: tokenId, build_token_name: name } = entry;
    if (typeof uuid === "string" && typeof tokenId === "string" && typeof name === "string") tokens.push({ uuid, tokenId, name });
  }
  return tokens;
}

/**
 * The Doctor's build key already registered in the site's account: the one made from `preferredTokenId` (the key
 * `site.json` names), else the last one listed under the site's name; `null` when there is none. GET only.
 */
export async function findDoctorBuildToken(
  cf: CloudflareClient,
  accountId: string,
  slug: string,
  preferredTokenId: string | null,
): Promise<{ uuid: string; tokenId: string } | null> {
  const listed = listedBuildTokens((await cf.get<unknown[] | null>(buildTokensCall(accountId).path)) ?? []);
  const named = listed.filter((token) => token.name === doctorBuildTokenName(slug));
  const found = named.find((token) => token.tokenId === preferredTokenId) ?? named.at(-1) ?? null;
  return found ? { uuid: found.uuid, tokenId: found.tokenId } : null;
}

/** A refusal of the Doctor's key for good (wrong key, missing permission) gets `sentence`; a passing failure stays. */
async function withKeySentence<T>(call: () => Promise<T>, sentence: string): Promise<T> {
  try {
    return await call();
  } catch (err) {
    if (!(err instanceof SiteError)) throw err;
    const status = isRecord(err.details) && typeof err.details.status === "number" ? err.details.status : null;
    const refused = err.code === "provider_auth" || (status !== null && isLastingRefusal(status));
    if (!refused) throw err;
    throw new SiteError("invalid_request", 400, ui(sentence), { field: DOCTOR_KEY_FIELD });
  }
}

/**
 * Check the pasted key with its own calls (GET only): Cloudflare accepts it and it is active, it reaches the site's
 * account and that account's Workers. Answers the key's id (`cloudflare_token_id` of its registration).
 */
export async function checkDoctorKey(
  key: string,
  accountId: string,
  fetch: HttpFetch,
  onCall: (record: ExternalCallRecord) => void,
): Promise<string> {
  registerSecret(key);
  const doctor = cloudflareClient({ token: key, fetch, readOnly: true, onCall });
  const verified = await withKeySentence(() => doctor.get<unknown>("/user/tokens/verify"), KEY_NOT_ACCEPTED);
  const tokenId = isRecord(verified) && verified.status === "active" && typeof verified.id === "string" ? verified.id : null;
  if (tokenId === null) throw new SiteError("invalid_request", 400, ui(KEY_NOT_ACCEPTED), { field: DOCTOR_KEY_FIELD });
  await withKeySentence(() => doctor.get<unknown>(`/accounts/${accountId}`), KEY_OTHER_ACCOUNT);
  await withKeySentence(() => doctor.get<unknown>(`/accounts/${accountId}/workers/scripts`), KEY_NO_WORKERS);
  return tokenId;
}

/** Register the checked key as the account's build key (the Owner's client sends it; its value travels once). */
export async function registerDoctorBuildToken(
  cf: CloudflareClient,
  accountId: string,
  slug: string,
  key: string,
  tokenId: string,
): Promise<string> {
  return createBuildToken(cf, accountId, { name: doctorBuildTokenName(slug), tokenId, tokenValue: key });
}
