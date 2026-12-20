/**
 * «Έλεγχος παράδοσης» (RS-ONBOARD-01): every check of `docs/developer/ACCESS-MODEL/` §0b that a machine can make, in one
 * read-only action. Each line ends «πέρασε», «απέτυχε» or «δεν διαβάστηκε» (no key, no GitHub login, a provider that
 * did not answer, a site not published yet) with what to do; a line that cannot be read is never a pass. Every call is
 * a GET: the Cloudflare and GitHub clients are made read-only (they refuse any other call without sending it), and
 * the live site is only asked for its pages. No key, token or raw provider answer goes into a line.
 *
 * `verifyHandover` judges what it is given (the clients, the live site's SEO checklist, the publish status), so a
 * node test pins every line with fakes; `readHandoverVerification` gathers those inputs for the route. Server only.
 */
import { isProvisioned, type SiteDeploy } from "./deploy-settings";
import { SiteError } from "./site-error";
import { colleagueEmails } from "./colleagues";
import { siteClientAccounts } from "./clients";
import type { HandoverChecks, HandoverVerification, HandoverVerifyLine, HandoverVerifyState } from "./handover";
import { readHandoverChecks } from "./handover-checks";
import { readSite, readSiteDeployAndHandoff, validateSiteSlug } from "./sites";
import type { SeoChecklistResult } from "@/lib/seo-checklist";
import { ui } from "@/lib/ui-text";
import { appendAuditSafely, auditCalls } from "../publish/audit";
import { auditAction } from "../publish/audit-actions";
import {
  buildVariableChanges,
  buildVariablesCall,
  newestBuild,
  PRODUCTION_BRANCH,
  sameCommit,
  siteBuildVariables,
  triggerBuildsBranch,
  type BuildState,
  type BuildTrigger,
  findSiteTrigger,
  triggersBuildingBranch,
} from "../publish/builds";
import { githubClient, type CloudflareClient, type GithubClient, type HttpFetch } from "../publish/http";
import { primaryAddress } from "../publish/live-build-info";
import { nowOf, operationCloudflare } from "../publish/operation-base";
import { liveSeoChecklist } from "../publish/post-deploy-report";
import { listWorkerTriggers, recentBuilds } from "../publish/provision-builds";
import { readGithubToken, readSecrets } from "../publish/secrets";
import { siteMissing } from "../publish/site-checks";
import { readPublishStatus, type StatusDeps } from "../publish/site-status";
import { PUBLISH_BADGE_LABELS, type PublishStatus } from "../publish/types";
import { listDomains } from "../publish/workers-api";
import { GH_LOGIN, technicianCommandOf } from "./technician-commands";

/** The lines, in the order they are shown: the id, the §0b line it belongs to, and its name. */
const LINES = [
  { id: "online", item: 2, label: "Δημοσιευμένος και η έκδοση είναι η τελευταία δημοσίευση" },
  { id: "seo", item: 2, label: "Ο έλεγχος για το Google της τελευταίας δημοσίευσης πέρασε" },
  { id: "notTest", item: 2, label: "Η τελευταία δημοσίευση δεν ήταν δοκιμαστική" },
  { id: "missing", item: 3, label: "Η «Δημοσίευση» δεν σταματά (καμία κόκκινη γραμμή)" },
  { id: "account", item: 4, label: "Ο λογαριασμός Cloudflare είναι του πελάτη (Account ID)" },
  { id: "members", item: 5, label: "Μέλη του λογαριασμού Cloudflare" },
  { id: "builds", item: 6, label: "Ρυθμίσεις κατασκευής και μεταβλητές" },
  { id: "build", item: 7, label: "Η τελευταία κατασκευή πέτυχε και είναι η δημοσιευμένη έκδοση" },
  { id: "domain", item: 8, label: "Ο τομέας είναι συνδεδεμένος" },
  { id: "workersDev", item: 8, label: "Το workers.dev και οι προεπισκοπήσεις είναι κλειστά" },
  { id: "https", item: 8, label: "Το «Always Use HTTPS» είναι ανοιχτό" },
  { id: "repo", item: 9, label: "Το αποθετήριο είναι ιδιωτικό και έχει τον ιστότοπο και το αντίγραφο ασφαλείας" },
  { id: "collaborators", item: 9, label: "Κανένας συνεργάτης στο αποθετήριο με δικαίωμα εγγραφής" },
  { id: "pages", item: 10, label: "Οι σελίδες απαντούν" },
  { id: "noindex", item: 10, label: "Το noindex υπάρχει μόνο όσο ο ιστότοπος είναι κρυφός" },
  { id: "canonical", item: 10, label: "Το canonical και το sitemap δείχνουν τη σωστή διεύθυνση" },
  { id: "admin", item: 10, label: "Το /admin απαντά 404" },
] as const;

export type VerifyLineId = (typeof LINES)[number]["id"];

/** What `verifyHandover` judges: the site's files, the provider clients and what was read from the live site. */
export interface VerifyInput {
  /** The site's folder name: the audit log of the `/admin` read is kept under it. */
  readonly slug: string;
  /** The site's `deploy` block; `null` or not provisioned: nothing was published, so nothing can be read. */
  readonly deploy: SiteDeploy | null;
  /** The Account ID the client file (the preset's `handoff`) names, `null` when it has none. */
  readonly clientFileAccountId: string | null;
  /** The red rows of «Τι λείπει πριν τη δημοσίευση»; `null` when they could not be read. */
  readonly blockingMissing: number | null;
  /** The e-mail of the key's Cloudflare user (the Owner's login), the Doctor's Cloudflare login and the colleagues'. */
  readonly ownerEmail: string | null;
  readonly doctorEmail: string | null;
  readonly colleagues: readonly string[];
  /** «Κατάσταση δημοσίευσης…», or `null` when it could not be read. */
  readonly status: PublishStatus | null;
  /** The domain checks of the guide (D6, D7, D8), or `null` when they could not be read. */
  readonly checks: HandoverChecks | null;
  /** The live site's SEO checklist, or `null` when it could not be read. */
  readonly seo: SeoChecklistResult | null;
  /** Read-only clients; `null` = no key / no GitHub login. */
  readonly cf: CloudflareClient | null;
  readonly gh: GithubClient | null;
  /** The command a technician runs when `gh` is `null` because the token could not be read (not installed, too old, not signed in); else the sign-in. */
  readonly ghTechnician?: string | null;
  /** Reads the live site's `/admin`. */
  readonly fetch: HttpFetch;
  readonly checkedAt: string;
}

const NOT_PUBLISHED = "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη, οπότε δεν υπάρχει τι να διαβαστεί.";
const NOT_PUBLISHED_TODO = "Κάντε πρώτα την «Πρώτη δημοσίευση…» και ξανατρέξτε τον έλεγχο.";
const NO_CLOUDFLARE_KEY = "Το κλειδί Cloudflare των «Ρυθμίσεων δημοσίευσης…» δεν είναι αποθηκευμένο ή δεν φτάνει στον λογαριασμό του ιστότοπου.";
const NO_CLOUDFLARE_KEY_TODO = "Αποθηκεύστε το κλειδί στις «Ρυθμίσεις δημοσίευσης…» και ξανατρέξτε τον έλεγχο, ή κάντε τον έλεγχο με το χέρι στο Cloudflare.";
const NO_GITHUB = "Ο υπολογιστής δεν είναι συνδεδεμένος στον λογαριασμό GitHub των «Ρυθμίσεων δημοσίευσης…».";
export const NO_GITHUB_TODO = "Ζητήστε από τον τεχνικό σας να συνδέσει τον λογαριασμό GitHub των ρυθμίσεων και ξανατρέξτε τον έλεγχο, ή κάντε τον έλεγχο με το χέρι στο GitHub.";
const PROVIDER_UNREAD = "Ο πάροχος δεν απάντησε ή το κλειδί δεν έχει άδεια για αυτή την ανάγνωση.";
const BUILD_WAIT_TODO = "Περιμένετε λίγα λεπτά και ξανατρέξτε τον έλεγχο.";
const PROVIDER_UNREAD_TODO = "Ξανατρέξτε τον έλεγχο σε λίγο· αν επιμένει, δείτε τις «Ρυθμίσεις δημοσίευσης…» για τις άδειες του κλειδιού ή κάντε τον έλεγχο με το χέρι.";
const SITE_UNREAD = "Οι σελίδες του ιστότοπου δεν διαβάστηκαν.";
const SITE_UNREAD_TODO = "Ανοίξτε τον ιστότοπο στο πρόγραμμα περιήγησης, δείτε ότι απαντά, και ξανατρέξτε τον έλεγχο.";

function lineOf(id: VerifyLineId, state: HandoverVerifyState, note: string, todo: string | null = null, technician?: string): HandoverVerifyLine {
  const definition = LINES.find((candidate) => candidate.id === id) ?? LINES[0];
  return { id, item: definition.item, label: ui(definition.label), state, note, todo: state === "pass" ? null : todo, ...(technician && state !== "pass" ? { technician } : {}) };
}

const pass = (id: VerifyLineId, note: string) => lineOf(id, "pass", note);
const fail = (id: VerifyLineId, note: string, todo: string) => lineOf(id, "fail", note, todo);
const unreadable = (id: VerifyLineId, note: string, todo: string, technician?: string) => lineOf(id, "unreadable", note, todo, technician);

const UNPUBLISHED_TODO = "Υπάρχουν αλλαγές που δεν δημοσιεύτηκαν· δημοσιεύστε πρώτα και ξανατρέξτε τον έλεγχο.";

/** A live page is judged against the local content: with unpublished edits a finding may be theirs, so the to-do says to publish first. */
function liveFindingTodo(todo: string, status: PublishStatus | null): string {
  return status?.badge === "unpublished_changes" ? `${todo} ${ui(UNPUBLISHED_TODO)}` : todo;
}

/** Every one of `ids` «δεν διαβάστηκε»; the technician's command sits on the first only, so the list shows one fold, not one per row. */
function allUnreadable(ids: readonly VerifyLineId[], note: string, todo: string, technician?: string): HandoverVerifyLine[] {
  return ids.map((id, index) => unreadable(id, ui(note), ui(todo), index === 0 ? technician : undefined));
}

/** `work`'s lines, or every one of `ids` «δεν διαβάστηκε» when it throws. The error's text is never shown: it may name a secret. */
async function readingOrUnreadable(ids: readonly VerifyLineId[], work: () => Promise<HandoverVerifyLine[]>): Promise<HandoverVerifyLine[]> {
  try {
    return await work();
  } catch {
    return allUnreadable(ids, PROVIDER_UNREAD, PROVIDER_UNREAD_TODO);
  }
}

// ——— In the Owner's editor (§0b lines 2 to 4) ———

function statusLines(input: VerifyInput): HandoverVerifyLine[] {
  const { status, deploy, seo } = input;
  const lines: HandoverVerifyLine[] = [];
  if (status === null) {
    lines.push(unreadable("online", ui("«Κατάσταση δημοσίευσης…» δεν διαβάστηκε (χωρίς κλειδί ή χωρίς απάντηση από το Cloudflare)."), ui(PROVIDER_UNREAD_TODO)));
  } else if (status.liveSha === null) {
    lines.push(unreadable("online", ui("Ο ιστότοπος δεν απάντησε με την έκδοσή του."), ui("Ελέγξτε ότι ο ιστότοπος ανοίγει και ξανατρέξτε τον έλεγχο σε λίγο.")));
  } else if ((status.badge === "online" || status.badge === "unpublished_changes") && status.liveSha === status.publishedSha) {
    lines.push(pass("online", ui("Δημοσιευμένος· οι επισκέπτες βλέπουν την τελευταία δημοσίευση.")));
  } else {
    const note = status.liveSha !== status.publishedSha ? ui("Ο δημοσιευμένος ιστότοπος δείχνει άλλη έκδοση από την τελευταία δημοσίευση.") : ui("Κατάσταση: {badge}.", { badge: ui(PUBLISH_BADGE_LABELS[status.badge]) });
    lines.push(fail("online", note, ui("Ανοίξτε «Κατάσταση δημοσίευσης…», περιμένετε την κατασκευή ή πατήστε «Νέα κατασκευή».")));
  }
  if (seo === null) {
    lines.push(unreadable("seo", ui(SITE_UNREAD), ui(SITE_UNREAD_TODO)));
  } else if (seo.failures.length === 0) {
    lines.push(pass("seo", ui("Πέρασε σε {pages} σελίδες.", { pages: seo.pagesChecked })));
  } else {
    lines.push(fail("seo", ui("{count} ευρήματα στον έλεγχο για το Google.", { count: seo.failures.length }), liveFindingTodo(ui("Ανοίξτε «Κατάσταση δημοσίευσης…» για τη λίστα, διορθώστε και δημοσιεύστε ξανά."), status)));
  }
  if (deploy?.test === true) {
    lines.push(fail("notTest", ui("Η τελευταία δημοσίευση ήταν δοκιμαστική."), ui("Κάντε μια κανονική «Δημοσίευση» από την κάρτα του ιστότοπου.")));
  } else {
    lines.push(pass("notTest", ui("Κανονική δημοσίευση.")));
  }
  return lines;
}

function missingLine(blocking: number | null): HandoverVerifyLine {
  if (blocking === null) return unreadable("missing", ui("Οι έλεγχοι πριν τη δημοσίευση δεν διαβάστηκαν."), ui("Ανοίξτε «Τι λείπει πριν τη δημοσίευση» και δείτε τη λίστα."));
  if (blocking === 0) return pass("missing", ui("Καμία κόκκινη γραμμή."));
  return fail("missing", ui("{count} κόκκινες γραμμές σταματούν τη «Δημοσίευση».", { count: blocking }), ui("Ανοίξτε «Τι λείπει πριν τη δημοσίευση» και διορθώστε τες με «Μετάβαση»."));
}

function accountLine(deploy: SiteDeploy, clientFileAccountId: string | null): HandoverVerifyLine {
  const published = deploy.cloudflare?.accountId?.toLowerCase() ?? null;
  if (published === null) return unreadable("account", ui("Ο ιστότοπος δεν έχει γνωστό λογαριασμό Cloudflare."), ui("Επιλέξτε «Κατάσταση δημοσίευσης…» για νέο έλεγχο."));
  if (clientFileAccountId === null) return unreadable("account", ui("Το αρχείο του πελάτη δεν έχει Account ID για σύγκριση."), ui("Συγκρίνετε με το χέρι το Account ID της κάρτας με αυτό του λογαριασμού του ιατρού."));
  if (clientFileAccountId.toLowerCase() === published) return pass("account", ui("Το Account ID της κάρτας είναι αυτό του αρχείου πελάτη."));
  return fail("account", ui("Το Account ID της κάρτας διαφέρει από αυτό του αρχείου πελάτη."), ui("Ο ιστότοπος μπορεί να είναι σε λάθος λογαριασμό: μην κάνετε άλλο βήμα, ελέγξτε τον λογαριασμό στο Cloudflare."));
}

// ——— In the Doctor's Cloudflare account (§0b lines 5 to 8) ———

const SUPER_ADMINISTRATOR = "Super Administrator";
const ADMINISTRATOR = "Administrator";
const ADMINISTRATOR_READ_ONLY = "Administrator Read Only";

interface MemberAnswer {
  readonly email?: string;
  readonly user?: { readonly email?: string };
  readonly roles?: ReadonlyArray<{ readonly name?: string }>;
}

function roleNames(member: MemberAnswer): string[] | null {
  if (!Array.isArray(member.roles)) return null;
  return member.roles.map((role) => role.name ?? "");
}

/** Whether a role list holds `name`: the role of that name, or its long form («Super Administrator - All Privileges»). */
function hasRole(names: readonly string[], name: string): boolean {
  return names.some((candidate) => candidate === name || candidate.startsWith(`${name} - `));
}

/** One member judged against the role he must have; the problem sentence, or `null` when he is as he should be. */
function roleProblem(member: MemberAnswer | undefined, email: string, role: string): string | null {
  if (!member) return ui("Λείπει το μέλος {email}.", { email });
  const names = roleNames(member);
  if (names !== null && hasRole(names, role)) return null;
  return ui("Το μέλος {email} δεν έχει τον ρόλο {role}.", { email, role });
}

/** The key holder is the Owner, or a colleague on a colleague's editor: a colleague is only an Administrator. */
function ownerRole(input: VerifyInput): string {
  const owner = input.ownerEmail?.toLowerCase();
  const holderIsColleague = owner !== undefined && input.colleagues.some((email) => email.toLowerCase() === owner);
  return holderIsColleague ? ADMINISTRATOR : SUPER_ADMINISTRATOR;
}

async function membersLine(input: VerifyInput, accountId: string, cf: CloudflareClient): Promise<HandoverVerifyLine> {
  const members = await cf.list<MemberAnswer>(`/accounts/${accountId}/members`);
  const byEmail = new Map<string, MemberAnswer>();
  for (const member of members) byEmail.set((member.user?.email ?? member.email ?? "").toLowerCase(), member);
  if (members.some((member) => roleNames(member) === null)) {
    return unreadable("members", ui("Το Cloudflare δεν έδειξε τους ρόλους των μελών."), ui("Ελέγξτε στο Cloudflare: Account settings → Members."));
  }
  const problems: string[] = [];
  const known = new Set<string>();
  const wanted: Array<{ email: string | null; role: string }> = [
    { email: input.ownerEmail, role: ownerRole(input) },
    { email: input.doctorEmail, role: SUPER_ADMINISTRATOR },
    ...input.colleagues.map((email) => ({ email, role: ADMINISTRATOR })),
  ];
  for (const { email, role } of wanted) {
    if (email === null) continue;
    known.add(email.toLowerCase());
    const problem = roleProblem(byEmail.get(email.toLowerCase()), email, role);
    if (problem) problems.push(problem);
  }
  // With the Owner's or the Doctor's address unknown, a member nobody listed may be that person: not judged here.
  const everyoneKnown = input.ownerEmail !== null && input.doctorEmail !== null;
  for (const [email, member] of everyoneKnown ? byEmail : []) {
    if (known.has(email)) continue;
    if (!hasRole(roleNames(member) ?? [], ADMINISTRATOR_READ_ONLY)) problems.push(ui("Άγνωστο μέλος: {email}.", { email }));
  }
  if (problems.length > 0) return fail("members", problems.join(" "), ui("Διορθώστε τα μέλη στο Cloudflare: Account settings → Members (ο ιατρός και εσείς Super Administrator, οι συνεργάτες Administrator, οι υπόλοιποι Administrator Read Only)."));
  if (input.ownerEmail === null || input.doctorEmail === null) {
    return unreadable("members", ui("Το email του Cloudflare σας ή του ιατρού δεν είναι γνωστό, οπότε δεν γίνεται σύγκριση με τα μέλη."), ui("Γράψτε το email του ιατρού στους «Λογαριασμοί» του πελάτη, αποθηκεύστε ξανά το κλειδί στις «Ρυθμίσεις δημοσίευσης…» και ξανατρέξτε τον έλεγχο."));
  }
  return pass("members", ui("{count} μέλη, όλα με τον σωστό ρόλο.", { count: members.length }));
}

/** The trigger that builds `main`, as Restoria names it, else any trigger of the Worker that builds `main`. */
function mainTrigger(triggers: readonly BuildTrigger[]): BuildTrigger | null {
  return findSiteTrigger(triggers, "") ?? triggersBuildingBranch(triggers, PRODUCTION_BRANCH)[0] ?? null;
}

async function buildsLine(deploy: SiteDeploy, accountId: string, workerName: string, cf: CloudflareClient): Promise<HandoverVerifyLine> {
  const todo = ui("Ανοίξτε στο Cloudflare το Worker → Settings → Builds και διορθώστε, ή επιλέξτε «Δημοσίευση» ώστε να ξαναστηθούν οι ρυθμίσεις.");
  const trigger = mainTrigger(await listWorkerTriggers(cf, accountId, workerName));
  if (trigger === null || !triggerBuildsBranch(trigger, PRODUCTION_BRANCH)) return fail("builds", ui("Δεν υπάρχει αυτόματη κατασκευή για τις νέες δημοσιεύσεις."), todo);
  if (trigger.repoConnectionUuid === null) return fail("builds", ui("Η κατασκευή δεν είναι συνδεδεμένη με αποθετήριο."), todo);
  if (trigger.buildTokenUuid === null) return fail("builds", ui("Η κατασκευή δεν έχει κλειδί κατασκευής."), todo);
  // An attached site was set up elsewhere: it never got the two variables of the Restoria's own sites.
  if (deploy.mode === "attached" || deploy.url === null) return pass("builds", ui("Η αυτόματη κατασκευή και το κλειδί κατασκευής στη θέση τους (οι μεταβλητές δεν ισχύουν για ιστότοπο που συνδέθηκε όπως ήταν)."));
  const answer = await cf.getOrNull<unknown>(buildVariablesCall(accountId, trigger.uuid).path);
  const wrong = Object.keys(buildVariableChanges(answer ?? [], siteBuildVariables(deploy.url, deploy.domain)));
  if (wrong.length > 0) return fail("builds", ui("Οι μεταβλητές κατασκευής δεν έχουν την αναμενόμενη τιμή: {names}.", { names: wrong.join(", ") }), todo);
  return pass("builds", ui("Η αυτόματη κατασκευή, το κλειδί κατασκευής και οι μεταβλητές στη θέση τους."));
}

async function buildLine(input: VerifyInput, accountId: string, workerName: string, cf: CloudflareClient): Promise<HandoverVerifyLine> {
  const published = input.status?.publishedSha ?? input.deploy?.github?.lastPublishedSha ?? null;
  const newest = newestBuild(await recentBuilds(cf, accountId, workerName));
  const todo = ui("Ανοίξτε «Κατάσταση δημοσίευσης…», δείτε τον λόγο και πατήστε «Νέα κατασκευή».");
  if (newest === null) return fail("build", ui("Το Cloudflare δεν δείχνει καμία κατασκευή."), todo);
  if (newest.state !== "succeeded") return unsuccessfulBuildLine(newest.state, todo);
  if (!sameCommit(newest.commitSha, published)) return fail("build", ui("Η τελευταία κατασκευή πέτυχε, αλλά για άλλη έκδοση από την τελευταία δημοσίευση."), todo);
  return pass("build", ui("Η τελευταία κατασκευή πέτυχε για την τελευταία δημοσίευση."));
}

/** What a build that did not succeed means, in words. A build still going waits: asking for a «Νέα κατασκευή» then would start a second one. */
function unsuccessfulBuildLine(state: BuildState, failedTodo: string): HandoverVerifyLine {
  if (state === "queued") return unreadable("build", ui("Η τελευταία κατασκευή είναι ακόμη σε αναμονή."), ui(BUILD_WAIT_TODO));
  if (state === "building") return unreadable("build", ui("Η τελευταία κατασκευή δεν έχει τελειώσει ακόμη."), ui(BUILD_WAIT_TODO));
  if (state === "failed") return fail("build", ui("Η τελευταία κατασκευή απέτυχε."), failedTodo);
  if (state === "cancelled") return fail("build", ui("Η τελευταία κατασκευή ακυρώθηκε."), failedTodo);
  return fail("build", ui("Η κατάσταση της τελευταίας κατασκευής δεν είναι γνωστή."), failedTodo);
}

async function domainLine(domain: string, accountId: string, workerName: string, cf: CloudflareClient): Promise<HandoverVerifyLine> {
  const attached = await listDomains(cf, accountId, workerName);
  if (attached.some((entry) => entry.hostname.toLowerCase() === domain.toLowerCase())) return pass("domain", ui("Ο τομέας {domain} είναι συνδεδεμένος.", { domain }));
  return fail("domain", ui("Ο τομέας {domain} δεν υπάρχει στο Worker.", { domain }), ui("Επιλέξτε «Σύνδεση τομέα…» από την κάρτα του ιστότοπου."));
}

const NO_DOMAIN = "Ο ιστότοπος δεν έχει συνδεμένο τομέα.";
const NO_DOMAIN_TODO = "Επιλέξτε «Σύνδεση τομέα…» από την κάρτα του ιστότοπου αφού ο ιατρός αγοράσει τον τομέα.";

function domainCheckLine(id: "workersDev" | "https", verified: boolean | null, passed: string): HandoverVerifyLine {
  if (verified === null) return unreadable(id, ui("Το Cloudflare δεν απάντησε για αυτόν τον έλεγχο."), ui(PROVIDER_UNREAD_TODO));
  if (verified) return pass(id, ui(passed));
  return fail(id, ui("Δεν έχει γίνει ακόμη."), ui("Επιλέξτε ξανά «Σύνδεση τομέα…» από την κάρτα του ιστότοπου: το ολοκληρώνει."));
}

/** Lines 5 to 8: the site's Worker in the Doctor's Cloudflare account. */
async function cloudflareLines(input: VerifyInput, deploy: SiteDeploy): Promise<HandoverVerifyLine[]> {
  const ids = ["members", "builds", "build"] as const;
  const accountId = deploy.cloudflare?.accountId ?? null;
  const workerName = deploy.cloudflare?.workerName ?? null;
  const { cf } = input;
  const domainLines = await domainLinesOf(input, deploy, accountId, workerName);
  if (cf === null || accountId === null || workerName === null) return [...allUnreadable(ids, NO_CLOUDFLARE_KEY, NO_CLOUDFLARE_KEY_TODO), ...domainLines];
  const group = await Promise.all([
    readingOrUnreadable(["members"], async () => [await membersLine(input, accountId, cf)]),
    readingOrUnreadable(["builds"], async () => [await buildsLine(deploy, accountId, workerName, cf)]),
    readingOrUnreadable(["build"], async () => [await buildLine(input, accountId, workerName, cf)]),
  ]);
  return [...group.flat(), ...domainLines];
}

async function domainLinesOf(input: VerifyInput, deploy: SiteDeploy, accountId: string | null, workerName: string | null): Promise<HandoverVerifyLine[]> {
  const ids = ["domain", "workersDev", "https"] as const;
  if (deploy.domain === null) return ids.map((id) => fail(id, ui(NO_DOMAIN), ui(NO_DOMAIN_TODO)));
  const { cf, checks } = input;
  const attached = cf === null || accountId === null || workerName === null
    ? allUnreadable(["domain"], NO_CLOUDFLARE_KEY, NO_CLOUDFLARE_KEY_TODO)
    : await readingOrUnreadable(["domain"], async () => [await domainLine(deploy.domain as string, accountId, workerName, cf)]);
  return [
    ...attached,
    domainCheckLine("workersDev", checks?.workersDevOff ?? null, "Το workers.dev και οι προεπισκοπήσεις είναι κλειστά."),
    domainCheckLine("https", checks?.https ?? null, "Το «Always Use HTTPS» είναι ανοιχτό."),
  ];
}

// ——— On GitHub (§0b line 9) ———

const BACKUP_BRANCH = "restoria-draft";

interface CollaboratorAnswer {
  readonly login?: string;
  readonly permissions?: { readonly admin?: boolean; readonly maintain?: boolean; readonly push?: boolean };
}

/** A branch as the Owner reads it: what it holds, with the name GitHub shows in brackets (B5-09). */
function repoPartName(branch: string): string {
  if (branch === PRODUCTION_BRANCH) return ui("ο ιστότοπος ({branch})", { branch });
  return ui("το αντίγραφο ασφαλείας ({branch})", { branch });
}

async function repoLine(repo: string, gh: GithubClient): Promise<HandoverVerifyLine> {
  const todo = ui("Ανοίξτε το αποθετήριο στο GitHub: Settings → General → Danger Zone → Change visibility → Private, και ελέγξτε ότι έχει τον ιστότοπο και το αντίγραφο ασφαλείας.");
  const answer = await gh.getOrNull<{ private?: boolean }>(`/repos/${repo}`);
  if (answer === null) return fail("repo", ui("Το αποθετήριο {repo} δεν βρέθηκε.", { repo }), todo);
  if (answer.private !== true) return fail("repo", ui("Το αποθετήριο {repo} είναι δημόσιο.", { repo }), todo);
  const missing: string[] = [];
  for (const branch of [PRODUCTION_BRANCH, BACKUP_BRANCH]) {
    if ((await gh.getOrNull<unknown>(`/repos/${repo}/branches/${branch}`)) === null) missing.push(repoPartName(branch));
  }
  if (missing.length > 0) return fail("repo", ui("Λείπει από το αποθετήριο: {branches}.", { branches: missing.join(", ") }), ui("Δημοσιεύστε ξανά ώστε να ξαναγίνουν ο ιστότοπος (main) και το αντίγραφο ασφαλείας (restoria-draft)."));
  return pass("repo", ui("Ιδιωτικό, με τον ιστότοπο (main) και το αντίγραφο ασφαλείας (restoria-draft)."));
}

async function collaboratorsLine(repo: string, gh: GithubClient): Promise<HandoverVerifyLine> {
  const collaborators = await gh.list<CollaboratorAnswer>(`/repos/${repo}/collaborators?affiliation=direct`);
  // A collaborator whose permissions GitHub did not name is counted as one who can write: nothing is assumed safe.
  const writers = collaborators.filter((entry) => !entry.permissions || entry.permissions.admin || entry.permissions.maintain || entry.permissions.push);
  if (writers.length > 0) {
    const names = writers.map((entry) => entry.login ?? "?").join(", ");
    return fail("collaborators", ui("Συνεργάτες με δικαίωμα εγγραφής: {names}.", { names }), ui("Αφαιρέστε τους στο GitHub: Settings → Collaborators (ο ιατρός μπορεί να έχει μόνο ανάγνωση, αν το ζητήσει)."));
  }
  return pass("collaborators", ui("Κανένας συνεργάτης με δικαίωμα εγγραφής ({count} με ανάγνωση).", { count: collaborators.length }));
}

async function githubLines(input: VerifyInput, deploy: SiteDeploy): Promise<HandoverVerifyLine[]> {
  const ids = ["repo", "collaborators"] as const;
  const repo = deploy.github?.repo ?? null;
  if (input.gh === null || repo === null) return allUnreadable(ids, NO_GITHUB, NO_GITHUB_TODO, input.ghTechnician ?? GH_LOGIN);
  const { gh } = input;
  const group = await Promise.all([
    readingOrUnreadable(["repo"], async () => [await repoLine(repo, gh)]),
    readingOrUnreadable(["collaborators"], async () => [await collaboratorsLine(repo, gh)]),
  ]);
  return group.flat();
}

// ——— On the live site (§0b line 10) ———

const ADMIN_TIMEOUT_MS = 10_000;
const NOT_FOUND = 404;

async function adminLine(slug: string, address: string, fetchFn: HttpFetch): Promise<HandoverVerifyLine> {
  let status: number;
  try {
    const response = await fetchFn(`${address}/admin`, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(ADMIN_TIMEOUT_MS) });
    await response.body?.cancel();
    status = response.status;
  } catch {
    return unreadable("admin", ui(SITE_UNREAD), ui(SITE_UNREAD_TODO));
  }
  // The page was read: a log that cannot be written must not turn the answer into an error.
  appendAuditSafely(slug, { operation: "status", action: auditAction.handoverAdminRead(), ok: status === NOT_FOUND, detail: String(status) });
  if (status === NOT_FOUND) return pass("admin", ui("/admin απαντά 404: ο ιστότοπος δεν έχει επεξεργαστή."));
  return fail("admin", ui("/admin απάντησε {status}, όχι 404.", { status }), ui("Ο ιστότοπος δεν πρέπει να έχει σελίδα /admin: δημοσιεύστε ξανά με την τρέχουσα έκδοση της Restoria."));
}

function pageLines(seo: SeoChecklistResult | null, status: PublishStatus | null): HandoverVerifyLine[] {
  if (seo === null) return allUnreadable(["pages", "noindex", "canonical"], SITE_UNREAD, SITE_UNREAD_TODO);
  const failedWith = (...checks: string[]) => seo.failures.filter((failure) => checks.includes(failure.check));
  const notAnswered = failedWith("fetch");
  const lines: HandoverVerifyLine[] = [];
  if (notAnswered.length > 0) {
    lines.push(fail("pages", ui("{count} σελίδες δεν απάντησαν.", { count: notAnswered.length }), liveFindingTodo(ui("Ανοίξτε τις σελίδες στο πρόγραμμα περιήγησης και δείτε γιατί δεν ανοίγουν· μετά ξανατρέξτε τον έλεγχο."), status)));
  } else {
    lines.push(pass("pages", ui("Και οι {pages} σελίδες απαντούν.", { pages: seo.pagesChecked })));
  }
  // A page that did not answer was not judged for its tags: that is not a pass.
  const unjudged = (id: "noindex" | "canonical") => unreadable(id, ui("Δεν απάντησαν όλες οι σελίδες, οπότε δεν κρίθηκαν όλες."), ui(SITE_UNREAD_TODO));
  const noindexFailures = failedWith("noindex-consistency");
  if (noindexFailures.length > 0) {
    lines.push(fail("noindex", ui("{count} σελίδες δεν ακολουθούν τη ρύθμιση «Εκτός μηχανών αναζήτησης».", { count: noindexFailures.length }), liveFindingTodo(ui("Δημοσιεύστε ξανά· αν επιμένει, δείτε τον έλεγχο για το Google στην «Κατάσταση δημοσίευσης…»."), status)));
  } else if (notAnswered.length > 0) {
    lines.push(unjudged("noindex"));
  } else {
    lines.push(pass("noindex", ui("Το noindex ταιριάζει με τη ρύθμιση του ιστότοπου.")));
  }
  const canonicalFailures = failedWith("canonical", "sitemap");
  if (canonicalFailures.length > 0) {
    lines.push(fail("canonical", ui("{count} ευρήματα για canonical ή sitemap.", { count: canonicalFailures.length }), liveFindingTodo(ui("Ελέγξτε ότι ο «Τομέας» του ιστότοπου είναι ο σωστός και δημοσιεύστε ξανά."), status)));
  } else if (notAnswered.length > 0) {
    lines.push(unjudged("canonical"));
  } else {
    lines.push(pass("canonical", ui("Το canonical και το sitemap χρησιμοποιούν τη σωστή διεύθυνση.")));
  }
  return lines;
}

async function liveSiteLines(input: VerifyInput, deploy: SiteDeploy): Promise<HandoverVerifyLine[]> {
  const address = primaryAddress(deploy);
  const pages = pageLines(input.seo, input.status);
  if (address === null) return [...pages, ...allUnreadable(["admin"], SITE_UNREAD, SITE_UNREAD_TODO)];
  return [...pages, await adminLine(input.slug, address, input.fetch)];
}

// ——— The check ———

/** Every line of «Έλεγχος παράδοσης», in the order of `LINES`. Never throws; a read that fails is a line that cannot be read. */
export async function verifyHandover(input: VerifyInput): Promise<HandoverVerification> {
  const { deploy } = input;
  if (deploy === null || !isProvisioned(deploy)) {
    const lines = LINES.map((line) => (line.id === "missing" ? missingLine(input.blockingMissing) : unreadable(line.id, ui(NOT_PUBLISHED), ui(NOT_PUBLISHED_TODO))));
    return { lines, checkedAt: input.checkedAt };
  }
  const groups = await Promise.all([
    Promise.resolve([...statusLines(input), missingLine(input.blockingMissing), accountLine(deploy, input.clientFileAccountId)]),
    cloudflareLines(input, deploy),
    githubLines(input, deploy),
    liveSiteLines(input, deploy),
  ]);
  const byId = new Map(groups.flat().map((line) => [line.id, line] as const));
  const lines = LINES.map((line) => byId.get(line.id) ?? unreadable(line.id, ui(PROVIDER_UNREAD), ui(PROVIDER_UNREAD_TODO)));
  return { lines, checkedAt: input.checkedAt };
}

// ——— The route's reader ———

/** The Doctor's Cloudflare login as far as it is an e-mail address (it may also be a username: then it is not known). */
function emailOf(login: string | undefined): string | null {
  return login !== undefined && login.includes("@") ? login.trim() : null;
}

async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

/** «Έλεγχος παράδοσης» of site `slug`: reads the inputs (GET calls only) and judges them (`verifyHandover`). */
export async function readHandoverVerification(slug: string, deps: StatusDeps): Promise<HandoverVerification> {
  validateSiteSlug(slug);
  const site = readSite(slug);
  if (site.readOnly) throw new SiteError("read_only", 403, ui("Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο· ο έλεγχος παράδοσης αφορά ιστότοπους που δημοσιεύει ο επεξεργαστής."));
  const { deploy, handoff } = readSiteDeployAndHandoff(slug);
  const published = deploy !== null && isProvisioned(deploy);
  const secrets = await orNull(readSecrets);
  const cf = secrets ? operationCloudflare(slug, "status", secrets, deps, true) : null;
  // The token's failure is swallowed like every read here, but its command (gh missing, too old, not signed in) is kept.
  const tokenProblem: { technician: string | null } = { technician: null };
  const gh = secrets
    ? await orNull(async () => {
        const token = await readGithubToken(deps.run, secrets.expectedGithubLogin).catch((err: unknown) => {
          if (err instanceof SiteError) tokenProblem.technician = technicianCommandOf(err.details);
          throw err;
        });
        return githubClient({ token, fetch: deps.fetch, readOnly: true, onCall: auditCalls(slug, "status") });
      })
    : null;
  const address = deploy && published ? primaryAddress(deploy) : null;
  const [status, checks, seo] = await Promise.all([
    published ? orNull(() => readPublishStatus(slug, {}, deps)) : Promise.resolve(null),
    published && cf ? readHandoverChecks(slug, deps) : Promise.resolve(null),
    address ? orNull(() => liveSeoChecklist(deps.fetch, slug, address, auditAction.handoverPagesRead())) : Promise.resolve(null),
  ]);
  return verifyHandover({
    slug,
    deploy,
    clientFileAccountId: handoff.accountId,
    blockingMissing: await orNull(async () => siteMissing(slug).blocking.length),
    ownerEmail: secrets?.cloudflareEmail ?? null,
    doctorEmail: emailOf((await orNull(async () => siteClientAccounts(slug)))?.cloudflare.login),
    colleagues: (await orNull(async () => colleagueEmails())) ?? [],
    status,
    checks,
    seo,
    cf,
    gh,
    ghTechnician: tokenProblem.technician,
    fetch: deps.fetch,
    checkedAt: nowOf(deps).toISOString(),
  });
}
