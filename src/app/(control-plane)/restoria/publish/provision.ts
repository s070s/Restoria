/**
 * The provisioning runner (plan 35, DESIGN §2, work package WP3): «Πρώτη δημοσίευση…» and its «Έλεγχος και
 * επισκευή» — `POST /restoria/api/sites/[slug]/provision`. (The owner-editing steps A1–A6 went with `/admin`, plan 62.)
 *
 * 1. Without `confirm` it is a dry run: every step is inspected with **GET calls only** (`readOnly` clients; the
 *    only command allowed is `gh auth token`), and the plan is answered with its `planHash`.
 * 2. With `{confirm: true, planHash}` the site's lock is taken, the plan is built again and must have the same hash
 *    (`isConfirmedExecution`, else `plan_changed`); then each step that is not «υπάρχει ήδη» runs, in order. A step
 *    that needs the operator stops the run there (the rest «παραλείφθηκε»), and so does a refusal (its
 *    `details.steps` lists the steps reached). Running the operation again resumes: every step is list-then-create.
 * 3. «Βήμα-βήμα» (`stepByStep`) runs only the next step and answers the new plan; after the last step it is done.
 *
 * Every provider call and command is written to the site's audit log (`audit.ts`), with the step it belongs to.
 * Nothing secret is ever in a plan, an answer, an audit line or `site.json` (`redact`, and the deploy key's value
 * goes from the request straight to Cloudflare).
 */
import { ACCOUNT_ID } from "../lib/deploy-settings";
import { SiteError } from "../lib/site-error";
import { engineRoot, readSite, readSiteDeploy, siteDir, validateSiteSlug } from "../lib/sites";
import { appendAudit, auditCalls, auditedRunner } from "./audit";
import { auditAction } from "./audit-actions";
import { publishError } from "./errors";
import { cloudflareClient, githubClient, type HttpFetch } from "./http";
import { withSiteLock } from "./lock";
import { auditConfirmation, auditStepStarted, optionalBoolean, parseOperationRequest, requestRecord, withSteps } from "./operation-base";
import { primaryAddress } from "./live-build-info";
import { isConfirmedExecution, makePlan } from "./plan";
import { colleagueEmails } from "../lib/colleagues";
import { colleagueSteps } from "./provision-colleagues";
import type { DirectDeployer } from "./direct-deploy";
import { engineMainForResume, engineMoved } from "./provision-resend";
import { PROVISION_STEPS, siteUrl, type ProvisionContext, type ProvisionStep, type StepCheck } from "./provision-steps";
import { parseDoctorBuildKey } from "./doctor-build-key";
import { redact } from "./redact";
import type { PublishCommand, PublishCommandRunner } from "./run-command";
import { readGithubToken, requireSecrets } from "./secrets";
import { checksFailed, TEST_PUBLISH_WARNING, type PrePublishChecks } from "./site-publish";
import type { FontStore } from "./store-fonts";
import type { ExternalCallRecord, OperationResponse, ProvisionRequest, StepReport } from "./types";
import { onlyGitAndGh } from "./working-copy";
import { ui } from "@/lib/ui-text";

export type ProvisionInput = ProvisionRequest;

interface ProvisionDeps {
  /** The global `fetch` in production, a fake in tests. */
  readonly fetch: HttpFetch;
  /** `runCommand` in production, a fake (or real git on temp folders) in tests. */
  readonly run: PublishCommandRunner;
  /** WP5's pre-publish checks, the same as «Δημοσίευση» runs: the first push (P6) publishes the content too. */
  readonly checks: PrePublishChecks;
  /** Stores the site's Google fonts in the first push (P6), as «Δημοσίευση» does (`store-fonts.ts`); left out, none. */
  readonly storeFonts?: FontStore;
  /** Builds the pushed working copy and uploads it: P7 of a direct-deploy site (RS-SCALE-10); left out, such a site is refused at P7. */
  readonly deployDirect?: DirectDeployer;
  /** The engine checkout to seed from; default `engineRoot()`. */
  readonly enginePath?: string;
  /** The wait for the first build to be listed (P7): default `BUILD_POLL_ATTEMPTS` × `BUILD_POLL_INTERVAL_MS`. */
  readonly pollAttempts?: number;
  readonly pollIntervalMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
}

/**
 * About three minutes for Cloudflare to list the first build (plan 62 H1): P7 then hands over to the status, and a
 * push whose build is still not listed gets one started by hand.
 */
const BUILD_POLL_ATTEMPTS = 36;
const BUILD_POLL_INTERVAL_MS = 5_000;

export const FIRST_BUILD_WARNING =
  "Η πρώτη κατασκευή στο Cloudflare διαρκεί συνήθως 4–5 λεπτά. Δεν χρειάζεται να την περιμένετε εδώ: μόλις ξεκινήσει, την παρακολουθεί η «Κατάσταση δημοσίευσης…» και μπορείτε να συνεχίσετε τη δουλειά σας.";
/**
 * A first push with clean checks is the real publish (plan 39 task 2b): one confirmation sets the site up and puts the
 * client's site online; the first build is the safety step, since Cloudflare deploys only a build that succeeded.
 */
export const ONE_PASS_WARNING =
  "Οι έλεγχοι πέρασαν: με μία επιβεβαίωση ο ιστότοπος στήνεται και δημοσιεύεται κανονικά, με τα στοιχεία του πελάτη. Πρώτα κατασκευάζεται στο Cloudflare· αν η κατασκευή αποτύχει, τίποτα δεν δημοσιεύεται και βλέπετε τον λόγο.";
export const STOPPED_FOR_YOU_WARNING =
  "Η ενέργεια σταμάτησε σε ένα βήμα που χρειάζεται εσάς. Κάντε ό,τι γράφει το βήμα και πατήστε ξανά την ίδια εντολή· θα συνεχίσει από εκεί που σταμάτησε.";

const INVALID_ACCOUNT =
  "Επιλέξτε τον λογαριασμό Cloudflare του ιστότοπου: το αναγνωριστικό του έχει 32 χαρακτήρες (αριθμούς και γράμματα a έως f).";
const DRY_RUN_COMMAND =
  "Ο έλεγχος των βημάτων προσπάθησε να εκτελέσει εντολή που αλλάζει κάτι. Πρόκειται για σφάλμα του επεξεργαστή· τίποτα δεν άλλαξε.";
const ATTACHED_NOT_PROVISIONED =
  "Αυτός ο ιστότοπος συνδέθηκε όπως ήταν, με τον δικό του Worker και την κατασκευή του στο Cloudflare, οπότε δεν ρυθμίζεται από εδώ. Η «Δημοσίευση» λειτουργεί κανονικά.";

function otherAccountSentence(accountId: string): string {
  return ui("Ο ιστότοπος είναι ήδη συνδεδεμένος με άλλον λογαριασμό Cloudflare ({accountId}). Επιλέξτε αυτόν τον λογαριασμό· η μεταφορά σε άλλον λογαριασμό δεν γίνεται από εδώ.", { accountId });
}

function invalid(field: string, message: string): SiteError {
  return new SiteError("invalid_request", 400, message, { field });
}

/** The request body as `ProvisionInput` (the confirmation fields as every operation checks them); `invalid_request`
 *  (with `details.field`) otherwise. */
export function parseProvisionRequest(body: unknown): ProvisionInput {
  const record = requestRecord(body);
  const accountId = typeof record.accountId === "string" ? record.accountId.trim().toLowerCase() : "";
  if (!ACCOUNT_ID.test(accountId)) throw invalid("accountId", INVALID_ACCOUNT);
  const test = optionalBoolean(record, "test");
  const doctorBuildKey = parseDoctorBuildKey(record);
  return { accountId, ...parseOperationRequest(record), ...(test !== undefined ? { test } : {}), ...(doctorBuildKey ? { doctorBuildKey } : {}) };
}

/** A dry run may only read the GitHub token: any other command is refused before it starts. */
function dryRunRunner(run: PublishCommandRunner): PublishCommandRunner {
  return async (command: PublishCommand) => {
    const readsToken = command.command === "gh" && command.args[0] === "auth" && command.args[1] === "token";
    if (!readsToken) throw new SiteError("invalid_request", 500, DRY_RUN_COMMAND, { command: command.command });
    return run(command);
  };
}

/** The steps of this request: P0–P8 (no P2 since plan 62), and C1 while «Συνεργάτες» has someone in it (plan 39). */
function stepsFor(ctx: ProvisionContext): readonly ProvisionStep[] {
  return [...PROVISION_STEPS, ...colleagueSteps(ctx.colleagueEmails)];
}

/** The site, checked: valid slug, exists, local (a linked site is never published from here), same account. */
function loadSite(slug: string, accountId: string) {
  validateSiteSlug(slug);
  const site = readSite(slug);
  if (site.readOnly) throw new SiteError("read_only", 403, ui("Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο και δεν δημοσιεύεται από τον επεξεργαστή."));
  const deploy = readSiteDeploy(slug);
  // An attached site already has its Worker and its build; setting one up here would make a second one.
  if (deploy?.mode === "attached") {
    throw new SiteError("invalid_request", 400, ATTACHED_NOT_PROVISIONED, { reason: "attached" });
  }
  const saved = deploy?.cloudflare?.accountId;
  if (saved && saved !== accountId) throw invalid("accountId", otherAccountSentence(saved));
  return { revision: site.meta.revision, siteId: site.meta.siteId, deploy };
}

interface Session {
  readonly ctx: ProvisionContext;
  /** The step the next provider call belongs to, for the audit log. */
  readonly audit: { step: string };
}

/** Clients, runner and facts for one dry run (`readOnly`) or one execution. */
async function openSession(slug: string, input: ProvisionInput, deps: ProvisionDeps, readOnly: boolean): Promise<Session> {
  const { revision, siteId, deploy } = loadSite(slug, input.accountId);
  const secrets = await requireSecrets();
  const audit = { step: "P0" };
  const onCall = (record: ExternalCallRecord) => auditCalls(slug, "provision", audit.step)(record);
  const allowed = onlyGitAndGh(deps.run);
  // One runner for the session: the settings' GitHub key is read once, each command logged with the step at its time.
  const audited: PublishCommandRunner = auditedRunner(slug, "provision", allowed, audit);
  const run = readOnly ? dryRunRunner(audited) : audited;
  const githubToken = await readGithubToken(run, secrets.expectedGithubLogin);
  const enginePath = deps.enginePath ?? engineRoot();
  // A local read of the engine checkout, allowed in a dry run too (the publish checks read it the same way).
  const engineMain = await engineMainForResume(deploy, audited, enginePath);
  const ctx: ProvisionContext = {
    slug,
    accountId: input.accountId,
    secrets,
    cf: cloudflareClient({ token: secrets.cloudflareApiToken, fetch: deps.fetch, readOnly, onCall }),
    gh: githubClient({ token: githubToken, fetch: deps.fetch, readOnly, onCall }),
    run,
    fetch: deps.fetch,
    siteFolder: siteDir(slug),
    revision,
    siteId,
    deploy,
    enginePath,
    engineMain,
    colleagueEmails: colleagueEmails(),
    test: input.test === true,
    storeFonts: deps.storeFonts,
    deployDirect: deps.deployDirect,
    poll: { maxAttempts: deps.pollAttempts ?? BUILD_POLL_ATTEMPTS, intervalMs: deps.pollIntervalMs ?? BUILD_POLL_INTERVAL_MS, sleep: deps.sleep },
    onCall,
    ...(input.doctorBuildKey ? { doctorBuildKey: input.doctorBuildKey } : {}),
    note: (action, ok, detail) => appendAudit(slug, { operation: "provision", step: audit.step, action, ok, ...(detail ? { detail } : {}) }),
    facts: {},
  };
  return { ctx, audit };
}

function report(step: ProvisionStep, check: Pick<StepCheck, "detail" | "manual">, state: StepReport["state"]): StepReport {
  return { id: step.id, title: step.title, state, detail: check.detail, ...(check.manual ? { manual: check.manual } : {}) };
}

/** What a step after one that needs the operator says: it is checked once that one is done. */
export const NOT_CHECKED_YET = "Θα ελεγχθεί όταν ολοκληρωθεί το προηγούμενο βήμα που χρειάζεται εσάς.";

/**
 * Inspect the steps in order (GET only), up to the first one that needs the operator: the later ones are not
 * checked («παραλείφθηκε»). They usually depend on it — an account the key cannot reach answers every later call
 * with a refusal, which would hide the instructions the operator needs.
 */
async function inspectAll(session: Session, steps: readonly ProvisionStep[]): Promise<StepCheck[]> {
  const checks: StepCheck[] = [];
  for (const step of steps) {
    if (checks.some((check) => check.state === "needs_you")) {
      checks.push({ state: "skipped", detail: NOT_CHECKED_YET });
      continue;
    }
    session.audit.step = step.id;
    checks.push(await step.inspect(session.ctx));
  }
  return checks;
}

function buildPlan(slug: string, steps: readonly ProvisionStep[], checks: readonly StepCheck[], checkWarnings: readonly string[], test: boolean, direct: boolean) {
  const reports = steps.map((step, index) => report(step, checks[index], checks[index].state));
  const firstBuild = checks[steps.findIndex((step) => step.id === "P7")];
  // A direct-deploy site is built and uploaded in this run: nothing builds on Cloudflare for the status to follow.
  const warnings = firstBuild && firstBuild.state !== "exists" && !direct ? [...checkWarnings, FIRST_BUILD_WARNING] : [...checkWarnings];
  return makePlan("provision", slug, reports, warnings, test);
}

/**
 * When this run will push the site's content for the first time (P6 «θα δημιουργηθεί»), the blocking pre-publish
 * checks run first, exactly as before a «Δημοσίευση» (a test publish's too): a blocking finding is `checks_failed`
 * before any write. The warnings to show above the plan, a test publish's own line first. A push that brings the
 * engine's newer `main` (`bringsEngine`) leaves out the «older engine» warning: after it the site builds with it.
 */
async function contentChecks(
  slug: string,
  steps: readonly ProvisionStep[],
  checks: readonly StepCheck[],
  deps: ProvisionDeps,
  options: { test: boolean; bringsEngine: boolean },
): Promise<readonly string[]> {
  const seed = checks[steps.findIndex((step) => step.id === "P6")];
  if (seed?.state !== "will_create") return [];
  const result = await deps.checks(slug, options);
  if (result.blocking.length > 0) throw checksFailed(result);
  return options.test ? [TEST_PUBLISH_WARNING, ...result.warnings] : [ONE_PASS_WARNING, ...result.warnings];
}

/** The plan of `checks`, with the content checks a first push needs. */
async function planOf(session: Session, input: ProvisionInput, steps: readonly ProvisionStep[], checks: readonly StepCheck[], deps: ProvisionDeps) {
  const test = input.test === true;
  const slug = session.ctx.slug;
  const checkOptions = { test, bringsEngine: engineMoved(session.ctx) };
  const warnings = await contentChecks(slug, steps, checks, deps, checkOptions);
  return buildPlan(slug, steps, checks, warnings, test, session.ctx.deploy?.directDeploy === true);
}

/** Run the confirmed plan; see the module comment. */
async function execute(
  slug: string,
  input: ProvisionInput,
  session: Session,
  steps: readonly ProvisionStep[],
  checks: StepCheck[],
  deps: ProvisionDeps,
): Promise<OperationResponse> {
  const reports: StepReport[] = [];
  const skipRest = (from: number) => {
    for (const step of steps.slice(from)) reports.push(report(step, { detail: "" }, "skipped"));
  };
  let stopped = false;
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index];
    const check = checks[index];
    // «Δεν χρειάζεται» (a direct-deploy site's P3 and P5) needs no work, like a step that exists.
    if (check.state === "exists" || check.state === "skipped") {
      reports.push(report(step, check, check.state));
      continue;
    }
    if (check.state === "needs_you") {
      reports.push(report(step, check, "needs_you"));
      skipRest(index + 1);
      stopped = true;
      break;
    }
    session.audit.step = step.id;
    auditStepStarted(slug, "provision", step.id);
    let outcome;
    try {
      outcome = await step.execute(session.ctx);
    } catch (err) {
      reports.push(report(step, check, "failed"));
      skipRest(index + 1);
      appendAudit(slug, { operation: "provision", step: step.id, action: auditAction.stepFailed(), ok: false });
      throw withSteps(err, reports);
    }
    reports.push(report(step, outcome, outcome.state));
    if (outcome.state === "needs_you") {
      skipRest(index + 1);
      stopped = true;
      break;
    }
    // «Βήμα-βήμα»: one step, then the new plan (inspected again, GET only), unless that was the last step with
    // work: then the run finishes like a full one (the later steps already exist).
    const workLeft = checks.slice(index + 1).some((later) => later.state !== "exists" && later.state !== "skipped");
    if (input.stepByStep && workLeft) {
      const nextChecks = await inspectAll(session, steps);
      return { kind: "plan", plan: await planOf(session, input, steps, nextChecks, deps) };
    }
  }
  const warnings = stopped ? [STOPPED_FOR_YOU_WARNING] : [];
  appendAudit(slug, { operation: "provision", action: stopped ? auditAction.provisionStopped() : auditAction.provisionFinished(), ok: true });
  return { kind: "done", operation: "provision", slug, steps: redact(reports), warnings, url: doneAddress(slug, session.ctx) };
}

/** The finished run's address: the site's domain once one is connected (a repair run), else its workers.dev one. */
function doneAddress(slug: string, ctx: ProvisionContext): string | null {
  const deploy = readSiteDeploy(slug);
  return (deploy ? primaryAddress(deploy) : null) ?? siteUrl(ctx);
}

/**
 * «Πρώτη δημοσίευση…» for `slug`: the plan (dry run), or the confirmed plan executed. Refusals are `SiteError`s.
 */
export async function provisionSite(slug: string, input: ProvisionInput, deps: ProvisionDeps): Promise<OperationResponse> {
  if (input.confirm !== true) {
    const session = await openSession(slug, input, deps, true);
    const steps = stepsFor(session.ctx);
    const checks = await inspectAll(session, steps);
    return { kind: "plan", plan: await planOf(session, input, steps, checks, deps) };
  }
  return withSiteLock(slug, "provision", async () => {
    const session = await openSession(slug, input, deps, false);
    const steps = stepsFor(session.ctx);
    const checks = await inspectAll(session, steps);
    const plan = await planOf(session, input, steps, checks, deps);
    isConfirmedExecution(input, plan);
    auditConfirmation(slug, "provision", plan.planHash, input.test === true);
    return execute(slug, input, session, steps, checks, deps);
  });
}

