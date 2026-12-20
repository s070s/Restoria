"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useSyncExternalStore } from "react";
import { NewTabNotice } from "@/components/shared/new-tab-notice";
import { Link } from "@/i18n/navigation";
import {
  type AnnouncementTone,
  announcementDismissKey,
  dismissAnnouncement,
  hasExpired,
  hasStarted,
  isAnnouncementDismissed,
} from "@/lib/announcement";

interface AnnouncementBarProps {
  message: string;
  link: string | null;
  showUntil: string | null;
  /** The bar's look; omitted = "info", the bar the site always drew. */
  tone?: AnnouncementTone;
  /** The day the bar starts showing (`hasStarted`); omitted or null = already. */
  showFrom?: string | null;
  /**
   * Show the bar even if this visitor dismissed it, `showFrom` has not come yet or `showUntil` has
   * passed. The live preview sets it: it is same-origin with the public
   * site, so the operator's own earlier dismissal would otherwise hide the
   * very announcement they are editing.
   */
  forceVisible?: boolean;
}

/** The bar's classes per tone: "info" is exactly the bar the site always drew; "warning" is light amber (7:1 contrast). */
export const ANNOUNCEMENT_TONE_CLASSES: Record<AnnouncementTone, string> = {
  info: "flex items-center justify-center gap-3 bg-gold px-4 py-2 text-center text-xs font-medium tracking-wide text-primary-foreground",
  warning: "flex items-center justify-center gap-3 bg-[#fff4e0] px-4 py-2 text-center text-xs font-medium tracking-wide text-[#7a4d00]",
};

/**
 * Whether a visitor's browser hides the bar: dismissed, not started yet, or expired.
 * Read with the visitor's own clock: this is a static export, so the build's clock stopped when the
 * site was generated.
 */
export function isAnnouncementHidden(dismissed: boolean, showFrom: string | null, showUntil: string | null, now: number): boolean {
  if (dismissed) return true;
  if (!hasStarted(showFrom, now)) return true;
  return hasExpired(showUntil, now);
}

/**
 * The owner types `announcement.link` by hand and the schema accepts any
 * string, so it may be an internal path ("/contact") or an absolute URL to
 * somewhere else. Anything carrying a URI scheme or a protocol-relative
 * prefix leaves the site and must not go through next-intl's `Link`, which
 * exists to locale-prefix internal paths.
 */
const LEAVES_SITE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
/** …and of those, the ones a browser opens as a page get their own tab. */
const OPENS_A_PAGE = /^(?:https?:)?\/\//i;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Owner-managed announcement strip rendered inside the fixed header.
 *
 * Hidden for three independent reasons: the visitor dismissed it (remembered in
 * `localStorage` per announcement text, so a new tab or visit keeps it closed),
 * `showFrom` has not come yet, or `showUntil` has passed.
 *
 * The bar is part of the static HTML (UXF-36, R-091), so it does not push the page
 * down after hydration. The server snapshot is "shown", except while `showFrom` or
 * `showUntil` is set: a date can only be judged by the visitor's clock (nothing
 * rebuilds the site, so an end date would go stale in the HTML), so that bar still
 * appears after hydration. A visitor who dismissed it earlier sees it for a moment
 * before the browser hides it: the same one layout shift a visitor had before for
 * every page view, now only for the few who closed it.
 */
export function AnnouncementBar({
  message,
  link,
  showUntil,
  tone = "info",
  showFrom = null,
  forceVisible = false,
}: AnnouncementBarProps) {
  const t = useTranslations("common");
  // One store for every reason the bar can be absent. The server snapshot never reads the clock: a bar with a start
  // or an end date is "hidden" until the browser has judged it; any other bar is "shown" in the HTML.
  const dismissedOrExpired = useSyncExternalStore(
    subscribe,
    () =>
      // The authoritative start and expiry checks. `getAnnouncement` runs the
      // expiry rule too, but at build time — and this is a static export, so
      // that clock stopped the moment the site was generated. Evaluated here it
      // is the visitor's own, which is what "self-expiring" has to mean for a
      // site nobody rebuilds.
      // `readStorage` never throws: with site data blocked the bar counts as not dismissed (audit E-1).
      isAnnouncementHidden(isAnnouncementDismissed(message), showFrom, showUntil, Date.now()),
    // A start OR an end date: nothing rebuilds the site after handover, so a bar whose end date is still ahead at
    // build time would stay in the static HTML for ever (stale text for visitors without scripts and for crawlers).
    () => Boolean(showFrom) || Boolean(showUntil),
  );
  // The hook runs unconditionally (rules of hooks); `forceVisible` only
  // decides whether its answer is honoured.
  const hidden = !forceVisible && dismissedOrExpired;

  const dismiss = useCallback(() => {
    dismissAnnouncement(message);
    // A write does not fire "storage" in the tab that made it.
    window.dispatchEvent(new StorageEvent("storage", { key: announcementDismissKey(message) }));
  }, [message]);

  if (hidden) return null;

  const content = !link ? (
    message
  ) : LEAVES_SITE.test(link) ? (
    <a
      href={link}
      className="underline underline-offset-2"
      {...(OPENS_A_PAGE.test(link)
        ? { target: "_blank", rel: "noopener noreferrer" }
        : {})}
    >
      {message}
      {OPENS_A_PAGE.test(link) ? <NewTabNotice notice={t("opensInNewTab")} /> : null}
    </a>
  ) : (
    // Internal path, e.g. /contact. The `as any` that used to sit here was
    // dead weight: this project declares no typed `pathnames` in
    // `i18n/routing.ts`, so `Link`'s href already accepts a plain string.
    <Link href={link} className="underline underline-offset-2">
      {message}
    </Link>
  );

  return (
    <div className={ANNOUNCEMENT_TONE_CLASSES[tone]}>
      <span>{content}</span>
      <button
        type="button"
        aria-label={t("closeAnnouncement")}
        onClick={dismiss}
        // A 44 px hit area around the 14 px icon; the negative margins give the extra area back, so the bar keeps its height and the icon its place.
        className="-mx-[15px] -my-3.5 flex size-11 shrink-0 items-center justify-center opacity-70 transition-opacity hover:opacity-100"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
