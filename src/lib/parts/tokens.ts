import { SECTION_SIZES } from "@/lib/section-size";

/*
 * The building parts' vocabulary (plan 42 phase 2, DESIGN-PHASES-2-5 §2.2–§2.4): the part kinds and every style
 * token a user can choose. Plain arrays with no zod and no React, so the schema (`schema.ts`), the class table
 * (`style-classes.ts`), the renderer and the editor all read the one list.
 */

/** The section type that draws one part tree («Σύνθεση»). */
export const PARTS_SECTION_TYPE = "parts";

/** The tree format's version: later engines migrate older trees by it (`src/lib/migrations/`). */
export const PARTS_VERSION = 1;

/** A saved component's category (plan 42 phase 4, DESIGN §4.3): «Κάρτα», «Λωρίδα», «Λίστα», «Επικοινωνία», «Πολυμέσα», «Άλλο». */
export const COMPONENT_CATEGORIES = ["card", "band", "list", "contact", "media", "other"] as const;
export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];

export const PART_KINDS = [
  "box",
  "text",
  "rich",
  "image",
  "button",
  "icon",
  "list",
  "video",
  "map",
  "form",
  "divider",
  "spacer",
  "use",
] as const;
export type PartKind = (typeof PART_KINDS)[number];

/**
 * The kinds the add lists offer (plan 62 Phase 5): every kind but «Κενό» (`spacer`), which «Απόσταση πάνω / κάτω»
 * on each part replaces. A spacer a document already has still renders and edits. `@__PURE__` lets a bundle that
 * never reads the list (every client site's JavaScript) drop it, so client bundles stay byte-identical.
 */
export const ADDABLE_PART_KINDS: readonly PartKind[] = /* @__PURE__ */ PART_KINDS.filter((kind) => kind !== "spacer");

/** The kinds that hold child parts: a box its content, a list the one template drawn per item. */
export const CONTAINER_KINDS: readonly PartKind[] = ["box", "list"];

/** A box's layout: «Στήλη», «Σειρά», «Πλέγμα» or «Ελεύθερο πλέγμα» (today's 12×24 canvas, D5). */
export const BOX_LAYOUTS = ["stack-v", "stack-h", "grid", "free"] as const;
export type BoxLayout = (typeof BOX_LAYOUTS)[number];

export const MIN_COLUMNS = 1;
export const MAX_COLUMNS = 6;

/** «Εσωτερικό» and «Απόσταση»: one spacing scale for padding and gap. */
export const SPACE_STEPS = ["none", "xs", "s", "m", "l", "xl"] as const;
export type SpaceStep = (typeof SPACE_STEPS)[number];

/** «Κενό»: the spacer's height (a spacer of no height is no spacer). */
export const SPACER_HEIGHTS = ["xs", "s", "m", "l", "xl"] as const;
export type SpacerHeight = (typeof SPACER_HEIGHTS)[number];

/** «Πλάτος»: full, today's `max-w-6xl`, `max-w-3xl` and `max-w-xl`. */
export const BOX_WIDTHS = ["full", "wide", "text", "narrow"] as const;
export type BoxWidth = (typeof BOX_WIDTHS)[number];

export const ALIGNS = ["start", "center", "end"] as const;
export type Align = (typeof ALIGNS)[number];

/** A row may also spread its items apart («between»). */
export const JUSTIFIES = ["start", "center", "end", "between"] as const;
export type Justify = (typeof JUSTIFIES)[number];

/** «Μέγεθος»: today's `SizeScope` sizes, the same CSS. */
export const BOX_SIZES = SECTION_SIZES;

/**
 * «Φόντο»: theme colour roles only (D3); each picks its own text colour, so no pair is chosen by hand. The last three
 * are the presets built from the site's colours (plan 62, `tone-colors.ts`), the same as a section's «Φόντο ενότητας».
 */
export const BACKGROUNDS = ["none", "page", "surface", "subtle", "accent", "tint", "fade", "glow"] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** «Χρώμα» of a text or icon. */
export const TEXT_COLORS = ["auto", "muted", "accent"] as const;
export type TextColor = (typeof TEXT_COLORS)[number];

export const BORDERS = ["none", "line"] as const;
export type Border = (typeof BORDERS)[number];

export const RADII = ["none", "s", "m", "l", "full"] as const;
export type Radius = (typeof RADII)[number];

export const SHADOWS = ["none", "soft"] as const;
export type Shadow = (typeof SHADOWS)[number];

/** «Γράμματα»: four steps inside the text role's own range. */
export const TEXT_SIZES = ["s", "m", "l", "xl"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const HOVERS = ["none", "lift", "glow"] as const;
export type Hover = (typeof HOVERS)[number];

/** «Εμφάνιση κατά την κύλιση»: today's `Reveal`. */
export const REVEALS = ["none", "fade-in"] as const;

/** A text's role. The heading level is computed from it, never chosen (§2.5). */
export const TEXT_ROLES = ["title", "subtitle", "kicker", "paragraph", "small"] as const;
export type TextRole = (typeof TEXT_ROLES)[number];

export const IMAGE_ASPECTS = ["auto", "1:1", "4:3", "16:9", "3:4"] as const;
export type ImageAspect = (typeof IMAGE_ASPECTS)[number];

export const IMAGE_FITS = ["cover", "contain"] as const;
export type ImageFit = (typeof IMAGE_FITS)[number];

/** A button's look: today's `Button` variants, plus a plain text link. */
export const BUTTON_LOOKS = ["primary", "outline", "quiet", "link"] as const;
export type ButtonLook = (typeof BUTTON_LOOKS)[number];

/** The site actions a button can lead to («Ραντεβού», «Κλήση»): the links every other button of the site uses. */
export const SITE_ACTION_TARGETS = ["book", "call"] as const;

/**
 * The icons a part may show, as `IconRef`s (`"lucide:<id>"`): a short list chosen for a practice's site, so the
 * editor offers a small picker and the preview's bundle carries only these (never the whole icon set).
 */
export const PART_ICONS = [
  "lucide:phone",
  "lucide:mail",
  "lucide:map-pin",
  "lucide:calendar-days",
  "lucide:clock",
  "lucide:star",
  "lucide:check",
  "lucide:heart",
  "lucide:stethoscope",
  "lucide:user",
  "lucide:users",
  "lucide:shield-check",
  "lucide:award",
  "lucide:graduation-cap",
  "lucide:info",
  "lucide:arrow-right",
  "lucide:message-circle",
  "lucide:globe",
  "lucide:house",
  "lucide:activity",
] as const;
export type PartIcon = (typeof PART_ICONS)[number];

/**
 * How a list draws its items: «Πλέγμα», «Στήλη», «Καρουζέλ» (one, two or three at a time, with arrows and a pause),
 * «Ακορντεόν» (each item opens under its title), «Συλλογή» (pictures that open full screen), «Καρτέλες» (one item
 * at a time under a row of titles). Plan 42 phase 2, D4 b.
 */
export const LIST_DISPLAYS = ["grid", "stack", "carousel", "accordion", "gallery", "tabs"] as const;
export type ListDisplay = (typeof LIST_DISPLAYS)[number];

/** The displays that show each item under its title: the template is a box whose first part is that title. */
export const TITLED_LIST_DISPLAYS: readonly ListDisplay[] = ["accordion", "tabs"];

/** The free grid's size: today's canvas (`layout-breakpoints.ts`). */
export { GRID_COLUMNS as FREE_GRID_COLUMNS, GRID_ROWS as FREE_GRID_ROWS } from "@/lib/layout-breakpoints";
