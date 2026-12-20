import type { LogoStripEntry, LogoStripLayout } from "@/lib/logo-strip";
import { headingText } from "@/lib/section-heading-text";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  LOGO_STRIP_INNER_CLASS,
  LOGO_STRIP_ITEM_CLASS,
  LOGO_STRIP_LIST_CLASS,
  LOGO_STRIP_LIST_LINK_CLASS,
  LOGO_STRIP_LIST_LOGO_CLASS,
  LOGO_STRIP_LOGO_SIZES,
  LOGO_STRIP_ROW_CLASS,
  LOGO_STRIP_ROW_LINK_CLASS,
  LOGO_STRIP_ROW_LOGO_CLASS,
  LOGO_STRIP_ROW_NAME_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText } from "./inline-parts";
import { sectionHeadingBox, type RecipeMap } from "./shared";

/*
 * `logo-strip` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the heading over the logos of the
 * societies, hospitals or insurers the practice belongs to — a centred row of logos, or a list of names with small
 * logos — each optionally linked to that body's site. Drawn by the part renderer byte for byte like the section's
 * old markup (`parts-equivalence.test.ts` proves it).
 */

/** What the section reads: its entries (`logoStripEntries`), its props and its `logoStrip.*` messages. */
interface LogoStripInput {
  entries: readonly LogoStripEntry[];
  layout: LogoStripLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  messages: { kicker: string; title: string };
}

/** An entry's logo: named by the entry in the row; decorative in the list, whose name stands next to it. */
function logoPart(id: string, entry: LogoStripEntry, isList: boolean, recipes: RecipeMap): Part {
  recipes[id] = { className: isList ? LOGO_STRIP_LIST_LOGO_CLASS : LOGO_STRIP_ROW_LOGO_CLASS, sizes: LOGO_STRIP_LOGO_SIZES };
  const src = entry.src ?? "";
  const props = isList ? { src, decorative: true } : { src, alt: entry.name };
  return { id, kind: "image", props };
}

/** One entry: the row draws its logo, else its bold name; the list its small logo and its name. */
function entryParts(id: string, entry: LogoStripEntry, isList: boolean, recipes: RecipeMap): Part[] {
  if (!isList) {
    const shown = entry.url ? logoPart(`${id}-logo`, entry, false, recipes) : taggedText(`${id}-name`, entry.name, LOGO_STRIP_ROW_NAME_CLASS, recipes, "span");
    return [shown];
  }
  const parts: Part[] = [];
  if (entry.url) parts.push(logoPart(`${id}-logo`, entry, true, recipes));
  if (entry.name) parts.push(taggedText(`${id}-name`, entry.name, "", recipes, "span"));
  return parts;
}

/** One list item: the entry inside its link (another site in a new tab), or inside a plain box without one. */
function entryItem(id: string, entry: LogoStripEntry, isList: boolean, recipes: RecipeMap): Part {
  const linkClass = isList ? LOGO_STRIP_LIST_LINK_CLASS : LOGO_STRIP_ROW_LINK_CLASS;
  const link = linkedBox(`${id}-link`, entry.href, entry.external, linkClass, entryParts(id, entry, isList, recipes), recipes);
  return taggedBox(id, "li", LOGO_STRIP_ITEM_CLASS, [link], recipes);
}

/** The strip as a part tree, or null when it has no entry (the section then draws nothing). */
export function logoStripPreset({ entries, layout, tone, kicker, title, messages }: LogoStripInput): PresetTree | null {
  if (entries.length === 0) return null;
  const isList = layout === "list";
  const recipes: RecipeMap = { "logo-strip": toneClass(tone), "logo-strip-inner": LOGO_STRIP_INNER_CLASS };
  const items = entries.map((entry, index) => entryItem(`logo-strip-${index}`, entry, isList, recipes));
  const inner: Part[] = [
    sectionHeadingBox("logo-strip-heading", headingText(kicker, title, messages), recipes),
    taggedBox("logo-strip-list", "ul", isList ? LOGO_STRIP_LIST_CLASS : LOGO_STRIP_ROW_CLASS, items, recipes),
  ];
  return { tree: { id: "logo-strip", kind: "box", children: [{ id: "logo-strip-inner", kind: "box", children: inner }] }, recipes };
}
