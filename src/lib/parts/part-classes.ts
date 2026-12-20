import { isFreeFrame } from "@/lib/image-frame";
import { FREE_PHOTO_CLASS } from "./recipes";
import type { BoxPart, ButtonPart, ImagePart, ListPart, Part, RichPart, SpacerPart, TextPart } from "./schema";
import {
  BACKGROUND,
  BORDER,
  BOX_ALIGN,
  cascade,
  COLUMNS,
  deviceClasses,
  DIRECTION,
  DISPLAY,
  GAP,
  HOVER,
  IMAGE_ASPECT,
  IMAGE_BASE_CLASS,
  IMAGE_FIT,
  isSetAnywhere,
  JUSTIFY,
  joinClasses,
  LINKED_BOX_CLASS,
  ON_ACCENT_KICKER_CLASS,
  ON_ACCENT_KICKER_SIZE,
  ON_ACCENT_RICH_CLASS,
  PADDING,
  RADIUS,
  ROLE_CLASS,
  ROLE_DEFAULT_SIZE,
  ROLE_SCALE,
  SHADOW,
  SPACE_ABOVE,
  SPACE_BELOW,
  SPACER_HEIGHT,
  TEXT_ALIGN,
  TEXT_COLOR,
  TEXT_SCALE,
  WIDTH,
  WIDTH_BASE_CLASS,
  type BoxAlignValue,
  type ColumnsValue,
  type DeviceValues,
  type DirectionValue,
  type DisplayValue,
  type TextAlignValue,
} from "./style-classes";
import type { BoxLayout, BoxWidth, Justify, SpaceStep, TextColor } from "./tokens";

/*
 * Each part's class string from its tokens (plan 42 phase 2, DESIGN-PHASES-2-5 §2.3–§2.4): the cascade of its
 * per-device values through the literal class table (`style-classes.ts`). Pure, so the unit tests pin every rule; a
 * token left unset adds no class at all, so a part with no style draws the plainest markup.
 */

const DEFAULT_LAYOUT: BoxLayout = "stack-v";

/** Maps each device's value through `pick`. */
function perDevice<From, To>(values: DeviceValues<From>, pick: (value: From, device: keyof DeviceValues<From>) => To): DeviceValues<To> {
  return { desktop: pick(values.desktop, "desktop"), tablet: pick(values.tablet, "tablet"), phone: pick(values.phone, "phone") };
}

/** Whether a part is hidden on each device. */
function hiddenValues(part: Part): DeviceValues<boolean> {
  return cascade(part.style?.hidden, part.tablet?.hidden, part.phone?.hidden, false);
}

/** A part's display classes: only when it is hidden on some device, then its own display where it shows. */
export function displayClasses(part: Part, visible: Exclude<DisplayValue, "hidden">): string {
  const hidden = hiddenValues(part);
  if (!isSetAnywhere(hidden, false)) return "";
  return deviceClasses(DISPLAY, perDevice(hidden, (isHidden) => (isHidden ? "hidden" : visible)));
}

/** Whether a part shows on no device at all: it is left out of the page (no markup to hide). */
export function isHiddenEverywhere(part: Part): boolean {
  const hidden = hiddenValues(part);
  return hidden.desktop && hidden.tablet && hidden.phone;
}

/**
 * A part's «Απόσταση πάνω» / «Απόσταση κάτω» classes (plan 62 Phase 5), or "" when neither is set on any device. A
 * spacer has none: it is room itself.
 */
export function aroundClasses(part: Part): string {
  if (part.kind === "spacer") return "";
  const above = cascade<SpaceStep>(part.style?.spaceAbove, part.tablet?.spaceAbove, part.phone?.spaceAbove, "none");
  const below = cascade<SpaceStep>(part.style?.spaceBelow, part.tablet?.spaceBelow, part.phone?.spaceBelow, "none");
  return joinClasses(spaceClasses(SPACE_ABOVE, above, "none"), spaceClasses(SPACE_BELOW, below, "none"));
}

/** Whether some part of a tree sets a room above or below: only then does its page need `SPACE_AROUND_CSS`. */
export function usesSpaceAround(part: Part): boolean {
  if (aroundClasses(part) !== "") return true;
  if (part.kind !== "box" && part.kind !== "list") return false;
  return (part.children ?? []).some(usesSpaceAround);
}

/** The classes of a part's outermost element: where it hides, and its room above and below. */
export function outerClasses(part: Part, visible: Exclude<DisplayValue, "hidden">): string {
  return joinClasses(displayClasses(part, visible), aroundClasses(part));
}

/** One spacing token's classes, or "" when it is never set. */
function spaceClasses(table: typeof GAP, values: DeviceValues<SpaceStep>, fallback: SpaceStep): string {
  return isSetAnywhere(values, fallback) ? deviceClasses(table, values) : "";
}

/** A box's layout on each device. */
export function boxLayouts(box: BoxPart): DeviceValues<BoxLayout> {
  return cascade(box.props?.layout, box.tablet?.layout, box.phone?.layout, DEFAULT_LAYOUT);
}

/** The display, direction and columns of a box. A free grid is today's 12-column canvas on every device. */
function layoutClasses(box: BoxPart): string {
  const layouts = boxLayouts(box);
  const hidden = hiddenValues(box);
  const display = deviceClasses(
    DISPLAY,
    perDevice(layouts, (layout, device): DisplayValue => {
      if (hidden[device]) return "hidden";
      return layout === "stack-v" || layout === "stack-h" ? "flex" : "grid";
    }),
  );
  if (layouts.desktop === "free") return joinClasses(display, "grid-cols-12");
  const all = [layouts.desktop, layouts.tablet, layouts.phone];
  const direction = all.some((layout) => layout !== "grid")
    ? deviceClasses(
        DIRECTION,
        perDevice(layouts, (layout, device): DirectionValue => {
          const reverse = device === "phone" && box.phone?.reverse === true;
          if (layout === "stack-h") return reverse ? "row-reverse" : "row";
          return reverse ? "column-reverse" : "column";
        }),
      )
    : "";
  const columns = all.includes("grid")
    ? deviceClasses(COLUMNS, perDevice(cascade(box.props?.columns, box.tablet?.columns, box.phone?.columns, 1), (count) => String(count) as ColumnsValue))
    : "";
  return joinClasses(display, direction, columns);
}

/**
 * The old `style.hover` a part draws through `HOVER`: its own key, unless the part stores an `animation` (which then wins and
 * is drawn by `partMotion`, either as the equal old value or as attributes), so the old key is never drawn beside it (4.2).
 */
function hoverToken(style: { hover?: keyof typeof HOVER; animation?: unknown } | undefined, drawn: keyof typeof HOVER | undefined): keyof typeof HOVER {
  if (drawn !== undefined) return drawn;
  return style?.animation === undefined ? (style?.hover ?? "none") : "none";
}

/** A box's whole class string. `linked`: it is one link (the stretched link's positioning context). `hover`: the `HOVER` token the drawer decided (`partMotion`). */
export function boxClassName(box: BoxPart, linked: boolean, hover?: keyof typeof HOVER): string {
  const style = box.style ?? {};
  // A free grid keeps today's canvas gap (`gap-6`) unless the box chooses another.
  const isFree = boxLayouts(box).desktop === "free";
  const gap = cascade<SpaceStep>(style.gap, box.tablet?.gap, box.phone?.gap, isFree ? "m" : "none");
  const width = cascade<BoxWidth>(style.width, box.tablet?.width, box.phone?.width, "full");
  const align = cascade<BoxAlignValue>(style.align, box.tablet?.align, box.phone?.align, "stretch");
  const justify = cascade<Justify>(style.justify, box.tablet?.justify, box.phone?.justify, "start");
  return joinClasses(
    linked && LINKED_BOX_CLASS,
    layoutClasses(box),
    isFree ? deviceClasses(GAP, gap) : spaceClasses(GAP, gap, "none"),
    spaceClasses(PADDING, cascade<SpaceStep>(style.padding, box.tablet?.padding, box.phone?.padding, "none"), "none"),
    isSetAnywhere(width, "full") && joinClasses(WIDTH_BASE_CLASS, deviceClasses(WIDTH, width)),
    isSetAnywhere(align, "stretch") && deviceClasses(BOX_ALIGN, align),
    isSetAnywhere(justify, "start") && deviceClasses(JUSTIFY, justify),
    BACKGROUND[style.background ?? "none"],
    BORDER[style.border ?? "none"],
    RADIUS[style.radius ?? "none"],
    SHADOW[style.shadow ?? "none"],
    HOVER[hoverToken(style, hover)],
    aroundClasses(box),
  );
}

/** A list's class string: its items laid out as a grid of `columns` (a «Συλλογή» too) or a column. */
export function listClassName(list: ListPart): string {
  const display = list.props.display ?? "grid";
  const isGrid = display === "grid" || display === "gallery";
  const hidden = hiddenValues(list);
  const visible: DisplayValue = isGrid ? "grid" : "flex";
  const displayClass = deviceClasses(DISPLAY, perDevice(hidden, (isHidden) => (isHidden ? "hidden" : visible)));
  const columns =
    isGrid
      ? deviceClasses(COLUMNS, perDevice(cascade(list.props.columns, list.tablet?.columns, list.phone?.columns, 1), (count) => String(count) as ColumnsValue))
      : DIRECTION.phone.column;
  const gap = cascade<SpaceStep>(list.style?.gap, list.tablet?.gap, list.phone?.gap, "m");
  return joinClasses(displayClass, columns, deviceClasses(GAP, gap), aroundClasses(list));
}

/** A text's alignment classes, or "" when it keeps its box's. */
function alignClasses(part: TextPart | RichPart): string {
  const align = cascade<TextAlignValue>(part.style?.align, part.tablet?.align, part.phone?.align, "inherit");
  return isSetAnywhere(align, "inherit") ? deviceClasses(TEXT_ALIGN, align) : "";
}

/** A text's colour class; on an accent background only the colour that belongs on it (contrast, §2.5). */
function colorClass(color: TextColor | undefined, onAccent: boolean): string {
  if (onAccent || color === undefined) return "";
  return TEXT_COLOR[color];
}

/** A text's class string: its role's look, its size (the role's own, or the chosen «Γράμματα» per device). */
export function textClassName(text: TextPart, onAccent: boolean): string {
  const role = text.props.role ?? "paragraph";
  const sizes = cascade(text.style?.textSize, text.tablet?.textSize, text.phone?.textSize, undefined);
  const chosen = sizes.desktop !== undefined || sizes.tablet !== undefined || sizes.phone !== undefined;
  // The kicker is accent-coloured on the page (`.kicker`); on an accent box it is drawn in the on-accent colour.
  const accentKicker = onAccent && role === "kicker";
  const roleClass = accentKicker ? ON_ACCENT_KICKER_CLASS : ROLE_CLASS[role];
  const defaultSize = accentKicker ? ON_ACCENT_KICKER_SIZE : ROLE_DEFAULT_SIZE[role];
  const size = chosen ? deviceClasses(TEXT_SCALE, perDevice(sizes, (step) => ROLE_SCALE[role][step ?? "m"])) : defaultSize;
  return joinClasses(roleClass, size, alignClasses(text), colorClass(text.style?.textColor, onAccent), outerClasses(text, "block"));
}

/** A rich text's wrapper classes. */
export function richClassName(rich: RichPart, onAccent: boolean): string {
  return joinClasses("space-y-4", alignClasses(rich), colorClass(rich.style?.textColor, onAccent), onAccent && ON_ACCENT_RICH_CLASS, outerClasses(rich, "block"));
}

/**
 * An image's class string: the width of its box, its shape and its frame. `hover`: the `HOVER` token the drawer decided
 * (`partMotion`). `sized`: the picture's own size is known. A «free» image (`srcFrame`, IMAGE-FRAME-DESIGN §3.4) drops the shape,
 * the fit, the border, the corners and the shadow (they stay stored): the whole picture, never larger than its own size
 * when that is known; the user's hover effect stays.
 */
export function imageClassName(image: ImagePart, hover?: keyof typeof HOVER, sized = false): string {
  const style = image.style ?? {};
  if (isFreeFrame(image.props.srcFrame)) {
    const shape = sized ? FREE_PHOTO_CLASS : joinClasses(IMAGE_BASE_CLASS, IMAGE_ASPECT.auto, IMAGE_FIT.contain);
    return joinClasses(shape, HOVER[hoverToken(style, hover)], outerClasses(image, "block"));
  }
  return joinClasses(
    IMAGE_BASE_CLASS,
    IMAGE_ASPECT[image.props.aspect ?? "auto"],
    IMAGE_FIT[image.props.fit ?? "cover"],
    BORDER[style.border ?? "none"],
    RADIUS[style.radius ?? "none"],
    SHADOW[style.shadow ?? "none"],
    HOVER[hoverToken(style, hover)],
    outerClasses(image, "block"),
  );
}

/** A button's own extra classes: its padding, where it hides, its room above and below. */
export function buttonClassName(button: ButtonPart): string {
  const padding = cascade<SpaceStep>(button.style?.padding, button.tablet?.padding, button.phone?.padding, "none");
  return joinClasses(spaceClasses(PADDING, padding, "none"), outerClasses(button, "inline-flex"));
}

/** A spacer's height on each device. */
export function spacerClassName(spacer: SpacerPart): string {
  const height = cascade(spacer.props.height, spacer.tablet?.height, spacer.phone?.height, spacer.props.height);
  return joinClasses(deviceClasses(SPACER_HEIGHT, height), displayClasses(spacer, "block"));
}
