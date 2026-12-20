"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { Fragment, useContext, useEffect, useEffectEvent, useId, useRef, useState, type ContextType, type KeyboardEvent, type ReactNode } from "react";
import { partHost, partKind, partOwner, shownPartAnimation, withPartAnimation } from "@/lib/animation/edit";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { PART_SPECS, PARTS_SPECS, type PartContentField, type PartStyleField } from "@/lib/field-specs/parts";
import { isFreeFrame } from "@/lib/image-frame";
import { isRecord } from "@/lib/is-record";
import { applyBuilderEdit, builderKey, type BuilderEdit, type BuilderRefusal } from "@/lib/parts/builder-edits";
import { isApplePlatform } from "@/lib/editor-shortcuts";
import { partProblem, treeProblems, treeWarnings, type PartProblem, type PartWarning } from "@/lib/parts/editor-checks";
import { PART_NEEDS } from "@/lib/parts/new-part";
import { detachInstance, instanceParts, overrideProp, setOverrideValue, type InstancePart } from "@/lib/parts/component-edits";
import { PART_TARGET_PREFIX } from "@/lib/parts/preview-targets";
import { REFUSAL_SENTENCES } from "./preview/parts-refusals";
import { backgroundShortfall, isLargeText, textColorShortfall, treeContrastProblems, type ContrastShortfall, type PartContrastProblem } from "@/lib/parts/role-contrast";
import { applyStyleSet, STYLE_SETS, styleSetMatches, styleSetRefusal, type StyleSetRefusal } from "@/lib/parts/style-sets";
import type { Part, Place, Target, UsePart } from "@/lib/parts/schema";
import { isBind } from "@/lib/parts/values";
import type { Background, PartKind, TextColor } from "@/lib/parts/tokens";
import {
  addPlace,
  ancestorIds,
  childrenOf,
  duplicatePart,
  findPart,
  findRow,
  isFreeGrid,
  moveIntoPreviousBox,
  moveOutOfBox,
  movePart,
  previousBox,
  propsWithRoot,
  removePart,
  stepPart,
  tooDeepWithComponents,
  treeRows,
  updatePart,
  type StyleDevice,
  type TreeRefusal,
  type TreeRow,
} from "@/lib/parts/tree-edit";
import type { ListSource } from "@/lib/parts/bindings";
import { formatDecimal, formatRatio } from "@/lib/number-format";
import { ui, uiLanguage } from "@/lib/ui-text";
import { AnimationControl, AnimationSiteContext } from "./animation-control";
import { requestAnimationReplay } from "./animation-replay";
import { PageLinkOptionsContext, useEditor } from "./editor-context";
import { fieldMeta, ImageFrameChoice, partsImageFrameNote } from "./field-kit";
import { FieldListStyles } from "./field-kit-lists";
import { useEditorLocale } from "./locale-context";
import { usePickableMedia } from "./media-context";
import {
  BindChoice,
  ComponentNamesContext,
  DEVICE_NAMES,
  PART_FIELD_STYLES,
  PartComponentField,
  PartIconField,
  PartPlaceFields,
  PartStyleControl,
  PartTargetField,
  useComponentName,
} from "./parts-fields";
import { builderSentence, choiceOf, copyPartToClipboard, partsClipboard } from "./parts-builder";
import { PartsPalette } from "./parts-palette";
import { REORDER_ROW, usePointerReorder } from "./pointer-reorder";
import { FieldsEditor } from "./spec-editor";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * The «Σύνθεση» section's editor in the side panel (plan 42 phase 2, DESIGN-PHASES-2-5 §2.9; no new screen): the
 * «Δομή» list of the section's parts — choose one, add a part of the 13 kinds into a box, move it (drag by its
 * grip, the outline's `usePointerReorder`, or the ↑ / ↓ / «Στο κουτί» / «Έξω» buttons), copy or delete it — and,
 * for the chosen part, its «Περιεχόμενο» and «Στυλ» from the field specs (`PART_SPECS`).
 *
 * - Styles are saved for the device the preview shows (D2): a dot marks a value that device keeps for itself, and
 *   «Επαναφορά» lets it follow the larger screen again. Colour roles are only those whose contrast passes in both
 *   themes (§2.5, `role-contrast.ts`); the others are shown disabled with the reason.
 * - The chosen part is the editor's selection (`selectedPart`, `part:<id>`): a click on a part in the preview chooses
 *   it here, and a part chosen here is outlined in the preview, where the builder (plan 42 phase 4) drags tiles of
 *   «Δομικά στοιχεία» in and moves parts. The everyday keys work on a row of «Δομή» too: Ctrl+D, Del, Ctrl+C / V.
 * - Every change is one undo step: a field edit through `onProps` (the undo stack's bursts), a change of the tree
 *   through `onCommit`, said in the live region and offered back in the notice line («Αναίρεση»).
 * - Saved components (plan 42 phase 4, DESIGN §4.2–4.3): a chosen box offers «Αποθήκευση στοιχείου» (the caller's
 *   dialog, `onSaveComponent`); a chosen instance (`use`) shows its component's texts, pictures and links, whose
 *   change stays this instance's (D12 a), and «Αποσύνδεση» turns it into an independent copy.
 */

export interface PartsEditorProps {
  props: Record<string, unknown>;
  /** A field edit (an undo step per burst of typing). */
  onProps: (props: Record<string, unknown>) => void;
  /** A change of the tree, said and undoable from the notice line. */
  onCommit: (props: Record<string, unknown>, text: string) => void;
  /** The preview's device: where a style value is saved. */
  device: StyleDevice;
  /** The chosen part's id (the selection's `part:<id>`); the root box when absent or gone. */
  selectedPart?: string;
  /**
   * Choose another part (it becomes the selection, which the preview outlines). Absent where no preview shows the
   * tree (the «Κοινές ενότητες» tab's component): the editor then keeps its own choice.
   */
  onSelectPart?: (id: string) => void;
  /** The site's theme colours, for the contrast check of the colour roles. */
  themeTokens: Record<string, { light: string; dark: string }>;
  formIds: string[];
  /** The site's pop-up blocks, which a button can open. */
  popups: string[];
  /** The site's saved components (its `parts` blocks). */
  components: string[];
  /** The trees of the site's saved components, by block id: what an instance draws and may change. */
  componentRoots: Readonly<Record<string, Part>>;
  /** The Greek names of the site's saved components, by block id (`componentNames`). */
  componentNames: Readonly<Record<string, string>>;
  /** Whether the site shows English (`identity.englishEnabled`): only then is a part's English text asked for. */
  englishEnabled: boolean;
  /** A component's tree: the levels above its deepest place (`placedLevels`), which its own levels add to (D9). */
  placedLevels?: number;
  /** «Αποθήκευση στοιχείου» on the chosen box; absent = not offered (a read-only site, a copied block). */
  onSaveComponent?: (partId: string) => void;
  /**
   * The inspector's tab (plan 62 Phase 5): «content» the tree, the tiles and the chosen part's texts; «look» its
   * shared style; «layout» its place in a free grid and the style each device keeps for itself. Absent: all of it.
   */
  pane?: PartsPane;
  /** The section holds «Χωρίς κίνηση» (`motion: "off"`): the animations stored inside do not play, and each part's panel says so. */
  insideOffSection?: boolean;
}

/** The inspector tab a part of this editor is drawn in. */
type PartsPane = "content" | "look" | "layout";

/** Whether the editor draws pane `wanted` (every pane when none is chosen: the old sidebar). */
function showsPane(pane: PartsPane | undefined, wanted: PartsPane): boolean {
  return pane === undefined || pane === wanted;
}

/** The prefix of a preview pick that names a part (`preview/PreviewApp.tsx`, `partTargets`). */
const PART_PICK_PREFIX = PART_TARGET_PREFIX;

const EDITOR_STYLES = `
.parts-tree { position: relative; display: flex; flex-direction: column; gap: 0.25rem; }
.parts-row { display: flex; align-items: center; gap: 0.25rem; }
.parts-row[data-dragged="true"] { opacity: 0.5; }
.parts-row .outline-select { min-height: 36px; }
.parts-grip { display: inline-grid; place-items: center; flex: none; min-width: 24px; min-height: 24px; color: ${P.muted}; }
.parts-kind { font-size: 0.75rem; color: ${P.muted}; }
.parts-problem { font-size: var(--rs-text-xs); padding: 0 0.35rem; border-radius: 999px; background: ${P.dangerBg}; color: ${P.danger}; }
.parts-warning { font-size: var(--rs-text-xs); padding: 0 0.35rem; border-radius: 999px; background: ${P.warnBg}; color: ${P.warnInk}; }
.parts-actions { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.4rem; }
.parts-inspector { display: flex; flex-direction: column; gap: 0.9rem; }
.parts-sets .part-chip { font: inherit; font-size: 0.8rem; color: inherit; }
.parts-sets .part-chip[aria-pressed="true"] { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; background: ${P.accentBg}; }
.parts-sets .part-chip:disabled { opacity: 0.5; cursor: not-allowed; }
.parts-sets .part-chip:focus-visible { outline: 2px solid ${P.focus}; outline-offset: 2px; }
@media (pointer: coarse) { .parts-grip { min-width: 44px; min-height: 44px; } }
`;

/** Why a change is refused: a limit or the tree's shape (`tree-edit.ts`), or a new part the site could not draw. */
type Refusal = TreeRefusal | BuilderRefusal;

/** The plain sentence of a refused change (`preview/parts-refusals.ts`, one source with the preview's builder). */
const REFUSALS: Readonly<Record<Refusal, string>> = REFUSAL_SENTENCES;

/** The part's name in a sentence and in its row. */
function kindName(kind: PartKind): string {
  return ui(PART_SPECS[kind].label);
}

/**
 * A short look at what a part shows, for its row: its text, its picture's file, its list's source, or the name of
 * the component it places (`nameOf`, never the latin id).
 */
function partSummary(part: Part, locale: "el" | "en", nameOf: (id: string) => string): string {
  if (part.kind === "use") return nameOf(part.props.component);
  const props: Record<string, unknown> = isRecord(part.props) ? (part.props as Record<string, unknown>) : {};
  const value = props.text ?? props.label ?? props.src ?? props.source;
  if (typeof value === "string") return value.split("/").at(-1) ?? value;
  if (isRecord(value) && typeof value[locale] === "string") return String(value[locale]);
  return "";
}

/** What keeps a part off the site, in plain words (`editor-checks.ts`). */
const PROBLEMS: Readonly<Record<PartProblem, string>> = {
  "image-alt": "Γράψτε την περιγραφή της εικόνας και στις δύο γλώσσες, ή ενεργοποιήστε το «Διακοσμητική».",
  "image-src": "Διαλέξτε μια εικόνα από τα «Πολυμέσα».",
  "button-label": "Γράψτε το κείμενο του κουμπιού και στις δύο γλώσσες.",
  link: "Ο σύνδεσμος δεν είναι σωστός.",
  "video-url": "Η διεύθυνση του βίντεο δεν είναι σωστή: YouTube, Vimeo ή αρχείο από τα «Πολυμέσα».",
  "form-id": "Διαλέξτε μια φόρμα του ιστότοπου.",
  "map-url": "Η διεύθυνση του χάρτη δεν είναι διεύθυνση ενσωμάτωσης των Χαρτών Google.",
};

/** What the site draws differently from what the part says, in plain words (`editor-checks.ts`). */
const WARNINGS: Readonly<Record<PartWarning, string>> = {
  "box-link-text": "Ο σύνδεσμος του κουτιού φαίνεται μόνο πάνω σε ένα κείμενο. Προσθέστε ένα κείμενο μέσα στο κουτί, αλλιώς ο σύνδεσμος δεν εμφανίζεται.",
};

/** The two texts a Greek-only site asks for in Greek alone (`identity.englishEnabled` off). */
const GREEK_ONLY_PROBLEMS: Readonly<Partial<Record<PartProblem, string>>> = {
  "image-alt": "Γράψτε την περιγραφή της εικόνας ή ενεργοποιήστε το «Διακοσμητική».",
  "button-label": "Γράψτε το κείμενο του κουμπιού.",
};

/** A part's problem as its sentence, or null. */
function problemSentence(problem: PartProblem | undefined, englishEnabled: boolean): string | null {
  if (!problem) return null;
  const greekOnly = englishEnabled ? undefined : GREEK_ONLY_PROBLEMS[problem];
  return ui(greekOnly ?? PROBLEMS[problem]);
}

/** Why a stored colour of a part does not read, in plain words (the chip's own reason). */
function contrastSentence(problem: PartContrastProblem): string {
  if (problem.shortfall === "on-accent") return ui("σε φόντο «Έμφαση» το κείμενο παίρνει μόνο του το χρώμα του.");
  const reason = shortfallSentence(problem.shortfall);
  if (problem.field === "background") return ui("Το κείμενο σε αυτό το φόντο {reason}", { reason });
  return ui("Σε αυτό το φόντο {reason}", { reason });
}

/** The «Προσοχή» note of every part that has one, by id, as its sentence (it never keeps the site from drawing the part). */
function partNotes(warnings: ReadonlyMap<string, PartWarning>): Map<string, string> {
  const notes = new Map<string, string>();
  for (const [id, warning] of warnings) notes.set(id, ui(WARNINGS[warning]));
  return notes;
}

/** The notes of a whole tree, a component placed in it counting by its own tree (`componentRoots`). */
export function treeNotes(root: Part, componentRoots: Readonly<Record<string, Part>>): Map<string, string> {
  return partNotes(treeWarnings(root, componentRoots));
}

/**
 * The «Σφάλμα» mark of every part that has one, by id, as its sentence: a value the site cannot draw first, else
 * colours that do not read in the theme now (sale audit D5: after a palette change or a library insert).
 */
function partMarks(
  problems: ReadonlyMap<string, PartProblem>,
  contrast: ReadonlyMap<string, PartContrastProblem>,
  englishEnabled: boolean,
): Map<string, string> {
  const marks = new Map<string, string>();
  for (const [id, problem] of contrast) marks.set(id, contrastSentence(problem));
  for (const [id, problem] of problems) marks.set(id, problemSentence(problem, englishEnabled) ?? "");
  return marks;
}

/** The background a part sits on: the nearest box around it that has one, else the page. */
function backgroundBehind(root: Part, id: string): Background {
  for (const boxId of ancestorIds(root, id).reverse()) {
    const box = findPart(root, boxId);
    const background = box?.kind === "box" ? box.style?.background : undefined;
    if (background && background !== "none") return background;
  }
  return "page";
}

/** The source of the nearest list around a part (what its values may be taken from), or null. */
function listSourceAround(root: Part, id: string): ListSource | null {
  for (const parentId of ancestorIds(root, id).reverse()) {
    const parent = findPart(root, parentId);
    if (parent?.kind === "list") return parent.props.source;
  }
  return null;
}

/** «… (φωτεινό θέμα: 2,10:1, χρειάζεται 4,5:1)»: why a colour is not offered. */
function shortfallSentence(shortfall: ContrastShortfall): string {
  return ui("δεν διαβάζεται καλά ({mode}: {ratio}:1, χρειάζεται {needed}:1).", {
    mode: ui(shortfall.mode === "light" ? "Φωτεινό θέμα" : "Σκούρο θέμα"),
    ratio: formatRatio(shortfall.ratio, uiLanguage()),
    needed: formatDecimal(shortfall.needed, uiLanguage()),
  });
}

/** A list item's value cleaned before it is stored: an emptied link is no link (the schema refuses `""`). */
function cleanedProps(kind: PartKind, props: Record<string, unknown>): Record<string, unknown> {
  if (kind !== "list" || !Array.isArray(props.items)) return props;
  const items = props.items.map((item) => {
    if (!isRecord(item) || item.href !== "") return item;
    const copy = { ...item };
    delete copy.href;
    return copy;
  });
  return { ...props, items };
}

/** The literal a field gets when it stops taking its value from the data. */
function literalFor(field: PartContentField, firstMedia: string | undefined): unknown {
  if (field.widget === "target") return { type: "action", action: "book" };
  if (field.widget === "icon") return "lucide:star";
  if (field.kind === "media") return firstMedia;
  if (field.kind === "text" && field.localized) return { el: "", en: "" };
  return "";
}

export function PartsEditor(p: PartsEditorProps) {
  const root = isRecord(p.props.root) && typeof p.props.root.kind === "string" ? (p.props.root as unknown as Part) : null;
  if (!root) return <EmptyParts onCommit={p.onCommit} props={p.props} />;
  return <PartsTreeEditor {...p} root={root} />;
}

/** A «Σύνθεση» with no tree yet (a hand-made document): «Νέα σύνθεση» gives it the starter tree. */
function EmptyParts({ onCommit, props }: { onCommit: PartsEditorProps["onCommit"]; props: Record<string, unknown> }) {
  const start = () => onCommit({ ...props, ...structuredClone(PARTS_SPECS.parts.defaults) }, ui("Η σύνθεση πήρε τα αρχικά της στοιχεία."));
  return (
    <div className="field-group">
      <p className="field-desc">{ui("Η σύνθεση δεν έχει ακόμη στοιχεία.")}</p>
      <div className="section-add">
        <button type="button" className="button-ghost" onClick={start}>
          {ui("Νέα σύνθεση")}
        </button>
      </div>
    </div>
  );
}

/** The two sentences above the editor: a part the site cannot draw, and colours that do not read in the theme. */
function PartsTreeEditorNotices({ hasProblems, hasContrastProblems }: { hasProblems: boolean; hasContrastProblems: boolean }) {
  return (
    <>
      {hasProblems ? (
        <p role="status" className="save-status save-status-error">
          {ui("Η σύνθεση δεν εμφανίζεται στον ιστότοπο μέχρι να διορθωθεί το στοιχείο με το σημάδι «Σφάλμα».")}
        </p>
      ) : null}
      {hasContrastProblems ? (
        <p role="status" className="save-status save-status-error">
          {ui("Η δημοσίευση δεν επιτρέπεται μέχρι να διορθωθούν τα χρώματα του στοιχείου με το σημάδι «Σφάλμα».")}
        </p>
      ) : null}
    </>
  );
}

/** The builder of the «content» pane: the tiles, «Δομή», and the actions of the chosen part. */
function PartsTreeEditorBuilder({
  root,
  selected,
  marks,
  notes,
  componentRoots,
  onSaveComponent,
  hasChoice,
  onAdd,
  onMissing,
  armed,
  onArm,
  onTreeKey,
  onSelect,
  onMove,
  onTree,
}: {
  root: Part;
  selected: Part;
  marks: ReadonlyMap<string, string>;
  notes: ReadonlyMap<string, string>;
  componentRoots: PartsEditorProps["componentRoots"];
  onSaveComponent: PartsEditorProps["onSaveComponent"];
  hasChoice: (kind: PartKind) => boolean;
  onAdd: (kind: PartKind, value?: string) => void;
  onMissing: (sentence: string) => void;
  armed: PartKind | null;
  onArm: (kind: PartKind | null) => void;
  onTreeKey: (event: KeyboardEvent<HTMLDivElement>) => void;
  onSelect: (id: string) => void;
  onMove: (id: string, parentId: string, index: number) => void;
  onTree: (result: Part | Refusal, sentence: string, chosen?: string) => void;
}) {
  return (
    <>
      <PartsPalette hasChoice={hasChoice} onAdd={onAdd} onMissing={onMissing} armed={armed} onArm={onArm} />
      <div onKeyDown={onTreeKey}>
        <PartsTree root={root} selectedId={selected.id} problems={marks} notes={notes} onSelect={onSelect} onMove={onMove} />
      </div>
      <PartActions root={root} part={selected} onTree={onTree} />
      <ComponentActions root={root} part={selected} componentRoots={componentRoots} onSaveComponent={onSaveComponent} onTree={onTree} />
    </>
  );
}

function PartsTreeEditor(p: PartsEditorProps & { root: Part }) {
  const { root, props } = p;
  const { announce } = useEditor();
  const media = usePickableMedia();
  const [refusal, setRefusal] = useState<string | null>(null);
  // The selection's part (a pick in the preview, a row of «Δομή», the builder's last change); the root box else.
  const [ownChoice, setOwnChoice] = useState<string | undefined>(undefined);
  const chosenId = p.onSelectPart ? p.selectedPart : ownChoice;
  const selected = (chosenId ? findPart(root, chosenId) : null) ?? root;
  const selectPart = p.onSelectPart ?? setOwnChoice;
  const problems = treeProblems(root, p.englishEnabled);
  const contrastProblems = treeContrastProblems(p.themeTokens, root);
  const marks = partMarks(problems, contrastProblems, p.englishEnabled);
  const notes = treeNotes(root, p.componentRoots);
  const choices = { media: media[0]?.path, form: p.formIds[0], component: p.components[0] };

  // A tile picked up by a tap on a touch screen (`PartsPalette`), and the part chosen then. The next part chosen — a
  // row of «Δομή» (`choose`) or a part tapped in the preview — is where the tile goes: into it when it is a box,
  // else right after it.
  const [armed, setArmed] = useState<{ kind: PartKind; from: string } | null>(null);
  // A part tapped in the preview while a tile is held: noticed while drawing (a choice that changed since the last
  // draw), then placed by the effect below, which only reports the change to the editor.
  const [seenChoice, setSeenChoice] = useState(chosenId);
  const [previewDrop, setPreviewDrop] = useState<{ kind: PartKind; target: string } | null>(null);
  if (chosenId !== seenChoice) {
    setSeenChoice(chosenId);
    if (armed && chosenId !== undefined && chosenId !== armed.from) {
      setArmed(null);
      setPreviewDrop({ kind: armed.kind, target: chosenId });
    }
  }

  /** Puts a picked-up tile into (or after) part `targetId`; false when no tile is held. */
  function placeArmed(targetId: string): boolean {
    if (!armed) return false;
    setArmed(null);
    const target = findPart(root, targetId);
    if (!target) return true;
    const place = addPlace(root, target);
    applyEdit({ op: "insert", kind: armed.kind, parent: place.parentId, at: place.index });
    return true;
  }

  function choose(id: string) {
    setRefusal(null);
    if (placeArmed(id)) return;
    selectPart(id);
  }

  // The tile goes into (or after) the part tapped in the preview, as one said, undoable change.
  const placePreviewDrop = useEffectEvent((drop: { kind: PartKind; target: string }) => {
    const target = findPart(root, drop.target);
    if (!target) return;
    const place = addPlace(root, target);
    const result = applyBuilderEdit(root, { op: "insert", kind: drop.kind, parent: place.parentId, at: place.index }, { choice: choiceOf(choices), clipboard: partsClipboard(), components: p.componentRoots });
    if (result === null) return;
    if (typeof result === "string") {
      announce(ui(REFUSALS[result]));
      return;
    }
    p.onCommit(propsWithRoot(props, result.root), builderSentence(result));
    p.onSelectPart?.(result.selected);
  });
  useEffect(() => {
    if (previewDrop) placePreviewDrop(previewDrop);
  }, [previewDrop]);

  /** Writes a changed tree as one said, undoable change, and chooses `chosen` (the new or moved part). */
  function commitTree(change: Part | Refusal, sentence: string, chosen: string = selected.id) {
    // A component brings its own levels where it is placed or moved to (D9).
    const result = typeof change !== "string" && tooDeepWithComponents(root, change, p.componentRoots, p.placedLevels) ? "too-deep" : change;
    if (typeof result === "string") {
      setRefusal(ui(REFUSALS[result]));
      announce(ui(REFUSALS[result]));
      return;
    }
    setRefusal(null);
    p.onCommit(propsWithRoot(props, result), sentence);
    selectPart(chosen);
  }

  /** A builder change (a tile, a key) with the site's first choices: the one undo step the preview's builder makes. */
  function applyEdit(edit: BuilderEdit, value?: string) {
    const choice = value === undefined ? choiceOf(choices) : () => ({ value });
    const result = applyBuilderEdit(root, edit, { choice, clipboard: partsClipboard(), components: p.componentRoots });
    if (result === null) return;
    if (typeof result === "string") commitTree(result, "");
    else commitTree(result.root, builderSentence(result), result.selected);
  }

  /** A tile of «Δομικά στοιχεία» clicked: the part goes next to the chosen one (into a chosen box). */
  function addKind(kind: PartKind, value?: string) {
    const place = addPlace(root, selected);
    applyEdit({ op: "insert", kind, parent: place.parentId, at: place.index }, value);
  }

  /** Ctrl+D, Del, Ctrl+C and Ctrl+V on a row of «Δομή»: they act on that row's part. */
  function onTreeKey(event: KeyboardEvent<HTMLDivElement>) {
    const key = builderKey(event, isApplePlatform(navigator.platform || navigator.userAgent));
    const row = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[data-part-id]") : null;
    const id = row?.dataset.partId;
    if (!key || !id) return;
    event.preventDefault();
    event.stopPropagation();
    if (key !== "copy") {
      applyEdit({ op: key, part: id });
      return;
    }
    const part = findPart(root, id);
    if (!part) return;
    copyPartToClipboard(part);
    announce(ui("Στο πρόχειρο: {name}.", { name: kindName(part.kind) }));
  }

  /** Writes a part's new value (a field edit). */
  function writePart(next: Part) {
    const tree = updatePart(root, next.id, () => next);
    // Another component chosen for a «Στοιχείο» brings its own levels (D9): refused like a placement.
    if (tooDeepWithComponents(root, tree, p.componentRoots, p.placedLevels)) {
      setRefusal(ui(REFUSALS["too-deep"]));
      announce(ui(REFUSALS["too-deep"]));
      return;
    }
    p.onProps(propsWithRoot(props, tree));
  }

  /** Writes a part's new value as one said, undoable change (a «Γρήγορα» style set). */
  function commitPart(next: Part, sentence: string) {
    commitTree(updatePart(root, next.id, () => next), sentence, next.id);
  }

  return (
    <ComponentNamesContext.Provider value={p.componentNames}>
      <div className="field-group parts-editor">
        {PART_FIELD_STYLES}
        <FieldListStyles />
        <style href="restoria-parts-editor" precedence="medium">
          {EDITOR_STYLES}
        </style>
        <PartsTreeEditorNotices hasProblems={problems.size > 0} hasContrastProblems={contrastProblems.size > 0} />
        {showsPane(p.pane, "content") ? (
          <PartsTreeEditorBuilder
            root={root}
            selected={selected}
            marks={marks}
            notes={notes}
            componentRoots={p.componentRoots}
            onSaveComponent={p.onSaveComponent}
            hasChoice={(kind) => PART_NEEDS[kind] === undefined || Boolean(choiceOf(choices)(kind).value)}
            onAdd={addKind}
            onMissing={(sentence) => {
              setRefusal(sentence);
              announce(sentence);
            }}
            armed={armed?.kind ?? null}
            onArm={(kind) => setArmed(kind === null ? null : { kind, from: selected.id })}
            onTreeKey={onTreeKey}
            onSelect={choose}
            onMove={(id, parentId, index) => commitTree(movePart(root, id, parentId, index), ui("Μετακινήθηκε: {name}.", { name: kindName(findPart(root, id)?.kind ?? "box") }), id)}
            onTree={commitTree}
          />
        ) : null}
        {refusal ? (
          <p role="status" className="save-status save-status-warn">
            {refusal}
          </p>
        ) : null}
        <PartInspector {...p} root={root} part={selected} problem={marks.get(selected.id) ?? null} note={notes.get(selected.id) ?? null} onPart={writePart} onCommitPart={commitPart} />
      </div>
    </ComponentNamesContext.Provider>
  );
}

/** «Δομή»: every part as a row, indented by its depth; a row's grip drags it before another row. */
function PartsTree({
  root,
  selectedId,
  problems,
  notes,
  onSelect,
  onMove,
}: {
  root: Part;
  selectedId: string;
  problems: ReadonlyMap<string, string>;
  /** The «Προσοχή» notes (`partNotes`): a row with a problem shows only its problem. */
  notes: ReadonlyMap<string, string>;
  onSelect: (id: string) => void;
  onMove: (id: string, parentId: string, index: number) => void;
}) {
  const [locale] = useEditorLocale();
  const nameOf = useComponentName();
  const listRef = useRef<HTMLDivElement>(null);
  const rows = treeRows(root);
  // The hook reports the row's new index in the list; the drop is "before the row now at that gap".
  const reorder = usePointerReorder({
    listRef,
    onMove: (from, to) => {
      const target = dropTarget(rows, from, to > from ? to + 1 : to);
      if (target) onMove(rows[from].part.id, target.parentId, target.index);
    },
  });
  return (
    <section className="field-group" aria-label={ui("Δομή")}>
      <SubgroupTitle>{ui("Δομή")}</SubgroupTitle>
      <div ref={listRef} className="parts-tree">
        {rows.map((row, index) => {
          const summary = partSummary(row.part, locale, nameOf);
          const problem = problems.get(row.part.id);
          return (
            <div
              key={row.part.id}
              className="parts-row"
              style={{ paddingInlineStart: `${row.depth * 1.1}rem` }}
              {...{ [REORDER_ROW]: "" }}
              data-dragged={reorder.dragging === index ? "true" : undefined}
            >
              {row.depth > 0 ? (
                <span className="parts-grip" aria-hidden="true" title={ui("Σύρετε για αλλαγή σειράς")} {...reorder.handleProps(index)}>
                  ⠿
                </span>
              ) : null}
              <button
                type="button"
                className="outline-select"
                aria-current={row.part.id === selectedId ? "true" : undefined}
                data-part-id={row.part.id}
                onClick={() => onSelect(row.part.id)}
              >
                <span className="outline-text">
                  <span className="parts-kind">{kindName(row.part.kind)}</span>
                  {summary ? ` ${summary.slice(0, 40)}` : null}
                </span>
                {problem ? <span className="parts-problem">{ui("Σφάλμα")}</span> : null}
                {!problem && notes.has(row.part.id) ? <span className="parts-warning">{ui("Προσοχή")}</span> : null}
              </button>
            </div>
          );
        })}
        {reorder.lineStyle ? <div style={reorder.lineStyle} aria-hidden="true" /> : null}
      </div>
    </section>
  );
}

/**
 * Where a row dropped into gap `insertion` of the rows goes: before the row now there, as its sibling (the end of
 * the root box below the last row). Null for a drop that names no place (above the root).
 */
function dropTarget(rows: readonly TreeRow[], from: number, insertion: number): { parentId: string; index: number } | null {
  const moving = rows[from];
  if (insertion >= rows.length) return { parentId: rows[0].part.id, index: childrenOf(rows[0].part).length - (moving.parentId === rows[0].part.id ? 1 : 0) };
  const before = rows[insertion];
  if (before.parentId === null) return null;
  // Counted without the moving part: a later sibling of the same box moves one place up.
  const sameParent = before.parentId === moving.parentId && moving.index < before.index;
  return { parentId: before.parentId, index: sameParent ? before.index - 1 : before.index };
}

/** The chosen part's buttons: the up and down arrows, «Στο κουτί», «Έξω», «Διπλότυπο», «Διαγραφή» (none for the root box). */
function PartActions({ root, part, onTree }: { root: Part; part: Part; onTree: (result: Part | Refusal, sentence: string, chosen?: string) => void }) {
  const row = findRow(root, part.id);
  if (!row || row.parentId === null) return null;
  const name = kindName(part.kind);
  const siblings = childrenOf(findPart(root, row.parentId) as Part);
  const parentRow = findRow(root, row.parentId);
  const copy = () => {
    const result = duplicatePart(root, part.id);
    if (typeof result === "string") onTree(result, "");
    else onTree(result.root, ui("Έγινε διπλότυπο: {name}.", { name }), result.id);
  };
  return (
    <div className="parts-actions" role="group" aria-label={ui("Ενέργειες: {name}", { name })}>
      <button
        type="button"
        className="button-ghost"
        data-row-action="up"
        disabled={row.index === 0}
        onClick={() => onTree(stepPart(root, part.id, "up"), ui("Μετακινήθηκε: {name}.", { name }))}
        aria-label={ui("Μετακίνηση πάνω: {name}", { name })}
        title={ui("Μετακίνηση πάνω")}
      >
        <ArrowUp aria-hidden="true" size={16} />
      </button>
      <button
        type="button"
        className="button-ghost"
        data-row-action="down"
        disabled={row.index === siblings.length - 1}
        onClick={() => onTree(stepPart(root, part.id, "down"), ui("Μετακινήθηκε: {name}.", { name }))}
        aria-label={ui("Μετακίνηση κάτω: {name}", { name })}
        title={ui("Μετακίνηση κάτω")}
      >
        <ArrowDown aria-hidden="true" size={16} />
      </button>
      <button type="button" className="button-ghost" disabled={previousBox(root, part.id) === null} onClick={() => onTree(moveIntoPreviousBox(root, part.id), ui("Μετακινήθηκε: {name}.", { name }))}>
        {ui("Στο κουτί")}
      </button>
      <button type="button" className="button-ghost" disabled={parentRow?.parentId === null} onClick={() => onTree(moveOutOfBox(root, part.id), ui("Μετακινήθηκε: {name}.", { name }))}>
        {ui("Έξω")}
      </button>
      <button type="button" className="button-ghost" onClick={copy}>
        {ui("Διπλότυπο")}
      </button>
      <button type="button" className="button-ghost" onClick={() => onTree(removePart(root, part.id), ui("Διαγράφηκε: {name}.", { name }), row.parentId ?? root.id)}>
        {ui("Διαγραφή")}
      </button>
    </div>
  );
}

/**
 * The chosen part's component buttons: «Αποθήκευση στοιχείου» on a box (its dialog is the caller's), and
 * «Αποσύνδεση» on an instance whose component the site still keeps.
 */
function ComponentActions({
  root,
  part,
  componentRoots,
  onSaveComponent,
  onTree,
}: {
  root: Part;
  part: Part;
  componentRoots: PartsEditorProps["componentRoots"];
  onSaveComponent: PartsEditorProps["onSaveComponent"];
  onTree: (result: Part | Refusal, sentence: string, chosen?: string) => void;
}) {
  if (part.kind === "box" && onSaveComponent) {
    return (
      <div className="parts-actions">
        <button type="button" className="button-ghost" onClick={() => onSaveComponent(part.id)}>
          {ui("Αποθήκευση στοιχείου")}
        </button>
      </div>
    );
  }
  const componentRoot = part.kind === "use" ? componentRoots[part.props.component] : undefined;
  if (!componentRoot) return null;
  const detach = () => {
    const result = detachInstance(root, part.id, componentRoot);
    if (result === "not-an-instance") return;
    // The copy keeps the instance's id when no other part has it, so it stays the chosen part.
    onTree(result, ui("Το στοιχείο έγινε ανεξάρτητο αντίγραφο."), typeof result === "string" ? part.id : copiedRootId(result, part.id, root.id));
  };
  return (
    <div className="parts-actions">
      <button type="button" className="button-ghost" title={ui("Γίνεται ανεξάρτητο αντίγραφο, που δεν αλλάζει πια με το στοιχείο.")} onClick={detach}>
        {ui("Αποσύνδεση")}
      </button>
    </div>
  );
}

/** The id the detached copy took: the instance's place now holds it (else the section's root). */
function copiedRootId(tree: Part, instanceId: string, rootId: string): string {
  return findPart(tree, instanceId) ? instanceId : rootId;
}

/** The chosen part's «Περιεχόμενο», its place in a free grid, and its «Στυλ» for the preview's device. */
function PartInspector({
  root,
  part,
  problem,
  note,
  onPart,
  device,
  themeTokens,
  formIds,
  popups,
  components,
  componentRoots,
  englishEnabled,
  onCommitPart,
  pane,
  insideOffSection,
}: PartsEditorProps & { root: Part; part: Part; problem: string | null; note: string | null; onPart: (next: Part) => void; onCommitPart: (next: Part, sentence: string) => void }) {
  const spec = PART_SPECS[part.kind];
  const row = findRow(root, part.id);
  const parent = row?.parentId ? findPart(root, row.parentId) : null;
  const content = spec.content;
  return (
    <section className="parts-inspector" data-field-path={PART_PICK_PREFIX + part.id} aria-label={kindName(part.kind)}>
      <SubgroupTitle>{kindName(part.kind)}</SubgroupTitle>
      {problem ? (
        <p role="status" className="save-status save-status-error">
          {problem}
        </p>
      ) : null}
      {note && !problem ? (
        <p role="status" className="save-status save-status-warn">
          {note}
        </p>
      ) : null}
      {part.kind === "use" && showsPane(pane, "content") ? <InstanceFields use={part} componentRoots={componentRoots} englishEnabled={englishEnabled} onPart={onPart} formIds={formIds} popups={popups} components={components} /> : null}
      {content.length > 0 && showsPane(pane, "content") ? (
        <fieldset className="spec-group">
          <legend>{ui("Περιεχόμενο")}</legend>
          <PartContentFields root={root} part={part} fields={content} onPart={onPart} formIds={formIds} popups={popups} components={components} allowBinding />
        </fieldset>
      ) : null}
      {parent && isFreeGrid(parent) && showsPane(pane, "layout") ? (
        <PartPlaceFields
          place={part.place}
          device={device}
          index={row?.index ?? 0}
          onChange={(place: Place) => onPart({ ...part, place } as Part)}
        />
      ) : null}
      {pane === "content" ? null : (
        <PartStyleFields root={root} part={part} device={device} themeTokens={themeTokens} onPart={onPart} onCommitPart={onCommitPart} pane={pane} insideOffSection={insideOffSection} />
      )}
    </section>
  );
}

/**
 * An instance's own texts, pictures and links (D12 a): its component's parts that take them, each as the instance
 * draws it, edited with the same widgets; a change is kept on the instance (`setOverrideValue`), never on the
 * component. «Επαναφορά» lets a part follow the component again.
 */
function InstanceFields({
  use,
  componentRoots,
  englishEnabled,
  onPart,
  formIds,
  popups,
  components,
}: {
  use: UsePart;
  componentRoots: PartsEditorProps["componentRoots"];
  englishEnabled: boolean;
  onPart: (next: Part) => void;
  formIds: string[];
  popups: string[];
  components: string[];
}) {
  const [locale] = useEditorLocale();
  const nameOf = useComponentName();
  const componentRoot = componentRoots[use.props.component];
  if (!componentRoot) return <p className="field-desc">{ui("Το στοιχείο «{name}» δεν υπάρχει πια στον ιστότοπο.", { name: use.props.component })}</p>;
  const entries = instanceParts(use, componentRoot);
  if (entries.length === 0) return null;
  return (
    <fieldset className="spec-group">
      <legend>{ui("Κείμενα θέσης")}</legend>
      <p className="field-desc">{ui("Οι αλλαγές εδώ ισχύουν μόνο σε αυτή τη θέση· το στοιχείο μένει ίδιο αλλού.")}</p>
      {entries.map((entry) => (
        <InstancePartFields
          key={entry.part.id}
          entry={entry}
          summary={partSummary(entry.part, locale, nameOf)}
          englishEnabled={englishEnabled}
          onChange={(field, value) => onPart(setOverrideValue(use, entry.part.id, field, value))}
          onReset={() => onPart(entry.fields.reduce((next, field) => setOverrideValue(next, entry.part.id, field, undefined), use))}
          formIds={formIds}
          popups={popups}
          components={components}
        />
      ))}
    </fieldset>
  );
}

/** One part of an instance: its override fields as the spec's widgets, its problem, and «Επαναφορά» once changed. */
function InstancePartFields({
  entry,
  summary,
  englishEnabled,
  onChange,
  onReset,
  formIds,
  popups,
  components,
}: {
  entry: InstancePart;
  summary: string;
  englishEnabled: boolean;
  onChange: (field: InstancePart["fields"][number], value: unknown) => void;
  onReset: () => void;
  formIds: string[];
  popups: string[];
  components: string[];
}) {
  const { part, fields } = entry;
  const props = new Set(fields.map((field) => overrideProp(part.kind, field)));
  const shown = PART_SPECS[part.kind].content.filter((field) => props.has(field.name));
  const problem = problemSentence(partProblem(part, englishEnabled) ?? undefined, englishEnabled);
  const before: Record<string, unknown> = isRecord(part.props) ? (part.props as Record<string, unknown>) : {};
  // The widgets hand back the whole part; each field that changed becomes this instance's value of it.
  const write = (next: Part) => {
    const after: Record<string, unknown> = isRecord(next.props) ? (next.props as Record<string, unknown>) : {};
    for (const field of fields) {
      const prop = overrideProp(part.kind, field);
      if (JSON.stringify(after[prop]) !== JSON.stringify(before[prop])) onChange(field, after[prop]);
    }
  };
  return (
    <div className="field-group">
      <SubgroupTitle nested>
        {kindName(part.kind)}
        {summary ? ` ${summary.slice(0, 40)}` : null}
      </SubgroupTitle>
      {problem ? (
        <p role="status" className="save-status save-status-error">
          {problem}
        </p>
      ) : null}
      <PartContentFields root={part} part={part} fields={shown} onPart={write} formIds={formIds} popups={popups} components={components} allowBinding={false} />
      {entry.changed ? (
        <div className="section-add">
          <button type="button" className="button-ghost" onClick={onReset}>
            {ui("Επαναφορά")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The content fields of a part: the spec editor's widgets, the tree editor's own, and «Τιμή από» where it fits. */
function PartContentFields({
  root,
  part,
  fields,
  onPart,
  formIds,
  popups,
  components,
  allowBinding,
}: {
  root: Part;
  part: Part;
  fields: readonly PartContentField[];
  onPart: (next: Part) => void;
  formIds: string[];
  popups: string[];
  components: string[];
  /** «Τιμή από» (take the value from the data) is offered; an instance's own values never take it. */
  allowBinding: boolean;
}) {
  const pages = useContext(PageLinkOptionsContext);
  const firstMedia = usePickableMedia()[0]?.path;
  const value: Record<string, unknown> = isRecord(part.props) ? (part.props as Record<string, unknown>) : {};
  const source = part.kind === "list" ? null : listSourceAround(root, part.id);
  const writeProps = (next: Record<string, unknown>) => onPart({ ...part, props: cleanedProps(part.kind, next) } as Part);
  const writeField = (name: string, next: unknown) => {
    const copy = { ...value };
    if (next === undefined) delete copy[name];
    else copy[name] = next;
    writeProps(copy);
  };
  const pathPrefix = `sections.parts.${part.kind}`;
  return fields.map((field) =>
    renderPartContentField({
      field,
      part,
      value,
      source,
      pages,
      firstMedia,
      pathPrefix,
      popups,
      components,
      formIds,
      allowBinding,
      writeProps,
      writeField,
    }),
  );
}

/** What `renderPartContentField` reads for one field of `PartContentFields`. */
interface PartContentFieldInput {
  field: PartContentField;
  part: Part;
  value: Record<string, unknown>;
  source: ReturnType<typeof listSourceAround>;
  pages: ContextType<typeof PageLinkOptionsContext>;
  firstMedia: string | undefined;
  pathPrefix: string;
  popups: string[];
  components: string[];
  formIds: string[];
  allowBinding: boolean;
  writeProps: (next: Record<string, unknown>) => void;
  writeField: (name: string, next: unknown) => void;
}

/** One content field of a part: its «Τιμή από» choice (where it fits) and its widget. A plain function, so FieldsEditor's hooks (if any) stay in `PartContentFields`. */
function renderPartContentField({
  field,
  part,
  value,
  source,
  pages,
  firstMedia,
  pathPrefix,
  popups,
  components,
  formIds,
  allowBinding,
  writeProps,
  writeField,
}: PartContentFieldInput): ReactNode {
  if (part.kind === "list" && field.name === "items" && value.source !== "own") return null;
  const stored = value[field.name];
  const bound = isBind(stored) ? stored.bind : null;
  const offerBind = field.bindable === true && allowBinding && (source !== null || bound !== null);
  const path = `${pathPrefix}.${field.name}`;
  let widget: ReactNode = null;
  // A bound image has no picker, so its frame choice stands alone (the list's «Εικόνα» decides for every row, §3.2).
  if (bound !== null) {
    widget =
      part.kind === "image" && field.name === "src" ? (
        <ImageFrameChoice
          noun="photo"
          value={value.srcFrame}
          onChange={(next) => writeField("srcFrame", next ?? undefined)}
          note={isFreeFrame(value.srcFrame) ? partsImageFrameNote() : undefined}
        />
      ) : null;
  } else if (field.widget === "target") {
    widget = (
      <PartTargetField
        path={path}
        value={stored as Target | undefined}
        optional={part.kind === "box"}
        pages={pages}
        popups={popups}
        onChange={(next) => writeField(field.name, next)}
      />
    );
  } else if (field.widget === "icon") {
    widget = <PartIconField path={path} value={stored} optional={part.kind !== "icon"} onChange={(next) => writeField(field.name, next)} />;
  } else if (field.widget === "component") {
    widget = <PartComponentField path={path} value={stored} components={components} onChange={(next) => writeField(field.name, next)} />;
  } else {
    widget = FieldsEditor({ fields: [field], value, onChange: writeProps, pathPrefix, formIds });
  }
  return (
    <Fragment key={field.name}>
      {offerBind ? (
        <BindChoice
          fieldLabel={fieldMeta(path).label}
          bind={bound}
          source={source}
          onChange={(next) => writeField(field.name, next === null ? literalFor(field, firstMedia) : { bind: next })}
        />
      ) : null}
      {widget}
    </Fragment>
  );
}

/** Whether a style field shows for the part: a grid's columns only on a grid, reverse order only on the phone. */
function styleFieldShown(field: PartStyleField, part: Part, device: StyleDevice): boolean {
  if (field.devices === "phone-only" && device !== "phone") return false;
  if (field.name === "reverse" && childrenOf(part).length !== 2) return false;
  if (field.onlyFor !== "grid") return true;
  if (part.kind === "box") return [part.props?.layout, part.tablet?.layout, part.phone?.layout].includes("grid");
  // A list with no display of its own is a grid (`listClassName`); a «Συλλογή» is a grid of photos.
  if (part.kind === "list") return (part.props.display ?? "grid") === "grid" || part.props.display === "gallery";
  return true;
}

/** «Στυλ»: the part's tokens as chips, for the device the preview shows (D2), colours gated by contrast (§2.5). */
function PartStyleFields({
  root,
  part,
  device,
  themeTokens,
  onPart,
  onCommitPart,
  pane,
  insideOffSection,
}: {
  root: Part;
  part: Part;
  device: StyleDevice;
  themeTokens: PartsEditorProps["themeTokens"];
  onPart: (next: Part) => void;
  onCommitPart: (next: Part, sentence: string) => void;
  /** «look»: the shared style only; «layout»: what each device keeps for itself; absent: both. */
  pane?: "look" | "layout";
  insideOffSection?: boolean;
}) {
  const spec = PART_SPECS[part.kind];
  const behind = backgroundBehind(root, part.id);
  const large = isLargeText(part);
  const reasonFor = (field: PartStyleField) => (value: string) => {
    if (field.contrast === "background") {
      const shortfall = backgroundShortfall(themeTokens, value as Background);
      return shortfall ? contrastSentence({ field: "background", shortfall }) : null;
    }
    if (field.contrast === "text-color") {
      const shortfall = textColorShortfall(themeTokens, value as TextColor, behind, large);
      return shortfall ? contrastSentence({ field: "text-color", shortfall }) : null;
    }
    return null;
  };
  const perDevice = (field: PartStyleField) => field.devices !== undefined;
  const inPane = (field: PartStyleField) => pane === undefined || perDevice(field) === (pane === "layout");
  const shown = spec.style.filter((field) => styleFieldShown(field, part, device) && inPane(field));
  const animated = spec.animation !== undefined && pane !== "layout";
  if (pane !== undefined && shown.length === 0 && !(pane === "look" && part.kind === "box") && !animated) return null;
  return (
    <fieldset className="spec-group">
      <legend>{ui("Στυλ")}</legend>
      {pane === "look" ? null : (
        <p className="field-desc">
          {ui("Διάταξη, κενά, μέγεθος και απόκρυψη γράφονται για τη συσκευή της προεπισκόπησης: {device}. Τα υπόλοιπα ισχύουν παντού.", { device: ui(DEVICE_NAMES[device]) })}
        </p>
      )}
      {part.kind === "box" && pane !== "layout" ? <StyleSetRow box={part} device={device} themeTokens={themeTokens} onApply={onCommitPart} /> : null}
      {shown.map((field) => (
        <PartStyleControl
          key={field.name}
          kind={part.kind}
          field={field}
          part={part}
          device={device}
          onChange={onPart}
          reasonFor={field.contrast ? reasonFor(field) : undefined}
        />
      ))}
      {animated ? <PartAnimation root={root} part={part} onPart={onPart} insideOffSection={insideOffSection} /> : null}
    </fieldset>
  );
}

/** «Κίνηση…» of the chosen part: its `style.animation`, shown with an old hover or reveal as its mapped value, written (and the old keys deleted) only when the Owner changes it. */
function PartAnimation({ root, part, onPart, insideOffSection }: { root: Part; part: Part; onPart: (next: Part) => void; insideOffSection?: boolean }) {
  const meta = fieldMeta(`sections.parts.${part.kind}.animation`);
  const site = useContext(AnimationSiteContext);
  const host = partHost(root, part.id, site.actions);
  return (
    <AnimationControl
      title={meta.label}
      description={meta.description}
      owner={partOwner(part)}
      elementKind={partKind(part)}
      freeImage={part.kind === "image" && (part.props as { srcFrame?: unknown }).srcFrame === "free"}
      hosted={host.hosted}
      hostMoves={host.hostMoves}
      ownReplacesKind={part.kind === "icon"}
      insideOffSection={insideOffSection}
      value={shownPartAnimation(part)}
      onChange={(next) => onPart(withPartAnimation(part, next))}
      onReplay={() => requestAnimationReplay(part.id)}
    />
  );
}

/** Why a ready style set is not offered, in plain words (its own background, or a coloured text inside). */
function styleSetReason(refusal: StyleSetRefusal): string {
  if (refusal.why === "background") return ui("Το κείμενο σε αυτό το φόντο {reason}", { reason: shortfallSentence(refusal.shortfall) });
  if (refusal.shortfall === "on-accent") return ui("ένα κείμενο μέσα έχει δικό του χρώμα, που σε αυτό το φόντο δεν επιτρέπεται.");
  return ui("Ένα κείμενο μέσα {reason}", { reason: shortfallSentence(refusal.shortfall) });
}

/**
 * «Γρήγορα» (DESIGN §4.2): the ready style sets of a box. One click sets their tokens together, each for the device
 * its own chip would write (`applyStyleSet`), as one said, undoable change; the set the box already shows is
 * pressed, and a set whose colours would not read is disabled with the reason (§2.5).
 */
function StyleSetRow({
  box,
  device,
  themeTokens,
  onApply,
}: {
  box: Part;
  device: StyleDevice;
  themeTokens: PartsEditorProps["themeTokens"];
  onApply: (next: Part, sentence: string) => void;
}) {
  const id = useId();
  const sets = STYLE_SETS.map((set) => ({ set, refusal: styleSetRefusal(themeTokens, box, set) }));
  const refused = sets.filter((entry) => entry.refusal !== null);
  return (
    <div className="field parts-sets" role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-desc`}>
      <span id={`${id}-label`} className="field-label">
        {ui("Γρήγορα")}
      </span>
      <p id={`${id}-desc`} className="field-desc">
        {ui("Έτοιμοι συνδυασμοί: ένα κλικ αλλάζει μαζί φόντο, περίγραμμα, γωνίες, σκιά και κενά του κουτιού.")}
      </p>
      <div className="part-chips">
        {sets.map(({ set, refusal }) => (
          <button
            key={set.id}
            type="button"
            className="part-chip"
            aria-pressed={styleSetMatches(box, set, device)}
            disabled={refusal !== null}
            title={ui(set.description)}
            onClick={() => onApply(applyStyleSet(box, set, device), ui("Το κουτί πήρε το στυλ «{name}».", { name: ui(set.label) }))}
          >
            {ui(set.label)}
          </button>
        ))}
      </div>
      {refused.length > 0 ? (
        <ul className="part-reasons">
          {refused.map(({ set, refusal }) => (
            <li key={set.id}>{ui("«{option}»: {reason}", { option: ui(set.label), reason: refusal ? styleSetReason(refusal) : "" })}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
