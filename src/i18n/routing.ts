import { defineRouting } from "next-intl/routing";

/**
 * The single source of truth for this site's locale set.
 *
 * Deliberately code and not `content.json`. `identity.locales` and
 * `identity.defaultLocale` sat in the schema until 2026-09-05 and were read
 * by nothing, while this file independently hardcoded the same two values —
 * so a client who set `defaultLocale: "en"` got an English wordmark on a page
 * that still redirected to /el. They were removed rather than wired: adding a
 * locale means adding `src/messages/<locale>.json` and translating every key
 * in it, which is a change to the template, not to one client's content. This
 * module is also imported by client components (`@/i18n/navigation`), so it
 * cannot import content.json without shipping the whole catalogue to the
 * browser.
 */
export const routing = defineRouting({
  locales: ["el", "en"],
  defaultLocale: "el",
  // Static export has no middleware to rewrite "/" → "/el" (plan 14 task 5),
  // so every locale is explicitly prefixed; the bare "/" root is a static
  // meta-refresh to "/el" instead (src/app/(root-redirect)/page.tsx).
  localePrefix: "always",
});
