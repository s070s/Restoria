/**
 * The HTTP clients of the publishing pipeline (plan 35, DESIGN §2, WP1): every Cloudflare and GitHub call goes
 * through `cloudflareClient` or `githubClient`, never through `fetch` directly, so that
 *
 * - `fetch` is injected (`HttpFetch`): tests pass a fake, and nothing here has a hidden default other than
 *   the caller passing the global `fetch` on purpose;
 * - the token is only ever in the `Authorization` header, never in a path, an error or a record;
 * - a refusal is a `SiteError` (`publishError`): 401/403 (and Cloudflare's authentication codes) ⇒
 *   `provider_auth` with a sentence naming that provider only (a GitHub rate limit is not one; Cloudflare refuses a
 *   key outright only at `/user/tokens/verify`: elsewhere the same refusals mean a valid key that lacks a permission
 *   or the account, and it is told which permission, not to save it again — plan 62, item 12), anything else
 *   that is not a success ⇒ `provider_error` (also a call that fails while its answer is read), with the
 *   provider's own messages redacted in `details`. Its sentence says a retry will not help for a 4xx that will
 *   repeat, and to try again for no answer, a 5xx, 408 or 429 (a dry run's says nothing changed);
 * - a list is read whole (every page) and checked with `assertListComplete` before anyone decides an entry is
 *   absent (list-then-create stays idempotent);
 * - `readOnly: true` refuses every non-GET call before it is sent (a dry run cannot change anything);
 * - every call is reported to `onCall` (method, path, status, duration — never a body), which an operation wires
 *   to the audit log (`auditCalls` of `audit.ts`).
 */
import { assertListComplete, type CloudflareApiEnvelope, type CloudflareResultInfo } from "../provisioning/types";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { GH_LOGIN } from "../lib/technician-commands";
import { publishError } from "./errors";
import { redact, registerSecret } from "./redact";
import type { ExternalCallRecord } from "./types";
import { ui } from "@/lib/ui-text";

/** The `fetch` both clients call (the global `fetch`, or a test's fake). */
export type HttpFetch = (url: string, init: RequestInit) => Promise<Response>;

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";
export const GITHUB_API_BASE = "https://api.github.com";

/** How long one call may take before it counts as no answer. */
export const REQUEST_TIMEOUT_MS = 30_000;
/** Pages read at most for one list; more means something is wrong (a loop), not a big account. */
const MAX_LIST_PAGES = 50;
const CLOUDFLARE_PAGE_SIZE = 50;
const GITHUB_PAGE_SIZE = 100;
/** Cloudflare's codes for a request without a usable key at all (a missing or malformed header), anywhere. */
const CLOUDFLARE_MALFORMED_KEY_CODES = new Set([9103, 9106]);
/**
 * Cloudflare's refusal codes besides HTTP 401/403: «Invalid access token» (9109), «Authentication error» (10000) and
 * «Unable to authenticate request» (10001). Outside the verify call a verified key gets them when it lacks a permission.
 */
const CLOUDFLARE_REFUSAL_CODES = new Set([9103, 9106, 9109, 10000, 10001]);
/** The call that checks the key itself: a refusal there always means the key is wrong. */
const CLOUDFLARE_VERIFY_PATH = "/user/tokens/verify";
/** The user's own API tokens (the deploy keys), but not the verify call. */
const USER_TOKENS_PATH = /^\/user\/tokens(?!\/verify)(\/|$|\?)/;
const USER_TOKENS_PERMISSION = "API Tokens: Edit";
/** An account's Turnstile widgets (plan 45, B-09: «Κλειδί Brevo…» creates the newsletter's). */
const TURNSTILE_WIDGETS_PATH = /\/challenges\/widgets(\/|$|\?)/;
/** The permission (DESIGN §4 and §7) a Cloudflare call needs, by its path; the first match wins. */
const CLOUDFLARE_PERMISSIONS: ReadonlyArray<readonly [RegExp, string]> = [
  // The sites' deploy keys are the key's user's own tokens (P3): user permissions, not account ones.
  [USER_TOKENS_PATH, USER_TOKENS_PERMISSION],
  [/^\/user(\?|$)/, "User Details: Read"],
  // RS-AUTO 05-b: the Owner's own memberships (listing and accepting an invitation) are a user permission.
  [/^\/memberships(\/|$|\?)/, "Memberships: Edit"],
  [/\/builds\//, "Workers Builds Configuration: Edit"],
  // Plan 62 (item 17): «Σύνδεση τομέα…» switches on the zone's Always Use HTTPS.
  [/^\/zones\/[^/]+\/settings(\/|$|\?)/, "Zone Settings: Edit"],
  [/^\/zones\/[^/]+\/workers\/routes(\/|$|\?)/, "Workers Routes: Edit"],
  [/\/members(\/|$|\?)/, "Account Settings: Edit"],
  [/\/roles(\/|$|\?)/, "Account Settings: Read"],
  // Plan 45 (C1): the www → domain redirect rule of «Σύνδεση τομέα…».
  [/^\/zones\/[^/]+\/rulesets(\/|$|\?)/, "Single Redirect: Edit"],
  // Plan 53 (OPS-012): «Σύνδεση τομέα…» lists and adds the zone (D1) and reads its DNS records.
  [/^\/zones\/[^/]+\/dns_records(\/|$|\?)/, "DNS: Edit"],
  [/^\/zones(\?|$)/, "Zone: Edit"],
  [/\/workers\//, "Workers Scripts: Edit"],
  [TURNSTILE_WIDGETS_PATH, "Turnstile: Edit"],
  [/^\/accounts\/[^/?]+(\?|$)/, "Account Settings: Read"],
  // «Αποθήκευση» of «Ρυθμίσεις δημοσίευσης…» lists the accounts the key reaches.
  [/^\/accounts(\?|$)/, "Account Settings: Read"],
];

/** `provider_auth` sentences that name the one provider that refused (the shared one names both). */
export const CLOUDFLARE_AUTH_SENTENCE =
  "Το Cloudflare δεν δέχτηκε το κλειδί του επεξεργαστή. Ελέγξτε το κλειδί Cloudflare στις «Ρυθμίσεις δημοσίευσης…» και αποθηκεύστε το ξανά.";
/**
 * A key Cloudflare accepts but that may not do this step: saving the same key again cannot help, adding the
 * permission (or the account) to it in Cloudflare does — and editing a key there keeps its value.
 */
export function cloudflarePermissionSentence(permission: string | null): string {
  const problem = permission
    ? ui("Το κλειδί Cloudflare του επεξεργαστή δεν έχει την άδεια «{permission}» που χρειάζεται αυτό το βήμα ή δεν καλύπτει τον λογαριασμό Cloudflare αυτού του ιστότοπου.", { permission })
    : ui("Το κλειδί Cloudflare του επεξεργαστή δεν έχει την άδεια που χρειάζεται αυτό το βήμα ή δεν καλύπτει τον λογαριασμό Cloudflare αυτού του ιστότοπου.");
  const remedy = ui("Προσθέστε την άδεια ή τον λογαριασμό στο κλειδί στο Cloudflare (My Profile → API Tokens) και δοκιμάστε ξανά· δεν χρειάζεται να το αποθηκεύσετε ξανά στον επεξεργαστή.");
  return `${problem} ${remedy}`;
}
/** A key that may not manage its user's API tokens: the two user permissions the deploy keys need, and where. */
const USER_TOKENS_PERMISSION_SENTENCE =
  "Το κλειδί Cloudflare του επεξεργαστή δεν μπορεί να φτιάξει το κλειδί κατασκευής του ιστότοπου: χρειάζεται τις άδειες χρήστη «API Tokens: Edit» και «User Details: Read». Στο Cloudflare ανοίξτε My Profile → API Tokens → restoria-control-plane → Edit, προσθέστε «User» → «API Tokens» → «Edit» και «User» → «User Details» → «Read», πατήστε Continue → Update και δοκιμάστε ξανά· δεν χρειάζεται να το αποθηκεύσετε ξανά στον επεξεργαστή.";
export const GITHUB_AUTH_SENTENCE =
  "Το GitHub δεν δέχτηκε τα στοιχεία πρόσβασης του επεξεργαστή. Ζητήστε από τον τεχνικό σας να συνδέσει ξανά αυτόν τον υπολογιστή στο GitHub με τον λογαριασμό των «Ρυθμίσεων δημοσίευσης…».";

const PROVIDER_NAMES: Readonly<Record<ExternalCallRecord["provider"], string>> = {
  cloudflare: "Το Cloudflare",
  github: "Το GitHub",
};

/**
 * A failure that may pass (no answer, 5xx, 408, 429, a rate limit): try again. Only a run that can change
 * something (not a dry run or a status check, `readOnly`) has finished steps to keep and resumes from.
 */
export function providerUnavailableSentence(provider: ExternalCallRecord["provider"], readOnly: boolean): string {
  const next = readOnly
    ? ui("Δεν άλλαξε τίποτα· δοκιμάστε ξανά σε λίγο.")
    : ui("Τα βήματα που ολοκληρώθηκαν κρατιούνται· δοκιμάστε ξανά σε λίγο και η ενέργεια θα συνεχίσει από εκεί που σταμάτησε.");
  return ui("{provider} απάντησε με σφάλμα ή δεν απάντησε. {next}", { provider: ui(PROVIDER_NAMES[provider]), next });
}

/** A refusal that will repeat (a 4xx that is not about the key or a rate limit): retrying cannot help. */
export function providerRefusedSentence(provider: ExternalCallRecord["provider"]): string {
  return ui("{provider} αρνήθηκε το αίτημα, οπότε μια νέα προσπάθεια δεν θα βοηθήσει. Ο λόγος φαίνεται στις λεπτομέρειες του σφάλματος, και το «Αρχείο ενεργειών…» δείχνει σε ποιο βήμα σταμάτησε.", { provider: ui(PROVIDER_NAMES[provider]) });
}

/** A 4xx that is not a timeout (408) or a rate limit (429): the same request gets the same answer. */
export function isLastingRefusal(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** `provider_error` with the sentence that fits: refused for good (`lasting`), or worth another try. */
function providerError(
  provider: ExternalCallRecord["provider"],
  details: Readonly<Record<string, unknown>>,
  readOnly: boolean | undefined,
  lasting: boolean,
): SiteError {
  const sentence = lasting ? providerRefusedSentence(provider) : providerUnavailableSentence(provider, readOnly === true);
  return publishError("provider_error", details, sentence);
}

interface ClientOptions {
  readonly token: string;
  readonly fetch: HttpFetch;
  /** Refuse every non-GET call without sending it (dry runs). */
  readonly readOnly?: boolean;
  /** Told about every call, answered or not. */
  readonly onCall?: (record: ExternalCallRecord) => void;
}

export interface CloudflareClient {
  /** `GET` one resource; `provider_*` on any failure. */
  get<T>(path: string): Promise<T>;
  /** `GET` one resource, or `null` when Cloudflare answers 404. */
  getOrNull<T>(path: string): Promise<T | null>;
  /** `GET` a value Cloudflare answers as it is stored, not in an envelope (a KV value): its text, `null` on 404. */
  getText(path: string): Promise<string | null>;
  /** Every entry of a list endpoint, all pages (page- or cursor-paginated), checked complete. */
  list<T>(path: string): Promise<T[]>;
  /** A writing call; `result` of the envelope. */
  send<T>(method: Exclude<HttpMethod, "GET">, path: string, body?: unknown): Promise<T>;
}

export interface GithubClient {
  get<T>(path: string): Promise<T>;
  getOrNull<T>(path: string): Promise<T | null>;
  /** Every entry of a list endpoint, following `Link: rel="next"`; `itemsKey` names the array of a wrapped
   *  answer (`{total_count, repositories: […]}` ⇒ `"repositories"`). */
  list<T>(path: string, itemsKey?: string): Promise<T[]>;
  /** A writing call; the parsed body (`null` for 204). */
  send<T>(method: Exclude<HttpMethod, "GET">, path: string, body?: unknown): Promise<T>;
}

interface RawAnswer {
  readonly status: number;
  readonly body: unknown;
  /** The body exactly as it came. */
  readonly text: string;
  readonly headers: Headers;
}

type Provider = ExternalCallRecord["provider"];

/**
 * Whether an answer means "not there (yet)" to the read that asked: passed only by the reads that expect a 404
 * (`getOrNull`, Cloudflare's `getText`), so a 404 that fails the operation is never logged as absent (UXF2-B5-E).
 */
type AbsenceTest = (answer: RawAnswer) => boolean;

/** A path relative to the API base: must start with `/`, may carry a query, never a host. */
function checkPath(path: string): void {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error(`http: "${path}" is not an API path`);
}

function withQuery(path: string, params: Record<string, string | number>): string {
  const [base, query = ""] = path.split("?", 2);
  const search = new URLSearchParams(query);
  for (const [key, value] of Object.entries(params)) search.set(key, String(value));
  return `${base}?${search.toString()}`;
}

/** One call: headers, timeout, `onCall`, the body parsed (JSON when it is JSON, else the text). */
async function call(
  provider: Provider,
  options: ClientOptions,
  headers: Record<string, string>,
  method: HttpMethod,
  url: string,
  path: string,
  body?: unknown,
  isAbsence?: AbsenceTest,
): Promise<RawAnswer> {
  if (options.readOnly && method !== "GET") {
    throw new Error(`http: ${method} ${path} refused — this ${provider} client is read-only (a dry run)`);
  }
  const init: RequestInit = {
    method,
    headers: body === undefined ? headers : { ...headers, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: "error",
  };
  const started = Date.now();
  // `absent`: a read that expected a 404 got one (how a plan learns something is not there yet): still not `ok`,
  // but not a failure to show.
  const report = (status: number, ok: boolean, absent = false) => {
    try {
      options.onCall?.({ provider, method, path: redact(path), status, ok, ...(absent ? { absent } : {}), durationMs: Date.now() - started });
    } catch (err) {
      // The provider has already acted: its true answer must reach the operation (which then stays resumable),
      // so a record that could not be written (a full disk, a locked file) is logged, never thrown in its place.
      const reason = err instanceof Error ? err.message : String(err);
      console.error(redact(`publish: the record of ${provider} ${method} ${path} (${status}) was not written: ${reason}`));
    }
  };
  let response: Response;
  try {
    response = await options.fetch(url, init);
  } catch (err) {
    report(0, false);
    const reason = err instanceof Error ? err.message : String(err);
    throw providerError(provider, { provider, method, path, reason }, options.readOnly, false);
  }
  let text: string;
  try {
    // The timeout still runs while the body streams, and a connection can drop mid-body.
    text = await response.text();
  } catch (err) {
    report(response.status, false);
    const reason = err instanceof Error ? err.message : String(err);
    throw providerError(provider, { provider, method, path, status: response.status, reason }, options.readOnly, false);
  }
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // not JSON: kept as text
  }
  const answer: RawAnswer = { status: response.status, body: parsed, text, headers: response.headers };
  report(answer.status, response.ok, !response.ok && isAbsence?.(answer) === true);
  return answer;
}

/** A Cloudflare read's 404 that is not a key refusal: what `getOrNull` and `getText` answer as `null`. */
function isCloudflareAbsence(path: string): AbsenceTest {
  return (answer) => answer.status === 404 && cloudflareKeyRefusal(answer, path) === null;
}

/** A GitHub read's 404: what `getOrNull` answers as `null`. */
const isGithubAbsence: AbsenceTest = (answer) => answer.status === 404;

// ---------------------------------------------------------------------------------------------------------
// Cloudflare

function cloudflareMessages(body: unknown): string[] {
  if (!isRecord(body) || !Array.isArray(body.errors)) return [];
  return body.errors.map((error) => (isRecord(error) ? `${String(error.code)}: ${String(error.message)}` : String(error)));
}

function cloudflareErrorCodes(body: unknown): number[] {
  if (!isRecord(body) || !Array.isArray(body.errors)) return [];
  return body.errors.map((error) => (isRecord(error) ? Number(error.code) : Number.NaN));
}

/**
 * How Cloudflare refused the key, if it did: `"invalid_key"` (any refusal of the verify call, or a request without a
 * usable key), `"not_allowed"` (401, 403 or a refusal code anywhere else: «Αποθήκευση» and the operations verify the
 * key first, so there it is a missing permission or account — plan 62, item 12), or `null` when the refusal is not
 * about the key.
 */
function cloudflareKeyRefusal(answer: RawAnswer, path: string): "invalid_key" | "not_allowed" | null {
  const codes = cloudflareErrorCodes(answer.body);
  const refused = answer.status === 401 || answer.status === 403 || codes.some((code) => CLOUDFLARE_REFUSAL_CODES.has(code));
  if (!refused) return null;
  if (path.startsWith(CLOUDFLARE_VERIFY_PATH)) return "invalid_key";
  if (codes.some((code) => CLOUDFLARE_MALFORMED_KEY_CODES.has(code))) return "invalid_key";
  return "not_allowed";
}

/**
 * Every permission name a refusal may give.
 * Test seam: `key-permissions.test.ts` holds them to `REQUIRED_KEY_PERMISSIONS`; the table itself is private.
 */
export function cloudflarePermissionNames(): string[] {
  return [...new Set(CLOUDFLARE_PERMISSIONS.map(([, permission]) => permission))];
}

/** The permission a call to `path` needs, or `null` when the path is not one the editor knows. */
function cloudflarePermissionFor(path: string): string | null {
  const match = CLOUDFLARE_PERMISSIONS.find(([pattern]) => pattern.test(path));
  return match ? match[1] : null;
}

/** The whole seconds a `retry-after` header asks to wait (a 429's «slow down»), or `undefined` when it has none we can read. */
function retryAfterSeconds(headers: Headers): number | undefined {
  const text = headers.get("retry-after");
  if (text === null || !/^\d+$/.test(text.trim())) return undefined;
  return Number(text.trim());
}

/** What a failed answer adds to the error's details when the provider asked the caller to wait (`retryAfterSeconds`). */
function retryAfterDetails(answer: RawAnswer): { retryAfterSeconds?: number } {
  const seconds = answer.status === 429 ? retryAfterSeconds(answer.headers) : undefined;
  return seconds === undefined ? {} : { retryAfterSeconds: seconds };
}

/** The envelope of a successful answer, else the refusal. */
function cloudflareEnvelope<T>(answer: RawAnswer, method: HttpMethod, path: string, readOnly?: boolean): CloudflareApiEnvelope<T> {
  const body = answer.body;
  const envelope = isRecord(body) && typeof body.success === "boolean" ? (body as unknown as CloudflareApiEnvelope<T>) : null;
  if (answer.status >= 200 && answer.status < 300 && envelope?.success) return envelope;
  const details = { provider: "cloudflare", method, path, status: answer.status, messages: cloudflareMessages(body), ...retryAfterDetails(answer) };
  const keyRefusal = cloudflareKeyRefusal(answer, path);
  if (keyRefusal === "invalid_key") throw publishError("provider_auth", details, CLOUDFLARE_AUTH_SENTENCE);
  if (keyRefusal === "not_allowed") {
    const permission = cloudflarePermissionFor(path);
    const sentence = permission === USER_TOKENS_PERMISSION ? USER_TOKENS_PERMISSION_SENTENCE : cloudflarePermissionSentence(permission);
    throw publishError("provider_auth", { ...details, permission }, sentence);
  }
  throw providerError("cloudflare", details, readOnly, isLastingRefusal(answer.status));
}

/**
 * A Turnstile widget's secret (in the answer to a create, or to a read of one widget) is a secret from the moment it
 * arrives, before any code reads it, so no log, audit line or error can quote it.
 */
function registerWidgetSecret(path: string, result: unknown): void {
  if (!TURNSTILE_WIDGETS_PATH.test(path)) return;
  if (isRecord(result) && typeof result.secret === "string") registerSecret(result.secret);
}

/** A token Cloudflare just created or rolled is a secret from the moment it arrives (DESIGN §2 P3). */
function registerCreatedToken(path: string, result: unknown): void {
  if (!/\/tokens(\/|$|\?)/.test(path)) return;
  if (typeof result === "string") registerSecret(result);
  if (isRecord(result) && typeof result.value === "string") registerSecret(result.value);
}

export function cloudflareClient(options: ClientOptions): CloudflareClient {
  registerSecret(options.token);
  const headers = { Authorization: `Bearer ${options.token}`, Accept: "application/json" };
  const raw = (method: HttpMethod, path: string, body?: unknown, isAbsence?: AbsenceTest): Promise<RawAnswer> => {
    checkPath(path);
    return call("cloudflare", options, headers, method, `${CLOUDFLARE_API_BASE}${path}`, path, body, isAbsence);
  };
  const request = async <T>(method: HttpMethod, path: string, body?: unknown, isAbsence?: AbsenceTest): Promise<CloudflareApiEnvelope<T>> => {
    const envelope = cloudflareEnvelope<T>(await raw(method, path, body, isAbsence), method, path, options.readOnly);
    registerWidgetSecret(path, envelope.result);
    return envelope;
  };

  return {
    async get<T>(path: string): Promise<T> {
      return (await request<T>("GET", path)).result as T;
    },
    async getOrNull<T>(path: string): Promise<T | null> {
      try {
        return (await request<T>("GET", path, undefined, isCloudflareAbsence(path))).result as T;
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },
    async getText(path: string): Promise<string | null> {
      const isAbsence = isCloudflareAbsence(path);
      const answer = await raw("GET", path, undefined, isAbsence);
      if (answer.status >= 200 && answer.status < 300) return answer.text;
      if (isAbsence(answer)) return null;
      // Any other answer is a refusal in an envelope: read as one, so it is `provider_auth`/`provider_error`.
      cloudflareEnvelope<never>(answer, "GET", path, options.readOnly);
      throw providerError("cloudflare", { provider: "cloudflare", method: "GET", path, status: answer.status }, options.readOnly, false);
    },
    async list<T>(path: string): Promise<T[]> {
      const items: T[] = [];
      let info: CloudflareResultInfo & { cursor?: string } = {};
      let cursor: string | undefined;
      for (let page = 1; page <= MAX_LIST_PAGES; page++) {
        const params: Record<string, string | number> = cursor ? { cursor, per_page: CLOUDFLARE_PAGE_SIZE } : { page, per_page: CLOUDFLARE_PAGE_SIZE };
        const envelope = await request<T[]>("GET", withQuery(path, params));
        // A missing or non-list result is not "nothing there": deciding an entry is absent needs a real list.
        if (!Array.isArray(envelope.result)) {
          throw providerError("cloudflare", { provider: "cloudflare", path, reason: "not a list" }, options.readOnly, false);
        }
        const result = envelope.result;
        items.push(...result);
        info = (envelope.result_info ?? {}) as typeof info;
        cursor = typeof info.cursor === "string" && info.cursor ? info.cursor : undefined;
        if (!hasMoreCloudflarePages(info, page, items.length, result.length, cursor)) {
          return completeList("cloudflare", `GET ${path}`, items, info.total_count, options.readOnly);
        }
      }
      const reason = `more than ${MAX_LIST_PAGES} pages`;
      throw providerError("cloudflare", { provider: "cloudflare", path, reason }, options.readOnly, false);
    },
    async send<T>(method: Exclude<HttpMethod, "GET">, path: string, body?: unknown): Promise<T> {
      const result = (await request<T>(method, path, body)).result as T;
      registerCreatedToken(path, result);
      return result;
    },
  };
}

function hasMoreCloudflarePages(
  info: CloudflareResultInfo,
  page: number,
  received: number,
  pageLength: number,
  cursor: string | undefined,
): boolean {
  if (pageLength === 0) return false;
  if (cursor) return true;
  if (typeof info.total_pages === "number") return page < info.total_pages;
  if (typeof info.total_count === "number") return received < info.total_count;
  return false;
}

/** `assertListComplete`, as a `provider_error` instead of a bare `Error`. */
function completeList<T>(provider: Provider, label: string, items: T[], expectedTotal: number | undefined, readOnly?: boolean): T[] {
  try {
    assertListComplete(label, items.length, expectedTotal);
  } catch (err) {
    throw providerError(provider, { provider, reason: err instanceof Error ? err.message : String(err) }, readOnly, false);
  }
  return items;
}

/** A plain 404 refusal; a key refusal Cloudflare happens to send with 404 is still `provider_auth`, never "absent". */
function isNotFound(err: unknown): boolean {
  return err instanceof SiteError && err.code === "provider_error" && err.details.status === 404;
}

// ---------------------------------------------------------------------------------------------------------
// GitHub

/** The `rel="next"` URL of a `Link` header, when it stays on the GitHub API (the token is never sent elsewhere). */
function nextLink(headers: Headers, readOnly?: boolean): string | null {
  const link = headers.get("link");
  const match = link ? /<([^>]+)>;\s*rel="next"/.exec(link) : null;
  if (!match) return null;
  if (!match[1].startsWith(`${GITHUB_API_BASE}/`)) {
    throw providerError("github", { provider: "github", reason: "a next page outside the GitHub API" }, readOnly, false);
  }
  return match[1];
}

function githubAnswer<T>(answer: RawAnswer, method: HttpMethod, path: string, readOnly?: boolean): T {
  if (answer.status >= 200 && answer.status < 300) return answer.body as T;
  const message = isRecord(answer.body) && typeof answer.body.message === "string" ? answer.body.message : "";
  const details = { provider: "github", method, path, status: answer.status, messages: message ? [message] : [], ...retryAfterDetails(answer) };
  // A 403 from a rate limit is not a refused token: the primary limit empties x-ratelimit-remaining, a secondary
  // one sends retry-after or says so in its message.
  const rateLimited =
    answer.headers.get("x-ratelimit-remaining") === "0" || answer.headers.has("retry-after") || /rate limit/i.test(message);
  const auth = answer.status === 401 || (answer.status === 403 && !rateLimited);
  if (auth) throw publishError("provider_auth", { ...details, technician: GH_LOGIN }, GITHUB_AUTH_SENTENCE);
  throw providerError("github", details, readOnly, !rateLimited && isLastingRefusal(answer.status));
}

export function githubClient(options: ClientOptions): GithubClient {
  registerSecret(options.token);
  const headers = {
    Authorization: `Bearer ${options.token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "restoria-editor",
  };
  const raw = async (method: HttpMethod, path: string, body?: unknown, isAbsence?: AbsenceTest): Promise<RawAnswer> => {
    checkPath(path);
    return call("github", options, headers, method, `${GITHUB_API_BASE}${path}`, path, body, isAbsence);
  };

  return {
    async get<T>(path: string): Promise<T> {
      return githubAnswer<T>(await raw("GET", path), "GET", path, options.readOnly);
    },
    async getOrNull<T>(path: string): Promise<T | null> {
      const answer = await raw("GET", path, undefined, isGithubAbsence);
      return isGithubAbsence(answer) ? null : githubAnswer<T>(answer, "GET", path, options.readOnly);
    },
    async list<T>(path: string, itemsKey?: string): Promise<T[]> {
      const items: T[] = [];
      let total: number | undefined;
      let pagePath: string | null = withQuery(path, { per_page: GITHUB_PAGE_SIZE });
      for (let page = 1; page <= MAX_LIST_PAGES && pagePath; page++) {
        const answer = await raw("GET", pagePath);
        const body = githubAnswer<unknown>(answer, "GET", pagePath, options.readOnly);
        const wrapped = itemsKey && isRecord(body) ? body[itemsKey] : body;
        if (!Array.isArray(wrapped)) throw providerError("github", { provider: "github", path, reason: "not a list" }, options.readOnly, false);
        items.push(...(wrapped as T[]));
        if (itemsKey && isRecord(body) && typeof body.total_count === "number") total = body.total_count;
        const next = nextLink(answer.headers, options.readOnly);
        pagePath = next ? next.slice(GITHUB_API_BASE.length) : null;
      }
      if (pagePath) {
        const reason = `more than ${MAX_LIST_PAGES} pages`;
        throw providerError("github", { provider: "github", path, reason }, options.readOnly, false);
      }
      return completeList("github", `GET ${path}`, items, total, options.readOnly);
    },
    async send<T>(method: Exclude<HttpMethod, "GET">, path: string, body?: unknown): Promise<T> {
      return githubAnswer<T>(await raw(method, path, body), method, path, options.readOnly);
    },
  };
}
