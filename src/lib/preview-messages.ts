import {
  PREVIEW_ACTION,
  PREVIEW_CONTENT,
  PREVIEW_HEIGHT,
  PREVIEW_INLINE_COMMIT,
  PREVIEW_KEY,
  PREVIEW_LAYOUT,
  PREVIEW_LOCALE,
  PREVIEW_NAVIGATE,
  PREVIEW_PARTS,
  PREVIEW_PICK,
  PREVIEW_READY,
  PREVIEW_REPLAY,
  PREVIEW_SELECT,
  LAYOUT_PHASES,
  PARTS_OPS,
  SECTION_ACTIONS,
  type EditorShortcut,
  type LayoutPhase,
  type PreviewActionMessage,
  type PreviewContentMessage,
  type PreviewEditorState,
  type PreviewHeightMessage,
  type PreviewInlineCommitMessage,
  type PreviewKeyMessage,
  type PreviewLayoutMessage,
  type PreviewLocaleMessage,
  type PreviewNavigateMessage,
  type PartsOp,
  type PreviewPartsMessage,
  type PreviewPickMessage,
  type PreviewReadyMessage,
  type PreviewReplayMessage,
  type PreviewSelectMessage,
  type SectionAction,
} from "@/app/admin/preview/protocol";
import type { EditorLocale } from "@/app/admin/locale-context";
import { EDITOR_SHORTCUTS } from "@/lib/editor-shortcuts";
import { isLayoutBreakpoint, readLayoutPatch } from "@/lib/freeform-canvas";
import type { MediaDimensionsMap } from "@/lib/media-optimize";
import type { Content } from "@/lib/schema";
import { isRecord } from "@/lib/is-record";
import { PART_KINDS } from "@/lib/parts/tokens";

/**
 * Runtime validators for every `postMessage` between `/admin` (`live-preview.tsx`) and its preview frame
 * (`preview/PreviewApp.tsx`), plan 34 DESIGN §3.5. Both sides already check `event.origin` (and the source
 * window); these add the shape, so a message from anything else on the page — an extension, devtools, a
 * stale tab's code — is ignored instead of trusted: a foreign `source` tag, a wrong type, an index that is
 * not a whole number, an action or a key command the editor does not know.
 *
 * Each reader returns a fresh object holding only the known fields (the content document itself is passed
 * through by reference: it comes from the same-origin editor and is checked only for its outline, since a
 * full schema parse on every keystroke would cost more than it guards).
 */

export { SECTION_ACTIONS };

/** Parent → child. */
type ParentMessage = PreviewContentMessage | PreviewSelectMessage | PreviewReplayMessage;
/** Child → parent. */
export type ChildMessage =
  | PreviewReadyMessage
  | PreviewHeightMessage
  | PreviewNavigateMessage
  | PreviewLocaleMessage
  | PreviewPickMessage
  | PreviewActionMessage
  | PreviewInlineCommitMessage
  | PreviewKeyMessage
  | PreviewLayoutMessage
  | PreviewPartsMessage;

/** Upper bounds that no real message comes near. */
const MAX_INDEX = 100_000;
const MAX_NAME = 200;
const MAX_HEIGHT = 1_000_000;
/** The longest in-place text edit a message may carry (`PREVIEW_INLINE_COMMIT`). */
export const MAX_INLINE_TEXT = 20_000;
const MAX_TEXT = MAX_INLINE_TEXT;

/**
 * Whether an in-place text edit fits in one message. The frame checks before it sends, so a longer text is
 * never dropped silently by the editor's validator: the frame says so and points at the field instead (A-12).
 */
export function inlineTextFits(value: string): boolean {
  return value.length <= MAX_INLINE_TEXT;
}

function isIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_INDEX;
}

function isName(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_NAME;
}

function isLocale(value: unknown): value is EditorLocale {
  return value === "el" || value === "en";
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === "string");
}

function isStringListRecord(value: unknown): value is Record<string, string[]> {
  return isRecord(value) && Object.values(value).every(isStringList);
}

/** A positive, finite pixel count. */
function isPixelCount(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** A `mediaSizes` map: `content/media/…` paths, each with a finite, positive width and height. */
function isMediaSizes(value: unknown): value is MediaDimensionsMap {
  return (
    isRecord(value) &&
    Object.entries(value).every(([key, size]) => key.startsWith("content/media/") && isRecord(size) && isPixelCount(size.width) && isPixelCount(size.height))
  );
}

/** A same-origin base path (`/restoria/sites/x/media/`), or null. Never another origin (`//host`, `http:`). */
function isBase(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && value.startsWith("/") && !/^\/[/\\]/.test(value));
}

/** Optional `field`/`item` of a pick or a selection: absent, or valid. */
function optionalTarget(data: Record<string, unknown>): { field?: string; item?: number } | null {
  if (data.field !== undefined && !isName(data.field)) return null;
  if (data.item !== undefined && !isIndex(data.item)) return null;
  return {
    ...(data.field !== undefined ? { field: data.field as string } : {}),
    ...(data.item !== undefined ? { item: data.item as number } : {}),
  };
}

export function readEditorState(value: unknown): PreviewEditorState | null {
  if (!isRecord(value)) return null;
  const { editable, showOutlines, scale, keys, labels, inlineFields, mediaFields, emptyHints } = value;
  if (typeof editable !== "boolean" || typeof showOutlines !== "boolean") return null;
  if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0 || scale > 1) return null;
  if (!isStringList(keys) || !isStringListRecord(inlineFields) || !isStringListRecord(mediaFields)) return null;
  if (!isStringRecord(emptyHints)) return null;
  // The outline names of the sections (task 36-3): optional, the canvas toolbar falls back to the type's label.
  if (labels !== undefined && !isStringList(labels)) return null;
  // Plan 42 phase 4's builder fields: optional, so an older editor's state still passes.
  const { builder, partNames, bare, controlsAtTop } = value;
  if (builder !== undefined && typeof builder !== "boolean") return null;
  if (partNames !== undefined && !isStringRecord(partNames)) return null;
  if (bare !== undefined && typeof bare !== "boolean") return null;
  // EDITOR2-03: under 900 px the frame puts its bottom-fixed chrome at the top; optional like the builder's fields.
  if (controlsAtTop !== undefined && typeof controlsAtTop !== "boolean") return null;
  return {
    editable,
    showOutlines,
    scale,
    keys,
    inlineFields,
    mediaFields,
    emptyHints,
    ...(labels !== undefined ? { labels } : {}),
    ...(builder !== undefined ? { builder } : {}),
    ...(partNames !== undefined ? { partNames } : {}),
    ...(bare !== undefined ? { bare } : {}),
    ...(controlsAtTop !== undefined ? { controlsAtTop } : {}),
  };
}

/** A parent → child message (`PREVIEW_CONTENT`, `PREVIEW_SELECT` or `PREVIEW_REPLAY`), or null for anything else. */
export function readParentMessage(data: unknown): ParentMessage | null {
  if (!isRecord(data)) return null;
  if (data.source === PREVIEW_CONTENT) {
    const { content, activePageSlug, servicePage, locale, stagedMedia, mediaSizes, mediaBase, publicBase, liveFonts } = data;
    if (!isRecord(content) || !Array.isArray(content.pages)) return null;
    if (activePageSlug !== undefined && typeof activePageSlug !== "string") return null;
    if (servicePage !== undefined && !isName(servicePage)) return null;
    if (!isLocale(locale) || !isStringRecord(stagedMedia)) return null;
    if (mediaSizes !== undefined && !isMediaSizes(mediaSizes)) return null;
    if (!isBase(mediaBase) || !isBase(publicBase) || typeof liveFonts !== "boolean") return null;
    const editor = readEditorState(data.editor);
    if (!editor) return null;
    return {
      source: PREVIEW_CONTENT,
      content: content as unknown as Content,
      activePageSlug,
      ...(servicePage !== undefined ? { servicePage } : {}),
      locale,
      stagedMedia,
      ...(mediaSizes !== undefined ? { mediaSizes } : {}),
      mediaBase,
      publicBase,
      liveFonts,
      editor,
    };
  }
  if (data.source === PREVIEW_SELECT) {
    if (data.index !== null && !isIndex(data.index)) return null;
    if (typeof data.scroll !== "boolean") return null;
    const target = optionalTarget(data);
    if (!target) return null;
    return { source: PREVIEW_SELECT, index: data.index, scroll: data.scroll, ...target };
  }
  if (data.source === PREVIEW_REPLAY) {
    if (!isIndex(data.index)) return null;
    if (data.part !== undefined && !isName(data.part)) return null;
    return { source: PREVIEW_REPLAY, index: data.index, ...(data.part !== undefined ? { part: data.part } : {}) };
  }
  return null;
}

/** A child → parent message, or null for anything else. */
export function readChildMessage(data: unknown): ChildMessage | null {
  if (!isRecord(data)) return null;
  switch (data.source) {
    case PREVIEW_READY:
      return { source: PREVIEW_READY };
    case PREVIEW_HEIGHT:
      return typeof data.height === "number" && Number.isFinite(data.height) && data.height >= 0 && data.height <= MAX_HEIGHT
        ? { source: PREVIEW_HEIGHT, height: data.height }
        : null;
    case PREVIEW_NAVIGATE: {
      if (!isName(data.slug)) return null;
      if (data.hash !== undefined && !(typeof data.hash === "string" && data.hash.startsWith("#") && data.hash.length <= MAX_NAME)) {
        return null;
      }
      if (data.service !== undefined && !isName(data.service)) return null;
      return {
        source: PREVIEW_NAVIGATE,
        slug: data.slug,
        ...(data.hash !== undefined ? { hash: data.hash as string } : {}),
        ...(data.service !== undefined ? { service: data.service } : {}),
      };
    }
    case PREVIEW_LOCALE:
      return isLocale(data.locale) ? { source: PREVIEW_LOCALE, locale: data.locale } : null;
    case PREVIEW_PICK: {
      if (!isIndex(data.index)) return null;
      const target = optionalTarget(data);
      return target
        ? {
            source: PREVIEW_PICK,
            index: data.index,
            ...target,
            ...(data.keepPane === true ? { keepPane: true as const } : {}),
            ...(data.mode === "edit" ? { mode: "edit" as const } : {}),
          }
        : null;
    }
    case PREVIEW_ACTION:
      if (!isIndex(data.index) || !(SECTION_ACTIONS as readonly string[]).includes(data.action as string)) return null;
      return { source: PREVIEW_ACTION, index: data.index, action: data.action as SectionAction };
    case PREVIEW_INLINE_COMMIT:
      if (!isIndex(data.index) || !isName(data.field) || !isLocale(data.locale)) return null;
      if (typeof data.value !== "string" || data.value.length > MAX_TEXT) return null;
      return { source: PREVIEW_INLINE_COMMIT, index: data.index, field: data.field, locale: data.locale, value: data.value };
    case PREVIEW_KEY:
      if (!EDITOR_SHORTCUTS.includes(data.action as EditorShortcut)) return null;
      return { source: PREVIEW_KEY, action: data.action as EditorShortcut };
    case PREVIEW_LAYOUT: {
      if (!isIndex(data.index) || !isIndex(data.element) || !isLayoutBreakpoint(data.breakpoint) || !isIndex(data.gesture)) return null;
      if (!(LAYOUT_PHASES as readonly unknown[]).includes(data.phase)) return null;
      const patch = readLayoutPatch(data.patch);
      if (!patch) return null;
      if (data.part !== undefined && !isName(data.part)) return null;
      const phase = data.phase as LayoutPhase;
      const part = data.part !== undefined ? { part: data.part as string } : {};
      return { source: PREVIEW_LAYOUT, index: data.index, element: data.element, ...part, breakpoint: data.breakpoint, gesture: data.gesture, phase, patch };
    }
    case PREVIEW_PARTS:
      return readPartsMessage(data);
    default:
      return null;
  }
}

/** A builder message (`PREVIEW_PARTS`): a known op and kind, names and a place that are names and indexes. */
function readPartsMessage(data: Record<string, unknown>): PreviewPartsMessage | null {
  if (!isIndex(data.index) || !(PARTS_OPS as readonly unknown[]).includes(data.op)) return null;
  if (data.part !== undefined && !isName(data.part)) return null;
  if (data.parent !== undefined && !isName(data.parent)) return null;
  if (data.at !== undefined && !isIndex(data.at)) return null;
  if (data.kind !== undefined && !(PART_KINDS as readonly unknown[]).includes(data.kind)) return null;
  return {
    source: PREVIEW_PARTS,
    index: data.index,
    op: data.op as PartsOp,
    ...(data.part !== undefined ? { part: data.part as string } : {}),
    ...(data.kind !== undefined ? { kind: data.kind as string } : {}),
    ...(data.parent !== undefined ? { parent: data.parent as string } : {}),
    ...(data.at !== undefined ? { at: data.at as number } : {}),
  };
}
