import type { EditorTab, SiteGroup } from "@/app/admin/editor-context";

/**
 * The places the command search (Ctrl K, plan 62 Phase 5; once «Αναζήτηση…», task 36-3) leads to: a page, a section
 * of any page, a group of «Ρυθμίσεις ιστότοπου», a single setting (audit 38 PAGES-07). `finder-settings.ts` builds the
 * source from the document, `shell/palette-commands.ts` turns it into commands and `matchCommands`
 * (`command-search.ts`) ranks them.
 */

/** Where a result leads. */
export type FinderTarget =
  | { kind: "page"; slug: string; name: string }
  | { kind: "section"; slug: string; key: string }
  | { kind: "site-group"; group: SiteGroup }
  /** One site setting (audit 38 PAGES-07): its group opens and `field` — the field's label path — takes the focus. */
  | { kind: "setting"; group: SiteGroup; field: string }
  /** One setting of a page: the page's own settings open and `field` — the field's label path — takes the focus. */
  | { kind: "page-setting"; slug: string; name: string; field: string }
  | { kind: "tab"; tab: EditorTab };

export interface FinderSource {
  /** Every page, in the document's order, with its name and its sections' names (`sectionName`). */
  pages: readonly { slug: string; name: string; sections: readonly { key: string; name: string }[] }[];
  /** The page being edited: its sections come first. */
  activeSlug: string | null;
  siteGroups: readonly { id: SiteGroup; label: string }[];
  /** Single site settings (a phone, a domain…), each in its group (`finderSettings`). */
  settings?: readonly { path: string; label: string; group: SiteGroup; groupLabel: string }[];
  /** Single settings of the active page (its SEO title…), each named `pageName`'s. */
  pageSettings?: readonly { path: string; label: string; slug: string; pageName: string }[];
  tabs: readonly { id: EditorTab; label: string }[];
}
