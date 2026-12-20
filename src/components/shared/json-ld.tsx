import { builtReaders, getBrand, getLocales, getPresence, getSeoSiteName, getVertical } from "@/lib/content";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import { serializeJsonLd } from "@/lib/json-ld-serialize";
import { serviceProcedureId } from "@/lib/service-structured-data";
import { resolveLogoImage, resolveShareImage } from "@/lib/share-image";
import { getContactFacts, getPracticeSeo, phoneDisplay } from "@/lib/shop";
import { buildBusinessJsonLd, buildSameAs, type DoctorFacts } from "@/lib/structured-data";
import type { Locale } from "@/lib/types";

/**
 * schema.org structured data, rendered once per page by the locale layout — an `@graph` of the
 * practice (`Physician`: `SCHEMA_TYPE_BY_VERTICAL`), the `WebSite` it publishes and the doctor as a
 * `Person` (`buildBusinessJsonLd`, structured-data.ts). A doctor's practice publishes no
 * `AggregateRating`, and its `medicalSpecialty` is the schema.org member chosen in the editor, or
 * nothing (plan 36 WP1).
 *
 * Takes the locale because `name` is the client's name *as this page says
 * it*: /en must publish the English name to search engines, as every visible
 * string on the page is English. The doctor's name and job title have the
 * identical requirement (`getPracticeSeo()`, shop.ts).
 */
export async function JsonLd({ locale }: { locale: Locale }) {
  const vertical = getVertical();
  const presence = getPresence();
  const contact = getContactFacts(locale);

  // sameAs = every platform profile the business actually has (plan 14 §4):
  // socials + the set `presence` URLs. Unset keys are simply absent. Which
  // presence keys qualify is decided by `PRESENCE_ROLES` in
  // structured-data.ts, a total map over the schema's own keys — this list
  // cannot silently fall behind the schema the way the hand-written array it
  // replaced did, which had two of the seven and a comment claiming all.
  const sameAs = buildSameAs(contact.social, presence);

  // The site's share image: the very one the locale layout publishes as og:image
  // (`resolveShareImage()`, the chain of schema.ts's resolveOgImage: home's own
  // seo.ogImage, then identity.logo, else none — and never an SVG,
  // which no consumer of structured data takes as a picture). Root-relative, so the
  // server URL is prepended here.
  const shareImage = resolveShareImage(builtReaders, locale);
  const image = shareImage ? `${env.serverUrl}${shareImage.url}` : null;
  // The logo, when the document has a raster one (identity.logo, else its Apple icon): never the SVG.
  const rasterLogo = resolveLogoImage(builtReaders);
  const logo = rasterLogo ? { ...rasterLogo, url: `${env.serverUrl}${rasterLogo.url}` } : null;

  // The business lives at the default language's home, not at the bare domain: "/" is only a redirect, so a `url` or
  // `@id` pointing there names a page that is not the business's page (plan 39 A14). Only the WebSite's `url` is the
  // root (SEO-21: where Google reads the site name); its `@id` stays its language's home.
  const businessUrl = `${env.serverUrl}/${routing.defaultLocale}`;
  const practiceSeo = getPracticeSeo(locale);
  // The business and the doctor share one `@id` across the languages, so each names the other language's name as its
  // `alternateName` (SEO-13). A site built in one language has no other.
  const otherLocale = getLocales().find((candidate) => candidate !== locale);
  const otherSeo = otherLocale ? getPracticeSeo(otherLocale) : null;
  // The doctor's Person node: the reader's facts, the portrait as an absolute URL, and the site's social links as the
  // doctor's own profiles (the practice's `sameAs` adds the listings).
  let doctor: DoctorFacts | null = null;
  if (practiceSeo.doctor) {
    const { portraitUrl, ...facts } = practiceSeo.doctor;
    doctor = {
      ...facts,
      ...(otherSeo?.doctor ? { alternateName: otherSeo.doctor.name } : {}),
      ...(portraitUrl ? { image: `${env.serverUrl}${portraitUrl}` } : {}),
      sameAs: Object.values(contact.social).filter((url): url is string => Boolean(url)),
    };
  }
  const data = buildBusinessJsonLd({
    vertical,
    url: businessUrl,
    // The WebSite is this language's: its own `@id` and home (SITE-011); on the default language, the business's URL.
    homeUrl: `${env.serverUrl}/${locale}`,
    // Its `url` is the site's root (SEO-21), where Google reads the site's name from.
    rootUrl: `${env.serverUrl}/`,
    locale,
    name: getBrand(locale).name,
    otherLanguageName: otherLocale ? getBrand(otherLocale).name : null,
    alternateName: getSeoSiteName(locale) || null,
    image,
    // A real photo of the practice (the first gallery photo) comes before the generated share card.
    photo: practiceSeo.photoUrl ? `${env.serverUrl}${practiceSeo.photoUrl}` : null,
    hasMap: presence.google ?? presence.googleMaps ?? null,
    // Each service page's procedure, by the @id that page publishes (service-structured-data.ts).
    procedures: builtReaders.getServicePages(locale).map((service) => serviceProcedureId(env.serverUrl, locale, service.path)),
    logo,
    // The landline only. `contact.messengers` (WhatsApp/Viber, derived from `contact.mobile`) is a chat
    // channel, not the number to call, and its wa.me link carries the mobile's digits: it is never
    // published here or in `sameAs` (`contact.social` has no chat-app key). Pinned by messengers-content.test.ts.
    telephone: phoneDisplay(contact),
    // The address as this page shows it (`localizedAddress`): the English street and area on /en when the document has
    // them, else the Greek. The node already names itself per language; zip, geo, phone and hasMap tie both to one
    // place (AUD-14-a-003). The document's `city` stays out: it may hold a region.
    address: contact.address,
    addressRegion: practiceSeo.addressRegion,
    // Contact facts flatten absent coordinates to 0/0 for the map
    // components, which want a number. Structured data must not inherit
    // that default: 0/0 is a real place in the Atlantic, so it is reported
    // as unknown.
    coords: contact.coords.lat === 0 && contact.coords.lng === 0 ? null : contact.coords,
    hours: contact.hours,
    sameAs,
    medicalSpecialty: practiceSeo.medicalSpecialty,
    doctor,
  });

  return (
    <script
      type="application/ld+json"
      // Standard pattern for JSON-LD in React — through serializeJsonLd, not a
      // bare JSON.stringify: content strings must not be able to close the tag.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
