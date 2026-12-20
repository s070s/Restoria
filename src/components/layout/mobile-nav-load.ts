/** The phone menu's sheets (`mobile-nav.tsx`), once the file has been fetched. */
export type MobileNavModule = typeof import("./mobile-nav");

let mobileNavLoad: Promise<MobileNavModule> | null = null;

/**
 * Fetches the phone menu's sheets on the first tap, never with the page (plan 36 PERF §5.3): the dialog code
 * (~30 KB) left every page's first load, and a desktop visitor never downloads it. A plain `import()`, as
 * `photo-gallery-lightbox.tsx` loads its viewer. One download per page, shared by every caller (the hamburger and
 * the tab bar); a failed one (offline) is forgotten, so the next tap tries again.
 */
export function loadMobileNav(): Promise<MobileNavModule> {
  mobileNavLoad ??= import("./mobile-nav").catch((error: unknown) => {
    mobileNavLoad = null;
    throw error;
  });
  return mobileNavLoad;
}

/** Starts the download early, when a finger or the pointer reaches a menu button or it takes the keyboard focus. */
export function prefetchMobileNav() {
  loadMobileNav().catch(() => {});
}
