import type { SiteMotion } from "@/lib/animation/components";
import { toLegacy } from "@/lib/animation/legacy";
import { elementMotion, sectionInherits } from "@/lib/animation/resolve";
import type { Animation } from "@/lib/animation/schema";
import { normalizeFreeformElement } from "@/lib/freeform-element";
import { freeformEffectClasses, galleryPicture } from "@/lib/freeform-values";
import { isFreeFrame } from "@/lib/image-frame";
import { freeformElementCss } from "@/lib/layout-breakpoints";
import type { MediaDimensionsFn, MediaUrlFn } from "@/lib/parts/parts-data";
import { popupHref } from "@/lib/popup-ids";
import { paragraphsKeepingPlain } from "@/lib/rich-text";
import { isMediaFilePath, isVideoEmbedUrl, safeEmbedSrc, safeHref } from "@/lib/safe-urls";
import type { FreeformElement } from "@/lib/schema";
import { videoEmbedSrc } from "@/lib/video-embed";
import {
  FREEFORM_BUTTON_CLASS,
  FREEFORM_DIVIDER_CLASS,
  FREEFORM_GALLERY_CLASS,
  FREEFORM_GALLERY_IMAGE_CLASS,
  FREEFORM_GALLERY_IMAGE_FREE_CLASS,
  FREEFORM_IMAGE_CLASS,
  FREEFORM_IMAGE_FREE_CLASS,
  FREEFORM_LINK_CLASS,
  FREEFORM_SECTION_CLASS,
  FREEFORM_SPACER_HEIGHT,
  FREEFORM_TEXT_CLASS,
  FREEFORM_VIDEO_CLASS,
  FREE_PHOTO_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import type { RecipeMap } from "./shared";

/*
 * «Ελεύθερη διάταξη» (`freeform`) as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): its stored elements in
 * their own order, each in a grid cell that today's canvas CSS places per device (`freeformElementCss`, its own
 * 640 / 1024 px edges, D14 a). The saved `props.elements` are read as they are; nothing about them changes. Drawn by
 * the part renderer byte for byte like the section's old markup (`parts-equivalence.test.ts` proves it).
 */

/** Where the section's pictures and videos come from (`readers.mediaUrl`, `readers.mediaDimensions`). */
interface FreeformMedia {
  mediaUrl: MediaUrlFn;
  /** Optional: without it the pictures still load lazily, only without a reserved size. */
  mediaDimensions?: MediaDimensionsFn;
}

/** What a picture set to «Ελεύθερη» (`srcFrame`) draws instead of its framed class: for a size known, and for one unknown. */
interface FreeLook {
  sized: string;
  unsized: string;
}

/** A plain picture's free look: a photo of known size keeps its own size, a gallery's square cell stays a square. */
const FREEFORM_IMAGE_FREE: FreeLook = { sized: FREE_PHOTO_CLASS, unsized: FREEFORM_IMAGE_FREE_CLASS };
const FREEFORM_GALLERY_IMAGE_FREE: FreeLook = { sized: FREEFORM_GALLERY_IMAGE_FREE_CLASS, unsized: FREEFORM_GALLERY_IMAGE_FREE_CLASS };

/** A plain lazy picture of the site, or null when its path resolves to no URL. `free`: it is drawn without its frame. */
function pictureOf(id: string, path: unknown, alt: string, className: string, media: FreeformMedia, recipes: RecipeMap, free?: FreeLook): Part | null {
  const url = media.mediaUrl(path);
  if (!url) return null;
  const size = media.mediaDimensions?.(path) ?? null;
  const drawnClass = free ? (size?.width && size?.height ? free.sized : free.unsized) : className;
  recipes[id] = { className: drawnClass, plainPicture: { url, width: size?.width, height: size?.height } };
  return { id, kind: "image", props: { src: typeof path === "string" ? path : "", alt } };
}

/** A gallery: its pictures (a plain path, or `{src, alt}`, audit 38 FREE-6) in a two / three-column grid. */
function galleryOf(id: string, images: unknown, media: FreeformMedia, recipes: RecipeMap): Part | null {
  const pictures = Array.isArray(images) ? images.map(galleryPicture).filter((picture) => picture !== null) : [];
  if (pictures.length === 0) return null;
  const children = pictures
    .map((picture, index) =>
      pictureOf(`${id}-${index}`, picture.src, picture.alt, FREEFORM_GALLERY_IMAGE_CLASS, media, recipes, picture.free ? FREEFORM_GALLERY_IMAGE_FREE : undefined),
    )
    .filter((part): part is Part => part !== null);
  recipes[id] = { className: FREEFORM_GALLERY_CLASS, tag: "div" };
  return { id, kind: "box", children };
}

/**
 * A video: a YouTube/Vimeo address behind the consent card (only when the whole address passes the embed gate), or
 * the site's own uploaded file (`content/media/…`). Anything else draws nothing (audit 38 FREE-7).
 */
function videoOf(id: string, value: unknown, media: FreeformMedia, recipes: RecipeMap): Part | null {
  const url = typeof value === "string" ? value : "";
  if (!url) return null;
  if (isVideoEmbedUrl(url)) return videoEmbedSrc(url) ? { id, kind: "video", props: { url } } : null;
  if (!isMediaFilePath(url)) return null;
  const src = media.mediaUrl(url);
  if (!src) return null;
  recipes[id] = { className: FREEFORM_VIDEO_CLASS, plainVideo: src };
  return { id, kind: "video", props: { url } };
}

/** A button or a link: to its pop-up, or to its own address made safe (a `javascript:` link draws nothing). */
function linkOf(id: string, element: FreeformElement, className: string, recipes: RecipeMap): Part | null {
  const href = element.modalBlockId ? popupHref(element.modalBlockId) : safeHref(element.props.href);
  if (!href) return null;
  const label = typeof element.props.label === "string" ? element.props.label : "";
  recipes[id] = { className, anchor: "locale-link" };
  return { id, kind: "button", props: { label, target: { type: "link", href } } };
}

/** What one element shows inside its cell, by its kind; null for nothing (an unknown kind, a missing file). */
function elementPart(id: string, element: FreeformElement, media: FreeformMedia, recipes: RecipeMap): Part | null {
  const { props } = element;
  switch (element.type) {
    case "text": {
      // One level under the section's own heading (h3 by default), like every other section's text.
      recipes[id] = { className: "", rich: { paragraphClassName: FREEFORM_TEXT_CLASS, listClassName: FREEFORM_TEXT_CLASS, paragraphs: paragraphsKeepingPlain, bare: true } };
      return { id, kind: "rich", props: { text: typeof props.text === "string" ? props.text : "" } };
    }
    case "image":
      return pictureOf(id, props.src, typeof props.alt === "string" ? props.alt : "", FREEFORM_IMAGE_CLASS, media, recipes, isFreeFrame(props.srcFrame) ? FREEFORM_IMAGE_FREE : undefined);
    case "button":
      return linkOf(id, element, FREEFORM_BUTTON_CLASS, recipes);
    case "link":
      return linkOf(id, element, FREEFORM_LINK_CLASS, recipes);
    case "divider":
      recipes[id] = FREEFORM_DIVIDER_CLASS;
      return { id, kind: "divider" };
    case "spacer":
      recipes[id] = { className: "", tag: "div", style: { height: typeof props.height === "number" ? props.height : FREEFORM_SPACER_HEIGHT } };
      return { id, kind: "box", children: [] };
    case "gallery":
      return galleryOf(id, props.images, media, recipes);
    case "video":
      return videoOf(id, props.url, media, recipes);
    case "map": {
      // The one pasted iframe (SPEC.md §3.2.3): only an allow-listed https Google Maps embed address draws a map.
      if (typeof props.embedUrl !== "string" || !safeEmbedSrc(props.embedUrl)) return null;
      return { id, kind: "map", props: { embedUrl: props.embedUrl } };
    }
    default:
      return null;
  }
}

/** How an element's animation is drawn: the old classes (`effects`), or the cell's attributes and the child's animation (design 4.1, "Freeform element"). */
interface CellMotion {
  effects: FreeformElement["layout"]["animations"];
  /** The cell's own entrance as attributes, or null. */
  cell: ReturnType<typeof elementMotion>;
  /** Hover, play and follow (with the devices and reduced-motion choice) for the cell's only child. */
  child: Animation | undefined;
}

/**
 * An element's `layout.animation` wins over its old `layout.animations` (4.2). A value that equals an old preset is drawn as that
 * preset (byte-identical), unless the section's `stillOn` or `reducedMotion` must reach it (rule 5); any other value is drawn with
 * attributes: the entrance on the cell, the other groups on the child.
 */
function cellMotion(element: FreeformElement, motion: SiteMotion): CellMotion {
  const own = element.layout.animation;
  if (own === undefined) return { effects: element.layout.animations, cell: null, child: undefined };
  const legacy = sectionInherits(motion.section) ? null : toLegacy("freeform", own);
  if (legacy) return { effects: legacy, cell: null, child: undefined };
  const { enter, hover, play, follow, stillOn, reducedMotion } = own;
  const effects = { hover: "none", entrance: "none", scroll: "none" } as const;
  // A text element draws its paragraphs with no element of its own to carry them, so its whole animation sits on the cell.
  if (element.type === "text") return { effects, cell: elementMotion({ own, site: motion }), child: undefined };
  const cell = enter ? elementMotion({ own: { enter, stillOn, reducedMotion }, site: motion }) : null;
  const rest: Animation = { ...(hover ? { hover } : {}), ...(play ? { play } : {}), ...(follow ? { follow } : {}), ...(stillOn ? { stillOn } : {}), ...(reducedMotion ? { reducedMotion } : {}) };
  const child = hover || play || follow ? rest : undefined;
  return { effects, cell, child };
}

/** The element's content part, carrying the hover, play and follow of its animation as its own `style.animation`. */
function withChildAnimation(content: Part | null, animation: Animation | undefined): Part | null {
  if (!content || !animation) return content;
  return { ...content, style: { ...content.style, animation } } as Part;
}

/**
 * One element in its cell (`data-el`, placed by the section's CSS) with its effect classes. «Εμφάνιση κατά την
 * κύλιση» makes the cell itself today's `Reveal` (audit 38 FREE-2). The cell holds its content alone (`onlyChild`), as
 * the old markup did, so the consent cards' generated ids stay put. `cellName` is the cell's `data-el`: the section's
 * own prefix plus the stored id, so no other section (a copy, a synced original, a pop-up copy) can restyle it.
 */
function elementCell(id: string, cellName: string, element: FreeformElement, media: FreeformMedia, recipes: RecipeMap, site: SiteMotion): Part {
  const { effects, cell, child } = cellMotion(element, site);
  const className = freeformEffectClasses(effects);
  const content = withChildAnimation(elementPart(`${id}-content`, element, media, recipes), child);
  const fadesIn = effects.scroll === "fade-in";
  recipes[id] = fadesIn
    ? { className, tag: "reveal", dataEl: cellName, onlyChild: true }
    : { className, tag: "div", attributes: { "data-el": cellName, ...cell?.attributes }, ...(cell && Object.keys(cell.style).length > 0 ? { style: cell.style } : {}), onlyChild: true };
  return { id, kind: "box", children: content ? [content] : [] };
}

/**
 * The composition as a part tree, or null with no element (the section then draws nothing). DOM order is the stored
 * order: every device's position comes from the CSS only (`order` / `grid-column` / `grid-row`), never from markup.
 * `scope` is unique per drawn section (its `useId`): the `data-el` names and their CSS carry it, because one page can
 * hold several freeform sections whose stored element ids are the same (a copy, a synced original, a pop-up copy).
 */
export function freeformPreset(storedElements: unknown, media: FreeformMedia, scope: string, site: SiteMotion = {}): PresetTree | null {
  const elements = Array.isArray(storedElements) ? storedElements.map(normalizeFreeformElement) : [];
  if (elements.length === 0) return null;
  const recipes: RecipeMap = {};
  // Cells are named by their place (two stored elements may share an id); `data-el` is the section's prefix plus the stored id (`cellName`).
  const cellName = (element: FreeformElement) => `${scope}-${element.id}`;
  const cells = elements.map((element, index) => elementCell(`freeform-${index}`, cellName(element), element, media, recipes, site));
  const styleSheet = elements.map((element) => freeformElementCss(cellName(element), element.layout)).join("\n");
  recipes.freeform = { className: FREEFORM_SECTION_CLASS, styleSheet };
  return { tree: { id: "freeform", kind: "box", children: cells }, recipes };
}
