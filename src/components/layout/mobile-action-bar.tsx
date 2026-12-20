"use client";

import { CalendarDays, MapPin, Phone, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ActionLink } from "@/components/shared/action-link";
import { TAILWIND_BREAKPOINTS } from "@/lib/layout-breakpoints";
import type { MobileBarItem, MobileBarItemKind } from "@/lib/site-actions";

interface MobileActionBarProps {
  /** `readers.getMobileBar(locale)`: never empty here — `SiteShell` renders no bar for `[]`. */
  items: readonly MobileBarItem[];
  /** The phone menu is the bottom tab bar (`site.header.mobileMenu: "tabs"`): this bar sits right above it. */
  aboveTabBar?: boolean;
}

/** Elements the bar must never cover: a form in the page and every inline Cal.com calendar (`CalBookingSlot`). */
export const BAR_HIDING_TARGETS = "main form, #cal-booking-inline, [data-cal-booking]";

/**
 * Below `md` only (Tailwind's `md` is 48rem): keyboard focus scrolls a link or field clear of the
 * fixed bar instead of under it (WCAG 2.4.11). Emitted only while the bar renders.
 */
export const BAR_SCROLL_PADDING_CSS = `@media (width < ${TAILWIND_BREAKPOINTS.md.rem}rem){html{scroll-padding-bottom:calc(3.5rem + env(safe-area-inset-bottom))}}`;

/** The same rule with the tab bar under this bar: both bars' heights, the safe area once. */
const BAR_ABOVE_TABS_SCROLL_PADDING_CSS = `@media (width < ${TAILWIND_BREAKPOINTS.md.rem}rem){html{scroll-padding-bottom:calc(7rem + env(safe-area-inset-bottom))}}`;

/** The bar at the bottom edge, above the safe area, with its spacer (the classes it always had). */
const BAR_AT_BOTTOM = {
  spacer: "h-[calc(3.5rem+env(safe-area-inset-bottom))] md:hidden",
  bar: "fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden",
};
/** The bar right above the tab bar, whose own spacer and padding already take the safe area. */
const BAR_ABOVE_TABS = {
  spacer: "h-14 md:hidden",
  bar: "fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 grid auto-cols-fr grid-flow-col border-t border-border bg-background md:hidden",
};

const ICONS: Record<MobileBarItemKind, LucideIcon> = {
  call: Phone,
  book: CalendarDays,
  directions: MapPin,
};

/**
 * True while any watched element is on screen. Reads the observer's latest entries into the
 * set of on-screen elements, so the answer covers every target, not only the ones that changed.
 */
export function updateOnScreen(onScreen: Set<Element>, entries: readonly { target: Element; isIntersecting: boolean }[]): boolean {
  for (const entry of entries) {
    if (entry.isIntersecting) onScreen.add(entry.target);
    else onScreen.delete(entry.target);
  }
  return onScreen.size > 0;
}

/** The widths the bar shows at (below Tailwind's `md`, as in `BAR_SCROLL_PADDING_CSS`). */
const PHONE_WIDTH_QUERY = `(width < ${TAILWIND_BREAKPOINTS.md.rem}rem)`;

/**
 * Watches the forms and the booking calendar until the returned stop function runs. Pages change
 * under the bar (client navigation, the editor's canvas), so new targets are picked up as they
 * appear, at most once per frame however many nodes a change adds.
 */
function watchCoveredContent(onChange: (onScreen: boolean) => void): () => void {
  const visibleTargets = new Set<Element>();
  const watchedTargets = new Set<Element>();
  const intersection = new IntersectionObserver((entries) => {
    onChange(updateOnScreen(visibleTargets, entries));
  });

  const watchTargets = () => {
    for (const target of document.querySelectorAll(BAR_HIDING_TARGETS)) {
      if (watchedTargets.has(target)) continue;
      watchedTargets.add(target);
      intersection.observe(target);
    }
  };
  let frame = 0;
  const pageChanges = new MutationObserver(() => {
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      watchTargets();
    });
  });
  watchTargets();
  pageChanges.observe(document.body, { childList: true, subtree: true });

  return () => {
    window.cancelAnimationFrame(frame);
    pageChanges.disconnect();
    intersection.disconnect();
  };
}

/**
 * Whether a form or the booking calendar is on screen. Watched only at phone width: wider, the bar
 * is `md:hidden` anyway, so nothing needs watching until the window narrows.
 */
function useCoveredContentOnScreen(): boolean {
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const phoneWidth = window.matchMedia(PHONE_WIDTH_QUERY);
    let stopWatching: (() => void) | null = null;

    const followWidth = () => {
      stopWatching?.();
      stopWatching = null;
      if (!phoneWidth.matches) {
        setOnScreen(false);
        return;
      }
      stopWatching = watchCoveredContent(setOnScreen);
    };
    followWidth();
    phoneWidth.addEventListener("change", followWidth);

    return () => {
      phoneWidth.removeEventListener("change", followWidth);
      stopWatching?.();
    };
  }, []);

  return onScreen;
}

/**
 * The phone-width quick actions (plan 34 §5.3): call, book and directions pinned to the bottom of
 * the screen. The spacer comes first, after the footer, so the end of the page stays reachable.
 * Hidden (the `hidden` attribute) while a form or the booking calendar is on screen.
 */
export function MobileActionBar({ items, aboveTabBar = false }: MobileActionBarProps) {
  const t = useTranslations("mobileBar");
  const hidden = useCoveredContentOnScreen();
  // Icon on top, one short centred line under it (Owner 2026-12-01): a longer typed text is cut with "…", never wrapped,
  // so every button keeps the same height and its icon in line with the others.
  const buttonClass = "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 text-xs font-medium text-foreground";
  const labelClass = "max-w-full truncate text-center leading-tight";
  const place = aboveTabBar ? BAR_ABOVE_TABS : BAR_AT_BOTTOM;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: aboveTabBar ? BAR_ABOVE_TABS_SCROLL_PADDING_CSS : BAR_SCROLL_PADDING_CSS }} />
      <div aria-hidden="true" className={place.spacer} />
      <nav aria-label={t("label")} hidden={hidden} className={place.bar}>
        {items.map((item) => {
          const Icon = ICONS[item.kind];
          // Only the book button can carry its own text (the header button's label).
          const label = item.label ?? t(item.kind);
          const content = (
            <>
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className={labelClass}>{label}</span>
            </>
          );
          return (
            <ActionLink key={item.kind} href={item.href} external={item.external} className={buttonClass}>
              {content}
            </ActionLink>
          );
        })}
      </nav>
    </>
  );
}
