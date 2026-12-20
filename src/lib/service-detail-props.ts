import type { ServiceDetailProps } from "@/components/services/service-detail";
import { componentDefaults } from "@/lib/animation/components";
import { easyUseOn } from "@/lib/easy-use";
import { hasSectionLook } from "@/lib/section-look";
import { localizedCta } from "@/lib/localized-href";
import { headerCta } from "@/lib/nav";
import type { Readers } from "@/lib/readers";
import { curatedRelatedSlugs, resolveServiceExtras } from "@/lib/service-page-extras";
import { curatedRelatedServices, serviceContents } from "@/lib/service-pages";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import type { Locale } from "@/lib/types";

/** How many other services a page lists when the owner curated none (today's behaviour). */
const RELATED_COUNT = 3;

/**
 * The three message catalogues a service page reads — `services`, `nav` and `servicePage` — each a reader of its
 * keys (`getTranslations` on the server, `useTranslations` in the editor's preview, `createTranslator` in a test).
 * Written as methods, so a reader typed for its catalogue's own keys fits too.
 */
interface ServiceTexts {
  services(key: string, values?: Record<string, string | number>): string;
  nav(key: string): string;
  servicePage(key: string): string;
  /** RS-UI-C01: the `easyUse` words, read only while the switch is on. */
  easyUse(key: string): string;
}

/** The words of «Εύκολη χρήση» on a service page: the questions' arrows and their open-all button. */
function easyWords(texts: ServiceTexts): NonNullable<ServiceDetailProps["easy"]> {
  return { show: texts.easyUse("show"), hide: texts.easyUse("hide"), openAll: texts.easyUse("openAll"), closeAll: texts.easyUse("closeAll") };
}

/**
 * Everything `ServiceDetail` draws for service `slug`, read from `readers`, or `null` for a slug the document has no
 * page for. One source for the site's `/services/<slug>` route and the editor's preview of it (D2), so the preview
 * shows exactly what the site will.
 */
export function serviceDetailProps(readers: Readers, locale: Locale, slug: string, texts: ServiceTexts): ServiceDetailProps | null {
  const services = readers.getServicePages(locale);
  const service = services.find((candidate) => candidate.slug === slug);
  if (!service) return null;
  // `indexLabel`: the «Υπηρεσίες» menu group's label, else the hub page's own; `indexHref`: "/services" ONLY when a
  // routable `services` page exists (the doctor site has none), else null and the breadcrumb shows the label as text.
  const context = readers.getServicesContext(locale);
  // The booking panel reuses `site.header.cta`, resolved exactly as the navbar's button is (a label AND a link, or none).
  const cta = localizedCta(headerCta(readers.getSite().header.cta, locale, readers.getDoctorAnytimeBooking()));
  const contact = readers.getContactFacts();
  // Plan 36 WP3: the procedure-page fields, and the owner's curated "other services" (else the next ones, as before).
  const content = readers.getContent();
  const extras = resolveServiceExtras(content, slug, locale, {
    contents: texts.servicePage("contents"),
    faq: texts.servicePage("faqTitle"),
    reviewed: texts.servicePage("reviewed"),
  });
  // The site's component defaults (RS-ANIM-02, 4.3), only when it sets some, so the props are today's otherwise.
  const components = componentDefaults(content.theme);
  // RS-UI-C15: «Εύκολη χρήση» also lists the page's headings at its top, when it has enough of them.
  const questionsTitle = extras && extras.faq.length > 0 ? extras.labels.faq : null;
  const contents = easyUseOn(readers.getSite()) ? serviceContents(service.paragraphs, extras?.parts ?? [], questionsTitle) : [];
  return {
    ...(contents.length > 0 ? { easyContents: { title: texts.servicePage("onThisPage"), entries: contents } } : {}),
    ...(components === undefined ? {} : { components }),
    ...(easyUseOn(readers.getSite()) ? { easy: easyWords(texts) } : {}),
    // Only a site with a section look gets its blocks banded (`theme.sections`); any other site's props are today's.
    ...(hasSectionLook(content.theme) ? { look: content.theme } : {}),
    service,
    related: curatedRelatedServices(services, slug, curatedRelatedSlugs(content, slug), RELATED_COUNT),
    extras,
    homeLabel: context.homeLabel ?? texts.nav("home"),
    indexLabel: context.indexLabel ?? texts.services("kicker"),
    indexHref: context.indexHref,
    durationLabel: service.duration ? texts.services("duration", { minutes: service.duration }) : null,
    cta: cta ? { label: cta.label, href: cta.href } : null,
    phone: contact.phone ? { display: phoneDisplay(contact), href: phoneHref(contact) } : null,
    labels: {
      breadcrumb: texts.services("breadcrumbLabel"),
      other: texts.services("otherTitle"),
      bookTitle: texts.services("bookTitle"),
    },
  };
}
