/**
 * «Ύφος ιστότοπου» (RS-UI-STYLE): one choice per site that sets the looks of the first screen, the menu bar and the
 * sections together. The stored keyword (`theme.siteStyle`) is a record for the editor only: no renderer reads it, the
 * looks themselves are the sections' and the header's own props. Pure, no React.
 */
import { HERO_COLOR_FILL_PROP, HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT } from "@/lib/doctor-hero";
import type { Content } from "@/lib/schema";
import { GRAIN_PROP } from "@/lib/tone";

/** `classic` is today's look and the meaning of an absent key. */
export const SITE_STYLES = ["classic", "strong", "soft", "photo"] as const;
export type SiteStyle = (typeof SITE_STYLES)[number];
/** The keywords a document may store: `classic` is stored as no key. */
export const STORED_SITE_STYLES = ["strong", "soft", "photo"] as const satisfies readonly SiteStyle[];

export const SITE_STYLE_LABELS: Record<SiteStyle, string> = {
  classic: "Κλασικό",
  strong: "Έντονο χρώμα",
  soft: "Απαλή απόχρωση",
  photo: "Φωτογραφία",
};

/** A stored keyword as it is; anything else is `classic`. */
export function resolveSiteStyle(value: unknown): SiteStyle {
  return STORED_SITE_STYLES.find((style) => style === value) ?? "classic";
}

/** Section type -> the look props a style sets on every section of that type. */
type StyleLines = Readonly<Record<string, Readonly<Record<string, unknown>>>>;
interface StyleEntry {
  sections: StyleLines;
  header: { overHero?: true };
}

/**
 * THE one table of the styles: one line per section type per style, so a new look joins a style by one line. A line names
 * only a section's look props, never a text, a photo, a color of the palette or a font. `classic` has no line: it takes
 * away what the others set. A new look joins the style whose picture of the Owner its task names; a look that names none
 * is in no style.
 */
export const SITE_STYLE_TABLE: Record<Exclude<SiteStyle, "classic">, StyleEntry> = {
  strong: {
    sections: {
      // The Owner's Baba picture: one strong color field with the rating card on the photo and the fabric grain.
      "doctor-hero": { layout: HERO_COLOR_LAYOUT, [HERO_COLOR_FILL_PROP]: "strong", photoCard: "rating", [GRAIN_PROP]: true },
    },
    header: { overHero: true },
  },
  soft: {
    sections: {
      // The Owner's Oura picture: the same field in a soft tint of the site's color.
      "doctor-hero": { layout: HERO_COLOR_LAYOUT, [HERO_COLOR_FILL_PROP]: "tint" },
    },
    header: { overHero: true },
  },
  photo: {
    sections: {
      // The Owner's Biograph picture: the photo fills the first screen, the text low on the left.
      "doctor-hero": { layout: HERO_PHOTO_LAYOUT },
    },
    header: { overHero: true },
  },
};

type Props = Record<string, unknown>;

/** Whether some style sets exactly this value on this prop of a section of `type`. */
function setBySomeStyle(type: string, prop: string, value: unknown): boolean {
  return Object.values(SITE_STYLE_TABLE).some((entry) => entry.sections[type]?.[prop] === value);
}

/**
 * The props of a section of `type` under `style`: every value another style put there goes (a look chosen by hand, which
 * no style sets, stays), then the style's own line is written. A kept key keeps its place, so applying a style twice
 * changes nothing.
 */
function styledProps(type: string, props: Props, style: SiteStyle): Props {
  const line: Readonly<Props> = style === "classic" ? {} : (SITE_STYLE_TABLE[style].sections[type] ?? {});
  const kept = Object.entries(props).filter(([prop, value]) => Object.hasOwn(line, prop) || !setBySomeStyle(type, prop, value));
  return { ...Object.fromEntries(kept), ...line };
}

/** Restyles one stored section in place (its `props` bag); answers whether its props changed. */
function restyle(section: { props: Props | null }, type: string | undefined, style: SiteStyle): boolean {
  if (type === undefined || section.props === null) return false;
  const next = styledProps(type, section.props, style);
  if (JSON.stringify(next) === JSON.stringify(section.props)) return false;
  section.props = next;
  return true;
}

/**
 * `content` with the looks of `style` on every section and on the menu bar, and the number of sections that changed. A
 * section placed from a shared block as «synced» follows its block, which is restyled itself; a copy with its own props is
 * restyled as its block's type. The given document is not changed.
 */
export function applySiteStyle(content: Content, style: SiteStyle): { content: Content; changed: number } {
  const next = structuredClone(content);
  let changed = 0;
  const count = (didChange: boolean) => {
    if (didChange) changed += 1;
  };
  for (const block of Object.values(next.blocks)) count(restyle(block, block.type, style));
  for (const entry of [...next.pages.flatMap((page) => page.sections), ...next.unassigned]) {
    if (!("$ref" in entry)) count(restyle(entry, entry.type, style));
    else if (entry.mode === "copy") count(restyle(entry, next.blocks[entry.$ref]?.type, style));
  }
  delete next.site.header.overHero;
  if (style === "classic") delete next.theme.siteStyle;
  else {
    Object.assign(next.site.header, SITE_STYLE_TABLE[style].header);
    next.theme.siteStyle = style;
  }
  return { content: next, changed };
}
