/**
 * «Δείγμα ιστότοπου» (plan 39 task 6): from a prospect's details (name, specialty, phone, email), a draft site
 * `prospect-<name>` made from the doctor example (the same client file «Νέος πελάτης…» writes, `client-form.ts`)
 * with a random look whose variation number is kept (`variation.ts`: the same number gives the same look). Then,
 * with the installed Chrome or Edge run headless (`headless-browser.ts`) on the site's plain view
 * (`/restoria/sites/<slug>/view`):
 * - a desktop (1366 px) and a phone (390 px) screenshot,
 * - one offline HTML file of the home page (`offline-html.ts`).
 * The files live in the editor's data folder, `client-samples/<id>/`. Making it again replaces the draft (the old
 * one goes to the Κάδος, never deleted) and its files (removed first, so a failed step leaves no stale file); a
 * draft that was published is never replaced.
 */
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { greeklishSlug } from "@/lib/slug";
import { randomSeed, SEED_MAX, SEED_MIN } from "@/lib/variation";
import { withSiteLockAfterBackup } from "../publish/lock";
import { clientFileFromForm, EMPTY_CLIENT_FORM } from "./client-form";
import { parseClientPreset } from "./client-preset";
import type { Client } from "./client-rules";
import { readClient, recordSample } from "./clients";
import { controlPlaneDataDir } from "./db";
import { SAMPLE_ORIGIN } from "./dashboard-copy";
import { isRecord } from "./is-record";
import { DESKTOP_VIEWPORT, PHONE_VIEWPORT, type BrowserSession, type HeadlessBrowser, type Viewport } from "./headless-browser";
import { inlineOfflineHtml, type ResourceFetcher } from "./offline-html";
import { readSitePublishInfo } from "./publish-overview";
import { PROSPECT_SLUG_PREFIX, SAMPLE_NAME_PREFIX } from "./sample-site";
import { SiteError } from "./site-error";
import { sampleContent } from "./sample-content";
import { createSiteWithReport, deleteTrashEntry, listSites, listTrash, readSite, saveSiteContent, trashSite, validateSiteSlug } from "./sites";
import { ui } from "@/lib/ui-text";

/** The files of one sample, in the order the client's panel lists them. */
export const SAMPLE_FILES = [
  { name: "desktop.png", label: "Υπολογιστής", type: "image/png" },
  { name: "phone.png", label: "Κινητό", type: "image/png" },
  { name: "sample.html", label: "Ιστότοπος (HTML)", type: "text/html; charset=utf-8" },
] as const;

type SampleFileName = (typeof SAMPLE_FILES)[number]["name"];

export interface SampleFile {
  readonly name: SampleFileName;
  readonly label: string;
  readonly bytes: number;
  readonly madeAt: string;
}

export interface SampleResult {
  readonly client: Client;
  readonly slug: string;
  readonly seed: number;
  readonly files: SampleFile[];
  /** What could not be made (no browser, a screenshot that failed), said under the files; `null` when all was made. */
  readonly problem: string | null;
}

export interface SampleDeps {
  /** `null` when this computer has neither Chrome nor Edge. */
  readonly browser: HeadlessBrowser | null;
  readonly fetchResource: ResourceFetcher;
  /** A test fixes the variation number. */
  readonly seed?: number;
}

/** The name part of the folder: the prefix and a room for `-<id>` fit in the 63 characters of a folder name. */
const NAME_PART_LENGTH = 40;
const MAX_DISPLAY_NAME = 80;

const NEEDS_SPECIALTY = "Για το δείγμα χρειάζεται η ειδικότητα: διαλέξτε την στα στοιχεία του πελάτη και πατήστε «Αποθήκευση».";
const PUBLISHED = "Το δείγμα αυτού του πελάτη έχει δημοσιευτεί, οπότε δεν αντικαθίσταται. Συνεχίστε στον ιστότοπό του από «Οι ιστότοποί μου».";
const TAKEN = "Το όνομα φακέλου του δείγματος το έχει ήδη άλλος ιστότοπος. Αλλάξτε λίγο το όνομα του πελάτη και δοκιμάστε ξανά.";
const RUNNING = "Το δείγμα αυτού του πελάτη φτιάχνεται ήδη· περιμένετε να τελειώσει.";
const NO_BROWSER =
  "Ο ιστότοπος-δείγμα φτιάχτηκε, αλλά δεν βρέθηκε Google Chrome ή Microsoft Edge σε αυτόν τον υπολογιστή, οπότε δεν βγήκαν εικόνες ούτε αρχείο HTML. Εγκαταστήστε τον Google Chrome ή τον Microsoft Edge και πατήστε ξανά «Δείγμα ιστότοπου».";
const BROWSER_FAILED = "Ο ιστότοπος-δείγμα φτιάχτηκε, αλλά το πρόγραμμα περιήγησης δεν έβγαλε όλα τα αρχεία:";

/** `<data>/client-samples/<id>/`: apart from «Νέος πελάτης…»'s client files (`<data>/clients/`, `client-files.ts`). */
const SAMPLES_FOLDER = "client-samples";

/** Samples being made now (a second click waits for the first). */
const running = new Set<number>();

/** The folder of a client's sample files. */
export function clientSampleDir(clientId: number): string {
  return join(controlPlaneDataDir(), SAMPLES_FOLDER, String(clientId));
}

/** The headless browser's own profile, kept beside the samples (never the Owner's own browser profile). */
export function sampleBrowserProfileDir(): string {
  return join(controlPlaneDataDir(), SAMPLES_FOLDER, ".browser-profile");
}

/** The sample files a client has now. */
export function listSampleFiles(clientId: number): SampleFile[] {
  const dir = clientSampleDir(clientId);
  return SAMPLE_FILES.flatMap((file) => {
    const path = join(dir, file.name);
    if (!existsSync(path)) return [];
    const stats = statSync(path);
    return [{ name: file.name, label: file.label, bytes: stats.size, madeAt: stats.mtime.toISOString() }];
  });
}

/** `prospect-<name in Latin letters>` («Δρ. Ελένη Ιωαννίδου» → `prospect-eleni-ioannidou`), else `prospect-<id>`. */
export function prospectSlug(name: string, clientId: number): string {
  const withoutTitle = name.replace(/^\s*(δρ|dr)\.?\s+/i, "");
  const words = greeklishSlug(withoutTitle, NAME_PART_LENGTH);
  return words ? `${PROSPECT_SLUG_PREFIX}${words}` : `${PROSPECT_SLUG_PREFIX}${clientId}`;
}

function siteExists(slug: string): boolean {
  return listSites().some((site) => site.slug === slug);
}

/** Whether the site in folder `slug` is a sample (by its name), so making the sample again may replace it. */
function isSampleSite(slug: string): boolean {
  return listSites().some((site) => site.slug === slug && site.displayName.startsWith(SAMPLE_NAME_PREFIX));
}

/** The folder of this client's sample: the one he had, else a free one from his name. */
function sampleSlugFor(client: Client): string {
  if (client.sampleSlug) return client.sampleSlug;
  const base = prospectSlug(client.name, client.id);
  if (!siteExists(base)) return base;
  const numbered = `${base}-${client.id}`;
  if (!siteExists(numbered)) return numbered;
  throw new SiteError("exists", 409, TAKEN);
}

/**
 * The client file of the sample: the doctor example with the prospect's name, specialty, phone and email. The city
 * alone is not an address (the client file needs the street with it), so the example's address stays until the
 * real site is made.
 */
function samplePreset(client: Client, slug: string, displayName: string) {
  if (!client.specialtyId) throw new SiteError("invalid_request", 400, NEEDS_SPECIALTY, { field: "specialtyId" });
  const values = { ...EMPTY_CLIENT_FORM, nameEl: client.name, specialtyId: client.specialtyId, phone: client.phone, email: client.email };
  const parsed = parseClientPreset(clientFileFromForm(values, { displayName, slug }));
  if (!parsed.ok) throw new SiteError("invalid_request", 400, ui("Τα στοιχεία του πελάτη δεν φτάνουν για δείγμα: {message}", { message: parsed.problems[0].message }));
  return parsed.preset;
}

/** The draft site, made again when it exists (the old one to the Κάδος), unless it was published. */
async function makeDraftSite(client: Client, seed: number): Promise<string> {
  const slug = sampleSlugFor(client);
  validateSiteSlug(slug);
  const displayName = `${SAMPLE_NAME_PREFIX}${client.name}`.slice(0, MAX_DISPLAY_NAME);
  const preset = samplePreset(client, slug, displayName);
  if (siteExists(slug)) {
    if (!isSampleSite(slug)) throw new SiteError("exists", 409, TAKEN);
    if (readSitePublishInfo(slug).provisioned) throw new SiteError("invalid_request", 409, PUBLISHED);
    await withSiteLockAfterBackup(slug, "trash", () => trashSite(slug));
  }
  createSiteWithReport({ slug, displayName, source: { kind: "preset", preset, keepExampleContent: true, origin: SAMPLE_ORIGIN }, variationSeed: seed });
  // The example's contact and specialty texts the prospect did not give are replaced right away (`sample-content.ts`).
  const made = readSite(slug);
  const ifMatch = { siteId: made.meta.siteId, revision: made.meta.revision };
  saveSiteContent(slug, sampleContent(made.content, client), { ifMatch, reason: "manual" });
  return slug;
}

/** A deleted client's sample folder: pictures, HTML and email drafts (never his sites). */
export function removeClientSamples(clientId: number): void {
  rmSync(clientSampleDir(clientId), { recursive: true, force: true });
}

const PUBLISHED_KEPT = "Ο ιστότοπος-δείγμα «{slug}» έχει δημοσιευτεί, οπότε έμεινε· διαγράψτε τον από «Οι ιστότοποί μου» αν δεν χρειάζεται.";

/**
 * «Εκκαθάριση…» (plan 56) of a deleted prospect: his sample files, his draft site and its earlier drafts in the Κάδος,
 * removed from this computer for good. A published sample stays (it is online; the sentence says so, else `null`), and
 * a folder that is no longer named as a sample is someone's own site, never touched.
 */
export async function removeProspectSample(clientId: number, sampleSlug: string): Promise<string | null> {
  removeClientSamples(clientId);
  if (!sampleSlug) return null;
  let problem: string | null = null;
  if (isSampleSite(sampleSlug)) {
    if (readSitePublishInfo(sampleSlug).provisioned) problem = ui(PUBLISHED_KEPT, { slug: sampleSlug });
    else await withSiteLockAfterBackup(sampleSlug, "trash", () => trashSite(sampleSlug));
  }
  // The draft just trashed and every earlier one «Νέο δείγμα» sent to the Κάδος.
  const drafts = listTrash().filter((entry) => entry.slug === sampleSlug && entry.displayName.startsWith(SAMPLE_NAME_PREFIX) && !entry.published);
  for (const draft of drafts) await withSiteLockAfterBackup(sampleSlug, "delete", () => deleteTrashEntry(draft.entry));
  return problem;
}

/**
 * The body of «Δείγμα ιστότοπου»: `{}` for a new random look, `{seed}` for «Ίδια παραλλαγή εμφάνισης» (the same look number
 * again); `invalid_request` for a number outside the looks.
 */
export function parseSampleSeed(body: unknown): number | undefined {
  const seed = isRecord(body) ? body.seed : undefined;
  if (seed === undefined || seed === null) return undefined;
  if (typeof seed === "number" && Number.isInteger(seed) && seed >= SEED_MIN && seed <= SEED_MAX) return seed;
  throw new SiteError("invalid_request", 400, ui("Γράψτε έναν αριθμό από {min} έως {max}.", { min: SEED_MIN, max: SEED_MAX }));
}

/** Whether client `clientId`'s sample is being made right now. */
export function isSampleRunning(clientId: number): boolean {
  return running.has(clientId);
}

/** Remove the previous sample's pictures and HTML, so an old file is never shown or attached to an email again. */
function clearSampleFiles(clientId: number): void {
  const dir = clientSampleDir(clientId);
  for (const file of SAMPLE_FILES) rmSync(join(dir, file.name), { force: true });
}

/** The plain view draws the preview's sections only after its scripts run: their slots mark the page as drawn. */
const DRAWN_SELECTOR = "[data-section-index]";

/** Show the view at `viewport` and save its picture; `false` when it was not drawn in time or the browser failed. */
async function savePicture(session: BrowserSession, viewUrl: string, viewport: Viewport, file: string): Promise<boolean> {
  if (!(await session.show(viewUrl, viewport, DRAWN_SELECTOR))) return false;
  writeFileSync(file, await session.screenshot());
  return true;
}

/** `work`'s answer, or `null` (logged) when it threw: one failed step must not stop the others. */
async function attempt<T>(step: string, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (err) {
    console.error(`[restoria/clients] sample step "${step}" failed:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * The two pictures and the offline file, from one browser (started once: the desktop picture and the HTML, then the
 * phone picture); the names of the files that could not be made.
 */
async function captureFiles(browser: HeadlessBrowser, viewUrl: string, dir: string, fetchResource: ResourceFetcher, title: string): Promise<string[]> {
  const desktop = ui("Υπολογιστής");
  const phone = ui("Κινητό");
  const session = await attempt("start", () => browser.launch(browser.executable, browser.profileDir));
  if (!session) return [desktop, phone, "HTML"];
  const failed: string[] = [];
  let dom: string | null = null;
  try {
    const desktopSaved = await attempt("desktop", () => savePicture(session, viewUrl, DESKTOP_VIEWPORT, join(dir, "desktop.png")));
    if (!desktopSaved) failed.push(desktop);
    // The HTML is the desktop page as drawn; without a drawn page there is nothing to save.
    if (desktopSaved) dom = await attempt("html", () => session.html());
    const phoneSaved = await attempt("phone", () => savePicture(session, viewUrl, PHONE_VIEWPORT, join(dir, "phone.png")));
    if (!phoneSaved) failed.push(phone);
  } finally {
    await session.close();
  }
  if (!(await saveOfflineFile(dom, viewUrl, dir, fetchResource, title))) failed.push("HTML");
  return failed;
}

/** The offline file of the drawn page `dom`, titled `title`; `false` when there is no page or it could not be made. */
async function saveOfflineFile(dom: string | null, viewUrl: string, dir: string, fetchResource: ResourceFetcher, title: string): Promise<boolean> {
  if (!dom) return false;
  const offline = await attempt("offline", () => inlineOfflineHtml(dom, viewUrl, fetchResource, { title }));
  if (!offline) return false;
  writeFileSync(join(dir, "sample.html"), offline);
  return true;
}

/**
 * Make (or make again) client `clientId`'s sample: the draft site with a new variation number (or `deps.seed`), then
 * its files, read through the editor at `origin` (`http://127.0.0.1:3200`). The previous files are removed first;
 * the site is made even when the files cannot be.
 */
export async function makeProspectSample(clientId: number, origin: string, deps: SampleDeps): Promise<SampleResult> {
  if (running.has(clientId)) throw new SiteError("invalid_request", 409, RUNNING);
  running.add(clientId);
  try {
    const client = readClient(clientId);
    const seed = deps.seed ?? randomSeed();
    const slug = await makeDraftSite(client, seed);
    const recorded = recordSample(clientId, { slug, seed });
    clearSampleFiles(clientId);
    const dir = clientSampleDir(clientId);
    mkdirSync(dir, { recursive: true });
    let problem: string | null = NO_BROWSER;
    if (deps.browser) {
      const failed = await captureFiles(deps.browser, `${origin}/restoria/sites/${slug}/view`, dir, deps.fetchResource, client.name);
      problem = failed.length > 0 ? `${BROWSER_FAILED} ${failed.join(", ")}.` : null;
    }
    return { client: recorded, slug, seed, files: listSampleFiles(clientId), problem };
  } finally {
    running.delete(clientId);
  }
}

/** Hosts besides the editor's own the offline file may read: Google Fonts, for the draft's live fonts. */
const FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
/** Google Fonts answers WOFF2 files only to a browser it recognises. */
const BROWSER_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/** The offline file's reader: the editor's own pages and files at `origin`, and Google Fonts; nothing else. */
export function sampleFetcher(origin: string, fetchImpl: typeof fetch = fetch): ResourceFetcher {
  return async (url) => {
    const parsed = new URL(url);
    const own = parsed.origin === origin;
    if (!own && !FONT_HOSTS.has(parsed.host)) return null;
    try {
      const response = await fetchImpl(url, { headers: own ? {} : { "User-Agent": BROWSER_USER_AGENT } });
      if (!response.ok) return null;
      const contentType = (response.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim();
      return { contentType, bytes: new Uint8Array(await response.arrayBuffer()) };
    } catch {
      return null;
    }
  };
}
