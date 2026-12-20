/**
 * Plan 06 §3.3 step 3 (`SPEC.md` §5.5, `plans/11-domains-and-email.md` §2/§5
 * task 2): once a domain is purchased, point DNS at Cloudflare and attach it
 * to the client's Worker under Settings → Domains & Routes. Continues
 * p06-07's `provisioning/` module — steps 1-2 (repo + Worker deploy,
 * `wrangler-config.ts`) already land the site on its `*.workers.dev` URL;
 * this module is what runs *after* a domain exists to attach. The live runner
 * is `publish/site-domain.ts` (plan 35).
 *
 * **Same "plan, never execute" discipline as the rest of this folder** —
 * see `types.ts`'s `CloudflareApiCall` docblock for why this folder never
 * threads a real Cloudflare API token through any call, unlike
 * `CommandInvocation`'s mockable `PublishCommandRunner` seam: there is no business
 * Cloudflare account configured yet (`h28-*`), so a live call isn't even
 * possible correctly right now, and doing one anyway would risk touching
 * the wrong (personal) account.
 *
 * **Two-phase:** `zoneCreate`
 * is the one call `planDomainAttach` can fully describe up front — it only
 * needs the domain name and account id. The Worker custom-domain attach
 * needs the *zone id* Cloudflare assigns when that first call actually
 * runs, which is unknowable at plan time, so `planWorkerDomainAttach` takes
 * it as an explicit parameter — accept an already-resolved value, never
 * fabricate one.
 *
 * **Two things this module cannot script, named plainly (plan 06 §3.4) —
 * always flagged on a real domain, never silently assumed complete:** the
 * domain purchase itself (external, at a registrar; `SPEC.md` §5.5 says so
 * explicitly — `planDomainAttach` is never called until it already
 * happened, but this module still discloses that it was a manual,
 * unscripted step rather than silently treating the domain string as if
 * Restoria obtained it), and confirming DNS/TLS propagation actually
 * finished (`h11-02`: custom-domain attach has "never yet exercised
 * end-to-end for real" in this pack, `00-index.md` §11 item 4 —
 * propagation/certificate-issuance timing is exactly why this is a human
 * confirmation, not something scripted as instant). A pre-purchase
 * demo/preview has neither concern yet — `planDomainAttach` skips this
 * whole step for it, per plan 06 §3.3 step 3's own wording.
 */
import type { CloudflareApiCall, CloudflareApiEnvelope, ManualStep } from "./types";

export interface DomainAttachInput {
  readonly slug: string;
  /** Always available from step 2, regardless of whether a domain has been
   *  purchased yet. */
  readonly workersDevUrl: string;
  /** `undefined` for a pre-purchase demo/preview — short-circuits this
   *  entire step (plan 06 §3.3 step 3: "For a pre-purchase demo/preview,
   *  skip this step entirely and use the `*.workers.dev` URL"). Restoria
   *  stores this same string as `content.json`'s `identity.domain`
   *  (`SPEC.md` §5.5 — name only, no expiry/renewal-status field); that
   *  write already happens via `content-seed.ts`'s
   *  `SeedIntake.identity.domain`, not repeated here. */
  readonly domain?: string;
  /** The business Cloudflare account's id (plan 28) — required once
   *  `domain` is set. */
  readonly cloudflareAccountId?: string;
}

type DomainAttachPlan =
  | {
      readonly mode: "preview";
      readonly url: string;
    }
  | {
      readonly mode: "domain";
      readonly domain: string;
      readonly zoneCreate: CloudflareApiCall;
      readonly manualSteps: readonly [ManualStep, ManualStep];
    };

/** `POST /zones` — adds the domain to Cloudflare so its nameservers can be
 *  pointed there (plan 11 §2: "DNS on Cloudflare regardless of
 *  registrar" — even a `.gr` bought elsewhere). Cloudflare's response names
 *  the nameservers to configure at the registrar; see
 *  `interpretZoneCreateResponse`. */
export function planZoneCreateCall(domain: string, cloudflareAccountId: string): CloudflareApiCall {
  return {
    method: "POST",
    path: "/zones",
    body: { name: domain, account: { id: cloudflareAccountId }, type: "full" },
    purpose: `add ${domain} to Cloudflare so DNS can be pointed at it`,
    idempotency:
      "Cloudflare returns the existing zone's data (not an error) when the same account re-adds a zone it " +
      "already owns; a zone already owned by a different account fails instead. Not independently re-verified " +
      "live in this pack (no business Cloudflare account exists yet, h28-*) — `interpretZoneCreateResponse` " +
      "below accepts both a fresh-create and an already-owned response shape, and `GET /zones?name=<domain>` is " +
      "Cloudflare's documented fallback to resolve the zone id directly if this assumption turns out wrong.",
  };
}

/** A record the domain already has in public DNS (MX, TXT or CNAME), copied into the new zone. */
interface CopiedDnsRecord {
  readonly type: "MX" | "TXT" | "CNAME";
  readonly name: string;
  readonly content: string;
  readonly priority?: number;
}

/** Cloudflare's "automatic" TTL. */
const AUTOMATIC_TTL = 1;

/** `POST /zones/{zone_id}/dns_records` — copies one record the domain already has (its email above all) into the
 *  zone before the nameservers move, DNS only (not proxied) so it answers exactly as before. */
export function planDnsRecordCreateCall(zoneId: string, record: CopiedDnsRecord): CloudflareApiCall {
  const priority = record.priority === undefined ? {} : { priority: record.priority };
  return {
    method: "POST",
    path: `/zones/${zoneId}/dns_records`,
    body: { type: record.type, name: record.name, content: record.content, ttl: AUTOMATIC_TTL, proxied: false, ...priority },
    purpose: `keep ${record.type} ${record.name} answering as before once the nameservers point at Cloudflare`,
    idempotency:
      "Not idempotent by itself (an identical record is refused as a duplicate): the caller lists the zone's records " +
      "first and creates only the missing ones.",
  };
}

interface ZoneCreateResult {
  readonly zoneId: string;
  readonly nameServers: readonly string[];
  readonly status: string;
}

interface CloudflareZoneResult {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly name_servers: readonly string[];
}

/** Pure: reads a `planZoneCreateCall` response — realistic fixture shape,
 *  Cloudflare's real Zones API (not independently re-verified live, see
 *  `planZoneCreateCall`'s own `idempotency` note) — into the two facts
 *  `planWorkerDomainAttach` and the "point DNS at Cloudflare" manual
 *  confirmation both need: the zone id, and the nameservers to hand the
 *  operator for the registrar-side switch. Throws on a failure envelope
 *  rather than returning a half-empty result — same "nothing useful to do
 *  with a half-seeded document" reasoning `buildSeededContent` already
 *  documents. */
export function interpretZoneCreateResponse(envelope: CloudflareApiEnvelope<CloudflareZoneResult>): ZoneCreateResult {
  if (!envelope.success || !envelope.result) {
    throw new Error(
      `interpretZoneCreateResponse: zone creation failed — ${
        envelope.errors.map((e) => `${e.code}: ${e.message}`).join("; ") || "no error detail returned"
      }`,
    );
  }
  return { zoneId: envelope.result.id, nameServers: envelope.result.name_servers, status: envelope.result.status };
}

/** `PUT /accounts/{account_id}/workers/domains` — Cloudflare's own docs
 *  describe this exact call as an idempotent operation that assigns a
 *  Worker to a zone and hostname, safe to replay. Needs the zone id
 *  `interpretZoneCreateResponse` resolves — see this file's docblock for
 *  why that can't be known at `planDomainAttach`'s own plan time. */
export function planWorkerDomainAttach(params: {
  readonly domain: string;
  readonly slug: string;
  readonly zoneId: string;
  readonly cloudflareAccountId: string;
}): CloudflareApiCall {
  return {
    method: "PUT",
    path: `/accounts/${params.cloudflareAccountId}/workers/domains`,
    body: { hostname: params.domain, zone_id: params.zoneId, service: params.slug, environment: "production" },
    purpose: `attach ${params.domain} to the ${params.slug} Worker under Settings → Domains & Routes`,
    idempotency:
      "Cloudflare's own docs describe this exact endpoint as an idempotent operation that assigns a Worker to " +
      "a zone and hostname — replaying it is safe and does not create a duplicate attachment.",
  };
}

const DOMAIN_PURCHASE_MANUAL_STEP_ID = "domain-purchase";
const DNS_TLS_PROPAGATION_MANUAL_STEP_ID = "dns-tls-propagation-confirm";

/** Discloses the one purchase fact this plan never performs or verifies —
 *  see this file's docblock. Always paired with
 *  `describeDnsTlsPropagationManualStep` on a real domain. */
export function describeDomainPurchaseManualStep(domain: string): ManualStep {
  return {
    id: DOMAIN_PURCHASE_MANUAL_STEP_ID,
    reason:
      `${domain} was bought at an external registrar, manually, outside Restoria — SPEC.md §5.5 is explicit ` +
      `that Restoria has no built-in purchase flow, so this is a fact this plan discloses rather than a step ` +
      `it performed.`,
    instructions:
      `Confirm ${domain} is registered in the client's name (Cloudflare Registrar for most TLDs, a Greek ` +
      `registrar for .gr — plan 11 §2), prepaid to cover at least 3 years from signup, before relying on the ` +
      `Cloudflare API calls in this plan.`,
  };
}

/** Discloses the one confirmation this plan cannot script as instant — see
 *  this file's docblock. */
export function describeDnsTlsPropagationManualStep(domain: string): ManualStep {
  return {
    id: DNS_TLS_PROPAGATION_MANUAL_STEP_ID,
    reason:
      `Nameserver propagation and TLS certificate issuance both lag the API calls that trigger them by minutes ` +
      `to hours — custom-domain attach under the unified Workers flow has never been exercised end-to-end for ` +
      `real in this pack yet (h11-02, 00-index.md §11 item 4), so this is a human confirmation, not something ` +
      `scripted as instant.`,
    instructions:
      `Once the zone-create and Worker-domain-attach calls above have actually run, confirm https://${domain} ` +
      `serves the site with valid TLS and that \`dig ${domain} NS\` (or \`nslookup -type=NS ${domain}\`) shows ` +
      `Cloudflare nameservers before calling this site live.`,
  };
}

/**
 * Pure: `undefined` `domain` short-circuits to the `*.workers.dev` preview
 * URL, per plan 06 §3.3 step 3's own wording — no Cloudflare calls, no
 * manual steps, nothing to attach yet. A real `domain` requires
 * `cloudflareAccountId` (thrown, loudly, rather than silently omitting the
 * zone-create call) and returns the zone-create plan plus both named
 * manual steps.
 */
export function planDomainAttach(input: DomainAttachInput): DomainAttachPlan {
  if (!input.domain) {
    return { mode: "preview", url: input.workersDevUrl };
  }
  if (!input.cloudflareAccountId) {
    throw new Error("planDomainAttach: cloudflareAccountId is required once input.domain is set");
  }
  return {
    mode: "domain",
    domain: input.domain,
    zoneCreate: planZoneCreateCall(input.domain, input.cloudflareAccountId),
    manualSteps: [describeDomainPurchaseManualStep(input.domain), describeDnsTlsPropagationManualStep(input.domain)],
  };
}
