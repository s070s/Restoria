import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ServiceDetail } from "@/components/services/service-detail";
import { AnimationPlays } from "@/components/shared/animation-runtime-lazy";
import { SectionFocus } from "@/components/shared/section-focus-lazy";
import { resolveSectionFocus } from "@/lib/section-look";
import { needsAnimationPlays } from "@/lib/animation/resolve";
import { builtReaders, getLocales } from "@/lib/content";
import { env } from "@/lib/env";
import { serializeJsonLd } from "@/lib/json-ld-serialize";
import { pageFrameClass } from "@/lib/page-rules";
import { pathAlternates } from "@/lib/seo";
import { serviceDetailProps } from "@/lib/service-detail-props";
import { serviceMetaDescription, servicePath, serviceStaticParams } from "@/lib/service-pages";
import { buildServiceJsonLd } from "@/lib/service-structured-data";
import type { Locale } from "@/lib/types";

/**
 * `/services/<slug>` — one page per `practice.services[]` entry (plan 33). The doctor site has NO `/services` page: there
 * is no `services/page.tsx`, and «Υπηρεσίες» is a non-link menu parent whose children are these pages. A site MAY still
 * have a section-built `services` page (the engine's doctor example does), served by `[slug]/page.tsx`; this folder
 * holds ONLY the `[service]` child, so it never shadows one (the blog tree is the precedent: `blog/[slug]` next to
 * `blog/category/[category]`).
 *
 * Plan 36 WP3: the page also gets the service's procedure-page fields (`resolveServiceExtras`), the owner's curated
 * "other services" and its own JSON-LD (a `BreadcrumbList` and a `MedicalProcedure` with name and URL only,
 * `buildServiceJsonLd`). The site-wide business JSON-LD stays in the locale layout.
 *
 * `output: "export"` refuses `dynamicParams: true` (Next docs, static-exports.md "Unsupported Features"), so a slug
 * that `generateStaticParams` did not list is a 404 by construction.
 */
export const dynamicParams = false;

/**
 * Locale-free: the `[locale]` layout's `generateStaticParams` expands this once per locale (the same shape as
 * `blog/[slug]`). `output: "export"` also rejects an EMPTY list, so a document with no service pages (a doctor
 * without services) returns one throwaway placeholder that the page below turns into
 * `notFound()` and that `scripts/prune-disabled-pages.mjs` deletes after the build (`servicePruneSlugs`).
 */
export function generateStaticParams() {
  return serviceStaticParams(builtReaders.getServicePages("el").map((service) => service.slug));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/services/[service]">): Promise<Metadata> {
  const { locale, service: slug } = await params;
  const loc = locale as Locale;
  const service = builtReaders.getServicePages(loc).find((candidate) => candidate.slug === slug);
  if (!service) return {};
  return {
    // The locale layout's title template appends " | <site name>".
    title: service.seo.title || service.name,
    description: serviceMetaDescription(service.seo.description, service.description, service.paragraphs),
    // Self-canonical + el/en/x-default. No `openGraph` here: a page-level one REPLACES the layout's whole object
    // (layout.tsx: og:url, og:site_name, og:type and og:image would vanish).
    alternates: pathAlternates(loc, servicePath(slug), getLocales()),
  };
}

export default async function ServicePageRoute({
  params,
}: PageProps<"/[locale]/services/[service]">) {
  const { locale, service: slug } = await params;
  setRequestLocale(locale);
  const loc = locale as Locale;

  const [services, nav, servicePage, easyUse] = await Promise.all([
    getTranslations("services"),
    getTranslations("nav"),
    getTranslations("servicePage"),
    getTranslations("easyUse"),
  ]);
  // The same props the editor's preview draws the page with (`serviceDetailProps`, D2).
  const detail = serviceDetailProps(builtReaders, loc, slug, { services, nav, servicePage, easyUse });
  // The placeholder, an unknown slug, and "feature off" (no services, not a doctor document). The hub page is irrelevant.
  if (!detail) notFound();
  const jsonLd = buildServiceJsonLd({
    serverUrl: env.serverUrl,
    locale: loc,
    homeLabel: detail.homeLabel,
    indexLabel: detail.indexLabel,
    indexHref: detail.indexHref,
    name: detail.service.name,
    description: detail.service.description,
    path: detail.service.path,
  });

  return (
    <main className={pageFrameClass("services")}>
      <script
        type="application/ld+json"
        // Through serializeJsonLd, never a bare JSON.stringify: content strings must not be able to close the tag.
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      {/* The call to action is a button of the site's kind: a click play of that kind needs the play script, as on a section-built page. Without one the children stay exactly as they were. */}
      {needsAnimationPlays([], {}, builtReaders.getContent().theme) ? (
        <>
          <ServiceDetail {...detail} />
          <AnimationPlays />
        </>
      ) : (
        <ServiceDetail {...detail} />
      )}
      {/* The section focus script, only for a site that sets `theme.sections.focus` (its bands are this page's blocks). */}
      {resolveSectionFocus(builtReaders.content.theme) !== null ? <SectionFocus /> : null}
    </main>
  );
}
