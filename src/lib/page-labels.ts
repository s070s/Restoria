import { ui } from "./ui-text";

/**
 * What `/admin` calls a page in its page tabs: the owner sees «Αρχική»,
 * «Σχετικά», «Επικοινωνία» rather than the slugs `/home`, `/about`, `/contact`.
 *
 * A page's own name wins when the document has one — spec §1.5 adds
 * `pages[].nav.label` (`{ el, en }`), the text the site's navbar shows — and
 * `content.json` has no such field yet, so `nav` is optional here and the
 * Greek names of the slugs the engine itself defines (`ROUTE_PATH` in
 * `src/lib/seo.ts`, plus the doctor vertical's `services`) stand in. A slug
 * nobody has named falls back to its path, so a new page still gets a tab.
 */
const FIXED_SLUG_LABELS_EL = new Map<string, string>(
  Object.entries({
    home: "Αρχική",
    about: "Σχετικά",
    contact: "Επικοινωνία",
    gallery: "Φωτογραφίες",
    privacy: "Απόρρητο",
    terms: "Όροι",
    cookies: "Cookies",
    services: "Υπηρεσίες",
  }),
);

type LabelledPage = { slug: string; nav?: { label?: { el?: string } } | null; navLeft?: { label?: { el?: string } } };

/**
 * The Greek tab text for a page, always Greek: its `nav.label.el` when non-blank, else the one it had in the menu
 * (`navLeft`, while it is switched out), else the slug's fixed name,
 * else `/<slug>`. For text that is stored in the content; what the editor shows is `pageLabel`. (A `Map`, not an
 * object lookup: a slug like `constructor` must not find an inherited property.)
 */
export function pageLabelGreek(page: LabelledPage): string {
  const own = page.nav?.label?.el?.trim() || page.navLeft?.label?.el?.trim();
  if (own) return own;
  return FIXED_SLUG_LABELS_EL.get(page.slug) ?? `/${page.slug}`;
}

/** The page's tab text in the editor's language: the owner's own name is shown as written, a fixed name is translated. */
export function pageLabel(page: LabelledPage): string {
  const own = page.nav?.label?.el?.trim() || page.navLeft?.label?.el?.trim();
  if (own) return own;
  const fixed = FIXED_SLUG_LABELS_EL.get(page.slug);
  return fixed === undefined ? `/${page.slug}` : ui(fixed);
}
