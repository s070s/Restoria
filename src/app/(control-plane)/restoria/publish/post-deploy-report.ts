/**
 * The post-deploy SEO report (plan 35, DESIGN §3 «Publish»: «post-deploy `seo-checklist.mjs --base-url=<url>`»):
 * once the published commit is live, «Κατάσταση δημοσίευσης…» runs the same checklist the script runs
 * (`runSeoChecklist`, `src/lib/seo-checklist.ts`) against the live site, with `fetch` — the control plane never
 * starts node or npm — and answers it as Greek sentences. Read-only: a few GETs of the site's own public pages, no
 * key ever sent. The page list comes from the site's local document (what was just published).
 */
import { routing } from "@/i18n/routing";
import { pickServerUrl } from "@/lib/build-variables";
import { runSeoChecklist, seoChecklistPaths, type SeoCheck, type SeoChecklistResult, type SeoFailure } from "@/lib/seo-checklist";
import type { SiteDeploy } from "../lib/deploy-settings";
import { readSite, readSiteDeploy } from "../lib/sites";
import { appendAudit } from "./audit";
import { auditAction, type AuditAction } from "./audit-actions";
import { sitePublicOrigin } from "./builds";
import type { HttpFetch } from "./http";
import type { PostDeployReport } from "./site-status";
import { ui } from "@/lib/ui-text";

/** How long one page of the live site may take to answer. */
const PAGE_TIMEOUT_MS = 10_000;
/** Pages of the live site asked for at once: a few, so a small site is quick and a slow one is not flooded. */
const PAGE_CONCURRENCY = 4;
/** Lines the dialog shows at most; the rest are counted. */
const MAX_LINES = 12;

const CHECK_SENTENCES: Readonly<Record<SeoCheck, string>> = {
  fetch: "Η σελίδα {page} δεν απάντησε.",
  title: "Η σελίδα {page} δεν έχει τίτλο σελίδας.",
  description: "Η σελίδα {page} δεν έχει περιγραφή για τις μηχανές αναζήτησης.",
  h1: "Η σελίδα {page} δεν έχει ακριβώς έναν κύριο τίτλο (h1).",
  canonical: "Η σελίδα {page} δείχνει άλλη κανονική διεύθυνση (canonical) από τη δική της.",
  hreflang: "Η σελίδα {page} δεν δηλώνει όλες τις γλώσσες της (hreflang).",
  sitemap: "Η σελίδα {page} δεν υπάρχει στο sitemap.xml.",
  "json-ld": "Η σελίδα {page} δεν έχει έγκυρα δομημένα δεδομένα (JSON-LD).",
  favicon: "Η σελίδα {page} δεν έχει εικονίδιο που φορτώνει.",
  "noindex-consistency": "Η σελίδα {page} δεν ακολουθεί τη ρύθμιση «Εκτός μηχανών αναζήτησης».",
  "placeholder-mobile": "Το περιεχόμενο έχει ακόμη τον δοκιμαστικό αριθμό κινητού, ενώ ο ιστότοπος εμφανίζεται στις μηχανές αναζήτησης.",
  "own-description": "Η σελίδα {page} δεν έχει δική της περιγραφή για τις μηχανές αναζήτησης· δείχνει μια γενική.",
  consent:
    "Η σελίδα {page} φορτώνει τα στατιστικά Cloudflare πριν ο επισκέπτης πατήσει «Αποδοχή». Στο Cloudflare, στο Web Analytics του ιστότοπου, κλείστε την αυτόματη εγκατάσταση.",
};

export function passedSentence(pages: number): string {
  return ui("Ο έλεγχος για το Google μετά τη δημοσίευση πέρασε σε όλες τις {pages} σελίδες του δημοσιευμένου ιστότοπου.", { pages });
}

/** One finding in Greek: the page, then what is wrong with it. */
function failureLine(failure: SeoFailure): string {
  return ui(CHECK_SENTENCES[failure.check], { page: failure.page });
}

/**
 * The report's lines: one per finding (a page's repeated finding once), at most `MAX_LINES`. The warnings (a page
 * with no description of its own, plan 40 A23) come after the failures; with no failure the passing sentence leads
 * them, since nothing failed.
 */
export function reportLines(failures: readonly SeoFailure[], pagesChecked: number, warnings: readonly SeoFailure[] = []): string[] {
  const findings = [...new Set([...failures, ...warnings].map(failureLine))];
  const lines = failures.length === 0 ? [passedSentence(pagesChecked), ...findings] : findings;
  if (lines.length <= MAX_LINES) return lines;
  return [...lines.slice(0, MAX_LINES), ui("…και {count} ακόμη ευρήματα.", { count: lines.length - MAX_LINES })];
}

/** `fetch` of a path of the live site: its text when it answered 2xx, else `null` (never throws). */
async function fetchText(fetchFn: HttpFetch, url: string): Promise<string | null> {
  try {
    const response = await fetchFn(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/** Whether a path of the live site answers 2xx; its body (an icon) is never downloaded. Never throws. */
async function answersOk(fetchFn: HttpFetch, url: string): Promise<boolean> {
  try {
    const response = await fetchFn(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * `load` started for every key, at most `limit` at a time, each answer kept by its key: the checklist still asks
 * for one page after another, but the next pages are already on their way. `load` must never throw.
 */
function prefetch<T>(keys: readonly string[], load: (key: string) => Promise<T>, limit: number): Map<string, Promise<T>> {
  const answers = new Map<string, Promise<T>>();
  const settle = new Map<string, (value: T) => void>();
  for (const key of keys) answers.set(key, new Promise<T>((resolve) => settle.set(key, resolve)));
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < keys.length) {
      const key = keys[next];
      next += 1;
      settle.get(key)?.(await load(key));
    }
  };
  for (let started = 0; started < Math.min(limit, keys.length); started++) void worker();
  return answers;
}

/** `check`, asked once per key whatever the number of callers (every page links the same icon). */
function once<T>(check: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const answers = new Map<string, Promise<T>>();
  return (key) => {
    const known = answers.get(key);
    if (known) return known;
    const answer = check(key);
    answers.set(key, answer);
    return answer;
  };
}

/**
 * The address the site's build named in its canonicals and sitemap — the build's own rule (`pickServerUrl`): the
 * address the editor's trigger gives it (`publicOrigin`, `sitePublicOrigin`) when it gives one, else
 * `identity.domain` when the content has one, else the workers.dev address.
 */
export function canonicalBaseUrl(domain: string | null | undefined, liveUrl: string, publicOrigin?: string): string {
  return (pickServerUrl({ explicit: undefined, publicOrigin, domain, fallback: liveUrl }) ?? liveUrl).replace(/\/+$/, "");
}

/**
 * The address the editor gave the site's build (`siteBuildVariables`): a site set up here only. An attached site's
 * trigger was made elsewhere and never gets it, so its build follows `identity.domain` as before.
 */
function editorPublicOrigin(deploy: SiteDeploy | null, liveUrl: string): string | undefined {
  if (!deploy || deploy.mode === "attached") return undefined;
  return sitePublicOrigin(deploy.domain, liveUrl);
}

/**
 * The SEO checklist run against the live site at `url`, with `fetchFn`: the structured result the report below turns
 * into sentences and «Έλεγχος παράδοσης» reads line by line. GET only.
 */
export async function liveSeoChecklist(fetchFn: HttpFetch, slug: string, url: string, action: AuditAction): Promise<SeoChecklistResult> {
  // Pages are fetched from the address that answers now (`deploy.url`, also before a domain is attached) and
  // checked against the one the build used for its canonicals.
  const liveUrl = url.replace(/\/+$/, "");
  const { content } = readSite(slug);
  const loadPage = (pathname: string) => fetchText(fetchFn, `${liveUrl}${pathname}`);
  const pages = prefetch(seoChecklistPaths(content), loadPage, PAGE_CONCURRENCY);
  const result = await runSeoChecklist({
    content,
    baseUrl: canonicalBaseUrl(content.identity.domain, liveUrl, editorPublicOrigin(readSiteDeploy(slug), liveUrl)),
    loadPage: (pathname) => pages.get(pathname) ?? loadPage(pathname),
    loadSitemap: async () => (await fetchText(fetchFn, `${liveUrl}/sitemap.xml`)) ?? "",
    faviconResolves: once((path) => answersOk(fetchFn, `${liveUrl}${path}`)),
  });
  const detail = `${result.pagesChecked} pages, ${result.failures.length} findings, ${result.warnings.length} warnings, locales ${routing.locales.join("/")}`;
  appendAudit(slug, { operation: "status", action, ok: result.failures.length === 0, detail });
  return result;
}

/** The report for `StatusDeps.postDeployReport`, fetching with `fetchFn`. */
export function postDeployReport(fetchFn: HttpFetch): PostDeployReport {
  return async (slug, url) => {
    const result = await liveSeoChecklist(fetchFn, slug, url, auditAction.seoReportRead());
    return reportLines(result.failures, result.pagesChecked, result.warnings);
  };
}
