import type { CSSProperties } from "react";
import { toLegacy } from "@/lib/animation/legacy";
import { elementMotion, movesInside, sectionInherits, type MotionOutput } from "@/lib/animation/resolve";
import type { Animation } from "@/lib/animation/schema";
import type { ComponentKind } from "@/lib/animation/vocabulary";
import type { PartsData } from "@/lib/parts/parts-data";
import type { Part } from "@/lib/parts/schema";
import type { RenderContext } from "./context";

/*
 * What a drawn part carries of the animation setting (RS-ANIM-02, design 4.2-4.3 and 5.3): the old preset to draw through
 * the old class or `Reveal` (a value that equals one is drawn exactly as before), or the `data-ra-*` attributes and `--ra-*`
 * properties (the part's own animation merged with its site kind and its section's context). Pure, no markup: the drawers
 * spread the result onto the element they draw anyway, so a part that sets nothing gets nothing.
 */

/** `style.hover` as stored and as the old classes draw it. */
type PartHover = "none" | "lift" | "glow";

/** The old presets and the new attributes of one part. */
export interface PartMotion {
  /** The `HOVER` class to draw (`style-classes.ts`): the stored `style.hover`, the legacy value an equal animation maps to, or `none` when attributes are drawn. */
  hover: PartHover;
  /** The box is drawn inside a `Reveal` (`style.reveal`, or an equal animation). */
  reveal: boolean;
  /** The attributes and properties to write, or null. */
  output: MotionOutput | null;
  /** This element's hover or play moves the images and icons inside it, so they get no site hover or play of their own (4.3 step 2). */
  movesInside: boolean;
}

/** What the drawing point knows about the part it draws. */
interface PartMotionOptions {
  /** The part's old presets: a box or an image. Other parts have no `hover` / `reveal`. */
  owner?: "box" | "image";
  /** The site kind the part is of (button, card, image, icon). */
  kind?: ComponentKind;
  hosted?: boolean;
  hostMoves?: boolean;
  lazy?: boolean;
  className?: string;
  /** A button or a link sits inside the part: a fill that must clip is refused (`layerRefusal`). */
  pressableChild?: boolean;
}

interface StoredStyle {
  hover?: PartHover;
  reveal?: "none" | "fade-in";
  animation?: Animation;
}

/** The part's own style, with the keys only some kinds have. */
function styleOf(part: Part): StoredStyle | undefined {
  return part.style as StoredStyle | undefined;
}

/**
 * The motion of one part. With no `animation` of its own, the old keys (`style.hover`, `style.reveal`) draw as always and only
 * a site kind adds attributes. With one, the old keys are ignored (4.2): a value equal to an old preset is drawn as that
 * preset (byte-identical), unless the site's kind or the section's `stillOn` / `reducedMotion` must reach the element (rule 5),
 * and anything else is drawn with attributes.
 */
export function partMotion(part: Part, data: PartsData, options: PartMotionOptions = {}): PartMotion {
  const style = styleOf(part);
  const own = style?.animation;
  const input = { kind: options.kind, site: data, hosted: options.hosted, hostMoves: options.hostMoves, lazy: options.lazy, className: options.className, pressableChild: options.pressableChild };
  if (own === undefined) {
    const output = options.kind === undefined ? null : elementMotion(input);
    return { hover: style?.hover ?? "none", reveal: style?.reveal === "fade-in", output, movesInside: movesInside(output?.animation) };
  }
  const legacy = options.owner === undefined ? null : toLegacy(options.owner, own);
  const inherits = !data.section?.off && (sectionInherits(data.section) || (options.kind !== undefined && data.components?.[options.kind] !== undefined));
  if (legacy && !inherits) return { hover: legacy.hover ?? "none", reveal: legacy.reveal === "fade-in", output: null, movesInside: false };
  const output = elementMotion({ ...input, own });
  return { hover: "none", reveal: false, output, movesInside: movesInside(output?.animation) };
}

/** The attributes and the `style` of an output, as props to spread onto an element that has no style of its own. */
export function motionProps(output: MotionOutput | null): Record<string, unknown> {
  if (!output) return {};
  return Object.keys(output.style).length === 0 ? { ...output.attributes } : { ...output.attributes, style: output.style as CSSProperties };
}

/**
 * The site's icon kind for a glyph (4.3): its attributes, only inside a pressable host (a button, a clickable box, a card link),
 * where the host's hover or focus triggers them. Nothing outside one, and nothing for a site that sets no icon default.
 */
export function iconMotion(context: RenderContext): Record<string, unknown> {
  if (context.host === undefined) return {};
  return motionProps(elementMotion({ kind: "icon", site: context.data, hosted: true, hostMoves: context.host.moves }));
}
