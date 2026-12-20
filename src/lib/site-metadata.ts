import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { builtReaders, getBrand, getIdentity, getLocales, getSeoSiteName } from "@/lib/content";
import { env } from "@/lib/env";
import { localeMetadata } from "@/lib/seo";
import { resolveShareImage } from "@/lib/share-image";
import type { Locale } from "@/lib/types";

/**
 * The metadata of the locale layout (`src/app/[locale]/layout.tsx`), which every page under `/<locale>` inherits.
 * Its own module so a page that must publish its own `openGraph` (a blog post) can start from the layout's block.
 */
export async function siteLocaleMetadata(loc: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale: loc, namespace: "meta" });
  const brand = getBrand(loc);
  // The site's own words first: the messages' `meta.*` are the template's generic defaults, and a
  // document with a home `seo` (every doctor's) must never fall back to them.
  const home = builtReaders.getPage("home", loc)?.seo;
  const siteName = getSeoSiteName(loc) || brand.name || t("siteName");
  return localeMetadata({
    serverUrl: env.serverUrl,
    locale: loc,
    // `<topic> | <short name>`: the long `seoSiteName` would leave the topic ~10 characters.
    titleSuffix: brand.name || siteName,
    siteName,
    title: home?.title || t("home.title"),
    description: home?.description || t("home.description"),
    image: resolveShareImage(builtReaders, loc),
    imageAlt: [brand.name, brand.brandLine].filter(Boolean).join(" — "),
    noindex: getIdentity().noindex,
    locales: getLocales(),
  });
}
