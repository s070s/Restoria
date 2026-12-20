/**
 * The work of «Πρόσθεση συνεργάτη» and «Αφαίρεση συνεργάτη» (RS-AUTO-14-d, definitions `lib/workflow-github-members.ts`).
 * - The user name is a non-secret paste, kept in the run under the step's id; the check of its step asks GitHub whether
 *   such a user exists (add) or is a member or invited (remove), and refuses the organization's owner.
 * - «Πρόσκληση»: writes only when the user is neither a member nor invited; otherwise it says so (`exists`).
 * - «Αφαίρεση»: needs the user name typed a second time to be the same; the owner (the editor's own account or any
 *   `admin`) is refused again here, so a run cannot remove him whatever its steps said. A pending invitation is cancelled.
 * The handlers are exported by step id so the composed «Συνεργάτης» workflows (`workflow-colleague-impl.ts`) reuse them.
 */
import { SiteError } from "../lib/site-error";
import { COLLEAGUE_GITHUB_ADD, COLLEAGUE_GITHUB_REMOVE } from "../lib/workflow-github-members";
import { ui } from "@/lib/ui-text";
import { assertRemovable, checkedLogin, findGithubUser, inviteMember, membershipOf, removeMember } from "./github-members";
import { requireSecrets } from "./secrets";
import { workflowGithub } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext, WorkflowStepHandler } from "./workflow-runner";

const NO_USER_SENTENCE = "Δεν υπάρχει χρήστης «{name}» στο GitHub. Ελέγξτε το όνομα (όχι το email) και δοκιμάστε ξανά.";
const NO_NAME_SENTENCE = "Γράψτε πρώτα το όνομα χρήστη του συνεργάτη.";
const NOT_A_MEMBER_SENTENCE = "Ο «{name}» δεν είναι μέλος του οργανισμού και δεν έχει πρόσκληση που περιμένει.";
const NAMES_DIFFER_SENTENCE = "Το όνομα δεν είναι το ίδιο με το προηγούμενο· δεν έγινε τίποτα. Γράψτε ξανά ακριβώς το όνομα του συνεργάτη που φεύγει.";

function nameOf(ctx: WorkflowStepContext): string {
  const name = ctx.inputs.username?.trim() ?? "";
  if (name === "") throw new SiteError("invalid_request", 400, ui(NO_NAME_SENTENCE), { field: "username" });
  return checkedLogin(name);
}

/** The known user name (a start value), or `null` while the Owner has not pasted it yet. */
function knownName(ctx: WorkflowStepContext): string | null {
  const name = ctx.inputs.username?.trim() ?? "";
  return name === "" ? null : checkedLogin(name);
}

/** The refusal of the owner as a step's check answer; any other error passes. */
function refusalAsAnswer(err: unknown): { ok: false; detail: string } {
  if (err instanceof SiteError && err.code === "invalid_request") return { ok: false, detail: err.message };
  throw err;
}

async function checkUserExists(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const name = pasted?.trim() ?? "";
  if (name === "") return { ok: false, detail: ui(NO_NAME_SENTENCE) };
  const { gh } = await workflowGithub(ctx);
  const user = await findGithubUser(gh, name);
  if (!user) return { ok: false, detail: ui(NO_USER_SENTENCE, { name }) };
  return { ok: true, detail: ui("Ο χρήστης «{name}» υπάρχει στο GitHub.", { name: user.login }) };
}

async function planInvite(ctx: WorkflowStepContext): Promise<{ state: "exists" | "will_create"; detail: string }> {
  const name = knownName(ctx);
  if (name === null) return { state: "will_create", detail: ui("Θα σταλεί πρόσκληση στον χρήστη που θα γράψετε.") };
  const { gh, org } = await workflowGithub(ctx);
  const { state } = await membershipOf(gh, org, name);
  if (state === "member") return { state: "exists", detail: ui("Ο «{name}» είναι ήδη μέλος του οργανισμού.", { name }) };
  if (state === "pending") return { state: "exists", detail: ui("Ο «{name}» έχει ήδη πρόσκληση που περιμένει.", { name }) };
  return { state: "will_create", detail: ui("Θα σταλεί πρόσκληση μέλους στον «{name}».", { name }) };
}

async function invite(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const name = nameOf(ctx);
  const { gh, org } = await workflowGithub(ctx);
  const user = await findGithubUser(gh, name);
  if (!user) throw new SiteError("invalid_request", 400, ui(NO_USER_SENTENCE, { name }), { reason: "no_user" });
  const { state } = await membershipOf(gh, org, user.login);
  if (state === "member") return { detail: ui("Ο «{name}» είναι ήδη μέλος του οργανισμού.", { name: user.login }) };
  if (state === "pending") return { detail: ui("Ο «{name}» έχει ήδη πρόσκληση που περιμένει.", { name: user.login }) };
  await inviteMember(gh, org, user);
  return { detail: ui("Στάλθηκε πρόσκληση στον «{name}»· την αποδέχεται από το email του ή από το GitHub.", { name: user.login }) };
}

async function checkRemovable(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const name = pasted?.trim() ?? "";
  if (name === "") return { ok: false, detail: ui(NO_NAME_SENTENCE) };
  try {
    const { gh, org } = await workflowGithub(ctx);
    const facts = await membershipOf(gh, org, name);
    assertRemovable(name, facts, (await requireSecrets()).expectedGithubLogin);
    if (facts.state === "none") return { ok: false, detail: ui(NOT_A_MEMBER_SENTENCE, { name }) };
    return { ok: true, detail: facts.state === "member" ? ui("Ο «{name}» είναι μέλος του οργανισμού.", { name }) : ui("Ο «{name}» έχει πρόσκληση που περιμένει.", { name }) };
  } catch (err) {
    return refusalAsAnswer(err);
  }
}

/** The second typing of the name must be the first one (GitHub user names ignore case). */
async function checkSameName(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const first = ctx.inputs.username?.trim() ?? "";
  const second = pasted?.trim() ?? "";
  if (first === "" || second.toLowerCase() !== first.toLowerCase()) return { ok: false, detail: ui(NAMES_DIFFER_SENTENCE) };
  return { ok: true, detail: ui("Το όνομα επιβεβαιώθηκε.") };
}

async function planRemove(ctx: WorkflowStepContext): Promise<{ state: "exists" | "will_create"; detail: string }> {
  const name = knownName(ctx);
  if (name === null) return { state: "will_create", detail: ui("Θα αφαιρεθεί ο συνεργάτης που θα γράψετε, αφού γράψετε το όνομά του δεύτερη φορά.") };
  const { gh, org } = await workflowGithub(ctx);
  const facts = await membershipOf(gh, org, name);
  assertRemovable(name, facts, (await requireSecrets()).expectedGithubLogin);
  if (facts.state === "none") return { state: "exists", detail: ui(NOT_A_MEMBER_SENTENCE, { name }) };
  if (facts.state === "pending") return { state: "will_create", detail: ui("Θα ακυρωθεί η πρόσκληση του «{name}».", { name }) };
  return { state: "will_create", detail: ui("Θα αφαιρεθεί ο «{name}» από τον οργανισμό.", { name }) };
}

async function remove(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const name = nameOf(ctx);
  // The check of the step before already compared the two typings; a run built any other way is refused here.
  if ((await checkSameName(ctx, ctx.inputs["confirm-name"])).ok === false) throw new SiteError("invalid_request", 400, ui(NAMES_DIFFER_SENTENCE), { field: "confirm-name" });
  const { gh, org } = await workflowGithub(ctx);
  const facts = await membershipOf(gh, org, name);
  assertRemovable(name, facts, (await requireSecrets()).expectedGithubLogin);
  const done = await removeMember(gh, org, name, facts);
  if (done === "removed") return { detail: ui("Ο «{name}» αφαιρέθηκε από τον οργανισμό.", { name }) };
  if (done === "cancelled") return { detail: ui("Η πρόσκληση του «{name}» ακυρώθηκε.", { name }) };
  return { detail: ui(NOT_A_MEMBER_SENTENCE, { name }) };
}

export const GITHUB_ADD_HANDLERS: Readonly<Record<string, WorkflowStepHandler>> = {
  username: { plan: async () => ({ state: "needs_you" }), check: checkUserExists },
  invite: { plan: planInvite, run: invite },
};

export const GITHUB_REMOVE_HANDLERS: Readonly<Record<string, WorkflowStepHandler>> = {
  username: { plan: async () => ({ state: "needs_you" }), check: checkRemovable },
  "confirm-name": { plan: async () => ({ state: "needs_you" }), check: checkSameName },
  remove: { plan: planRemove, run: remove },
};

export const COLLEAGUE_GITHUB_ADD_IMPL: WorkflowImplementation = { definition: COLLEAGUE_GITHUB_ADD, handlers: GITHUB_ADD_HANDLERS };
export const COLLEAGUE_GITHUB_REMOVE_IMPL: WorkflowImplementation = { definition: COLLEAGUE_GITHUB_REMOVE, handlers: GITHUB_REMOVE_HANDLERS };
