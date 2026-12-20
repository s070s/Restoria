import { z } from "zod";
import { Animation } from "@/lib/animation/schema";
import { IMAGE_FRAMES } from "@/lib/image-frame";
import { isMediaFilePath, safeHref } from "@/lib/safe-urls";
import { isWindowsSafeName } from "@/lib/windows-names";
import { LIST_SOURCES } from "./bindings";
import { PARTS_LIMITS } from "./limits";
import { isBind } from "./values";
import {
  ALIGNS,
  BACKGROUNDS,
  BORDERS,
  BOX_LAYOUTS,
  BOX_SIZES,
  BOX_WIDTHS,
  BUTTON_LOOKS,
  COMPONENT_CATEGORIES,
  FREE_GRID_COLUMNS,
  FREE_GRID_ROWS,
  HOVERS,
  IMAGE_ASPECTS,
  IMAGE_FITS,
  JUSTIFIES,
  LIST_DISPLAYS,
  MAX_COLUMNS,
  MIN_COLUMNS,
  PART_ICONS,
  PARTS_VERSION,
  RADII,
  REVEALS,
  SHADOWS,
  SITE_ACTION_TARGETS,
  SPACE_STEPS,
  SPACER_HEIGHTS,
  TEXT_COLORS,
  TEXT_ROLES,
  TEXT_SIZES,
} from "./tokens";

/*
 * The part tree of a «Σύνθεση» section (plan 42 phase 2, DESIGN-PHASES-2-5 §2.7–§2.8): one strict object per part
 * kind, every style a token from `tokens.ts`, so a typo is reported instead of silently ignored. `src/lib/schema.ts`
 * runs `partsPropsIssues` on the props of every `parts` section and block (the section's `props` stay untyped
 * there, like every other section's); the checks that need the whole tree or the whole document are in
 * `checks.ts`.
 *
 * Self-contained on purpose (no import of `src/lib/schema.ts`, which imports this file): its own text pair, with
 * the length limit, and its own grid cell.
 */

/** A part's id: short, unique in its tree and stable (editor selection, instance overrides, React keys). */
const PartId = z
  .string()
  .max(PARTS_LIMITS.maxIdLength)
  .regex(/^[A-Za-z0-9_-]+$/, "a part id is latin letters, digits, - and _");

/** A value taken from the list item or the site: `{ "bind": "name" }` (checked against its source by `checks.ts`). */
export const Bind = z.object({ bind: z.string().min(1) }).strict();
export type Bind = z.infer<typeof Bind>;

// The value tests live in a zod-free module, so the editor can use them too (`values.ts`).
export { isBind };

const PlainText = z.string().max(PARTS_LIMITS.maxTextLength);

/**
 * A text in both languages. A plain string is accepted too: it is what the renderer receives once
 * `resolveSections` has put every `{el, en}` pair in the page's language, so the same schema reads the stored and
 * the drawn tree. The editor always writes the pair.
 */
const LocalizedText = z.object({ el: PlainText, en: PlainText }).strict();
const TextLiteral = z.union([LocalizedText, PlainText]);
const TextValue = z.union([TextLiteral, Bind]);
export type TextValue = z.infer<typeof TextValue>;


/** A file of the site's media library (`content/media/…` or a site path), never another site's address. */
const MediaPath = z.string().refine(isMediaFilePath, "a media path is content/media/… or a site path /…");

/*
 * A value a user may leave unfinished while building (sale audit D1): a picture not chosen, a link, video, form or
 * map address still being typed. Stored as typed (bounded), because one unfinished part must never stop the save;
 * the zod-free `editor-checks.ts` marks it «Σφάλμα», and the site leaves that «Σύνθεση» out until it is fixed
 * (`resolveSections`). The part components check every address again before they draw it.
 */
const UnfinishedValue = z.string().max(PARTS_LIMITS.maxTextLength);
const UnfinishedLinkTarget = z.object({ type: z.literal("link"), href: UnfinishedValue }).strict();

/** An icon of the parts' own short list, or a picture of the media library (a service's icon is one). */
const IconName = z.enum(PART_ICONS);
const IconValue = z.union([IconName, MediaPath, Bind]);

/** A link a visitor follows: a site page, http(s), mailto, tel or an #anchor (`safeHref`). */
const SafeHref = z.string().refine((value) => safeHref(value) !== undefined, "a link is a site path, http(s), mailto, tel or #anchor");

/** Where a button or a clickable box leads: a link, a pop-up block, or one of the site's own actions. */
const LinkTarget = z.object({ type: z.literal("link"), href: SafeHref }).strict();
const PopupTarget = z.object({ type: z.literal("popup"), block: z.string().min(1) }).strict();
const ActionTarget = z.object({ type: z.literal("action"), action: z.enum(SITE_ACTION_TARGETS) }).strict();
const Target = z.union([z.discriminatedUnion("type", [LinkTarget, PopupTarget, ActionTarget]), Bind]);
export type Target = z.infer<typeof Target>;
/** A button's or a box's own target: its link may be unfinished (`UnfinishedValue`); an instance's stays strict. */
const PartTarget = z.union([z.discriminatedUnion("type", [UnfinishedLinkTarget, PopupTarget, ActionTarget]), Bind]);

/** A cell of the free grid (0-based column and row, then the span), the same grid as «Ελεύθερη διάταξη». */
const Cell = z
  .object({
    x: z.number().int().min(0).max(FREE_GRID_COLUMNS - 1),
    y: z.number().int().min(0).max(FREE_GRID_ROWS - 1),
    w: z.number().int().min(1).max(FREE_GRID_COLUMNS),
    h: z.number().int().min(1).max(FREE_GRID_ROWS),
  })
  .strict();

/** A child's place inside an «Ελεύθερο πλέγμα» box, per device; a device without one takes the full width. */
const Place = z.object({ desktop: Cell.optional(), tablet: Cell.optional(), phone: Cell.optional() }).strict();
export type Place = z.infer<typeof Place>;

const Columns = z.number().int().min(MIN_COLUMNS).max(MAX_COLUMNS);

/* The tokens, one schema each, shared by the style objects and the per-device overrides below. */
const hidden = z.boolean().optional();
const padding = z.enum(SPACE_STEPS).optional();
const gap = z.enum(SPACE_STEPS).optional();
const width = z.enum(BOX_WIDTHS).optional();
const align = z.enum(ALIGNS).optional();
const justify = z.enum(JUSTIFIES).optional();
const size = z.enum(BOX_SIZES).optional();
const textSize = z.enum(TEXT_SIZES).optional();
const textColor = z.enum(TEXT_COLORS).optional();
const layout = z.enum(BOX_LAYOUTS).optional();
const columns = Columns.optional();
/** «Απόσταση πάνω» / «Απόσταση κάτω» (plan 62 Phase 5): a part's room above and below it, every kind but the spacer. */
const around = { spaceAbove: z.enum(SPACE_STEPS).optional(), spaceBelow: z.enum(SPACE_STEPS).optional() };
/** RS-ANIM-02: a part's `animation` (src/lib/animation/schema.ts), on the eleven visible kinds; optional and never defaulted. `hover` and `reveal` of `frame` stay valid. */
const animated = { animation: Animation.optional() };
const frame = {
  border: z.enum(BORDERS).optional(),
  radius: z.enum(RADII).optional(),
  shadow: z.enum(SHADOWS).optional(),
  hover: z.enum(HOVERS).optional(),
  reveal: z.enum(REVEALS).optional(),
};

/** Only layout-type tokens may differ per device (D2); content never does. */
const HiddenOnly = z.object({ hidden }).strict();
/** What a part with no other per-device token may change per device: its hiding and its room above and below. */
const HiddenAround = z.object({ hidden, ...around }).strict();
/** The style of a video, map, form or divider: `HiddenAround` and its animation. */
const AnimatedHiddenAround = z.object({ hidden, ...around, ...animated }).strict();
const BoxOverride = z.object({ layout, columns, gap, padding, width, align, justify, hidden, ...around }).strict();
/** The phone may also change the size (the size scope has a phone edge only) and reverse a row of two. */
const BoxPhoneOverride = BoxOverride.extend({ size, reverse: z.boolean().optional() }).strict();
const TextOverride = z.object({ align, textSize, hidden, ...around }).strict();
const RichOverride = z.object({ align, hidden, ...around }).strict();
const ButtonOverride = z.object({ padding, hidden, ...around }).strict();
const ListOverride = z.object({ columns, gap, hidden, ...around }).strict();
const SpacerOverride = z.object({ height: z.enum(SPACER_HEIGHTS).optional(), hidden }).strict();

/** One item a list stores itself («Δικά της»): the same fields its parts bind to (`OWN_ITEM_FIELDS`). */
const OwnItem = z
  .object({
    title: TextLiteral.optional(),
    text: TextLiteral.optional(),
    image: MediaPath.nullable().optional(),
    alt: TextLiteral.optional(),
    href: SafeHref.optional(),
    icon: z.union([IconName, MediaPath]).optional(),
    label: TextLiteral.optional(),
  })
  .strict();

/** The text, image and link changes a `use` part may make to its component's parts, by part id (D12). */
const UseOverride = z
  .object({ text: TextLiteral.optional(), label: TextLiteral.optional(), alt: TextLiteral.optional(), src: MediaPath.optional(), target: Target.optional() })
  .strict();

/** What every part has: its id, and its place when its box is a free grid. */
const base = { id: PartId, place: Place.optional() };

/*
 * The two containers are declared twice: their own fields first (`boxShape`, `listShape`), whose types TypeScript
 * infers without recursion, then with `children`, typed by the hand-joined `Part` type below. A schema that
 * referred to itself directly would leave TypeScript with no type to start from.
 */
const boxShape = {
  ...base,
  kind: z.literal("box"),
  props: z.object({ layout, columns, link: PartTarget.optional() }).strict().optional(),
  style: z.object({ padding, gap, width, align, justify, size, background: z.enum(BACKGROUNDS).optional(), ...frame, hidden, ...around, ...animated }).strict().optional(),
  tablet: BoxOverride.optional(),
  phone: BoxPhoneOverride.optional(),
};
const BoxFields = z.object(boxShape);

// `strictObject`, not `.object().strict()`: `.strict()` would read the `children` getter before `Part` exists.
const BoxPart = z.strictObject({
  ...boxShape,
  get children(): z.ZodOptional<z.ZodArray<z.ZodType<Part>>> {
    return z.array(Part).optional();
  },
});

const TextPart = z
  .object({
    ...base,
    kind: z.literal("text"),
    props: z.object({ text: TextValue, role: z.enum(TEXT_ROLES).optional() }).strict(),
    style: z.object({ align, textColor, textSize, hidden, ...around, ...animated }).strict().optional(),
    tablet: TextOverride.optional(),
    phone: TextOverride.optional(),
  })
  .strict();

const RichPart = z
  .object({
    ...base,
    kind: z.literal("rich"),
    props: z.object({ text: TextValue }).strict(),
    style: z.object({ align, textColor, hidden, ...around, ...animated }).strict().optional(),
    tablet: RichOverride.optional(),
    phone: RichOverride.optional(),
  })
  .strict();

const ImagePart = z
  .object({
    ...base,
    kind: z.literal("image"),
    props: z
      .object({
        src: z.union([UnfinishedValue, Bind]),
        alt: TextValue.optional(),
        decorative: z.boolean().optional(),
        aspect: z.enum(IMAGE_ASPECTS).optional(),
        fit: z.enum(IMAGE_FITS).optional(),
        // «Ελεύθερη» (IMAGE-FRAME-DESIGN §3.4): never written by default; an engine without this key refuses the tree (publish check `image_frame_engine_too_old`).
        srcFrame: z.enum(IMAGE_FRAMES).optional(),
      })
      // §2.5: a description, or the explicit «Διακοσμητική» switch, is asked for by `editor-checks.ts` (D1).
      .strict(),
    style: z.object({ ...frame, hidden, ...around, ...animated }).strict().optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

const ButtonPart = z
  .object({
    ...base,
    kind: z.literal("button"),
    props: z
      .object({ label: TextValue, target: PartTarget, look: z.enum(BUTTON_LOOKS).optional(), icon: IconValue.optional() })
      // §2.5: a visible label (the icon alone names nothing) is asked for by `editor-checks.ts` (D1).
      .strict(),
    style: z.object({ padding, hidden, ...around, ...animated }).strict().optional(),
    tablet: ButtonOverride.optional(),
    phone: ButtonOverride.optional(),
  })
  .strict();

const IconPart = z
  .object({
    ...base,
    kind: z.literal("icon"),
    props: z.object({ icon: IconValue, label: TextValue.optional() }).strict(),
    style: z.object({ textColor, hidden, ...around, ...animated }).strict().optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

const listShape = {
  ...base,
  kind: z.literal("list"),
  props: z
    .object({
      source: z.enum(LIST_SOURCES),
      limit: z.number().int().min(1).max(PARTS_LIMITS.maxListItems).optional(),
      display: z.enum(LIST_DISPLAYS).optional(),
      columns,
      empty: TextValue.optional(),
      // The name a screen reader gives a carousel or a row of tabs (a carousel without one is «Εναλλασσόμενη προβολή»).
      label: TextValue.optional(),
      items: z.array(OwnItem).max(PARTS_LIMITS.maxListItems).optional(),
    })
    .strict(),
  style: z.object({ gap, hidden, ...around, ...animated }).strict().optional(),
  tablet: ListOverride.optional(),
  phone: ListOverride.optional(),
};
const ListFields = z.object(listShape);

const ListPart = z.strictObject({
  ...listShape,
  get children(): z.ZodOptional<z.ZodArray<z.ZodType<Part>>> {
    return z.array(Part).optional();
  },
});

const VideoPart = z
  .object({
    ...base,
    kind: z.literal("video"),
    props: z.object({ url: z.union([UnfinishedValue, Bind]), poster: MediaPath.optional(), captions: MediaPath.optional() }).strict(),
    style: AnimatedHiddenAround.optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

const MapPart = z
  .object({
    ...base,
    kind: z.literal("map"),
    // No address of its own: the site's map (`map-embed`'s), unless a Google embed address is pasted.
    props: z
      .object({ embedUrl: UnfinishedValue.optional() })
      .strict()
      .optional(),
    style: AnimatedHiddenAround.optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

const FormPart = z
  .object({
    ...base,
    kind: z.literal("form"),
    props: z
      .object({
        formId: UnfinishedValue,
        consentText: TextValue.optional(),
        // The notice shown while the site's form delivery is off (the `contact-form` section's own).
        disabledNotice: TextValue.optional(),
      })
      .strict(),
    style: AnimatedHiddenAround.optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

const DividerPart = z
  .object({
    ...base,
    kind: z.literal("divider"),
    props: z.object({}).strict().optional(),
    style: AnimatedHiddenAround.optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

const SpacerPart = z
  .object({
    ...base,
    kind: z.literal("spacer"),
    props: z.object({ height: z.enum(SPACER_HEIGHTS) }).strict(),
    style: HiddenOnly.optional(),
    tablet: SpacerOverride.optional(),
    phone: SpacerOverride.optional(),
  })
  .strict();

const UsePart = z
  .object({
    ...base,
    kind: z.literal("use"),
    props: z.object({ component: z.string().min(1), overrides: z.record(PartId, UseOverride).optional() }).strict(),
    style: HiddenAround.optional(),
    tablet: HiddenAround.optional(),
    phone: HiddenAround.optional(),
  })
  .strict();

export type BoxPart = z.infer<typeof BoxFields> & { children?: Part[] };
export type ListPart = z.infer<typeof ListFields> & { children?: Part[] };
export type DividerPart = z.infer<typeof DividerPart>;
/** One building part («Δομικό στοιχείο»), any kind; boxes and lists hold children. */
export type Part =
  | BoxPart
  | TextPart
  | RichPart
  | ImagePart
  | ButtonPart
  | IconPart
  | ListPart
  | VideoPart
  | MapPart
  | FormPart
  | DividerPart
  | SpacerPart
  | UsePart;

export const Part: z.ZodType<Part> = z.discriminatedUnion("kind", [
  BoxPart,
  TextPart,
  RichPart,
  ImagePart,
  ButtonPart,
  IconPart,
  ListPart,
  VideoPart,
  MapPart,
  FormPart,
  DividerPart,
  SpacerPart,
  UsePart,
]);
export type TextPart = z.infer<typeof TextPart>;
export type RichPart = z.infer<typeof RichPart>;
export type ImagePart = z.infer<typeof ImagePart>;
export type ButtonPart = z.infer<typeof ButtonPart>;
export type IconPart = z.infer<typeof IconPart>;
export type VideoPart = z.infer<typeof VideoPart>;
export type MapPart = z.infer<typeof MapPart>;
export type FormPart = z.infer<typeof FormPart>;
export type SpacerPart = z.infer<typeof SpacerPart>;
export type UsePart = z.infer<typeof UsePart>;
type OwnItem = z.infer<typeof OwnItem>;

/** A component of the Owner's library: its folder `data/library/components/<id>/` (lower-case latin, digits, -). */
export const LibraryComponentId = z
  .string()
  .max(PARTS_LIMITS.maxIdLength)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "a library component id is lower-case latin letters, digits and -")
  .refine(isWindowsSafeName, "a library component id is not a Windows device name (aux, con, nul, prn, com0-9, lpt0-9, also with ¹ ² ³)");

const VersionNumber = z.number().int().min(1);

/**
 * What makes a `parts` block a saved component («Στοιχείο», plan 42 phase 4, DESIGN §4.3): its name, category and
 * version, and — when it came from the Owner's library — the library component and the version it was copied from.
 */
export const ComponentInfo = z
  .object({
    name: z.string().min(1).max(PARTS_LIMITS.maxComponentNameLength).regex(/\S/, "a component's name says something"),
    category: z.enum(COMPONENT_CATEGORIES),
    version: VersionNumber,
    from: z.object({ id: LibraryComponentId, version: VersionNumber }).strict().optional(),
  })
  .strict();
export type ComponentInfo = z.infer<typeof ComponentInfo>;

/**
 * A «Σύνθεση» section's (or block's) props: the format version and the root box. Both may be missing on a section
 * just added, which draws nothing until a part is added; a stored tree always says its version. A saved component
 * (a `parts` block) also says what it is (`component`).
 */
export const PartsProps = z
  .object({ partsVersion: z.literal(PARTS_VERSION).optional(), root: Part.optional(), component: ComponentInfo.optional() })
  .strict()
  .refine((props) => props.root === undefined || props.partsVersion !== undefined, {
    message: `a stored part tree says its format version (partsVersion: ${PARTS_VERSION})`,
    path: ["partsVersion"],
  });
export type PartsProps = z.infer<typeof PartsProps>;
