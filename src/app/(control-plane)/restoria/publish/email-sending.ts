/**
 * Cloudflare Email Sending of a Doctor's domain (RS-AUTO 09-b, API-FACTS CF-E2a, CF-E2b): which sending subdomains
 * the zone has, and onboarding one. Only what the documentation states is done: the subdomain endpoints (list and
 * create). Whether the API also adds the DNS records the dashboard wizard adds (MX and SPF on `cf-bounce.<name>`,
 * DKIM on `cf-bounce._domainkey`) is not documented (CF-E2b, needs a live look), so after onboarding the zone's DNS is
 * read: records found for the return-path name settle it, else the answer says `needsYou` with the reason and the
 * Owner finishes on the Email Sending page. Plain functions: the workflow steps that call them come later.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import { zoneName } from "./email-routing";
import type { CloudflareClient } from "./http";
import { redact } from "./redact";

/** One DNS label: letters, digits and inner hyphens. */
const SUBDOMAIN_LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i;

const BAD_SUBDOMAIN_SENTENCE = "Το «{name}» δεν κάνει για όνομα υποτομέα: μόνο λατινικά γράμματα, αριθμοί και παύλα.";
const DNS_UNCERTAIN_SENTENCE =
  "Η αποστολή email ενεργοποιήθηκε στο Cloudflare, αλλά δεν είναι βέβαιο ότι προστέθηκαν μόνες τους οι εγγραφές DNS (MX, SPF, DKIM). Ανοίξτε τη σελίδα Email Sending του Cloudflare και ελέγξτε ότι ο τομέας φαίνεται έτοιμος.";

export interface SendingSubdomain {
  readonly name: string;
  readonly tag: string;
  readonly enabled: boolean;
  readonly dkimSelector: string;
  readonly returnPathDomain: string;
}

export interface SendingState {
  readonly subdomains: readonly SendingSubdomain[];
}

export interface SendingSetup {
  readonly subdomain: SendingSubdomain;
  /** `true` when the subdomain was onboarded now. */
  readonly changed: boolean;
  /** `true` when the Owner must still look at the Email Sending page (the DNS records are not seen). */
  readonly needsYou: boolean;
  readonly reason?: string;
}

interface SubdomainRecord {
  readonly name?: unknown;
  readonly tag?: unknown;
  readonly enabled?: unknown;
  readonly dkim_selector?: unknown;
  readonly return_path_domain?: unknown;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const segment = encodeURIComponent;

function toSubdomain(record: SubdomainRecord): SendingSubdomain {
  return {
    name: text(record.name).toLowerCase(),
    tag: text(record.tag),
    enabled: record.enabled === true,
    dkimSelector: text(record.dkim_selector),
    returnPathDomain: text(record.return_path_domain).toLowerCase(),
  };
}

function subdomainsPath(zoneId: string): string {
  return `/zones/${segment(zoneId)}/email/sending/subdomains`;
}

/** The sending subdomains the zone has onboarded. GET only. */
export async function sendingState(cf: CloudflareClient, zoneId: string): Promise<SendingState> {
  const records = await cf.list<SubdomainRecord>(subdomainsPath(zoneId));
  return { subdomains: records.map(toSubdomain) };
}

/** Whether the zone's DNS holds a record on the subdomain's return-path name (the one the wizard adds). GET only. */
async function hasReturnPathRecords(cf: CloudflareClient, zoneId: string, subdomain: SendingSubdomain): Promise<boolean> {
  if (subdomain.returnPathDomain === "") return false;
  const records = await cf.list<{ name?: unknown }>(`/zones/${segment(zoneId)}/dns_records`);
  return records.some((record) => text(record.name).toLowerCase() === subdomain.returnPathDomain);
}

/** The one write: onboard `name`; the wanted name stands in when Cloudflare's answer does not repeat it. */
async function onboard(cf: CloudflareClient, zoneId: string, name: string): Promise<SendingSubdomain> {
  const created = toSubdomain(await cf.send<SubdomainRecord>("POST", subdomainsPath(zoneId), { name }));
  return created.name === "" ? { ...created, name } : created;
}

/**
 * Onboard `subdomain` (a single label such as `mail`; none = the domain itself) for sending. Already onboarded: no
 * write. Either way the DNS records are looked for (CF-E2b); not seeing them is `needsYou` with the reason.
 */
export async function enableSending(cf: CloudflareClient, zoneId: string, subdomain?: string): Promise<SendingSetup> {
  if (subdomain !== undefined && !SUBDOMAIN_LABEL.test(subdomain)) {
    throw new SiteError("invalid_request", 400, redact(ui(BAD_SUBDOMAIN_SENTENCE, { name: subdomain })), { reason: "bad_subdomain" });
  }
  const zone = (await zoneName(cf, zoneId)).toLowerCase();
  const name = subdomain === undefined ? zone : `${subdomain.toLowerCase()}.${zone}`;
  const existing = (await sendingState(cf, zoneId)).subdomains.find((entry) => entry.name === name);
  const onboarded = existing ?? (await onboard(cf, zoneId, name));
  const recordsSeen = await hasReturnPathRecords(cf, zoneId, onboarded);
  return {
    subdomain: onboarded,
    changed: existing === undefined,
    needsYou: !recordsSeen,
    ...(recordsSeen ? {} : { reason: ui(DNS_UNCERTAIN_SENTENCE) }),
  };
}
