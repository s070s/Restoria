/**
 * «Κλειδί Brevo…» (plan 39 task 3): whether the site's Worker has its `BREVO_API_KEY` secret, and writing it
 * there, so the newsletter route can call Brevo. The key goes straight from the dialog to the site's own
 * Cloudflare account (`site.json` `deploy.cloudflare`): it is registered as a secret the moment it arrives (no
 * log, audit line or error may quote it), it is never written to disk here, and it never comes back. Before that,
 * Brevo's own API is asked once whether it accepts the key (`assertBrevoAcceptsKey`, UXF-25): the only other place it goes.
 *
 * «Μόνο έλεγχος Turnstile» (RS-TURNSTILE-NO-BREVO, `saveTurnstileOnly`) is the same Turnstile set-up alone, for a
 * site with a contact form and no newsletter: same widget code, same Worker secret, same site key in the document,
 * no Brevo key.
 *
 * Before the key, the save sets up the newsletter's Turnstile check (plan 45, B-09; `turnstile-widget.ts`): the
 * widget in the same account, its secret as the Worker secret `TURNSTILE_SECRET_KEY`, and its public site key in
 * the site's document (`integrations.turnstile.siteKey`), which the next «Δημοσίευση» takes to the form. When any
 * of that fails, the Brevo key is not written, so the newsletter never runs with only the per-IP limit in front of
 * the client's Brevo account. The site's domain is needed for it (a widget is bound to a hostname).
 *
 * Only for a site whose first publish finished (`requireProvisioned`, the same rule as rollback and offline: an
 * attached site needs the settings' key to reach its account). There is no plan to confirm; every Cloudflare call
 * is audited («Αρχείο ενεργειών…»), plus one line for each thing saved.
 */
import {
  BREVO_KEY_SECRET_NAME,
  BREVO_KEY_IP_BLOCKED,
  BREVO_KEY_NO_DOMAIN,
  BREVO_KEY_PROVIDER_ERROR,
  BREVO_KEY_REJECTED,
  BREVO_KEY_UNREACHABLE,
  TURNSTILE_ONLY_NO_DOMAIN,
  TURNSTILE_ONLY_WITH_KEY,
  brevoKeyProblem,
} from "../lib/brevo-key-copy";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { assertWritableSite, readSite, readSiteDeploy, saveSiteContent } from "../lib/sites";
import { turnstileNeededHosts } from "../lib/turnstile-hosts";
import { appendAudit, auditCalls } from "./audit";
import { auditAction } from "./audit-actions";
import { publishError } from "./errors";
import { cloudflareClient, type CloudflareClient, type HttpFetch } from "./http";
import { requireProvisioned, type OperationDeps, type ProvisionedSite } from "./operation-base";
import { registerSecret } from "./redact";
import { requireSecrets } from "./secrets";
import { ensureNewsletterTurnstile, TURNSTILE_ONLY_NO_SECRET_SENTENCE, TURNSTILE_SECRET_NAME, type NewsletterTurnstile } from "./turnstile-widget";
import { putWorkerSecret, workerSecretNames } from "./workers-api";

/** What both answers say: whether the site's Worker has a Brevo key now, and whether its Turnstile check is ready. */
interface BrevoKeyStatus {
  readonly set: boolean;
  /** The Worker has `TURNSTILE_SECRET_KEY` and the site's document has the widget's site key. */
  readonly turnstile: boolean;
}

/** The save's answer: also whether the site key just went into the document, so a publish must take it online. */
interface BrevoKeySaved extends BrevoKeyStatus {
  readonly publishNeeded: boolean;
}

const AUDIT_OPERATION = "brevo_key";

/** Brevo's own API: the one host the pasted key is ever sent to, over HTTPS (UXF-25). */
const BREVO_ACCOUNT_URL = "https://api.brevo.com/v3/account";
const BREVO_CHECK_TIMEOUT_MS = 15_000;
const HTTP_UNAUTHORIZED = 401;

/** Brevo's 401 for a blocked caller says «unrecognised IP address» (its «Authorised IPs» list); a wrong key does not. */
const BREVO_IP_BLOCKED_PATTERN = /\bIP\b/i;

/** The `message` of a 401 answer, to tell a blocked address from a wrong key; `""` when the body is not that. Never forwarded. */
async function unauthorizedMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    return isRecord(body) && typeof body.message === "string" ? body.message : "";
  } catch {
    return "";
  }
}

/** Closes an answer's body unread (it holds the account's details, which nothing here needs), so the connection is freed. */
async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Already closed: nothing to free.
  }
}

/**
 * Whether Brevo accepts `key` (`GET /v3/account`, which only reads the account), in three kinds of refusal: a 401 means
 * the key is wrong or cut short (`invalid_request` on the `key` field, so the dialog names it at the box), unless Brevo
 * says its address list blocks this computer (`provider_error`, the key may be right); no answer at all is
 * `BREVO_KEY_UNREACHABLE` and an error answer (5xx, 429, any other status) `BREVO_KEY_PROVIDER_ERROR` (both
 * `provider_error`: it could not be checked). Nothing of the key, the request or Brevo's answer (the account's email,
 * its words) goes into any refusal, whatever the network error says. A redirect is refused, so the header never
 * follows to another host.
 */
export async function assertBrevoAcceptsKey(key: string, fetchBrevo: HttpFetch): Promise<void> {
  registerSecret(key);
  let response: Response;
  try {
    response = await fetchBrevo(BREVO_ACCOUNT_URL, {
      method: "GET",
      headers: { "api-key": key, accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(BREVO_CHECK_TIMEOUT_MS),
    });
  } catch {
    throw publishError("provider_error", { provider: "brevo", reason: "unreachable" }, BREVO_KEY_UNREACHABLE);
  }
  const status = response.status;
  if (status === HTTP_UNAUTHORIZED) {
    const blocked = BREVO_IP_BLOCKED_PATTERN.test(await unauthorizedMessage(response));
    if (blocked) throw publishError("provider_error", { provider: "brevo", reason: "ip_blocked" }, BREVO_KEY_IP_BLOCKED);
    throw new SiteError("invalid_request", 400, BREVO_KEY_REJECTED, { field: "key" });
  }
  await discardBody(response);
  if (status < 200 || status >= 300) throw publishError("provider_error", { provider: "brevo", status }, BREVO_KEY_PROVIDER_ERROR);
}

/** The site's Worker and a Cloudflare client for it, every call written to the site's audit log. */
async function siteWorker(slug: string, deps: Pick<OperationDeps, "fetch">, readOnly: boolean): Promise<{ site: ProvisionedSite; cf: CloudflareClient }> {
  const site = requireProvisioned(slug);
  const secrets = await requireSecrets();
  const cf = cloudflareClient({ token: secrets.cloudflareApiToken, fetch: deps.fetch, readOnly, onCall: auditCalls(slug, AUDIT_OPERATION) });
  return { site, cf };
}

/** Whether the Worker has `BREVO_API_KEY` and the Turnstile check (names only; Cloudflare never returns a value). GET only. */
export async function readBrevoKeyStatus(slug: string, deps: Pick<OperationDeps, "fetch">): Promise<BrevoKeyStatus> {
  const { site, cf } = await siteWorker(slug, deps, true);
  const names = await workerSecretNames(cf, site.accountId, site.workerName);
  const siteKey = readSite(slug).content.integrations.turnstile.siteKey;
  return { set: names.includes(BREVO_KEY_SECRET_NAME), turnstile: names.includes(TURNSTILE_SECRET_NAME) && Boolean(siteKey) };
}

/**
 * The pasted key from the request body `{key}`, trimmed and registered as a secret before it is checked, so even a
 * refusal cannot echo it; `invalid_request` with the Greek reason when it is missing or not shaped like a Brevo key.
 */
export function parseBrevoKeyRequest(body: unknown): string {
  const raw = isRecord(body) && typeof body.key === "string" ? body.key : "";
  const key = raw.trim();
  registerSecret(key);
  const problem = brevoKeyProblem(key);
  if (problem) throw new SiteError("invalid_request", 400, problem, { field: "key" });
  return key;
}

/** Whether the request body asks for the Turnstile check alone, with no Brevo key (`{turnstileOnly: true}`). */
export function isTurnstileOnlyRequest(body: unknown): boolean {
  if (!isRecord(body) || body.turnstileOnly !== true) return false;
  // One button, one action: a key together with «Μόνο έλεγχος Turnstile» is refused before any work (the key is never echoed).
  if (body.key !== undefined) {
    if (typeof body.key === "string") registerSecret(body.key.trim());
    throw new SiteError("invalid_request", 400, TURNSTILE_ONLY_WITH_KEY, { field: "key" });
  }
  return true;
}

/** The site's own domain, which the Turnstile widget is bound to; refused before any call when it has none. */
function siteDomain(slug: string, noDomainSentence: string = BREVO_KEY_NO_DOMAIN): string {
  assertWritableSite(slug);
  const domain = readSite(slug).content.identity.domain?.trim() ?? "";
  if (domain === "") throw new SiteError("invalid_request", 400, noDomainSentence, { field: "domain" });
  return domain;
}

/** Put `siteKey` in the site's document (a normal save, kept in its history); `true` when it changed. */
function storeSiteKey(slug: string, siteKey: string): boolean {
  const { meta, content } = readSite(slug);
  if (content.integrations.turnstile.siteKey === siteKey) return false;
  const integrations = { ...content.integrations, turnstile: { ...content.integrations.turnstile, siteKey } };
  saveSiteContent(slug, { ...content, integrations }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  return true;
}

function auditTurnstile(slug: string, turnstile: NewsletterTurnstile, publishNeeded: boolean): void {
  appendAudit(slug, { operation: AUDIT_OPERATION, action: auditAction.turnstileWidget(turnstile.created, turnstile.siteKey), ok: true });
  if (turnstile.secretWritten) appendAudit(slug, { operation: AUDIT_OPERATION, action: auditAction.workerSecretSaved(TURNSTILE_SECRET_NAME), ok: true });
  if (publishNeeded) appendAudit(slug, { operation: AUDIT_OPERATION, action: auditAction.turnstileSiteKeySaved(), ok: true });
}

/** The Turnstile set-up of one save: widget, Worker secret, site key in the document, audit lines. */
async function setUpTurnstile(
  slug: string,
  cf: CloudflareClient,
  site: ProvisionedSite,
  domain: string,
  noSecretSentence?: string,
): Promise<{ turnstile: NewsletterTurnstile; publishNeeded: boolean }> {
  // A new widget lists the workers.dev address and the domain, so the Owner has no hostname to add by hand.
  const deploy = readSiteDeploy(slug);
  const widgetHosts = turnstileNeededHosts({ url: deploy?.url ?? null, domain, cloudflare: deploy?.cloudflare });
  const turnstile = await ensureNewsletterTurnstile(cf, site.accountId, site.workerName, domain, noSecretSentence, widgetHosts);
  const publishNeeded = storeSiteKey(slug, turnstile.siteKey);
  auditTurnstile(slug, turnstile, publishNeeded);
  return { turnstile, publishNeeded };
}

/**
 * Ask Brevo whether it accepts `key` (nothing is saved when it does not), set up the Turnstile check, then write
 * `key` as the site Worker's `BREVO_API_KEY` (created or replaced). The key is written last: a failure before it
 * leaves the site without a Brevo key, never with one and no check.
 */
export async function saveBrevoKey(slug: string, key: string, deps: Pick<OperationDeps, "fetch">): Promise<BrevoKeySaved> {
  registerSecret(key);
  const { site, cf } = await siteWorker(slug, deps, false);
  const domain = siteDomain(slug);
  // After the local refusals (the key goes nowhere when it could not be saved anyway), before any write.
  await assertBrevoAcceptsKey(key, deps.fetch);
  const { publishNeeded } = await setUpTurnstile(slug, cf, site, domain);
  await putWorkerSecret(cf, site.accountId, site.workerName, BREVO_KEY_SECRET_NAME, key);
  appendAudit(slug, { operation: AUDIT_OPERATION, action: auditAction.workerSecretSaved(BREVO_KEY_SECRET_NAME), ok: true });
  return { set: true, turnstile: true, publishNeeded };
}

/**
 * «Μόνο έλεγχος Turnstile»: the same Turnstile set-up as `saveBrevoKey`, without a Brevo key (a site with a contact
 * form and no newsletter). An existing widget and Worker secret are reused, so a second press changes nothing.
 * Whether the Worker has a Brevo key is not asked here.
 */
export async function saveTurnstileOnly(slug: string, deps: Pick<OperationDeps, "fetch">): Promise<{ turnstile: true; publishNeeded: boolean }> {
  const { site, cf } = await siteWorker(slug, deps, false);
  const domain = siteDomain(slug, TURNSTILE_ONLY_NO_DOMAIN);
  const { publishNeeded } = await setUpTurnstile(slug, cf, site, domain, TURNSTILE_ONLY_NO_SECRET_SENTENCE);
  return { turnstile: true, publishNeeded };
}
