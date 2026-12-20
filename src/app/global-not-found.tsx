/**
 * Static export's root `out/404.html` renders this (Next's `global-not-found`, switched on by
 * `experimental.globalNotFound` in next.config.ts: it is a whole document, so it can no longer end up nested in a
 * default root layout's <html>), not the localized
 * `[locale]/not-found.tsx` — there's no middleware to route a 404 by locale,
 * and no shared root layout to pull `useTranslations` through. So this is a
 * plain bilingual (EL + EN) fallback, styled like `page.tsx`/`global-error.tsx`
 * which are in the same boat. Cloudflare serves it for every miss
 * (`not_found_handling: "404-page"`), so in production it is the only 404 a
 * visitor sees.
 *
 * A server component in a static export, so — like `page.tsx`'s wordmark — its
 * content is read at build time and inlined into the HTML. The text is
 * `site.notFound` (both languages, since the page has no locale to go on;
 * `rootNotFoundCopy` supplies today's strings for an empty title) and the
 * colours are the theme's light `--background` / `--foreground`
 * (`resolveRootColors`), not a palette of its own. The fonts are the site's
 * (the generated fonts module the locale layout uses), and a small header
 * carries the wordmark home (live test 2026-10-07: it was system-ui, headerless).
 */
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { fontClassNames } from "@/generated/fonts";
import { routing } from "@/i18n/routing";
import { builtReaders, getBrand, getIdentity, getLocales } from "@/lib/content";
import {
  type BilingualLabel,
  ROOT_NOT_FOUND_ORDER_SCRIPT,
  rootNotFoundActions,
  rootNotFoundContactLinks,
  rootNotFoundCopy,
  rootNotFoundTabTitle,
} from "@/lib/not-found-copy";
import { noindexRobots } from "@/lib/seo";
import { phoneDisplay } from "@/lib/shop-pure";
import { isNormalCase, resolveRootColors, themeStyleSheet } from "@/lib/theme";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

// The site's fonts, as the locale layout loads them (`fontClassNames` on <html> defines the variables). globals.css
// is not loaded here, so each stack ends in the system font itself: a role the site leaves to the system font defines
// no variable, and a `var()` with no value and no fallback would drop the page to the browser's default serif.
const SYSTEM_STACK = "system-ui, -apple-system, sans-serif";
const BODY_FONT = `var(--font-inter, var(--font-display, ${SYSTEM_STACK}))`;
const HEADING_FONT = `var(--font-display, var(--font-inter, ${SYSTEM_STACK}))`;

// Next always adds its own `noindex` tag to a 404. While the site is noindex this adds the "nofollow" every other page
// and `_headers` carry, so no page says less than the rest (live test 2026-10-07).
export const metadata: Metadata = getIdentity().noindex ? { robots: noindexRobots() } : {};

/** The second language's code: its lines are marked with it, and its home is a link of its own. */
const ENGLISH = "en";

/**
 * Under `/en` the English block comes first: `ROOT_NOT_FOUND_ORDER_SCRIPT` only sets `data-nf-first="en"` on `<html>`
 * and the CSS does the rest (`order`), so React renders the same markup on the server and in the browser. The
 * English block's first line takes the headline's look while the Greek one takes the small line's. `!important`: both
 * lines carry their look as inline styles. (The page's `<h1>` is a visually hidden one naming both titles, so neither
 * visible title is a heading and the order never changes the outline.)
 */
const ENGLISH_FIRST_CSS =
  'html[data-nf-first="en"] #nf-en{order:-1}' +
  'html[data-nf-first="en"] #nf-en>:first-child{margin-top:1rem!important;font-size:2rem!important;font-weight:500!important;opacity:1!important;font-family:var(--font-display,var(--font-inter,system-ui,-apple-system,sans-serif))!important}' +
  'html[data-nf-first="en"] #nf-el>:first-child{margin-top:.5rem!important;font-size:1rem!important;font-weight:400!important;opacity:.8!important;font-family:inherit!important}';

/**
 * globals.css (and print.css) is not loaded here; on paper the same rule as every page: no buttons, the phone stays
 * as text (UXF2-B6-D). `!important` on the phone: its border and padding are inline styles. (AUD-11-h-004)
 */
const PRINT_CSS = "@media print{#nf-links,#nf-actions a:not(#nf-call){display:none!important}#nf-call{border:0!important;padding:0!important}}";

/** Hidden from sight, read by a screen reader: this page has no Tailwind and no next-intl, so the notice carries the `sr-only` look inline. */
const VISUALLY_HIDDEN = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

/** A bilingual label, the English half marked `lang="en"` so a screen reader reads it in English (WCAG 3.1.2). */
function Bilingual({ label }: { label: BilingualLabel }) {
  if (label.en === null) return label.el;
  return (
    <>
      {label.el} / <span lang="en">{label.en}</span>
    </>
  );
}

type NotFoundCopy = ReturnType<typeof rootNotFoundCopy>;
type NotFoundActionsResult = ReturnType<typeof rootNotFoundActions>;

/** The site's own header mark: its wordmark, linking home. */
function NotFoundHeader({ locale, wordmark }: { locale: string; wordmark: string }) {
  return (
    <header style={{ padding: "1.25rem 1.5rem" }}>
      <a
        href={`/${locale}`}
        style={{ fontFamily: HEADING_FONT, fontSize: "1.5rem", padding: "0.5rem 0", letterSpacing: "0.025em", color: "inherit", textDecoration: "none" }}
      >
        {wordmark}
      </a>
    </header>
  );
}

/** The page's one heading, for a screen reader and the document outline (WCAG 1.3.1): both titles, the English half marked. */
function NotFoundHeading({ copy }: { copy: NotFoundCopy }) {
  return (
    <h1 style={VISUALLY_HIDDEN}>
      <Bilingual label={{ el: copy.titleEl, en: copy.titleEn }} />
    </h1>
  );
}

/** One block per language (title and message), in one flex column. */
function NotFoundBlocks({ copy }: { copy: NotFoundCopy }) {
  const line = { marginTop: "0.5rem", maxWidth: "28rem", opacity: 0.8 };
  return (
    <div id="nf-blocks" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div id="nf-el">
        {/* `marginBottom` keeps the space the heading element had (0.67em of its own size). */}
        <p style={{ marginTop: "1rem", marginBottom: "0.67em", fontSize: "2rem", fontWeight: 500, fontFamily: HEADING_FONT }}>
          {copy.titleEl}
        </p>
        {copy.bodyEl ? <p style={{ ...line, marginTop: "1.25rem" }}>{copy.bodyEl}</p> : null}
      </div>
      <div id="nf-en" lang="en">
        <p style={copy.bodyEl ? { ...line, marginTop: "1.25rem" } : line}>{copy.titleEn}</p>
        {copy.bodyEn ? <p style={{ ...line, marginTop: "1.25rem" }}>{copy.bodyEn}</p> : null}
      </div>
    </div>
  );
}

/** The home link and, where the site serves them, the English home and the Contact links. */
function NotFoundLinks({
  locale,
  englishHome,
  contactLinks,
  homeLink,
}: {
  locale: string;
  englishHome: boolean;
  contactLinks: ReturnType<typeof rootNotFoundContactLinks>;
  homeLink: CSSProperties;
}) {
  return (
    <div id="nf-links" style={{ marginTop: "2rem", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0.75rem" }}>
      <a href={`/${locale}`} style={homeLink}>
        {englishHome ? "Αρχική" : <Bilingual label={{ el: "Αρχική", en: "Home" }} />}
      </a>
      {englishHome ? (
        <a href={`/${ENGLISH}`} lang="en" style={homeLink}>
          Home
        </a>
      ) : null}
      {contactLinks.el ? (
        <a href={`/${locale}/contact`} style={homeLink}>
          {englishHome ? "Επικοινωνία" : <Bilingual label={{ el: "Επικοινωνία", en: "Contact" }} />}
        </a>
      ) : null}
      {contactLinks.en ? (
        <a href={`/${ENGLISH}/contact`} lang="en" style={homeLink}>
          Contact
        </a>
      ) : null}
    </div>
  );
}

/** The site's booking button and its phone, under the home links. */
function NotFoundActions({
  book,
  call,
  foreground,
  background,
  actionLink,
}: NotFoundActionsResult & { foreground: string; background: string; actionLink: CSSProperties }) {
  return (
    <div id="nf-actions" style={{ marginTop: "1rem", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0.75rem" }}>
      {book ? (
        <a
          href={book.href}
          {...(book.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          style={{ ...actionLink, background: foreground, color: background }}
        >
          <Bilingual label={book.label} />
          {book.external ? (
            <span style={VISUALLY_HIDDEN}>
              {" "}
              <Bilingual label={{ el: "(ανοίγει σε νέα καρτέλα)", en: "(opens in a new tab)" }} />
            </span>
          ) : null}
        </a>
      ) : null}
      {call ? (
        <a id="nf-call" href={call.href} style={{ ...actionLink, border: `1px solid ${foreground}`, color: "inherit" }}>
          <Bilingual label={call.label} />: {call.number}
        </a>
      ) : null}
    </div>
  );
}

export default function NotFound() {
  const locale = routing.defaultLocale;
  const theme = builtReaders.getContent().theme;
  const lightColors = resolveRootColors(theme.tokens);
  // The theme's own colour variables (its dark values follow `prefers-color-scheme`, see `themeStyleSheet`), with the
  // light values as the fallback when the theme sets none; no colour of its own.
  const background = `var(--background, ${lightColors.background})`;
  const foreground = `var(--foreground, ${lightColors.foreground})`;
  const themeCss = themeStyleSheet(theme.tokens);
  // The home link is in the «Κεφαλαία» switch's buttons group. globals.css and the theme stylesheet are not loaded
  // here, so the page reads the switch itself (keys in the order the style always had).
  const homeCase = isNormalCase(theme.letterCase, "buttons")
    ? ({ letterSpacing: "normal", textTransform: "none" } as const)
    : ({ letterSpacing: "0.1em", textTransform: "uppercase" } as const);

  // The site's own header mark: its wordmark, linking home (the full header needs the client menu, too heavy here).
  const wordmark = getBrand(locale).wordmark;
  // A site in English too gets a second home link, «Home» to its English home (SITE-005); a Greek-only one keeps
  // the one link, its English word still marked English.
  const englishHome = getLocales().includes(ENGLISH);
  const copy = rootNotFoundCopy(builtReaders.getSite().notFound, englishHome);
  // React 19 hoists a <title> rendered anywhere into <head>; this page has no metadata route.
  const tabTitle = rootNotFoundTabTitle(copy);
  // The Contact links only for a contact page the site serves (a disabled one answers 404 itself), read from the
  // routable pages the navigation uses.
  // The routable set does not depend on the language, so the navigation is read once for both.
  const routableSlugs = builtReaders.getNav(locale).routableSlugs;
  const contactLinks = rootNotFoundContactLinks({ el: routableSlugs, en: routableSlugs }, englishHome);
  const homeLink = {
    padding: "0.75rem 2rem",
    borderRadius: "9999px",
    border: `1px solid ${foreground}`,
    color: "inherit",
    textDecoration: "none",
    ...homeCase,
    fontSize: "0.875rem",
  };

  // Under the home link (plan 42): the site's booking button and its phone, in both languages like the rest of the page.
  const contact = builtReaders.getContactFacts();
  const { book, call } = rootNotFoundActions(
    { el: builtReaders.getSiteActions("el"), en: builtReaders.getSiteActions("en") },
    phoneDisplay(contact),
    { bookEl: el.ctaBand.book, bookEn: en.ctaBand.book, callEl: el.common.callUs, callEn: en.common.callUs },
    locale,
    englishHome,
  );
  const actionLink = {
    padding: "0.75rem 2rem",
    borderRadius: "9999px",
    fontSize: "0.875rem",
    letterSpacing: "0.05em",
    textDecoration: "none",
  };

  return (
    // `suppressHydrationWarning`: the inline script adds `data-nf-first` to <html> before React hydrates.
    <html lang={locale} className={fontClassNames} suppressHydrationWarning>
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "flex",
          flexDirection: "column",
          background,
          color: foreground,
          fontFamily: BODY_FONT,
        }}
      >
        <title>{tabTitle}</title>
        <style dangerouslySetInnerHTML={{ __html: `${themeCss}${ENGLISH_FIRST_CSS}${PRINT_CSS}` }} />
        {wordmark ? <NotFoundHeader locale={locale} wordmark={wordmark} /> : null}
        <main
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: "1.5rem",
          }}
        >
          {/* 0.6 gave 4.34:1 on white, under AA for 16 px text (AUD-12-a-001); 0.8 is the lines' own fade. */}
          <p style={{ opacity: 0.8, letterSpacing: "0.2em" }}>404</p>
          {/* One block per language, in one flex column: under /en the inline script below sets an attribute and the CSS
              (`order`) puts the English one first. The message is one paragraph per language that has one — omitted
              when the document sets none, so a site with no `site.notFound.body` renders the two title lines only.
              The English block says `lang="en"` for its lines; <html lang> stays Greek. */}
          {/* The page's one heading, for a screen reader and the document outline (WCAG 1.3.1): both titles, the English
              half marked. The two visible titles below are paragraphs, so the markup is the same under /en. */}
          <NotFoundHeading copy={copy} />
          <NotFoundBlocks copy={copy} />
          <script dangerouslySetInnerHTML={{ __html: ROOT_NOT_FOUND_ORDER_SCRIPT }} />
          <NotFoundLinks locale={locale} englishHome={englishHome} contactLinks={contactLinks} homeLink={homeLink} />
          {book || call ? (
            <NotFoundActions book={book} call={call} foreground={foreground} background={background} actionLink={actionLink} />
          ) : null}
        </main>
      </body>
    </html>
  );
}
