/**
 * «Επαναφορά προηγούμενης μηχανής…» (RS-UPG-SAFE): a site goes back to the engine it ran before its last upgrade.
 * Only an engine whose live pages the compare verified is a target (`engineHistory`). The tree is made as an
 * upgrade's (`prepareSiteTree`), with the earlier engine and the site's content as it is now, always built on this
 * computer, and sent as a new commit on top of `main`: never a forced push.
 */
import { formatHistoryDate } from "@/lib/history";
import { ui } from "@/lib/ui-text";
import { appendEngineHistory, markRolledBack, previousVerifiedEngine, type EngineHistoryEntry } from "../lib/deploy-settings";
import { readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { localBuildVariables } from "./builds";
import { isCompareHeld } from "./compare-store";
import { uploadAndRecord } from "./direct-deploy";
import { publishError } from "./errors";
import { primaryAddress } from "./live-build-info";
import { withSiteLock } from "./lock";
import { auditConfirmation, parseOperationRequest, requestRecord } from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import type { OperationRequest, OperationResponse, StepReport } from "./types";
import {
  defaultUpgradeDeps,
  makeSiteContext,
  prepareSiteTree,
  publishRecord,
  pushEngineCommit,
  readEngineForRollback,
  resetAfterRun,
  upgradableDeploy,
  UPGRADE_BUILD_WARNING,
  type PreparedUpgrade,
  type SiteContext,
  type UpgradeDeps,
} from "./upgrade";

export { previousVerifiedEngine };

const ROLLBACK_COMMIT_PREFIX = "chore(engine): back to restoria ";
const SHA7 = 7;
const NO_PREVIOUS_SENTENCE = "Δεν υπάρχει προηγούμενη έκδοση της μηχανής που να ελέγχθηκε δημοσιευμένη.";

function rollbackSteps(ctx: SiteContext, target: EngineHistoryEntry): StepReport[] {
  const current7 = ctx.deploy.github?.engineSha?.slice(0, SHA7) ?? "";
  const target7 = target.engineSha.slice(0, SHA7);
  const message = `${ROLLBACK_COMMIT_PREFIX}${target7}`;
  return [
    {
      id: "R1",
      title: ui("Έκδοση μηχανής"),
      state: "will_create",
      detail: ui("Από {current7} πίσω στην {target7}, που ελέγχθηκε δημοσιευμένη στις {date}.", { current7, target7, date: formatHistoryDate(target.at) }),
    },
    {
      id: "R2",
      title: ui("Αποστολή των αλλαγών στο GitHub"),
      state: "will_create",
      detail: ui("Καταχώριση «{message}» στο {repo}.", { message, repo: ctx.repo }),
    },
  ];
}

/** The confirmed run: built here, pushed on top of `main`, recorded with the earlier engine not yet checked again. */
async function sendEarlierEngine(ctx: SiteContext, deps: UpgradeDeps, target: EngineHistoryEntry, prepared: PreparedUpgrade): Promise<string> {
  await deps.checkLogin(ctx.slug);
  if (ctx.deploy.directDeploy && !deps.deployDirect) throw publishError("not_provisioned", { slug: ctx.slug, reason: "no_direct_deploy" });
  await deps.buildSite(ctx.dir, { variables: localBuildVariables(ctx.deploy) });
  const pushedSha = await pushEngineCommit(ctx, `${ROLLBACK_COMMIT_PREFIX}${target.engineSha.slice(0, SHA7)}`, "the earlier engine");
  // Read again: a publish that ended just before this run took the lock recorded its own commit.
  const recorded = readSiteDeploy(ctx.slug);
  const entry = { engineSha: target.engineSha, siteCommit: pushedSha, at: new Date().toISOString(), verifiedLive: null };
  updateSiteDeploy(ctx.slug, {
    github: {
      engineSha: target.engineSha,
      engineHistory: appendEngineHistory(markRolledBack(recorded?.github?.engineHistory, target), entry),
      ...publishRecord(recorded, prepared.mainSha, pushedSha),
      ...(prepared.formDestination ? { formDestination: prepared.formDestination } : {}),
      // The live compare found the pages of the engine this return replaced: its result no longer describes the site.
      liveCompare: null,
    },
  });
  const { cloudflare, directDeploy, offline } = ctx.deploy;
  // A direct-deploy site has no Workers Builds trigger: the pushed tree is built and uploaded here.
  if (directDeploy && deps.deployDirect && cloudflare?.workerName) {
    await uploadAndRecord(ctx.slug, deps.deployDirect, ctx.dir, { accountId: cloudflare.accountId, workerName: cloudflare.workerName, commitSha: pushedSha, offline, buildVariables: localBuildVariables(ctx.deploy) });
  }
  return pushedSha;
}

/** The body of the route's request, checked as every operation's. Throws `invalid_request`. */
export function parseEngineRollbackRequest(body: unknown): OperationRequest {
  return parseOperationRequest(requestRecord(body));
}

/** The plan of going back one engine, or (confirmed) the executed return. */
export async function rollbackEngine(slug: string, request: OperationRequest, deps: UpgradeDeps): Promise<OperationResponse> {
  // The live compare runs without the site's lock for many minutes: a return to an earlier engine now would make it report false differences.
  if (isCompareHeld(slug)) throw publishError("busy", { slug });
  const deploy = upgradableDeploy(slug);
  const target = previousVerifiedEngine(deploy);
  if (!target) throw publishError("checks_failed", { reason: "no_previous_engine" }, ui(NO_PREVIOUS_SENTENCE));
  // The engine checkout stays the source: the earlier commit is read from its history.
  const engine = await readEngineForRollback(deps, target.engineSha);
  return withSiteLock(slug, "engine_rollback", async () => {
    const ctx = makeSiteContext(slug, deploy, engine, deps);
    try {
      // An earlier engine's content schema is not this editor's: its own build checks the content.
      const prepared = await prepareSiteTree(ctx, { engineCommit: target.engineSha, checkContent: false });
      const steps = rollbackSteps(ctx, target);
      const plan = makePlan("engine_rollback", slug, steps, [UPGRADE_BUILD_WARNING]);
      if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };
      auditConfirmation(slug, "engine_rollback", plan.planHash);
      await sendEarlierEngine(ctx, deps, target, prepared);
      const done = plan.steps.map((step): StepReport => ({ ...step, state: "done" }));
      return { kind: "done", operation: "engine_rollback", slug, steps: done, warnings: plan.warnings, url: primaryAddress(deploy) };
    } finally {
      await resetAfterRun(ctx);
    }
  });
}

/** `rollbackEngine` with the editor's real dependencies. */
export async function engineRollbackSite(slug: string, request: OperationRequest, given?: UpgradeDeps): Promise<OperationResponse> {
  // The site's own refusal (unpublished, offline, linked, unknown) comes before the settings' refusal, as in «Αναβάθμιση μηχανής…» (`upgradeSiteOutcome`); AUD-08-b-001.
  // `rollbackEngine` keeps its own check because tests call it directly.
  upgradableDeploy(slug);
  return rollbackEngine(slug, request, given ?? (await defaultUpgradeDeps()));
}
