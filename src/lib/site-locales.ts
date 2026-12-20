import { routing } from "@/i18n/routing";
import type { Locale } from "@/lib/types";

/**
 * The languages a site is built in (plan 39 A3). The default language is always built; the others only while
 * their switch is on — today that is English, `identity.englishEnabled`. A site that is not translated turns
 * it off, so it has no `/en` pages, no `en` hreflang or sitemap entries and no language switch.
 *
 * Pure, so the build scripts, the page metadata and the editor's preview all ask the same question.
 */
export function siteLocales(englishEnabled: boolean): readonly Locale[] {
  const all = routing.locales as readonly Locale[];
  return all.filter((locale) => locale === routing.defaultLocale || englishEnabled);
}
