import { routing } from "@/i18n/routing";

/**
 * A typed link as the locale-aware `Link` (`@/i18n/navigation`) needs it (audit 38 BUILD-02/03). Every page of
 * the site lives under `/el/…` or `/en/…`, and `Link` adds the reader's language itself, so a site path is
 * written without one: `/contact` → `/el/contact` on a Greek page and `/en/contact` on an English one.
 *
 * - A site path (one leading `/`) loses a language the owner typed in front (`/el/contact`, `/en`), which
 *   `Link` would otherwise add a second time (`/el/el/contact`, a 404).
 * - Anything else — `https://…`, `mailto:`, `tel:`, `#anchor`, a `//host` link — comes back unchanged.
 *
 * Only a whole first segment counts: `/elevator` and `/english-menu` are pages, not languages.
 */
export function localizedHref(href: string): string {
  if (!isSitePath(href)) return href;
  for (const locale of routing.locales) {
    const prefix = `/${locale}`;
    if (href === prefix) return "/";
    const rest = href.slice(prefix.length);
    if (href.startsWith(prefix) && /^[/?#]/.test(rest)) return rest.startsWith("/") ? rest : `/${rest}`;
  }
  return href;
}

/**
 * The header button as the locale-aware `Link` needs it: its site path without a typed language (`/el/contact` →
 * `/contact`, RS-AUDIT-COMPONENTS ENGINE-02). The resolver `headerCta` (`nav.ts`) stays import-free, so the
 * callers that hand the button to a `Link` (the shell, the service pages) apply this. `null` stays `null`.
 */
export function localizedCta<T extends { href: string }>(cta: T | null): T | null {
  return cta ? { ...cta, href: localizedHref(cta.href) } : null;
}

/** A path on this site: one leading `/`, not the `//host` (or `/\host`) form a browser reads as another site. */
export function isSitePath(href: string): boolean {
  return href.startsWith("/") && href[1] !== "/" && href[1] !== "\\";
}
