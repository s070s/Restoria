/**
 * `/restoria/sites/<slug>/view` — a local site as its visitors see it, with no editor around it (plan 39 task 6):
 * the page «Δείγμα ιστότοπου» opens in the headless browser for its screenshots and its offline file, and a page
 * the Owner may open himself. The gate runs first; an unknown site is the control plane's Greek 404. The site's own
 * stylesheet (`globals.css`, as `/admin/preview` loads it) applies on this page only.
 */
import { notFound } from "next/navigation";
import { cache } from "react";
import { hostUrls } from "@/app/admin/host";
import "@/app/globals.css";
import { mediaSizesOf } from "@/lib/media-sizes";
import { TabTitle } from "../../../components/tab-title";
import { requireControlPlane } from "../../../lib/access-gate";
import { tabTitle } from "../../../lib/dashboard-copy";
import { applyStoredUiLanguage, UNREADABLE_SETTINGS } from "../../../lib/editor-settings";
import { localHost } from "../../../lib/local-host";
import { withMediaSizes } from "../../../lib/media-sizes";
import { listSiteMedia, readSite, SiteError } from "../../../lib/sites";
import { SiteView } from "./site-view";

export const dynamic = "force-dynamic";

/** The tab's title names the site and is in the editor's interface language, read per request (the gate first, like the page). */
export async function generateMetadata({ params }: PageProps<"/restoria/sites/[slug]/view">) {
  await requireControlPlane();
  // A store that cannot be read (locked) leaves the title in the default language and the page still opens, as in the layout.
  await applyStoredUiLanguage().catch(() => UNREADABLE_SETTINGS);
  const { slug } = await params;
  const site = readable(slug);
  return { title: site ? tabTitle("view", site.meta.displayName) : tabTitle("notFound"), robots: { index: false, follow: false } };
}

/** Site `slug`, or `null` when there is none to show. Read once per request: the title and the page both need it. */
const readable = cache((slug: string): ReturnType<typeof readSite> | null => {
  try {
    return readSite(slug);
  } catch (err) {
    if (err instanceof SiteError) return null;
    throw err;
  }
});

export default async function SiteViewPage({ params }: PageProps<"/restoria/sites/[slug]/view">) {
  await requireControlPlane();
  const { slug } = await params;
  const site = readable(slug);
  if (!site) notFound();
  const urls = hostUrls(localHost(slug, { displayName: site.meta.displayName, readOnly: site.readOnly }));
  const mediaSizes = mediaSizesOf(await withMediaSizes(slug, listSiteMedia(slug)));
  return (
    <>
      <TabTitle screen="view" name={site.meta.displayName} />
      <SiteView content={site.content} mediaSizes={mediaSizes} mediaBase={urls.mediaBase} publicBase={urls.publicBase} />
    </>
  );
}
