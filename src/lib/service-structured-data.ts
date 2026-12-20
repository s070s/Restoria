import type { Locale } from "@/lib/types";

/**
 * schema.org structured data of one service page (plan 36 WP3, audit I25): a `BreadcrumbList` that follows the
 * visible breadcrumb and a `MedicalProcedure` with its name, URL and the lead text the page shows (SEO-14). Nothing
 * medical of our own (body location, risks, preparation…) is stated: those would be claims the doctor has not made in a
 * structured form. Pure; the route serialises it through `serializeJsonLd`.
 */

export interface ServiceJsonLdInput {
  /** The site's origin without a trailing slash (`env.serverUrl`). */
  serverUrl: string;
  locale: Locale;
  homeLabel: string;
  indexLabel: string;
  /** "/services" when the hub page exists; null = the middle crumb is not a page, so it is left out here. */
  indexHref: string | null;
  name: string;
  /** The service's visible lead text (`practice.services[].description`), published as the procedure's `description`;
   *  empty or absent publishes none. */
  description?: string;
  /** Locale-relative, "/services/<slug>". */
  path: string;
}

/** An absolute URL of a locale-relative path ("" = the locale's home). */
function absoluteUrl(serverUrl: string, locale: Locale, path: string): string {
  return `${serverUrl.replace(/\/+$/, "")}/${locale}${path}`;
}

/**
 * The `@id` of a service page's `MedicalProcedure`: its page address plus `#procedure`. The practice node lists the
 * same ids as its `availableService` (`json-ld.tsx`), so both sides name it by this one function.
 */
export function serviceProcedureId(serverUrl: string, locale: Locale, path: string): string {
  return `${absoluteUrl(serverUrl, locale, path)}#procedure`;
}

export function buildServiceJsonLd(input: ServiceJsonLdInput): Record<string, unknown> {
  const pageUrl = absoluteUrl(input.serverUrl, input.locale, input.path);
  // Every crumb is a page with its own URL; the group label without a hub page is not one.
  const crumbs = [
    { name: input.homeLabel, url: absoluteUrl(input.serverUrl, input.locale, "") },
    ...(input.indexHref ? [{ name: input.indexLabel, url: absoluteUrl(input.serverUrl, input.locale, input.indexHref) }] : []),
    { name: input.name, url: pageUrl },
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      },
      {
        "@type": "MedicalProcedure",
        "@id": serviceProcedureId(input.serverUrl, input.locale, input.path),
        name: input.name,
        url: pageUrl,
        ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      },
    ],
  };
}
