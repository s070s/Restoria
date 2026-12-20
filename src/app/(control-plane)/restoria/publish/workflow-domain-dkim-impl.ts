/**
 * The work of «Εγγραφές DKIM» (RS-AUTO-08-a, definition `lib/workflow-domain-dkim.ts`).
 * - The pasted lines are read by `lib/dkim-paste.ts` against the site's domain; a line that is no DKIM record stops the
 *   paste step with its number and text. The next step's plan line lists the records, so the card shows what will be added.
 * - Adding: every record is compared with the zone first and nothing is written until all are sound. The same type, name
 *   and value already there is left alone; a CNAME on a name that holds any other record stops the step (DNS allows
 *   no CNAME next to another record), naming the name.
 */
import { parseDkimPaste, type DkimProblem, type DkimRecord } from "../lib/dkim-paste";
import { DOMAIN_DKIM } from "../lib/workflow-domain-dkim";
import { ui } from "@/lib/ui-text";
import { publishError } from "./errors";
import { SiteError } from "../lib/site-error";
import type { CloudflareClient } from "./http";
import { readSiteDomain, requireSiteDomainZone } from "./workflow-site-domain";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

/** The step whose paste holds the records (its id is the key in the run's inputs). */
const PASTE_STEP = "paste";
/** Cloudflare's "automatic" TTL. */
const AUTOMATIC_TTL = 1;
/** A long key is cut in the lines the Owner reads. */
const SHOWN_CONTENT_LENGTH = 60;

interface ZoneRecord {
  readonly type: string;
  readonly name: string;
  readonly content: string;
}

function shown(record: DkimRecord): string {
  const content = record.content.length > SHOWN_CONTENT_LENGTH ? `${record.content.slice(0, SHOWN_CONTENT_LENGTH)}…` : record.content;
  return `${record.type} ${record.name} → ${content}`;
}

function listOf(records: readonly DkimRecord[]): string {
  return records.map(shown).join(", ");
}

/** Cloudflare gives a TXT value in quotes; the pasted one has none. */
function bare(content: string): string {
  return content.trim().replace(/^"([\s\S]*)"$/, "$1");
}

function sameRecord(wanted: DkimRecord, found: ZoneRecord): boolean {
  return found.type === wanted.type && found.name.toLowerCase() === wanted.name && bare(found.content) === wanted.content;
}

function badLine(problem: DkimProblem): Record<string, string> {
  return { line: String(problem.line), text: problem.text };
}

function pastedRecords(ctx: WorkflowStepContext, domain: string): readonly DkimRecord[] {
  const pasted = ctx.inputs[PASTE_STEP];
  if (pasted === undefined) throw new SiteError("invalid_request", 400, ui("Δεν επικολλήθηκαν εγγραφές DKIM. Ξεκινήστε τη ροή ξανά."), { field: PASTE_STEP });
  const { records, problems } = parseDkimPaste(pasted, domain);
  if (problems.length > 0) {
    throw new SiteError("invalid_request", 400, ui("Η γραμμή {line} δεν είναι εγγραφή DKIM: {text}", badLine(problems[0])), { field: PASTE_STEP });
  }
  return records;
}

interface Planned {
  readonly toAdd: readonly DkimRecord[];
  readonly present: number;
}

/** What to add: reads each name's records once; throws on a CNAME clash before anything is written. */
async function whatToAdd(cf: CloudflareClient, zoneId: string, records: readonly DkimRecord[]): Promise<Planned> {
  const toAdd: DkimRecord[] = [];
  let present = 0;
  for (const record of records) {
    const found = await cf.list<ZoneRecord>(`/zones/${zoneId}/dns_records?name=${encodeURIComponent(record.name)}`);
    if (found.some((entry) => sameRecord(record, entry))) {
      present += 1;
      continue;
    }
    if (record.type === "CNAME" && found.length > 0) {
      throw publishError("remote_changed", { reason: "cname clash", name: record.name }, ui("Στο {name} υπάρχει ήδη άλλη εγγραφή, οπότε δεν μπορεί να μπει CNAME. Διαγράψτε την από το Cloudflare και δοκιμάστε ξανά.", { name: record.name }));
    }
    toAdd.push(record);
  }
  return { toAdd, present };
}

async function addRecord(cf: CloudflareClient, zoneId: string, record: DkimRecord): Promise<void> {
  const base = { type: record.type, name: record.name, content: record.content, ttl: AUTOMATIC_TTL };
  await cf.send("POST", `/zones/${zoneId}/dns_records`, record.type === "CNAME" ? { ...base, proxied: false } : base);
}

export const DOMAIN_DKIM_IMPL: WorkflowImplementation = {
  definition: DOMAIN_DKIM,
  handlers: {
    zone: {
      async plan(ctx) {
        const { domain } = await requireSiteDomainZone(ctx);
        return { state: "exists", detail: ui("Ο τομέας {domain} είναι στο Cloudflare.", { domain }) };
      },
      async check() {
        return { ok: true, detail: ui("Διαβάστηκε.") };
      },
    },
    paste: {
      async plan() {
        return { state: "needs_you" };
      },
      async check(ctx, pasted) {
        const { domain } = await readSiteDomain(ctx);
        const { records, problems } = parseDkimPaste(pasted ?? "", domain);
        if (problems.length > 0) return { ok: false, detail: ui("Η γραμμή {line} δεν είναι εγγραφή DKIM: {text}", badLine(problems[0])) };
        return { ok: true, detail: ui("Θα προστεθούν: {records}", { records: listOf(records) }) };
      },
    },
    confirm: {
      async plan(ctx) {
        if (ctx.inputs[PASTE_STEP] === undefined) return { state: "needs_you" };
        const { domain } = await readSiteDomain(ctx);
        return { state: "needs_you", detail: ui("Θα προστεθούν: {records}", { records: listOf(pastedRecords(ctx, domain)) }) };
      },
    },
    add: {
      async plan() {
        return { state: "will_create", detail: ui("Θα προστεθούν στο Cloudflare οι εγγραφές που επικολλήσατε.") };
      },
      async run(ctx) {
        const { cf, zone, domain } = await requireSiteDomainZone(ctx);
        const { toAdd, present } = await whatToAdd(cf, zone.id, pastedRecords(ctx, domain));
        for (const record of toAdd) await addRecord(cf, zone.id, record);
        if (toAdd.length === 0) return { detail: ui("Οι εγγραφές υπήρχαν ήδη στο Cloudflare· δεν άλλαξε τίποτα.") };
        return { detail: ui("Προστέθηκαν: {records}. Υπήρχαν ήδη: {present}.", { records: listOf(toAdd), present: String(present) }) };
      },
    },
  },
};
