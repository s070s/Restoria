/**
 * What a part may bind to (plan 42 phase 2, DESIGN-PHASES-2-5 §2.6): a `list` names one source from a fixed list,
 * and a part inside it binds a value to one whitelisted field of the item — `{ "bind": "name" }`. Single values bind
 * to the site's own facts anywhere — `{ "bind": "site.phone" }`. No expressions, no code: a field outside these
 * lists is refused by the schema (`partsTreeIssues`).
 */

/** Each list source and the item fields its parts may bind to. `own` = the items stored in the list itself. */
export const LIST_SOURCE_FIELDS = {
  own: ["title", "text", "image", "alt", "href", "icon", "label"],
  services: ["name", "description", "photo", "icon", "href", "duration", "group", "body"],
  reviews: ["quote", "author", "source", "rating"],
  credentials: ["title", "year", "institution"],
  cv: ["title", "subtitle", "period"],
  insurance: ["name"],
  expertise: ["name"],
  languages: ["name"],
  hours: ["day", "times", "open", "close", "closed"],
  presence: ["platform", "url", "label", "icon"],
  gallery: ["src", "alt"],
} as const satisfies Record<string, readonly string[]>;

export type ListSource = keyof typeof LIST_SOURCE_FIELDS;
export const LIST_SOURCES = Object.keys(LIST_SOURCE_FIELDS) as ListSource[];

/** The site's facts a part may bind to anywhere, written `site.<field>`. */
export const SITE_FIELDS = ["name", "specialty", "phone", "email", "address", "book", "call", "logo"] as const;
export type SiteField = (typeof SITE_FIELDS)[number];

/** The prefix of a site bind. */
export const SITE_BIND_PREFIX = "site.";

/**
 * Why `field` cannot be bound where it is, or null when it can: a `site.` field anywhere, an item field only inside
 * a list whose source has it (`source` = the nearest list's, or null outside every list).
 */
export function bindProblem(field: string, source: ListSource | null): string | null {
  if (field.startsWith(SITE_BIND_PREFIX)) {
    const siteField = field.slice(SITE_BIND_PREFIX.length);
    if ((SITE_FIELDS as readonly string[]).includes(siteField)) return null;
    return `"${field}" is no site field (one of ${SITE_FIELDS.map((name) => SITE_BIND_PREFIX + name).join(", ")})`;
  }
  if (source === null) return `"${field}" binds to a list item, but the part is in no list`;
  const fields: readonly string[] = LIST_SOURCE_FIELDS[source];
  if (fields.includes(field)) return null;
  return `"${field}" is no field of the list source "${source}" (one of ${fields.join(", ")})`;
}
