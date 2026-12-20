/**
 * «Σύνδεση τομέα…» (plan 42): what the world sees for a domain *before* its nameservers move to Cloudflare. A domain
 * bought elsewhere often already carries email (MX, SPF/DMARC TXT, `autodiscover`/`mail` CNAMEs); a fresh Cloudflare
 * zone does not, so switching nameservers without copying them would stop the Doctor's email. These records are read
 * through Cloudflare's public DNS-over-HTTPS JSON API (no key, GET only) and copied into the zone by
 * `site-domain.ts`.
 *
 * DKIM keys (`<selector>._domainkey`) cannot be listed from outside: the plan says to ask the email provider for them.
 */
import { logOutboundFailure } from "@/lib/slow-log";
import type { HttpFetch } from "./http";

/** Cloudflare's public resolver, JSON flavour (`accept: application/dns-json`). */
const DNS_OVER_HTTPS_URL = "https://cloudflare-dns.com/dns-query";
/** The record types copied, with their DNS type numbers (the JSON answer names types by number). */
const RECORD_TYPE_NUMBERS = { MX: 15, TXT: 16, CNAME: 5 } as const;
/**
 * The usual email aliases a provider sets up. `www` is left out on purpose (plan 45, C1): it points at the old web
 * host, and «Σύνδεση τομέα…» attaches `www` to the Worker instead, with a 301 to the bare domain.
 */
const CNAME_LABELS = ["mail", "autodiscover"] as const;
/** NOERROR and NXDOMAIN: both are a complete answer (NXDOMAIN = the name has no records). */
const ANSWERED_STATUSES = [0, 3];

type CopiedRecordType = keyof typeof RECORD_TYPE_NUMBERS;

/** One record as the zone's `POST /dns_records` takes it: a name without the trailing dot, MX with its priority. */
export interface PublicRecord {
  readonly type: CopiedRecordType;
  readonly name: string;
  readonly content: string;
  readonly priority?: number;
}

/** The records found; `complete` is false when a query failed (the plan then says to compare by hand). */
export interface PublicDns {
  readonly records: readonly PublicRecord[];
  readonly complete: boolean;
}

interface Query {
  readonly name: string;
  readonly type: CopiedRecordType;
}

interface DnsAnswer {
  readonly type?: number;
  readonly data?: string;
}

/** The names and types read for `domain`: MX and TXT (SPF, verifications) of the domain, DMARC, and the email CNAMEs. */
function queriesFor(domain: string): Query[] {
  const cnames = CNAME_LABELS.map((label): Query => ({ name: `${label}.${domain}`, type: "CNAME" }));
  return [{ name: domain, type: "MX" }, { name: domain, type: "TXT" }, { name: `_dmarc.${domain}`, type: "TXT" }, ...cnames];
}

function withoutTrailingDot(name: string): string {
  return name.endsWith(".") ? name.slice(0, -1) : name;
}

/** TXT data as resolvers write it: one or more quoted strings (`"v=spf1 …" "…"`), joined back into one value. */
export function txtValue(data: string): string {
  const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1].replace(/\\(.)/g, "$1"));
  if (parts.length === 0) return data.trim();
  return parts.join("");
}

/** One answer of the JSON API as a record of `query`; `null` for an answer of another type (a CNAME chain). */
export function recordOf(query: Query, answer: DnsAnswer): PublicRecord | null {
  if (answer.type !== RECORD_TYPE_NUMBERS[query.type] || typeof answer.data !== "string") return null;
  if (query.type === "TXT") return { type: "TXT", name: query.name, content: txtValue(answer.data) };
  if (query.type === "CNAME") return { type: "CNAME", name: query.name, content: withoutTrailingDot(answer.data.trim()) };
  const [priorityText, exchange] = answer.data.trim().split(/\s+/);
  const priority = Number(priorityText);
  if (!exchange || !Number.isInteger(priority)) return null;
  return { type: "MX", name: query.name, content: withoutTrailingDot(exchange), priority };
}

/** The records of one query, or `null` when the resolver could not be asked or did not answer. */
async function readQuery(fetch: HttpFetch, query: Query): Promise<PublicRecord[] | null> {
  const url = `${DNS_OVER_HTTPS_URL}?name=${encodeURIComponent(query.name)}&type=${query.type}`;
  try {
    const response = await fetch(url, { method: "GET", headers: { accept: "application/dns-json" } });
    if (!response.ok) return null;
    const body = (await response.json()) as { Status?: number; Answer?: DnsAnswer[] };
    if (!ANSWERED_STATUSES.includes(body.Status ?? -1)) return null;
    const answers = Array.isArray(body.Answer) ? body.Answer : [];
    return answers.map((answer) => recordOf(query, answer)).filter((record): record is PublicRecord => record !== null);
  } catch (error) {
    logOutboundFailure("public-dns", error);
    // An unreachable resolver must not block «Σύνδεση τομέα…»: the plan says to compare the records by hand.
    return null;
  }
}

/** The domain's public MX, TXT (incl. SPF and DMARC) and CNAME (mail, autodiscover) records. GET only. */
export async function readPublicDns(fetch: HttpFetch, domain: string): Promise<PublicDns> {
  const answers = await Promise.all(queriesFor(domain).map((query) => readQuery(fetch, query)));
  const records = answers.flatMap((found) => found ?? []);
  return { records, complete: answers.every((found) => found !== null) };
}

/** How a record reads in the plan: `MX dr-onoma.gr → mx1.papaki.gr (10)`. */
export function describeRecord(record: PublicRecord): string {
  const priority = record.priority === undefined ? "" : ` (${record.priority})`;
  return `${record.type} ${record.name} → ${record.content}${priority}`;
}

/** The NS record type number of the JSON answer. */
const NS_TYPE_NUMBER = 2;

/** The nameservers of a domain and the DNS answer code (0 NOERROR, 3 NXDOMAIN: the name is not registered). */
export interface PublicNameServers {
  readonly status: number;
  readonly servers: readonly string[];
}

/**
 * The nameservers the public resolver answers for `domain` (RS-ONBOARD-07: «Έλεγχος ξανά» of a site waiting for DNS), in
 * lower case without the trailing dot, with the answer code (NXDOMAIN = not bought yet); `null` when the resolver could
 * not be asked. GET only.
 */
export async function readPublicNameServers(fetch: HttpFetch, domain: string): Promise<PublicNameServers | null> {
  const url = `${DNS_OVER_HTTPS_URL}?name=${encodeURIComponent(domain)}&type=NS`;
  try {
    const response = await fetch(url, { method: "GET", headers: { accept: "application/dns-json" } });
    if (!response.ok) return null;
    const body = (await response.json()) as { Status?: number; Answer?: DnsAnswer[] };
    const status = body.Status ?? -1;
    if (!ANSWERED_STATUSES.includes(status)) return null;
    const answers = Array.isArray(body.Answer) ? body.Answer : [];
    const servers = answers
      .filter((answer) => answer.type === NS_TYPE_NUMBER && typeof answer.data === "string")
      .map((answer) => withoutTrailingDot(String(answer.data).trim()).toLowerCase());
    return { status, servers };
  } catch (error) {
    logOutboundFailure("public-dns", error);
    return null;
  }
}

/**
 * The TXT values the public resolver answers for `name` (plan 62, item 17: the Google verification record is
 * confirmed with it), or `null` when the resolver could not be asked. GET only.
 */
export async function readPublicTxt(fetch: HttpFetch, name: string): Promise<string[] | null> {
  const records = await readQuery(fetch, { name, type: "TXT" });
  return records === null ? null : records.map((record) => record.content);
}

/** The DS record type number of the JSON answer. */
const DS_TYPE_NUMBER = 43;

/**
 * Whether the registry publishes DNSSEC (DS records) for `domain` (RS-AUTO-08-d): with DS records in place, moving the
 * nameservers to Cloudflare breaks the domain until the Doctor turns DNSSEC off at the registrar, so the nameserver
 * step stops first. `null` when the resolver could not be asked. GET only.
 */
export async function hasPublicDnssec(fetch: HttpFetch, domain: string): Promise<boolean | null> {
  const url = `${DNS_OVER_HTTPS_URL}?name=${encodeURIComponent(domain)}&type=DS`;
  try {
    const response = await fetch(url, { method: "GET", headers: { accept: "application/dns-json" } });
    if (!response.ok) return null;
    const body = (await response.json()) as { Status?: number; Answer?: DnsAnswer[] };
    if (!ANSWERED_STATUSES.includes(body.Status ?? -1)) return null;
    const answers = Array.isArray(body.Answer) ? body.Answer : [];
    return answers.some((answer) => answer.type === DS_TYPE_NUMBER);
  } catch (error) {
    logOutboundFailure("public-dns", error);
    return null;
  }
}
