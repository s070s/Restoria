import type { ReactNode } from "react";
import type { GalleryViewerLabels } from "@/components/sections/photo-gallery-lightbox";
import type { CarouselLabels } from "@/components/shared/carousel";
import type { ConsentLabels } from "@/components/shared/consent-frames";
import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { popupHref } from "@/lib/popup-ids";
import type { PartsData } from "@/lib/parts/parts-data";
import type { Recipe, RecipeValue } from "@/lib/parts/recipes";
import type { Part, Target, TextValue } from "@/lib/parts/schema";
import { safeHref } from "@/lib/safe-urls";
import type { FormErrorTexts } from "@/lib/submit";

/*
 * What the part render functions share (plan 42 phase 2): the data the registry entry hands down (never read here
 * from content), the consent wording read once by `PartsSection`, and the small state of one drawing — the heading
 * level, whether the page's one h1 is drawn, the clickable box a text links. Plain types and pure helpers.
 */

/** The link of a clickable box: drawn once, on its first text (`used` then turns true). */
export interface BoxLink {
  href: string;
  external: boolean;
  used: boolean;
  /** A preset's title link (`Recipe.titleLink`): its own class, and a page of this site never prefetched. */
  className?: string;
  page?: boolean;
}

/** The words of the list displays, in the page's language (`useListLabels`, read once per section). */
export interface ListLabels {
  /** The carousel's controls; `region` names a carousel whose list has no `label`. */
  carousel: Omit<CarouselLabels, "dots">;
  /** A carousel's dot of page `n` (1-based). */
  goTo: (n: number) => string;
  /** The full-screen viewer of a «Συλλογή». */
  viewer: GalleryViewerLabels;
  /** A picture's open button («Μεγέθυνση: …»). */
  open: (subject: string) => string;
  /** A picture without a description («φωτογραφία 2 από 6»). */
  photoOf: (index: number, total: number) => string;
}

/** The state of one drawing, passed down the tree (a new object per level; `page` is shared). */
export interface RenderContext {
  data: PartsData;
  consent: ConsentLabels;
  lists: ListLabels;
  /** A contact form's refusal texts, translated on the server (`useFormErrorTexts`). */
  formErrors: FormErrorTexts;
  /** The level a «Τίτλος» gets here. */
  level: HeadingTag;
  /** Shared by the whole section: whether its h1 is drawn (a page has one). */
  page: { h1Drawn: boolean };
  /** On an accent background, texts keep the colour that belongs on it (contrast, §2.5). */
  onAccent: boolean;
  /** The clickable box around, whose first text carries its link; null outside one. */
  link: BoxLink | null;
  /**
   * RS-ANIM-02 (4.3 step 2): the nearest pressable element around (a button, a clickable box, a card that is a link), which carries
   * `data-ra-host`; `moves`: its own or its kind's hover or play moves the images and icons inside it, so they get no site hover or
   * play of their own. Absent outside one, and in every drawing that sets no animation.
   */
  host?: { moves: boolean };
  /** The box around lays its parts in a row on some device: its boxes and pictures share the row's width. */
  inRow: boolean;
  /** A preset's exact old markup per part id (`recipes.ts`, phase 3), in place of the tokens' classes. Engine-only:
   * a stored tree has none. */
  recipes: Readonly<Record<string, RecipeValue>>;
  /** The `data-el` prefix of a free grid's cells (unique per section). */
  scope: string;
  /** How each part kind is drawn (`draw-part.tsx`): every kind for a section, only its own few for the footer. */
  drawers: PartDrawers;
}

/** Draws one part of its kind (`isRoot`: the tree's first part; `titleBefore`: a title came earlier in its box). */
type PartDrawer = (part: Part, context: RenderContext, isRoot: boolean, titleBefore: boolean) => ReactNode;

/**
 * The part kinds a drawing knows, each with its function. A kind left out draws nothing, so a tree's drawing imports
 * only the kinds (and their client code) it may draw: the footer never loads the carousel or the photo viewer.
 */
export type PartDrawers = Readonly<Partial<Record<Part["kind"], PartDrawer>>>;

/** A preset's recipe for a part as its fuller form, or undefined for a part drawn from its tokens. */
export function recipeDetailOf(context: RenderContext, id: string): Recipe | undefined {
  if (!Object.hasOwn(context.recipes, id)) return undefined;
  const recipe = context.recipes[id];
  return typeof recipe === "string" ? { className: recipe } : recipe;
}

/** A preset's recipe class for a part, or undefined for a part drawn from its tokens. */
export function recipeOf(context: RenderContext, id: string): string | undefined {
  return recipeDetailOf(context, id)?.className;
}

/** A text value as drawn: the string the page's language resolved, else nothing (an unresolved bind, a pair). */
export function textOf(value: TextValue | unknown): string {
  return typeof value === "string" ? value : "";
}

/** A link that leaves the site (http or https) opens in a new tab (`ActionLink`). */
const EXTERNAL_LINK = /^https?:\/\//i;

/** Where a target leads, or null when it leads nowhere (an unsafe link, a missing site action, an unbound value). */
export function targetLink(target: Target | undefined, data: PartsData): { href: string; external: boolean } | null {
  if (!target || !("type" in target)) return null;
  if (target.type === "popup") return { href: popupHref(target.block), external: false };
  if (target.type === "action") return data.actions[target.action];
  const href = safeHref(target.href);
  return href ? { href, external: EXTERNAL_LINK.test(href) } : null;
}

/**
 * The tag of a «Τίτλος» or «Υπότιτλος» at `context`. `titleBefore`: a title came earlier in the same box, so a
 * subtitle goes one level under it. The page's second h1 would be an h2.
 */
export function headingTag(role: "title" | "subtitle", context: RenderContext, titleBefore: boolean): HeadingTag {
  const level = role === "subtitle" && titleBefore ? childHeading(context.level) : context.level;
  if (level !== "h1") return level;
  if (context.page.h1Drawn) return "h2";
  context.page.h1Drawn = true;
  return "h1";
}
