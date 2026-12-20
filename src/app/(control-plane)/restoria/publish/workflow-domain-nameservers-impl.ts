/**
 * The work of «Nameservers του τομέα» (RS-AUTO-08-c, definition `lib/workflow-domain-nameservers.ts`).
 * - Reads only: the zone's status and its two nameservers (`ns1`, `ns2` go to the run's inputs for the copy buttons).
 *   Nothing is ever written to Cloudflare or a registrar.
 * - An `active` zone needs no change at the registrar: the second and third steps are skipped.
 * - The wait is bounded: the zone is read up to `MAX_READS` times, `READ_INTERVAL_MS` apart, then the step fails with the
 *   sentence that says the change may take up to 48 hours; the Owner retries it later.
 */
import { DOMAIN_NAMESERVERS } from "../lib/workflow-domain-nameservers";
import { SiteError } from "../lib/site-error";
import { ui, quoted } from "@/lib/ui-text";
import type { Zone } from "./site-domain";
import { requireSiteDomainZone } from "./workflow-site-domain";
import type { WorkflowImplementation } from "./workflow-runner";

const ACTIVE = "active";
const MAX_READS = 6;
const READ_INTERVAL_MS = 10_000;

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Tests replace the wait between reads. */
let sleepBetweenReads = realSleep;
export function setNameserverSleepForTests(sleep: ((ms: number) => Promise<void>) | null): void {
  sleepBetweenReads = sleep ?? realSleep;
}

function activeSentence(): string {
  return ui("Ο τομέας είναι ήδη ενεργός στο Cloudflare.");
}

export const DOMAIN_NAMESERVERS_IMPL: WorkflowImplementation = {
  definition: DOMAIN_NAMESERVERS,
  handlers: {
    ns: {
      async plan(ctx) {
        const { zone } = await requireSiteDomainZone(ctx);
        if (zone.status === ACTIVE) return { state: "exists", detail: activeSentence() };
        return { state: "will_create", detail: ui("Θα διαβαστούν οι nameservers του Cloudflare για τον τομέα.") };
      },
      async run(ctx) {
        const { zone } = await requireSiteDomainZone(ctx);
        const [ns1, ns2] = zone.name_servers ?? [];
        if (!ns1 || !ns2) throw new SiteError("invalid_request", 409, ui("Το Cloudflare δεν έδωσε ακόμη nameservers για τον τομέα. Δοκιμάστε ξανά σε λίγο."), { field: "name_servers" });
        return { detail: ui("Nameservers του Cloudflare: {ns1}, {ns2}", { ns1, ns2 }), outputs: { ns1, ns2 } };
      },
    },
    change: {
      async plan(ctx) {
        const { zone } = await requireSiteDomainZone(ctx);
        if (zone.status === ACTIVE) return { state: "skipped", detail: activeSentence() };
        return { state: "needs_you" };
      },
      async check() {
        return { ok: true, detail: "" };
      },
    },
    wait: {
      async plan(ctx) {
        const { zone } = await requireSiteDomainZone(ctx);
        if (zone.status === ACTIVE) return { state: "skipped", detail: activeSentence() };
        return { state: "will_create", detail: ui("Θα περιμένει λίγο μέχρι να ενεργοποιηθεί ο τομέας.") };
      },
      async check(ctx) {
        const { cf, zone } = await requireSiteDomainZone(ctx);
        for (let read = 1; read <= MAX_READS; read++) {
          const current = await cf.get<Zone>(`/zones/${zone.id}`);
          if (current.status === ACTIVE) return { ok: true, detail: ui("Ο τομέας είναι ενεργός· συνεχίστε με {connect}.", { connect: quoted(ui("Σύνδεση τομέα…")) }) };
          if (read < MAX_READS) await sleepBetweenReads(READ_INTERVAL_MS);
        }
        return { ok: false, detail: ui("Ο τομέας δεν είναι ακόμη ενεργός. Η αλλαγή φτάνει σε λίγα λεπτά έως 48 ώρες· πατήστε {retry} αργότερα.", { retry: quoted(ui("Επανάληψη βήματος")) }) };
      },
    },
  },
};
