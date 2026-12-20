/**
 * The work of «Καθαρισμός παλιών κλειδιών Cloudflare» (RS-AUTO-03-e, definition `lib/workflow-cp-cleanup.ts`).
 *
 * Never offered for deletion: the editor's own key, a key that looks like one Cloudflare's Workers Builds made for
 * a site's build (its name says «build», or it holds «Memberships Read», which only those carry), an editor deploy key
 * (`restoria-deploy-…`) and any key a site's record names as its deploy key: deleting one would stop that site's builds.
 * The same exclusion is read again just before each delete. The numbered list is kept in the run (ids and names only), so the numbers the Owner writes
 * mean what was shown; before each delete the key is read again and a changed name stops the step.
 */
import { SiteError } from "../lib/site-error";
import { CP_KEY_CLEANUP } from "../lib/workflow-cp-cleanup";
import { ui } from "@/lib/ui-text";
import type { CloudflareClient } from "./http";
import { DEPLOY_KEY_PREFIX, sitesInUse } from "./leftovers";
import { requireSecrets } from "./secrets";
import { deleteUserToken, listUserTokens, ownTokenId, readUserToken, type UserToken } from "./user-tokens";
import { workflowCloudflare } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

interface Candidate {
  readonly number: number;
  readonly id: string;
  readonly name: string;
}

const BUILD_NAME = /build/i;
const BUILD_ONLY_GROUP = "Memberships Read";
const NONE_LEFT = "Δεν υπάρχουν άλλα κλειδιά για διαγραφή.";

function looksLikeBuildKey(token: UserToken): boolean {
  if (BUILD_NAME.test(token.name)) return true;
  return token.policies.some((policy) => policy.permission_groups.some((group) => group.name === BUILD_ONLY_GROUP));
}

/** A key a live site may build with: a build key, an editor `restoria-deploy-…` user key, or one a site's record names. */
function isSiteKey(token: UserToken): boolean {
  if (looksLikeBuildKey(token)) return true;
  if (token.name.startsWith(DEPLOY_KEY_PREFIX)) return true;
  return sitesInUse("").keyIds.has(token.id);
}

async function client(ctx: WorkflowStepContext): Promise<CloudflareClient> {
  return workflowCloudflare(ctx, (await requireSecrets()).cloudflareApiToken);
}

/** The keys the Owner may delete, numbered from 1 in Cloudflare's order. */
async function candidates(cf: CloudflareClient): Promise<{ list: Candidate[]; protectedCount: number }> {
  const own = await ownTokenId(cf);
  const others = (await listUserTokens(cf)).filter((token) => token.id !== own);
  const offered = others.filter((token) => !isSiteKey(token));
  return { list: offered.map((token, index) => ({ number: index + 1, id: token.id, name: token.name })), protectedCount: others.length - offered.length };
}

function listLine(list: readonly Candidate[], protectedCount: number): string {
  const lines = list.map((candidate) => `${candidate.number}. ${candidate.name}`);
  const kept = protectedCount > 0 ? [ui("Δεν εμφανίζονται {count} κλειδιά build των ιστότοπων.", { count: protectedCount })] : [];
  return [...lines, ...kept].join(" · ");
}

/** The run's saved list (`list` step output). */
function savedList(ctx: WorkflowStepContext): Candidate[] {
  const text = ctx.inputs.candidates;
  if (!text) return [];
  const parsed: unknown = JSON.parse(text);
  return Array.isArray(parsed) ? (parsed as Candidate[]) : [];
}

/** The numbers the Owner wrote, each one of the list; `null` when one is not. */
function chosen(text: string, list: readonly Candidate[]): Candidate[] | null {
  // «0» means "delete nothing" (as in the leftovers workflow).
  const numbers = [...new Set(text.split(",").map((part) => Number(part.trim())))].filter((number) => number !== 0);
  const picked = numbers.map((number) => list.find((candidate) => candidate.number === number));
  return picked.every((candidate) => candidate !== undefined) ? (picked as Candidate[]) : null;
}

async function deleteChosen(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const picked = chosen(ctx.inputs.choose ?? "", savedList(ctx));
  if (!picked) throw new SiteError("invalid_request", 400, ui("Οι αριθμοί δεν αντιστοιχούν στη λίστα· ξεκινήστε τη ροή ξανά."));
  if (picked.length === 0) return { detail: ui("Δεν διαγράφηκε κανένα κλειδί από τον επεξεργαστή."), outputs: { deleted: "[]" } };
  const cf = await client(ctx);
  const own = await ownTokenId(cf);
  const deleted: string[] = [];
  for (const candidate of picked) {
    if (candidate.id === own) throw new SiteError("invalid_request", 400, ui("Το κλειδί του επεξεργαστή δεν διαγράφεται."));
    const current = await readUserToken(cf, candidate.id);
    if (!current) continue;
    if (current.name !== candidate.name) {
      throw new SiteError("invalid_request", 409, ui("Το κλειδί «{name}» άλλαξε από την ώρα της λίστας· ξεκινήστε τη ροή ξανά.", { name: candidate.name }));
    }
    // The same exclusion as the list, read again: a site may have started to use the key since.
    if (isSiteKey(current)) {
      throw new SiteError("invalid_request", 409, ui("Το κλειδί «{name}» άλλαξε ή το χρησιμοποιεί πια ιστότοπος· ξεκινήστε τη ροή ξανά.", { name: candidate.name }));
    }
    await deleteUserToken(cf, candidate.id);
    deleted.push(candidate.id);
  }
  return {
    detail: ui("Διαγράφηκαν: {names}.", { names: picked.map((candidate) => candidate.name).join(", ") }),
    outputs: { deleted: JSON.stringify(deleted) },
  };
}

async function verifyGone(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const deleted: unknown = JSON.parse(ctx.inputs.deleted ?? "[]");
  const ids = Array.isArray(deleted) ? (deleted as string[]) : [];
  const left = (await listUserTokens(await client(ctx))).filter((token) => ids.includes(token.id));
  if (left.length === 0) return { ok: true, detail: ui("Κανένα από τα διαγραμμένα κλειδιά δεν υπάρχει πια.") };
  return { ok: false, detail: ui("Υπάρχουν ακόμη: {names}.", { names: left.map((token) => token.name).join(", ") }) };
}

/** Steps after the list are needed only when there is something to delete. */
async function onlyWithCandidates(ctx: WorkflowStepContext, state: "needs_you" | "will_create") {
  const { list } = await candidates(await client(ctx));
  return list.length === 0 ? { state: "skipped" as const, detail: ui(NONE_LEFT) } : { state };
}

export const CP_KEY_CLEANUP_IMPL: WorkflowImplementation = {
  definition: CP_KEY_CLEANUP,
  handlers: {
    list: {
      async plan(ctx) {
        const { list, protectedCount } = await candidates(await client(ctx));
        if (list.length === 0) return { state: "exists", detail: ui(NONE_LEFT) };
        return { state: "will_create", detail: listLine(list, protectedCount) };
      },
      async run(ctx) {
        const { list, protectedCount } = await candidates(await client(ctx));
        return { detail: list.length === 0 ? ui(NONE_LEFT) : listLine(list, protectedCount), outputs: { candidates: JSON.stringify(list) } };
      },
    },
    choose: {
      plan: (ctx) => onlyWithCandidates(ctx, "needs_you"),
      async check(ctx, pasted) {
        const picked = chosen(pasted ?? "", savedList(ctx));
        if (!picked) return { ok: false, detail: ui("Γράψτε μόνο αριθμούς της λίστας.") };
        return { ok: true, detail: picked.map((candidate) => candidate.name).join(", ") };
      },
    },
    delete: { plan: (ctx) => onlyWithCandidates(ctx, "will_create"), run: deleteChosen },
    verify: { plan: (ctx) => onlyWithCandidates(ctx, "will_create"), check: verifyGone },
  },
};
