import { calBookingHref } from "@/lib/cal-booking-page";
import { L, type Loc } from "@/lib/content-resolve";
import { isFreeFrame, isPlainFrame } from "@/lib/image-frame";
import type { ReaderBase, ServicePage } from "@/lib/readers";
import { resolvedPages, type RoutablePage } from "@/lib/page-rules";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { SERVICES_BASE, servicePagesEnabled, servicePath, splitParagraphs } from "@/lib/service-pages";
import type { Locale } from "@/lib/types";

/** The name a service is shown under: its own name, else its identifier (never an empty title, card or link). */
export function serviceShownName(service: { name: Loc; slug: string }, locale: Locale): string {
  return L(service.name, locale)?.trim() || service.slug;
}

/**
 * The per-service page readers (plan 33): `practice.services[]` -> `/services/<slug>`.
 * `routableSlugSet` is the page group's reader, which itself needs `getServicePages`; the caller hands it over as a
 * function that is only called when `getServicesContext` runs.
 */
export function serviceReaders(base: ReaderBase, routableSlugSet: () => Set<string>) {
  const { content, mediaUrl, mediaDimensions, findPage, findSection } = base;

  /** The pictogram the doctor's `services` sections share (`props.defaultIcon`): the `services` page first, then `home`, then any other page. */
  function defaultServiceIcon(): string | null {
    for (const slug of ["services", "home", ...content.pages.map((p) => p.slug)]) {
      const icon = findSection(slug, "services")?.defaultIcon;
      if (typeof icon === "string" && icon.length > 0) return icon;
    }
    return null;
  }

  /**
   * Every service that has its own page, in list order (= card order = menu order = sitemap order), locale-resolved.
   * `[]` unless `servicePagesEnabled()` — a doctor document with at least one service. The `services` page (the
   * hub) plays no part: the pages exist whether it is present, absent or disabled.
   */
  function getServicePages(locale: Locale): ServicePage[] {
    const { services } = content.practice;
    if (!servicePagesEnabled(content.vertical, services.length)) return [];
    const placeholder = defaultServiceIcon();
    const blank = (text: string | undefined) => text?.trim() || undefined;
    return services.map((s) => {
      const dims = mediaDimensions(s.image);
      return {
        slug: s.slug,
        path: servicePath(s.slug),
        name: serviceShownName(s, locale),
        description: L(s.description, locale),
        paragraphs: splitParagraphs(L(s.body, locale)),
        duration: s.duration,
        image: s.image,
        imageUrl: mediaUrl(s.image),
        imageWidth: dims?.width ?? null,
        imageHeight: dims?.height ?? null,
        imageAlt: L(s.imageAlt, locale) ?? "",
        ...(isFreeFrame(s.imageFrame) ? { imageFrame: "free" as const } : {}),
        ...(isPlainFrame(s.imageFrame) ? { imageFrame: "plain" as const } : {}),
        placeholderUrl: mediaUrl(s.icon || placeholder),
        seo: { title: blank(L(s.seo?.title, locale)), description: blank(L(s.seo?.description, locale)) },
      };
    });
  }

  /** The service pages as `RoutablePage`s (locale-free) — for the sitemap, `seo-checklist`, `audit-routes` and the redirect guard. */
  function getServiceRoutes(): RoutablePage[] {
    return getServicePages("el").map((s) => ({ slug: `services/${s.slug}`, path: s.path, sectionBuilt: false }));
  }

  /**
   * What a service page's breadcrumb and kicker need, locale-resolved (`en` falls back to `el`):
   * - `homeLabel`: `pages[home].nav.label`, else null;
   * - `indexLabel`: what to call the hub — the label of the `site.header.groups[]` entry whose `source` is
   *   "services" (the menu's Services group), else the `services` page's own `nav.label`, else null. The group
   *   comes first because the hub's own menu entry is usually "All services", which reads wrongly as the
   *   breadcrumb's middle crumb and as the kicker above a service's name. null -> the route falls back to the
   *   `services.kicker` message;
   * - `indexHref`: the hub's path while a routable `services` page exists (the engine example keeps one; the doctor
   *   site has none), else null — there is no page to link to.
   * A label with no text (empty or whitespace) counts as unset, like a menu label with no text does in `nav.ts`.
   */
  function getServicesContext(locale: Locale): { homeLabel: string | null; indexLabel: string | null; indexHref: string | null } {
    const text = (value: Loc): string | null => L(value, locale)?.trim() || null;
    const servicesGroup = content.site.header.groups.find((group) => group.source === "services");
    return {
      homeLabel: text(findPage("home")?.nav?.label),
      indexLabel: text(servicesGroup?.label) ?? text(findPage("services")?.nav?.label),
      indexHref: routableSlugSet().has("services") ? SERVICES_BASE : null,
    };
  }

  /** The doctor hero's Cal.com button target: the page that holds the booking widget, or null (`calBookingHref`). */
  function getCalBookingHref(): string | null {
    return calBookingHref(content.integrations.calcom, resolvedPages(content), SECTION_TYPE_SET);
  }

  return { getServicePages, getServiceRoutes, getServicesContext, getCalBookingHref };
}
