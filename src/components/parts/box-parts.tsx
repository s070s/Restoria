import { Fragment, type CSSProperties, type ReactNode } from "react";
import { ActionLink } from "@/components/shared/action-link";
import { hostAttributes } from "@/lib/animation/resolve";
import type { ComponentKind } from "@/lib/animation/vocabulary";
import { childHeading } from "@/lib/heading-level";
import { freeformElementCss } from "@/lib/layout-breakpoints";
import { boxClassName, boxLayouts } from "@/lib/parts/part-classes";
import { BOX_ELEMENTS, type BoxElement, type Recipe, type RecipeTag } from "@/lib/parts/recipes";
import type { BoxPart, Part, Place } from "@/lib/parts/schema";
import { joinClasses, ROW_ITEM_CLASS } from "@/lib/parts/style-classes";
import { resolveSectionSizing, sizeAttributes } from "@/lib/section-size";
import { recipeDetailOf, targetLink, type BoxLink, type RenderContext } from "./context";
import { renderPart } from "./draw-part";
import { motionProps, partMotion, type PartMotion } from "./part-motion";
import { pageLink } from "./preset-markup";
import { elementAttributes } from "./text-parts";

/*
 * «Κουτί» (plan 42 phase 2; its own file since plan 43): the box and its children, drawn through the drawing's own
 * kinds (`renderPart`), so a box pulls in no other kind's code. The fade-in (`Reveal`, client code) is the sections'
 * box's (`render-part.tsx`): the footer never fades in, so its pages never load it.
 */

/** Whether a part stays at its box's own heading level after a heading: a text, or a rich text, whose sub-headings
 * then go one under that heading (never two: a page skips no level, §2.5). */
function staysAtBoxLevel(part: Part): boolean {
  return part.kind === "text" || part.kind === "rich";
}

/** Whether a part is a heading: a title or a subtitle (it moves the parts after it one level down). */
function isHeading(part: Part): boolean {
  return part.kind === "text" && (part.props.role === "title" || part.props.role === "subtitle");
}

/** The free grid's placement of one cell, as today's canvas CSS (`freeformElementCss`): full width where unset. */
function cellCss(cellId: string, place: Place | undefined): string {
  const override = (cell: Place["desktop"]) => (cell ? { ...cell, order: null, hidden: false } : null);
  return freeformElementCss(cellId, { desktop: override(place?.desktop), tablet: override(place?.tablet), mobile: override(place?.phone) });
}

/** One child of a free grid in its cell (`data-el`), which today's canvas CSS places per device. */
function freeCell(child: Part, node: ReactNode, context: RenderContext): ReactNode {
  return (
    <div key={child.id} data-el={`${context.scope}-${child.id}`}>
      {node}
    </div>
  );
}

/**
 * A box's children in order. A title or subtitle moves the containers after it one level down, and a subtitle
 * after a title goes one under it, so the page never skips a heading level (§2.5).
 */
function renderChildren(box: BoxPart, context: RenderContext): ReactNode[] {
  let titleBefore = false;
  let headingBefore = false;
  const isFree = box.props?.layout === "free";
  return (box.children ?? []).map((child) => {
    const childContext = headingBefore ? { ...context, level: childHeading(context.level) } : context;
    // A text stays at the box's own level; only the containers after a heading go one down.
    const node = renderPart(child, staysAtBoxLevel(child) ? context : childContext, false, titleBefore);
    if (isHeading(child) && node !== null) {
      headingBefore = true;
      if (child.kind === "text" && child.props.role === "title") titleBefore = true;
    }
    return isFree && node !== null ? freeCell(child, node, context) : node;
  });
}

/** The plain element a preset's recipe names for a box, if it names one a box may be. */
function presetBoxTag(tag: RecipeTag | undefined): BoxElement | undefined {
  return (BOX_ELEMENTS as readonly unknown[]).includes(tag) ? (tag as BoxElement) : undefined;
}

/** Whether a part tree holds a button (a card that holds a link counts as a link: the third condition of `globals.css`'s card lift, decided from the tree instead of `:has()`). */
function holdsButton(part: Part): boolean {
  if (part.kind === "button") return true;
  return (part.kind === "box" || part.kind === "list") && (part.children ?? []).some(holdsButton);
}

/**
 * Whether something pressable sits inside a box (a button, a link box, or a recipe child drawn with `site-button`): the hover fill that
 * grows beyond its element (`round`) clips, which would cut off the focus ring of what is inside (`layerRefusal`).
 */
function holdsPressable(box: BoxPart, context: RenderContext): boolean {
  const pressable = (part: Part): boolean => {
    if (part.kind === "button") return true;
    if (recipeDetailOf(context, part.id)?.className.split(/\s+/).includes("site-button")) return true;
    if (part.kind === "box" && part.props?.link && "type" in part.props.link && part.props.link.type === "link") return true;
    return (part.kind === "box" || part.kind === "list") && (part.children ?? []).some(pressable);
  };
  return (box.children ?? []).some(pressable);
}

/**
 * The site kind a preset's box is of (4.3): a link box drawn with `m-button` is a button (the reviews' group buttons), a box drawn
 * with `m-card` that is not `.group` or `.m-card-static` and is a link or holds one is a card. The `.group` cards keep their own
 * designed lift and the reviews' group card stays put.
 */
function recipeKind(box: BoxPart, recipe: Recipe): ComponentKind | undefined {
  const tokens = recipe.className.split(/\s+/);
  if (tokens.includes("m-button") && recipe.tag === "a") return "button";
  if (!tokens.includes("m-card") || tokens.includes("group") || tokens.includes("m-card-static")) return undefined;
  return recipe.tag === "a" || recipe.titleLink !== undefined || holdsButton(box) ? "card" : undefined;
}

/** A style object with the animation's custom properties added (the recipe's own style first), or the recipe's alone. */
function withMotionStyle(style: CSSProperties | undefined, motion: PartMotion): CSSProperties | undefined {
  if (!motion.output || Object.keys(motion.output.style).length === 0) return style;
  return { ...style, ...(motion.output.style as CSSProperties) };
}

/** A preset's link box: `ActionLink` around its children, at the address the section already made safe. `extra`: the animation setting's attributes. */
function presetLink(box: BoxPart, recipe: Recipe, children: ReactNode, extra: Record<string, unknown>): ReactNode {
  const target = box.props?.link;
  if (!target || !("type" in target) || target.type !== "link") return null;
  if (recipe.pageLink) {
    const { tabIndex, ariaHidden, ariaLabel } = recipe;
    return pageLink(target.href, { className: recipe.className || undefined, tabIndex, ariaHidden, ariaLabel }, children, box.id, extra);
  }
  return (
    <ActionLink key={box.id} href={target.href} external={recipe.newTab === true} className={recipe.className || undefined} aria-label={recipe.ariaLabel} {...extra}>
      {children}
    </ActionLink>
  );
}

/** A preset card's link (`Recipe.titleLink`): its first text is the link, stretched over the card; else none. */
function presetTitleLink(box: BoxPart, recipe: Recipe): BoxLink | null {
  const target = box.props?.link;
  if (!recipe.titleLink || !target || !("type" in target) || target.type !== "link") return null;
  return { href: target.href, external: false, used: false, className: recipe.titleLink, page: true };
}

/**
 * Today's client component around a preset box's drawn children (the sections' lightbox or a picture's open button,
 * `preset-islands.tsx`), or undefined for none. Handed in by the drawing that has such islands; the footer's has none.
 */
type ChildrenWrap = (box: BoxPart, recipe: Recipe, children: ReactNode) => ReactNode | undefined;

/** A preset box's children: the one child alone, as the old markup held it (React then numbers a form's `useId` the same). */
export function presetBoxChildren(box: BoxPart, recipe: Recipe, context: RenderContext): ReactNode {
  const onAccent = box.style?.background === "accent" || (context.onAccent && (box.style?.background ?? "none") === "none");
  const inRow = Object.values(boxLayouts(box)).includes("stack-h");
  const link = presetTitleLink(box, recipe) ?? context.link;
  const drawnChildren = renderChildren(box, { ...context, onAccent, inRow, link });
  return recipe.onlyChild && drawnChildren.length === 1 ? drawnChildren[0] : drawnChildren;
}

/**
 * A preset's box (plan 42 phase 3): the element and attributes its old section drew, as its recipe says. Its link,
 * if any, is the box's own element, never stretched over its first text. (A named client island and a fade-in block
 * are the sections' box's, `render-part.tsx`.)
 */
function renderPresetBox(box: BoxPart, recipe: Recipe, context: RenderContext, isRoot: boolean, wrap?: ChildrenWrap): ReactNode {
  // The place of today's client component handed in as it is (the footer's social circles, its copyright).
  if (recipe.component !== undefined) return <Fragment key={box.id}>{recipe.component}</Fragment>;
  // The site's kind of this box (a card, or a link drawn as a button) and, for a link box, the host of the images and icons inside (4.3).
  const isLink = recipe.tag === "a";
  const motion = partMotion(box, context.data, { kind: recipeKind(box, recipe), className: recipe.className, pressableChild: holdsPressable(box, context) });
  const inside: RenderContext = isLink ? { ...context, host: { moves: motion.movesInside } } : context;
  const extra = { ...(isLink ? hostAttributes(context.data) : {}), ...motionProps(motion.output) };
  const children = presetBoxChildren(box, recipe, inside);
  const island = wrap?.(box, recipe, children);
  if (island !== undefined) return island;
  const className = recipe.className || undefined;
  // A box drawn as its children alone: the old section had no element of its own there.
  if (recipe.tag === "fragment") return <Fragment key={box.id}>{children}</Fragment>;
  if (isLink) return presetLink(box, recipe, children, extra);
  const sizing = sizeAttributes(resolveSectionSizing(box.style?.size, box.phone?.size));
  const Tag = presetBoxTag(recipe.tag) ?? (isRoot ? "section" : "div");
  const listStart = recipe.start === undefined ? {} : { start: recipe.start };
  // A `<style>` first (freeform's grid placement), then the children as one list, as the old markup held them.
  const content = recipe.styleSheet === undefined ? children : [<style key="style">{recipe.styleSheet}</style>, children];
  return (
    <Tag key={box.id} {...elementAttributes(className, recipe)} style={withMotionStyle(recipe.style, motion)} {...listStart} {...sizing} {...motion.output?.attributes}>
      {content}
    </Tag>
  );
}

/** «Κουτί»: the only part with children; a clickable box is one link, stretched from its first text. */
export function renderBox(box: BoxPart, context: RenderContext, isRoot: boolean, wrap?: ChildrenWrap): ReactNode {
  const recipe = recipeDetailOf(context, box.id);
  if (recipe) return renderPresetBox(box, recipe, context, isRoot, wrap);
  const link = context.link ? null : targetLink(box.props?.link, context.data);
  const boxLink = link ? { ...link, used: false } : null;
  const onAccent = box.style?.background === "accent" || (context.onAccent && (box.style?.background ?? "none") === "none");
  const inRow = Object.values(boxLayouts(box)).includes("stack-h");
  const motion = partMotion(box, context.data, { owner: "box", pressableChild: holdsPressable(box, context) });
  // A box that is one link is the host of the images and icons inside it (4.3 step 2).
  const host = boxLink ? { host: { moves: motion.movesInside } } : {};
  const inner: RenderContext = { ...context, onAccent, link: boxLink ?? context.link, inRow, ...host };
  const children = renderChildren(box, inner);
  const isFree = box.props?.layout === "free";
  const styles = isFree ? (box.children ?? []).map((child) => cellCss(`${context.scope}-${child.id}`, child.place)).join("\n") : "";
  const className = joinClasses(boxClassName(box, boxLink?.used === true, motion.hover), context.inRow && ROW_ITEM_CLASS);
  const sizing = sizeAttributes(resolveSectionSizing(box.style?.size, box.phone?.size));
  const Tag = isRoot ? "section" : "div";
  const hostMark = boxLink?.used === true ? hostAttributes(context.data) : {};
  return (
    <Tag key={box.id} className={className || undefined} {...sizing} {...hostMark} {...motionProps(motion.output)}>
      {styles ? <style>{styles}</style> : null}
      {children}
    </Tag>
  );
}
