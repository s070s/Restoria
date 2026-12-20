/** The phone cookie banner's place and look: just above the tab bar's 3.5rem, as it always was. */
export const BANNER_CLASS =
  "fixed inset-x-4 bottom-20 z-50 mx-auto max-w-2xl rounded-lg border border-border bg-surface p-5 shadow-lg md:inset-x-auto md:bottom-24 md:left-6 md:max-w-md";

/**
 * The same banner with the tab bar and the quick-action bar both on (RS-AUDIT-COMPONENTS ENGINE-15): the two bars
 * together reach 7rem (plus the safe area) above the bottom edge, so the banner sits 1rem above them on a phone.
 * From `md` up it is the same place as above (the quick-action bar is `md:hidden`). The class is written whole:
 * Tailwind only sees complete class names in the source.
 */
export const BANNER_ABOVE_ACTION_BAR_CLASS =
  "fixed inset-x-4 bottom-[calc(8rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-2xl rounded-lg border border-border bg-surface p-5 shadow-lg md:inset-x-auto md:bottom-24 md:left-6 md:max-w-md";
