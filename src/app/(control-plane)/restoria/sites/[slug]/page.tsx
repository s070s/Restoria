/**
 * `/restoria/sites/<slug>` — one local site in the editor (plan 34, DESIGN §2.1/§3.1). The gate runs first,
 * then the site is read to name it and list its media; the editor itself loads the document from
 * `…/api/draft` (the editor is local only; no client site ships one).
 *
 * - An unknown or invalid folder name is the control plane's Greek 404 (`../../not-found.tsx`); a site that is in the
 *   trash goes to the dashboard, whose notice offers its «Επαναφορά» (UXF-29).
 * - A site whose document this engine cannot read (`invalid_content`: a key it does not know, a value it
 *   refuses) still opens the editor, whose load answers the same code and shows «Αυτός ο ιστότοπος δεν ανοίγει σε
 *   αυτή την έκδοση του Restoria. Τα αρχεία του δεν χάθηκαν.», the server's detail in the closed «Για τον τεχνικό
 *   σας» and the way back to the list (V3-11).
 * - A site of a vertical this engine does not support (`unsupported_site`) opens the editor read-only, whose load
 *   answers the same code and says in Greek why the site does not open, with the way back to the list.
 * - A linked repository is opened read-only (`localHost(…).readOnly`); nothing here writes.
 */
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { timed, timedSync } from "@/lib/slow-log";
import { requireControlPlane } from "../../lib/access-gate";
import { readSiteClientRecord } from "../../lib/clients";
import { applyStoredUiLanguage, UNREADABLE_SETTINGS } from "../../lib/editor-settings";
import { localHost } from "../../lib/local-host";
import { withMediaSizes } from "../../lib/media-sizes";
import { readSitePublishInfo } from "../../lib/publish-overview";
import { dashboardAfterTrash, tabTitle, trashEntryForSlug } from "../../lib/dashboard-copy";
import { listSites, listSiteMedia, listTrash, readSite, SiteError } from "../../lib/sites";
import { TabTitle } from "../../components/tab-title";
import { SiteEditor } from "./site-editor";

export const dynamic = "force-dynamic";

interface OpenedSite {
  /**
   * The site's name as the dashboard lists it (`site.json`): also the tab title and the editor's heading while it
   * loads — the same name the loaded editor's bar shows, not the document's own, which a copy shares with its source.
   */
  displayName: string;
  readOnly: boolean;
}

/** What the page needs of site `slug`, or `null` when there is no such site to open. Read once per request. */
const openedSite = cache((slug: string): OpenedSite | null => {
  try {
    const site = readSite(slug);
    return { displayName: site.meta.displayName, readOnly: site.readOnly };
  } catch (err) {
    if (!(err instanceof SiteError)) throw err;
    // The editor's own load says why such a site does not open; it names the site by its folder.
    if (err.code === "unsupported_site") return { displayName: slug, readOnly: true };
    if (err.code !== "invalid_content") return null;
  }
  // The document cannot be read here; the metadata still names the site (not when site.json itself is broken).
  const summary = listSites().find((site) => site.slug === slug);
  return summary && summary.siteId ? { displayName: summary.displayName, readOnly: summary.readOnly } : null;
});

function siteMedia(slug: string): MediaLibraryEntry[] {
  try {
    return listSiteMedia(slug);
  } catch (err) {
    if (err instanceof SiteError) return [];
    throw err;
  }
}

/** The id of the «Πελάτες» record linked to site `slug`, or `null` when there is none (the editor then offers no «Καρτέλα πελάτη»). */
function clientIdOfSite(slug: string): number | null {
  return readSiteClientRecord(slug)?.id ?? null;
}

/** The name the slow-request log (`@/lib/slow-log`) gives this page's steps. */
function pageRoute(slug: string): string {
  return `page /restoria/sites/${slug}`;
}

export async function generateMetadata({ params }: PageProps<"/restoria/sites/[slug]">) {
  await requireControlPlane();
  // A store that cannot be read (locked) leaves the title in the default language and the editor still opens, as in the layout.
  await applyStoredUiLanguage().catch(() => UNREADABLE_SETTINGS);
  const { slug } = await params;
  const site = timedSync(pageRoute(slug), "openedSite", () => openedSite(slug));
  return { title: site ? tabTitle("edit", site.displayName) : tabTitle("notFound"), robots: { index: false, follow: false } };
}

export default async function SiteEditorPage({ params }: PageProps<"/restoria/sites/[slug]">) {
  await requireControlPlane();
  const { slug } = await params;
  const route = pageRoute(slug);
  const site = timedSync(route, "openedSite", () => openedSite(slug));
  if (!site) {
    // A site that went to the trash: its dashboard notice offers «Επαναφορά», instead of a dead end (UXF-29).
    const trashed = trashEntryForSlug(listTrash(), slug);
    if (trashed) redirect(dashboardAfterTrash(trashed.entry));
    notFound();
  }
  return (
    <>
      <TabTitle screen="edit" name={site.displayName} />
      <SiteEditor
        key={slug}
        slug={slug}
        title={site.displayName}
        media={await timed(route, "withMediaSizes", () => withMediaSizes(slug, timedSync(route, "listSiteMedia", () => siteMedia(slug))))}
        host={localHost(slug, { displayName: site.displayName, readOnly: site.readOnly })}
        publishInfo={timedSync(route, "readSitePublishInfo", () => readSitePublishInfo(slug))}
        clientId={timedSync(route, "readSiteClientRecord", () => clientIdOfSite(slug))}
      />
    </>
  );
}
