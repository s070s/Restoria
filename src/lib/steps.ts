import { resolveKeyword } from "@/lib/keyword";
import { STEPS_PHOTO_LIST_CLASS } from "@/lib/parts/recipes";
import { rowPhoto, type RowPhoto, type RowPhotoReaders } from "@/lib/row-photo";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure decisions behind the `steps` section («Η πρώτη σας επίσκεψη», plan 34, DESIGN §5.3), kept out of the
 * component so a plain unit test needs no renderer. React-free and content-free.
 */

/**
 * `props.layout`: steps side by side from `md` (the default), a vertical timeline, bordered cards, or 'numbered' = large numerals
 * 01, 02, … with a hairline above each step, a photo beside them on a desktop and two buttons under them (RS-UI-S05), or
 * 'photo-cards' = one photo card per step with its number and caption on the photo (RS-UI-V02).
 */
export const STEPS_LAYOUTS = ["horizontal", "vertical", "cards", "numbered", "photo-cards"] as const;
export type StepsLayout = (typeof STEPS_LAYOUTS)[number];

export function resolveStepsLayout(value: unknown): StepsLayout {
  return resolveKeyword(value, STEPS_LAYOUTS, "horizontal");
}

/** The most steps a horizontal row holds; more wrap onto the next row. */
const STEPS_MAX_COLUMNS = 4;

/** The horizontal row's columns from `md`, by step count. Literal strings, so Tailwind's scanner sees them. */
const HORIZONTAL_COLUMNS: Record<number, string> = {
  1: "",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
};

/** The `<ol>` of the steps for `layout` and `count` steps. */
export function stepsListClass(layout: StepsLayout, count: number): string {
  if (layout === "vertical") return "mt-10 ml-4 space-y-10 border-l border-border pl-8";
  if (layout === "cards") return "mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3";
  if (layout === "numbered") return "mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2";
  if (layout === "photo-cards") return STEPS_PHOTO_LIST_CLASS;
  const columns = HORIZONTAL_COLUMNS[Math.min(Math.max(count, 1), STEPS_MAX_COLUMNS)];
  return `mt-10 grid grid-cols-1 gap-8 ${columns}`.trim();
}

/**
 * One step's `<li>`. Horizontal: from `md` a 1 px line runs from the number to the next step — not after the
 * last step, and not after the last of a full row of four (`nth-[4n]`), where the next step starts a new row;
 * vertical: the number sits on the timeline's border; cards: a bordered card; numbered: a hairline above the step.
 */
export const STEPS_ITEM_CLASS: Record<StepsLayout, string> = {
  horizontal:
    "relative min-w-0 md:after:absolute md:after:top-4 md:after:left-11 md:after:-right-5 md:after:h-px md:after:bg-border md:after:content-[''] md:last:after:hidden md:nth-[4n]:after:hidden",
  vertical: "relative min-w-0",
  cards: "min-w-0 rounded-2xl border border-border p-6",
  numbered: "min-w-0 border-t border-border pt-5",
  // The photo cards draw their own classes (`stepPhotoCard`).
  "photo-cards": "",
};

/** The numbered circle (32 px). On the vertical timeline it is pulled onto the border line; numbered: a large numeral, no circle. */
export const STEPS_NUMBER_CLASS: Record<StepsLayout, string> = {
  horizontal: "flex size-8 items-center justify-center rounded-full bg-gold text-sm font-semibold text-primary-foreground",
  vertical:
    "absolute top-0 -left-12 flex size-8 items-center justify-center rounded-full bg-gold text-sm font-semibold text-primary-foreground",
  cards: "flex size-8 items-center justify-center rounded-full bg-gold text-sm font-semibold text-primary-foreground",
  numbered: "block font-display text-5xl leading-none text-gold md:text-6xl",
  "photo-cards": "",
};

/** One step as the site draws it. */
export interface StepEntry {
  title: string;
  text: string;
  /** The step's photo for the «Κάρτες με φωτογραφία» look; absent without one. */
  photo?: RowPhoto;
}

/**
 * The steps of an already-localized `props.items`: a row with neither title nor text is left out. With the site's readers, a
 * row's stored image the site has comes along as its photo.
 */
export function stepEntries(value: unknown, readers?: RowPhotoReaders): StepEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): StepEntry[] => {
    const { title, text, image } = (row ?? {}) as { title?: unknown; text?: unknown; image?: unknown };
    const entry = { title: trimmedText(title), text: trimmedText(text) };
    if (!entry.title && !entry.text) return [];
    const photo = readers ? rowPhoto(image, readers) : null;
    return [{ ...entry, ...(photo ? { photo } : {}) }];
  });
}

/** The «Φέρτε μαζί σας» list of an already-localized `props.bring`: its non-blank lines. */
export function bringEntries(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(trimmedText).filter((line) => line !== "");
}
