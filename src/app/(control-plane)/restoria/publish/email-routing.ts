/**
 * Cloudflare Email Routing of a Doctor's domain (RS-AUTO 09-a, API-FACTS CF-E1a..e and CF-D1): is a mailbox there
 * already (the stop condition), is routing on, the destination address (account level, shared by the account's
 * domains) and one forwarding rule `local@domain → destination`. Every function reads first and writes only what is
 * missing, so a repeated run changes nothing. Plain functions: the workflow steps that call them come later.
 *
 * Switching routing on adds MX, SPF and DKIM records to the domain. If another provider's MX records exist,
 * Cloudflare refuses with error 2008 and nothing may be switched on: a mailbox already exists and would stop
 * receiving mail. `mailboxMx` lets a step see that before it asks the Owner to confirm.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import { publishError } from "./errors";
import type { CloudflareClient } from "./http";
import { redact } from "./redact";

/** Cloudflare's error code for «Non-Cloudflare MX records exist» (API-FACTS CF-E1e). */
const MX_CONFLICT_CODE = "2008";
/** The hosts of Cloudflare Email Routing's own MX records (`route1.mx.cloudflare.net` …). */
const CLOUDFLARE_MX_HOST = /\.mx\.cloudflare\.net\.?$/i;
/** What goes before the `@` of a forwarding address: letters, digits and `. _ + -`. */
const LOCAL_PART = /^[a-z0-9._+-]+$/i;

const MAILBOX_EXISTS_SENTENCE =
  "Ο τομέας έχει ήδη γραμματοκιβώτιο σε άλλον πάροχο (εγγραφές MX). Η προώθηση του Cloudflare δεν ενεργοποιήθηκε, για να μη σταματήσει να λειτουργεί η υπάρχουσα αλληλογραφία.";
const ADDRESS_TAKEN_SENTENCE = "Η διεύθυνση «{address}» προωθείται ήδη σε άλλη διεύθυνση, οπότε δεν άλλαξε τίποτα.";
const BAD_LOCAL_PART_SENTENCE = "Το «{name}» δεν κάνει για διεύθυνση email: μόνο λατινικά γράμματα, αριθμοί και τα . _ + - .";
const NO_ZONE_NAME_SENTENCE = "Το Cloudflare δεν έδωσε το όνομα του τομέα. Δοκιμάστε ξανά σε λίγο.";

export interface MxRecord {
  readonly id: string;
  readonly name: string;
  readonly content: string;
  readonly priority?: number;
}

export interface RoutingState {
  readonly enabled: boolean;
  /** Cloudflare's own word (`ready`, …), or `""` when it gave none. */
  readonly status: string;
}

export interface Destination {
  readonly id: string;
  /** `true` only when Cloudflare gave a verification time. */
  readonly verified: boolean;
  /** `true` when the address was added now (Cloudflare then e-mails it a «Verify» link). */
  readonly created: boolean;
}

export interface RoutingRule {
  readonly id: string;
  readonly address: string;
  /** `true` when the rule was made now. */
  readonly created: boolean;
}

interface DnsRecord {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly content?: unknown;
  readonly priority?: unknown;
}

interface RoutingSettings {
  readonly enabled?: unknown;
  readonly status?: unknown;
}

interface AddressRecord {
  readonly id?: unknown;
  readonly tag?: unknown;
  readonly email?: unknown;
  readonly verified?: unknown;
}

interface RuleRecord {
  readonly id?: unknown;
  readonly tag?: unknown;
  readonly matchers?: ReadonlyArray<{ readonly type?: unknown; readonly field?: unknown; readonly value?: unknown }>;
  readonly actions?: ReadonlyArray<{ readonly type?: unknown; readonly value?: unknown }>;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const segment = encodeURIComponent;

function refusal(reason: string, sentence: string, values?: Record<string, string>): SiteError {
  return new SiteError("invalid_request", 400, redact(ui(sentence, values)), { reason });
}

/** The existing MX records of the zone that are not Cloudflare Email Routing's own: a mailbox is already there. GET only. */
export async function mailboxMx(cf: CloudflareClient, zoneId: string): Promise<MxRecord[]> {
  const records = await cf.list<DnsRecord>(`/zones/${segment(zoneId)}/dns_records?type=MX`);
  return records
    .filter((record) => !CLOUDFLARE_MX_HOST.test(text(record.content)))
    .map((record) => ({
      id: text(record.id),
      name: text(record.name),
      content: text(record.content),
      ...(typeof record.priority === "number" ? { priority: record.priority } : {}),
    }));
}

/** Whether routing is on for the zone. GET only. */
export async function routingState(cf: CloudflareClient, zoneId: string): Promise<RoutingState> {
  const settings = await cf.get<RoutingSettings>(`/zones/${segment(zoneId)}/email/routing`);
  return { enabled: settings.enabled === true, status: text(settings.status) };
}

/** The zone's name (`example.gr`): the body of the enabling call and the domain of the forwarding addresses. */
export async function zoneName(cf: CloudflareClient, zoneId: string): Promise<string> {
  const zone = await cf.get<{ name?: unknown }>(`/zones/${segment(zoneId)}`);
  const name = text(zone.name);
  if (name === "") throw publishError("provider_error", { provider: "cloudflare", reason: "zone_without_name" }, ui(NO_ZONE_NAME_SENTENCE));
  return name;
}

/** The enabling call's refusal for another provider's MX records (error 2008), said so the Owner can act on it. */
function asMailboxExists(err: unknown): unknown {
  const messages = err instanceof SiteError && Array.isArray(err.details.messages) ? err.details.messages : [];
  if (!messages.some((message) => String(message).startsWith(`${MX_CONFLICT_CODE}:`))) return err;
  return new SiteError("invalid_request", 400, redact(ui(MAILBOX_EXISTS_SENTENCE)), { reason: "mailbox_exists", code: MX_CONFLICT_CODE });
}

/**
 * Switch Email Routing on (it adds the MX, SPF and DKIM records). Already on: no write. Another provider's MX
 * records (error 2008) end in a sentence that a mailbox already exists.
 */
export async function enableRouting(cf: CloudflareClient, zoneId: string): Promise<{ readonly changed: boolean }> {
  if ((await routingState(cf, zoneId)).enabled) return { changed: false };
  const name = await zoneName(cf, zoneId);
  try {
    await cf.send("POST", `/zones/${segment(zoneId)}/email/routing/dns`, { name });
  } catch (err) {
    throw asMailboxExists(err);
  }
  return { changed: true };
}

/**
 * Find or add the destination address of the account. CF-E1c: Cloudflare's reference shows `verified` only
 * populated (a date-time); what an unverified address carries (null, absent or an empty string) is not stated, so
 * anything but a non-empty string counts as NOT verified: a rule to it would be refused, so the Owner is told to
 * click the link in the e-mail Cloudflare sent.
 */
export async function ensureDestination(cf: CloudflareClient, accountId: string, email: string): Promise<Destination> {
  const wanted = email.trim().toLowerCase();
  const path = `/accounts/${segment(accountId)}/email/routing/addresses`;
  const existing = (await cf.list<AddressRecord>(path)).find((address) => text(address.email).toLowerCase() === wanted);
  const record = existing ?? (await cf.send<AddressRecord>("POST", path, { email: wanted }));
  return { id: text(record.id) || text(record.tag), verified: text(record.verified) !== "", created: existing === undefined };
}

function forwardsTo(rule: RuleRecord): string[] {
  return (rule.actions ?? []).filter((action) => action.type === "forward").flatMap((action) => (Array.isArray(action.value) ? action.value.map(text) : []));
}

function matchesAddress(rule: RuleRecord, address: string): boolean {
  return (rule.matchers ?? []).some((matcher) => matcher.type === "literal" && matcher.field === "to" && text(matcher.value).toLowerCase() === address);
}

/**
 * Find or make the rule `localPart@zone → destinationEmail`. A rule for that address that forwards to the
 * destination is left alone; one that forwards somewhere else is never overwritten (`invalid_request`).
 */
export async function ensureRule(cf: CloudflareClient, zoneId: string, localPart: string, destinationEmail: string): Promise<RoutingRule> {
  if (!LOCAL_PART.test(localPart)) throw refusal("bad_local_part", BAD_LOCAL_PART_SENTENCE, { name: localPart });
  const address = `${localPart}@${await zoneName(cf, zoneId)}`.toLowerCase();
  const destination = destinationEmail.trim().toLowerCase();
  const path = `/zones/${segment(zoneId)}/email/routing/rules`;
  const existing = (await cf.list<RuleRecord>(path)).find((rule) => matchesAddress(rule, address));
  if (existing) {
    if (!forwardsTo(existing).some((target) => target.toLowerCase() === destination)) throw refusal("address_taken", ADDRESS_TAKEN_SENTENCE, { address });
    return { id: text(existing.id) || text(existing.tag), address, created: false };
  }
  const created = await cf.send<RuleRecord>("POST", path, {
    name: `restoria ${address}`,
    enabled: true,
    priority: 0,
    matchers: [{ type: "literal", field: "to", value: address }],
    actions: [{ type: "forward", value: [destination] }],
  });
  return { id: text(created.id) || text(created.tag), address, created: true };
}
