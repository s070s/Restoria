/*
 * The frame choice of a chosen image (IMAGE-FRAME-DESIGN §3.1): an option beside an image picker, never applied by
 * itself. The stored value sits next to the image's own key (`portrait` → `portraitFrame`), only ever as "free" or
 * "plain"; absent means framed, today's look.
 *
 * "plain" («Χωρίς φόντο», IMAGE-FRAME-DESIGN §13) keeps the framed box exactly (size, shape, clip, scaling) and drops only
 * its background fill. Where a framed box has no background today (audiobook cover, parts image, freeform pictures),
 * "plain" draws exactly as framed, so those drawers read nothing.
 *
 * No import at all, zod included: the editor's bundle reaches this file, and `admin-imports.test.ts` keeps zod out of it.
 * The schemas that store the key (`schema.ts`, `parts/schema.ts`) build their optional enum with `z.enum(IMAGE_FRAMES)`.
 */

/** Stored only as an optional key: absent = "framed" (never defaulted in storage). */
export const IMAGE_FRAMES = ["framed", "free", "plain"] as const;
type ImageFrameValue = (typeof IMAGE_FRAMES)[number];
/** What the editor stores: "framed" is the absence of the key. */
export type ChosenFrame = Exclude<ImageFrameValue, "framed">;

/**
 * The stored word of «Χωρίς φόντο»: the framed box without its background fill. The publish check asks an older engine
 * whether its `image-frame.ts` contains the name `PLAIN_FRAME` (`site-checks.ts`): this is the probe marker, do not rename it.
 */
export const PLAIN_FRAME = "plain";

/** The sibling key that holds an image key's frame: `portrait` → `portraitFrame`. */
export function frameKey(imageKey: string): string {
  return `${imageKey}Frame`;
}

/** Untyped content (section props, freeform props, list rows): only the exact string "free" is free. */
export function isFreeFrame(value: unknown): boolean {
  return value === "free";
}

/** Untyped content: only the exact string "plain" is the framed box without its background. */
export function isPlainFrame(value: unknown): boolean {
  return value === PLAIN_FRAME;
}

/** The background fills of the framed boxes (`bg-muted/40` of the portraits and the gallery, `bg-gold/10` of the services' panels). */
const FRAME_BACKGROUND_CLASSES: ReadonlySet<string> = new Set(["bg-muted/40", "bg-gold/10"]);

/** A framed box's classes minus its background fill (every other token stays, in order), for «Χωρίς φόντο». */
export function withoutFrameBackground(classes: string): string {
  return classes
    .split(/\s+/)
    .filter((token) => token !== "" && !FRAME_BACKGROUND_CLASSES.has(token))
    .join(" ");
}

/** Where a document holds a free or plain frame: in a parts `image` (`srcFrame`), or in any other place (section props, freeform, services). */
interface FreeFrameUses {
  parts: boolean;
  other: boolean;
  /** Some `*Frame` is exactly «free» (a parts `srcFrame: "framed"` or `"plain"` is `parts` but not `free`: «plain» keeps its frame). */
  free: boolean;
}

/**
 * Where a document holds «plain»: an engine that knows «free» but not «plain» refuses it in a parts image (`plainParts`) and in
 * the typed `practice.services[].imageFrame/iconFrame` (`plainTyped`), and silently draws every other key framed (`plainOther`).
 */
interface PlainFrameUses {
  plainParts: boolean;
  plainTyped: boolean;
  plainOther: boolean;
}

type FrameUses = FreeFrameUses & PlainFrameUses;

/** Where the walker is: inside a parts image's `props`, or on the way to a `practice.services` row (whose keys are typed). */
type WalkContext = "parts" | "practice" | "services" | "serviceRow" | "none";

/** The typed keys of a `practice.services` row (an enum in the engine's `schema.ts`). */
const TYPED_SERVICE_FRAME_KEYS: readonly string[] = ["imageFrame", "iconFrame"];

/** A plain object of the stored document (the walker reads untyped JSON). */
function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

const FRAME_SUFFIX = "Frame";

/** Looks for `*Frame: "free"` or `"plain"` below `node`; `context` says where the walker is: inside a parts image's `props` (where `srcFrame` is the parts key) or on the way to a `practice.services` row (whose `imageFrame`/`iconFrame` are typed). */
function collectFreeFrames(node: unknown, context: WalkContext, uses: FrameUses): void {
  if (Array.isArray(node)) {
    // The rows of `practice.services` are typed; every other array's items are plain untyped content.
    for (const item of node) collectFreeFrames(item, context === "services" ? "serviceRow" : "none", uses);
    return;
  }
  const record = recordOf(node);
  if (record === null) return;
  const isPartsImage = record.kind === "image" && recordOf(record.props) !== null;
  for (const [key, value] of Object.entries(record)) {
    // Any string `srcFrame` of a parts image fails an older engine's strict parts schema, not only «free».
    if (context === "parts" && key === frameKey("src") && typeof value === "string") {
      uses.parts = true;
      if (value === "free") uses.free = true;
      if (value === PLAIN_FRAME) uses.plainParts = true;
      continue;
    }
    if ((value === "free" || value === PLAIN_FRAME) && key.length > FRAME_SUFFIX.length && key.endsWith(FRAME_SUFFIX)) {
      uses.other = true;
      if (value === "free") uses.free = true;
      if (value === PLAIN_FRAME && context === "serviceRow" && TYPED_SERVICE_FRAME_KEYS.includes(key)) uses.plainTyped = true;
      else if (value === PLAIN_FRAME) uses.plainOther = true;
      continue;
    }
    collectFreeFrames(value, childContext(context, key, isPartsImage), uses);
  }
}

/** The context of the value stored under `key`. */
function childContext(context: WalkContext, key: string, isPartsImage: boolean): WalkContext {
  if (isPartsImage && key === "props") return "parts";
  if (key === "practice") return "practice";
  if (context === "practice" && key === "services") return "services";
  return "none";
}

function walkFrames(content: unknown): FrameUses {
  const uses: FrameUses = { parts: false, other: false, free: false, plainParts: false, plainTyped: false, plainOther: false };
  collectFreeFrames(content, "none", uses);
  return uses;
}

/**
 * Whether a stored document sets any frame to «Ελεύθερη» or «Χωρίς φόντο»: `parts` for a parts image (its `srcFrame` fails the strict
 * parts schema of an engine without this feature), `other` for every other key (an older engine ignores them and draws
 * the image framed). It walks the whole document, so page sections, blocks, nested parts trees, freeform elements and
 * rows, and `practice.services` are all covered.
 */
export function freeFrameUses(content: unknown): FreeFrameUses {
  const { parts, other, free } = walkFrames(content);
  return { parts, other, free };
}

/** Where a stored document sets «Χωρίς φόντο» (see `PlainFrameUses`): what an engine that knows «free» but not «plain» refuses or ignores. */
export function plainFrameUses(content: unknown): PlainFrameUses {
  const { plainParts, plainTyped, plainOther } = walkFrames(content);
  return { plainParts, plainTyped, plainOther };
}
