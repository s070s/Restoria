import type { ChipListVariant } from "@/components/shared/chip-list";
import { localizedHref } from "@/lib/localized-href";
import type { SectionSizing } from "@/lib/section-size";
import {
  CHECK_MARK_CLASS,
  CHECKLIST_CLASS,
  CHECKLIST_ITEM_CLASS,
  CHECKLIST_NAME_CLASS,
  CHIP_CLASS,
  CHIPS_CLASS,
  PHOTO_FADE_CLASS,
  SECTION_HEADING_CENTER_CLASS,
  SECTION_HEADING_LEFT_CLASS,
  SECTION_HEADING_KICKER_CLASS,
  SECTION_HEADING_PROMOTED_CLASS,
  SECTION_HEADING_SUBTITLE_CLASS,
  SECTION_HEADING_TITLE_CLASS,
  type RecipeValue,
} from "../recipes";
import type { Part } from "../schema";

/*
 * The pieces several presets share (plan 42 phase 3): today's `SectionHeading`, `SizeScope` and chip list as
 * parts. Each helper adds its parts' recipes to the preset's `recipes`, so a preset builds its tree and its recipes
 * in one pass.
 */

/** A preset's recipes by part id, filled while its tree is built. */
export type RecipeMap = Record<string, RecipeValue>;

/** What `SectionHeading` shows: the kicker and title as decided, and the subtitle. */
interface HeadingWords {
  kicker?: string;
  title?: string;
  subtitle?: string;
}

/**
 * `SectionHeading` as a box (centred, or left-aligned): a title with the kicker (if any) over it as the small label; no title, the
 * kicker itself is the heading; then the subtitle. With neither kicker nor title the box still draws (empty).
 */
export function sectionHeadingBox(id: string, { kicker, title, subtitle }: HeadingWords, recipes: RecipeMap, align: "left" | "center" = "center"): Part {
  const children: Part[] = [];
  if (title) {
    if (kicker) children.push({ id: `${id}-kicker`, kind: "text", props: { role: "kicker", text: kicker } });
    children.push({ id: `${id}-title`, kind: "text", props: { role: "title", text: title } });
    recipes[`${id}-kicker`] = SECTION_HEADING_KICKER_CLASS;
    recipes[`${id}-title`] = SECTION_HEADING_TITLE_CLASS;
  } else if (kicker) {
    children.push({ id: `${id}-title`, kind: "text", props: { role: "title", text: kicker } });
    recipes[`${id}-title`] = SECTION_HEADING_PROMOTED_CLASS;
  }
  if (subtitle) {
    children.push({ id: `${id}-subtitle`, kind: "text", props: { role: "paragraph", text: subtitle } });
    recipes[`${id}-subtitle`] = SECTION_HEADING_SUBTITLE_CLASS;
  }
  recipes[id] = align === "center" ? SECTION_HEADING_CENTER_CLASS : SECTION_HEADING_LEFT_CLASS;
  return { id, kind: "box", children };
}

/**
 * The outline button some sections draw under their text (intro-video, about-doctor): drawn only with both a label and
 * a link, or null. A site path loses a typed language, so it opens in the page's own (`/el/about` on an English page
 * is `/en/about`). `linkHref` is already checked by `safeHref`.
 */
export function outlineLinkButton(id: string, linkLabel: string | undefined, linkHref: string | undefined, className: string, recipes: RecipeMap): Part | null {
  if (!linkLabel?.trim() || !linkHref) return null;
  recipes[id] = className;
  return { id, kind: "button", props: { label: linkLabel, look: "outline", target: { type: "link", href: localizedHref(linkHref) } } };
}

/**
 * A fixed dark fade under words drawn over a photo (RS-UI-S02, also the V looks): black 80 % at the foot to clear at the top, so
 * white text keeps at least 4.5:1 over any photo. Its parent is `relative isolate`; the photo sits at -z-10 too, earlier in the
 * DOM, so the fade lies over it. A decorative, empty box.
 */
export function photoFadeLayer(id: string, recipes: RecipeMap): Part {
  recipes[id] = { className: PHOTO_FADE_CLASS, tag: "div", attributes: { "aria-hidden": "true" } };
  return { id, kind: "box", children: [] };
}

/**
 * `SizeScope` as a box: sized, a `<div>` with the size attributes `globals.css` reads; unsized, its children alone
 * (the section's markup before sizes).
 */
export function sizeScopeBox(id: string, size: SectionSizing | null, children: Part[], recipes: RecipeMap): Part {
  if (!size) {
    recipes[id] = { className: "", tag: "fragment" };
    return { id, kind: "box", children };
  }
  recipes[id] = "";
  return { id, kind: "box", style: { size: size.size }, phone: { size: size.phone }, children };
}

/**
 * The chip list of `expertise` and `insurance` as a box: `chips`, centred rounded chips in one fade-in block;
 * `checklist`, a one / two-column list with a check mark per name. No name, no box (null).
 */
export function chipListBox(id: string, names: readonly string[], variant: ChipListVariant, recipes: RecipeMap): Part | null {
  if (names.length === 0) return null;
  const isChecklist = variant === "checklist";
  const items: Part[] = names.map((name, index) => {
    const itemId = `${id}-${index}`;
    if (!isChecklist) {
      recipes[itemId] = { className: CHIP_CLASS, tag: "span" };
      return { id: itemId, kind: "text", props: { role: "paragraph", text: name } };
    }
    recipes[itemId] = { className: CHECKLIST_ITEM_CLASS, tag: "li" };
    recipes[`${itemId}-mark`] = { className: CHECK_MARK_CLASS, tag: "fragment" };
    recipes[`${itemId}-name`] = { className: CHECKLIST_NAME_CLASS, tag: "span" };
    return {
      id: itemId,
      kind: "box",
      children: [
        { id: `${itemId}-mark`, kind: "icon", props: { icon: "lucide:check" } },
        { id: `${itemId}-name`, kind: "text", props: { role: "paragraph", text: name } },
      ],
    };
  });
  recipes[id] = isChecklist ? { className: CHECKLIST_CLASS, tag: "ul" } : { className: CHIPS_CLASS, tag: "reveal" };
  return { id, kind: "box", children: items };
}
