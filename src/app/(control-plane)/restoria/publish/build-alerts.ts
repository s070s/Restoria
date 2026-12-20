/**
 * The e-mail alert for a failed Workers Build (RS-AUTO 07-b, API-FACTS CF-N1). The Notifications API has no
 * documented «Workers Builds failed» alert type; the documented route is Workers Builds Event Subscriptions
 * (`cf.workersBuilds.worker.build.failed`), which only `wrangler queues subscription create` makes and a Worker
 * consumes, so the editor cannot make it. What the editor can do is ask the account itself, at run time, whether its
 * Notifications offer such a type (`available_alerts`): if one does, the policy is read and, when missing, created
 * with the documented body (`alert_type`, `name`, `enabled`, `mechanisms`); if none does, or Cloudflare refuses the
 * body, the answer is `needsYou` with the deep link the Owner follows. Nothing is guessed. Plain functions: the
 * workflow steps that call them come later.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import type { CloudflareClient } from "./http";
import { redact } from "./redact";

/**
 * The deep link id the step shows when it needs the Owner. No such page is in `lib/deep-links.ts` yet and API-FACTS
 * records no documented Notifications address: the workflow that uses this must add (or pick) the id.
 */
export const BUILD_ALERT_DEEP_LINK_ID = "cf-notifications";

const POLICY_NAME = "Restoria: build failed";
const BUILD_TYPE = /build/i;
const FAILED_WORD = /fail/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const REFUSED_SENTENCE = "Cloudflare δεν δέχτηκε την ειδοποίηση για αποτυχημένη κατασκευή. Ρυθμίστε την στο Cloudflare, στις ρυθμίσεις Builds του Worker.";
const BAD_EMAIL_SENTENCE = "Η διεύθυνση email «{email}» δεν είναι σωστή.";

export interface BuildFailureAlert {
  readonly id: string;
  readonly name: string;
  readonly enabled: boolean;
}

export type EnsureBuildFailureAlert =
  | { readonly needsYou: false; readonly changed: boolean; readonly alert: BuildFailureAlert }
  /** The account offers no failed-build alert type (live run 2026-12-10: none on a Free account; CF-N1): nothing to make. */
  | { readonly needsYou: false; readonly notOffered: true }
  | { readonly needsYou: true; readonly reason: string; readonly deepLinkId: typeof BUILD_ALERT_DEEP_LINK_ID };

interface AvailableAlert {
  readonly type?: unknown;
  readonly display_name?: unknown;
}

interface PolicyRecord {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly enabled?: unknown;
  readonly alert_type?: unknown;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const alertingPath = (accountId: string, tail: string): string => `/accounts/${encodeURIComponent(accountId)}/alerting/v3/${tail}`;

/**
 * The account's own alert type for a failed build, or `null`: a type whose key names builds and whose key or display
 * name says it is about failure. GET only.
 */
async function buildFailureAlertType(cf: CloudflareClient, accountId: string): Promise<string | null> {
  const groups = await cf.get<Record<string, AvailableAlert[]> | null>(alertingPath(accountId, "available_alerts"));
  const alerts = Object.values(groups ?? {}).flatMap((group) => (Array.isArray(group) ? group : []));
  const match = alerts.find((alert) => BUILD_TYPE.test(text(alert.type)) && FAILED_WORD.test(`${text(alert.type)} ${text(alert.display_name)}`));
  return match ? text(match.type) : null;
}

function toAlert(policy: PolicyRecord): BuildFailureAlert {
  return { id: text(policy.id), name: text(policy.name), enabled: policy.enabled === true };
}

/** Whether the account offers an alert type for failed builds. GET only. */
export async function buildFailureAlertOffered(cf: CloudflareClient, accountId: string): Promise<boolean> {
  return (await buildFailureAlertType(cf, accountId)) !== null;
}

/** The account's policy for failed builds, or `null` (none made, or the account offers no such alert type). GET only. */
export async function findBuildFailureAlert(cf: CloudflareClient, accountId: string): Promise<BuildFailureAlert | null> {
  const alertType = await buildFailureAlertType(cf, accountId);
  if (alertType === null) return null;
  const policies = await cf.list<PolicyRecord>(alertingPath(accountId, "policies"));
  const policy = policies.find((entry) => entry.alert_type === alertType);
  return policy ? toAlert(policy) : null;
}

function needsYou(sentence: string): EnsureBuildFailureAlert {
  return { needsYou: true, reason: ui(sentence), deepLinkId: BUILD_ALERT_DEEP_LINK_ID };
}

/** A 4xx other than a key refusal: Cloudflare saw the body and said no. */
function isRejectedBody(err: unknown): boolean {
  return err instanceof SiteError && err.code === "provider_error" && typeof err.details.status === "number" && err.details.status < 500;
}

/**
 * Make sure a failed build e-mails `email`. A policy that exists is left alone (no write, never a second one). No
 * alert type on offer is `notOffered`; a body Cloudflare refuses is `needsYou` with `BUILD_ALERT_DEEP_LINK_ID`.
 */
export async function ensureBuildFailureAlert(cf: CloudflareClient, accountId: string, email: string): Promise<EnsureBuildFailureAlert> {
  const address = email.trim();
  if (!EMAIL.test(address)) throw new SiteError("invalid_request", 400, redact(ui(BAD_EMAIL_SENTENCE, { email: address })), { reason: "bad_email" });
  const alertType = await buildFailureAlertType(cf, accountId);
  if (alertType === null) return { needsYou: false, notOffered: true };
  const existing = (await cf.list<PolicyRecord>(alertingPath(accountId, "policies"))).find((entry) => entry.alert_type === alertType);
  if (existing) return { needsYou: false, changed: false, alert: toAlert(existing) };
  try {
    const created = await cf.send<PolicyRecord>("POST", alertingPath(accountId, "policies"), {
      alert_type: alertType,
      name: POLICY_NAME,
      enabled: true,
      mechanisms: { email: [{ id: address }] },
    });
    return { needsYou: false, changed: true, alert: toAlert({ ...created, name: text(created.name) || POLICY_NAME, enabled: created.enabled ?? true }) };
  } catch (err) {
    if (isRejectedBody(err)) return needsYou(REFUSED_SENTENCE);
    throw err;
  }
}
