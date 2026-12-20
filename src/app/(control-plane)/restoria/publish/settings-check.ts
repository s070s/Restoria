/**
 * «Ρυθμίσεις δημοσίευσης…» → «Αποθήκευση» (plan 35, DESIGN §2 «Local credentials», WP7), and the
 * «Λογαριασμός Cloudflare» choices of «Πρώτη δημοσίευση…».
 *
 * Saving checks the Cloudflare key first, with GET calls only (`GET /user/tokens/verify`, then the accounts it
 * reaches), and stores it only when Cloudflare accepted it, with the time and the number of accounts. An empty key
 * field keeps the stored key, so the operator can change the GitHub names without pasting it again. The answer is
 * `secretsStatus()`: the key never leaves this module, not even masked. The publishing App's and the token broker's
 * fields went with `/admin` (plan 62): a request that still sends them has them ignored, and the save drops them.
 */
import { OWNER_EMAIL } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { coversAllAccounts } from "../lib/key-widening";
import { SiteError } from "../lib/site-error";
import { cloudflareClient, type CloudflareClient, type HttpFetch } from "./http";
import { registerSecret } from "./redact";
import { ui } from "@/lib/ui-text";
import { readSecrets, requireSecrets, secretsStatus, writeSecrets, type PublishSecrets, type SecretsStatus } from "./secrets";

interface SettingsDeps {
  readonly fetch: HttpFetch;
  readonly now?: () => Date;
}

/** What the form sends. `cloudflareApiToken` empty or absent = keep the stored one. */
interface SettingsInput {
  readonly cloudflareApiToken?: string;
  readonly githubOrg: string;
  readonly expectedGithubLogin: string;
}

/** One account the key reaches, as «Λογαριασμός Cloudflare» lists it. */
export interface CloudflareAccountChoice {
  readonly id: string;
  readonly name: string;
}

const MISSING_TOKEN =
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: επικολλήστε το κλειδί Cloudflare (API token), γιατί δεν υπάρχει αποθηκευμένο.";
const INVALID_FORM =
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: χρειάζονται το κλειδί Cloudflare, ο οργανισμός GitHub και ο λογαριασμός GitHub, γραμμένα σωστά.";

/** An optional text field: absent stays absent, anything but a string is refused. */
function optionalText(body: Record<string, unknown>, field: keyof SettingsInput): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new SiteError("invalid_request", 400, INVALID_FORM, { field });
  return value;
}

/** The request body as `SettingsInput`; `invalid_request` naming the field otherwise. */
export function parseSettingsInput(body: unknown): SettingsInput {
  if (!isRecord(body)) throw new SiteError("invalid_request", 400, INVALID_FORM);
  const token = optionalText(body, "cloudflareApiToken");
  // Registered at once, so even a refused key can never reach a message or a log.
  if (token) registerSecret(token);
  return {
    ...(token === undefined ? {} : { cloudflareApiToken: token }),
    githubOrg: optionalText(body, "githubOrg") ?? "",
    expectedGithubLogin: optionalText(body, "expectedGithubLogin") ?? "",
  };
}

/** The stored settings, or `null` when there are none or the file is unreadable (it is then written anew). */
async function storedSecrets(): Promise<PublishSecrets | null> {
  try {
    return await readSecrets();
  } catch {
    return null;
  }
}

/** The key to check: the one typed (whitespace a paste brought dropped), else the stored one. */
function tokenToUse(input: SettingsInput, stored: PublishSecrets | null): string {
  const typed = (input.cloudflareApiToken ?? "").replace(/\s+/g, "");
  if (typed) return typed;
  if (stored) return stored.cloudflareApiToken;
  throw new SiteError("invalid_request", 400, MISSING_TOKEN, { field: "cloudflareApiToken" });
}

/** Inside the settings dialog: what a refused or unanswered check means for the key, and what to do there. */
export const SETTINGS_KEY_SENTENCES = {
  newKeyRefused:
    "Το Cloudflare δεν δέχτηκε το νέο κλειδί, οπότε δεν αποθηκεύτηκε και το προηγούμενο κλειδί μένει σε χρήση. Αντιγράψτε το νέο κλειδί ξανά ολόκληρο από το Cloudflare, επικολλήστε το και πατήστε «Αποθήκευση».",
  newKeyUnanswered:
    "Το Cloudflare δεν απάντησε, οπότε το νέο κλειδί δεν αποθηκεύτηκε και το προηγούμενο μένει σε χρήση. Επικολλήστε το νέο κλειδί ξανά και πατήστε «Αποθήκευση» σε λίγα λεπτά.",
  storedKeyRefused:
    "Το Cloudflare δεν δέχεται πια το αποθηκευμένο κλειδί. Δημιουργήστε νέο κλειδί στο Cloudflare, επικολλήστε το στο πεδίο «Κλειδί Cloudflare» και πατήστε «Αποθήκευση».",
  storedKeyUnanswered:
    "Το Cloudflare δεν απάντησε, οπότε οι ρυθμίσεις δεν αποθηκεύτηκαν. Πατήστε ξανά «Αποθήκευση» σε λίγα λεπτά.",
} as const;

/** A verified key that may not list its accounts: the permission (when known), and that nothing was stored. */
export function settingsPermissionSentence(permission: string | null, typedKey: boolean): string {
  const problem = permission
    ? ui("Το Cloudflare δέχτηκε το κλειδί, αλλά του λείπει η άδεια «{permission}», οπότε οι ρυθμίσεις δεν αποθηκεύτηκαν.", { permission })
    : ui("Το Cloudflare δέχτηκε το κλειδί, αλλά του λείπει μια άδεια, οπότε οι ρυθμίσεις δεν αποθηκεύτηκαν.");
  const remedy = ui("Στο Cloudflare: My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → προσθέστε την → Continue to summary → Update token.");
  const next = typedKey ? ui("Μετά επικολλήστε ξανά το κλειδί και πατήστε «Αποθήκευση».") : ui("Μετά πατήστε ξανά «Αποθήκευση».");
  return `${problem} ${remedy} ${next}`;
}

/** `http.ts`'s refusal, said for this dialog: whether the typed key was dropped, never «open the settings». */
function settingsRefusal(err: unknown, typedKey: boolean): unknown {
  if (!(err instanceof SiteError)) return err;
  // After `verify` a refusal names a missing permission (`http.ts`): the key itself is right.
  if (err.code === "provider_auth" && "permission" in err.details) {
    const permission = typeof err.details.permission === "string" ? err.details.permission : null;
    return new SiteError(err.code, err.status, settingsPermissionSentence(permission, typedKey), err.details);
  }
  if (err.code === "provider_auth") {
    return new SiteError(err.code, err.status, typedKey ? SETTINGS_KEY_SENTENCES.newKeyRefused : SETTINGS_KEY_SENTENCES.storedKeyRefused, err.details);
  }
  if (err.code === "provider_error") {
    return new SiteError(err.code, err.status, typedKey ? SETTINGS_KEY_SENTENCES.newKeyUnanswered : SETTINGS_KEY_SENTENCES.storedKeyUnanswered, err.details);
  }
  return err;
}

/** What the check learns about the key: how many accounts it reaches, whether all, its user's e-mail, its permissions. */
interface KeyFacts {
  readonly accountCount: number;
  readonly allAccounts: boolean | null;
  readonly email: string | null;
  /** The key's permission groups as the API names them; `null` when its record could not be read. */
  readonly permissionGroups: string[] | null;
}

/** The facts of a verified key (GET only); the extra reads are conveniences, so a refusal leaves them `null`. */
async function checkKey(token: string, typedKey: boolean, deps: SettingsDeps): Promise<KeyFacts> {
  const cloudflare = cloudflareClient({ token, fetch: deps.fetch, readOnly: true });
  let verified: { id?: unknown } | null;
  let accountCount: number;
  try {
    verified = await cloudflare.get<{ id?: unknown } | null>("/user/tokens/verify");
    accountCount = (await cloudflare.list<{ id: string }>("/accounts")).length;
  } catch (err) {
    throw settingsRefusal(err, typedKey);
  }
  const tokenId = typeof verified?.id === "string" ? verified.id : null;
  const [policies, email] = await Promise.all([readKeyPolicies(cloudflare, tokenId), keyUserEmail(cloudflare)]);
  const allAccounts = policies ? coversAllAccounts(policies) : null;
  const permissionGroups = policies ? await keyPermissionGroups(cloudflare, policies) : null;
  return { accountCount, allAccounts, email, permissionGroups };
}

/** One policy of a token as `GET /user/tokens/{id}` answers it. */
interface TokenPolicy {
  readonly effect?: unknown;
  readonly resources?: unknown;
  readonly permission_groups?: unknown;
}

/** The key's own policies (`GET /user/tokens/{id}`, needs «API Tokens: Edit»), or `null` when they cannot be read. */
async function readKeyPolicies(cloudflare: CloudflareClient, tokenId: string | null): Promise<TokenPolicy[] | null> {
  if (!tokenId) return null;
  try {
    const token = await cloudflare.get<{ policies?: unknown } | null>(`/user/tokens/${encodeURIComponent(tokenId)}`);
    return Array.isArray(token?.policies) ? (token.policies as TokenPolicy[]) : null;
  } catch {
    return null;
  }
}

/** A permission group as a token's policy names it: by id, usually with its name. */
interface PolicyGroup {
  readonly id?: unknown;
  readonly name?: unknown;
}

/**
 * The names of the groups the key's allowing policies give. A group named only by its id is looked up in
 * `GET /user/tokens/permission_groups`; `null` when one stays unknown (a tick-list would then be wrong).
 */
async function keyPermissionGroups(cloudflare: CloudflareClient, policies: readonly TokenPolicy[]): Promise<string[] | null> {
  const groups = policies
    .filter((policy) => policy.effect === "allow" && Array.isArray(policy.permission_groups))
    .flatMap((policy) => policy.permission_groups as PolicyGroup[]);
  const unnamed = groups.filter((group) => typeof group.name !== "string");
  const namesById = unnamed.length > 0 ? await permissionGroupNames(cloudflare) : new Map<string, string>();
  const names: string[] = [];
  for (const group of groups) {
    const name = typeof group.name === "string" ? group.name : namesById.get(String(group.id));
    if (!name) return null;
    names.push(name);
  }
  return [...new Set(names)].sort();
}

/** Every permission group Cloudflare offers, by id (empty when the list cannot be read). */
async function permissionGroupNames(cloudflare: CloudflareClient): Promise<Map<string, string>> {
  try {
    const groups = await cloudflare.list<PolicyGroup>("/user/tokens/permission_groups");
    const named = groups.filter((group) => typeof group.id === "string" && typeof group.name === "string");
    return new Map(named.map((group) => [group.id as string, group.name as string]));
  } catch {
    return new Map();
  }
}

/** The e-mail of the key's user (`GET /user`, needs «User Details: Read»), or `null`. */
async function keyUserEmail(cloudflare: CloudflareClient): Promise<string | null> {
  try {
    const user = await cloudflare.get<{ email?: unknown } | null>("/user");
    return typeof user?.email === "string" && OWNER_EMAIL.test(user.email) ? user.email : null;
  } catch {
    return null;
  }
}

/**
 * Check the key with Cloudflare (read-only), then store everything with `checkedAt` and `accountCount`. A refused
 * key is `provider_auth`, an unreachable Cloudflare `provider_error`, each saying whether a typed key was dropped;
 * nothing is stored then.
 */
export async function saveAndCheckSettings(input: SettingsInput, deps: SettingsDeps): Promise<SecretsStatus> {
  const stored = await storedSecrets();
  const token = tokenToUse(input, stored);
  const typedKey = Boolean(input.cloudflareApiToken?.trim());
  const { accountCount, allAccounts, email, permissionGroups } = await checkKey(token, typedKey, deps);
  await writeSecrets({
    cloudflareApiToken: token,
    githubOrg: input.githubOrg,
    expectedGithubLogin: input.expectedGithubLogin,
    checkedAt: (deps.now ?? (() => new Date()))().toISOString(),
    accountCount,
    ...(allAccounts === null ? {} : { allAccounts }),
    ...(email ? { cloudflareEmail: email } : {}),
    ...(permissionGroups ? { keyPermissionGroups: permissionGroups } : {}),
  });
  return await secretsStatus();
}

/** The Cloudflare accounts the stored key reaches, by name (read-only); `not_configured` without settings. */
export async function listCloudflareAccounts(deps: SettingsDeps): Promise<CloudflareAccountChoice[]> {
  const secrets = await requireSecrets();
  const cloudflare = cloudflareClient({ token: secrets.cloudflareApiToken, fetch: deps.fetch, readOnly: true });
  const accounts = await cloudflare.list<{ id?: unknown; name?: unknown }>("/accounts");
  return accounts
    .filter((account): account is { id: string; name?: unknown } => typeof account.id === "string")
    .map((account) => ({ id: account.id, name: typeof account.name === "string" && account.name ? account.name : account.id }))
    .sort((left, right) => left.name.localeCompare(right.name, "el"));
}
