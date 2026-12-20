import type { FieldSpec } from "../field-spec";
import { META_DESCRIPTION_MAX, SEO_TITLE_MAX } from "../seo-lengths";

/**
 * «Ρυθμίσεις σελίδας» as field specs (plan 34, DESIGN §2.3/§4.1): the page's own switch, its place in the menu
 * and what search engines and share cards show for it. `FieldsEditor` draws each group with the same widgets
 * as a section's fields (`src/app/admin/page-settings.tsx`), under the path prefix noted on it.
 *
 * No `label` here: these are schema leaves, whose Greek labels live in `editor-labels.el.ts`
 * (`pages.enabled`, `pages.nav.label.el`, `pages.seo.title.el`, …) and are enforced by `lint:editor-labels`;
 * the widgets read them through `fieldMeta(path)`.
 *
 * Two parts of a page's menu entry are not specs, because a spec cannot express them: its order (a required
 * whole number, where the spec's `number` kind is one that may be cleared) and its menu group (the choices are
 * the document's own `site.header.groups`). The panel draws those two with their own widgets.
 */

/** Where a page's link appears (`pages[].nav.area`). */
const PAGE_NAV_AREAS = [
  { value: "header", label: "Μενού κεφαλίδας" },
  { value: "legal", label: "Νομικοί σύνδεσμοι" },
] as const;

export const PAGE_FIELD_SPECS = {
  /** Prefix `pages`. */
  page: [{ name: "enabled", kind: "toggle", default: true }],
  /** Prefix `pages.nav` (drawn while the page is in the menu). */
  nav: [
    { name: "label", kind: "text", localized: true },
    { name: "area", kind: "choice", options: PAGE_NAV_AREAS, default: "header" },
  ],
  /** Prefix `pages.seo`. `ogImage` is the site's one share image: drawn for the home page only (`seoFieldShown`). */
  seo: [
    { name: "title", kind: "text", localized: true, advisoryMax: SEO_TITLE_MAX, titled: true },
    { name: "description", kind: "text", localized: true, multiline: true, advisoryMax: META_DESCRIPTION_MAX },
    { name: "ogImage", kind: "media" },
  ],
} as const satisfies Record<string, readonly FieldSpec[]>;

/** The panel's own name and its groups' headings, as «Ρυθμίσεις σελίδας» shows them (also where the pre-publish
 *  checks say a field is). `page`'s switch sits above the groups, under the panel's name. */
export const PAGE_SETTINGS_NAME = "Ρυθμίσεις σελίδας";
export const PAGE_GROUP_LEGENDS = {
  nav: "Μενού",
  seo: "Google και κοινοποίηση",
} as const;

/** The path prefix each group's fields are labelled under. */
export const PAGE_FIELD_PREFIX: Readonly<Record<keyof typeof PAGE_FIELD_SPECS, string>> = {
  page: "pages",
  nav: "pages.nav",
  seo: "pages.seo",
};
