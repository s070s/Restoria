/**
 * The publishing contracts (plan 35, DESIGN §2/§3, work package WP0): what every site operation
 * (`POST /restoria/api/sites/[slug]/{provision|publish|status|rollback|offline|upgrade}`) is asked and answers,
 * the state of one step of its plan, and the new refusal codes.
 *
 * The one flow every operation follows (DESIGN §2 «Dry-run/confirm»):
 * 1. the editor sends the request with `confirm` absent or `false` ⇒ the route answers `{kind: "plan", plan}`,
 *    built from GET calls only (`cloudflareClient({readOnly: true})`), each step «υπάρχει ήδη» /
 *    «θα δημιουργηθεί» / «χρειάζεται εσάς», plus its `planHash` (`plan.ts`);
 * 2. the operator confirms ⇒ the same request with `{confirm: true, planHash}`; the route rebuilds the plan and
 *    refuses with `plan_changed` when the hash differs (`isConfirmedExecution`), else runs it and answers
 *    `{kind: "done", …}`;
 * 3. any refusal is a `SiteError` (`lib/site-error.ts`), answered by `siteErrorResponse` as
 *    `{error, message, …details}`; a failed step puts the steps reached so far in `details.steps`.
 *
 * Nothing here touches the disk or the network, so a dashboard component may import its values.
 */
import type { BuildState } from "./builds";
import type { FieldLink } from "./field-places";

/** The site operations of DESIGN §3, one route each; `invite` is «Πρόσκληση συνεργατών…» (plan 39). */
export const PUBLISH_OPERATIONS = ["provision", "publish", "status", "rollback", "offline", "upgrade", "engine_rollback", "domain", "invite"] as const;
export type PublishOperation = (typeof PUBLISH_OPERATIONS)[number];

/**
 * The refusal codes the publishing routes add to the local host's (DESIGN §3). Each has its Greek sentence in
 * `LOCAL_SENTENCES` (`src/lib/publish-status.ts`; its test compares this list with `LOCAL_ERROR_CODES`), and
 * `SiteErrorCode` includes them, so a `SiteError` carries them to the editor like any other local refusal.
 */
export const PUBLISH_ERROR_CODES = [
  "not_configured",
  "provider_auth",
  "provider_error",
  "remote_changed",
  "checks_failed",
  "busy",
  "offline",
  "not_provisioned",
  "engine_dirty",
  "plan_changed",
] as const;
export type PublishErrorCode = (typeof PUBLISH_ERROR_CODES)[number];

/** The HTTP status each code is answered with: 502 when Cloudflare or GitHub refused or failed, 409 for a state
 *  that must change first, 422 for content the checks refused. */
export const PUBLISH_ERROR_STATUS: Readonly<Record<PublishErrorCode, number>> = {
  not_configured: 409,
  provider_auth: 502,
  provider_error: 502,
  remote_changed: 409,
  checks_failed: 422,
  busy: 409,
  offline: 409,
  not_provisioned: 409,
  engine_dirty: 409,
  plan_changed: 409,
};

// ---------------------------------------------------------------------------------------------------------
// Requests

/** What every operation request carries besides its own fields. */
export interface OperationRequest {
  /** `true` executes; absent or `false` only plans (GET calls only). */
  readonly confirm?: boolean;
  /** The `planHash` of the plan the operator confirmed; required with `confirm: true`. */
  readonly planHash?: string;
  /** «Βήμα-βήμα»: run only the next pending step, then answer the new plan. */
  readonly stepByStep?: boolean;
  /** Type-to-confirm for a destructive operation: the site's slug, typed by the operator. `isConfirmedExecution`
   *  refuses a plan with a `destructive` step without it. */
  readonly typedConfirmation?: string;
}

/**
 * «Δοκιμαστική δημοσίευση»: the checks about the client's own data are only
 * warnings, the published copy gets test images, and an indexable site is refused (`publish/checks.ts`).
 */
interface TestPublishRequest {
  readonly test?: boolean;
}

/** «Πρώτη δημοσίευση…»: the site's own Cloudflare account, picked in «Λογαριασμός Cloudflare». */
export interface ProvisionRequest extends OperationRequest, TestPublishRequest {
  readonly accountId: string;
  /** The Doctor's build key, pasted (plan 66): checked and registered by P3, never stored or answered. */
  readonly doctorBuildKey?: string;
}

/** «Δημοσίευση»; `rebuild` is «Νέα κατασκευή» (build again although nothing changed). */
export interface PublishRequest extends OperationRequest, TestPublishRequest {
  readonly rebuild?: boolean;
}

/** «Επαναφορά έκδοσης…»: the Cloudflare version to serve at 100 %. */
export interface RollbackRequest extends OperationRequest {
  readonly versionId: string;
}

/** «Απόκρυψη από το κοινό…» (`offline: true`) or «Επανεμφάνιση στο κοινό…» (`offline: false`). */
export interface OfflineRequest extends OperationRequest {
  readonly offline: boolean;
}

/** «Αναβάθμιση μηχανής…» for one site («…σε όλους…» is the dashboard asking each site in turn). */
export interface UpgradeRequest extends OperationRequest {
  /** The `differencesHash` the Owner accepted: exactly those differing views may be sent. */
  readonly acceptDifferences?: string;
}

/** The upgrade stopped because pages of the upgraded build look different: nothing was sent. */
export interface UpgradeDifferences {
  readonly operation: "upgrade";
  readonly slug: string;
  readonly planHash: string;
  readonly differencesHash: string;
  /** How many page views were compared. */
  readonly views: number;
  /** The differing views; `before` and `after` are the pictures' file names in the compare's folder. */
  readonly pages: readonly { readonly path: string; readonly width: number; readonly scheme: "light" | "dark"; readonly before: string; readonly after: string }[];
  /** The Greek labels of the allowed differences that were set aside. */
  readonly allowed: readonly string[];
  /** `true` for the live compare's: its pictures are in the live folder. */
  readonly live?: boolean;
}

// ---------------------------------------------------------------------------------------------------------
// Plans and steps

/** Where one step stands: the first three in a plan, the rest while or after it runs. */
export const STEP_STATES = ["exists", "will_create", "needs_you", "running", "done", "failed", "skipped"] as const;
type StepState = (typeof STEP_STATES)[number];

/** The Greek label of each step state (DESIGN §2 for the first three). */
export const STEP_STATE_LABELS: Readonly<Record<StepState, string>> = {
  exists: "υπάρχει ήδη",
  will_create: "θα δημιουργηθεί",
  needs_you: "χρειάζεται εσάς",
  running: "σε εξέλιξη",
  done: "έγινε",
  failed: "απέτυχε",
  skipped: "παραλείφθηκε",
};

/**
 * The same states for an operation whose steps create nothing — they send, switch, detach or disable (publish,
 * offline, rollback, upgrade, restore): «θα δημιουργηθεί» there would tell the operator the opposite of the truth.
 */
const ACTION_STEP_STATE_LABELS: Readonly<Record<StepState, string>> = {
  ...STEP_STATE_LABELS,
  exists: "έχει ήδη γίνει",
  will_create: "θα γίνει",
};

/** A step's state as the dialog shows it: DESIGN §2's words for provisioning, neutral ones for everything else. */
export function stepStateLabel(state: StepState, operation: PublishOperation | null): string {
  return operation === "provision" ? STEP_STATE_LABELS[state] : ACTION_STEP_STATE_LABELS[state];
}

/** A step the operator has to do by hand (DESIGN §2 step H): what, and where. */
export interface ManualAction {
  /** Full Greek sentences. */
  readonly instructions: string;
  readonly url?: string;
}

/** One step of an operation, as the editor lists it. Every text is Greek and passed through `redact()`. */
export interface StepReport {
  /** Stable per operation, e.g. `"P3"` (DESIGN §2's step numbers). */
  readonly id: string;
  /** What the step does, in Greek («Κλειδί κατασκευής του ιστότοπου»). */
  readonly title: string;
  readonly state: StepState;
  /** What exists or will be created, in Greek (a name or an id, never a secret). */
  readonly detail?: string;
  /** The step deletes, detaches or replaces something: the editor asks for type-to-confirm. */
  readonly destructive?: boolean;
  /** Set when `state` is `needs_you`. */
  readonly manual?: ManualAction;
}

/** A dry run's answer: what would happen, and the hash the confirmation must send back. */
export interface OperationPlan {
  readonly operation: PublishOperation;
  readonly slug: string;
  readonly steps: readonly StepReport[];
  /** Greek sentences shown above the steps (e.g. «συνήθως 2–3 λεπτά κατασκευής ανά ιστότοπο»). */
  readonly warnings: readonly string[];
  /** The fields the warnings name, for «Μετάβαση» (publish only; not part of `planHash`). */
  readonly warningFields?: readonly FieldLink[];
  /** `planHash` of `operation`, `slug` and the steps (`plan.ts`). */
  readonly planHash: string;
  /** A test publish («Δοκιμαστική δημοσίευση»); absent otherwise. */
  readonly test?: boolean;
}

/** An executed operation's answer. */
export interface OperationDone {
  readonly operation: PublishOperation;
  readonly slug: string;
  readonly steps: readonly StepReport[];
  readonly warnings: readonly string[];
  /** The site's address after the operation, when it has one. */
  readonly url: string | null;
  /** «Λήψη αλλαγών»: the local document was replaced, nothing was published (an open editor reloads). */
  readonly imported?: boolean;
  /** The tray's «Νέα κατασκευή»: a build of the version already published started again, nothing new was published. */
  readonly rebuilt?: true;
}

/** The success body of every operation route; a refusal is `{error, message, …details}` instead. */
export type OperationResponse =
  | { readonly kind: "plan"; readonly plan: OperationPlan }
  | ({ readonly kind: "done" } & OperationDone)
  | { readonly kind: "differences"; readonly differences: UpgradeDifferences };

// ---------------------------------------------------------------------------------------------------------
// Status

/** The publish badge of a site card (DESIGN §3 «Greek UI»). */
export const PUBLISH_BADGES = [
  "local_only",
  "online",
  "building",
  "failed",
  "offline",
  "unpublished_changes",
  "older_version_online",
] as const;
export type PublishBadge = (typeof PUBLISH_BADGES)[number];

/** DESIGN §3, verbatim. */
export const PUBLISH_BADGE_LABELS: Readonly<Record<PublishBadge, string>> = {
  local_only: "Μόνο στον υπολογιστή",
  online: "Δημοσιευμένος",
  building: "Κατασκευάζεται…",
  failed: "Αποτυχία δημοσίευσης",
  offline: "Κρυφός από το κοινό",
  unpublished_changes: "Μη δημοσιευμένες αλλαγές",
  older_version_online: "Δημοσιευμένη παλαιότερη έκδοση",
};

/**
 * Where the published commit's build stands: a Workers Builds state (`builds.ts`), or `not_started` when the push is
 * older than `BUILD_START_WINDOW_MS` and Cloudflare lists no build of it (it missed GitHub's notice, plan 62 item 20).
 */
type PublishBuildState = BuildState | "not_started";

/** The build the status is about: the running one, else the published commit's, else the newest (plan 62 H1). */
export interface PublishBuild {
  /** Cloudflare's build id; `null` when no build was started. */
  readonly id: string | null;
  readonly state: PublishBuildState;
  /** When Cloudflare created the build (ISO), or `null`. */
  readonly startedAt: string | null;
}

/** The `status` operation's answer (DESIGN §3 «Status»). */
export interface PublishStatus {
  readonly slug: string;
  readonly badge: PublishBadge;
  readonly url: string | null;
  /** The commit the live site was built from (`/build-info.json`), when it answered. */
  readonly liveSha: string | null;
  /** The commit the last publish pushed (`deploy.github.lastPublishedSha`). */
  readonly publishedSha: string | null;
  /** The local revision and the one last published: unequal ⇒ «Μη δημοσιευμένες αλλαγές». */
  readonly revision: number;
  readonly publishedRevision: number | null;
  /** The editor polls every 10 s only while this is `true`. */
  readonly building: boolean;
  /** A Greek sentence about the last build when it failed, else `null`. */
  readonly failure: string | null;
  /** The build Cloudflare lists for the site (`PublishBuild`); `null` when none was read (local, offline, attached). */
  readonly build: PublishBuild | null;
  /**
   * The newest build failed because Cloudflare refused the site's build key (deleted or rolled): «Επισκευή
   * δημοσίευσης…» with a new key fixes it (RS-SCALE-08). A verdict only: the log's text is never kept.
   */
  readonly buildKeyRefused?: boolean;
  /**
   * The older version the site serves now (`older_version_online`) is hidden from search engines (`X-Robots-Tag: noindex`)
   * while the local document is not: the next «Δημοσίευση» brings the local setting back (AUD-07-d-001). Set only then.
   */
  readonly olderVersionHidden?: boolean;
  readonly checkedAt: string;
  /** The last publish was a test publish (`deploy.test`): «Δοκιμαστική». */
  readonly test?: boolean;
}

/** One call to Cloudflare or GitHub, as the HTTP clients report it to their `onCall` hook (and the audit log). */
export interface ExternalCallRecord {
  readonly provider: "cloudflare" | "github";
  readonly method: string;
  /** The API path (no host, no secret: `redact()` has run on it). */
  readonly path: string;
  /** The HTTP status, or `0` when no answer came. */
  readonly status: number;
  readonly ok: boolean;
  /** A read that expects a 404 (`getOrNull`, `getText`) got one: the thing is not there (yet). `ok` stays false; the log shows it as a neutral line (UXF2-B5-E). */
  readonly absent?: boolean;
  readonly durationMs: number;
}
