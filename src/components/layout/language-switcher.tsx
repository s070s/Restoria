"use client";

import type { MouseEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { routing } from "@/i18n/routing";
import { Link, usePathname } from "@/i18n/navigation";
import { cx } from "@/lib/class-names";
import { META_TEXT } from "@/lib/site-chrome";
import type { Locale } from "@/lib/types";

interface LanguageSwitcherProps {
  /**
   * What clicking the other locale does. Default: follow the link to the same
   * page under the other locale. The live preview overrides it — its iframe
   * URL is always /admin/preview, so following the link would leave the
   * preview; it tells the editor to flip its own locale instead
   * (`PREVIEW_LOCALE`, admin/preview/protocol.ts).
   */
  onSwitch?: (locale: Locale) => void;
  /** 44 px targets for the mobile sheet; off = 32 px targets for the desktop header (audit I53). */
  touch?: boolean;
  /** With `touch`: 44 px tall but only as wide as the letters, for a header row that must fit at 320 px. */
  narrow?: boolean;
  /**
   * The languages to offer (`siteLocales()`); default: every locale. A site built in one language has nothing to
   * switch to, so the switch draws nothing.
   */
  locales?: readonly Locale[];
  /** The locale-stripped path the links point at. Defaults to the router's
   *  `usePathname()`; the header passes the page being shown, which in the live
   *  preview is not the frame's own URL. */
  pathname?: string;
}

/** What each locale is called on the switch, in its own language. */
const LOCALE_LABELS: Record<Locale, string> = { el: "ΕΛ", en: "EN" };
/** What each locale is called when it is read out, in its own language (the link also carries that `lang`). */
const LOCALE_NAMES: Record<Locale, string> = { el: "Ελληνικά", en: "English" };
const TOUCH_TARGET = "inline-flex min-h-11 min-w-11 items-center justify-center";
const DESKTOP_TARGET = "inline-flex min-h-8 min-w-8 items-center justify-center";
// 32 px box, 44 px hit area: an invisible overlay (UXF-36, R-157) so the header keeps its look and height. On the link
// only: the current language is plain text and needs no hit area.
const DESKTOP_HIT_AREA = "relative after:absolute after:-inset-1.5 after:content-['']";
// 24 px wide, 44 px tall: the phone row has no room beside it for a wider overlay (the phone icon is 2-4 px away), and
// 24 x 44 meets the WCAG 2.2 AA minimum (2.5.8).
const NARROW_TOUCH_TARGET = "inline-flex min-h-11 min-w-6 items-center justify-center";

/** `href` with the page's `#hash` on it (a link to the same page in the other language lands on the same part), never two. */
export function hrefWithHash(href: string, hash: string): string {
  if (!hash) return href;
  return `${href.split("#")[0]}${hash}`;
}

/** A click on a language link: the preview flips the editor's locale; the site keeps the page's #hash. */
function handleSwitchClick(event: MouseEvent<HTMLAnchorElement>, candidate: Locale, onSwitch?: (locale: Locale) => void) {
  if (onSwitch) {
    // The preview: the editor flips its own locale; the frame must not navigate.
    event.preventDefault();
    onSwitch(candidate);
    return;
  }
  // The link is built before the visitor scrolls anywhere, so the page's #hash is added when it is used.
  const hash = window.location.hash;
  if (!hash) return;
  const link = event.currentTarget;
  link.href = hrefWithHash(link.href, hash);
  const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
  if (opensElsewhere) return;
  // A plain click: load the other language's page whole, with the hash, instead of the router's hash-less push.
  event.preventDefault();
  window.location.assign(link.href);
}

interface FooterLanguageLinkProps {
  className: string;
  onSwitch?: (locale: Locale) => void;
  locales?: readonly Locale[];
  pathname?: string;
}

/**
 * The footer's way to the same page in the other language (UXF2-B6-C, B6-08): a plain text link, «English» on a Greek
 * page and «Ελληνικά» on an English one, visible at every width (the header switch is hidden on phones). One link per
 * other language; none for a site built in one language.
 */
export function FooterLanguageLink({ className, onSwitch, locales = routing.locales, pathname }: FooterLanguageLinkProps) {
  const locale = useLocale();
  const routerPathname = usePathname();
  const path = pathname ?? routerPathname;
  const others = locales.filter((candidate) => candidate !== locale);

  return others.map((candidate) => (
    <Link
      key={candidate}
      href={path}
      prefetch={false}
      locale={candidate}
      lang={candidate}
      hrefLang={candidate}
      className={className}
      onClick={(event) => handleSwitchClick(event, candidate, onSwitch)}
    >
      {LOCALE_NAMES[candidate]}
    </Link>
  ));
}

/**
 * ΕΛ / EN switch that stays on the same page (audit I36). The other locale is a
 * real link — `<a href="/en/…" hreflang="en" lang="en">`, crawlable and usable
 * without JavaScript; next-intl's `Link` writes `hreflang` itself when its
 * `locale` differs from the current one. The current locale is plain text
 * marked `aria-current`.
 */
export function LanguageSwitcher({ onSwitch, touch = false, narrow = false, pathname, locales = routing.locales }: LanguageSwitcherProps) {
  const locale = useLocale();
  const t = useTranslations("nav");
  const routerPathname = usePathname();
  const path = pathname ?? routerPathname;
  const touchTarget = narrow ? NARROW_TOUCH_TARGET : TOUCH_TARGET;
  const target = touch ? touchTarget : DESKTOP_TARGET;

  const handleClick = (event: MouseEvent<HTMLAnchorElement>, candidate: Locale) => handleSwitchClick(event, candidate, onSwitch);

  if (locales.length < 2) return null;

  return (
    <div
      className={cx("flex items-center gap-1 font-medium tracking-widest whitespace-nowrap", META_TEXT)}
      role="group"
      aria-label={t("language")}
    >
      {locales.map((candidate, index) => (
        <span key={candidate} className="flex items-center gap-1">
          {index > 0 && (
            <span aria-hidden className="text-muted-foreground/50">
              /
            </span>
          )}
          {candidate === locale ? (
            <span lang={candidate} aria-current="true" className={cx("text-gold", target)}>
              {LOCALE_LABELS[candidate]}
            </span>
          ) : (
            <Link
              href={path}
              // On every page and seldom used: the other language's data is not fetched up front (plan 45, C7).
              prefetch={false}
              locale={candidate}
              lang={candidate}
              onClick={(event) => handleClick(event, candidate)}
              className={cx("text-muted-foreground transition-colors hover:text-foreground", target, !touch && DESKTOP_HIT_AREA)}
            >
              {/* The name starts with the visible text (WCAG 2.5.3): «EN English». */}
              {LOCALE_LABELS[candidate]}
              <span className="sr-only"> {LOCALE_NAMES[candidate]}</span>
            </Link>
          )}
        </span>
      ))}
    </div>
  );
}
