/**
 * «Σύνδεση τομέα…» (plan 39 task 2b): the Doctor's domain is put on Cloudflare and attached to the site's Worker,
 * through the calls `provisioning/domain-attach.ts` describes (`POST /zones`, `PUT …/workers/domains`) —
 * `POST /restoria/api/sites/[slug]/domain`. Like every operation it is planned first (GET calls only) and runs only
 * once that plan is confirmed. In order:
 *
 * | Step | What | How |
 * |---|---|---|
 * | D1 | the domain's zone in the site's Cloudflare account (a domain bought there already has one) | list, `POST /zones` |
 * | R1… | each MX/TXT/CNAME record the domain already has in public DNS (`public-dns.ts`), copied into the zone | list, `POST …/dns_records` |
 * | D2 | the zone is active: the registrar names Cloudflare's nameservers (DNS pending ⇒ «χρειάζεται εσάς») | GET |
 * | D3 | the domain attached to the Worker | list, `PUT …/workers/domains` |
 * | W1 | `www.<domain>` attached to the Worker too (only when the domain is its zone's own name) | list, `PUT …/workers/domains` |
 * | W2 | a 301 redirect from `www.<domain>` to the domain (`www-redirect.ts`) | GET, `POST …/rulesets…` |
 * | G1 | the Google Search Console TXT record, only when a code was typed (`domain-finish.ts`) | list, `POST …/dns_records` |
 * | D4 | the build's address variables use the domain, and `deploy.domain` records it | `syncBuildVariables` |
 * | D6–D8 | Always Use HTTPS, workers.dev off now and in `wrangler.jsonc` (plan 62, `domain-finish.ts`) | GET, PATCH, POST, a push |
 * | D5 | a new build, so canonical addresses and the sitemap name the domain (none when D8 pushed: the push builds) | `startBuild` |
 *
 * D3–D8 (and W1–W2) wait for an active zone: a zone this run creates is pending until the registrar points at Cloudflare, so the
 * run stops after D1 with the two nameservers to set, and the same command later finishes the rest. The domain is
 * typed once in the dialog, or taken from the site (`deploy.domain`, `identity.domain`, the client file's).
 *
 * Once the domain is attached, `identity.domain` (the one place the form sender and the newsletter read) is written
 * with it (RS-UX-FIX-05, audit UX-005; UXF-25). A different one is overwritten too, and the result says «Ο «Τομέας»
 * άλλαξε από {old} σε {new}», because the form sender `no-reply@<domain>` and the newsletter read it and must name the
 * domain the site is now served on.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { asciiHostname } from "../lib/deploy-settings";
import { SiteError } from "../lib/site-error";
import { assertWritableSite, readSite, readSiteHandoff, saveSiteContent, updateSiteDeploy } from "../lib/sites";
import { planDnsRecordCreateCall, planWorkerDomainAttach, planZoneCreateCall } from "../provisioning/domain-attach";
import { siteBuildVariables } from "./builds";
import { publishError } from "./errors";
import type { CloudflareClient } from "./http";
import { withSiteLock } from "./lock";
import {
  auditConfirmation,
  nowOf,
  operationCloudflare,
  operationRunner,
  parseOperationRequest,
  requestRecord,
  requireProvisioned,
  runSteps,
  type OperationDeps,
  type PlannedStep,
  type ProvisionedSite,
} from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import { cloneOrFetch, githubRepoUrl, openWorkingCopy, siteRepoDir } from "./publish-checkout";
import type { PublishCommandRunner } from "./run-command";
import { buildVariablesToSet, startBuild, syncBuildVariables } from "./provision-builds";
import { describeRecord, readPublicDns, txtValue, type PublicDns, type PublicRecord } from "./public-dns";
import { requireSecrets } from "./secrets";
import {
  finishSteps,
  googleStep,
  googleVisibilitySentence,
  readFinishState,
  type FinishState,
  type WranglerPushContext,
} from "./domain-finish";
import { GOOGLE_CODE_INVALID, normalizeGoogleVerification } from "../lib/google-verification";
import type { OperationRequest, OperationResponse, StepReport } from "./types";
import { listDomains } from "./workers-api";
import {
  createWwwRedirect,
  hasWwwRedirect,
  readRedirectRuleset,
  wwwHostname,
  wwwRecordInTheWay,
  type RedirectRuleset,
} from "./www-redirect";
import { ui } from "@/lib/ui-text";

interface DomainRequest extends OperationRequest {
  /** The domain typed in the dialog; absent = the site's own (`defaultDomain`). */
  readonly domain?: string;
  /** «Κωδικός Google», as `google-site-verification=…`; absent = no G1 step. */
  readonly googleVerification?: string;
}

/** A zone as `GET /zones` lists it. */
export interface Zone {
  readonly id: string;
  readonly name: string;
  readonly status?: string;
  readonly name_servers?: readonly string[];
}

/** Where the domain stands, in the words the dialog shows (DNS pending, active, error). */
type DomainStatus = "pending" | "active" | "error";

const INVALID_DOMAIN = "Γράψτε τον τομέα του ιστότοπου χωρίς https:// και χωρίς www, π.χ. dr-onoma.gr.";
export const DOMAIN_PENDING_SENTENCE =
  "Ο τομέας περιμένει το DNS: στον καταχωρητή όπου αγοράστηκε ορίστε τους nameservers του Cloudflare που γράφει το βήμα. Η αλλαγή φτάνει σε λίγα λεπτά έως 48 ώρες· μετά επιλέξτε ξανά «Σύνδεση τομέα…» και θα συνεχίσει από εκεί.";
export const DOMAIN_ACTIVE_SENTENCE =
  "Ο τομέας είναι ενεργός και συνδεδεμένος με τον ιστότοπο. Το πιστοποιητικό HTTPS μπορεί να χρειαστεί έως 15 λεπτά· η νέα κατασκευή (συνήθως 2–3 λεπτά) βάζει τον τομέα στις διευθύνσεις του ιστότοπου.";
/** The plan, before «Σύνδεση» confirms it: the zone is active but the domain is not attached to the site yet (plan 62). */
export const DOMAIN_WILL_CONNECT_SENTENCE =
  "Ο τομέας είναι ενεργός στο Cloudflare και θα συνδεθεί με τον ιστότοπο με τη «Σύνδεση»: μαζί ανοίγει το «Always Use HTTPS» και κλείνει η διεύθυνση workers.dev, ώστε ο ιστότοπος να απαντά μόνο στον τομέα.";
/** The site's own `identity.domain` named another domain than the one just connected: it now names the connected one (UXF-25). */
export const IDENTITY_DOMAIN_CHANGED = "Ο «Τομέας» άλλαξε από {old} σε {new}.";
/** The domain is connected, but writing it into the site's settings failed (the site is opened elsewhere, or its file is not writable). */
export const IDENTITY_DOMAIN_NOT_SAVED =
  "Ο τομέας συνδέθηκε, αλλά δεν γράφτηκε στο πεδίο «Τομέας» των «Ρυθμίσεων ιστότοπου» → «Ταυτότητα»: γράψτε τον εκεί εσείς.";
export const DOMAIN_ERROR_SENTENCE =
  "Το Cloudflare δεν δέχεται αυτόν τον τομέα για τον λογαριασμό του ιστότοπου (π.χ. ανήκει ήδη σε άλλον λογαριασμό Cloudflare ή δεν έχει αγοραστεί). Ελέγξτε το όνομα και τον λογαριασμό στο Cloudflare (Domains) και δοκιμάστε ξανά.";
const ZONE_NOT_ACTIVE_YET = "Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.";
/** D2's title; the guide's domain step names it, so the Owner finds the step that shows the nameservers. */
export const DNS_STEP_TITLE = "Διευθύνσεις του τομέα (DNS)";
/** The domain already receives email (it has MX): what is copied, and the DKIM keys nobody can read from outside. */
export const DOMAIN_HAS_EMAIL =
  "Υπάρχει email σε αυτόν τον τομέα. Οι εγγραφές MX, TXT και CNAME που βρέθηκαν («Διεύθυνση του τομέα (εγγραφή DNS)») αντιγράφονται στο Cloudflare πριν αλλάξουν οι nameservers. Τα κλειδιά DKIM (…._domainkey) δεν φαίνονται απ' έξω: ζητήστε τα από τον πάροχο του email και προσθέστε τα στο Cloudflare (DNS → Records) πριν αλλάξετε τους nameservers.";
export const PUBLIC_DNS_UNREAD =
  "Δεν διαβάστηκαν όλες οι δημόσιες εγγραφές DNS του τομέα. Πριν αλλάξετε τους nameservers, συγκρίνετε στο Cloudflare (DNS → Records) τις εγγραφές MX, TXT και CNAME με αυτές του σημερινού παρόχου.";
/** W1 cannot attach `www` while the zone holds another record there (Cloudflare refuses to replace it). */
export const WWW_RECORD_IN_THE_WAY =
  "Το www.{domain} έχει ήδη εγγραφή DNS στο Cloudflare (π.χ. του παλιού παρόχου), οπότε δεν μπορεί να συνδεθεί με τον ιστότοπο. Στο Cloudflare ανοίξτε DNS → Records, διαγράψτε τις εγγραφές A, AAAA ή CNAME με όνομα www και επιλέξτε ξανά «Σύνδεση τομέα…».";
/** W2 while W1 cannot attach `www` yet: a redirect from a name that does not answer would be claimed but never work. */
export const WWW_REDIRECT_WAITS = "Θα γίνει όταν συνδεθεί το www.";
/** A zone that is already active answers DNS itself: nothing to copy from the old provider. */
const NOTHING_TO_COPY: PublicDns = { records: [], complete: true };

/** The typed domain in its ASCII form, without `https://`, a path or a leading `www.`; `null` when it is not one. */
export function normalizeDomain(typed: string): string | null {
  const bare = typed.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  if (bare === "" || !bare.includes(".")) return null;
  return asciiHostname(bare);
}

export function parseDomainRequest(body: unknown): DomainRequest {
  const record = requestRecord(body);
  const google = parseGoogleVerification(record.googleVerification);
  const base = { ...parseOperationRequest(record), ...(google ? { googleVerification: google } : {}) };
  const domain = record.domain;
  if (domain === undefined) return base;
  const normalized = typeof domain === "string" ? normalizeDomain(domain) : null;
  if (!normalized) throw new SiteError("invalid_request", 400, INVALID_DOMAIN, { field: "domain" });
  return { ...base, domain: normalized };
}

/** The optional Google code: absent or empty = none; anything else must be one (`normalizeGoogleVerification`). */
function parseGoogleVerification(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const normalized = typeof value === "string" ? normalizeGoogleVerification(value) : null;
  if (!normalized) throw new SiteError("invalid_request", 400, GOOGLE_CODE_INVALID, { field: "googleVerification" });
  return normalized;
}

/** The domain the site already names: attached, else its document's `identity.domain`, else the client file's. */
export function defaultDomain(slug: string, site: ProvisionedSite): string | null {
  const candidates = [site.deploy.domain, readSite(slug).content.identity.domain, readSiteHandoff(slug).domain];
  for (const candidate of candidates) {
    const domain = typeof candidate === "string" ? normalizeDomain(candidate) : null;
    if (domain) return domain;
  }
  return null;
}

/**
 * «Τομέας» (`identity.domain`) after the domain is attached: written with `domain` while it is empty, kept
 * when it already names `domain` (any spelling), and written with `domain` when it names another, with a sentence
 * saying from which to which (UXF-25).
 */
export function adoptIdentityDomain(slug: string, domain: string): string[] {
  const { meta, content } = readSite(slug);
  const current = content.identity.domain?.trim() ?? "";
  if (current !== "" && normalizeDomain(current) === domain) return [];
  try {
    const identity = { ...content.identity, domain };
    saveSiteContent(slug, { ...content, identity }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
    return current === "" ? [] : [ui(IDENTITY_DOMAIN_CHANGED, { old: current, new: domain })];
  } catch (err) {
    if (err instanceof SiteError) return [ui(IDENTITY_DOMAIN_NOT_SAVED)];
    throw err;
  }
}

/** The zone that holds `domain` (its own name, or a parent's), or `null`. GET only. */
export async function findZone(cf: CloudflareClient, accountId: string, domain: string): Promise<Zone | null> {
  const zones = await cf.list<Zone>(`/zones?account.id=${encodeURIComponent(accountId)}`);
  const labels = domain.split(".");
  for (let start = 0; start < labels.length - 1; start++) {
    const name = labels.slice(start).join(".");
    const zone = zones.find((entry) => entry.name === name);
    if (zone) return zone;
  }
  return null;
}

function zoneStatus(zone: Pick<Zone, "status">): DomainStatus {
  if (zone.status === "active") return "active";
  if (zone.status === "pending" || zone.status === "initializing") return "pending";
  return "error";
}

function nameServersSentence(zone: Pick<Zone, "name_servers">): string {
  const servers = zone.name_servers ?? [];
  if (servers.length === 0) return ui("Οι nameservers φαίνονται στο Cloudflare: Domains → ο τομέας → DNS.");
  return `Nameservers: ${servers.join(ui(" και "))}.`;
}

/**
 * Why Cloudflare does not count a zone as active, in words; any other status says nothing (the raw word is in the audit
 * log). `initializing` is not here: `zoneStatus` counts it as pending, which names the nameservers to set.
 */
const ZONE_INACTIVE_REASONS: ReadonlyMap<string, string> = new Map([
  ["moved", " (μεταφέρθηκε σε άλλον λογαριασμό)"],
  ["deactivated", " (απενεργοποιήθηκε)"],
]);

function zoneInactiveDetail(zone: Zone, domain: string): string {
  const reason = ZONE_INACTIVE_REASONS.get(zone.status ?? "");
  return ui("{domain}: ο τομέας δεν είναι ενεργός στο Cloudflare{reason}.", { domain, reason: reason === undefined ? "" : ui(reason) });
}

/** D2 for a zone that is not active: what to do, with Cloudflare's page of the zone. */
function zoneNotActiveReport(accountId: string, zone: Zone, domain: string): StepReport {
  const status = zoneStatus(zone);
  const instructions = status === "pending" ? `${DOMAIN_PENDING_SENTENCE} ${nameServersSentence(zone)}` : DOMAIN_ERROR_SENTENCE;
  return {
    id: "D2",
    title: ui(DNS_STEP_TITLE),
    state: "needs_you",
    detail: status === "pending" ? ui("{domain}: DNS σε αναμονή", { domain }) : zoneInactiveDetail(zone, domain),
    manual: { instructions, url: `https://dash.cloudflare.com/${accountId}/${zone.name}` },
  };
}

/** What Cloudflare holds for the domain and the site now. GET only. */
interface DomainState {
  readonly zone: Zone | null;
  /** The zone's DNS records (empty without a zone). */
  readonly zoneRecords: readonly ZoneRecord[];
  readonly attached: boolean;
  /** `www.<domain>` is attached to the Worker too. */
  readonly wwwAttached: boolean;
  /** The zone's Single Redirect ruleset (`null`: none yet, or not read because the zone is not active). */
  readonly redirects: RedirectRuleset | null;
  readonly variables: readonly string[];
  /** HTTPS and workers.dev (`domain-finish.ts`); `null` until the zone is active. */
  readonly finish: FinishState | null;
}

/** A record as `GET /zones/{id}/dns_records` lists it. */
interface ZoneRecord {
  readonly type: string;
  readonly name: string;
  readonly content: string;
}

/**
 * D8 reads the site's `wrangler.jsonc` from the working copy. A copy released after a finished publish (RS-SCALE-06) is
 * cloned again first, through the operation's runner; a clone that fails leaves D8 shown as still to do, as with no copy.
 */
async function ensureWranglerCopy(slug: string, site: ProvisionedSite, run: PublishCommandRunner): Promise<void> {
  if (existsSync(join(siteRepoDir(slug), "wrangler.jsonc"))) return;
  try {
    await cloneOrFetch(openWorkingCopy(slug, run), githubRepoUrl(site.github.repo));
  } catch {
    // Only the reading of D8 is lost: the confirmed run syncs the copy itself and fails there with its own sentence.
  }
}

async function readDomainState(cf: CloudflareClient, slug: string, site: ProvisionedSite, domain: string, run: PublishCommandRunner): Promise<DomainState> {
  const zone = await findZone(cf, site.accountId, domain);
  const zoneRecords = zone ? await cf.list<ZoneRecord>(`/zones/${zone.id}/dns_records`) : [];
  if (!zone || zoneStatus(zone) !== "active") {
    return { zone, zoneRecords, attached: false, wwwAttached: false, redirects: null, variables: [], finish: null };
  }
  await ensureWranglerCopy(slug, site, run);
  const [domains, changes, redirects, finish] = await Promise.all([
    listDomains(cf, site.accountId, site.workerName),
    site.deploy.url ? buildVariablesToSet(cf, site.accountId, site.triggerId, siteBuildVariables(site.deploy.url, domain)) : Promise.resolve({}),
    handlesWww(zone, domain) ? readRedirectRuleset(cf, zone.id) : Promise.resolve(null),
    readFinishState(cf, slug, site, zone.id),
  ]);
  const hostnames = domains.map((entry) => entry.hostname);
  return {
    zone,
    zoneRecords,
    attached: hostnames.includes(domain),
    wwwAttached: hostnames.includes(wwwHostname(domain)),
    redirects,
    variables: Object.keys(changes),
    finish,
  };
}

/** `www` is set up only for the zone's own name (`dr-onoma.gr`), never for a sub-domain like `site.dr-onoma.gr`. */
function handlesWww(zone: Pick<Zone, "name"> | null, domain: string): boolean {
  return zone === null || zone.name === domain;
}

/** A record's content compared as DNS means it: TXT without its quotes, host names without case or the final dot. */
function comparableContent(type: string, content: string): string {
  if (type === "TXT") return txtValue(content);
  return content.trim().toLowerCase().replace(/\.$/, "");
}

/** The zone already answers `record`. A name holds one CNAME only, so any CNAME there counts (a second is refused). */
function zoneHasRecord(zoneRecords: readonly ZoneRecord[], record: PublicRecord): boolean {
  return zoneRecords.some((entry) => {
    if (entry.type !== record.type || entry.name.toLowerCase() !== record.name.toLowerCase()) return false;
    if (record.type === "CNAME") return true;
    return comparableContent(entry.type, entry.content) === comparableContent(record.type, record.content);
  });
}

/** R1…: one step per public record the zone does not answer yet; it runs after D1, so a zone created there is used. */
function recordSteps(publicDns: PublicDns, state: DomainState, writer: CloudflareClient, created: { zone: Zone | null }): PlannedStep[] {
  return publicDns.records.map((record, index): PlannedStep => {
    const exists = zoneHasRecord(state.zoneRecords, record);
    return {
      report: { id: `R${index + 1}`, title: ui("Διεύθυνση του τομέα (εγγραφή DNS)"), state: exists ? "exists" : "will_create", detail: describeRecord(record) },
      run: exists ? undefined : () => createRecord(writer, state.zone ?? created.zone, record),
    };
  });
}

async function createRecord(cf: CloudflareClient, zone: Zone | null, record: PublicRecord): Promise<void> {
  if (!zone) throw new Error("createRecord: the domain's zone does not exist yet");
  const call = planDnsRecordCreateCall(zone.id, record);
  await cf.send("POST", call.path, call.body);
}

/** The sentences about the domain's existing records: email found, or records that could not be read. */
function publicDnsWarnings(publicDns: PublicDns): string[] {
  const warnings: string[] = [];
  if (publicDns.records.some((record) => record.type === "MX")) warnings.push(DOMAIN_HAS_EMAIL);
  if (!publicDns.complete) warnings.push(PUBLIC_DNS_UNREAD);
  return warnings;
}

/** POST /zones as `domain-attach.ts` plans it; a lasting refusal is said in Greek (another account, not bought). */
async function createZone(cf: CloudflareClient, accountId: string, domain: string): Promise<Zone> {
  const call = planZoneCreateCall(domain, accountId);
  try {
    return await cf.send<Zone>("POST", call.path, call.body);
  } catch (err) {
    if (err instanceof SiteError && err.code === "provider_error" && Number(err.details.status) < 500) {
      throw publishError("provider_error", { ...err.details, reason: "zone_refused" }, DOMAIN_ERROR_SENTENCE);
    }
    throw err;
  }
}

/** D3–D8 once the zone is active: attach, the build's addresses, HTTPS and workers.dev, a new build. */
function activeSteps(
  slug: string,
  site: ProvisionedSite,
  domain: string,
  zone: Zone,
  state: DomainState,
  cf: CloudflareClient,
  push: WranglerPushContext,
): PlannedStep[] {
  const attach = planWorkerDomainAttach({ domain, slug: site.workerName, zoneId: zone.id, cloudflareAccountId: site.accountId });
  const recorded = site.deploy.domain === domain;
  const addressesReady = state.variables.length === 0 && recorded;
  return [
    {
      report: { id: "D3", title: ui("Σύνδεση τομέα"), state: state.attached ? "exists" : "will_create", detail: ui("{domain} → ο ιστότοπος «{name}» στο Cloudflare", { domain, name: site.workerName }) },
      run: state.attached ? undefined : async () => void (await cf.send("PUT", attach.path, attach.body)),
    },
    ...wwwSteps(site, domain, zone, state, cf),
    {
      report: { id: "D4", title: ui("Διευθύνσεις ιστότοπου"), state: addressesReady ? "exists" : "will_create", detail: `https://${domain}` },
      run: addressesReady ? undefined : () => useDomainInBuild(slug, site, domain, cf),
    },
    ...(state.finish ? finishSteps(slug, site, zone, state.finish, cf, push) : []),
    {
      report: { id: "D5", title: ui("Νέα κατασκευή"), state: addressesReady ? "exists" : "will_create", detail: ui("Συνήθως 2–3 λεπτά στο Cloudflare.") },
      run: addressesReady ? undefined : () => startBuildUnlessPushed(cf, site, push),
    },
  ];
}

/** D5: D8's push starts a build by itself, and a second one would only wait behind it. */
async function startBuildUnlessPushed(cf: CloudflareClient, site: ProvisionedSite, push: WranglerPushContext): Promise<void> {
  if (push.pushed.value) return;
  await startBuild(cf, site.accountId, site.triggerId);
}

/** W1–W2 once the zone is active: `www.<domain>` on the Worker, then its 301 to the domain. None for a sub-domain. */
function wwwSteps(site: ProvisionedSite, domain: string, zone: Zone, state: DomainState, cf: CloudflareClient): PlannedStep[] {
  if (!handlesWww(zone, domain)) return [];
  const www = wwwHostname(domain);
  const attach = planWorkerDomainAttach({ domain: www, slug: site.workerName, zoneId: zone.id, cloudflareAccountId: site.accountId });
  const redirectExists = hasWwwRedirect(state.redirects);
  const attachStep = wwwAttachStep(site, domain, zone, state, async () => void (await cf.send("PUT", attach.path, attach.body)));
  const title = ui("Ανακατεύθυνση www");
  const detail = `${www} → https://${domain} (301)`;
  // An old www record in the way (W1 needs the Owner) keeps www on the old host: the rule would never apply to it.
  if (!redirectExists && attachStep.report.state === "needs_you") {
    return [attachStep, { report: { id: "W2", title, state: "skipped", detail: ui(WWW_REDIRECT_WAITS) } }];
  }
  return [
    attachStep,
    {
      report: { id: "W2", title, state: redirectExists ? "exists" : "will_create", detail },
      run: redirectExists ? undefined : () => createWwwRedirect(cf, zone.id, state.redirects, domain),
    },
  ];
}

/** W1: attached already, blocked by an old `www` record the Owner must delete first, or to attach now. */
function wwwAttachStep(site: ProvisionedSite, domain: string, zone: Zone, state: DomainState, attach: () => Promise<void>): PlannedStep {
  const title = ui("Σύνδεση www");
  const detail = ui("{domain} → ο ιστότοπος «{name}» στο Cloudflare", { domain: wwwHostname(domain), name: site.workerName });
  if (state.wwwAttached) return { report: { id: "W1", title, state: "exists", detail } };
  if (wwwRecordInTheWay(state.zoneRecords, domain)) {
    const instructions = ui(WWW_RECORD_IN_THE_WAY, { domain });
    return { report: { id: "W1", title, state: "needs_you", detail, manual: { instructions, url: `https://dash.cloudflare.com/${site.accountId}/${zone.name}/dns/records` } } };
  }
  return { report: { id: "W1", title, state: "will_create", detail }, run: attach };
}

/** D4: the trigger's address variables name the domain, and `site.json` records it (the checks and the status expect it). */
async function useDomainInBuild(slug: string, site: ProvisionedSite, domain: string, cf: CloudflareClient): Promise<void> {
  if (site.deploy.url) await syncBuildVariables(cf, site.accountId, site.triggerId, siteBuildVariables(site.deploy.url, domain));
  updateSiteDeploy(slug, { domain });
}

/** What one run of «Σύνδεση τομέα…» is asked for and works with, besides the domain's state. */
interface DomainRun {
  readonly slug: string;
  readonly site: ProvisionedSite;
  readonly domain: string;
  readonly googleVerification: string | null;
  /** The client the steps' work uses (not the plan's read-only one). */
  readonly writer: CloudflareClient;
  /** The zone D1 created in this run. */
  readonly created: { zone: Zone | null };
  readonly push: WranglerPushContext;
}

/** G1 when a Google code was typed: after D1 (and the copied records), in the zone it finds or D1 made. */
function googleSteps(run: DomainRun, state: DomainState): PlannedStep[] {
  if (!run.googleVerification) return [];
  return [googleStep(run.domain, run.googleVerification, state.zoneRecords, () => state.zone ?? run.created.zone, run.writer)];
}

/** Every step for the run's domain, from what Cloudflare holds now. */
function plannedSteps(run: DomainRun, state: DomainState, publicDns: PublicDns): PlannedStep[] {
  const { slug, site, domain, writer, created } = run;
  const zone = state.zone;
  const zoneStep: PlannedStep = {
    report: { id: "D1", title: ui("Τομέας Cloudflare"), state: zone ? "exists" : "will_create", detail: zone ? zone.name : domain },
    run: zone ? undefined : async () => void (created.zone = await createZone(writer, site.accountId, domain)),
  };
  const copySteps = [...recordSteps(publicDns, state, writer, created), ...googleSteps(run, state)];
  if (zone && zoneStatus(zone) === "active") {
    const dnsStep: PlannedStep = { report: { id: "D2", title: ui(DNS_STEP_TITLE), state: "exists", detail: ui("{domain}: ενεργό", { domain }) } };
    return [zoneStep, ...copySteps, dnsStep, ...activeSteps(slug, site, domain, zone, state, writer, run.push)];
  }
  const dnsStep: PlannedStep = zone
    ? { report: zoneNotActiveReport(site.accountId, zone, domain) }
    : { report: { id: "D2", title: ui(DNS_STEP_TITLE), state: "skipped", detail: ZONE_NOT_ACTIVE_YET } };
  const laterIds = handlesWww(zone, domain) ? ["D3", "W1", "W2", "D4", ...FINISH_IDS, "D5"] : ["D3", "D4", ...FINISH_IDS, "D5"];
  const later = laterIds.map((id): PlannedStep => ({ report: { id, title: ui(LATER_TITLES[id]), state: "skipped", detail: ZONE_NOT_ACTIVE_YET } }));
  return [zoneStep, ...copySteps, dnsStep, ...later];
}

/** `domain-finish.ts`'s steps, in their order. */
const FINISH_IDS = ["D6", "D7", "D8"];

const LATER_TITLES: Readonly<Record<string, string>> = {
  D3: "Σύνδεση τομέα",
  W1: "Σύνδεση www",
  W2: "Ανακατεύθυνση www",
  D4: "Διευθύνσεις ιστότοπου",
  D6: "Πάντα HTTPS",
  D7: "Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)",
  D8: "Ρύθμιση wrangler",
  D5: "Νέα κατασκευή",
};

/** The status sentence above the plan or the result: DNS pending, active, or an error. */
function domainStatusSentence(steps: readonly StepReport[]): string {
  const dns = steps.find((step) => step.id === "D2");
  if (dns?.state === "needs_you") return dns.manual?.instructions.startsWith(DOMAIN_PENDING_SENTENCE) ? DOMAIN_PENDING_SENTENCE : DOMAIN_ERROR_SENTENCE;
  if (dns?.state !== "exists") return ui("Ο τομέας θα προστεθεί στον λογαριασμό Cloudflare του ιστότοπου· μετά θα δείτε αν το DNS είναι ενεργό.");
  // Until D3 has run (the plan, or a run that stopped before it) the domain is not attached yet: «θα συνδεθεί».
  const attach = steps.find((step) => step.id === "D3");
  if (attach?.state === "exists" || attach?.state === "done") return DOMAIN_ACTIVE_SENTENCE;
  return DOMAIN_WILL_CONNECT_SENTENCE;
}

/** Once G1 exists or ran: whether Google can see the code yet (the public resolver, GET only). */
async function googleNote(steps: readonly StepReport[], fetch: OperationDeps["fetch"], domain: string, value: string | null): Promise<string[]> {
  const google = steps.find((step) => step.id === "G1");
  if (!value || !google || (google.state !== "exists" && google.state !== "done")) return [];
  return [await googleVisibilitySentence(fetch, domain, value)];
}

/** After D1 created the zone in this run: D2 says what the registrar needs (the zone is pending until then). */
function afterZoneCreated(steps: StepReport[], site: ProvisionedSite, domain: string, zone: Zone | null): StepReport[] {
  if (!zone) return steps;
  const status = zoneStatus(zone);
  if (status === "active") return steps;
  return steps.map((step) => (step.id === "D2" ? zoneNotActiveReport(site.accountId, zone, domain) : step));
}

/** «Σύνδεση τομέα…»: the plan, or the confirmed plan run (see the module comment). */
export async function connectSiteDomain(slug: string, request: DomainRequest, deps: OperationDeps): Promise<OperationResponse> {
  assertWritableSite(slug);
  const site = requireProvisioned(slug);
  // An offline site has no domain attached on purpose: attaching it again would put the site back online.
  if (site.deploy.offline) throw publishError("offline");
  const domain = request.domain ?? defaultDomain(slug, site);
  if (!domain) throw new SiteError("invalid_request", 400, INVALID_DOMAIN, { field: "domain" });
  const secrets = await requireSecrets();
  const reader = operationCloudflare(slug, "domain", secrets, deps, true);
  const writer = operationCloudflare(slug, "domain", secrets, deps, false);
  const google = request.googleVerification ?? null;
  return withSiteLock(slug, "domain", async () => {
    // The operation's audited runner: D8's git commands reach «Αρχείο ενεργειών…» like every other push's.
    const push: WranglerPushContext = {
      run: operationRunner(slug, "domain", deps),
      fetch: deps.fetch,
      now: () => nowOf(deps),
      githubLogin: secrets.expectedGithubLogin,
      pushed: { value: false },
    };
    const run: DomainRun = { slug, site, domain, googleVerification: google, writer, created: { zone: null }, push };
    const state = await readDomainState(reader, slug, site, domain, push.run);
    // Before the nameservers move, the old provider still answers: read what the domain has (its email above all).
    const zoneActive = state.zone !== null && zoneStatus(state.zone) === "active";
    const publicDns = zoneActive ? NOTHING_TO_COPY : await readPublicDns(deps.fetch, domain);
    const steps = plannedSteps(run, state, publicDns);
    const reports = steps.map((step) => step.report);
    const notes = publicDnsWarnings(publicDns);
    const planGoogle = await googleNote(reports, deps.fetch, domain, google);
    // The public resolver's answers (Google visible, records unread) are shown, not hashed: they change between the
    // dry run and the confirmation without changing what the run does.
    const hashed = makePlan("domain", slug, reports, [domainStatusSentence(reports)]);
    const plan = { ...hashed, warnings: [...hashed.warnings, ...planGoogle, ...notes] };
    if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };
    auditConfirmation(slug, "domain", plan.planHash);
    const outcome = await runSteps(steps, false);
    const finished = afterZoneCreated(outcome.steps, site, domain, run.created.zone);
    const doneGoogle = await googleNote(finished, deps.fetch, domain, google);
    const attached = finished.find((step) => step.id === "D3");
    const siteNotes = attached?.state === "exists" || attached?.state === "done" ? adoptIdentityDomain(slug, domain) : [];
    const warnings = [domainStatusSentence(finished), ...siteNotes, ...doneGoogle, ...notes];
    return { kind: "done", operation: "domain", slug, steps: finished, warnings, url: `https://${domain}` };
  });
}
