/**
 * A legal page's link in the footer's bottom row. A file of its own (re-exported by `frame-recipes.ts`) so
 * `cookie-settings-link.tsx`, a client component on every page of a site with analytics, needs none of
 * `frame-recipes.ts`'s `cn` calls: that file pulls `tailwind-merge` in with them (plan 42 audit item 7).
 */
export const FOOTER_LEGAL_PAGE_CLASS = "inline-flex min-h-11 items-center whitespace-nowrap transition-colors hover:text-gold md:min-h-6";
