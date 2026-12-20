/**
 * The work of «Λογαριασμός Cloudflare του γιατρού» (RS-AUTO-05-a/b/c, definition `lib/workflow-client-cf-account.ts`).
 * - The Doctor's sign-up and invitation are his own clicks (human steps); the business login's e-mail, which he types
 *   into the invitation, is shown in the plan line of the invitation step.
 * - The pasted account name is checked against Cloudflare: an invitation with exactly that name waits, or the account
 *   is already one of the key's accounts (a repeated run); else the sentence lists the names that do wait.
 * - Accepting writes only when the account is not yet among `GET /accounts`; the step's outputs `accountId`,
 *   `accountName` and `workersSubdomain` go to the run's inputs. The client record (`lib/clients.ts`) has no field for
 *   a Cloudflare account id, so they are kept in the run only.
 */
import { SiteError } from "../lib/site-error";
import { CLIENT_CF_ACCOUNT } from "../lib/workflow-client-cf-account";
import { quoted, ui } from "@/lib/ui-text";
import type { CloudflareClient } from "./http";
import { acceptInvitation, pendingInvitations, readAccountFacts } from "./memberships";
import { redact } from "./redact";
import { readSecrets } from "./secrets";
import { workflowControlPlaneCloudflare } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NO_EMAIL_SENTENCE = "Το email του λογαριασμού της επιχείρησης δεν είναι γνωστό· αποθηκεύστε πρώτα το κλειδί στις «Ρυθμίσεις δημοσίευσης…».";
const NOT_PENDING_SENTENCE = "Δεν βρέθηκε πρόσκληση με όνομα «{name}». Περιμένουν πρόσκληση οι λογαριασμοί: {pending}. Ελέγξτε το όνομα.";
const NONE_PENDING_SENTENCE = "Δεν βρέθηκε πρόσκληση με όνομα «{name}» και καμία πρόσκληση δεν περιμένει. Ελέγξτε ότι ο γιατρός την έστειλε στο σωστό email.";

interface AccountRecord {
  readonly id?: unknown;
  readonly name?: unknown;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** The account of the key whose name is `name`, or `null`. GET only. */
async function ownAccountNamed(cf: CloudflareClient, name: string): Promise<{ id: string; name: string } | null> {
  const found = (await cf.list<AccountRecord>("/accounts")).find((account) => text(account.name).trim() === name.trim());
  return found && text(found.id) !== "" ? { id: text(found.id), name: text(found.name).trim() } : null;
}

function nameOf(ctx: WorkflowStepContext): string {
  const name = ctx.inputs["account-name"]?.trim() ?? "";
  if (name === "") throw new SiteError("invalid_request", 400, ui("Γράψτε πρώτα το όνομα του λογαριασμού."), { field: "account-name" });
  return name;
}

async function checkAccountName(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const name = pasted?.trim() ?? "";
  if (name === "") return { ok: false, detail: ui("Γράψτε το όνομα του λογαριασμού.") };
  const cf = await workflowControlPlaneCloudflare(ctx);
  if (await ownAccountNamed(cf, name)) return { ok: true, detail: ui("Ο λογαριασμός «{name}» είναι ήδη δεκτός.", { name }) };
  const pending = await pendingInvitations(cf);
  if (pending.some((invitation) => invitation.accountName.trim() === name)) return { ok: true, detail: ui("Βρέθηκε η πρόσκληση για τον λογαριασμό «{name}».", { name }) };
  const detail =
    pending.length > 0
      ? ui(NOT_PENDING_SENTENCE, { name, pending: pending.map((invitation) => quoted(invitation.accountName)).join(", ") })
      : ui(NONE_PENDING_SENTENCE, { name });
  return { ok: false, detail: redact(detail) };
}

async function accept(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const name = nameOf(ctx);
  const cf = await workflowControlPlaneCloudflare(ctx);
  const already = await ownAccountNamed(cf, name);
  if (already) return { detail: ui("Ο λογαριασμός «{name}» ήταν ήδη δεκτός.", { name }), outputs: { accountId: already.id, accountName: already.name } };
  const invitation = (await pendingInvitations(cf)).find((entry) => entry.accountName.trim() === name);
  if (!invitation) throw new SiteError("invalid_request", 400, redact(ui(NONE_PENDING_SENTENCE, { name })), { reason: "invitation_gone" });
  const accepted = await acceptInvitation(cf, invitation.membershipId, name);
  return { detail: ui("Η πρόσκληση για τον λογαριασμό «{name}» έγινε δεκτή.", { name }), outputs: { accountId: accepted.accountId, accountName: accepted.accountName } };
}

async function readFacts(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const cf = await workflowControlPlaneCloudflare(ctx);
  // A skipped «Αποδοχή» (the account was already accepted at the plan) leaves no output: find the account by its name.
  const accountId = ctx.inputs.accountId ?? (await ownAccountNamed(cf, nameOf(ctx)))?.id ?? "";
  if (accountId === "") throw new SiteError("invalid_request", 400, ui("Δεν υπάρχει λογαριασμός για να διαβαστεί."), { reason: "no_account" });
  const facts = await readAccountFacts(cf, accountId);
  const outputs: Record<string, string> = { accountId: facts.id, accountName: facts.name, ...(facts.workersSubdomain === null ? {} : { workersSubdomain: facts.workersSubdomain }) };
  const subdomain = facts.workersSubdomain === null ? ui("δεν έχει ακόμη υποτομέα workers.dev") : ui("υποτομέας workers.dev: {subdomain}", { subdomain: facts.workersSubdomain });
  return { detail: ui("Λογαριασμός «{name}», {subdomain}.", { name: facts.name, subdomain }), outputs };
}

export const CLIENT_CF_ACCOUNT_IMPL: WorkflowImplementation = {
  definition: CLIENT_CF_ACCOUNT,
  handlers: {
    invite: {
      async plan() {
        const email = (await readSecrets())?.cloudflareEmail;
        return { state: "needs_you", detail: email ? ui("Το email της επιχείρησης: {email}", { email }) : ui(NO_EMAIL_SENTENCE) };
      },
    },
    "account-name": {
      async plan() {
        return { state: "needs_you" };
      },
      check: checkAccountName,
    },
    accept: {
      async plan(ctx) {
        const name = ctx.inputs["account-name"]?.trim() ?? "";
        const already = name === "" ? null : await ownAccountNamed(await workflowControlPlaneCloudflare(ctx), name);
        return already ? { state: "exists", detail: ui("Ο λογαριασμός «{name}» είναι ήδη δεκτός.", { name }) } : { state: "will_create" };
      },
      run: accept,
    },
    facts: {
      async plan() {
        return { state: "will_create" };
      },
      run: readFacts,
    },
  },
};
