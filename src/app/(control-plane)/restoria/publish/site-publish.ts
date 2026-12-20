/**
 * «Δημοσίευση» (plan 35, DESIGN §3 «Publish», as amended by §7, WP4): the site's local document, media and public
 * images go to its GitHub repository's `main`, which Workers Builds builds and deploys in the site's own
 * Cloudflare account. In order:
 *
 * 1. refusals before anything runs: a linked site (`read_only`), a site never set up (`not_provisioned`), an
 *    offline site (`offline`), no publishing settings (`not_configured`), content that does not parse or would
 *    drop keys (`readSite`), and the blocking pre-publish checks (`checks_failed`, WP5's, injected);
 * 2. under the site's lock: fetch `origin/main`; when the published `content.json` is not the one this editor
 *    published last, or any file under `content/` or `public/images/` changed since that publish (an image replaced
 *    by hand), someone changed the site on GitHub ⇒ `remote_changed` («Λήψη αλλαγών» imports it,
 *    those files included, `importRemoteContent`); else reset the working copy to `origin/main`, copy the site's files in
 *    (images added or updated, never deleted), store its Google fonts there (`store-fonts.ts`: its build then never
 *    asks Google, plan 39 A4) and stage them;
 * 3. the plan: what changes, or «Καμία αλλαγή για δημοσίευση» (with «Νέα κατασκευή», `rebuild`, to build again);
 * 4. confirmed: commit and push (or start a manual build), and record the commit, its content blob and the
 *    published revision in `site.json`. The build then runs on Cloudflare; the editor follows it with the status.
 *
 * An attached site (`site-attach.ts`, `deploy.mode = "attached"`) publishes the same way: its push to `main` is the
 * production deploy of its own Workers Builds, which the plan says in one line (`ATTACHED_PUSH_SENTENCE`); its
 * repository must belong to the settings' organisation or login (`assertAttachedOwner`), and without access to its
 * Cloudflare account nothing is asked of Cloudflare («Νέα κατασκευή» is then refused with the reason).
 *
 * «Δοκιμαστική δημοσίευση» (`test`): the client-data checks are warnings, the copy sent gets test images where a
 * service has no photo (the site's own document never changes), an indexable site is refused, the plan says so first
 * and its hash includes it, and the push records `deploy.test` (a normal push clears it).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { summarizeChange, type ChangeSummary } from "@/lib/history";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { assertWritableSite, contentToSave, engineRoot, readSite, readSiteDeploy, saveSiteContent, updateSiteDeploy } from "../lib/sites";
import { appendAudit, appendAuditSafely } from "./audit";
import { auditAction } from "./audit-actions";
import { uploadAndRecord, type DirectDeployer } from "./direct-deploy";
import { publishError } from "./errors";
import type { FieldLink } from "./field-places";
import { assertPushLogin } from "./github-login";
import { primaryAddress } from "./live-build-info";
import { withSiteLock } from "./lock";
import {
  auditConfirmation,
  auditingUnexpected,
  auditStepStarted,
  nowOf,
  operationCloudflare,
  operationRunner,
  optionalBoolean,
  parseOperationRequest,
  requestRecord,
  requirePublishTarget,
  runSteps,
  type OperationDeps,
  type PlannedStep,
  type ProvisionedSite,
  type PublishTarget,
} from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import { requireSecrets } from "./secrets";
import {
  applyTestImages,
  commitAndPush,
  commitAuthor,
  commitOf,
  CONTENT_PATH,
  cloneOrFetch,
  contentBlobAt,
  githubRepoUrl,
  importRepoMedia,
  applyFormDestination,
  formAddressesOf,
  mirrorSiteFiles,
  openWorkingCopy,
  PUBLISH_BRANCH,
  readBlobText,
  readRemoteContent,
  recordPageDates,
  remoteChangedPaths,
  resetToRemote,
  sameAsLocal,
  stageMirror,
  WRANGLER_PATH,
  type WorkingCopy,
} from "./publish-checkout";
import { readFormDestination } from "../provisioning/wrangler-config";
import type { OperationRequest, OperationResponse, PublishRequest, StepReport } from "./types";
import { isBuildInProgress, startBuild } from "./provision-builds";
import { localBuildVariables, sameCommit } from "./builds";
import { assertAttachedOwner } from "./site-attach";
import { fontStoreSentences, type FontStore } from "./store-fonts";
import { servesOlderVersion } from "./workers-api";
import { ui } from "@/lib/ui-text";

/** WP5's pre-publish checks: blocking problems stop the publish, warnings are shown above the plan (Greek sentences). */
export interface PrePublishCheckResult {
  readonly blocking: readonly string[];
  readonly warnings: readonly string[];
  /** The fields the blocking lines name, with their paths: the dialog offers «Μετάβαση» to each. */
  readonly fields?: readonly FieldLink[];
  /** The fields the warning lines name, with their paths: the plan can offer «Μετάβαση» to each. */
  readonly warningFields?: readonly FieldLink[];
}

/** `checks_failed` with what the dialog lists: the lines, the warnings and the fields to go to. */
export function checksFailed(result: PrePublishCheckResult): SiteError {
  return publishError("checks_failed", { blocking: result.blocking, warnings: result.warnings, fields: result.fields ?? [] });
}

/**
 * `test`: «Δοκιμαστική δημοσίευση», where the client-data findings are only warnings (`checks.ts`). `bringsEngine`:
 * the push brings the engine's current `main` (a resumed first publish, plan 40), so the «older engine» warning is
 * left out.
 */
export interface PrePublishCheckOptions {
  readonly test?: boolean;
  readonly bringsEngine?: boolean;
}

export type PrePublishChecks = (slug: string, options?: PrePublishCheckOptions) => Promise<PrePublishCheckResult>;

/** The first line of a test publish's plan (provisioning or publishing). */
export const TEST_PUBLISH_WARNING =
  "Δοκιμαστική δημοσίευση: τα στοιχεία του πελάτη (π.χ. του ιατρού του παραδείγματος) εμφανίζονται ως προειδοποιήσεις και δεν εμποδίζουν τη δημοσίευση. Ο ιστότοπος μένει κρυφός από τις μηχανές αναζήτησης.";

export interface PublishDeps extends OperationDeps {
  readonly checks: PrePublishChecks;
  /** Builds the pushed working copy on this PC and uploads it: the third step of a direct-deploy site (RS-SCALE-10). */
  readonly deployDirect?: DirectDeployer;
  /** Stores the site's Google fonts in the working copy before it is staged (`store-fonts.ts`, plan 39 A4); left
   *  out (tests that are not about fonts), nothing is stored. */
  readonly storeFonts?: FontStore;
}

/** «Δημοσίευση», plus «Λήψη αλλαγών» (`importRemote`) on the same route. */
interface PublishSiteRequest extends PublishRequest {
  readonly importRemote?: boolean;
}

export const NOTHING_TO_PUBLISH =
  "Καμία αλλαγή για δημοσίευση: ο δημοσιευμένος ιστότοπος έχει ήδη αυτό το περιεχόμενο. Αν θέλετε να κατασκευαστεί ξανά, επιλέξτε «Νέα κατασκευή».";
/** After «Επαναφορά έκδοσης…»: nothing to send, but the newest version must come back (DESIGN §3 «Rollback»). */
export const NEWEST_BACK_SENTENCE =
  "Ο δημοσιευμένος ιστότοπος δείχνει μια παλαιότερη έκδοση από την «Επαναφορά έκδοσης…». Με τη «Δημοσίευση» κατασκευάζεται ξανά η τελευταία δημοσίευση· συνήθως 2–3 λεπτά αργότερα ο ιστότοπος δείχνει πάλι τη νεότερη έκδοση.";
export const BUILD_STARTS_SENTENCE =
  "Η κατασκευή στο Cloudflare ξεκινά μόνη της μετά την αποστολή και διαρκεί συνήθως 2–3 λεπτά. Η «Κατάσταση δημοσίευσης…» δείχνει πότε ο ιστότοπος είναι δημοσιευμένος.";
/** An attached site's plan, in one line: the push to `main` is the production deploy, and «Δημοσίευση» confirms it. */
export const ATTACHED_PUSH_SENTENCE =
  "Η αποστολή στο GitHub είναι η δημοσίευση: με τη «Δημοσίευση» η υπάρχουσα κατασκευή Cloudflare του ιστότοπου τη δημοσιεύει· κρατά συνήθως 2–3 λεπτά.";
/** «Νέα κατασκευή» on an attached site whose Cloudflare account the settings' key cannot reach. */
const ATTACHED_REBUILD_SENTENCE =
  "Η «Νέα κατασκευή» χρειάζεται πρόσβαση στον λογαριασμό Cloudflare του ιστότοπου, την οποία το κλειδί των «Ρυθμίσεων δημοσίευσης…» δεν έχει. Ξεκινήστε την από τον πίνακα του Cloudflare (Workers → ο Worker του ιστότοπου → Builds).";
/** The import's plan: nothing has changed yet, and what confirming does. */
export const IMPORT_PLAN_SENTENCE =
  "Με τη «Λήψη αλλαγών» το έγγραφο σε αυτόν τον υπολογιστή αντικαθίσταται από το περιεχόμενο του δημοσιευμένου ιστότοπου. Η τωρινή τοπική έκδοση κρατιέται στο «Ιστορικό», απ' όπου μπορείτε να την επαναφέρετε.";
export const IMPORTED_SENTENCE =
  "Οι αλλαγές του δημοσιευμένου ιστότοπου είναι τώρα και σε αυτόν τον υπολογιστή. Η προηγούμενη τοπική έκδοση κρατήθηκε στο «Ιστορικό», απ' όπου μπορείτε να την επαναφέρετε.";
/** The sentence that ends a plan with nothing to send, by why it builds or not. */
const UNCHANGED_SENTENCES: Readonly<Record<"rebuild" | "newest_back" | "none", string>> = {
  rebuild: BUILD_STARTS_SENTENCE,
  newest_back: NEWEST_BACK_SENTENCE,
  none: NOTHING_TO_PUBLISH,
};
/**
 * Two people on one site (plan 39): someone published since this computer last published or pulled — a colleague
 * from his own editor, or someone on GitHub. Nothing is sent; the way out is the import, offered by the dialog.
 */
export const REMOTE_CHANGED_SENTENCE =
  "Ο ιστότοπος άλλαξε στο GitHub μετά την τελευταία δημοσίευση ή λήψη από αυτόν τον υπολογιστή: τον δημοσίευσε κάποιος άλλος, π.χ. ένας συνεργάτης από τον δικό του υπολογιστή. Τίποτα δεν στάλθηκε, για να μη χαθούν οι αλλαγές του. Πατήστε «Λήψη αλλαγών» για να έρθει εδώ η δική του έκδοση (η τωρινή τοπική κρατιέται στο «Ιστορικό»), κάντε ξανά τις δικές σας αλλαγές αν χρειάζεται και δημοσιεύστε.";
/** U2 pushed, but writing the record of it on this PC failed (M4). */
export const PUSHED_NOT_RECORDED_SENTENCE =
  "Οι αλλαγές στάλθηκαν στο GitHub και ο ιστότοπος θα ενημερωθεί κανονικά, αλλά η καταγραφή τους σε αυτόν τον υπολογιστή απέτυχε. Επιλέξτε ξανά «Δημοσίευση» για να ολοκληρωθεί η καταγραφή.";
const NO_REMOTE_CONTENT =
  "Το αποθετήριο του ιστότοπου στο GitHub δεν έχει αρχείο περιεχομένου (content/content.json), οπότε δεν υπάρχει κάτι να ληφθεί.";

export function parsePublishRequest(body: unknown): PublishSiteRequest {
  const record = requestRecord(body);
  return {
    ...parseOperationRequest(record),
    rebuild: optionalBoolean(record, "rebuild"),
    importRemote: optionalBoolean(record, "importRemote"),
    test: optionalBoolean(record, "test"),
  };
}

/** What the working copy holds once the site's files are copied in. */
interface PreparedPublish {
  readonly repo: WorkingCopy;
  readonly revision: number;
  readonly changedFiles: readonly string[];
  /** GitHub holds this PC's files but the record names an older push (its record was never written): what to record. */
  readonly unrecorded: { readonly sha: string; readonly contentBlob: string } | null;
  /** The plan's lines about the stored fonts (`fontStoreSentences`). */
  readonly fontLines: readonly string[];
  /** The form destination this publish wrote into `wrangler.jsonc` (RS-UX-FIX-06), `null` when the file stays. */
  readonly formDestination: string | null;
  /** This publish turns «Εκτός μηχανών αναζήτησης» off compared with what GitHub holds (`opensToSearch`). */
  readonly opensToSearch: boolean;
  /** What this publish changes compared with the document GitHub held (UXF-23); `null` when nothing differs or either cannot be read. */
  readonly changed: ChangeSummary | null;
}

/** What `local` changes compared with `published` (both document texts); `null` when one is not a document. */
function changeSince(published: string | null, local: string): ChangeSummary | null {
  if (published === null) return null;
  try {
    return summarizeChange(JSON.parse(published), JSON.parse(local));
  } catch {
    return null;
  }
}

/** The plan line of a publish that makes the site visible to Google: the Owner sees it whatever started the publish. */
export const OPENS_TO_SEARCH_SENTENCE = "Αυτή η δημοσίευση ανοίγει τον ιστότοπο στο Google (το «Εκτός μηχανών αναζήτησης» είναι ανενεργό).";

/**
 * The published document keeps the site hidden from search engines, as the build reads it (`scripts/emit-headers.mjs`): only
 * `identity.noindex: true` hides, so a document without the key is open. A missing, unreadable or non-object document counts as
 * hidden, so an open plan still says it opens the site.
 */
export function publishedIsHidden(text: string | null): boolean {
  if (text === null) return true;
  try {
    const document: unknown = JSON.parse(text);
    if (!isRecord(document)) return true;
    return isRecord(document.identity) && document.identity.noindex === true;
  } catch {
    return true;
  }
}

/** The published document's text on `origin/main`, `null` when it is not there or cannot be read. */
async function publishedContent(repo: WorkingCopy, remoteBlob: string | null): Promise<string | null> {
  if (remoteBlob === null) return null;
  try {
    return await readRemoteContent(repo);
  } catch {
    return null;
  }
}

/** The document of the last publish, read from the working copy's own blob; `null` when the copy does not hold it (stays hidden). */
async function lastPublishedContent(repo: WorkingCopy, blob: string): Promise<string | null> {
  try {
    return await readBlobText(repo, blob);
  } catch {
    return null;
  }
}

function filesDetail(count: number, revision: number): string {
  const files = count === 1 ? ui("1 αρχείο αλλάζει") : ui("{count} αρχεία αλλάζουν", { count });
  return ui("{files} (αναθεώρηση {revision}).", { files, revision });
}

function changedSteps(site: PublishTarget, prepared: PreparedPublish): StepReport[] {
  const buildDetail = site.deploy.mode === "attached" ? ui("Η υπάρχουσα κατασκευή του ιστότοπου ξεκινά μόνη της μετά την αποστολή.") : ui("Ξεκινά μόνη της μετά την αποστολή.");
  // A direct-deploy site (RS-SCALE-10) is built on this PC and uploaded after the push: the first publish's own title.
  const buildStep: StepReport = site.deploy.directDeploy
    ? { id: "U3", title: ui("Κατασκευή και έλεγχος δημοσίευσης"), state: "will_create" }
    : { id: "U3", title: ui("Κατασκευή Cloudflare"), state: "will_create", detail: buildDetail };
  return [
    { id: "U1", title: ui("Περιεχόμενο"), state: "will_create", detail: filesDetail(prepared.changedFiles.length, prepared.revision) },
    { id: "U2", title: ui("Αποστολή των αλλαγών στο GitHub"), state: "will_create", detail: ui("Στο αποθετήριο του ιστότοπου ({repo}).", { repo: site.github.repo }) },
    buildStep,
  ];
}

/** Why a publish with nothing to send still builds: «Νέα κατασκευή», or an older version served since a rollback. */
type BuildReason = "rebuild" | "newest_back" | null;

const REBUILD_DETAILS: Readonly<Record<"rebuild" | "newest_back", string>> = {
  rebuild: "Χωρίς αλλαγές περιεχομένου.",
  newest_back: "Ο δημοσιευμένος ιστότοπος δείχνει παλαιότερη έκδοση· κατασκευάζεται ξανά η τελευταία δημοσίευση.",
};

/** Nothing to send. */
function unchangedSteps(build: BuildReason): StepReport[] {
  return [
    { id: "U1", title: ui("Περιεχόμενο"), state: "exists", detail: ui("Καμία αλλαγή για δημοσίευση.") },
    { id: "U2", title: ui("Αποστολή των αλλαγών στο GitHub"), state: "skipped" },
    build
      ? { id: "U3", title: ui("Νέα κατασκευή"), state: "will_create", detail: ui(REBUILD_DETAILS[build]) }
      : { id: "U3", title: ui("Κατασκευή Cloudflare"), state: "skipped" },
  ];
}

/**
 * Steps 2 of the module comment: the working copy at `origin/main` with the site's files staged on top — and, in a
 * test publish, the test images filled into that copy only (`applyTestImages`) — and its Google fonts stored there
 * (`deps.storeFonts`), so the build loads them from the repository.
 */
async function preparePublish(slug: string, site: PublishTarget, siteFolder: string, deps: PublishDeps, test: boolean): Promise<PreparedPublish> {
  // The revision is read before the files are copied: a save in between makes the badge say «Μη δημοσιευμένες
  // αλλαγές» once too often, never too rarely.
  const { meta } = readSite(slug);
  const repo = openWorkingCopy(slug, operationRunner(slug, "publish", deps));
  await cloneOrFetch(repo, githubRepoUrl(site.github.repo));
  const remoteBlob = await contentBlobAt(repo, `origin/${PUBLISH_BRANCH}`);
  // GitHub's copy is read before the working copy is reset; the site's own switch is judged after the copy (below), on the file sent.
  const known = site.github.lastPublishedContentBlob ?? null;
  // AUD-07-z1-004: with no document on GitHub, the last published one (this copy's own blob) says whether the site was open.
  const publishedText = await publishedContent(repo, remoteBlob);
  const publishedHidden = publishedIsHidden(remoteBlob === null && known !== null ? await lastPublishedContent(repo, known) : publishedText);
  // An image replaced on GitHub with the document untouched would be overwritten by the local copy just as well.
  // A file GitHub holds exactly as this PC does is no loss: a push whose record was never written (M4).
  // AUD-07-a-003: when GitHub holds no document at all, nothing online can be lost and the push puts it back;
  // «Λήψη αλλαγών» cannot help there (NO_REMOTE_CONTENT), so the document is no reason to refuse. Images still are.
  const changedPaths = await changedOnGithub(repo, site);
  const changedOnline = await differingFromLocal(repo, siteFolder, remoteBlob === null ? changedPaths.filter((path) => path !== CONTENT_PATH) : changedPaths);
  const documentMoved = known !== null && remoteBlob !== null && remoteBlob !== known;
  if ((documentMoved && !(await sameAsLocal(repo, siteFolder, CONTENT_PATH))) || changedOnline.length > 0) {
    throw publishError("remote_changed", { remoteBlob, lastPublishedContentBlob: known, changedOnline }, REMOTE_CHANGED_SENTENCE);
  }
  const head = documentMoved ? await commitOf(repo, `origin/${PUBLISH_BRANCH}`) : null;
  const unrecorded = head && remoteBlob ? { sha: head, contentBlob: remoteBlob } : null;
  await resetToRemote(repo);
  mirrorSiteFiles(siteFolder, repo.dir);
  // The «Παραλήπτης φόρμας» typed since the last publish reaches the Worker's `send_email` destination (RS-UX-FIX-06).
  const formDestination = applyFormDestination(repo.dir, site.github.formDestination);
  const localText = readFileSync(join(repo.dir, CONTENT_PATH), "utf8");
  const opensToSearch = publishedHidden && !publishedIsHidden(localText);
  // The sitemap's page dates move with the document, before a test publish's images change it (SEO-15).
  recordPageDates(repo.dir, nowOf(deps));
  if (test) applyTestImages(repo.dir, engineRoot());
  const fonts = deps.storeFonts ? await deps.storeFonts(repo.dir) : null;
  return { repo, revision: meta.revision, changedFiles: await stageMirror(repo), unrecorded, fontLines: fontStoreSentences(fonts), formDestination, opensToSearch, changed: changeSince(publishedText, localText) };
}

/** Of `paths` changed on GitHub, those whose online file is not exactly the site's own copy. */
async function differingFromLocal(repo: WorkingCopy, siteFolder: string, paths: readonly string[]): Promise<string[]> {
  const differing: string[] = [];
  for (const path of paths) {
    if (!(await sameAsLocal(repo, siteFolder, path))) differing.push(path);
  }
  return differing;
}

/** The site's files changed on GitHub since this editor's last publish or import (`remoteChangedPaths`); none when unknown. */
async function changedOnGithub(repo: WorkingCopy, site: PublishTarget): Promise<string[]> {
  const since = site.github.lastPublishedSha ?? null;
  if (!since) return [];
  return (await remoteChangedPaths(repo, since)) ?? [];
}

/** The refusals of step 1 that need no lock; the checks' warnings (a test publish's own line first). */
async function refuseEarly(slug: string, test: boolean, deps: PublishDeps): Promise<{ site: PublishTarget; siteFolder: string; warnings: readonly string[]; warningFields: readonly FieldLink[] }> {
  const siteFolder = assertWritableSite(slug);
  const site = requirePublishTarget(slug);
  if (site.deploy.offline) throw publishError("offline");
  const secrets = await requireSecrets();
  // An attached site's repository may be the operator's own (no organisation): only the settings' accounts are pushed to.
  if (site.deploy.mode === "attached") assertAttachedOwner(site.github.repo, secrets);
  readSite(slug);
  const checks = await deps.checks(slug, { test });
  if (checks.blocking.length > 0) throw checksFailed(checks);
  const warnings = test ? [TEST_PUBLISH_WARNING, ...checks.warnings] : checks.warnings;
  return { site, siteFolder, warnings, warningFields: checks.warningFields ?? [] };
}

/** Publish the site (see the module comment); `importRemote` runs «Λήψη αλλαγών» instead. */
export async function publishSite(slug: string, request: PublishSiteRequest, deps: PublishDeps): Promise<OperationResponse> {
  if (request.importRemote === true) return importRemoteContent(slug, request, deps);
  const test = request.test === true;
  const { site, siteFolder, warnings, warningFields } = await refuseEarly(slug, test, deps);
  return withSiteLock(slug, "publish", () => auditingUnexpected(slug, "publish", async () => {
    const prepared = await preparePublish(slug, site, siteFolder, deps, test);
    const changed = prepared.changedFiles.length > 0;
    // A revision whose files are exactly what is online is published already: recorded by the dry run too, since a
    // plan with nothing to send is never confirmed, and the badge must stop saying «Μη δημοσιευμένες αλλαγές».
    if (!changed) recordUnchanged(slug, site, prepared);
    const build = changed ? null : await buildReason(slug, site, request, deps);
    const direct = site.deploy.directDeploy === true;
    const buildSentence = site.deploy.mode === "attached" ? ATTACHED_PUSH_SENTENCE : BUILD_STARTS_SENTENCE;
    // Only a push can open the site: with nothing to send, GitHub already holds this document.
    const opensLines = changed && prepared.opensToSearch ? [OPENS_TO_SEARCH_SENTENCE] : [];
    const formLines = prepared.formDestination ? [ui("Ο παραλήπτης της φόρμας γίνεται {address}.", { address: prepared.formDestination })] : [];
    const planWarnings = changed
      ? [...warnings, ...opensLines, ...formLines, ...prepared.fontLines, ...(direct ? [] : [buildSentence])]
      : [...warnings, ...prepared.fontLines, UNCHANGED_SENTENCES[build ?? "none"]];
    const steps = changed ? changedSteps(site, prepared) : unchangedSteps(build);
    const plan = makePlan("publish", slug, steps, planWarnings, test);
    // The links are not part of the plan's hash: they only help the dialog reach the fields the warnings name.
    if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan: warningFields.length > 0 ? { ...plan, warningFields } : plan };
    auditConfirmation(slug, "publish", plan.planHash, test);

    const outcome = await runSteps(stepWork(plan.steps, { slug, site, prepared, build: build !== null, changed, test }, deps), false, (stepId) =>
      auditStepStarted(slug, "publish", stepId),
    );
    // The build (U3) runs on Cloudflare after the push or the manual start: the status follows it from here. A direct-deploy site's U3 ran here.
    const reached = outcome.steps.map((step) => (!direct && step.id === "U3" && step.state !== "skipped" ? { ...step, state: "running" as const } : step));
    return { kind: "done", operation: "publish", slug, steps: reached, warnings: plan.warnings, url: primaryAddress(site.deploy) };
  }));
}

/**
 * The destination of the working copy's `wrangler.jsonc` when it is the document's recipient or contact e-mail: this editor
 * wrote it in the push whose record was lost, so it is recorded again (a hand-set address is neither, and stays unrecorded).
 * Found only when that push moved the document too (`unrecorded` is set by the document's blob).
 */
function unrecordedFormDestination(repoDir: string): string | null {
  const file = join(repoDir, WRANGLER_PATH);
  if (!existsSync(file)) return null;
  const destination = readFormDestination(readFileSync(file, "utf8"));
  if (destination === null) return null;
  const { recipient, contactEmail } = formAddressesOf(repoDir);
  return destination === recipient || destination === contactEmail ? destination : null;
}

/**
 * Nothing to send: the revision is published already, and a push whose record was never written (`unrecorded`)
 * is recorded now, so the next publish compares against it instead of reporting «άλλαξε online».
 */
function recordUnchanged(slug: string, site: PublishTarget, prepared: PreparedPublish): void {
  const unrecorded = prepared.unrecorded;
  if (unrecorded) {
    const lostDestination = unrecordedFormDestination(prepared.repo.dir);
    const github = {
      lastPublishedSha: unrecorded.sha,
      lastPublishedContentBlob: unrecorded.contentBlob,
      publishedRevision: prepared.revision,
      ...(lostDestination ? { formDestination: lostDestination } : {}),
    };
    updateSiteDeploy(slug, { github });
    return;
  }
  if (site.github.publishedRevision !== prepared.revision) updateSiteDeploy(slug, { github: { publishedRevision: prepared.revision } });
}

/** «Νέα κατασκευή» asked for; else, with nothing to send, whether a rollback left an older version served. GET only. */
async function buildReason(slug: string, site: PublishTarget, request: PublishSiteRequest, deps: OperationDeps): Promise<BuildReason> {
  // An attached site whose Cloudflare account the key cannot reach: no build can be started or read from here.
  if (!site.worker) {
    if (request.rebuild === true) throw publishError("not_provisioned", { reason: "no_cloudflare_access" }, ATTACHED_REBUILD_SENTENCE);
    return null;
  }
  if (request.rebuild === true) return "rebuild";
  const cf = operationCloudflare(slug, "publish", await requireSecrets(), deps, true);
  return (await servesOlderVersion(cf, site.worker.accountId, site.worker.workerName)) ? "newest_back" : null;
}

/** What a confirmed publish works on. */
interface PublishWork {
  readonly slug: string;
  readonly site: PublishTarget;
  readonly prepared: PreparedPublish;
  /** Nothing to send, and U3 builds anyway (`BuildReason`). */
  readonly build: boolean;
  readonly changed: boolean;
  /** A test publish: recorded in `deploy.test` with the push (a normal push clears it). */
  readonly test: boolean;
}

/**
 * The work of each planned step: U1 is the copy already made; U2 commits and pushes; U3 starts on Cloudflare by
 * itself after a push, or is started by hand with «Νέα κατασκευή».
 */
function stepWork(steps: readonly StepReport[], work: PublishWork, deps: PublishDeps): PlannedStep[] {
  const direct = work.site.deploy.directDeploy === true;
  const startBuild = direct ? () => uploadDirect(work, deps) : () => startBuildUnlessRunning(work.slug, work.site, deps);
  const runs: Record<string, (() => Promise<void>) | undefined> = {
    U1: work.changed ? async () => {} : undefined,
    U2: work.changed ? () => pushPrepared(work, deps) : undefined,
    // A direct-deploy site is built and uploaded here, after the push; any other builds on Cloudflare by itself.
    U3: work.changed ? (direct ? startBuild : undefined) : work.build ? startBuild : undefined,
  };
  return steps.map((report) => ({ report, run: report.state === "will_create" ? runs[report.id] : undefined }));
}

/** U2: commit, push (as the settings' GitHub account only, DESIGN §2), and record what was published, and when. */
async function pushPrepared(work: PublishWork, deps: OperationDeps): Promise<void> {
  await assertPushLogin(work.slug, "publish", operationRunner(work.slug, "publish", deps), deps.fetch);
  const author = commitAuthor((await requireSecrets()).expectedGithubLogin);
  const message = `content: publish revision ${work.prepared.revision}`;
  const pushed = await commitAndPush(work.prepared.repo, message, author);
  // The rollback list tells versions apart by this line: when, by whom and what changed (UXF-23).
  appendAuditSafely(work.slug, {
    operation: "publish",
    action: auditAction.published(pushed.sha),
    ok: true,
    sha: pushed.sha,
    by: author.name,
    ...(work.prepared.changed ? { changed: work.prepared.changed } : {}),
  });
  const github = {
    lastPublishedSha: pushed.sha,
    lastPublishedAt: nowOf(deps).toISOString(),
    lastPublishedContentBlob: pushed.contentBlob,
    publishedRevision: work.prepared.revision,
    // What this push wrote as the form's destination: the next publish may replace it, a hand-set one it keeps.
    ...(work.prepared.formDestination ? { formDestination: work.prepared.formDestination } : {}),
  };
  try {
    updateSiteDeploy(work.slug, { github, test: work.test });
  } catch (err) {
    // The push is in: said so, never «failed». The next «Δημοσίευση» finds GitHub holding these very files and
    // records the push then (`recordUnchanged`).
    appendAuditSafely(work.slug, { operation: "publish", action: auditAction.pushedNotRecorded(pushed.sha), ok: false });
    throw new SiteError("io_error", 500, PUSHED_NOT_RECORDED_SENTENCE, { pushedSha: pushed.sha, reason: err instanceof Error ? err.message : String(err) });
  }
}

/**
 * U3 of a direct-deploy site (RS-SCALE-10): the working copy, now holding the published commit (`lastPublishedSha`, read
 * again after the push), is built on this PC and uploaded; no Workers Builds call is made.
 */
async function uploadDirect(work: PublishWork, deps: PublishDeps): Promise<void> {
  const commitSha = readSiteDeploy(work.slug)?.github?.lastPublishedSha ?? null;
  if (!commitSha) throw publishError("not_provisioned");
  await uploadPublishedCommit(work.slug, work.site, work.prepared.repo.dir, commitSha, deps);
}

/** Builds the working copy `dir` (holding `commitSha`) on this PC and uploads it to the site's Worker. */
async function uploadPublishedCommit(slug: string, site: PublishTarget, dir: string, commitSha: string, deps: Pick<PublishDeps, "deployDirect">): Promise<void> {
  const worker = site.worker;
  if (!worker) throw publishError("not_provisioned");
  if (!deps.deployDirect) throw publishError("not_provisioned", { reason: "no_direct_deploy" });
  await uploadAndRecord(slug, deps.deployDirect, dir, { accountId: worker.accountId, workerName: worker.workerName, commitSha, offline: site.deploy.offline, buildVariables: localBuildVariables(site.deploy) });
}

/** U3 with «Νέα κατασκευή»: refused while a build of the site is queued or running, as the row's retry («Νέα κατασκευή») is. */
async function startBuildUnlessRunning(slug: string, site: PublishTarget, deps: OperationDeps): Promise<void> {
  const worker = site.worker;
  if (!worker) throw publishError("not_provisioned", { reason: "no_cloudflare_access" }, ATTACHED_REBUILD_SENTENCE);
  await assertNoBuildRunning(slug, worker, deps);
  await startSiteBuild(slug, site, deps);
}

/** `busy` (the row's retry («Νέα κατασκευή»), the publish window's «Νέα κατασκευή») while a build of the site is queued or running: nothing is started twice. */
async function assertNoBuildRunning(slug: string, worker: ProvisionedSite, deps: OperationDeps): Promise<void> {
  const reader = operationCloudflare(slug, "publish", await requireSecrets(), deps, true);
  if (await isBuildInProgress(reader, worker.accountId, worker.workerName)) {
    throw publishError("busy", { reason: "build_running" }, REBUILD_RUNNING_SENTENCE);
  }
}

/**
 * U3 with the publish window's «Νέα κατασκευή», and the row's retry («Νέα κατασκευή») (`rebuildSite`): nothing changed (its revision is recorded already), so start a
 * build of the published commit (`lastPublishedSha`, read again: the dry run may have just recorded a push), never an
 * empty commit. Its time is recorded as the push time: the status waits for this build (`BUILD_START_WINDOW_MS`).
 */
async function startSiteBuild(slug: string, site: PublishTarget, deps: OperationDeps): Promise<void> {
  const worker = site.worker;
  if (!worker) throw publishError("not_provisioned", { reason: "no_cloudflare_access" }, ATTACHED_REBUILD_SENTENCE);
  const commitSha = readSiteDeploy(slug)?.github?.lastPublishedSha ?? null;
  if (!commitSha) throw publishError("not_provisioned");
  const cf = operationCloudflare(slug, "publish", await requireSecrets(), deps, false);
  await startBuild(cf, worker.accountId, worker.triggerId, commitSha);
  updateSiteDeploy(slug, { github: { lastPublishedAt: nowOf(deps).toISOString() } });
}

/** The row's retry («Νέα κατασκευή») while a build of the site is queued or running: nothing is started twice. */
export const REBUILD_RUNNING_SENTENCE =
  "Μια κατασκευή του ιστότοπου τρέχει ήδη στο Cloudflare, οπότε δεν ξεκίνησε δεύτερη. Η «Κατάσταση δημοσίευσης…» δείχνει πότε τελειώνει.";
/** What the row's retry («Νέα κατασκευή») says for a direct-deploy site, once it built and uploaded. */
export const DIRECT_REBUILT_SENTENCE = "Η δημοσίευση κατασκευάστηκε ξανά σε αυτόν τον υπολογιστή και ανέβηκε στο Cloudflare.";
/** What the row's retry («Νέα κατασκευή») says once it started. */
export const REBUILD_STARTED_SENTENCE = "Η κατασκευή ξεκίνησε ξανά στο Cloudflare, με την ίδια δημοσίευση, και διαρκεί συνήθως 4–5 λεπτά.";

/**
 * The row's retry («Νέα κατασκευή», plan 62 item 20): the last build failed or never started, so the published commit is built again in one
 * click — no plan, no empty commit. Refused for a site that is offline, never published from here or without access
 * to its Cloudflare account, while a build of it is running, and when its `main` moved since this editor's last
 * publish: that build would put an older version online, so it is `remote_changed` («Δημοσίευση» offers the import).
 */
export async function rebuildSite(slug: string, deps: OperationDeps & Pick<PublishDeps, "deployDirect">): Promise<OperationResponse> {
  assertWritableSite(slug);
  const site = requirePublishTarget(slug);
  if (site.deploy.offline) throw publishError("offline");
  const worker = site.worker;
  if (!worker) throw publishError("not_provisioned", { reason: "no_cloudflare_access" }, ATTACHED_REBUILD_SENTENCE);
  const publishedSha = site.github.lastPublishedSha ?? null;
  if (!publishedSha) throw publishError("not_provisioned");
  return withSiteLock(slug, "publish", () => auditingUnexpected(slug, "publish", async () => {
    // A direct-deploy site has no build trigger (`workerOf`), so the retry builds here as the publish's U3 does.
    if (site.deploy.directDeploy === true) {
      const repo = await assertMainIsPublished(slug, site, publishedSha, deps);
      await resetToRemote(repo);
      appendAudit(slug, { operation: "publish", action: auditAction.buildStartedAgain(), ok: true, detail: publishedSha.slice(0, 7) });
      await uploadPublishedCommit(slug, site, repo.dir, publishedSha, deps);
      updateSiteDeploy(slug, { github: { lastPublishedAt: nowOf(deps).toISOString() } });
      const uploaded: StepReport = { id: "U3", title: ui("Νέα κατασκευή"), state: "done", detail: ui("Έκδοση {slice}.", { slice: publishedSha.slice(0, 7) }) };
      return { kind: "done", operation: "publish", slug, steps: [uploaded], warnings: [DIRECT_REBUILT_SENTENCE], url: primaryAddress(site.deploy), rebuilt: true };
    }
    await assertNoBuildRunning(slug, worker, deps);
    await assertMainIsPublished(slug, site, publishedSha, deps);
    appendAudit(slug, { operation: "publish", action: auditAction.buildStartedAgain(), ok: true, detail: publishedSha.slice(0, 7) });
    await startSiteBuild(slug, site, deps);
    const step: StepReport = { id: "U3", title: ui("Νέα κατασκευή"), state: "running", detail: ui("Έκδοση {slice}.", { slice: publishedSha.slice(0, 7) }) };
    return { kind: "done", operation: "publish", slug, steps: [step], warnings: [REBUILD_STARTED_SENTENCE], url: primaryAddress(site.deploy), rebuilt: true };
  }));
}

/** `origin/main` (fetched now) is still this editor's last publish; `remote_changed` otherwise. */
async function assertMainIsPublished(slug: string, site: PublishTarget, publishedSha: string, deps: OperationDeps): Promise<WorkingCopy> {
  const repo = openWorkingCopy(slug, operationRunner(slug, "publish", deps));
  await cloneOrFetch(repo, githubRepoUrl(site.github.repo));
  const mainSha = await commitOf(repo, `origin/${PUBLISH_BRANCH}`);
  if (mainSha !== null && sameCommit(mainSha, publishedSha)) return repo;
  throw publishError("remote_changed", { mainSha, lastPublishedSha: publishedSha }, REMOTE_CHANGED_SENTENCE);
}

const IMPORT_TITLE = "Λήψη περιεχομένου";
const HISTORY_TITLE = "Κράτημα έκδοσης";

/** « N εικόνες που άλλαξαν στο GitHub αντικαθιστούν τις τοπικές…», or nothing when none did. The local ones are kept. */
function replacedFilesDetail(count: number): string {
  if (count === 0) return "";
  return count === 1
    ? ui(" 1 εικόνα που άλλαξε στο GitHub αντικαθιστά την τοπική, η οποία κρατιέται στον φάκελο .history του ιστότοπου.")
    : ui(" {count} εικόνες που άλλαξαν στο GitHub αντικαθιστούν τις τοπικές, οι οποίες κρατιούνται στον φάκελο .history του ιστότοπου.", { count });
}

/** The import's plan: what replaces the local document (the published commit) and that the local one is kept. */
function importPlanSteps(sha: string, replacedFiles: number): StepReport[] {
  const detail = ui("Η έκδοση {slice} του δημοσιευμένου ιστότοπου γίνεται το έγγραφο αυτού του υπολογιστή, μαζί με τις νέες εικόνες του.{replacedFilesDetail}", { slice: sha.slice(0, 7), replacedFilesDetail: replacedFilesDetail(replacedFiles) });
  return [
    { id: "I1", title: ui(IMPORT_TITLE), state: "will_create", detail },
    { id: "I2", title: ui(HISTORY_TITLE), state: "will_create", detail: ui("Η τωρινή τοπική έκδοση μπορεί να επανέλθει από το «Ιστορικό».") },
  ];
}

/**
 * «Λήψη αλλαγών»: the published `content.json` (changed on GitHub, e.g. from a colleague's editor) becomes the
 * local document — a restore, so the local one it replaces is kept in the history (as «Πριν από την επαναφορά»
 * unless the newest snapshot already holds it) — and is recorded as published, so the next «Δημοσίευση» goes
 * ahead. The images added there come along (added; a local file is replaced only when it changed on GitHub
 * since the last publish, and then the local one is kept in `.history/media/<stamp>/`, L8), so the document's images
 * are there for the editor and the pre-publish checks. Like every operation it is planned first (fetch and local
 * reads only, the local document untouched) and runs only once that plan is confirmed.
 */
export async function importRemoteContent(slug: string, request: OperationRequest, deps: OperationDeps): Promise<OperationResponse> {
  const siteFolder = assertWritableSite(slug);
  const site = requirePublishTarget(slug);
  return withSiteLock(slug, "publish", () => auditingUnexpected(slug, "publish", async () => {
    const repo = openWorkingCopy(slug, operationRunner(slug, "publish", deps));
    await cloneOrFetch(repo, githubRepoUrl(site.github.repo));
    const remote = `origin/${PUBLISH_BRANCH}`;
    const blob = await contentBlobAt(repo, remote);
    const sha = await commitOf(repo, remote);
    if (!blob || !sha) throw new SiteError("not_found", 404, NO_REMOTE_CONTENT);
    const raw = parseRemoteDocument(await readRemoteContent(repo));
    // Refused here, in the plan, when the save would refuse it: before any image is copied over a local one.
    contentToSave(raw);
    // A file changed on GitHub since the last publish replaces the local one; any other is only added when missing.
    const changedOnline = await changedOnGithub(repo, site);
    const replacedFiles = changedOnline.filter((path) => path !== CONTENT_PATH).length;
    const plan = makePlan("publish", slug, importPlanSteps(sha, replacedFiles), [IMPORT_PLAN_SENTENCE]);
    if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };
    auditConfirmation(slug, "publish", plan.planHash);

    // The working copy at origin/main holds the images added there; they are copied before the document that names them.
    await resetToRemote(repo);
    const media = importRepoMedia(repo.dir, siteFolder, changedOnline, nowOf(deps));
    const { meta } = readSite(slug);
    const saved = saveSiteContent(slug, raw, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "restore" });
    updateSiteDeploy(slug, { github: { lastPublishedSha: sha, lastPublishedContentBlob: blob, publishedRevision: saved.revision } });
    const steps: StepReport[] = [
      { id: "I1", title: ui(IMPORT_TITLE), state: "done", detail: ui("Αναθεώρηση {revision}.{importedMediaDetail}", { revision: saved.revision, importedMediaDetail: importedMediaDetail(media) }) },
      { id: "I2", title: ui(HISTORY_TITLE), state: "done" },
    ];
    return { kind: "done", operation: "publish", slug, steps, warnings: [IMPORTED_SENTENCE], url: primaryAddress(site.deploy), imported: true };
  }));
}

/** « N νέα αρχεία εικόνων από τον ιστότοπο.», or nothing when none came. */
function importedMediaDetail(count: number): string {
  if (count === 0) return "";
  return count === 1 ? ui(" 1 νέο αρχείο εικόνας από τον ιστότοπο.") : ui(" {count} νέα αρχεία εικόνων από τον ιστότοπο.", { count });
}

function parseRemoteDocument(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SiteError("invalid_content", 400, LOCAL_SENTENCES.invalid_content, { file: "content/content.json" });
  }
}
