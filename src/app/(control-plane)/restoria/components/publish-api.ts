/**
 * The browser side of the publishing routes (plan 35, DESIGN §2/§3/§7, WP7): one small function per request, each
 * answering the value or the Greek sentence to show (`requestJson` of `site-api`, the same rules: JSON bodies, the
 * route's own sentence on a refusal, «δεν απαντά» when nothing answered).
 *
 * - `POST /restoria/api/sites/<slug>/{provision|publish|rollback|offline|upgrade}` answer an `OperationResponse`
 *   (`{kind: "plan"}` for a dry run, `{kind: "done"}` once run); a refusal keeps its body, so the dialog can show
 *   `details.plan` (`plan_changed`) or `details.steps` (a step that failed).
 * - `POST …/status` answers a `PublishStatus`; `GET …/rollback` the versions to choose from; `POST …/rebuild` is
 *   «Νέα κατασκευή» (a build that failed or never started, built again).
 * - The backup restore («Επαναφορά από GitHub…», DESIGN §7, package B9) follows the same plan/confirm flow.
 * - «Αναβάθμιση όλων…» (plan 40) asks `GET|POST /restoria/api/upgrade-all` for the run the editor keeps.
 *
 * Imports only types from the server modules: this module ships to the browser.
 */
import type { UpgradeAllAction, UpgradeAllAnswer } from "../lib/bulk-upgrade";
import type { HandoverUndo } from "../lib/client-rules";
import type { Colleague } from "../lib/colleague-rules";
import type { GoPublicAnswer, GoPublicApplied } from "../lib/go-public";
import type { HandoverChecks, HandoverFacts, HandoverVerification, LinkPreviewCheck } from "../lib/handover";
import type { MissingReport } from "../lib/missing-copy";
import type { PublishOverview, SitePublishInfo } from "../lib/publish-copy";
import type { AuditEntry } from "../publish/audit";
import type { SavedCompare } from "../publish/compare-store";
import { upgradeDifferences } from "../publish/page-signature";
import type { SecretsStatus } from "../publish/secrets";
import type { CloudflareAccountChoice } from "../publish/settings-check";
import type { RollbackVersion } from "../publish/site-rollback";
import type { StatusAnswer } from "../publish/site-status";
import type { OperationRequest, OperationResponse, PublishOperation } from "../publish/types";
import { describeRequestFailure } from "@/lib/publish-status";
import { requestJson, type ApiResultWithBody } from "./site-api";

/** The operations a dialog runs with a plan and a confirmation (`status` is read-only and has its own call). */
export type PlannedOperation = Exclude<PublishOperation, "status">;

/** One Worker version «Επαναφορά έκδοσης…» offers (the rollback route's `GET`), and the status answer with its
 *  post-deploy report: the server's own types, so the two sides cannot drift apart. */
export type { RollbackVersion } from "../publish/site-rollback";
export type { StatusAnswer } from "../publish/site-status";

/** «Επαναφορά από GitHub…»: every site restored from its `restoria-draft` branch (DESIGN §7, WP9). */
export const BACKUP_RESTORE_PATH = "/restoria/api/backup/restore";

function operationPath(slug: string, operation: PublishOperation | "audit" | "handover" | "brevo-key" | "rebuild" | "missing"): string {
  // The one route whose folder name is not the operation's: a path takes a dash.
  const folder = operation === "engine_rollback" ? "engine-rollback" : operation;
  return `/restoria/api/sites/${encodeURIComponent(slug)}/${folder}`;
}

function isOperationResponse(body: Record<string, unknown>): boolean {
  return body.kind === "plan" || body.kind === "done" || body.kind === "differences";
}

/** A dry run (`confirm` absent) or, with `{confirm: true, planHash}`, the run itself. */
export function operationRequest(
  slug: string,
  operation: PlannedOperation,
  body: OperationRequest & Record<string, unknown>,
): Promise<ApiResultWithBody<OperationResponse>> {
  return requestJson(operationPath(slug, operation), { method: "POST", body }, (answer) => answer as unknown as OperationResponse, isOperationResponse);
}

/**
 * The site's saved compare of the live pages, as the differences screen reads it, to look at only (no plan, so no
 * plan hash). The compare ran after the deploy: its «before» side is the live site, so the pictures change places and
 * «Πριν» is the build checked before the push, «Μετά» the live page.
 */
export async function liveDifferencesRequest(slug: string): Promise<ApiResultWithBody<OperationResponse>> {
  const path = `${operationPath(slug, "upgrade")}/compare`;
  const read = await requestJson(path, { method: "GET" }, (answer) => answer as unknown as SavedCompare, (body) => body.kind === "live");
  if (!read.ok) return read;
  const saved = upgradeDifferences(slug, "", read.value);
  const pages = saved.pages.map((page) => ({ ...page, before: page.after, after: page.before }));
  return { ok: true, value: { kind: "differences", differences: { ...saved, pages, live: true } } };
}

/** What «Κλειδί Brevo…» is told: a Brevo key on the Worker, its Turnstile check ready, and (after a save) a publish due. */
export interface BrevoKeyAnswer {
  readonly set: boolean;
  readonly turnstile: boolean;
  readonly publishNeeded: boolean;
}

function brevoKeyAnswer(answer: Record<string, unknown>): BrevoKeyAnswer {
  return { set: answer.set === true, turnstile: answer.turnstile === true, publishNeeded: answer.publishNeeded === true };
}

/** «Κλειδί Brevo…»: whether the site's Worker already has its Brevo key and Turnstile check (names only, never a value). */
export function brevoKeyStatusRequest(slug: string): Promise<ApiResultWithBody<BrevoKeyAnswer>> {
  return requestJson(operationPath(slug, "brevo-key"), { method: "GET" }, brevoKeyAnswer);
}

/** «Αποθήκευση» of «Κλειδί Brevo…»: the Turnstile check, then the key, go to the site's Worker; never a value back. */
export function saveBrevoKeyRequest(slug: string, key: string): Promise<ApiResultWithBody<BrevoKeyAnswer>> {
  return requestJson(operationPath(slug, "brevo-key"), { method: "POST", body: { key: key.trim() } }, brevoKeyAnswer);
}

/** «Μόνο έλεγχος Turnstile» of «Κλειδί Brevo…»: the check alone (no Brevo key) goes to the site's Worker and document. */
export function saveTurnstileOnlyRequest(slug: string): Promise<ApiResultWithBody<{ turnstile: boolean; publishNeeded: boolean }>> {
  return requestJson(operationPath(slug, "brevo-key"), { method: "POST", body: { turnstileOnly: true } }, (answer) => ({
    turnstile: answer.turnstile === true,
    publishNeeded: answer.publishNeeded === true,
  }));
}

/** «Επαναφορά από GitHub…», plan or run. */
export function backupRestoreRequest(body: OperationRequest): Promise<ApiResultWithBody<OperationResponse>> {
  return requestJson(BACKUP_RESTORE_PATH, { method: "POST", body }, (answer) => answer as unknown as OperationResponse, isOperationResponse);
}

/** «Αναβάθμιση όλων…» (plan 40): the run the editor keeps (`publish/upgrade-queue.ts`). */
const UPGRADE_ALL_PATH = "/restoria/api/upgrade-all";

function isUpgradeAllAnswer(body: Record<string, unknown>): boolean {
  return "run" in body && "nextInMs" in body;
}

/** «Αναβάθμιση όλων…»: the run as it stands (nothing changes). */
export function upgradeAllStatusRequest(): Promise<ApiResultWithBody<UpgradeAllAnswer>> {
  return requestJson(UPGRADE_ALL_PATH, { method: "GET" }, (answer) => answer as unknown as UpgradeAllAnswer, isUpgradeAllAnswer);
}

/** «Αναβάθμιση όλων…»: a new check, the next step, the upgrades, «Διακοπή» or «Συνέχεια». */
export function upgradeAllRequest(action: UpgradeAllAction): Promise<ApiResultWithBody<UpgradeAllAnswer>> {
  return requestJson(UPGRADE_ALL_PATH, { method: "POST", body: { action } }, (answer) => answer as unknown as UpgradeAllAnswer, isUpgradeAllAnswer);
}

/** «Κατάσταση δημοσίευσης…». */
export function statusRequest(slug: string, report = false): Promise<ApiResultWithBody<StatusAnswer>> {
  return requestJson(
    operationPath(slug, "status"),
    { method: "POST", body: report ? { report: true } : {} },
    (answer) => answer as unknown as StatusAnswer,
    (answer) => typeof answer.badge === "string",
  );
}

/** «Νέα κατασκευή» (plan 62 item 20): the published commit built again; answers `{kind: "done"}` with U3 running. */
export function rebuildRequest(slug: string): Promise<ApiResultWithBody<OperationResponse>> {
  return requestJson(operationPath(slug, "rebuild"), { method: "POST", body: {} }, (answer) => answer as unknown as OperationResponse, isOperationResponse);
}

/** The versions «Επαναφορά έκδοσης…» offers, newest first. */
export function rollbackVersionsRequest(slug: string): Promise<ApiResultWithBody<RollbackVersion[]>> {
  return requestJson(
    operationPath(slug, "rollback"),
    { method: "GET" },
    (answer) => answer.versions as RollbackVersion[],
    (answer) => Array.isArray(answer.versions),
  );
}

/** «Αρχείο ενεργειών…»: the newest lines of the site's audit log. */
export function auditRequest(slug: string): Promise<ApiResultWithBody<AuditEntry[]>> {
  return requestJson(operationPath(slug, "audit"), { method: "GET" }, (answer) => answer.entries as AuditEntry[]);
}

/** «Τι λείπει πριν τη δημοσίευση» (RS-UX-FIX-04): the pre-publish checks of the site's files, no key needed. */
export function missingRequest(slug: string): Promise<ApiResultWithBody<MissingReport>> {
  return requestJson(
    operationPath(slug, "missing"),
    { method: "GET" },
    (answer) => answer.missing as MissingReport,
    (answer) => typeof answer.missing === "object" && answer.missing !== null,
  );
}

/** «Οδηγός παράδοσης…»: what its steps are built from (plan 36 task 6), read from disk only. */
export function handoverRequest(slug: string): Promise<ApiResultWithBody<HandoverFacts>> {
  return requestJson(operationPath(slug, "handover"), { method: "GET" }, (answer) => answer.facts as HandoverFacts);
}

/** «Οδηγός παράδοσης…», the Turnstile step: the Owner's tick (`confirmed: false` clears it); the editor asks nothing of Cloudflare. */
export function confirmTurnstileRequest(slug: string, confirmed: boolean): Promise<ApiResultWithBody<string[]>> {
  return requestJson(`${operationPath(slug, "handover")}/turnstile`, { method: "POST", body: { confirmed } }, (answer) => answer.hosts as string[]);
}

/** «Δημοσίευση στο Google…»: what the action would do now (`GET`, nothing written). */
export function goPublicPlanRequest(slug: string): Promise<ApiResultWithBody<GoPublicAnswer>> {
  return requestJson(`${operationPath(slug, "handover")}/go-public`, { method: "GET" }, (answer) => answer.answer as GoPublicAnswer);
}

/** «Δημοσίευση στο Google…», the press: unticks «Εκτός μηχανών αναζήτησης» in the site's document; a missing precondition is refused with its sentence. */
export function goPublicRequest(slug: string): Promise<ApiResultWithBody<GoPublicApplied>> {
  return requestJson(`${operationPath(slug, "handover")}/go-public`, { method: "POST", body: {} }, (answer) => answer.answer as GoPublicApplied);
}

/** The undo of the press, when the «Δημοσίευση» it led to was closed, refused or failed: `revision` is the press's own save; the tick goes back on only while the document is still at it. */
export function goPublicUndoRequest(slug: string, revision: number): Promise<ApiResultWithBody<true>> {
  return requestJson(`${operationPath(slug, "handover")}/go-public`, { method: "DELETE", body: { revision } }, () => true);
}

/** «Έλεγχος παράδοσης» of «Οδηγός παράδοσης…»: every machine-checkable line of ACCESS-MODEL §0b, GET calls only. */
export function handoverVerifyRequest(slug: string): Promise<ApiResultWithBody<HandoverVerification>> {
  return requestJson(
    `${operationPath(slug, "handover")}/verify`,
    { method: "POST", body: {} },
    (answer) => answer.verification as HandoverVerification,
    (answer) => typeof answer.verification === "object" && answer.verification !== null,
  );
}

/** «Προεπισκόπηση συνδέσμου» of «Οδηγός παράδοσης…»: the live home page's Open Graph tags and share image, GET calls only. */
export function handoverPreviewRequest(slug: string): Promise<ApiResultWithBody<LinkPreviewCheck>> {
  return requestJson(
    `${operationPath(slug, "handover")}/preview`,
    { method: "POST", body: {} },
    (answer) => answer.preview as LinkPreviewCheck,
    (answer) => typeof answer.preview === "object" && answer.preview !== null,
  );
}

/** «Οδηγός παράδοσης…»: the attached domain's live checks (HTTPS, workers.dev, Google TXT), GET calls only. */
export function handoverChecksRequest(slug: string): Promise<ApiResultWithBody<HandoverChecks>> {
  return requestJson(
    `${operationPath(slug, "handover")}/checks`,
    { method: "POST", body: {} },
    (answer) => answer.checks as HandoverChecks,
    (answer) => typeof answer.checks === "object" && answer.checks !== null,
  );
}

/** «Πακέτο παράδοσης» (todo p06-11): the pack to save. It changes no client (UXF-20). */
interface HandoverPackAnswer {
  readonly fileName: string;
  /** The plain text file («Λήψη ως αρχείο κειμένου (.txt)»). */
  readonly text: string;
  /** The printable page («Εκτύπωση πακέτου παράδοσης…»). */
  readonly html: string;
}

export function handoverPackRequest(slug: string): Promise<ApiResultWithBody<HandoverPackAnswer>> {
  return requestJson(operationPath(slug, "handover"), { method: "POST", body: {} }, (answer) => ({
    fileName: String(answer.fileName),
    text: String(answer.text),
    html: String(answer.html),
  }));
}

/** «Οδηγός παράδοσης…»: the Owner's tick of a step written on the client's record (`lawyer`, `mail`); answers every step recorded now. */
export function handoverStepRequest(slug: string, step: string, done: boolean): Promise<ApiResultWithBody<string[]>> {
  return requestJson(`${operationPath(slug, "handover")}/steps`, { method: "POST", body: { step, done } }, (answer) => answer.recorded as string[]);
}

/**
 * «Έλεγχος online»: asks the editor to record its own live answer on the client's record. The body carries no answer: the server
 * makes its own status read and decides; answers every step recorded now.
 */
export function handoverOnlineRequest(slug: string): Promise<ApiResultWithBody<string[]>> {
  return requestJson(`${operationPath(slug, "handover")}/steps`, { method: "POST", body: { step: "online" } }, (answer) => answer.recorded as string[]);
}

/** What «Σήμανση ως παραδομένο» answers: how many clients changed, and what «Αναίρεση» sends back to put them as they were. */
interface HandedOverAnswer {
  readonly changed: number;
  readonly undo: HandoverUndo;
}

/** «Σήμανση ως παραδομένο»: refused (409, with the open steps) while a step of the checklist is open. */
export function handedOverRequest(slug: string): Promise<ApiResultWithBody<HandedOverAnswer>> {
  return requestJson(`${operationPath(slug, "handover")}/handed-over`, { method: "POST", body: {} }, (answer) => ({
    changed: Number(answer.changed),
    undo: answer.undo as HandoverUndo,
  }));
}

/** «Αναίρεση» of «Σήμανση ως παραδομένο»: the clients and the guide task go back as they were. */
export function undoHandedOverRequest(slug: string, undo: HandoverUndo): Promise<ApiResultWithBody<true>> {
  return requestJson(`${operationPath(slug, "handover")}/handed-over`, { method: "DELETE", body: { undo } }, () => true as const);
}

/** Each site's publishing facts (or only `slug`'s) and the settings' status, from disk only. */
export function publishOverviewRequest(slug?: string): Promise<ApiResultWithBody<PublishOverview>> {
  const path = slug === undefined ? "/restoria/api/publish-overview" : `/restoria/api/publish-overview?slug=${encodeURIComponent(slug)}`;
  return requestJson(path, { method: "GET" }, (answer) => ({
    settings: answer.settings as SecretsStatus,
    sites: answer.sites as PublishOverview["sites"],
    disk: (answer.disk as PublishOverview["disk"]) ?? null,
  }));
}

/**
 * `slug`'s publishing facts read again from disk, or `fallback` when they cannot be read. A dialog opened from another
 * one (the «Οδηγός παράδοσης…» buttons) starts from them: a test publish made meanwhile ticks «Δοκιμαστική
 * δημοσίευση» in the next «Δημοσίευση» (test handover finding 12).
 */
export async function freshPublishInfo(slug: string, fallback: SitePublishInfo): Promise<SitePublishInfo> {
  const result = await publishOverviewRequest(slug);
  const fresh = result.ok ? result.value.sites[slug] : undefined;
  return fresh ?? fallback;
}

/** What is stored (never the key). */
export function settingsRequest(): Promise<ApiResultWithBody<SecretsStatus>> {
  return requestJson("/restoria/api/publish-settings", { method: "GET" }, (answer) => answer.settings as SecretsStatus);
}

/** «Αποθήκευση». An empty key keeps the stored one (it is then not sent at all). */
export function saveSettingsRequest(input: {
  cloudflareApiToken: string;
  githubOrg: string;
  expectedGithubLogin: string;
}): Promise<ApiResultWithBody<SecretsStatus>> {
  const body: Record<string, string> = { githubOrg: input.githubOrg.trim(), expectedGithubLogin: input.expectedGithubLogin.trim() };
  if (input.cloudflareApiToken.trim()) body.cloudflareApiToken = input.cloudflareApiToken;
  return requestJson("/restoria/api/publish-settings", { method: "POST", body }, (answer) => answer.settings as SecretsStatus);
}

const COLLEAGUES_PATH = "/restoria/api/publish-settings/colleagues";

/** «Συνεργάτες»: the stored list (plan 39 task 1). */
export function colleaguesRequest(): Promise<ApiResultWithBody<Colleague[]>> {
  return requestJson(COLLEAGUES_PATH, { method: "GET" }, (answer) => answer.colleagues as Colleague[], (answer) => Array.isArray(answer.colleagues));
}

/** «Αποθήκευση» of «Συνεργάτες»: the whole list replaces the stored one; a wrong row is refused with its sentence. */
export function saveColleaguesRequest(colleagues: readonly Colleague[]): Promise<ApiResultWithBody<Colleague[]>> {
  return requestJson(
    COLLEAGUES_PATH,
    { method: "POST", body: { colleagues } },
    (answer) => answer.colleagues as Colleague[],
    (answer) => Array.isArray(answer.colleagues),
  );
}

/** What the accounts route answers when no publishing key is stored: «not set up yet», an expected state. */
const NOT_CONFIGURED_CODE = "not_configured";
const NOT_CONFIGURED_STATUS = 409;

/**
 * «Λογαριασμός Cloudflare»: the accounts the stored key reaches. With no key stored the route would refuse with 409,
 * which the browser logs as a console error in every dialog that asks; the settings (always answered) are asked
 * first, and that same `not_configured` refusal is answered here without the request.
 */
export async function accountsRequest(): Promise<ApiResultWithBody<CloudflareAccountChoice[]>> {
  const settings = await settingsRequest();
  if (settings.ok && !settings.value.configured) {
    const message = describeRequestFailure(NOT_CONFIGURED_STATUS, { error: NOT_CONFIGURED_CODE });
    return { ok: false, status: NOT_CONFIGURED_STATUS, code: NOT_CONFIGURED_CODE, message, body: null };
  }
  return requestJson("/restoria/api/publish-settings/accounts", { method: "GET" }, (answer) => answer.accounts as CloudflareAccountChoice[]);
}
