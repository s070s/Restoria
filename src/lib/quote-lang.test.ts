import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import { Credentials } from "@/components/sections/credentials";
import { createReaders, type Testimonial } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import messages from "../messages/el.json";

/*
 * Two screen-reader fixes: a quote not in the page's language says which language it is in (`lang`), and the
 * credentials timeline's `<ol>` holds only `<li>`s (the fade-in sits on the list item itself).
 */

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const html = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
// The featured reviews sit in the shared carousel, in its own chunk (`next/dynamic`): loaded here, it draws its slides.
await loadLazyComponents();

const exampleReaders = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });

/** The reviews strip of an `locale` page: the site's featured reviews when `featured`, else these testimonials. */
function stripHtml(locale: "el" | "en", featured: boolean, testimonials: Testimonial[] = []): string {
  const rating = featured ? exampleReaders.getRating() : null;
  return html(createElement(ReviewsStrip, { locale, rating, testimonials, presence: exampleReaders.getPresence(), reviewsRoutable: false }));
}

test("ReviewsStrip: lang on the quote only when the quote is not in the page's language", () => {
  assert.ok(stripHtml("el", false, [{ quote: "Άψογος", author: "Γ.Σ.", lang: "el" }]).includes('<blockquote lang="el"'), "a testimonial that fell back to Greek");
  assert.ok((exampleReaders.getRating()?.featuredReviews.length ?? 0) > 0, "the example has featured reviews");
  assert.ok(stripHtml("en", true).includes('<blockquote lang="el"'), "a featured review (stored in Greek) on an English page");
  assert.ok(!stripHtml("el", true).includes("lang="), "a featured review on a Greek page");
  assert.ok(!stripHtml("el", false, [{ quote: "Άψογος", author: "Γ.Σ." }]).includes("lang="), "a testimonial in the page's language");
});

test("getTestimonials: an English page marks a quote that fell back to its Greek text as Greek", () => {
  // The static quotes live in the `reviews` page's `reviews` section: one with no English text, one with.
  const testimonials = [
    { quote: { el: "Ελληνικά", en: "" }, author: "Α Β" },
    { quote: { el: "Ναι", en: "Yes" }, author: "Γ Δ" },
  ];
  const doc = structuredClone(doctorExample) as unknown as { pages: Array<{ slug: string; sections: unknown[] }> };
  doc.pages = doc.pages.filter((page) => page.slug !== "reviews");
  doc.pages.push({ slug: "reviews", sections: [{ type: "reviews", props: { testimonials } }] });
  const readers = createReaders(parseContent(doc), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const english = readers.getTestimonials("en");
  assert.equal(english[0].quote, "Ελληνικά");
  assert.equal(english[0].lang, "el");
  assert.equal(english[1].lang, undefined, "an English quote on an English page needs no lang");
  assert.ok(readers.getTestimonials("el").every((quote) => quote.lang === undefined), "Greek on a Greek page needs none");
});

test("Credentials timeline: the ordered list holds only list items", () => {
  const credentials: Parameters<typeof Credentials>[0]["credentials"] = [
    { title: "Ιατρική Σχολή", institution: "ΕΚΠΑ", year: 2001 },
    { title: "Ειδικότητα", institution: "", year: null },
  ];
  const out = html(createElement(Credentials, { credentials, registrationNo: null, languages: [] }));
  const list = out.match(/<ol[^>]*>(.*?)<\/ol>/)?.[1] ?? "";
  assert.ok(list.startsWith("<li>"), list.slice(0, 40));
  assert.ok(!/<\/li><div|<div><li/.test(list), "no div between the list and its items");
  assert.equal((list.match(/<li>/g) ?? []).length, 2);
});
