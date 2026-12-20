/**
 * Colleagues invited into a Doctor's Cloudflare account (plan 39 task 1): every address of «Συνεργάτες»
 * (`lib/colleagues.ts`) that is not a member of the site's account yet is invited with the role
 * `COLLEAGUE_ROLE_NAME`, so each colleague sees the site's builds, logs and settings with his own Cloudflare login
 * and his own key reaches the account (`docs/developer/ACCESS-MODEL/` §11).
 *
 * Two ways in, the same work (`account-members.ts`, shared with the Doctor's own invitation, step A5):
 * - step C1 of «Πρώτη δημοσίευση…» / «Επισκευή δημοσίευσης…», added by `colleagueSteps` only while the
 *   list has someone in it;
 * - the card's «Πρόσκληση συνεργατών…» (`inviteColleagues`, `POST …/sites/[slug]/invite`): plan (GET calls only),
 *   then, confirmed with its `planHash`, the invitations. Every call is in the site's audit log.
 *
 * Idempotent: a person already a member, or already invited, is never invited again.
 */
import { SiteError } from "../lib/site-error";
import { colleagueEmails } from "../lib/colleagues";
import { assertWritableSite } from "../lib/sites";
import { findRole, inviteMembers, notMembersYet, type AccountRole } from "./account-members";
import type { CloudflareClient } from "./http";
import { withSiteLock } from "./lock";
import { auditConfirmation, operationCloudflare, parseOperationRequest, requestRecord, requireProvisioned, runSteps, type OperationDeps } from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import type { ProvisionStep, StepCheck } from "./provision-steps";
import { requireSecrets } from "./secrets";
import type { ManualAction, OperationRequest, OperationResponse, StepReport } from "./types";
import { primaryAddress } from "./live-build-info";
import { ui } from "@/lib/ui-text";

/** The colleagues' role in a Doctor's account: they publish the site, so they see and change all of it. */
export const COLLEAGUE_ROLE_NAME = "Administrator";
const COLLEAGUE_STEP_ID = "C1";
const COLLEAGUE_STEP_TITLE = "Πρόσκληση συνεργατών";

export const INVITE_WARNING =
  "Το Cloudflare στέλνει σε κάθε συνεργάτη ένα email με την πρόσκληση· ο λογαριασμός του ιατρού του εμφανίζεται όταν την αποδεχτεί.";
const NO_COLLEAGUES = "Δεν υπάρχουν συνεργάτες στις «Ρυθμίσεις δημοσίευσης…».";
export const NO_COLLEAGUES_STEPS =
  "Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…», προσθέστε τους συνεργάτες στους «Συνεργάτες» με «Προσθήκη» και πατήστε «Αποθήκευση». Μετά πατήστε «Έλεγχος ξανά».";
const ALL_MEMBERS = "Όλοι οι συνεργάτες είναι ήδη μέλη του λογαριασμού ή έχουν ήδη πρόσκληση.";
/** The key may not read or invite members (ACCESS-MODEL §10): what to add, and where. */
export const INVITE_PERMISSION_SENTENCE =
  "Το κλειδί Cloudflare αυτού του υπολογιστή δεν έχει την άδεια «Account Settings: Edit», που χρειάζεται η πρόσκληση συνεργατών, ή δεν καλύπτει τον λογαριασμό αυτού του ιστότοπου. Στο Cloudflare ανοίξτε My Profile → API Tokens → το κλειδί σας → Edit, προσθέστε «Account» → «Account Settings» → «Edit» (και τον λογαριασμό στα Account Resources), πατήστε Continue → Update και δοκιμάστε ξανά· δεν χρειάζεται να το αποθηκεύσετε ξανά στον επεξεργαστή.";
const ATTACHED_NOT_INVITED =
  "Αυτός ο ιστότοπος συνδέθηκε όπως ήταν, με τον δικό του λογαριασμό Cloudflare, οπότε η Restoria δεν προσκαλεί συνεργάτες σε αυτόν. Αν χρειάζεται, προσκαλέστε τους από το Cloudflare (Manage Account → Members).";

/** What the account holds for this invitation round. */
interface InvitePlan {
  readonly emails: readonly string[];
  readonly missing: readonly string[];
  readonly role: AccountRole | null;
}

function inviteDetail(missing: readonly string[]): string {
  return ui("Πρόσκληση {join} με ρόλο «{colleagueRoleName}» (δημοσιεύουν με τον δικό τους λογαριασμό).", { join: missing.join(", "), colleagueRoleName: COLLEAGUE_ROLE_NAME });
}

function membersUrl(accountId: string): string {
  return `https://dash.cloudflare.com/${accountId}/members`;
}

function roleManual(accountId: string, missing: readonly string[]): ManualAction {
  return {
    instructions:
      ui("Ο ρόλος «{colleagueRoleName}» δεν βρέθηκε στον λογαριασμό Cloudflare του ιστότοπου. Ανοίξτε τον σύνδεσμο (Manage Account → Members → Invite), γράψτε {join}, διαλέξτε τον ρόλο «{colleagueRoleName}» και στείλτε την πρόσκληση. Μετά πατήστε «Έλεγχος ξανά».", { colleagueRoleName: COLLEAGUE_ROLE_NAME, join: missing.join(", ") }),
    url: membersUrl(accountId),
  };
}

/** `work`, with the key's refusal of the members or roles calls said for this step (`INVITE_PERMISSION_SENTENCE`). */
async function withInviteRefusal<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof SiteError && err.code === "provider_auth" && typeof err.details.permission === "string") {
      throw new SiteError(err.code, err.status, INVITE_PERMISSION_SENTENCE, err.details);
    }
    throw err;
  }
}

/** Who is missing, and the role to invite them with (looked up only when someone is missing). GET only. */
function planInvites(cf: CloudflareClient, accountId: string, emails: readonly string[]): Promise<InvitePlan> {
  return withInviteRefusal(async () => {
    const missing = await notMembersYet(cf, accountId, emails);
    const role = missing.length > 0 ? await findRole(cf, accountId, COLLEAGUE_ROLE_NAME) : null;
    return { emails, missing, role };
  });
}

/** The plan's three states for one round: nobody to invite, the role to add by hand, or the invitations. */
function inviteCheck(planned: InvitePlan, accountId: string): StepCheck {
  if (planned.emails.length === 0) return { state: "needs_you", detail: NO_COLLEAGUES, manual: { instructions: NO_COLLEAGUES_STEPS } };
  if (planned.missing.length === 0) return { state: "exists", detail: ALL_MEMBERS };
  if (!planned.role) return { state: "needs_you", detail: inviteDetail(planned.missing), manual: roleManual(accountId, planned.missing) };
  return { state: "will_create", detail: inviteDetail(planned.missing) };
}

/** Send the round's invitations (the role was found by `planInvites`). */
function sendInvites(cf: CloudflareClient, accountId: string, planned: InvitePlan): Promise<void> {
  if (!planned.role || planned.missing.length === 0) return Promise.resolve();
  const roleId = planned.role.id;
  return withInviteRefusal(() => inviteMembers(cf, accountId, planned.missing, roleId));
}

// ---------------------------------------------------------------------------------------------------------
// C1 — a step of «Πρώτη δημοσίευση…»

function colleagueInviteStep(emails: readonly string[]): ProvisionStep {
  return {
    id: COLLEAGUE_STEP_ID,
    title: COLLEAGUE_STEP_TITLE,
    async inspect(ctx) {
      return inviteCheck(await planInvites(ctx.cf, ctx.accountId, emails), ctx.accountId);
    },
    async execute(ctx) {
      const planned = await planInvites(ctx.cf, ctx.accountId, emails);
      const check = inviteCheck(planned, ctx.accountId);
      if (check.state !== "will_create") return { state: check.state === "exists" ? "done" : "needs_you", detail: check.detail, manual: check.manual };
      await sendInvites(ctx.cf, ctx.accountId, planned);
      return { state: "done", detail: check.detail };
    },
  };
}

/** C1 when «Συνεργάτες» has someone in it, else nothing (a run without colleagues plans exactly as before). */
export function colleagueSteps(emails: readonly string[] = colleagueEmails()): readonly ProvisionStep[] {
  return emails.length > 0 ? [colleagueInviteStep(emails)] : [];
}

// ---------------------------------------------------------------------------------------------------------
// «Πρόσκληση συνεργατών…» on a site's card

export function parseInviteRequest(body: unknown): OperationRequest {
  return parseOperationRequest(requestRecord(body));
}

function inviteReport(check: StepCheck): StepReport {
  return { id: COLLEAGUE_STEP_ID, title: COLLEAGUE_STEP_TITLE, state: check.state, detail: check.detail, ...(check.manual ? { manual: check.manual } : {}) };
}

/**
 * Plan (and, confirmed, send) the invitations of `slug`'s colleagues into its Cloudflare account. `emails` defaults
 * to «Συνεργάτες»; a test passes its own. An attached site keeps its own account as it is (`invalid_request`).
 */
export async function inviteColleagues(
  slug: string,
  request: OperationRequest,
  deps: OperationDeps,
  emails: readonly string[] = colleagueEmails(),
): Promise<OperationResponse> {
  assertWritableSite(slug);
  const site = requireProvisioned(slug);
  if (site.deploy.mode === "attached") throw new SiteError("invalid_request", 400, ATTACHED_NOT_INVITED, { reason: "attached" });
  const secrets = await requireSecrets();
  const reader = operationCloudflare(slug, "invite", secrets, deps, true);
  const writer = operationCloudflare(slug, "invite", secrets, deps, false);
  // Planned and run under the lock: what runs is exactly the plan the operator confirmed.
  return withSiteLock(slug, "invite", async () => {
    const planned = await planInvites(reader, site.accountId, emails);
    const report = inviteReport(inviteCheck(planned, site.accountId));
    const plan = makePlan("invite", slug, [report], report.state === "will_create" ? [INVITE_WARNING] : []);
    if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };
    auditConfirmation(slug, "invite", plan.planHash);
    const work = report.state === "will_create" ? () => sendInvites(writer, site.accountId, planned) : undefined;
    const outcome = await runSteps([{ report: plan.steps[0], run: work }], false);
    return { kind: "done", operation: "invite", slug, steps: outcome.steps, warnings: plan.warnings, url: primaryAddress(site.deploy) };
  });
}
