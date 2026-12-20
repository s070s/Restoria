/**
 * The work of «Υπολείμματα δοκιμαστικού λογαριασμού» (RS-AUTO-13-b, definition `lib/workflow-leftovers.ts`; the finding and
 * deleting are in `leftovers.ts`). The Owner's pasted account id and numbers are non-secret and live in the run's values
 * (`account`, `choose`); the numbered list is kept there too (`candidates`: kinds, ids and names only), so the numbers mean
 * what was shown. Everything chosen is deleted by the editor, after the word typed in «Επιβεβαίωση διαγραφής» (a step of
 * its own after the choice, so the word is given against the shown list); the last step reads the account again and
 * every chosen item must be gone.
 */
import { SiteError } from "../lib/site-error";
import { ACCOUNT_LEFTOVERS } from "../lib/workflow-leftovers";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { ui } from "@/lib/ui-text";
import { chosenLeftovers, deleteLeftovers, findLeftovers, requireReachableAccount, stillThere, type Leftover } from "./leftovers";
import { workflowControlPlaneCloudflare } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const ACCOUNT_ID = /^[0-9a-f]{32}$/;

/** The typed account, else the client's site's account (`clientStartInputs`); `null` when neither is an id. */
function accountOf(ctx: WorkflowStepContext): string | null {
  const account = (ctx.inputs.account ?? ctx.inputs.clientAccount)?.trim() ?? "";
  return ACCOUNT_ID.test(account) ? account : null;
}

function requiredAccount(ctx: WorkflowStepContext): string {
  const account = accountOf(ctx);
  if (!account) throw new SiteError("invalid_request", 400, ui("Γράψτε πρώτα το αναγνωριστικό του λογαριασμού."), { field: "account" });
  return account;
}

/** The last characters of an id, shown after a name another entry of the same kind also has. */
const ID_TAIL_LENGTH = 6;

function listLine(list: readonly Leftover[]): string {
  const kindNames = { "build-key": ui("κλειδί API"), worker: "Worker", "build-token": ui("κλειδί build") };
  // Equal names (live run 2026-12-10: three Builds tokens of one old site) are told apart by the end of their id.
  const repeated = (entry: Leftover): boolean => list.some((other) => other !== entry && other.kind === entry.kind && other.name === entry.name);
  const nameOf = (entry: Leftover): string => (repeated(entry) ? `${entry.name} (…${entry.id.slice(-ID_TAIL_LENGTH)})` : entry.name);
  return list.map((entry) => `${entry.number}. ${kindNames[entry.kind]} ${nameOf(entry)}`).join(" · ");
}

/** The run's saved list (`list` step output). */
function savedList(ctx: WorkflowStepContext): Leftover[] {
  const parsed: unknown = JSON.parse(ctx.inputs.candidates ?? "[]");
  return Array.isArray(parsed) ? (parsed as Leftover[]) : [];
}

/** What the Owner chose, from the saved list; a refusal when a number is not on it. */
function chosenOf(ctx: WorkflowStepContext): Leftover[] {
  const picked = chosenLeftovers(ctx.inputs.choose ?? "", savedList(ctx));
  if (!picked) throw new SiteError("invalid_request", 400, ui("Οι αριθμοί δεν αντιστοιχούν στη λίστα· ξεκινήστε τη ροή ξανά."));
  return picked;
}

async function checkAccount(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const account = pasted?.trim() ?? "";
  try {
    await requireReachableAccount(await workflowControlPlaneCloudflare(ctx), account);
  } catch (err) {
    if (err instanceof SiteError && err.code === "invalid_request") return { ok: false, detail: err.message };
    throw err;
  }
  return { ok: true, detail: ui("Ο λογαριασμός βρέθηκε.") };
}

async function readList(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const list = await findLeftovers(await workflowControlPlaneCloudflare(ctx), requiredAccount(ctx));
  return { detail: list.length === 0 ? ui("Δεν υπάρχουν υπολείμματα.") : listLine(list), outputs: { candidates: JSON.stringify(list) } };
}

async function deleteChosen(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const deleted = await deleteLeftovers(await workflowControlPlaneCloudflare(ctx), requiredAccount(ctx), chosenOf(ctx));
  if (deleted.length === 0) return { detail: ui("Δεν διαγράφηκε τίποτα.") };
  return { detail: ui("Διαγράφηκαν: {names}.", { names: deleted.map((entry) => entry.name).join(", ") }) };
}

/** What the editor cannot read, said once the chosen items are gone. */
const NOT_READ_SENTENCE = "Ο επεξεργαστής δεν διαβάζει τα KV και τις εφαρμογές Zero Trust Access του λογαριασμού· αν τα χρησιμοποίησε η παλιά δοκιμή, δείτε τα στο Cloudflare.";

async function verifyGone(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const left = await stillThere(await workflowControlPlaneCloudflare(ctx), requiredAccount(ctx), chosenOf(ctx));
  if (left.length === 0) return { ok: true, detail: `${ui("Τίποτα από όσα διαλέξατε δεν υπάρχει πια.")} ${ui(NOT_READ_SENTENCE)}` };
  return { ok: false, detail: ui("Υπάρχουν ακόμη: {names}.", { names: left.map((entry) => entry.name).join(", ") }) };
}

export const ACCOUNT_LEFTOVERS_IMPL: WorkflowImplementation = {
  definition: ACCOUNT_LEFTOVERS,
  handlers: {
    account: {
      async plan(ctx) {
        // The client's site names its account: nothing to type.
        const known = ctx.inputs.clientAccount?.trim() ?? "";
        if (ACCOUNT_ID.test(known)) return { state: "exists", detail: ui("Ο λογαριασμός του ιστότοπου «{slug}»: {account}.", { slug: ctx.inputs.clientSite ?? "", account: known }) };
        return { state: "needs_you" };
      },
      check: checkAccount,
    },
    list: {
      async plan(ctx) {
        const account = accountOf(ctx);
        if (!account) return { state: "will_create", detail: ui("Θα διαβαστεί αφού γράψετε τον λογαριασμό.") };
        const list = await findLeftovers(await workflowControlPlaneCloudflare(ctx), account);
        return { state: "will_create", detail: list.length === 0 ? ui("Δεν υπάρχουν υπολείμματα.") : listLine(list) };
      },
      run: readList,
    },
    choose: {
      async plan() {
        return { state: "needs_you" };
      },
      async check(ctx, pasted) {
        const picked = chosenLeftovers(pasted ?? "", savedList(ctx));
        if (!picked) return { ok: false, detail: ui("Γράψτε μόνο αριθμούς της λίστας.") };
        return { ok: true, detail: picked.length === 0 ? ui("Δεν διαλέξατε τίποτα.") : picked.map((entry) => entry.name).join(", ") };
      },
    },
    // The typed word comes here, after the list and the choice are known, so it is given against the list it confirms.
    confirm: {
      async plan(ctx) {
        if (ctx.inputs.choose === undefined) return { state: "needs_you" };
        const picked = chosenOf(ctx);
        return { state: "needs_you", detail: picked.length === 0 ? ui("Δεν διαλέξατε τίποτα.") : ui("Θα αφαιρεθούν: {items}", { items: listLine(picked) }) };
      },
      async check(_ctx, pasted) {
        if (pasted?.trim() !== DESTRUCTIVE_CONFIRM_WORD) return { ok: false, detail: ui("Γράψτε τη λέξη «{word}».", { word: DESTRUCTIVE_CONFIRM_WORD }) };
        return { ok: true, detail: ui("Η διαγραφή επιβεβαιώθηκε.") };
      },
    },
    delete: {
      async plan() {
        return { state: "will_create" };
      },
      run: deleteChosen,
    },
    verify: {
      async plan() {
        return { state: "will_create" };
      },
      check: verifyGone,
    },
  },
};
