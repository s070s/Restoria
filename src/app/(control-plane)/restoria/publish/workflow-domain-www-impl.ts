/**
 * The work of «Παλιά εγγραφή www» (RS-AUTO-08-b, definition `lib/workflow-domain-www.ts`).
 * - The records in the way are the zone's A, AAAA and CNAME on `www.<domain>` (`wwwRecordInTheWay`'s rule), never a
 *   read-only one (Cloudflare's own), and none at all while `www` is attached to the site's Worker.
 * - The plan lists them; the confirm needs the typed word (the step is destructive). The find step saves the records'
 *   ids and contents in the run; the delete step removes only those, and reads each again first: one that changed
 *   since is left alone and stops the step. Without the saved list nothing is deleted.
 */
import { SiteError } from "../lib/site-error";
import { DOMAIN_WWW } from "../lib/workflow-domain-www";
import { ui } from "@/lib/ui-text";
import { publishError } from "./errors";
import type { CloudflareClient } from "./http";
import { listDomains } from "./workers-api";
import { wwwHostname } from "./www-redirect";
import { requireSiteDomainZone } from "./workflow-site-domain";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const BLOCKING_TYPES = ["A", "AAAA", "CNAME"];

interface DnsRecord {
  readonly id: string;
  readonly type: string;
  readonly name: string;
  readonly content: string;
  readonly meta?: { readonly read_only?: boolean };
}

interface WwwState {
  readonly attached: boolean;
  readonly records: readonly DnsRecord[];
  readonly cf: CloudflareClient;
  readonly zoneId: string;
  readonly www: string;
}

async function readWwwState(ctx: WorkflowStepContext): Promise<WwwState> {
  const { cf, site, zone, domain } = await requireSiteDomainZone(ctx);
  const www = wwwHostname(domain);
  const [domains, records] = await Promise.all([
    listDomains(cf, site.accountId, site.workerName),
    cf.list<DnsRecord>(`/zones/${zone.id}/dns_records?name=${encodeURIComponent(www)}`),
  ]);
  const attached = domains.some((entry) => entry.hostname === www);
  const inTheWay = records.filter((record) => BLOCKING_TYPES.includes(record.type) && record.name.toLowerCase() === www && record.meta?.read_only !== true);
  return { attached, records: attached ? [] : inTheWay, cf, zoneId: zone.id, www };
}

/** What the find step saved in the run (`PLANNED_KEY`): the records it listed. */
type PlannedRecord = Pick<DnsRecord, "id" | "type" | "name" | "content">;
const PLANNED_KEY = "planned";

function plannedRecords(ctx: WorkflowStepContext): PlannedRecord[] {
  const text = ctx.inputs[PLANNED_KEY];
  const parsed: unknown = text === undefined ? undefined : JSON.parse(text);
  if (!Array.isArray(parsed)) throw new SiteError("invalid_request", 409, ui("Δεν υπάρχει η λίστα των εγγραφών www του προηγούμενου βήματος· ξεκινήστε τη ροή ξανά."));
  return parsed as PlannedRecord[];
}

function describe(records: readonly DnsRecord[]): string {
  return records.map((record) => `${record.type} ${record.name} → ${record.content}`).join(", ");
}

function nothingSentence(state: WwwState): string {
  return state.attached ? ui("Το {www} είναι ήδη συνδεδεμένο με τον ιστότοπο.", { www: state.www }) : ui("Δεν υπάρχει παλιά εγγραφή στο {www}.", { www: state.www });
}

export const DOMAIN_WWW_IMPL: WorkflowImplementation = {
  definition: DOMAIN_WWW,
  handlers: {
    find: {
      async plan(ctx) {
        const state = await readWwwState(ctx);
        if (state.records.length === 0) return { state: "skipped", detail: nothingSentence(state) };
        return { state: "will_create", detail: ui("Βρέθηκαν: {records}", { records: describe(state.records) }) };
      },
      // The records found here are the only ones the delete step may remove (their ids and contents, no secret).
      async run(ctx) {
        const state = await readWwwState(ctx);
        const planned: PlannedRecord[] = state.records.map((record) => ({ id: record.id, type: record.type, name: record.name, content: record.content }));
        return {
          detail: state.records.length === 0 ? nothingSentence(state) : ui("Βρέθηκαν: {records}", { records: describe(state.records) }),
          outputs: { [PLANNED_KEY]: JSON.stringify(planned) },
        };
      },
    },
    delete: {
      async plan(ctx) {
        const state = await readWwwState(ctx);
        if (state.records.length === 0) return { state: "skipped", detail: nothingSentence(state) };
        return { state: "will_create", detail: ui("Θα διαγραφούν: {records}", { records: describe(state.records) }) };
      },
      async run(ctx) {
        const planned = plannedRecords(ctx);
        const state = await readWwwState(ctx);
        // Once www is attached to the site, its records are the site's own: nothing is deleted, as the plan says.
        if (state.attached) return { detail: nothingSentence(state) };
        // Only the records the find step listed (same id and content) may go: one added since, or a retry, deletes nothing else.
        for (const record of planned) {
          const now = await state.cf.getOrNull<DnsRecord>(`/zones/${state.zoneId}/dns_records/${record.id}`);
          if (!now) continue;
          if (now.type !== record.type || now.name !== record.name || now.content !== record.content) {
            throw publishError("remote_changed", { reason: "www record changed", record: record.id }, ui("Η εγγραφή {record} άλλαξε στο Cloudflare· δεν διαγράφηκε. Ξεκινήστε τη ροή ξανά.", { record: `${record.type} ${record.name}` }));
          }
          await state.cf.send("DELETE", `/zones/${state.zoneId}/dns_records/${record.id}`);
        }
        return { detail: planned.length === 0 ? nothingSentence(state) : ui("Διαγράφηκαν: {records}. Επιλέξτε ξανά «Σύνδεση τομέα…».", { records: describe(planned as DnsRecord[]) }) };
      },
    },
  },
};
