/**
 * Plan 06 §3.3 step 5 (`plans/23-forms-email-turnstile.md` §5, "Provisioning
 * handoff contract"): the site's contact-form Worker needs a Turnstile widget
 * for the site's hostname, the widget's secret on the Worker, the verified
 * destination address on the `send_email` binding, and the sending domain
 * onboarded to Cloudflare Email Service. This module PLANS the scriptable half
 * and NAMES the rest, row by row of that table:
 *
 * - **Turnstile site key** — `planTurnstileWidgetList`/`planTurnstileWidgetCreate`
 *   and `parseTurnstileWidgetCreateResponse`; the key lands in
 *   `integrations.turnstile.siteKey` (`publish/turnstile-widget.ts` runs it).
 * - **Turnstile secret key** — not planned here: `publish/turnstile-widget.ts` sets it as a Worker secret.
 * - **Verified destination address** — `patchWranglerConfig`'s optional
 *   `sendEmailDestinationAddress` writes it into `send_email[0].destination_address`.
 * - **Sending domain onboarded to Email Service** — a dashboard step with no plan or file change here.
 * - **Worker routing** — nothing to do: `wrangler.jsonc` ships it and
 *   `patchWranglerConfig` never touches it.
 *
 * **Same "plan, never execute" discipline as the rest of this folder** — see
 * `types.ts`'s `CloudflareApiCall` docblock: every call below is plain data,
 * nothing here sends a request or holds a token, and real execution against a
 * real account is `todos/h06-10`.
 *
 * **The Turnstile secret never enters this code.** The widget-create response
 * carries both a `sitekey` and a `secret`; `parseTurnstileWidgetCreateResponse`
 * returns ONLY the site key (public, safe to commit) and the response type
 * below deliberately does not declare `secret`, so nothing in this module can
 * read it. The secret is the operator's alone — `wrangler secret put
 * TURNSTILE_SECRET_KEY` from Git Bash.
 * The list endpoint does not return it either (Cloudflare's reference lists
 * only public widget metadata); `parseTurnstileWidgets` still copies fields
 * one by one, so even a future response that added one could not leak it.
 *
 * **The editor runs these calls for the newsletter (plan 45, B-09):**
 * «Κλειδί Brevo…» (`publish/turnstile-widget.ts`) lists, then creates only when
 * no widget covers the domain, and moves the secret from Cloudflare's answer
 * straight into the Worker secret `TURNSTILE_SECRET_KEY`. That file, not this
 * one, touches the secret; the operator's manual step below stays for the
 * contact form, whose delivery the operator still switches on by hand.
 *
 * **`integrations.formDelivery.enabled` is NOT flipped here, on purpose.**
 * The flag fails closed (`src/lib/schema.ts`): `POST /api/forms/:formId`
 * answers `503 delivery_disabled` and the `contact-form` section renders
 * inert while it is off. It stays off until the sending domain is onboarded,
 * the secret exists and the destination address is in `wrangler.jsonc`
 * (`todos/h23-09`); flipping it earlier would make a live form promise
 * delivery it cannot make. Both manual steps below say so.
 *
 * **The "10 MB per-submission upload cap" needs no provisioning action.** It
 * is a Worker code constant — `UPLOAD_CAP_BYTES = 10 * 1024 * 1024` in
 * `src/worker/forms.ts`, summed across at most `MAX_UPLOAD_FILES` (5) files,
 * with the whole request body capped at `MAX_FORM_BODY_BYTES` (that plus 1
 * MiB) — identical on every site. There is deliberately no per-site content
 * or `wrangler.jsonc` knob and this module invents none; plan 23 sized the
 * figure against the 25 MiB `send_email` ceiling that the verified single
 * `destination_address` unlocks (plan 23 §7). `forms-turnstile.test.ts` reads
 * `src/worker/forms.ts` so a change to the constant fails a test here.
 *
 * **Hostname rule:** a Turnstile widget is bound to a real hostname, so this
 * step belongs to `domain` mode (`domain-attach.ts`) — never to a
 * `*.workers.dev` preview, where `integrations.formDelivery` stays off anyway.
 *
 * **Endpoint status** (Cloudflare API reference, read 2026-09-24; not
 * exercised live — no business Cloudflare account exists yet, `h28-*`):
 * `POST /accounts/{account_id}/challenges/widgets` takes `name`, `domains`
 * (max 10) and `mode` (`managed` | `non-interactive` | `invisible`) and
 * answers with `sitekey` + `secret`; `GET` on the same path lists widgets
 * (`per_page` 5-1000, `result_info` pagination, no secret). Widget names are
 * documented as NOT unique, which is why the create is list-then-create and
 * matches on the domain. Unverified — re-check at h06-10: whether the
 * response's `sitekey` keeps that exact spelling (the site key is written
 * to `integrations.turnstile.siteKey`); the free plan's widget/hostname
 * limits (plan 23 §7 records them as drifting — not hardcoded here); and the
 * API token permission needed (the reference names "Turnstile Sites Write" or
 * "Account Settings Write").
 */
import {
  assertListComplete,
  type CloudflareApiCall,
  type CloudflareApiEnvelope,
} from "./types";

/** `managed`: Cloudflare picks the challenge (usually invisible to a real
 *  visitor) — the mode todos/p06-09 names for a contact-form widget. */
const WIDGET_MODE = "managed";

/** Documented maximum page size for the widget list — requested so the
 *  list-then-create check sees every widget in one response;
 *  `parseTurnstileWidgets` fails closed if it still did not. */
const WIDGET_LIST_PAGE_SIZE = 1000;

/** `GET /accounts/{account_id}/challenges/widgets` — read before write: the
 *  real way to make widget *creation* idempotent, since `POST` on its own
 *  would create a second widget (a second key pair) on every re-run. */
export function planTurnstileWidgetList(cloudflareAccountId: string): CloudflareApiCall {
  return {
    method: "GET",
    path: `/accounts/${cloudflareAccountId}/challenges/widgets?per_page=${WIDGET_LIST_PAGE_SIZE}`,
    purpose: "list the account's Turnstile widgets, to check whether one already covers the domain before creating it",
    idempotency:
      "Read-only — always safe to repeat. per_page is the documented maximum, so one response should hold every " +
      "widget; parseTurnstileWidgets fails closed when it does not.",
  };
}

/** `POST /accounts/{account_id}/challenges/widgets` — only safe to actually
 *  send once `findExistingTurnstileWidget` (against `planTurnstileWidgetList`'s
 *  real response) has confirmed no widget covers `domain` yet. */
export function planTurnstileWidgetCreate(params: {
  readonly domain: string;
  /** Every hostname the widget lists, workers.dev first; just `domain` when not given. */
  readonly domains?: readonly string[];
  readonly widgetName: string;
  readonly cloudflareAccountId: string;
}): CloudflareApiCall {
  return {
    method: "POST",
    path: `/accounts/${params.cloudflareAccountId}/challenges/widgets`,
    body: { name: params.widgetName, domains: [...(params.domains ?? [params.domain])], mode: WIDGET_MODE },
    purpose: `create the Turnstile widget that gates ${params.domain}'s forms (the response carries a site key AND a secret — parseTurnstileWidgetCreateResponse keeps only the site key)`,
    idempotency:
      "POST creates a new widget — a new site key and secret — on every call, and Cloudflare documents widget " +
      "names as not unique, so nothing rejects a duplicate: it is not idempotent by itself. Call " +
      "`planTurnstileWidgetList` and `findExistingTurnstileWidget` first and only send this when no widget " +
      "already covers the domain; that check, not this call alone, is what makes a re-run safe.",
  };
}

/** The widget's dashboard name: one source for the planned and the real create. */
export function turnstileWidgetName(domain: string): string {
  return `${domain} forms`;
}

/** The public half of a widget, as far as this module ever reads one.
 *  **`secret` is deliberately not declared** — see this file's docblock. */
export interface CloudflareTurnstileWidgetResult {
  readonly sitekey: string;
  readonly name: string;
  readonly domains: readonly string[];
  readonly mode: string;
  readonly created_on?: string;
}

interface TurnstileWidgetCreateResult {
  /** Public — safe to commit to `content.json`. */
  readonly siteKey: string;
}

/** Pure: reads a `planTurnstileWidgetCreate` response — realistic fixture
 *  shape, Cloudflare's real Turnstile API (not independently re-verified live)
 *  — into the ONE value this pack may keep: the site key. The response's
 *  `secret` is never read, returned, or included in an error message; it is
 *  the operator's alone. Throws on a
 *  failure envelope rather than returning a half-empty result, same as
 *  `domain-attach.ts`'s `interpretZoneCreateResponse`. */
export function parseTurnstileWidgetCreateResponse(
  envelope: CloudflareApiEnvelope<CloudflareTurnstileWidgetResult>,
): TurnstileWidgetCreateResult {
  if (!envelope.success || !envelope.result) {
    throw new Error(
      `parseTurnstileWidgetCreateResponse: widget creation failed — ${
        envelope.errors.map((e) => `${e.code}: ${e.message}`).join("; ") || "no error detail returned"
      }`,
    );
  }
  if (!envelope.result.sitekey) {
    throw new Error(
      "parseTurnstileWidgetCreateResponse: a success response carried no `sitekey` — Cloudflare's response shape " +
        "may have changed; re-verify against a real run (todos/h06-10) before trusting this parser",
    );
  }
  return { siteKey: envelope.result.sitekey };
}

interface TurnstileWidgetSummary {
  readonly siteKey: string;
  readonly name: string;
  readonly domains: readonly string[];
  readonly mode: string;
  readonly createdOn: string | null;
}

/** Pure: a `planTurnstileWidgetList` response reduced to public metadata,
 *  copied field by field (so no `secret` could ride along even if Cloudflare
 *  ever added one). Throws on a failure envelope, and — via
 *  `assertListComplete` — on a partial page, because deciding a widget is
 *  absent from a list that was cut short would create a duplicate. */
export function parseTurnstileWidgets(
  envelope: CloudflareApiEnvelope<readonly CloudflareTurnstileWidgetResult[]>,
): TurnstileWidgetSummary[] {
  if (!envelope.success || !envelope.result) {
    throw new Error(
      `parseTurnstileWidgets: listing Turnstile widgets failed — ${
        envelope.errors.map((e) => `${e.code}: ${e.message}`).join("; ") || "no error detail returned"
      }`,
    );
  }
  assertListComplete("parseTurnstileWidgets", envelope.result.length, envelope.result_info?.total_count);
  return envelope.result.map(toTurnstileWidgetSummary);
}

/** One listed widget's public metadata, copied field by field (never a `secret`). */
export function toTurnstileWidgetSummary(widget: CloudflareTurnstileWidgetResult): TurnstileWidgetSummary {
  return {
    siteKey: widget.sitekey,
    name: widget.name,
    domains: [...(widget.domains ?? [])],
    mode: widget.mode,
    createdOn: widget.created_on ?? null,
  };
}

/** The widget that already covers `domain`, if any. Matches on the domain
 *  (case-insensitively), never the name — names are not unique. With several
 *  candidates the oldest wins (then the smaller site key), so the answer does
 *  not depend on the order Cloudflare happened to list them in. `undefined`
 *  is the signal to actually send `planTurnstileWidgetCreate`. */
export function findExistingTurnstileWidget(
  widgets: readonly TurnstileWidgetSummary[],
  domain: string,
): TurnstileWidgetSummary | undefined {
  const wanted = domain.toLowerCase();
  return widgets
    .filter((widget) => widget.domains.some((d) => d.toLowerCase() === wanted))
    .sort((a, b) => (a.createdOn ?? "").localeCompare(b.createdOn ?? "") || a.siteKey.localeCompare(b.siteKey))[0];
}
