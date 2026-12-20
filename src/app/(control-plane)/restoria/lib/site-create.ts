/**
 * «Νέος ιστότοπος…», «Νέος πελάτης…» and «Δείγμα ιστότοπου από την εγγραφή» (RS-FOLLOW-INTAKE-DEMO) make a site the
 * same way: the request body of `POST /restoria/api/sites` is checked (`parseCreateRequest`, which reads a client
 * preset with `parseClientPreset`), the site is made (`createSiteWithReport`, which applies the preset), its first
 * GitHub backup is queued and, when the body asked for it, the client file is kept beside the sites. The route and
 * the intake page's action both call this one function, so there is no second creation path.
 *
 * It never publishes: no Cloudflare Worker or domain is touched. «Πρώτη δημοσίευση…» stays a separate step. The backup
 * queue is handed in (`deps.scheduleBackup`): the route and the intake action both queue the first backup of every new
 * site (a backup goes to the private `restoria-draft` branch, it is not a publish), and a test never starts a timer.
 */
import { recordKeptClientFile, saveClientFile } from "./client-files";
import { getControlPlaneDb } from "./db";
import { parseCreateRequest } from "./site-requests";
import { createSiteWithReport, type PrepareContent, type PresetReport, type SiteMeta } from "./sites";

interface CreateSiteDeps {
  /** Queues the site's first backup (`publish/backup-queue.ts`); a linked site never is. */
  readonly scheduleBackup: (slug: string) => void;
  /** Only the quick-start import: writes what the preset cannot carry into the new document (`PrepareContent`). */
  readonly prepare?: PrepareContent;
  /** Only the quick-start import: the client file to keep (the preset without `photosFolder`), instead of the body's own. */
  readonly keptClientFile?: Record<string, unknown>;
}

/** The answer of the sites route (without its `ok`). */
export interface CreatedSite {
  readonly site: SiteMeta;
  readonly url: string;
  /** A site from a client preset also says which parts still hold the example's placeholders (plan 36 task 6). */
  readonly preset?: PresetReport;
  /** The kept client file's path, `null` when it could not be written (the site exists anyway); absent when none was asked. */
  readonly clientFile?: string | null;
}

/** «Νέος πελάτης…»'s client file kept beside the sites; `null` when it could not be written (the site exists anyway). */
function keepClientFile(slug: string, file: Record<string, unknown>): string | null {
  try {
    const path = saveClientFile(slug, file);
    noteKeptClientFile(slug, path);
    return path;
  } catch (err) {
    console.error("[restoria/sites] the site was created, but its client file could not be kept", slug, err);
    return null;
  }
}

/** Notes the written file against its site so the client the flow links owns it (CP-SITES-03); a failure only logs: the file exists. */
function noteKeptClientFile(slug: string, path: string): void {
  try {
    recordKeptClientFile(getControlPlaneDb(), slug, path);
  } catch (err) {
    console.error("[restoria/sites] the client file was kept, but could not be noted for its client", slug, err);
  }
}

/** Checks the body and makes the site; throws `SiteError` (a Greek sentence) when the body or the folder is refused. */
export function createSiteFromBody(body: unknown, deps: CreateSiteDeps): CreatedSite {
  const create = parseCreateRequest(body);
  const { site, preset } = createSiteWithReport(deps.prepare ? { ...create, prepare: deps.prepare } : create);
  // A new site gets its GitHub repository and first backup within a few minutes (plan 35 WP9; linked sites never).
  if (!site.link) deps.scheduleBackup(site.slug);
  const fileToKeep = deps.keptClientFile ?? create.clientFile;
  const clientFile = fileToKeep ? keepClientFile(site.slug, fileToKeep) : undefined;
  return { site, url: `/restoria/sites/${site.slug}`, ...(preset ? { preset } : {}), ...(clientFile === undefined ? {} : { clientFile }) };
}
