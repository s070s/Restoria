import { resolveSectionEntry } from "@/lib/content-resolve";
import { PART_SPECS } from "@/lib/field-specs/parts";
import type { LayoutPatch } from "@/lib/freeform-canvas";
import type { LayoutBreakpoint } from "@/lib/layout-breakpoints";
import { applyBuilderEdit, withPartPlace, withPartWords, type BuilderRefusal, type BuilderResult } from "@/lib/parts/builder-edits";
import { componentRoots } from "@/lib/parts/component-edits";
import type { PartChoice } from "@/lib/parts/new-part";
import { PART_TARGET_PREFIX } from "@/lib/parts/preview-targets";
import { REFUSAL_SENTENCES } from "./preview/parts-refusals";
import type { Part } from "@/lib/parts/schema";
import { PART_KINDS, PARTS_SECTION_TYPE, type PartKind } from "@/lib/parts/tokens";
import { findPart, propsWithRoot, storedRoot, type StyleDevice } from "@/lib/parts/tree-edit";
import type { Content } from "@/lib/schema";
import { updateSectionPropsByKey } from "@/lib/section-ops";
import { sectionKey } from "@/lib/section-keys";
import { ui } from "@/lib/ui-text";
import type { PreviewPartsMessage } from "./preview/protocol";

/*
 * The editor's side of the «Σύνθεση» builder in the preview (plan 42 phase 4, DESIGN §4.2): it applies what the
 * preview asks (`PREVIEW_PARTS`, a part's cell from the canvas, a text typed in place) to the document, words the
 * result, and keeps the parts clipboard (Ctrl+C / Ctrl+V). The tree changes themselves are `builder-edits.ts`'s.
 */

/** Part kind → its Greek name, for the preview's chip and path (it draws them through `ui()`). */
export const PART_NAMES: Readonly<Record<string, string>> = Object.fromEntries(PART_KINDS.map((kind) => [kind, PART_SPECS[kind].label]));

/** A part kind's name in the interface's language. */
export function partKindName(kind: PartKind): string {
  return ui(PART_SPECS[kind].label);
}

const DONE_SENTENCES: Readonly<Record<BuilderResult["done"], string>> = {
  added: "Προστέθηκε: {name}.",
  moved: "Μετακινήθηκε: {name}.",
  copied: "Έγινε διπλότυπο: {name}.",
  deleted: "Διαγράφηκε: {name}.",
  pasted: "Επικολλήθηκε: {name}.",
};

/** What a builder change did, as the sentence said and shown with «Αναίρεση». */
export function builderSentence(result: BuilderResult): string {
  return ui(DONE_SENTENCES[result.done], { name: partKindName(result.kind) });
}

/** A refused change, in plain words. */
export function refusalSentence(refusal: BuilderRefusal): string {
  return ui(REFUSAL_SENTENCES[refusal]);
}

/*
 * The clipboard of Ctrl+C / Ctrl+V: one copied part (and its children) at a time, for any «Σύνθεση» of the site open
 * in the editor. The editor empties it when it opens a site (`clearPartsClipboard`), so a part never travels to
 * another site's document.
 */
let copiedPart: Part | null = null;

export function copyPartToClipboard(part: Part) {
  copiedPart = structuredClone(part);
}

export function partsClipboard(): Part | null {
  return copiedPart;
}

export function clearPartsClipboard() {
  copiedPart = null;
}

type Entry = Content["pages"][number]["sections"][number];

/** The tree of a section the builder may change: an inline «Σύνθεση» or a detached copy, never a synced block. */
function builderRoot(content: Content, entry: Entry): Part | null {
  if ("$ref" in entry && entry.mode !== "copy") return null;
  const section = resolveSectionEntry(content, entry);
  if (section?.type !== PARTS_SECTION_TYPE) return null;
  return storedRoot(section.props);
}

/** The first picture, form and saved component of the site: what a new part of a kind that needs one starts with. */
export interface BuilderChoices {
  media: string | undefined;
  form: string | undefined;
  component: string | undefined;
}

/** The choice a new part of `kind` starts with: the site's first picture, form or component (none for the rest). */
export function choiceOf(choices: BuilderChoices): (kind: PartKind) => PartChoice {
  return (kind) => ({ value: kind === "image" ? choices.media : kind === "form" ? choices.form : kind === "use" ? choices.component : undefined });
}

/** What one builder message comes to: a new document and the part to select, a sentence only, or nothing. */
type PartsOutcome =
  | { kind: "change"; doc: Content; text: string; key: string; selected: string }
  | { kind: "said"; text: string; refused: boolean }
  | null;

/** The document after the builder message `message` on section `entry` of page `slug` (`PREVIEW_PARTS`). */
export function partsMessageOutcome(content: Content, slug: string, entry: Entry, message: Omit<PreviewPartsMessage, "source">, choices: BuilderChoices): PartsOutcome {
  const root = builderRoot(content, entry);
  if (!root) return null;
  if (message.op === "copy") {
    const part = message.part === undefined ? null : findPart(root, message.part);
    if (!part) return null;
    copyPartToClipboard(part);
    return { kind: "said", text: ui("Στο πρόχειρο: {name}.", { name: partKindName(part.kind) }), refused: false };
  }
  const result = applyBuilderEdit(root, { ...message, op: message.op }, { choice: choiceOf(choices), clipboard: partsClipboard(), components: componentRoots(content.blocks) });
  if (result === null) return null;
  if (typeof result === "string") return { kind: "said", text: refusalSentence(result), refused: true };
  const key = sectionKey(entry);
  const doc = updateSectionPropsByKey(content, slug, key, (props) => propsWithRoot(props, result.root));
  return { kind: "change", doc, text: builderSentence(result), key, selected: PART_TARGET_PREFIX + result.selected };
}

/** The canvas's screen sizes as the parts' devices. */
const DEVICE_OF: Readonly<Record<LayoutBreakpoint, StyleDevice>> = { desktop: "desktop", tablet: "tablet", mobile: "phone" };

/** A «Σύνθεση»'s props with part `id`'s free-grid cell for `breakpoint` (the canvas); the same props when unchanged. */
export function withPartPlaceProps(props: Record<string, unknown>, id: string, breakpoint: LayoutBreakpoint, patch: LayoutPatch): Record<string, unknown> {
  const root = storedRoot(props);
  if (!root) return props;
  const next = withPartPlace(root, id, DEVICE_OF[breakpoint], patch);
  return next === root ? props : propsWithRoot(props, next);
}

/** A «Σύνθεση»'s props with part `id`'s words typed in place; the same props for a part with none of its own. */
export function withPartWordsProps(props: Record<string, unknown>, id: string, locale: "el" | "en", value: string): Record<string, unknown> {
  const root = storedRoot(props);
  if (!root) return props;
  const next = withPartWords(root, id, locale, value);
  return next === root ? props : propsWithRoot(props, next);
}

/** The part a pick or an in-place edit names (`part:<id>`), or null. */
export function pickedPart(field: string | undefined): string | null {
  return field?.startsWith(PART_TARGET_PREFIX) ? field.slice(PART_TARGET_PREFIX.length) : null;
}
