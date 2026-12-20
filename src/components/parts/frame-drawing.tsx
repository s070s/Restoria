import { Fragment, type ReactNode } from "react";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { PresetTree } from "@/lib/parts/recipes";
import type { BoxPart, DividerPart, Part, TextPart } from "@/lib/parts/schema";
import { renderBox } from "./box-parts";
import { recipeDetailOf, type PartDrawers, type RenderContext } from "./context";
import { drawTree, NO_WORDS } from "./draw-part";
import { renderDivider } from "./plain-parts";
import { renderText } from "./text-parts";

/*
 * The site frame's drawing (plan 43, D7 b): the footer is drawn in the layout, on every page, so it takes only the
 * kinds it draws — boxes, texts, icons and line breaks. None of the sections' client code (carousel, photo viewer,
 * tabs, forms, the fade-in) reaches a page through it, and its icons are the three glyphs the footer hands in, not
 * the parts' whole icon list (which changed how every page's icon code was bundled).
 */

/** A frame's icon: the glyph its component hands in (`Recipe.component`), as the old footer drew it. */
function renderHandedIcon(part: Part, context: RenderContext): ReactNode {
  const glyph = recipeDetailOf(context, part.id)?.component;
  if (glyph === undefined) return null;
  return <Fragment key={part.id}>{glyph}</Fragment>;
}

/** The kinds a frame preset draws (`renderPart` hands each only parts of its own kind, hence the casts). */
const FRAME_PARTS: PartDrawers = {
  box: (part, context, isRoot) => renderBox(part as BoxPart, context, isRoot),
  text: (part, context, _isRoot, titleBefore) => renderText(part as TextPart, context, titleBefore),
  icon: (part, context) => renderHandedIcon(part, context),
  divider: (part, context) => renderDivider(part as DividerPart, context),
};

/** A frame preset (the footer) drawn from its root; its client components and glyphs come handed in. */
export function drawFramePreset(preset: PresetTree, as: "h1" | "h2"): ReactNode {
  return drawTree(preset.tree, as, { data: NO_SITE_DATA, recipes: preset.recipes, words: NO_WORDS, scope: "frame", drawers: FRAME_PARTS });
}
