import type { PresenceStyle } from "@/lib/media-layouts";
import {
  PRESENCE_EXTERNAL_MARK_CLASS,
  PRESENCE_GLYPH_CLASS,
  PRESENCE_KICKER_CLASS,
  PRESENCE_LINK_CLASS,
  PRESENCE_REVEAL_CLASS,
  PRESENCE_ROW_CLASS,
  PRESENCE_SECTION_CLASS,
  PRESENCE_WRAP_LONG_WORD_CLASS,
  type PresetGlyph,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText, wordsPart } from "./inline-parts";
import type { RecipeMap } from "./shared";

/*
 * `presence-links` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): «Βρείτε μας σε» over one link per
 * profile the practice has (each opens in a new tab), as text, pills, or with the platform's glyph. Drawn by the part
 * renderer byte for byte like the section's old markup (`parts-equivalence.test.ts` proves it).
 */

/** One profile link: its platform key, its safe address (`safeHref`), and its label as shown. */
export interface PresenceLinkInput {
  key: string;
  url: string;
  label: string;
}

/** What the section reads: its links (only the profiles that are set, in the vertical's order) and its props. */
interface PresenceLinksInput {
  links: readonly PresenceLinkInput[];
  /** The kicker as shown (the section's, else the neutral «Βρείτε μας σε»). */
  title: string;
  rhythm: "classic" | "compact";
  style: PresenceStyle;
}

/** A word longer than this is one the browser cannot break by itself (a long name typed with no spaces). */
const LONG_WORD_LENGTH = 24;

/** The parts' own icon that stands in for a preset glyph (the drawn glyph is the recipe's). */
const GLYPH_STAND_IN_ICON = "lucide:arrow-right";

function hasLongWord(text: string): boolean {
  return text.split(/\s+/).some((word) => word.length > LONG_WORD_LENGTH);
}

/** The platform's own glyph where one exists (DoctorAnytime), else the external-link mark. */
function platformGlyph(key: string): PresetGlyph {
  return key === "doctoranytime" ? "doctoranytime" : "external-link";
}

/** A glyph drawn alone (no `<span>` around it): decorative before the name, or the plain mark after it. */
function glyphPart(id: string, glyph: PresetGlyph, className: string, hidden: boolean, recipes: RecipeMap): Part {
  recipes[id] = { className, tag: "fragment", glyph, glyphHidden: hidden };
  return { id, kind: "icon", props: { icon: GLYPH_STAND_IN_ICON } };
}

/** One link: the glyph and the name (`icons`), or the name and the external-link mark. */
function presenceLink(link: PresenceLinkInput, style: PresenceStyle, recipes: RecipeMap): Part {
  const id = `presence-${link.key}`;
  const linkClass = PRESENCE_LINK_CLASS[style];
  const className = hasLongWord(link.label) ? `${linkClass} ${PRESENCE_WRAP_LONG_WORD_CLASS}` : linkClass;
  const name = wordsPart(`${id}-name`, link.label, recipes);
  const parts =
    style === "icons"
      ? [glyphPart(`${id}-glyph`, platformGlyph(link.key), PRESENCE_GLYPH_CLASS, true, recipes), name]
      : [name, glyphPart(`${id}-mark`, "external-link", PRESENCE_EXTERNAL_MARK_CLASS, false, recipes)];
  return linkedBox(id, link.url, true, className, parts, recipes);
}

/** The section as a part tree, or null when no profile is set (it then draws nothing). */
export function presenceLinksPreset({ links, title, rhythm, style }: PresenceLinksInput): PresetTree | null {
  if (links.length === 0) return null;
  // Anything but `compact` is the classic spacing, as before.
  const recipes: RecipeMap = { presence: PRESENCE_SECTION_CLASS[rhythm === "compact" ? "compact" : "classic"] };
  const row = taggedBox("presence-row", "div", PRESENCE_ROW_CLASS, links.map((link) => presenceLink(link, style, recipes)), recipes);
  const reveal = taggedBox("presence-reveal", "reveal", PRESENCE_REVEAL_CLASS, [taggedText("presence-title", title, PRESENCE_KICKER_CLASS, recipes), row], recipes);
  return { tree: { id: "presence", kind: "box", children: [reveal] }, recipes };
}
