/**
 * «Απόκρυψη από το κοινό…» and «Επανεμφάνιση στο κοινό…» (plan 35, DESIGN §3 «Offline», as amended by §7, WP4).
 *
 * Offline: the build trigger gets `RESTORIA_OFFLINE=true` (a build from the site's own `/admin` then does not
 * deploy), the Worker's workers.dev and preview addresses are switched off, every custom domain is detached (and
 * remembered in `detachedDomains` *before* it is detached, so a run that stops half-way loses none), and the site is
 * marked offline — «Δημοσίευση» and «Επαναφορά έκδοσης…» are refused until it is back. Nothing is deleted: the
 * Worker, its versions and the repository stay, and deleting them is the operator's own step in Cloudflare. Going
 * offline is refused (`busy`) while a build runs: it started with the old variable, so it would deploy and switch
 * workers.dev back on. Run again on an offline site, it plans whatever answers again (the status says so). An
 * attached site keeps its own build trigger: going offline is refused unless that trigger's deploy command reads
 * `RESTORIA_OFFLINE` (`TRIGGER_NOT_GATED_SENTENCE`); the editor never changes the trigger itself.
 *
 * Online: the reverse; a remembered domain whose zone is no longer in the site's account is left for
 * «Σύνδεση τομέα…» (a step «χρειάζεται εσάς») and stays remembered. A push made while offline (for example a
 * «Δημοσίευση» from another computer) was built without being deployed, so when the newest
 * Worker version is not the published commit or the newest build's, the online plan ends with a new build (N5).
 *
 * Both are planned first (GET calls only) and run when confirmed; the offline plan has destructive steps, so it
 * needs the site's slug typed. «Βήμα-βήμα» runs one step and answers the new plan.
 */
import { assertWritableSite, updateSiteDeploy } from "../lib/sites";
import { SiteError } from "../lib/site-error";
import { withSiteLock } from "./lock";
import type { CloudflareClient } from "./http";
import {
  auditConfirmation,
  operationCloudflare,
  parseOperationRequest,
  requestRecord,
  requireProvisioned,
  runSteps,
  type OperationDeps,
  type PlannedStep,
  type ProvisionedSite,
} from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import { requireSecrets } from "./secrets";
import type { OfflineRequest, OperationPlan, OperationResponse } from "./types";
import {
  attachDomain,
  detachDomain,
  listDomains,
  listVersions,
  listZones,
  readSubdomain,
  versionSha,
  writeSubdomain,
  zoneIdFor,
  type ScriptSubdomain,
  type WorkerDomain,
} from "./workers-api";
import { DEPLOY_COMMAND, honoursOfflineVariable, newestBuild, OFFLINE_VARIABLE, sameCommit } from "./builds";
import { publishError } from "./errors";
import { isBuildInProgress, listWorkerTriggers, readBuildVariable, recentBuilds, startBuild, syncBuildVariables } from "./provision-builds";
import { primaryAddress } from "./live-build-info";
import { ui } from "@/lib/ui-text";

export const OFFLINE_WARNING =
  "Ο ιστότοπος δεν θα είναι διαθέσιμος στους επισκέπτες. Ο Worker, οι εκδόσεις του και το αποθετήριο δεν διαγράφονται· με «Επανεμφάνιση στο κοινό…» ο ιστότοπος γίνεται ξανά διαθέσιμος. Η οριστική διαγραφή γίνεται μόνο από εσάς στο Cloudflare.";
export const ONLINE_WARNING =
  "Αν το περιεχόμενο άλλαξε όσο ο ιστότοπος ήταν κρυφός από το κοινό, επιλέξτε «Δημοσίευση» για να ενημερωθεί και ο δημοσιευμένος ιστότοπος.";
/** A build that started before `RESTORIA_OFFLINE` was set still deploys, and its deploy turns workers.dev back on. */
export const BUILD_RUNNING_SENTENCE =
  "Μια κατασκευή του ιστότοπου τρέχει αυτή τη στιγμή στο Cloudflare και, όταν τελειώσει, θα έκανε τον ιστότοπο ξανά διαθέσιμο. Τίποτα δεν άλλαξε· επιλέξτε ξανά «Απόκρυψη από το κοινό…» σε λίγα λεπτά, όταν τελειώσει.";
/**
 * An attached site whose own build trigger deploys every push to `main` whatever `RESTORIA_OFFLINE` says: going
 * offline would not hold. The trigger is the site's own, so the editor never changes it; the operator does.
 */
function triggerNotGatedSentence(): string {
  return ui("Η «Απόκρυψη από το κοινό…» δεν θα κρατούσε σε αυτόν τον ιστότοπο: η κατασκευή του στο Cloudflare δημοσιεύει κάθε νέα αποστολή στο GitHub χωρίς να ελέγχει τη μεταβλητή {offlineVariable}, οπότε ο ιστότοπος θα γινόταν ξανά διαθέσιμος. Τίποτα δεν άλλαξε. Στον πίνακα του Cloudflare (Workers → ο Worker του ιστότοπου → Settings → Build → Deploy command) βάλτε την εντολή {deployCommand} και επιλέξτε ξανά «Απόκρυψη από το κοινό…».", {
    offlineVariable: OFFLINE_VARIABLE,
    deployCommand: DEPLOY_COMMAND,
  });
}
export const TRIGGER_NOT_GATED_SENTENCE = triggerNotGatedSentence();
/** N5: content pushed while the site was offline goes live with a new build. */
export const OFFLINE_PUSH_BUILD_TITLE = "Νέα κατασκευή";
const MISSING_OFFLINE_FIELD ="Διαλέξτε αν ο ιστότοπος θα κρυφτεί από το κοινό ή θα εμφανιστεί ξανά στο κοινό.";

export function parseOfflineRequest(body: unknown): OfflineRequest {
  const record = requestRecord(body);
  if (typeof record.offline !== "boolean") throw new SiteError("invalid_request", 400, MISSING_OFFLINE_FIELD, { field: "offline" });
  return { ...parseOperationRequest(record), offline: record.offline };
}

/** What Cloudflare holds now. */
interface CurrentState {
  readonly subdomain: ScriptSubdomain;
  readonly domains: readonly WorkerDomain[];
  /** For going online: each remembered domain's zone in the site's account (`null` when it is not there). */
  readonly zones: ReadonlyMap<string, string | null>;
  /** `RESTORIA_OFFLINE` of the build trigger (`null` when unset). */
  readonly offlineVariable: string | null;
  /** For going online: a commit pushed while offline was built but never deployed (`undeployedPush`). */
  readonly needsBuild: boolean;
}

/**
 * Whether the published commit, or the newest build's, is not the newest Worker version's: a build that ran while
 * `RESTORIA_OFFLINE` was `true` uploaded nothing. GET only.
 */
async function undeployedPush(cf: CloudflareClient, site: ProvisionedSite): Promise<boolean> {
  const [versions, builds] = await Promise.all([
    listVersions(cf, site.accountId, site.workerName),
    recentBuilds(cf, site.accountId, site.workerName),
  ]);
  const newestVersion = versions[0];
  const deployedSha = newestVersion ? versionSha(newestVersion) : null;
  const pushedShas = [site.github.lastPublishedSha ?? null, newestBuild(builds)?.commitSha ?? null];
  return pushedShas.some((sha) => sha !== null && !sameCommit(sha, deployedSha));
}

async function readCurrentState(cf: CloudflareClient, site: ProvisionedSite, offline: boolean): Promise<CurrentState> {
  const [subdomain, domains, offlineVariable, needsBuild] = await Promise.all([
    readSubdomain(cf, site.accountId, site.workerName),
    listDomains(cf, site.accountId, site.workerName),
    readBuildVariable(cf, site.accountId, site.triggerId, OFFLINE_VARIABLE),
    offline ? Promise.resolve(false) : undeployedPush(cf, site),
  ]);
  const zones = new Map<string, string | null>();
  const attached = new Set(domains.map((domain) => domain.hostname));
  const toAttach = offline ? [] : site.deploy.detachedDomains.filter((hostname) => !attached.has(hostname));
  if (toAttach.length > 0) {
    const accountZones = await listZones(cf, site.accountId);
    for (const hostname of toAttach) zones.set(hostname, zoneIdFor(accountZones, hostname));
  }
  return { subdomain, domains, zones, offlineVariable, needsBuild };
}

function buildVariableStep(site: ProvisionedSite, state: CurrentState, cf: CloudflareClient, offline: boolean): PlannedStep {
  const title = offline ? ui("Παύση κατασκευών") : ui("Επανέναρξη κατασκευών");
  // Unset counts as "builds deploy", which is what a site that never went offline has.
  const done = (state.offlineVariable === "true") === offline;
  const run = async () => void (await syncBuildVariables(cf, site.accountId, site.triggerId, { [OFFLINE_VARIABLE]: String(offline) }));
  return { report: { id: offline ? "O1" : "N1", title, state: done ? "exists" : "will_create" }, run: done ? undefined : run };
}

/** Remember `hostname` in `detachedDomains` (kept once), before it is detached. */
function rememberDetached(slug: string, hostname: string): void {
  const current = requireProvisioned(slug).deploy.detachedDomains;
  if (!current.includes(hostname)) updateSiteDeploy(slug, { detachedDomains: [...current, hostname] });
}

function offlineSteps(slug: string, site: ProvisionedSite, state: CurrentState, cf: CloudflareClient): PlannedStep[] {
  const steps: PlannedStep[] = [buildVariableStep(site, state, cf, true)];
  const addressOff = !state.subdomain.enabled && !state.subdomain.previews_enabled;
  steps.push({
    report: {
      id: "O2",
      title: ui("Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)"),
      state: addressOff ? "exists" : "will_create",
      ...(addressOff ? {} : { destructive: true }),
    },
    run: addressOff ? undefined : () => writeSubdomain(cf, site.accountId, site.workerName, { enabled: false, previews_enabled: false }),
  });
  state.domains.forEach((domain, index) => {
    const detach = async () => {
      rememberDetached(slug, domain.hostname);
      await detachDomain(cf, site.accountId, domain.id);
    };
    steps.push({
      report: { id: `O3-${index + 1}`, title: ui("Αποσύνδεση τομέα"), state: "will_create", detail: domain.hostname, destructive: true },
      run: detach,
    });
  });
  const marked = site.deploy.offline;
  steps.push({
    report: { id: "O4", title: ui("Σήμανση ως κρυφού από το κοινό"), state: marked ? "exists" : "will_create" },
    run: marked ? undefined : async () => void updateSiteDeploy(slug, { offline: true }),
  });
  return steps;
}

function reattachInstructions(hostname: string): string {
  return ui("Ο τομέας {hostname} δεν βρέθηκε στον λογαριασμό Cloudflare του ιστότοπου, οπότε δεν συνδέθηκε ξανά. Προσθέστε τον στον λογαριασμό και συνδέστε τον με «Σύνδεση τομέα…».", { hostname });
}

/**
 * N2: workers.dev on again — except for a site with its own domain, which answers there only («Σύνδεση τομέα…» turned
 * workers.dev off for good, plan 62); its domain comes back with N3.
 */
function workersDevOnlineStep(site: ProvisionedSite, state: CurrentState, cf: CloudflareClient): PlannedStep {
  const title = ui("Άνοιγμα της προσωρινής διεύθυνσης (workers.dev)");
  if (site.deploy.domain) {
    const detail = ui("Μένει κλειστή: ο ιστότοπος απαντά στον τομέα {domain}.", { domain: site.deploy.domain });
    return { report: { id: "N2", title, state: "skipped", detail } };
  }
  const addressOn = state.subdomain.enabled;
  return {
    report: { id: "N2", title, state: addressOn ? "exists" : "will_create" },
    run: addressOn ? undefined : () => writeSubdomain(cf, site.accountId, site.workerName, { enabled: true, previews_enabled: false }),
  };
}

function onlineSteps(slug: string, site: ProvisionedSite, state: CurrentState, cf: CloudflareClient): PlannedStep[] {
  const steps: PlannedStep[] = [buildVariableStep(site, state, cf, false), workersDevOnlineStep(site, state, cf)];
  const leftForYou: string[] = [];
  site.deploy.detachedDomains.forEach((hostname, index) => {
    const id = `N3-${index + 1}`;
    const title = ui("Σύνδεση τομέα");
    if (!state.zones.has(hostname)) {
      steps.push({ report: { id, title, state: "exists", detail: hostname } });
      return;
    }
    const zoneId = state.zones.get(hostname);
    if (!zoneId) {
      leftForYou.push(hostname);
      steps.push({ report: { id, title, state: "needs_you", detail: hostname, manual: { instructions: reattachInstructions(hostname) } } });
      return;
    }
    steps.push({
      report: { id, title, state: "will_create", detail: hostname },
      run: () => attachDomain(cf, site.accountId, site.workerName, hostname, zoneId),
    });
  });
  const settled = !site.deploy.offline && site.deploy.detachedDomains.length === leftForYou.length;
  steps.push({
    report: { id: "N4", title: ui("Σήμανση ως δημοσιευμένου"), state: settled ? "exists" : "will_create" },
    run: settled ? undefined : async () => void updateSiteDeploy(slug, { offline: false, detachedDomains: leftForYou }),
  });
  // After N1: the build must start once builds deploy again.
  if (state.needsBuild) {
    steps.push({
      report: { id: "N5", title: OFFLINE_PUSH_BUILD_TITLE, state: "will_create" },
      run: async () => void (await startBuild(cf, site.accountId, site.triggerId)),
    });
  }
  return steps;
}

/** Going offline waits for a running build: it would deploy with the old `RESTORIA_OFFLINE` (`busy`). GET only. */
async function refuseWhileBuilding(cf: CloudflareClient, site: ProvisionedSite): Promise<void> {
  if (await isBuildInProgress(cf, site.accountId, site.workerName)) throw publishError("busy", { reason: "build_running" }, BUILD_RUNNING_SENTENCE);
}

/**
 * An attached site goes offline only when its own build trigger skips the deploy while `RESTORIA_OFFLINE` is
 * `true`; a trigger that is not found counts as one that does not. Restoria's own sites have that trigger. GET only.
 */
async function refuseUngatedTrigger(cf: CloudflareClient, site: ProvisionedSite): Promise<void> {
  if (site.deploy.mode !== "attached") return;
  const triggers = await listWorkerTriggers(cf, site.accountId, site.workerName);
  const trigger = triggers.find((candidate) => candidate.uuid === site.triggerId);
  if (trigger && honoursOfflineVariable(trigger)) return;
  throw new SiteError("invalid_request", 409, TRIGGER_NOT_GATED_SENTENCE, { reason: "trigger_not_gated" });
}

/** The steps for `offline`, from what Cloudflare holds now; `cf` is the client their work will use. */
async function plannedSteps(slug: string, offline: boolean, reader: CloudflareClient, writer: CloudflareClient): Promise<{ site: ProvisionedSite; steps: PlannedStep[] }> {
  const site = requireProvisioned(slug);
  const state = await readCurrentState(reader, site, offline);
  return { site, steps: offline ? offlineSteps(slug, site, state, writer) : onlineSteps(slug, site, state, writer) };
}

function planOf(slug: string, offline: boolean, steps: readonly PlannedStep[]): OperationPlan {
  return makePlan(
    "offline",
    slug,
    steps.map((step) => step.report),
    [offline ? OFFLINE_WARNING : ONLINE_WARNING],
  );
}

/** Plan (and, confirmed, run) taking the site offline or bringing it back (see the module comment). */
export async function setSiteOffline(slug: string, request: OfflineRequest, deps: OperationDeps): Promise<OperationResponse> {
  assertWritableSite(slug);
  requireProvisioned(slug);
  const secrets = await requireSecrets();
  const reader = operationCloudflare(slug, "offline", secrets, deps, true);
  const writer = operationCloudflare(slug, "offline", secrets, deps, false);
  // Planned and run under the lock: what runs is exactly the plan the operator confirmed.
  return withSiteLock(slug, "offline", async () => {
    if (request.offline) {
      const current = requireProvisioned(slug);
      await refuseUngatedTrigger(reader, current);
      await refuseWhileBuilding(reader, current);
    }
    const { site, steps } = await plannedSteps(slug, request.offline, reader, writer);
    const plan = planOf(slug, request.offline, steps);
    if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };
    auditConfirmation(slug, "offline", plan.planHash);
    const outcome = await runSteps(steps, request.stepByStep === true);
    if (outcome.stoppedEarly) {
      const next = await plannedSteps(slug, request.offline, reader, reader);
      return { kind: "plan", plan: planOf(slug, request.offline, next.steps) };
    }
    return { kind: "done", operation: "offline", slug, steps: outcome.steps, warnings: plan.warnings, url: primaryAddress(site.deploy) };
  });
}
