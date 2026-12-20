import { L } from "@/lib/content-resolve";
import { hasLocalePrefix } from "@/lib/locale-path";
import { isSitePath } from "@/lib/localized-href";
import type { Site } from "@/lib/schema";
import type { SiteActions } from "@/lib/site-actions";
import type { Locale } from "@/lib/types";

/**
 * The 404 text (engine-doctor-parity spec §2.3, §3.10): `site.notFound`, read by
 * the two pages that print it. Pure, so both the fallbacks and the empty-field
 * rule are unit-tested without rendering either page.
 *
 * - The root `src/app/global-not-found.tsx` (Cloudflare serves it as `out/404.html` for
 *   every miss — in production it is the only 404 a visitor sees) has no locale
 *   to go on, so it prints both languages at once: `rootNotFoundCopy`.
 * - `[locale]/not-found.tsx` knows the visitor's locale: `localeNotFoundCopy`.
 */

/**
 * What the root 404 printed before `site.notFound` fed it — the Greek headline
 * and the English line beneath it. Kept as the fallback for an empty title, so
 * a document that sets no `site.notFound` renders the page it always did.
 */
export const ROOT_NOT_FOUND_FALLBACK = {
  titleEl: "Η σελίδα δεν βρέθηκε",
  titleEn: "Page not found.",
} as const;

interface RootNotFoundCopy {
  /** The Greek headline — the page's `<h1>`. Never empty. */
  titleEl: string;
  /** The English headline, the paragraph beneath it. Never empty. */
  titleEn: string;
  /** The Greek message, or `""` — an empty message omits its paragraph. */
  bodyEl: string;
  /** The English message, or `""`. */
  bodyEn: string;
}

/**
 * The root 404's four lines. A blank title falls back to today's literal — the
 * page must always say something — while a blank body is simply not printed:
 * the page never had one, so an unset `site.notFound.body` changes nothing.
 * Whitespace-only counts as blank. Neither language borrows the other's text:
 * an untranslated English title shows the English fallback, not the Greek.
 * A Greek-only site (`englishShown` false) prints none of its stored English: the editor hides those halves and the
 * pre-publish checks skip them there, so they could hold unchecked text (V3-5 re-review N1); the fallback line stays.
 */
export function rootNotFoundCopy(notFound: Site["notFound"], englishShown = true): RootNotFoundCopy {
  return {
    titleEl: notFound.title.el.trim() || ROOT_NOT_FOUND_FALLBACK.titleEl,
    titleEn: (englishShown ? notFound.title.en.trim() : "") || ROOT_NOT_FOUND_FALLBACK.titleEn,
    bodyEl: notFound.body.el.trim(),
    bodyEn: englishShown ? notFound.body.en.trim() : "",
  };
}

/**
 * The root 404's browser-tab title, «404 · {Greek title} / {English title}». The page has no metadata route, so
 * without it the tab showed the bare URL (a fix first made in the dr-deigmatias site, cdc37ec).
 */
export function rootNotFoundTabTitle(copy: Pick<RootNotFoundCopy, "titleEl" | "titleEn">): string {
  return `404 · ${copy.titleEl} / ${copy.titleEn}`;
}

/**
 * `[locale]/not-found.tsx`'s title and message for `locale`: `site.notFound`
 * resolved the way all content is (an untranslated English field shows the
 * Greek one), else `fallback` — the messages file's `notFound.title` /
 * `notFound.body`, which is what the page printed before `site.notFound`
 * existed. `body` may still come back `""` when the fallback is empty; the page
 * omits the paragraph then.
 */
export function localeNotFoundCopy(
  notFound: Site["notFound"],
  locale: Locale,
  fallback: { title: string; body: string },
): { title: string; body: string } {
  return {
    title: L(notFound.title, locale).trim() || fallback.title,
    body: L(notFound.body, locale).trim() || fallback.body,
  };
}

/** A label in both languages. `en` is null when it is the Greek text again, which is then said once; the page marks
 * the English half `lang="en"`, so a screen reader reads it in English (SITE-005, WCAG 3.1.2). */
export interface BilingualLabel {
  el: string;
  en: string | null;
}

/** A path under the English home, `/en` or `/en/...`; `/english` and `/entry` are not. */
const ENGLISH_PATH = /^\/en(\/|$)/;

/**
 * Which language the root 404 leads with (UXF-36, R-160), as the inline script the page runs in the visitor's browser.
 * The page is one static file for every miss and has no locale of its own, so the visitor's address decides, and it is
 * only known there: under `/en` English first, anywhere else Greek. Under `/en` the script sets `data-nf-first="en"` on `<html>`, and the
 * page's CSS puts the English block (`#nf-en`) first. It moves no node and leaves `<html lang>` alone: the markup
 * must stay what React rendered on the server, or hydration would fail and put Greek first again (UXF-36 review M1).
 * `not-found-copy.test.ts` runs it against a stand-in document.
 */
export const ROOT_NOT_FOUND_ORDER_SCRIPT =
  `(function(){if(!/${ENGLISH_PATH.source}/.test(location.pathname))return;` +
  `document.documentElement.setAttribute("data-nf-first","en")})()`;

/**
 * Which Contact links the root 404 offers: one per language whose contact page the site serves (`routable` = each
 * language's `getNav(locale).routableSlugs`, the same set the navigation uses). A disabled page answers 404, so a link
 * to it would only lead to another 404; the English link also needs the site to be in English.
 */
export function rootNotFoundContactLinks(
  routable: Record<Locale, ReadonlySet<string>>,
  englishHome: boolean,
): Record<Locale, boolean> {
  return { el: routable.el.has("contact"), en: englishHome && routable.en.has("contact") };
}

/** The root 404's booking button and phone link (plan 42), each with one bilingual label; `null` when the site has none. */
interface RootNotFoundActions {
  book: { href: string; external: boolean; label: BilingualLabel } | null;
  call: { href: string; label: BilingualLabel; number: string } | null;
}

/** «Ραντεβού / Book»: both languages, or the one text when they are the same. */
export function bothLanguages(greek: string, english: string): BilingualLabel {
  return { el: greek, en: greek === english ? null : english };
}

/**
 * A booking link for a page with no locale prefix to go on: a page of the site (`/contact`) gets the default
 * language's prefix, as the home link does — the export has no middleware, so a bare `/contact` is a 404 itself.
 * A link that already names its language, another site, `tel:` or `#anchor` is used as it is.
 */
export function rootPageHref(href: string, locale: Locale): string {
  if (!isSitePath(href) || hasLocalePrefix(href)) return href;
  return href === "/" ? `/${locale}` : `/${locale}${href}`;
}

/**
 * What the root 404 offers under its home link: the site's booking button (`getSiteActions`: the header button,
 * else the DoctorAnytime profile) and its phone. `actions` are the two languages' actions, `fallback` the messages
 * files' neutral labels for a booking link with no label of its own and for the phone line.
 */
export function rootNotFoundActions(
  actions: Record<Locale, Pick<SiteActions, "call" | "book">>,
  phoneNumber: string,
  fallback: { bookEl: string; bookEn: string; callEl: string; callEn: string },
  locale: Locale,
  englishShown = true,
): RootNotFoundActions {
  const greekBook = actions.el.book;
  // A Greek-only site's stored English label is never checked before a publish (V3-5): the engine's English word instead.
  const englishBook = englishShown ? actions.en.book : null;
  const book = greekBook
    ? {
        href: rootPageHref(greekBook.href, locale),
        external: greekBook.external,
        label: bothLanguages(greekBook.label ?? fallback.bookEl, englishBook?.label ?? fallback.bookEn),
      }
    : null;
  const call = actions.el.call
    ? { href: actions.el.call.href, label: bothLanguages(fallback.callEl, fallback.callEn), number: phoneNumber }
    : null;
  return { book, call };
}
