/**
 * The newsletter's Turnstile check (plan 45, B-09). «Κλειδί Brevo…» (`brevo-key.ts`) calls `ensureNewsletterTurnstile`
 * before it writes the Brevo key, so a site never takes newsletter signups with only the per-IP limit in front of
 * Brevo. «Μόνο έλεγχος Turnstile» (same dialog, RS-TURNSTILE-NO-BREVO) calls it alone, for a contact form without a
 * newsletter. In the site's own Cloudflare account it finds the Turnstile widget that covers the site's domain, or
 * creates one (`provisioning/forms-turnstile.ts` plans both calls), writes the widget's secret as the Worker secret
 * `TURNSTILE_SECRET_KEY` and returns the public site key. The caller stores that key in the site's document
 * (`integrations.turnstile.siteKey`), which the newsletter form and the Worker read.
 *
 * The secret goes from Cloudflare's answer straight into the Worker: `http.ts` registers it as a secret the moment
 * it arrives, and it is never written to disk, logged or returned from here.
 *
 * Unverified until a live run on a real account (as `forms-turnstile.ts` records): that a widget bound to
 * `example.gr` also covers `www.example.gr`, and that reading one widget (`GET …/widgets/{sitekey}`) answers its
 * secret. If that read ever answers none, the save stops with `TURNSTILE_NO_SECRET_SENTENCE` and nothing is written.
 * `ensureWidgetHostnames` and `workerHasSecret` (RS-AUTO 11-a) serve the account workflow that adds a site's hostnames
 * to an existing widget and checks the Worker's secret, without making a widget.
 */
import {
  findExistingTurnstileWidget,
  planTurnstileWidgetCreate,
  planTurnstileWidgetList,
  toTurnstileWidgetSummary,
  turnstileWidgetName,
  type CloudflareTurnstileWidgetResult,
} from "../provisioning/forms-turnstile";
import { SiteError } from "../lib/site-error";
import { turnstileHostname } from "../lib/turnstile-hosts";
import { ui } from "@/lib/ui-text";
import { publishError } from "./errors";
import type { CloudflareClient } from "./http";
import { redact } from "./redact";
import { putWorkerSecret, workerSecretNames } from "./workers-api";

/** The Worker secret the newsletter and form routes verify tokens with (`src/worker/index.ts`). */
export const TURNSTILE_SECRET_NAME = "TURNSTILE_SECRET_KEY";

export const TURNSTILE_NO_SECRET_SENTENCE =
  "Το Cloudflare δεν έδωσε το μυστικό κλειδί του ελέγχου Turnstile, οπότε το κλειδί Brevo δεν αποθηκεύτηκε. Δοκιμάστε ξανά σε λίγο.";

/** The same refusal for «Μόνο έλεγχος Turnstile» (the contact form's check without Brevo, RS-TURNSTILE-NO-BREVO). */
export const TURNSTILE_ONLY_NO_SECRET_SENTENCE =
  "Το Cloudflare δεν έδωσε το μυστικό κλειδί του ελέγχου Turnstile, οπότε ο έλεγχος δεν αποθηκεύτηκε. Δοκιμάστε ξανά σε λίγο.";

const WIDGET_NOT_FOUND_SENTENCE = "Ο έλεγχος Turnstile με αυτό το κλειδί δεν βρέθηκε στον λογαριασμό Cloudflare. Ελέγξτε το κλειδί και δοκιμάστε ξανά.";
const WIDGET_UNREADABLE_SENTENCE = "Το Cloudflare δεν έδωσε το όνομα του ελέγχου Turnstile, οπότε δεν άλλαξε τίποτα. Δοκιμάστε ξανά σε λίγο.";

/**
 * The fields of a widget a `PUT` must send back unchanged besides `domains` (CF-TS1: `PUT` replaces the widget; `name`
 * and `domains` are required). Read from the widget itself, so nothing the Owner set is reset. `secret`, `sitekey`
 * and the dates are not part of it.
 */
const WIDGET_KEPT_FIELDS = ["name", "mode", "bot_fight_mode", "clearance_level", "offlabel", "region"] as const;

/** What a widget answer carries for this file: both halves of the key pair, read once, here only. */
interface WidgetKeys {
  readonly sitekey?: unknown;
  readonly secret?: unknown;
}

export interface NewsletterTurnstile {
  /** Public: safe in the site's document. */
  readonly siteKey: string;
  /** `true` when a new widget was made, `false` when the domain already had one. */
  readonly created: boolean;
  /** `true` when `TURNSTILE_SECRET_KEY` was written now. */
  readonly secretWritten: boolean;
}

function widgetPath(accountId: string, siteKey: string): string {
  return `/accounts/${encodeURIComponent(accountId)}/challenges/widgets/${encodeURIComponent(siteKey)}`;
}

/** A new widget named for `hostname` that lists every one of `hosts`; its answer holds the site key and the secret. */
async function createWidget(cf: CloudflareClient, accountId: string, hostname: string, hosts: readonly string[]): Promise<WidgetKeys> {
  const call = planTurnstileWidgetCreate({
    domain: hostname,
    domains: hosts,
    widgetName: turnstileWidgetName(hostname),
    cloudflareAccountId: encodeURIComponent(accountId),
  });
  return cf.send<WidgetKeys>("POST", call.path, call.body);
}

/**
 * Find or make the widget for `domain` and make sure the Worker has its secret. A domain that already has a widget
 * and a Worker that already has the secret cost two reads and no write. `noSecretSentence` is the refusal when
 * Cloudflare answers no secret: the Brevo save's by default, `TURNSTILE_ONLY_NO_SECRET_SENTENCE` for the check alone.
 * A new widget lists `widgetHosts` (the site's workers.dev address and its domain, `turnstileNeededHosts`); an existing
 * one is reused as it is.
 */
export async function ensureNewsletterTurnstile(
  cf: CloudflareClient,
  accountId: string,
  workerName: string,
  domain: string,
  noSecretSentence: string = TURNSTILE_NO_SECRET_SENTENCE,
  widgetHosts: readonly string[] = [],
): Promise<NewsletterTurnstile> {
  const hostname = turnstileHostname(domain);
  const listPath = planTurnstileWidgetList(encodeURIComponent(accountId)).path;
  const widgets = (await cf.list<CloudflareTurnstileWidgetResult>(listPath)).map(toTurnstileWidgetSummary);
  const existing = findExistingTurnstileWidget(widgets, hostname);
  const secretNames = await workerSecretNames(cf, accountId, workerName);
  if (existing && secretNames.includes(TURNSTILE_SECRET_NAME)) {
    return { siteKey: existing.siteKey, created: false, secretWritten: false };
  }

  // Reading one widget answers its secret, so an existing widget is reused instead of making a second key pair.
  const keys = existing ? await cf.get<WidgetKeys>(widgetPath(accountId, existing.siteKey)) : await createWidget(cf, accountId, hostname, widgetHosts.length > 0 ? widgetHosts : [hostname]);
  const siteKey = typeof keys.sitekey === "string" ? keys.sitekey : "";
  const secret = typeof keys.secret === "string" ? keys.secret : "";
  if (siteKey === "" || secret === "") {
    throw publishError("provider_error", { provider: "cloudflare", reason: "turnstile_no_secret" }, noSecretSentence);
  }
  await putWorkerSecret(cf, accountId, workerName, TURNSTILE_SECRET_NAME, secret);
  return { siteKey, created: !existing, secretWritten: true };
}

/** A widget as far as `ensureWidgetHostnames` reads it: its kept fields and its hostnames (the secret is not declared). */
type WidgetRead = Partial<Record<(typeof WIDGET_KEPT_FIELDS)[number], unknown>> & { readonly domains?: unknown };

export interface WidgetHostnames {
  /** `true` when the widget was written now. */
  readonly changed: boolean;
  /** The hostnames the widget lists afterwards. */
  readonly domains: readonly string[];
}

/**
 * Make sure the widget `sitekey` lists every one of `hostnames` (CF-TS1): the widget is read, and only when a
 * hostname is missing it is written back with the union of its own hostnames and the wanted ones, every other field
 * it had sent unchanged (`PUT` replaces the widget). Nothing missing: no write. The widget's secret is registered as
 * a secret by `http.ts` the moment it arrives and is never returned from here.
 */
export async function ensureWidgetHostnames(cf: CloudflareClient, accountId: string, sitekey: string, hostnames: readonly string[]): Promise<WidgetHostnames> {
  const widget = await cf.getOrNull<WidgetRead>(widgetPath(accountId, sitekey));
  if (!widget) throw new SiteError("invalid_request", 400, redact(ui(WIDGET_NOT_FOUND_SENTENCE)), { reason: "turnstile_widget_not_found" });
  if (typeof widget.name !== "string" || widget.name === "") {
    throw publishError("provider_error", { provider: "cloudflare", reason: "turnstile_widget_unreadable" }, ui(WIDGET_UNREADABLE_SENTENCE));
  }
  const existing = Array.isArray(widget.domains) ? widget.domains.filter((domain): domain is string => typeof domain === "string") : [];
  const known = new Set(existing.map((domain) => domain.toLowerCase()));
  const missing = [...new Set(hostnames.map((hostname) => hostname.trim().toLowerCase()).filter((hostname) => hostname !== "" && !known.has(hostname)))];
  if (missing.length === 0) return { changed: false, domains: existing };

  const domains = [...existing, ...missing];
  const kept = WIDGET_KEPT_FIELDS.filter((field) => widget[field] !== undefined).map((field) => [field, widget[field]]);
  await cf.send("PUT", widgetPath(accountId, sitekey), { ...Object.fromEntries(kept), domains });
  return { changed: true, domains };
}

/** Whether the Worker already holds the secret `name` (names only: Cloudflare never returns a value). GET only. */
export async function workerHasSecret(cf: CloudflareClient, accountId: string, worker: string, name: string): Promise<boolean> {
  return (await workerSecretNames(cf, accountId, worker)).includes(name);
}
