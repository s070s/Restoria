/**
 * What the four site operations of WP4 share (plan 35, DESIGN §3, as amended by §7): publish, status, rollback and
 * offline. Each one
 *
 * - reads the site's `deploy` block and refuses a site that was never set up (`requireProvisioned` ⇒
 *   `not_provisioned`);
 * - talks to Cloudflare only through `cloudflareClient` (read-only for a dry run or a status check) and runs
 *   `git` only through the injected runner, both wired to the site's audit log;
 * - builds its plan with `makePlan`, answers it while `confirm` is not `true`, and runs the steps
 *   (`runSteps`) only when `isConfirmedExecution` says the operator confirmed exactly that plan.
 *
 * Every dependency that reaches the outside world is injected (`OperationDeps`), so tests pass a fake `fetch` and
 * a fake command runner and no real network call is ever made.
 */
import {
  hasCloudflareAccess,
  isProvisioned,
  NO_CLOUDFLARE_ACCESS_SENTENCE,
  type DeployCloudflare,
  type DeployGithub,
  type SiteDeploy,
} from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { readSiteDeploy } from "../lib/sites";
import { appendAudit, appendAuditSafely, auditCalls, auditedRunner, type AuditOperation } from "./audit";
import { auditAction } from "./audit-actions";
import { publishError } from "./errors";
import { cloudflareClient, type CloudflareClient, type HttpFetch } from "./http";
import { redact } from "./redact";
import type { PublishCommandRunner } from "./run-command";
import type { PublishSecrets } from "./secrets";
import type { OperationRequest, PublishOperation, StepReport } from "./types";
import { formatOperatorDateTime } from "@/lib/site-time";
import { ui } from "@/lib/ui-text";

/** What an operation needs from the outside world: the provider `fetch` and the `git`/`gh` runner. */
export interface OperationDeps {
  /** The global `fetch` in production, a fake in tests. Also reads the live site's `/build-info.json`. */
  readonly fetch: HttpFetch;
  readonly run: PublishCommandRunner;
  /** The clock (tests fix it). */
  readonly now?: () => Date;
}

/** A site with a repository and a Worker: what every WP4 operation needs. */
export interface ProvisionedSite {
  readonly deploy: SiteDeploy;
  readonly github: DeployGithub;
  readonly cloudflare: DeployCloudflare;
  readonly accountId: string;
  readonly workerName: string;
  /** The Workers Builds trigger of `main` (P5): every set-up site has one, except a direct-deploy one (empty). */
  readonly triggerId: string;
}

/** Longest `planHash` or typed confirmation a request may carry (a sha-256 hex is 64). */
const MAX_REQUEST_TEXT = 200;

/**
 * The site's `deploy` block once «Πρώτη δημοσίευση…» finished (`isProvisioned`); `not_provisioned` otherwise. An
 * attached site whose Cloudflare account the settings' key cannot reach is refused with that reason: every caller
 * of this one talks to its Worker or its build.
 */
export function requireProvisioned(slug: string): ProvisionedSite {
  const deploy = readSiteDeploy(slug);
  if (deploy && isProvisioned(deploy) && !hasCloudflareAccess(deploy)) {
    throw publishError("not_provisioned", { reason: "no_cloudflare_access" }, NO_CLOUDFLARE_ACCESS_SENTENCE);
  }
  const worker = deploy ? workerOf(deploy) : null;
  if (!deploy || !isProvisioned(deploy) || !worker) throw publishError("not_provisioned");
  return worker;
}

/** The block as a `ProvisionedSite` when it names the repository, the Worker and its build trigger, else `null`. */
function workerOf(deploy: SiteDeploy): ProvisionedSite | null {
  const { github, cloudflare } = deploy;
  const workerName = cloudflare?.workerName;
  // A direct-deploy site (RS-SCALE-10) has no build trigger: it is built and uploaded from this PC.
  const triggerId = cloudflare?.buildTriggerId ?? (deploy.directDeploy ? "" : undefined);
  if (!github || !cloudflare || !workerName || triggerId === undefined) return null;
  return { deploy, github, cloudflare, accountId: cloudflare.accountId, workerName, triggerId };
}

/** What «Δημοσίευση» and «Λήψη αλλαγών» need: the repository, and the Worker when it is reachable. */
export interface PublishTarget {
  readonly deploy: SiteDeploy;
  readonly github: DeployGithub;
  /** `null` only for an attached site whose Cloudflare account the settings' key cannot reach. */
  readonly worker: ProvisionedSite | null;
}

/** `requireProvisioned` for publishing: an attached site is publishable with its repository alone (a push to `main`). */
export function requirePublishTarget(slug: string): PublishTarget {
  const deploy = readSiteDeploy(slug);
  if (deploy?.mode !== "attached") {
    const site = requireProvisioned(slug);
    return { deploy: site.deploy, github: site.github, worker: site };
  }
  if (!isProvisioned(deploy) || !deploy.github) throw publishError("not_provisioned");
  return { deploy, github: deploy.github, worker: workerOf(deploy) };
}

/** The operation's Cloudflare client, every call written to the site's audit log. */
export function operationCloudflare(
  slug: string,
  operation: PublishOperation,
  secrets: PublishSecrets,
  deps: OperationDeps,
  readOnly: boolean,
): CloudflareClient {
  return cloudflareClient({ token: secrets.cloudflareApiToken, fetch: deps.fetch, readOnly, onCall: auditCalls(slug, operation) });
}

/** The operation's command runner, every command written to the site's audit log. */
export function operationRunner(slug: string, operation: PublishOperation, deps: OperationDeps): PublishCommandRunner {
  return auditedRunner(slug, operation, deps.run);
}

/** The operator confirmed this plan: one audit line, before anything changes (the one wording of every operation);
 *  a test publish is recorded as `test: true`. */
export function auditConfirmation(slug: string, operation: AuditOperation, planHash: string, test: boolean = false): void {
  appendAudit(slug, { operation, action: auditAction.confirmed(), ok: true, detail: `plan ${planHash.slice(0, 12)}`, ...(test ? { test: true } : {}) });
}

export function nowOf(deps: OperationDeps): Date {
  return deps.now ? deps.now() : new Date();
}

function invalidField(field: string): SiteError {
  return new SiteError("invalid_request", 400, ui("Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα, επειδή λείπουν ή δεν είναι σωστά κάποια στοιχεία του."), {
    field,
  });
}

/** An optional boolean field; `invalid_request` naming it when it is something else. */
export function optionalBoolean(body: Record<string, unknown>, field: string): boolean | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw invalidField(field);
  return value;
}

function optionalText(body: Record<string, unknown>, field: string): string | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > MAX_REQUEST_TEXT) throw invalidField(field);
  return value;
}

/** The body as a record; `invalid_request` when it is not a JSON object. */
export function requestRecord(body: unknown): Record<string, unknown> {
  if (!isRecord(body)) throw invalidField("body");
  return body;
}

/** The fields every operation request may carry (`OperationRequest`), checked. */
export function parseOperationRequest(body: Record<string, unknown>): OperationRequest {
  return {
    confirm: optionalBoolean(body, "confirm"),
    planHash: optionalText(body, "planHash"),
    stepByStep: optionalBoolean(body, "stepByStep"),
    typedConfirmation: optionalText(body, "typedConfirmation"),
  };
}

/** A required string field matching `pattern`; `invalid_request` naming it otherwise. */
export function requiredText(body: Record<string, unknown>, field: string, pattern: RegExp): string {
  const value = body[field];
  if (typeof value !== "string" || !pattern.test(value)) throw invalidField(field);
  return value;
}

/** One step of an executed plan: its report, and the work when the plan said it will be done. */
export interface PlannedStep {
  readonly report: StepReport;
  readonly run?: () => Promise<void>;
}

/** The result of `runSteps`: the reports after running, and whether «Βήμα-βήμα» stopped it after one step. */
interface StepsOutcome {
  readonly steps: StepReport[];
  readonly stoppedEarly: boolean;
}

/**
 * The refusal `err`, with the steps reached so far in `details.steps` (DESIGN §2, WP0): the one wrapper of a failed
 * step for the operations and the provisioning runner. A non-`SiteError` is logged (redacted) and answered as
 * `io_error`.
 */
export function withSteps(err: unknown, steps: readonly StepReport[]): SiteError {
  if (err instanceof SiteError) return new SiteError(err.code, err.status, err.message, redact({ ...err.details, steps }));
  const reason = err instanceof Error ? (err.stack ?? err.message) : String(err);
  console.error("[restoria/publish]", redact(reason));
  return new SiteError(
    "io_error",
    500,
    ui("Ο τοπικός επεξεργαστής δεν μπόρεσε να ολοκληρώσει το βήμα. Τα βήματα που ολοκληρώθηκαν κρατιούνται· δοκιμάστε ξανά και η ενέργεια θα συνεχίσει από εκεί που σταμάτησε."),
    { steps: redact(steps) },
  );
}

/**
 * Run `work`; a failure that is not a `SiteError` (a malformed answer, an editor bug) is written to the site's audit
 * log («Αρχείο ενεργειών…») and answered as `withSteps` answers it, never as a disk problem. A `SiteError` passes.
 */
export async function auditingUnexpected<T>(slug: string, operation: AuditOperation, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof SiteError) throw err;
    const detail = err instanceof Error ? err.message : String(err);
    appendAudit(slug, { operation, action: auditAction.unexpectedError(), ok: false, detail });
    throw withSteps(err, []);
  }
}

/**
 * The audit line «step started» (`step` = the step's id): the running dialog reads the newest line with a step to
 * say «Βήμα N από M» (plan 62 H1), even for a step whose first call takes long.
 */
export function auditStepStarted(slug: string, operation: AuditOperation, stepId: string): void {
  appendAuditSafely(slug, { operation, step: stepId, action: auditAction.stepStarted(), ok: true });
}

/**
 * Run each step that has work, in order; the others keep their planned state. With `stepByStep` only the first
 * step with work runs. A failure is rethrown with the steps reached so far (the failed one `failed`). `onStepStart`
 * is told each step's id just before its work begins (the progress line in the audit log).
 */
export async function runSteps(planned: readonly PlannedStep[], stepByStep: boolean, onStepStart?: (stepId: string) => void): Promise<StepsOutcome> {
  const steps: StepReport[] = planned.map((step) => step.report);
  let ran = false;
  for (let index = 0; index < planned.length; index++) {
    const work = planned[index].run;
    if (!work) continue;
    if (ran && stepByStep) return { steps, stoppedEarly: true };
    onStepStart?.(steps[index].id);
    try {
      await work();
    } catch (err) {
      steps[index] = { ...steps[index], state: "failed" };
      throw withSteps(err, steps);
    }
    steps[index] = { ...steps[index], state: "done" };
    ran = true;
  }
  return { steps, stoppedEarly: false };
}

/** A date and time as the operator reads it (the one style of `formatOperatorDateTime`: Athens time), or `null`. */
export function operatorDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  if (Number.isNaN(Date.parse(iso))) return null;
  return formatOperatorDateTime(iso);
}
