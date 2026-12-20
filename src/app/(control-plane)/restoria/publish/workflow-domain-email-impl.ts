/**
 * The work of «Email του τομέα» (RS-AUTO-09-c, definition `lib/workflow-domain-email.ts`).
 * - The first step stops the run, before anything is written, when the domain has MX records of another provider.
 * - «Ενεργοποίηση της προώθησης email» is never skipped, even when routing is already on: it is the step whose outputs
 *   `accountId` and `zone` fill the link of the Doctor's confirmation card, and it writes nothing when routing is on.
 * - The Doctor's address is a non-secret paste, kept in the run's values; its confirmation is read back from Cloudflare
 *   and keeps the step waiting until the Doctor pressed the link in the e-mail Cloudflare sent.
 * - Sending is onboarded for the domain itself; when Cloudflare's DNS records for it are not seen, the step still
 *   finishes and its line says what the Owner does by hand on the Email Sending page.
 */
import { SiteError } from "../lib/site-error";
import { DOMAIN_EMAIL, FORWARD_LOCAL_PART } from "../lib/workflow-domain-email";
import { ui } from "@/lib/ui-text";
import { ensureDestination, ensureRule, enableRouting, mailboxMx, routingState, zoneName } from "./email-routing";
import { sendingState, enableSending } from "./email-sending";
import type { CloudflareClient } from "./http";
import { redact } from "./redact";
import { siteZone } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const MAILBOX_EXISTS_SENTENCE =
  "Stop: ο τομέας έχει ήδη γραμματοκιβώτιο ({hosts}). Η προώθηση του Cloudflare δεν θα ενεργοποιηθεί, για να μη σταματήσει να λειτουργεί η υπάρχουσα αλληλογραφία.";

interface AddressRecord {
  readonly email?: unknown;
  readonly verified?: unknown;
}

function doctorEmail(ctx: WorkflowStepContext): string {
  const email = ctx.inputs["doctor-email"]?.trim() ?? "";
  if (email === "") throw new SiteError("invalid_request", 400, ui("Γράψτε πρώτα το email του γιατρού."), { field: "doctor-email" });
  return email;
}

/** The destination address as Cloudflare lists it, or `null` (read only, so a plan can use it). */
async function listedDestination(cf: CloudflareClient, accountId: string, email: string): Promise<{ verified: boolean } | null> {
  const records = await cf.list<AddressRecord>(`/accounts/${encodeURIComponent(accountId)}/email/routing/addresses`);
  const found = records.find((record) => typeof record.email === "string" && record.email.toLowerCase() === email.toLowerCase());
  return found ? { verified: typeof found.verified === "string" && found.verified !== "" } : null;
}

async function checkNoMailbox(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { cf, zoneId } = await siteZone(ctx);
  const records = await mailboxMx(cf, zoneId);
  if (records.length === 0) return { ok: true, detail: ui("Ο τομέας δεν έχει γραμματοκιβώτιο· μπορεί να γίνει προώθηση.") };
  return { ok: false, detail: redact(ui(MAILBOX_EXISTS_SENTENCE, { hosts: records.map((record) => record.content).join(", ") })) };
}

async function enableRoutingStep(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const { cf, zoneId, accountId } = await siteZone(ctx);
  const { changed } = await enableRouting(cf, zoneId);
  const outputs = { accountId, zone: await zoneName(cf, zoneId) };
  return { detail: changed ? ui("Η προώθηση email ενεργοποιήθηκε.") : ui("Η προώθηση email ήταν ήδη ενεργή."), outputs };
}

async function addDestination(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const email = doctorEmail(ctx);
  const { cf, accountId } = await siteZone(ctx);
  const destination = await ensureDestination(cf, accountId, email);
  if (destination.created) return { detail: ui("Το Cloudflare έστειλε μήνυμα επιβεβαίωσης στη διεύθυνση {email}.", { email }) };
  const known = destination.verified ? ui("και είναι επιβεβαιωμένη") : ui("αλλά δεν έχει επιβεβαιωθεί ακόμη");
  return { detail: ui("Η διεύθυνση {email} υπήρχε ήδη, {known}.", { email, known }) };
}

async function checkVerified(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const email = doctorEmail(ctx);
  const { cf, accountId } = await siteZone(ctx);
  if ((await ensureDestination(cf, accountId, email)).verified) return { ok: true, detail: ui("Η διεύθυνση {email} επιβεβαιώθηκε.", { email }) };
  return { ok: false, detail: ui("Η διεύθυνση {email} δεν έχει επιβεβαιωθεί ακόμη. Ο γιατρός πρέπει να ανοίξει το μήνυμα του Cloudflare και να πατήσει τον σύνδεσμο.", { email }) };
}

async function addRule(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const email = doctorEmail(ctx);
  const { cf, zoneId } = await siteZone(ctx);
  const rule = await ensureRule(cf, zoneId, FORWARD_LOCAL_PART, email);
  return { detail: rule.created ? ui("Το {address} προωθείται πλέον στο {email}.", { address: rule.address, email }) : ui("Ο κανόνας για το {address} υπήρχε ήδη.", { address: rule.address }) };
}

async function turnOnSending(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const { cf, zoneId } = await siteZone(ctx);
  const setup = await enableSending(cf, zoneId);
  if (setup.needsYou) return { detail: setup.reason ?? ui("Ελέγξτε τη σελίδα Email Sending του Cloudflare.") };
  return { detail: setup.changed ? ui("Η αποστολή email ενεργοποιήθηκε για τον τομέα.") : ui("Η αποστολή email ήταν ήδη ενεργή.") };
}

export const DOMAIN_EMAIL_IMPL: WorkflowImplementation = {
  definition: DOMAIN_EMAIL,
  handlers: {
    "no-mailbox": {
      async plan() {
        return { state: "will_create" };
      },
      check: checkNoMailbox,
    },
    "enable-routing": {
      async plan(ctx) {
        const { cf, zoneId } = await siteZone(ctx);
        const on = (await routingState(cf, zoneId)).enabled;
        return { state: "will_create", detail: on ? ui("Η προώθηση είναι ήδη ενεργή· δεν θα αλλάξει τίποτα.") : undefined };
      },
      run: enableRoutingStep,
    },
    "doctor-email": {
      async plan() {
        return { state: "needs_you" };
      },
    },
    destination: {
      async plan(ctx) {
        const email = ctx.inputs["doctor-email"]?.trim() ?? "";
        if (email === "") return { state: "will_create" };
        const { cf, accountId } = await siteZone(ctx);
        return (await listedDestination(cf, accountId, email)) ? { state: "exists", detail: email } : { state: "will_create" };
      },
      run: addDestination,
    },
    verify: {
      async plan() {
        return { state: "needs_you" };
      },
      check: checkVerified,
    },
    rule: {
      async plan() {
        return { state: "will_create" };
      },
      run: addRule,
    },
    sending: {
      async plan(ctx) {
        const { cf, zoneId } = await siteZone(ctx);
        const zone = (await zoneName(cf, zoneId)).toLowerCase();
        const onboarded = (await sendingState(cf, zoneId)).subdomains.some((subdomain) => subdomain.name === zone);
        return onboarded ? { state: "exists", detail: zone } : { state: "will_create" };
      },
      run: turnOnSending,
    },
  },
};
