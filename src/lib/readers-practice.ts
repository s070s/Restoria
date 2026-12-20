import { localizedAddress } from "@/lib/address";
import { L } from "@/lib/content-resolve";
import { isFreeFrame, isPlainFrame } from "@/lib/image-frame";
import { messengerLinks } from "@/lib/messengers";
import type { CvEntryResolved, Practice, ReaderBase } from "@/lib/readers";
import { serviceShownName } from "@/lib/readers-services";
import { linksShown } from "@/lib/readers-site";
import { narrowToDoctor, type DoctorContent } from "@/lib/schema";
import { DAY_ORDER } from "@/lib/shop-pure";
import { SOCIAL_PLATFORMS, type SocialUrls } from "@/lib/socials";
import type { Locale } from "@/lib/types";

type CvEntryInput = DoctorContent["practice"]["cv"]["education"][number];

/** A picture a search engine can show (`image/png`, `jpeg`, `webp`, `avif`, `gif`): the file name's ending. */
const RASTER_IMAGE_PATTERN = /\.(png|jpe?g|webp|avif|gif)$/i;

/** The texts of a list that are not empty, trimmed. */
function nonEmptyTexts(values: readonly (string | null | undefined)[]): string[] {
  return values.map((value) => value?.trim() ?? "").filter((value) => value !== "");
}

function cvEntry(entry: CvEntryInput, locale: Locale): CvEntryResolved {
  return {
    title: L(entry.title, locale) ?? "",
    subtitle: entry.subtitle ? (L(entry.subtitle, locale) ?? null) : null,
    period: entry.period ? (L(entry.period, locale) ?? null) : null,
    url: entry.url ?? null,
  };
}

/** The contact facts reader the footer, the contact sections and `json-ld.tsx` share. */
function contactFactsReaders({ content }: ReaderBase) {
  /** Contact facts shared by every vertical — `contact` lives on `coreShape`,
   * so this needs no narrowing; the footer, the contact sections and `json-ld.tsx` read it. The address is the
   * one `locale` shows (`localizedAddress`): the English parts on /en when the owner gave any. Without a locale it
   * is the stored Greek address — what `json-ld.tsx` publishes on every page. */
  function getContactFacts(locale: Locale = "el") {
    const { contact } = content;
    const hoursByDay = new Map((contact.hours ?? []).map((h) => [h.day, h] as const));
    const socialsShown = linksShown(content);

    return {
      address: localizedAddress(contact.address, locale),
      phone: contact.phone,
      // Whether any opening hours were entered at all (`contact.hours` is not empty). `hours` below always has seven
      // days, so without this flag a site that typed none would tell visitors «Κλειστό» every day: the footer's hours
      // column and the contact section's hours card are left out instead (RS-AUDIT-COMPONENTS ENGINE-08).
      hasHours: (contact.hours ?? []).length > 0,
      // WhatsApp / Viber links derived from `contact.mobile` (src/lib/messengers.ts); [] when there is
      // no usable number, so every consumer renders nothing. NEVER feed these into JSON-LD or `social`.
      messengers: messengerLinks(contact.mobile, contact.mobileApps),
      coords: { lat: contact.coords?.lat ?? 0, lng: contact.coords?.lng ?? 0 },
      // `contact.hours` is already normalized to ranges by the schema, so this
      // only reorders it into the site's sunday-first display order and fills
      // in any weekday the content omitted entirely.
      hours: DAY_ORDER.map((day) => {
        const h = hoursByDay.get(day);
        return {
          day,
          open: Boolean(h?.open),
          ranges: h?.open ? h.ranges : [],
        };
      }),
      // One entry per SOCIAL_PLATFORMS key, in that (display) order — the footer draws whichever are set. All null
      // while «Εμφάνιση συνδέσμων» is off; the phone and the chat apps above stay.
      social: Object.fromEntries(
        SOCIAL_PLATFORMS.map(({ key }) => [key, socialsShown ? (contact.socials?.[key] ?? null) : null]),
      ) as SocialUrls,
    };
  }

  return { getContactFacts };
}

/** The structured-data reader and the two picture finders it uses. */
function practiceSeoReaders({ content, mediaUrl, findSection }: ReaderBase) {
  /** The practice's schema.org facts for `json-ld.tsx`'s doctor branch (plan 36 WP1): the schema.org
   * `MedicalSpecialty` member (`practice.medicalSpecialty`; unset = omitted, never the free-text `specialty`,
   * which schema.org does not accept there) and the doctor as a person, in the page's language — the
   * visitor-facing `specialty` text is the person's `jobTitle`. No doctor name, no person. */
  function getPracticeSeo(locale: Locale) {
    const { practice } = narrowToDoctor(content, "src/lib/readers.ts getPracticeSeo()");
    const doctorName = L(practice.doctorName, locale).trim();
    const jobTitle = L(practice.specialty, locale).trim();
    // SEO-12: what the content already says about the doctor, for the Person node. Each is left out when empty.
    const portraitUrl = doctorPortraitUrl();
    const alumniOf = nonEmptyTexts(practice.cv.education.map((entry) => (entry.subtitle ? L(entry.subtitle, locale) : "")));
    const knowsLanguage = nonEmptyTexts(practice.languages);
    const memberOf = nonEmptyTexts(practice.cv.memberships.map((entry) => L(entry.title, locale)));
    const photoUrl = firstGalleryPhotoUrl();
    // The region of the address (`contact.address.region`), for the structured data only: it is not a part of
    // `getContactFacts()`, whose object the footer receives as a prop, so a site that sets none renders as before.
    const addressRegion = content.contact.address.region?.trim();
    return {
      medicalSpecialty: practice.medicalSpecialty ?? undefined,
      ...(photoUrl ? { photoUrl } : {}),
      ...(addressRegion ? { addressRegion } : {}),
      doctor: doctorName
        ? {
            name: doctorName,
            ...(jobTitle ? { jobTitle } : {}),
            ...(portraitUrl ? { portraitUrl } : {}),
            ...(alumniOf.length > 0 ? { alumniOf } : {}),
            ...(knowsLanguage.length > 0 ? { knowsLanguage } : {}),
            ...(memberOf.length > 0 ? { memberOf } : {}),
          }
        : null,
    };
  }

  /**
   * The first raster photo of the first `photo-gallery` section that has one, as a root-relative URL: a real picture
   * of the practice for the structured data's `image` (SEO-13). `null` when no page has one.
   */
  function firstGalleryPhotoUrl(): string | null {
    for (const page of content.pages) {
      const photos = findSection(page.slug, "photo-gallery")?.photos;
      if (!Array.isArray(photos)) continue;
      for (const entry of photos) {
        const url = mediaUrl((entry as { photo?: unknown } | null)?.photo);
        if (url && RASTER_IMAGE_PATTERN.test(url.split(/[?#]/, 1)[0])) return url;
      }
    }
    return null;
  }

  /**
   * The doctor's portrait as a root-relative URL: the first raster `portrait` of an `about-doctor` section, else of a
   * `doctor-hero` section (an SVG is never a person's picture for search engines). `null` when there is none.
   */
  function doctorPortraitUrl(): string | null {
    for (const type of ["about-doctor", "doctor-hero"]) {
      for (const page of content.pages) {
        const url = mediaUrl(findSection(page.slug, type)?.portrait);
        if (url && RASTER_IMAGE_PATTERN.test(url.split(/[?#]/, 1)[0])) return url;
      }
    }
    return null;
  }

  return { getPracticeSeo };
}

/** The doctor's practice payload reader. */
function practiceDataReaders({ content }: ReaderBase) {
  /** The doctor-vertical payload (plan 17), locale-resolved for rendering. */
  function getPractice(locale: Locale): Practice {
    const { practice } = narrowToDoctor(content, "src/lib/readers.ts getPractice()");
    return {
      doctorName: L(practice.doctorName, locale) ?? "",
      specialty: L(practice.specialty, locale) ?? "",
      credentials: practice.credentials.map((c) => ({
        title: L(c.title, locale) ?? "",
        year: c.year,
        institution: L(c.institution, locale),
      })),
      services: practice.services.map((s) => ({
        slug: s.slug,
        name: serviceShownName(s, locale),
        description: L(s.description, locale) ?? "",
        duration: s.duration,
        icon: s.icon,
        image: s.image,
        imageAlt: L(s.imageAlt, locale) ?? "",
        ...(isFreeFrame(s.imageFrame) ? { imageFrame: "free" as const } : {}),
        ...(isPlainFrame(s.imageFrame) ? { imageFrame: "plain" as const } : {}),
        ...(isFreeFrame(s.iconFrame) ? { iconFrame: "free" as const } : {}),
        ...(isPlainFrame(s.iconFrame) ? { iconFrame: "plain" as const } : {}),
        group: L(s.group, locale) || null,
      })),
      insurance: practice.insurance.map((name) => L(name, locale)),
      languages: practice.languages,
      registrationNo: practice.registrationNo === null ? null : L(practice.registrationNo, locale),
      expertise: practice.expertise.map((e) => L(e, locale) ?? ""),
      cv: {
        education: practice.cv.education.map((e) => cvEntry(e, locale)),
        experience: practice.cv.experience.map((e) => cvEntry(e, locale)),
        collaborations: practice.cv.collaborations.map((e) => cvEntry(e, locale)),
        memberships: practice.cv.memberships.map((e) => cvEntry(e, locale)),
        publications: practice.cv.publications.map((e) => cvEntry(e, locale)),
      },
    };
  }

  return { getPractice };
}

/** The contact facts, structured-data facts and practice payload readers, in one group. */
export function practiceReaders(base: ReaderBase) {
  return { ...contactFactsReaders(base), ...practiceSeoReaders(base), ...practiceDataReaders(base) };
}
