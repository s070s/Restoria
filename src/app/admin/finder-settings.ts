import { sectionName } from "@/lib/editor-crumbs";
import { editorLabels } from "@/lib/editor-labels.el";
import { stripLocaleSuffix } from "@/lib/field-labels";
import type { FinderSource } from "@/lib/editor-finder";
import type { Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import type { Locale } from "@/lib/types";
import { EDITOR_TABS, SITE_GROUP_LABELS, type SiteGroup } from "./editor-context";
import { invalidFieldPlace } from "./invalid-field";
import { outlineLabel } from "./outline";
import { pageListNames } from "./page-settings";

/**
 * The places the command search lists (plan 62 Phase 5; once «Αναζήτηση…», task 36-3): pages, sections, groups and
 * the single settings (audit 38 PAGES-07), so a typed «τηλέφωνο» or «SEO» leads to the field itself. Names come from the one label table (`editor-labels.el.ts`), so a field is
 * found by the very words its form shows. Pure, so `npm test` pins it.
 */

type SiteSetting = NonNullable<FinderSource["settings"]>[number];

/** The top parts of the document whose fields sit in the Ιστότοπος tab. */
const SITE_ROOTS: ReadonlySet<string> = new Set(["identity", "contact", "presence", "announcement", "rating", "practice", "site"]);

/** Fields of list rows (opening hours, reviews, services…): a row is not a single setting. */
const LIST_ROW_FIELD = /^(contact\.hours\.|rating\.(sources|featuredReviews|candidates)\.|practice\.(services|cv|credentials)\.|site\.header\.groups|site\.mobileBar\.items)/;

/** The English half of a ΕΛ/EN widget drawn at the Greek path; one result is enough. */
const ENGLISH_SIBLING_FIELD = /^contact\.address\.(street|area|city)En$/;

/** Every single field of the Ιστότοπος tab with a name, in a group the document's vertical shows. */
export function finderSiteSettings(content: Content, locale: Locale, groups: readonly SiteGroup[]): NonNullable<FinderSource["settings"]> {
  const settings: SiteSetting[] = [];
  for (const [path, meta] of Object.entries(editorLabels)) {
    // The English half of a bilingual field has the same place as its Greek half: one result is enough.
    if (path.endsWith(".en") || ENGLISH_SIBLING_FIELD.test(path) || LIST_ROW_FIELD.test(path) || !SITE_ROOTS.has(path.split(".")[0])) continue;
    const target = invalidFieldPlace(content, path.split("."), locale)?.target;
    if (target?.kind !== "site-group" || !groups.includes(target.group)) continue;
    settings.push({ path, label: stripLocaleSuffix(meta.label), group: target.group, groupLabel: SITE_GROUP_LABELS[target.group] });
  }
  return settings;
}

/** The fields of a page's own settings, in the order the panel draws them. */
const PAGE_SETTING_PATHS = [
  "pages.enabled",
  "pages.nav.label.el",
  "pages.nav.area",
  "pages.nav.order",
  "pages.seo.title.el",
  "pages.seo.description.el",
  "pages.seo.ogImage",
] as const;

/** What the home page's settings do not offer: it is always on, always first, never in the footer; the one share image is set there only. */
const HOME_HIDDEN: ReadonlySet<string> = new Set(["pages.enabled", "pages.nav.area", "pages.nav.order"]);

/** The settings of page `slug` (named `pageName`) the finder lists. */
export function finderPageSettings(slug: string, pageName: string): NonNullable<FinderSource["pageSettings"]> {
  const home = slug === "home";
  return PAGE_SETTING_PATHS.filter((path) => (home ? !HOME_HIDDEN.has(path) : path !== "pages.seo.ogImage")).map((path) => ({
    path,
    label: stripLocaleSuffix(editorLabels[path].label),
    slug,
    pageName,
  }));
}

/** The places of `content` the command search lists, named as the editor names them everywhere else. */
export function finderSource(content: Content, activeSlug: string | null, locale: Locale): FinderSource {
  const names = pageListNames(content.pages);
  const activePage = content.pages.find((page) => page.slug === activeSlug);
  const groups = (Object.keys(SITE_GROUP_LABELS) as SiteGroup[]).filter((id) => id !== "practice" || content.vertical === "doctor");
  return {
    pages: content.pages.map((page, index) => ({
      slug: page.slug,
      name: names[index],
      sections: page.sections.map((entry, position) => ({ key: sectionKey(entry), name: sectionName(position, outlineLabel(entry, locale, content.blocks)) })),
    })),
    activeSlug,
    siteGroups: groups.map((id) => ({ id, label: SITE_GROUP_LABELS[id] })),
    settings: finderSiteSettings(content, locale, groups),
    pageSettings: activePage ? finderPageSettings(activePage.slug, names[content.pages.indexOf(activePage)]) : [],
    tabs: EDITOR_TABS.map((tab) => ({ id: tab.id, label: tab.label })),
  };
}
