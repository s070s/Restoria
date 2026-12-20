import { L } from "@/lib/content-resolve";
import { faqEntries } from "@/lib/faq";
import { formatDate } from "@/lib/format";
import type { Content } from "@/lib/schema";
import { splitParagraphs, type ServiceExtras, type ServicePart } from "@/lib/service-pages";
import { trimmedText } from "@/lib/trimmed-text";
import type { Locale } from "@/lib/types";

/**
 * The procedure-page fields of one service (plan 36 WP3), read from the document and resolved for a locale: the
 * route and its golden test build `ServiceDetail`'s `extras` and curated `related` through here, so both see the
 * same thing. `readers.getServicePages()` keeps the fields every service page had before them.
 */

type DoctorService = Extract<Content, { vertical: "doctor" }>["practice"]["services"][number];

function findService(content: Content, slug: string): DoctorService | undefined {
  if (content.vertical !== "doctor") return undefined;
  return content.practice.services.find((service) => service.slug === slug);
}

/** The curated `related` slugs of a service, as written; `[]` when it has none (the page then lists the next ones). */
export function curatedRelatedSlugs(content: Content, slug: string): string[] {
  return findService(content, slug)?.related ?? [];
}

/** A titled part with neither a title nor text is left out; one with text only keeps its paragraphs, untitled. */
function resolveParts(service: DoctorService | undefined, locale: Locale): ServicePart[] {
  const parts: ServicePart[] = [];
  for (const section of service?.sections ?? []) {
    const heading = trimmedText(L(section.heading, locale));
    const paragraphs = splitParagraphs(L(section.text, locale));
    if (!heading && paragraphs.length === 0) continue;
    parts.push({ heading, paragraphs });
  }
  return parts;
}

/** The labels come from the `servicePage` messages; the date is written in the locale's long form. */
export function resolveServiceExtras(
  content: Content,
  slug: string,
  locale: Locale,
  labels: ServiceExtras["labels"],
): ServiceExtras {
  const service = findService(content, slug);
  // `faqEntries` drops a row without a question or an answer, exactly as the `faq` section does.
  const faq = faqEntries((service?.faq ?? []).map((item) => ({ q: L(item.q, locale), a: L(item.a, locale) })));
  const reviewedIso = service?.reviewedAt ?? null;
  const reviewedDate = formatDate(reviewedIso, locale);
  return {
    parts: resolveParts(service, locale),
    faq,
    note: trimmedText(L(content.site.serviceNote, locale)) || null,
    reviewed: reviewedIso && reviewedDate ? { iso: reviewedIso, date: reviewedDate } : null,
    labels,
  };
}
