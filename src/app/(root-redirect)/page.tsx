/**
 * Static export has no middleware to rewrite "/" → "/el" (plan 14 task 5),
 * and Next redirects don't work either — so this is a plain zero-JS static
 * meta-refresh. It is the FALLBACK: the build also writes `/ /el 302` as the
 * first line of `out/_redirects` (`scripts/emit-redirects.mjs`, plan 40 A15),
 * which Cloudflare answers before it serves any file, so on the live site the
 * visitor never loads this page; it still serves `npm run dev` and a host that
 * ignores `_redirects`. Its document — the refresh in `<head>` and the theme's
 * colours on `<body>` — is the route group's own root layout (`./layout.tsx`);
 * this page adds the visible link.
 *
 * Under `npm run editor` / `npm run editor:dev` it leads to the editor's dashboard instead
 * (`rootTarget`, src/lib/root-target.ts).
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { builtReaders, getBrand, getIdentity, getLocales, getSeoSiteName } from "@/lib/content";
import { env } from "@/lib/env";
import { rootMetadata } from "@/lib/seo";
import { resolveShareImage } from "@/lib/share-image";
import { EDITOR_HOME } from "@/lib/root-target";
import { rootRedirectLocale, rootRedirectTarget } from "./root-redirect";

const defaultLocale = rootRedirectLocale;
const defaultBrand = getBrand(defaultLocale);
const defaultHome = builtReaders.getPage("home", defaultLocale)?.seo;

/**
 * What a link to the bare domain previews as: the default locale home's title and description
 * (the brand's name and line when the home has none), its share image, og:locale with the other
 * locale as alternate. Still noindex: this page only redirects (`rootMetadata()`, src/lib/seo.ts).
 */
export const metadata: Metadata = rootMetadata({
  serverUrl: env.serverUrl,
  locale: defaultLocale,
  siteName: getSeoSiteName(defaultLocale) || defaultBrand.name,
  title: defaultHome?.title || [defaultBrand.name, defaultBrand.brandLine].filter(Boolean).join(" | "),
  description: defaultHome?.description,
  image: resolveShareImage(builtReaders, defaultLocale),
  imageAlt: [defaultBrand.name, defaultBrand.brandLine].filter(Boolean).join(" — "),
  locales: getLocales(),
  noindex: getIdentity().noindex,
});

export default function RootRedirect() {
  const target = rootRedirectTarget();
  // Under the editor (`npm run editor` or `editor:dev`) answer with a server redirect: the meta refresh
  // would first paint this page in the sample site's colours. The export never takes this branch.
  if (target === EDITOR_HOME) redirect(EDITOR_HOME);
  // A server component in a static export, so this is read at build time
  // and inlined into the HTML — no content.json reaches the browser.
  const brand = getBrand(defaultLocale);

  return (
    <p>
      {/* Deliberately a plain anchor, not next/link, which would pull the
          client router into a page whose whole point is a zero-JS
          meta-refresh fallback. (The no-html-link-for-pages disable this
          used to carry is gone with the literal href — the rule only
          matches static strings.) */}
      <a href={target} style={{ color: "inherit" }}>
        {brand.wordmark} →
      </a>
    </p>
  );
}
