import { routing } from "@/i18n/routing";

/**
 * Whether a site path already starts with a locale (`/el`, `/el/contact`, `/en?x=1`, `/en#map`). Such a path is
 * used as it is; any other site path (`/contact`) still needs the locale prefix the static export requires
 * (`localePrefix: "always"`, no middleware), which next-intl's `Link` adds.
 */
export function hasLocalePrefix(path: string): boolean {
  return routing.locales.some((locale) => {
    const prefix = `/${locale}`;
    if (!path.startsWith(prefix)) return false;
    const next = path.charAt(prefix.length);
    return next === "" || next === "/" || next === "?" || next === "#";
  });
}
