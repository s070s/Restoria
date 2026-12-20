"use client";

import { ArrowDown, ArrowUp, CircleAlert, TriangleAlert } from "lucide-react";
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { editorLabels } from "@/lib/editor-labels.el";
import { fieldProblem, isRequiredPath, normaliseOnBlur, type FieldProblem } from "@/lib/field-checks";
import { embedSrcFromPaste } from "@/lib/safe-urls";
import { focusAfterMove, listRowKeys } from "@/lib/field-spec-helpers";
import {
  listInsert,
  moveRow,
  offeredRemoval,
  removedRowSentence,
  removeRow,
  updateRow,
  type RemovedRow,
  type RowCommands,
} from "@/lib/list-rows";
import { moveItem, outsideRangeWarning, shownNumber } from "@/lib/editor-values";
import {
  emptyLocales,
  LOCALE_TAB_TEXT,
  type FieldLocale,
  localeMissingText,
  localeSuffix,
  localeTabName,
  localizedFieldLabel,
  shownLabel,
  stripLocaleSuffix,
} from "@/lib/field-labels";
import { croppableType } from "@/lib/editor-crop";
import { isFreeFrame, isPlainFrame, type ChosenFrame } from "@/lib/image-frame";
import { originalMediaUrl } from "@/lib/media-thumb";
import { mediaFileName } from "@/lib/media-usage";
import { countPickable, filterPickable, pickCaption, type PickableMedia } from "@/lib/media-pick";
import type { Localized } from "@/lib/schema";
import { lengthNote } from "@/lib/seo-lengths";
import { FIELD_CONTROL, LABEL_PATH_ATTRIBUTE } from "@/lib/settings-focus";
import { ui } from "@/lib/ui-text";
import { shownDerivedText, useDerivedText, type DerivedSource } from "./derived-texts-context";
import { SITE_GROUP_LABELS, type SiteGroup } from "./editor-context";
import { fieldSizeClass } from "./field-size";
import { GreekDateLine, greekDateText } from "./greek-date-line";
import { EnglishEnabledContext, useEditorLocale, type EditorLocale } from "./locale-context";
import { mediaNounFor, mediaWords } from "@/lib/media-noun";
import { mediaPathProblem } from "@/lib/media-path-check";
import type { LookHint } from "@/lib/section-look-hints";
import { useKnownMediaPaths, useMediaUpload, usePickableMedia } from "./media-context";
import type { CropResult } from "./media-crop-editor";
import { MediaEditor, saveCropAndChoose, uploadAndChoose } from "./media-library";
import { OptionalMark, RequiredMark } from "./required-mark";
import { CopyValueButton } from "./ui-kit/copy-button";
import { RichTextInput } from "./rich-text-field";
import { MoreHint } from "./more-hint";
import { TitleSuffixContext } from "./title-suffix-context";
import { TranslationReviewMark } from "./translation-review-mark";
import { KitStyles } from "./ui-kit/kit-styles";
import { useNumberDraft } from "./use-number-draft";

/** Every field widget below is keyed by its `editor-labels.el.ts` path
 * (plan 15 task 6/7) — never a raw schema.ts key — falling back to the path
 * itself only if a genuinely new field somehow reaches here unlabeled
 * (`npm run lint:editor-labels` is what actually prevents that in practice). The label and description are
 * in the interface language (`shownLabel`, plan 39 W3). */
export function fieldMeta(path: string): { label: string; description: string } {
  const entry = editorLabels[path];
  return entry ? shownLabel(entry) : { label: path, description: "" };
}

/**
 * The mark that lets «Μετάβαση» find a site field's frame by its label path (`siteFieldTarget`). Only
 * the Ιστότοπος tab's fields are looked up, so a section's own (`sections.<type>…`) carry none.
 */
function labelPathMark(path: string): Record<string, string> {
  return path.startsWith("sections.") ? {} : { [LABEL_PATH_ATTRIBUTE]: path };
}

/** What a control needs to hook itself up to the shell's label and
 *  description: the `id` its `<label htmlFor>` points at (so clicking the
 *  label focuses the control and a screen reader announces its name) and,
 *  when the field has a description, the `aria-describedby` to read it too. */
interface FieldControlIds {
  id: string;
  describedBy: string | undefined;
  /** The value has a `problem`: the control says so (`aria-invalid`). */
  invalid: boolean;
  /** The field must be filled (`isRequiredPath`): the control says so (`aria-required`), as its label does with «*». */
  required: boolean;
}

/**
 * A field's label, one control wired to the label and the description, the description (the help line) under the
 * control, then the problem line. A `problem` (`fieldProblem`, audit 37 B-3/B-8) is said in one line under the
 * control, which also describes it: red when the value makes saving fail, amber when the site only leaves it out.
 */
export function FieldShell({
  path,
  problem = null,
  required: requiredOverride,
  optionalLabel = false,
  children,
}: {
  path: string;
  problem?: FieldProblem | null;
  /** Marks the field as required where its rule is not a `field-checks` one (an identifier the form refuses empty). */
  required?: boolean;
  /** A text box that is not required says «προαιρετικό» beside its label; a number, a choice or a picture always holds a value. */
  optionalLabel?: boolean;
  children: (ids: FieldControlIds) => React.ReactNode;
}) {
  const meta = fieldMeta(path);
  const required = requiredOverride ?? isRequiredPath(path);
  const id = useId();
  const descId = meta.description ? `${id}-desc` : undefined;
  const problemLineId = `${id}-problem`;
  const describedBy = [descId, problem ? problemLineId : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field" {...labelPathMark(path)}>
      <label className="field-label" htmlFor={id}>
        {meta.label}
        {required ? <RequiredMark /> : null}
        {!required && optionalLabel ? <OptionalMark /> : null}
      </label>
      {children({ id, describedBy, invalid: problem !== null, required })}
      {meta.description ? (
        <p id={descId} className="field-desc">
          {meta.description}
        </p>
      ) : null}
      <ProblemLine id={problemLineId} problem={problem} />
    </div>
  );
}

/**
 * The one line under a field that says what is wrong with its value (red when saving fails, amber when only the site
 * ignores it). The line is always in the page, empty and hidden while there is no problem: a screen reader says a
 * live region's change, but often not a region that arrives already filled (UXF2-B7-B, B7-08). The control points at
 * it (`aria-describedby`) only while it holds a problem. The icon says it without colour: a circle for a problem that
 * stops the save, a triangle for a warning.
 */
function ProblemLine({ id, problem }: { id: string; problem: FieldProblem | null }) {
  if (!problem) return <p id={id} role="status" className="visually-hidden" />;
  return (
    <p id={id} role="status" className={`save-status ${problem.blocksSave ? "save-status-error" : "save-status-warn"}`}>
      {problem.blocksSave ? <CircleAlert aria-hidden="true" size={16} /> : <TriangleAlert aria-hidden="true" size={16} />}
      <span>{problem.text}</span>
    </p>
  );
}

/** Fields of the doctor's office describe another person: the browser must not offer the Owner's own saved address or phone (UXF2-B7-B, B7-04). */
const CONTACT_PATH_PREFIX = "contact.";

function autoCompleteFor(path: string): "off" | undefined {
  return path.startsWith(CONTACT_PATH_PREFIX) ? "off" : undefined;
}

/** What a single-line `TextField` can be: the `type` picks the keyboard on a
 *  phone and, for a date, a real picker. The stored value stays a plain string
 *  either way (a date input's value is `YYYY-MM-DD`, or `""`). */
export type TextFieldType = "text" | "date" | "url" | "tel" | "email";

/** The language of a date box: Greek. Firefox and Safari draw the box in it; Chromium and Edge ignore it, so the chosen day is also written in Greek under the box (`GreekDateLine`). */
const DATE_INPUT_LANGUAGE = "el";

function dateInputLang(type: TextFieldType | undefined): string | undefined {
  return type === "date" ? DATE_INPUT_LANGUAGE : undefined;
}

/**
 * The problem shown under a text field: `problem` when the caller gives one (a rule that needs more than the
 * value, such as a repeated identifier), else what `fieldProblem` finds for the path.
 */
function shownProblem(path: string, value: string | null, problem: FieldProblem | null | undefined): FieldProblem | null {
  return problem !== undefined ? problem : fieldProblem(path, value);
}

export function TextField({
  path,
  value,
  onChange,
  multiline = false,
  type,
  problem,
  readOnly = false,
  onBlur,
  required,
}: {
  path: string;
  value: string;
  onChange: (next: string) => void;
  multiline?: boolean;
  /** Ignored when `multiline`. */
  type?: TextFieldType;
  /** Replaces the path's own check (`fieldProblem`); `null` shows none. */
  problem?: FieldProblem | null;
  /** Shown, selectable and copyable, but not editable (a form identifier in use). */
  readOnly?: boolean;
  /** Called when the keyboard leaves the input (an identifier that was not accepted goes back to the saved one). */
  onBlur?: () => void;
  /** As on `FieldShell`: the field is required though its path is not in `field-checks`. */
  required?: boolean;
}) {
  // A whole pasted `<iframe …>` snippet in an address field keeps only its src (audit 38 SECTB-02).
  const write = (next: string) => onChange(type === "url" && !multiline ? embedSrcFromPaste(next) : next);
  // When the keyboard leaves: the usual slips of a checked field are made good and the box shows the result (UXF-16).
  const valueOnFocus = useRef<string | undefined>(undefined);
  const handleFocus = () => {
    valueOnFocus.current = value;
  };
  const handleBlur = () => {
    const normalised = normaliseOnBlur(path, value, valueOnFocus.current);
    if (!readOnly && normalised !== value) onChange(normalised);
    onBlur?.();
  };
  // What the site shows while this field is empty, when it derives it from other fields (`derived-texts-context.tsx`).
  const derived = useDerivedText(path);
  const derivedPlaceholder = shownDerivedText(derived, { el: value, en: "" }, "el") ?? undefined;
  // The day of a date box written in Greek under it: Chromium ignores `lang` and draws its own format (UXF-35 review M2).
  const dateText = type === "date" && !multiline ? greekDateText(value) : null;
  return (
    <FieldShell path={path} problem={shownProblem(path, value, problem)} required={required} optionalLabel={!readOnly}>
      {(ids) => {
        const derivedId = derived && derivedPlaceholder !== undefined ? `${ids.id}-derived` : undefined;
        const dateId = dateText !== null ? `${ids.id}-date` : undefined;
        const describedBy = [ids.describedBy, derivedId, dateId].filter(Boolean).join(" ") || undefined;
        const inputBox = (
          <TextFieldInputBox
            ids={ids}
            describedBy={describedBy}
            type={type}
            path={path}
            readOnly={readOnly}
            value={value}
            placeholder={derivedPlaceholder}
            onWrite={write}
            onFocus={handleFocus}
            onBlur={handleBlur}
          />
        );
        const control = multiline ? (
          <TextFieldTextarea
            ids={ids}
            describedBy={describedBy}
            path={path}
            readOnly={readOnly}
            value={value}
            onChange={onChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
          />
        ) : readOnly ? (
          // A value shown only to be read (the folder name): a small copy button beside the read-only box.
          <div className="kit-copy-row">
            {inputBox}
            <CopyValueButton value={value} name={fieldMeta(path).label} />
          </div>
        ) : (
          inputBox
        );
        return (
          <>
            {control}
            <GreekDateLine id={`${ids.id}-date`} text={dateText} />
            <TextFieldDerivedNote id={derivedId} source={derived && derivedPlaceholder !== undefined ? derived.from : null} />
          </>
        );
      }}
    </FieldShell>
  );
}

/** The single-line box of a `TextField` (its `type` picks the phone keyboard or a date picker). */
function TextFieldInputBox({
  ids,
  describedBy,
  type,
  path,
  readOnly,
  value,
  placeholder,
  onWrite,
  onFocus,
  onBlur,
}: {
  ids: FieldControlIds;
  describedBy: string | undefined;
  type: TextFieldType | undefined;
  path: string;
  readOnly: boolean;
  value: string;
  placeholder: string | undefined;
  onWrite: (next: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  return (
    <input
      id={ids.id}
      aria-describedby={describedBy}
      aria-invalid={ids.invalid || undefined}
      aria-required={ids.required || undefined}
      type={type}
      lang={dateInputLang(type)}
      autoComplete={autoCompleteFor(path)}
      className={`field-input ${fieldSizeClass(path, type ?? "text")}`}
      readOnly={readOnly}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onWrite(e.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  );
}

/** The multi-line box of a `TextField`. */
function TextFieldTextarea({
  ids,
  describedBy,
  path,
  readOnly,
  value,
  onChange,
  onFocus,
  onBlur,
}: {
  ids: FieldControlIds;
  describedBy: string | undefined;
  path: string;
  readOnly: boolean;
  value: string;
  onChange: (next: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  return (
    <textarea
      id={ids.id}
      aria-describedby={describedBy}
      aria-invalid={ids.invalid || undefined}
      aria-required={ids.required || undefined}
      className={`field-input ${fieldSizeClass(path, "multiline")}`}
      rows={3}
      readOnly={readOnly}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  );
}

/** The line under a text field that says what the site shows while the field is empty, when it derives that from other fields. */
function TextFieldDerivedNote({ id, source }: { id: string | undefined; source: DerivedSource | null }) {
  if (!source) return null;
  return (
    <p id={id} className="field-desc" data-derived-from="">
      {derivedSourceText(source)}
    </p>
  );
}

/** A `string | null` field — an empty input writes back `null`, matching
 * every such field's own schema default. */
export function NullableTextField({
  path,
  value,
  onChange,
  type,
  problem,
  inputMode,
}: {
  path: string;
  value: string | null;
  onChange: (next: string | null) => void;
  /** The keyboard a phone offers, as on `TextField`; left out, the input has no `type` attribute, as before. */
  type?: TextFieldType;
  /** As on `TextField`. */
  problem?: FieldProblem | null;
  /** `numeric` for a code made of digits (ΑΦΜ, ΓΕΜΗ): a phone shows its number pad, the text stays a text. */
  inputMode?: "numeric";
}) {
  const valueOnFocus = useRef<string | undefined>(undefined);
  const dateText = type === "date" ? greekDateText(value) : null;
  return (
    <FieldShell path={path} problem={shownProblem(path, value, problem)} optionalLabel>
      {(ids) => (
        <>
          <input
            id={ids.id}
            aria-describedby={[ids.describedBy, dateText !== null ? `${ids.id}-date` : undefined].filter(Boolean).join(" ") || undefined}
            aria-invalid={ids.invalid || undefined}
            aria-required={ids.required || undefined}
            type={type}
            lang={dateInputLang(type)}
            inputMode={inputMode}
            autoComplete={autoCompleteFor(path)}
            className={`field-input ${fieldSizeClass(path, type ?? "text")}`}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
            onFocus={() => {
              valueOnFocus.current = value ?? "";
            }}
            onBlur={() => {
              const normalised = normaliseOnBlur(path, value ?? "", valueOnFocus.current);
              if (normalised !== (value ?? "")) onChange(normalised === "" ? null : normalised);
            }}
          />
          <GreekDateLine id={`${ids.id}-date`} text={dateText} />
        </>
      )}
    </FieldShell>
  );
}

/** The note of a parts «Εικόνα» set to «Ελεύθερη»: its shape and frame tokens stay stored but do not apply (§3.4). */
export function partsImageFrameNote(): string {
  return ui("Με «Ελεύθερη» δεν ισχύουν το Σχήμα, η Προσαρμογή, το Περίγραμμα, οι Γωνίες και η Σκιά.");
}

interface ImageFrameChoiceProps {
  /** What the picture is: a photo (a shape, a background, rounded corners) or an icon (a coloured circle). */
  noun: "photo" | "icon";
  /** The stored frame: only the exact "free" is free and only "plain" is without background, anything else is framed. */
  value: unknown;
  /** "free" or "plain" is stored; null deletes the key («Με πλαίσιο» is the absence of the key). */
  onChange: (next: ChosenFrame | null) => void;
  /** An extra line under the description, e.g. what stops applying while the picture is free. */
  note?: string;
  /** The chosen image's path, for the hint that a .jpg has no transparent background. */
  imagePath?: string | null;
}

const JPEG_PATH = /\.jpe?g$/i;

/** What a photo's frame choice says: one line, and today's explanation of the three choices behind «Περισσότερα» (UXF3-D, C2-07). */
const PHOTO_FRAME_HINT: LookHint = {
  short: "Με πλαίσιο, Ελεύθερη ή Χωρίς φόντο: πώς φαίνεται η φωτογραφία στη θέση της.",
  more: "Με πλαίσιο: η φωτογραφία μπαίνει στο σχήμα της θέσης της, πάνω σε απαλό φόντο και με στρογγυλεμένες γωνίες, και κόβεται όσο χρειάζεται. Ελεύθερη: φαίνεται ολόκληρη, με το δικό της σχήμα, χωρίς φόντο, γωνίες και σκιά. Ταιριάζει σε φωτογραφία με διάφανο φόντο (.png ή .webp), π.χ. τον ιατρό «κομμένο» από το φόντο του. Χωρίς φόντο: το ίδιο πλαίσιο, χωρίς το απαλό φόντο του· ταιριάζει σε φωτογραφία με διάφανο φόντο.",
};

/**
 * The frame choice of one picture (IMAGE-FRAME-DESIGN §5, §13): three radio buttons in a labelled group, «Με πλαίσιο»
 * (today's look, the default), «Ελεύθερη» (the whole picture, no background, corners or shadow) and «Χωρίς φόντο»
 * (the framed look without its background fill). Drawn by
 * `MediaPathField` under a chosen image, and alone where a picture has no picker of its own.
 */
export function ImageFrameChoice({ noun, value, onChange, note, imagePath }: ImageFrameChoiceProps) {
  const id = useId();
  const free = isFreeFrame(value);
  const plain = isPlainFrame(value);
  const isIcon = noun === "icon";
  return (
    <fieldset className="field admin-frame-choice" aria-describedby={isIcon ? `${id}-desc` : `${id}-desc-short`}>
      <legend className="field-label">{isIcon ? ui("Πλαίσιο εικονιδίου") : ui("Πλαίσιο φωτογραφίας")}</legend>
      <label className="field-toggle">
        <input type="radio" name={id} checked={!free && !plain} onChange={() => onChange(null)} />
        <span>{ui("Με πλαίσιο")}</span>
      </label>
      <label className="field-toggle">
        <input type="radio" name={id} checked={free} onChange={() => onChange("free")} />
        <span>{isIcon ? ui("Ελεύθερο (χωρίς πλαίσιο)") : ui("Ελεύθερη (χωρίς πλαίσιο)")}</span>
      </label>
      <label className="field-toggle">
        <input type="radio" name={id} checked={plain} onChange={() => onChange("plain")} />
        <span>{ui("Χωρίς φόντο")}</span>
      </label>
      <p id={`${id}-desc`} className="field-desc">
        {isIcon ? (
          <>
            {ui("Με πλαίσιο: το εικονίδιο μέσα σε χρωματιστό κύκλο. Ελεύθερο: μόνο το εικονίδιο, στο μέγεθος του κύκλου, χωρίς φόντο.")} {ui("Χωρίς φόντο: ο ίδιος κύκλος, χωρίς το χρώμα του.")}
          </>
        ) : (
          <MoreHint hint={PHOTO_FRAME_HINT} about={ui("Πλαίσιο φωτογραφίας")} shortId={`${id}-desc-short`} />
        )}
      </p>
      {free && imagePath && JPEG_PATH.test(imagePath) ? (
        <p className="field-desc">{ui("Αυτή η φωτογραφία (.jpg) δεν έχει διάφανο φόντο: με «Ελεύθερη» φαίνεται ολόκληρη, μαζί με το δικό της φόντο.")}</p>
      ) : null}
      {note ? <p className="field-desc">{note}</p> : null}
    </fieldset>
  );
}

/**
 * A `content/media/...` path field with a picker over the library: the site's
 * committed images plus the ones uploaded or cropped this session and not yet
 * published («πρόχειρο»). Both lists are already in memory
 * (`media-context.tsx`), so choosing makes no request. The text input stays
 * editable by hand — a path typed or pasted is still a valid value, and the
 * missing-media warning still covers one that names no file — and an emptied
 * input writes back `null`, like `NullableTextField`.
 *
 * The grid mounts only while the picker is open. `rowLabel` names this field
 * when the same one repeats on a page (freeform elements), so its buttons stay
 * apart for a screen reader.
 */
export function MediaPathField({
  path,
  value,
  onChange,
  rowLabel,
  frame,
}: {
  path: string;
  value: string | null;
  onChange: (next: string | null) => void;
  rowLabel?: string;
  /** Draws the frame choice under the picture while one is chosen. The caller deletes the frame key when it clears the image. */
  frame?: Omit<ImageFrameChoiceProps, "imagePath">;
}) {
  const label = fieldMeta(path).label;
  const target = rowLabel ? `${label} (${rowLabel})` : label;
  const items = usePickableMedia();
  const knownPaths = useKnownMediaPaths();
  const [open, setOpen] = useState(false);
  const pickerId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  // What the field holds names its buttons: an icon, the logo, an image or a photo (UXF2-B4-G).
  const noun = mediaNounFor(path);
  const words = mediaWords(noun);
  const problem = mediaPathProblem(value, knownPaths, noun);
  // The path box is for the few who paste a path; it opens by itself when the path names no file, so the problem is in view.
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const current = value ? items.find((m) => m.path === value) : undefined;
  // Only a file the library holds has a thumbnail: a path that is not there is a missing file, and its
  // `/media/…` address is the published site's, not the local editor's (live test 2026-10-04: a slow 404).
  const previewUrl = current?.thumbUrl ?? null;

  // Closing puts the keyboard back on the button that opened the picker.
  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  // UXF2-B4-F: «Περικοπή / περιστροφή…» on the chosen photo. Offered only where the crop can be written (a site that
  // takes uploads), for a photo of the library that the crop editor opens (not an SVG).
  const upload = useMediaUpload();
  const cropType = value ? croppableType(value) : null;
  const canCrop = upload !== null && current !== undefined && value !== null && cropType !== null;
  const [cropping, setCropping] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  // The file the last crop put in the field: its line shows only while the field still holds it, so a removed,
  // typed-over or undone photo does not keep saying «μπήκε στο πεδίο».
  const [croppedPath, setCroppedPath] = useState<string | null>(null);
  const cropDone = croppedPath !== null && croppedPath === value;
  const cropButtonRef = useRef<HTMLButtonElement>(null);

  function closeCrop() {
    setCropping(false);
    cropButtonRef.current?.focus();
  }

  // «Άκυρο» after a failed save: the failure belonged to the editor that is now closed.
  function cancelCrop() {
    setCropError(null);
    closeCrop();
  }

  // The new file becomes the field's value in one change; the original stays in «Πολυμέσα».
  async function saveCrop(result: CropResult) {
    if (upload === null || value === null) return;
    const taken = knownPaths ?? new Set(items.map((item) => item.path));
    const failure = await saveCropAndChoose(value, result, taken, upload, (path) => {
      setCroppedPath(path);
      onChange(path);
    });
    setCropError(failure);
    if (failure === null) closeCrop();
  }

  return (
    // The picker comes first: a typed path that names no file of the site shows nothing (MEDIA-05, SECTA-07).
    <FieldShell path={path} problem={problem}>
      {(ids) => (
        <>
          <MediaPathFieldButtons
            ids={ids}
            toggleRef={toggleRef}
            open={open}
            pickerId={pickerId}
            hasValue={Boolean(value)}
            words={words}
            target={target}
            onToggle={() => setOpen((o) => !o)}
            onRemove={() => onChange(null)}
          />
          <MediaPathFieldPreview previewUrl={previewUrl} free={isFreeFrame(frame?.value)} />
          <MediaPathFieldCrop
            canCrop={canCrop}
            target={target}
            cropButtonRef={cropButtonRef}
            onStart={() => {
              setCroppedPath(null);
              setCropError(null);
              setCropping(true);
            }}
            editorTarget={cropping && canCrop ? { label: mediaFileName(value), url: originalMediaUrl(current.thumbUrl), sourcePath: value, mimeType: cropType } : null}
            onCancel={cancelCrop}
            onSave={saveCrop}
            cropError={cropError}
            cropDone={cropDone}
          />
          {frame && value ? <ImageFrameChoice {...frame} imagePath={value} /> : null}
          <MediaPathFieldAdvanced
            ids={ids}
            value={value}
            target={target}
            open={advancedOpen || problem !== null}
            onToggle={setAdvancedOpen}
            onChange={onChange}
          />
          {open ? (
            <MediaPicker
              id={pickerId}
              items={items}
              isPicked={(candidate) => candidate === value}
              onTile={(picked) => {
                onChange(picked);
                close();
              }}
              onClose={close}
            />
          ) : null}
        </>
      )}
    </FieldShell>
  );
}

/** The button that opens the picker («Επιλογή…» / «Αλλαγή…») and, while the field holds a picture, the one that removes it. */
function MediaPathFieldButtons({
  ids,
  toggleRef,
  open,
  pickerId,
  hasValue,
  words,
  target,
  onToggle,
  onRemove,
}: {
  ids: FieldControlIds;
  toggleRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  pickerId: string;
  hasValue: boolean;
  words: ReturnType<typeof mediaWords>;
  target: string;
  onToggle: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="media-path-row">
      <button
        ref={toggleRef}
        id={ids.id}
        type="button"
        className="button-ghost"
        data-field-primary=""
        aria-describedby={ids.describedBy}
        aria-expanded={open}
        aria-controls={open ? pickerId : undefined}
        aria-label={hasValue ? words.changeNamed(target) : words.chooseNamed(target)}
        onClick={onToggle}
      >
        {hasValue ? words.change : words.choose}
      </button>
      {hasValue ? (
        <button type="button" className="button-ghost" aria-label={words.removeNamed(target)} onClick={onRemove}>
          {words.remove}
        </button>
      ) : null}
    </div>
  );
}

/** The thumbnail of the chosen picture, when the library holds the file. */
function MediaPathFieldPreview({ previewUrl, free }: { previewUrl: string | null; free: boolean }) {
  if (!previewUrl) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a media-library file or an in-memory data: URL; next/image cannot optimise either
    <img src={previewUrl} alt="" className={free ? "media-pick-preview admin-frame-free" : "media-pick-preview"} loading="lazy" decoding="async" />
  );
}

/** The crop button, the crop editor while it is open, and the two status lines (a failed save, a crop that went into the field). */
function MediaPathFieldCrop({
  canCrop,
  target,
  cropButtonRef,
  onStart,
  editorTarget,
  onCancel,
  onSave,
  cropError,
  cropDone,
}: {
  canCrop: boolean;
  target: string;
  cropButtonRef: RefObject<HTMLButtonElement | null>;
  onStart: () => void;
  editorTarget: ComponentProps<typeof MediaEditor>["target"] | null;
  onCancel: () => void;
  onSave: ComponentProps<typeof MediaEditor>["onSave"];
  cropError: string | null;
  cropDone: boolean;
}) {
  return (
    <>
      {canCrop ? (
        <button
          ref={cropButtonRef}
          type="button"
          className="button-ghost"
          aria-label={ui("Περικοπή / περιστροφή: {name}", { name: target })}
          onClick={onStart}
        >
          {ui("Περικοπή / περιστροφή…")}
        </button>
      ) : null}
      {editorTarget ? <MediaEditor target={editorTarget} onCancel={onCancel} onSave={onSave} saveLabel="Αποθήκευση και χρήση" /> : null}
      <p className={cropError ? "save-status save-status-error" : "visually-hidden"} role="alert">
        {cropError ?? ""}
      </p>
      <p className={cropDone ? "save-status save-status-ok" : "visually-hidden"} role="status">
        {cropDone ? ui("Η νέα εικόνα μπήκε στο πεδίο· η αρχική μένει στα «Πολυμέσα».") : ""}
      </p>
    </>
  );
}

/** The path box for the few who paste a path, folded away until opened (or until the path has a problem). */
function MediaPathFieldAdvanced({
  ids,
  value,
  target,
  open,
  onToggle,
  onChange,
}: {
  ids: FieldControlIds;
  value: string | null;
  target: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  onChange: (next: string | null) => void;
}) {
  return (
    <details className="admin-details" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>{ui("Για προχωρημένους")}</summary>
      <input
        id={`${ids.id}-path`}
        data-path-box=""
        aria-describedby={ids.describedBy}
        aria-invalid={ids.invalid || undefined}
        aria-required={ids.required || undefined}
        aria-label={`${ui("Διαδρομή εικόνας")}: ${target}`}
        className="field-input field-size-l"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
      />
    </details>
  );
}

/** The name of a picker tile, spoken and shown on hover: the visible file name, never the storage path (UXF2-B7-B, B7-10). */
function tileName(path: string): string {
  return ui("Εικόνα: {name}", { name: pickCaption(path) });
}

/**
 * The open picker: a search box over a grid of tiles. Its query lives here, so closing
 * the picker forgets it. One picker for both uses: `MediaPathField` picks one image (a tile picks and closes),
 * a list's «Πολλές εικόνες…» toggles several (`field-kit-lists.tsx`, which passes its `intro`
 * sentence and its add button as `actions`). `isPicked` marks a tile pressed. `actions` come after the tiles,
 * where the choosing ends and next in the keyboard order, never above a grid the owner has scrolled past.
 */
export function MediaPicker({
  id,
  items,
  label = "Επιλογή φωτογραφίας",
  intro,
  actions,
  several = false,
  isPicked,
  onTile,
  onClose,
}: {
  id: string;
  items: PickableMedia[];
  label?: string;
  intro?: ReactNode;
  actions?: ReactNode;
  /** The upload may take several files (the list's picker); a single field's takes one. */
  several?: boolean;
  isPicked: (path: string) => boolean;
  onTile: (path: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const shown = filterPickable(items, query);
  const total = countPickable(items, query);
  const upload = useMediaUpload();
  const knownPaths = useKnownMediaPaths();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // The same upload as the media card; what went up is then chosen, as if its tile had been pressed.
  async function uploadPhotos(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (files.length === 0 || upload === null) return;
    setUploading(true);
    setUploadError(null);
    try {
      const taken = knownPaths ?? new Set(items.map((item) => item.path));
      setUploadError(await uploadAndChoose(files, taken, upload, onTile));
    } finally {
      setUploading(false);
    }
  }

  // The picker is inline, not an overlay: it is not on the Esc stack. An Esc pressed inside it closes it and stops
  // there (not the sheet or dialog it sits in, nor the inspector's Esc); an Esc elsewhere leaves it open.
  return (
    <div
      id={id}
      className="media-picker"
      role="dialog"
      aria-label={ui(label)}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      {intro}
      <MediaPickerSearchRow
        query={query}
        onQuery={setQuery}
        canUpload={Boolean(upload)}
        uploading={uploading}
        several={several}
        fileInputRef={fileInputRef}
        onFiles={uploadPhotos}
        onClose={onClose}
      />
      <p className={uploadError ? "save-status save-status-error" : "visually-hidden"} role="alert">
        {uploadError ?? ""}
      </p>
      <MediaPickerTiles empty={items.length === 0} canUpload={Boolean(upload)} shown={shown} total={total} isPicked={isPicked} onTile={onTile} />
      {actions}
    </div>
  );
}

/** The search box, the upload button (where the site takes uploads) and «Κλείσιμο» of the open picker. */
function MediaPickerSearchRow({
  query,
  onQuery,
  canUpload,
  uploading,
  several,
  fileInputRef,
  onFiles,
  onClose,
}: {
  query: string;
  onQuery: (next: string) => void;
  canUpload: boolean;
  uploading: boolean;
  several: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFiles: (files: FileList | null) => unknown;
  onClose: () => void;
}) {
  return (
    <div className="media-path-row">
      <input
        className={`field-input ${fieldSizeClass("q", "text")}`}
        aria-label={ui("Αναζήτηση με όνομα αρχείου…")}
        placeholder={ui("Αναζήτηση με όνομα αρχείου…")}
        autoFocus
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
      {canUpload ? (
        <>
          <button type="button" className="button-ghost" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
            {uploading ? ui("Μεταφόρτωση…") : ui("Ανέβασμα φωτογραφίας…")}
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" multiple={several} hidden onChange={(e) => void onFiles(e.target.files)} />
        </>
      ) : null}
      <button type="button" className="button-ghost" onClick={onClose}>
        {ui("Κλείσιμο")}
      </button>
    </div>
  );
}

/** What the picker shows under its search row: a sentence while the library is empty or nothing matches, else the grid of tiles. */
function MediaPickerTiles({
  empty,
  canUpload,
  shown,
  total,
  isPicked,
  onTile,
}: {
  empty: boolean;
  canUpload: boolean;
  shown: PickableMedia[];
  total: number;
  isPicked: (path: string) => boolean;
  onTile: (path: string) => void;
}) {
  if (empty) {
    return <p className="field-desc">{canUpload ? ui("Δεν υπάρχουν ακόμη φωτογραφίες. Ανεβάστε την πρώτη.") : ui("Δεν υπάρχουν ακόμη φωτογραφίες.")}</p>;
  }
  if (shown.length === 0) {
    return <p className="field-desc">{ui("Καμία εικόνα δεν ταιριάζει με την αναζήτηση.")}</p>;
  }
  return (
    <>
      <MediaPickerGrid shown={shown} isPicked={isPicked} onTile={onTile} />
      {total > shown.length ? (
        <p className="field-desc">
          {ui("Εμφανίζονται οι πρώτες {shown} από {total} εικόνες — γράψτε στην αναζήτηση για να βρείτε τις υπόλοιπες.", {
            shown: shown.length,
            total,
          })}
        </p>
      ) : null}
    </>
  );
}

/** The grid of picture tiles; a tile is pressed while `isPicked` says so. */
function MediaPickerGrid({ shown, isPicked, onTile }: { shown: PickableMedia[]; isPicked: (path: string) => boolean; onTile: (path: string) => void }) {
  return (
    <div className="media-pick-grid">
      {shown.map((m) => (
        <button
          key={m.path}
          type="button"
          className="media-pick"
          title={tileName(m.path)}
          aria-label={tileName(m.path)}
          aria-pressed={isPicked(m.path)}
          onClick={() => onTile(m.path)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a media-library file served by the editor; next/image cannot optimise it */}
          <img src={m.thumbUrl} alt="" loading="lazy" decoding="async" />
          <span className="media-pick-caption">{pickCaption(m.path)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A required number. `min`/`max`/`step` go to the `<input>` (spinner limits, mobile keyboard) *and* to
 * `useNumberDraft`, the one typing behaviour of every number box: while typing only a number inside the range
 * reaches the document (a «12» in a 0–5 rating waits, with a line naming the range), and on leaving the number
 * moves inside it and the line says which number was kept. Clearing the field, or a half-typed «-» / «4.»,
 * leaves the document on its last value instead of rewriting it to 0 under the owner's fingers.
 *
 * `emptyValue` is for a number whose one value means «not filled in yet» (the
 * rating's average and count start at 0, `emptyRating`): that value shows as an
 * empty input rather than a figure that reads like a real one, and emptying the
 * input on purpose writes it back.
 */
export function NumberField({
  path,
  value,
  onChange,
  min,
  max,
  step,
  emptyValue,
}: {
  path: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  emptyValue?: number;
}) {
  // A figure with decimals (a rating's 4,7) is typed as text, so a Greek decimal comma is read as one, and shown
  // as one again once the field is left.
  const decimal = step !== undefined && !Number.isInteger(step);
  const stored = decimal ? shownNumber(value) : String(value);
  const draft = useNumberDraft({
    value,
    storedText: value === emptyValue ? "" : stored,
    min,
    max,
    step,
    decimal,
    onSet: onChange,
    onEmpty:
      emptyValue === undefined
        ? undefined
        : () => {
            if (value !== emptyValue) onChange(emptyValue);
          },
  });
  return (
    <FieldShell path={path} problem={draft.note ? { text: draft.note, blocksSave: false } : null}>
      {(ids) => (
        <input
          id={ids.id}
          aria-describedby={ids.describedBy}
          aria-invalid={draft.note ? true : undefined}
          type={decimal ? "text" : "number"}
          inputMode={decimal ? "decimal" : undefined}
          className={`field-input ${fieldSizeClass(path, "number")}`}
          min={decimal ? undefined : min}
          max={decimal ? undefined : max}
          step={decimal ? undefined : step}
          value={draft.text}
          onChange={draft.onChange}
          onBlur={draft.onBlur}
        />
      )}
    </FieldShell>
  );
}

/** A `number | null` whole-number field (a year, a duration in minutes) — an
 * empty input writes back `null`; anything else is truncated to an integer,
 * matching such a field's own `z.number().int().nullable()` schema. `min` / `max` only advise: a value outside
 * them is kept and said under the field (audit 38 SITE-12), as the site still accepts it. */
export function NullableNumberField({
  path,
  value,
  onChange,
  min,
  max,
}: {
  path: string;
  value: number | null;
  onChange: (next: number | null) => void;
  min?: number;
  max?: number;
}) {
  // Text the browser cannot read as a number («2e») only waits, with a line saying so, until the field is left and
  // shows the stored number again.
  const draft = useNumberDraft({
    value: value ?? undefined,
    storedText: value === null ? "" : String(value),
    min,
    max,
    step: 1,
    advisory: true,
    onSet: onChange,
    onEmpty: () => onChange(null),
  });
  const warning = draft.note ?? outsideRangeWarning(value, { min, max });
  return (
    <FieldShell path={path} problem={warning ? { text: warning, blocksSave: false } : null}>
      {(ids) => (
        <input
          id={ids.id}
          aria-describedby={ids.describedBy}
          aria-invalid={warning ? true : undefined}
          type="number"
          min={min}
          max={max}
          step={1}
          className={`field-input ${fieldSizeClass(path, "number")}`}
          value={draft.text}
          onChange={draft.onChange}
          onBlur={draft.onBlur}
        />
      )}
    </FieldShell>
  );
}

/**
 * A whole number that may be absent: a section prop whose absence means «use the default» (`doctor-hero`'s
 * `backgroundVeil`, 50 to 95, default 70). It shows the number the site actually uses (`resolve`: the
 * default while nothing is stored, a stray stored number moved into range) and, emptied, reports
 * `undefined` so the caller deletes the key. While the field is being typed in the empty text stays on
 * screen, with the default as its placeholder, and the default comes back when it is left. Typing follows
 * `useNumberDraft` like every number box: only a number inside `min`–`max` is committed while typing (the «6» of a
 * typed «62» waits), and on leaving a number still outside the bounds moves to the nearest one, with a line saying so.
 *
 * `unsetShowsDefault={false}` is for a number the site does not default (a spec field marked `required`: a
 * video file's width, without which the file is ignored): while nothing is stored the input is empty — what
 * the site has — and the default is only its placeholder.
 */
export function OptionalNumberField({
  path,
  value,
  resolve,
  min,
  max,
  unsetShowsDefault = true,
  onChange,
}: {
  path: string;
  /** What the document holds; `undefined` when nothing usable is stored. */
  value: number | undefined;
  /** The number the site uses for `value`, its default for `undefined`. */
  resolve: (stored: number | undefined) => number;
  min: number;
  max: number;
  unsetShowsDefault?: boolean;
  onChange: (next: number | undefined) => void;
}) {
  const draft = useNumberDraft({
    value,
    storedText: value === undefined && !unsetShowsDefault ? "" : String(resolve(value)),
    min,
    max,
    step: 1,
    onSet: onChange,
    onEmpty: () => onChange(undefined),
  });
  return (
    <FieldShell path={path} problem={draft.note ? { text: draft.note, blocksSave: false } : null}>
      {(ids) => (
        <input
          id={ids.id}
          aria-describedby={ids.describedBy}
          aria-invalid={draft.note ? true : undefined}
          type="number"
          inputMode="numeric"
          className={`field-input ${fieldSizeClass(path, "number")}`}
          min={min}
          max={max}
          step={1}
          placeholder={String(resolve(undefined))}
          value={draft.text}
          onChange={draft.onChange}
          onBlur={draft.onBlur}
        />
      )}
    </FieldShell>
  );
}

export function ToggleField({
  path,
  value,
  onChange,
}: {
  path: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const meta = fieldMeta(path);
  const id = useId();
  const card = TOGGLE_SPOKEN_CARD[path];
  return (
    <ToggleRow
      id={id}
      checked={value}
      onChange={onChange}
      label={meta.label}
      description={meta.description ? `— ${meta.description}` : undefined}
      spokenContext={card ? ui(SITE_GROUP_LABELS[card]) : undefined}
    />
  );
}

/**
 * Switches whose short label is the same in two settings cards (UXF2-B4-I review): a screen reader's list of
 * controls, or a voice command, could not tell them apart, so their name ends with the card's name, unseen.
 */
const TOGGLE_SPOKEN_CARD: Record<string, SiteGroup> = {
  "announcement.enabled": "announcement",
  "site.mobileBar.enabled": "mobileBar",
};

/**
 * A switch with its name and a line of explanation (UXF2-B4-I). The whole row is the `<label>`, so a tap anywhere on
 * it toggles (44 px high on touch); the checkbox is named by the short label alone (`aria-labelledby`) and described
 * by the explanation (`aria-describedby`), so a screen reader says «Name, checkbox, not checked, explanation»
 * instead of reading the whole sentence as the name. The caller gives the `id` (`useId`, or a fixed one).
 */
export function ToggleRow({
  id,
  checked,
  onChange,
  label,
  description,
  spokenContext,
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  /** Shown after the label, as given (the dash is the caller's). */
  description?: string;
  /** Said after the label but not shown, when the label alone repeats elsewhere (already in the interface language). */
  spokenContext?: string;
}) {
  const nameId = `${id}-name`;
  const descId = description ? `${id}-desc` : undefined;
  return (
    <label className="field-toggle">
      <input id={id} type="checkbox" aria-labelledby={nameId} aria-describedby={descId} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span id={nameId} className="field-label">
          {label}
          {spokenContext ? <span className="visually-hidden">{`, ${spokenContext}`}</span> : null}
        </span>
        {description ? (
          <span id={descId} className="field-desc">
            {` ${description}`}
          </span>
        ) : null}
      </span>
    </label>
  );
}

/** How a richer chooser draws `ChoiceField`'s radiogroup — the variant cards of `field-kit-lists.tsx`. */
export interface ChoiceLook<O> {
  /** The group's classes (plain: `field`). */
  className: string;
  /** Rendered first inside the group, e.g. the `<style>` the look needs. */
  before?: ReactNode;
  /** A wrapper around the options (plain: none, they sit straight in the group). */
  listClassName?: string;
  /** Each option's `<label>` classes (plain: `field-toggle`). */
  optionClassName: string;
  /** Drawn between an option's radio and its name, e.g. its schematic. */
  decoration?: (option: O) => ReactNode;
}

/**
 * One choice out of a few, as radio buttons so every option is visible at once (a section prop that holds one
 * of a handful of keywords: `doctor-hero`'s `layout` and `backgroundPosition`): native radio buttons in one
 * labelled `radiogroup` (its description linked). `value` must be one of the options: the caller reads a stored
 * value that is missing or unknown the way the renderer does (its default), so exactly one option is always
 * selected. `look` dresses the same group up (the variant chooser); without it the markup is the plain list.
 */
export function ChoiceField<T extends string, O extends { value: T; label: string } = { value: T; label: string }>({
  path,
  value,
  options,
  onChange,
  look,
  label,
  descriptionMore,
}: {
  path: string;
  value: T;
  options: readonly O[];
  onChange: (next: T) => void;
  look?: ChoiceLook<O>;
  /** Shown in place of the field's own label (a choice inside a group of the same name, UXF-34). */
  label?: string;
  /** The rest of the description, behind «Περισσότερα» (V3-9); the field's own description stays the short line. */
  descriptionMore?: string;
}) {
  const meta = fieldMeta(path);
  const id = useId();
  const descId = meta.description ? `${id}-desc` : undefined;
  // With a rest behind «Περισσότερα» the group is described by the short line alone, not also by the button's name.
  const shortId = descId && descriptionMore !== undefined ? `${descId}-short` : undefined;
  const radios = options.map((option) => (
    <label key={option.value} className={look?.optionClassName ?? "field-toggle"}>
      <input
        type="radio"
        name={id}
        value={option.value}
        checked={option.value === value}
        onChange={() => onChange(option.value)}
      />
      {look?.decoration?.(option)}
      <span>{ui(option.label)}</span>
    </label>
  ));
  return (
    <div className={look?.className ?? "field"} role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={shortId ?? descId}>
      {look?.before}
      <span id={`${id}-label`} className="field-label">
        {label ?? meta.label}
      </span>
      {meta.description ? (
        <p id={descId} className="field-desc">
          {descriptionMore === undefined ? (
            meta.description
          ) : (
            <MoreHint hint={{ short: editorLabels[path]?.description ?? "", more: descriptionMore }} about={label ?? meta.label} shortId={shortId} />
          )}
        </p>
      ) : null}
      {look?.listClassName ? <div className={look.listClassName}>{radios}</div> : radios}
    </div>
  );
}

/**
 * A bilingual `{el, en}` value. Defaults to the page-level EL/EN toggle
 * (`useEditorLocale`) but carries its own override — clicking ΕΛ/EN on just
 * this field shows that locale here only, until the page toggle changes
 * again (plan 15 task 7: "per-field EL/EN tabs as the underlying
 * mechanism").
 */
interface LocalizedFieldProps {
  path: string;
  value: Localized;
  onChange: (next: Localized) => void;
  multiline?: boolean;
  /** A long text the site draws as rich text (`RichText`): the rich text field (`RichTextInput`) instead of a
   * plain text box — bold, italic, links, lists and a sub-heading. */
  rich?: boolean;
  /** A live character counter under the field and a warning past this many characters (never blocks saving). */
  advisoryMax?: number;
  /** A search title: the counter counts it with the site name the engine adds (`TitleSuffixContext`). */
  titled?: boolean;
  /** Set by a list widget (`LocalizedListField`) that already shows the
   * field's label and description once above all its rows: the visible label
   * and description are dropped, and this becomes the input's accessible
   * name instead (e.g. "Τομέας εξειδίκευσης 2"). */
  rowLabel?: string;
  /** Set by a list that holds one ΕΛ/EN pair for all its rows: the row shows this language and draws no pair of its own. */
  locale?: EditorLocale;
}

/** The language a key of the ΕΛ/EN pair shows next: ← and → switch, Home is ΕΛ and End is EN; any other key is not the pair's (null). */
export function nextFieldLocale(current: FieldLocale, key: string): FieldLocale | null {
  if (key === "Home") return "el";
  if (key === "End") return "en";
  if (key === "ArrowLeft" || key === "ArrowRight") return current === "el" ? "en" : "el";
  return null;
}

/**
 * The ΕΛ/EN pair of one bilingual box, or of a whole list of them: one Tab stop (roving tabindex: only the pressed language is
 * tabbable, ← → Home End move inside the pair and the focus goes with them), drawn after the box it switches. A language with
 * nothing in it gets the dot; the words «Λείπει το …» (`missing`) are only for a half that is empty while the other is filled, so an
 * optional box left empty in both languages draws no warning.
 */
function FieldLocaleTabs({
  shown,
  onShow,
  empty,
  missing,
  fieldName,
}: {
  shown: FieldLocale;
  onShow: (next: FieldLocale) => void;
  empty: Record<FieldLocale, boolean>;
  missing: Record<FieldLocale, boolean>;
  fieldName: string;
}) {
  const buttons = useRef<Record<FieldLocale, HTMLButtonElement | null>>({ el: null, en: null });
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const next = nextFieldLocale(shown, event.key);
    if (next === null) return;
    event.preventDefault();
    onShow(next);
    buttons.current[next]?.focus();
  }
  return (
    <div className="locale-row">
      <div className="locale-tabs" role="toolbar" aria-label={ui("Γλώσσα πεδίου")} onKeyDown={handleKeyDown}>
        <span className="kit-track">
          <KitStyles />
          {(["el", "en"] as const).map((loc) => (
            <button
              key={loc}
              ref={(element) => {
                buttons.current[loc] = element;
              }}
              type="button"
              aria-pressed={shown === loc}
              aria-label={localeTabFieldName(loc, empty[loc], fieldName)}
              tabIndex={shown === loc ? 0 : -1}
              className={shown === loc ? "locale-tab locale-tab-active" : "locale-tab"}
              title={empty[loc] ? localeTabName(loc, true) : undefined}
              onClick={() => onShow(loc)}
            >
              {LOCALE_TAB_TEXT[loc]}
              {empty[loc] ? <span className="locale-dot" aria-hidden="true" /> : null}
            </button>
          ))}
        </span>
      </div>
      <MissingWords missing={missing} />
    </div>
  );
}

/** «Λείπει το ΕΛ» / «Λείπει το EN» for each half that `missingLocales` calls missing. */
function MissingWords({ missing }: { missing: Record<FieldLocale, boolean> }) {
  return (["el", "en"] as const).map((loc) => (missing[loc] ? <span key={loc} className="locale-missing">{localeMissingText(loc)}</span> : null));
}

/**
 * The halves to call missing in words: one that is empty while the other holds text (a half-finished translation), and never the English
 * of a site that has English off (`englishEnabled`). Both empty: nothing (the dot and the button name say «κενό»).
 */
export function missingLocales(pair: Localized, englishEnabled: boolean): Record<FieldLocale, boolean> {
  const empty = emptyLocales(pair);
  return { el: empty.el && !empty.en, en: englishEnabled && empty.en && !empty.el };
}

/** A ΕΛ/EN button's accessible name: the visible ΕΛ/EN first (`localeTabName`), then the field it switches. */
export function localeTabFieldName(locale: EditorLocale, empty: boolean, fieldName: string): string {
  return `${localeTabName(locale, empty)} (${fieldName})`;
}

/** «από «Όνομα ιατρού»»: where an empty field's derived value comes from, in the interface language. */
function derivedSourceText(source: DerivedSource): string {
  if (source === "specialty") return ui("από «Ειδικότητα»");
  if (source === "doctorNameAndSpecialty") return ui("από «Όνομα ιατρού» και «Ειδικότητα»");
  if (source === "addressParts") return ui("από τα μέρη της διεύθυνσης");
  if (source === "contactEmail") return ui("από «Email επικοινωνίας»");
  return ui("από «Όνομα ιατρού»");
}

/** A bilingual field's text box name: the visible label, then the language shown (the label no longer carries it). */
export function localizedInputName(label: string, locale: EditorLocale): string {
  return `${stripLocaleSuffix(label)}${localeSuffix(locale)}`;
}

export function LocalizedField(props: LocalizedFieldProps) {
  const [pageLocale] = useEditorLocale();
  // Keying on `pageLocale` remounts the inner field (resetting its
  // `override` state) whenever the page-level toggle changes, instead of an
  // effect calling setState on every render of this field.
  return <LocalizedFieldBody key={pageLocale} {...props} pageLocale={pageLocale} />;
}

function LocalizedFieldBody({
  path,
  value,
  onChange,
  multiline = false,
  rich = false,
  advisoryMax,
  titled = false,
  rowLabel,
  locale,
  pageLocale,
}: LocalizedFieldProps & { pageLocale: EditorLocale }) {
  const [override, setOverride] = useState<EditorLocale | null>(null);
  const englishEnabled = useContext(EnglishEnabledContext);
  // A Greek-only site edits Greek alone, even where this field's own EN was picked before English went off (UXF2 V3-5 review R1).
  const shown = englishEnabled ? (locale ?? override ?? pageLocale) : "el";
  // The label and description follow the language being edited (the `.en`
  // leaf when EN is shown), not always the Greek leaf with its «(Ελληνικά)».
  const meta = localizedFieldLabel(path, shown);
  const id = useId();
  const descId = rowLabel === undefined && meta.description ? `${id}-desc` : undefined;
  // A bilingual text that is not required says «προαιρετικό» beside its label, as a single text box does.
  const optional = !isRequiredPath(path);
  const titleSuffix = useContext(TitleSuffixContext);
  // What the site shows while this field is empty, when it derives it from another field (`derived-texts-context.tsx`).
  const derived = useDerivedText(path);
  const derivedPlaceholder = shownDerivedText(derived, value, shown) ?? undefined;
  const showsDerived = derivedPlaceholder !== undefined;
  const derivedId = showsDerived ? `${id}-derived` : undefined;
  // The Greek name shows where the English one is empty, as it does on the site.
  const suffix = titled && titleSuffix ? (titleSuffix[shown] || titleSuffix.el).trim() : "";
  const note = advisoryMax === undefined ? null : lengthNote(value[shown], advisoryMax, suffix || undefined);
  const noteId = note ? `${id}-length` : undefined;
  // A list row has no label of its own (the list heading stands above all its
  // rows), so its accessible name is the row label plus the language shown —
  // the EL and EN halves of one row are told apart. A field with a visible
  // label gets the language after it the same way (the label itself shows none).
  const ariaLabel = rowLabel === undefined ? localizedInputName(meta.label, shown) : `${rowLabel}${localeSuffix(shown)}`;
  // The ΕΛ/EN buttons of every bilingual field read alike, so each also names its field.
  const fieldName = rowLabel ?? stripLocaleSuffix(meta.label);
  // Which language is empty — the tab of an empty one gets a dot. An empty EN
  // is not blank on the site (the English site falls back to the Greek text);
  // an empty ΕΛ is (the Greek site shows nothing here).
  const empty = emptyLocales(value);
  const missing = missingLocales(value, englishEnabled);
  // A rule on the text of the language being edited (a template that lacks its {platform}); a row of a list has none.
  const problem = rowLabel === undefined ? fieldProblem(path, value[shown]) : null;
  const problemLineId = `${id}-problem`;
  const describedBy = [descId, noteId, problem ? problemLineId : undefined, derivedId].filter(Boolean).join(" ") || undefined;
  // The rich text field is an editable area, not a form control: its label names it by id instead of `for`.
  const labelId = `${id}-label`;

  return (
    <div className="field" {...labelPathMark(path)}>
      <LocalizedFieldHeader id={id} labelId={labelId} label={meta.label} optional={optional} rich={rich} rowLabel={rowLabel} />
      <LocalizedFieldInput
        id={id}
        path={path}
        value={value}
        onChange={onChange}
        shown={shown}
        multiline={multiline}
        rich={rich}
        ariaLabel={ariaLabel}
        describedBy={describedBy}
        problem={problem}
        derivedPlaceholder={derivedPlaceholder}
      />
      {locale === undefined && englishEnabled ? <FieldLocaleTabs shown={shown} onShow={setOverride} empty={empty} missing={missing} fieldName={fieldName} /> : null}
      {/* A list row has no pair of its own: a row that lacks a language says so itself, whichever language the list shows (UXF-35 review L4).
          A Greek-only site draws no pair either (UXF2 V3-5), so a Greek half that is empty beside a filled English one still says so. */}
      {locale !== undefined || !englishEnabled ? <MissingWords missing={missing} /> : null}
      <LocalizedFieldNotes
        descId={descId}
        description={meta.description}
        derivedId={derivedId}
        derivedSource={derived && showsDerived ? derived.from : null}
        problemLineId={problemLineId}
        problem={problem}
        value={value}
        note={note}
        noteId={noteId}
      />
    </div>
  );
}

/** The label above a bilingual field: none in a list row; the rich text field's names its editable area by id instead of `for`. */
function LocalizedFieldHeader({
  id,
  labelId,
  label,
  optional,
  rich,
  rowLabel,
}: {
  id: string;
  labelId: string;
  label: string;
  optional: boolean;
  rich: boolean;
  rowLabel: string | undefined;
}) {
  return (
    <div className="field-header">
      {rowLabel === undefined && rich ? (
        <span id={labelId} className="field-label">
          {label}
          {optional ? <OptionalMark /> : null}
        </span>
      ) : null}
      {rowLabel === undefined && !rich ? (
        <label className="field-label" htmlFor={id}>
          {label}
          {optional ? <OptionalMark /> : null}
        </label>
      ) : null}
    </div>
  );
}

/** The control of a bilingual field for the language shown: the rich text field, a textarea or a single-line input. */
function LocalizedFieldInput({
  id,
  path,
  value,
  onChange,
  shown,
  multiline,
  rich,
  ariaLabel,
  describedBy,
  problem,
  derivedPlaceholder,
}: {
  id: string;
  path: string;
  value: Localized;
  onChange: (next: Localized) => void;
  shown: EditorLocale;
  multiline: boolean;
  rich: boolean;
  ariaLabel: string;
  describedBy: string | undefined;
  problem: FieldProblem | null;
  derivedPlaceholder: string | undefined;
}) {
  if (rich) {
    return (
      <RichTextInput
        id={id}
        value={value[shown]}
        ariaLabel={ariaLabel}
        lang={shown}
        describedBy={describedBy}
        invalid={problem !== null}
        onChange={(next) => onChange({ ...value, [shown]: next })}
      />
    );
  }
  if (multiline) {
    return (
      <textarea
        id={id}
        className={`field-input ${fieldSizeClass(path, "multiline")}`}
        rows={3}
        value={value[shown]}
        lang={shown}
        autoComplete={autoCompleteFor(path)}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={problem ? true : undefined}
        onChange={(e) => onChange({ ...value, [shown]: e.target.value })}
      />
    );
  }
  return (
    <input
      id={id}
      className={`field-input ${fieldSizeClass(path, "text")}`}
      value={value[shown]}
      placeholder={derivedPlaceholder}
      lang={shown}
      autoComplete={autoCompleteFor(path)}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      aria-invalid={problem ? true : undefined}
      onChange={(e) => onChange({ ...value, [shown]: e.target.value })}
    />
  );
}

/** What stands under a bilingual field: its description, the derived-text line, the problem line, the translation mark and the length counter. */
function LocalizedFieldNotes({
  descId,
  description,
  derivedId,
  derivedSource,
  problemLineId,
  problem,
  value,
  note,
  noteId,
}: {
  descId: string | undefined;
  description: string;
  derivedId: string | undefined;
  derivedSource: DerivedSource | null;
  problemLineId: string;
  problem: FieldProblem | null;
  value: Localized;
  note: { counter: string; warning: string | null } | null;
  noteId: string | undefined;
}) {
  return (
    <>
      {descId ? (
        <p id={descId} className="field-desc">
          {description}
        </p>
      ) : null}
      {derivedSource ? (
        <p id={derivedId} className="field-desc" data-derived-from="">
          {derivedSourceText(derivedSource)}
        </p>
      ) : null}
      <ProblemLine id={problemLineId} problem={problem} />
      <TranslationReviewMark value={value} />
      {note ? (
        <p id={noteId} className={note.warning ? "save-status save-status-warn" : "field-desc"}>
          {note.counter}
          {note.warning ? ` — ${note.warning}` : ""}
        </p>
      ) : null}
    </>
  );
}

/**
 * ↑ / ↓ / Αφαίρεση for one row of an editable list — the same controls, and
 * the same naming scheme, as the pre-frame page editor's section rows had. `onMove` gets
 * the target index (the neighbour's, so callers can hand it to `moveItem`).
 *
 * `label` names the row ("Τίτλος 2") and ends up in every button's accessible
 * name — without it each row's «Αφαίρεση» reads the same to a screen reader.
 * `data-row-action` lets a list put the keyboard back on the same button after a
 * move (`focusAfterMove`).
 */
export function ListRowActions({
  index,
  count,
  label,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  label: string;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  return (
    <span className="section-row-actions">
      <button
        type="button"
        className="button-ghost"
        data-row-action="up"
        onClick={() => onMove(index - 1)}
        disabled={index === 0}
        aria-label={ui("Μετακίνηση πάνω: {name}", { name: label })}
        title={ui("Μετακίνηση πάνω")}
      >
        <ArrowUp aria-hidden="true" size={16} />
      </button>
      <button
        type="button"
        className="button-ghost"
        data-row-action="down"
        onClick={() => onMove(index + 1)}
        disabled={index === count - 1}
        aria-label={ui("Μετακίνηση κάτω: {name}", { name: label })}
        title={ui("Μετακίνηση κάτω")}
      >
        <ArrowDown aria-hidden="true" size={16} />
      </button>
      <button type="button" className="button-ghost" onClick={onRemove} aria-label={ui("Αφαίρεση: {name}", { name: label })}>
        {ui("Αφαίρεση")}
      </button>
    </span>
  );
}

/** The accessible name of a list's «+ Προσθήκη»: every list has one, so each names its list (§4.7 «Προσθήκη: {item}»). */
export function addButtonName(listLabel: string): string {
  return ui("Προσθήκη: {name}", { name: listLabel });
}

/**
 * The row keys of a list of `count` plain values (strings, `{el, en}` pairs) that carry no identity of their own:
 * the keys this list handed out, cut or extended to `count` when the list changed under it (an undo). Extra rows
 * get `fill-{n}` keys, which never clash with the `row-{n}` keys an add hands out, nor with a `fill-{n}` key a row
 * kept from earlier (an undone removal of the first of [fill-0, fill-1, fill-2] keeps [fill-1, fill-2]).
 */
export function reconcileRowKeys(keys: readonly string[], count: number): string[] {
  const kept = keys.slice(0, count);
  const used = new Set(kept);
  let candidate = kept.length;
  while (kept.length < count) {
    const key = `fill-${candidate}`;
    candidate += 1;
    if (used.has(key)) continue;
    kept.push(key);
  }
  return kept;
}

/**
 * What gets the keyboard after a list change: the row with `key` (its title, first control or ↑ / ↓ button), or
 * the list's add button when that row is gone.
 */
interface RowFocus {
  key: string | null;
  target: "title" | "control" | "up" | "down";
}

/**
 * Puts the keyboard where `focus` asks in the list `root`, whose rows are its children with `data-row-key`. A
 * missing target falls back to the row's title, then its first control (a plain list's rows have no title).
 */
function focusListRow(root: HTMLElement, focus: RowFocus, addButton: HTMLElement | null): void {
  const rows = root.querySelectorAll<HTMLElement>(":scope > [data-row-key]");
  const row = focus.key === null ? undefined : [...rows].find((candidate) => candidate.dataset.rowKey === focus.key);
  if (!row) {
    addButton?.focus();
    return;
  }
  const title = row.querySelector<HTMLElement>(".list-row-title");
  // FIELD_CONTROL skips an image field's hidden path box and takes its visible button instead.
  const control = row.querySelector<HTMLElement>(FIELD_CONTROL);
  const button = row.querySelector<HTMLElement>(`[data-row-action="${focus.target}"]:not(:disabled)`);
  const target = focus.target === "title" ? title : focus.target === "control" ? control : button;
  (target ?? title ?? control)?.focus();
}

/**
 * The keyboard put back on the right row of a list after a move, an add or a removal: a move down re-inserts the
 * pressed row's DOM node, which the browser may blur, and a removed row's buttons are gone. `rootRef` goes on the
 * list's element (rows as its children, each with `data-row-key`), `addRef` on its add button.
 */
export function useRowFocus() {
  const [request, setRequest] = useState<RowFocus | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (request && rootRef.current) focusListRow(rootRef.current, request, addRef.current);
  }, [request]);
  return { rootRef, addRef, requestFocus: setRequest };
}

/**
 * Stable keys for the rows of a plain list (index keys left the focus on the row that slid into the pressed one's
 * place), with `useRowFocus` after each change. Each row carries `data-row-key`.
 */
function useRowKeys(count: number) {
  const [state, setState] = useState<{ keys: string[]; next: number }>({ keys: [], next: 0 });
  const { rootRef, addRef, requestFocus } = useRowFocus();
  const keys = reconcileRowKeys(state.keys, count);

  function moved(from: number, to: number) {
    setState({ keys: moveItem(keys, from, to), next: state.next });
    requestFocus({ key: keys[from], target: to < from ? "up" : "down" });
  }

  function removed(index: number) {
    setState({ keys: keys.filter((_, i) => i !== index), next: state.next });
    requestFocus({ key: keys[index + 1] ?? keys[index - 1] ?? null, target: "control" });
  }

  function added() {
    const key = `row-${state.next}`;
    setState({ keys: [...keys, key], next: state.next + 1 });
    requestFocus({ key, target: "control" });
  }

  /** A removed row put back at `index` (the «Αναίρεση»): it gets a key of its own and the keyboard. */
  function restored(index: number) {
    const key = `row-${state.next}`;
    setState({ keys: [...keys.slice(0, index), key, ...keys.slice(index)], next: state.next + 1 });
    requestFocus({ key, target: "control" });
  }

  return { keys, rootRef, addRef, moved, removed, added, restored };
}

/**
 * What a plain list (`StringListField`, `LocalizedListField`) needs to offer its last removal back (audit 38
 * GAPS-06): the same «Αναίρεση» line as the lists of objects, put back at the row's old place.
 */
function usePlainListUndo<T>(value: readonly T[], onChange: (next: T[]) => void, rows: { restored: (index: number) => void }) {
  const { removed, remember, forget } = useRemovedRow(value);
  function rememberRemoval(index: number, label: string, next: T[]) {
    remember({ row: value[index], index, label, after: next });
  }
  function restore() {
    if (!removed) return;
    onChange(listInsert(value, removed.index, removed.row));
    rows.restored(removed.index);
    forget();
  }
  return { removed, rememberRemoval, restore };
}

/**
 * A list's last removal, offered back with «Αναίρεση» (`RemovedRowNotice`) while the list is still the one the
 * removal left (audit 37 B-6): a removal was one click with no way back but the editor's general undo, which
 * merges it with the typing around it.
 */
export function useRemovedRow<T>(rows: readonly T[]) {
  const [removed, setRemoved] = useState<RemovedRow<T> | null>(null);
  return { removed: offeredRemoval(removed, rows), remember: setRemoved, forget: () => setRemoved(null) };
}

/**
 * The «Αναίρεση» offer of a list's last removal. The live region is always there, so the sentence that appears in
 * it is read out.
 */
export function RemovedRowNotice({
  removed,
  onRestore,
  buttonRef,
}: {
  removed: { label: string } | null;
  onRestore: () => void;
  /** For a list whose last row is gone: the keyboard goes to «Αναίρεση» when no row is left to take it. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="list-removed" role="status">
      {removed ? (
        <p className="field-desc">
          {removedRowSentence(removed.label)}{" "}
          <button ref={buttonRef} type="button" className="button-ghost" aria-label={ui("Αναίρεση: {name}", { name: removed.label })} onClick={onRestore}>
            {ui("Αναίρεση")}
          </button>
        </p>
      ) : null}
    </div>
  );
}

/**
 * What a list of objects needs from its hooks (`useObjectList`), handed to its hook-free body: the rows' stable
 * keys, commands that never change, and the «Αναίρεση» of the last removal. The two refs of the keyboard's way
 * back (`ListRefs`) go to the body as props of their own.
 */
export interface ObjectListView<T> {
  keys: string[];
  commands: RowCommands<T>;
  removed: RemovedRow<T> | null;
  restore: () => void;
  /** Puts the keyboard on a row just added. */
  added: (row: T) => void;
}

/** Where `useRowFocus` looks for a list's rows (`rootRef`, their parent) and its add button (`addRef`). */
export interface ListRefs {
  rootRef?: RefObject<HTMLDivElement | null>;
  addRef?: RefObject<HTMLButtonElement | null>;
}

/**
 * A list of objects edited row by row (audit 37 B-5, B-6, B-7): rows keyed by their object (`listRowKeys`), so a
 * moved or removed row takes its DOM, focus and open parts with it; commands made once that read the list as it
 * is when they run, so a memo'd row redraws only when its own object changes; the keyboard put back on the right
 * row after a move or removal (`useRowFocus`); and the last removal offered back. `confirmRemove`, when given, is
 * asked first (a service takes its whole page with it).
 */
export function useObjectList<T>(
  rows: readonly T[],
  onChange: (next: T[]) => void,
  rowLabel: (index: number, row: T) => string,
  confirmRemove?: (index: number, row: T) => Promise<boolean>,
): ObjectListView<T> & ListRefs {
  const latest = useRef({ rows, onChange, rowLabel, confirmRemove });
  useLayoutEffect(() => {
    latest.current = { rows, onChange, rowLabel, confirmRemove };
  });
  const { rootRef, addRef, requestFocus } = useRowFocus();
  const { removed, remember, forget } = useRemovedRow(rows);
  // Each reads the list as it is when it runs (`latest`), so they are made once and a memo'd row keeps its memo.
  const update = useCallback((index: number, next: T) => updateRow(latest.current, index, next), []);
  const move = useCallback(
    (index: number, to: number) => {
      const list = latest.current;
      const key = listRowKeys(list.rows)[index];
      if (moveRow(list, index, to)) requestFocus({ key, target: focusAfterMove(index, to, list.rows.length) });
    },
    [requestFocus],
  );
  const removeNow = useCallback(
    (index: number) => {
      const list = latest.current;
      const keys = listRowKeys(list.rows);
      const done = removeRow(list, index);
      if (!done) return;
      requestFocus({ key: keys[index + 1] ?? keys[index - 1] ?? null, target: "title" });
      remember({ row: done.row, index, label: list.rowLabel(index, done.row), after: done.next });
    },
    [requestFocus, remember],
  );
  const remove = useCallback(
    (index: number) => {
      const { rows: current, confirmRemove: confirm } = latest.current;
      const row = current[index];
      if (!confirm || row === undefined) {
        removeNow(index);
        return;
      }
      void confirm(index, row).then((confirmed) => {
        // The row is found again by its object: the list may have changed while the question was open.
        const at = latest.current.rows.indexOf(row);
        if (confirmed && at >= 0) removeNow(at);
      });
    },
    [removeNow],
  );
  const commands = useMemo(() => ({ update, move, remove }), [update, move, remove]);

  function restore() {
    if (!removed) return;
    onChange(listInsert(rows, removed.index, removed.row));
    requestFocus({ key: listRowKeys([removed.row])[0], target: "title" });
    forget();
  }

  return {
    keys: listRowKeys(rows),
    commands,
    rootRef,
    addRef,
    removed,
    restore,
    added: (row) => requestFocus({ key: listRowKeys([row])[0], target: "control" }),
  };
}

/**
 * A `string[]` field (`practice.insurance`, `practice.languages`): the label
 * and description come from `fieldMeta(path)` once at the top, then one input
 * per item with reorder/remove, and «+ Προσθήκη» appending an empty item.
 * Rows keep stable keys (`useRowKeys`), so the keyboard follows a moved row.
 */
export function StringListField({
  path,
  value,
  onChange,
  label,
  description,
}: {
  path: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** Shown instead of the path's own label and description: a part of a field (the typed «Άλλες γλώσσες»). */
  label?: string;
  description?: string;
}) {
  const pathMeta = fieldMeta(path);
  const meta = { label: label ?? pathMeta.label, description: description ?? pathMeta.description };
  const labelId = useId();
  const rows = useRowKeys(value.length);
  const { keys: rowKeys, rootRef, addRef, moved, removed, added } = rows;
  const undo = usePlainListUndo(value, onChange, rows);
  return (
    <div ref={rootRef} className="field" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="field-label">
        {meta.label}
      </span>
      {meta.description ? <p className="field-desc">{meta.description}</p> : null}
      {value.length === 0 ? <p className="field-desc">{ui("Καμία εγγραφή ακόμη.")}</p> : null}
      {value.map((item, index) => (
        <div key={rowKeys[index]} className="list-row" data-row-key={rowKeys[index]}>
          <input
            className={`field-input ${fieldSizeClass(path, "text")}`}
            value={item}
            aria-label={`${meta.label} ${index + 1}`}
            onChange={(e) => onChange(value.map((v, i) => (i === index ? e.target.value : v)))}
          />
          <ListRowActions
            index={index}
            count={value.length}
            label={`${meta.label} ${index + 1}`}
            onMove={(to) => {
              onChange(moveItem(value, index, to));
              moved(index, to);
            }}
            onRemove={() => {
              const next = value.filter((_, i) => i !== index);
              onChange(next);
              undo.rememberRemoval(index, `${meta.label} ${index + 1}`, next);
              removed(index);
            }}
          />
        </div>
      ))}
      <RemovedRowNotice removed={undo.removed} onRestore={undo.restore} />
      <div className="section-add">
        <button
          ref={addRef}
          type="button"
          className="button-ghost"
          aria-label={addButtonName(meta.label)}
          onClick={() => {
            onChange([...value, ""]);
            added();
          }}
        >
          {ui("+ Προσθήκη")}
        </button>
      </div>
    </div>
  );
}

/**
 * A `Localized[]` field (`practice.expertise`) — the same list chrome as
 * `StringListField` (label and description once at the top), each row a
 * bilingual `LocalizedField` under the given (Greek-labeled) path, without
 * repeating that label and description on every row.
 */
export function LocalizedListField(props: LocalizedListFieldProps) {
  const [pageLocale] = useEditorLocale();
  // Not keyed on `pageLocale`: a remount would lose the row keys, the focus and a removed row's «Αναίρεση» notice; the list's own choice
  // is dropped by `LocalizedListBody` when the page language changes instead (UXF-35 review L3).
  return <LocalizedListBody {...props} pageLocale={pageLocale} />;
}

interface LocalizedListFieldProps {
  path: string;
  value: Localized[];
  onChange: (next: Localized[]) => void;
}

/** The language a list shows: its own choice while the page language is still the one it was made against, else the page language. */
export function shownListLocale(override: { locale: EditorLocale; base: EditorLocale } | null, pageLocale: EditorLocale): EditorLocale {
  return override !== null && override.base === pageLocale ? override.locale : pageLocale;
}

function LocalizedListBody({ path, value, onChange, pageLocale }: LocalizedListFieldProps & { pageLocale: EditorLocale }) {
  // The list's own choice of language, with the page language it was made against: it only counts while the page language is still that one.
  const [override, setOverride] = useState<{ locale: EditorLocale; base: EditorLocale } | null>(null);
  const englishEnabled = useContext(EnglishEnabledContext);
  // Greek alone on a Greek-only site, whatever the list's own pick was (UXF2 V3-5 review R1).
  const shown = englishEnabled ? shownListLocale(override, pageLocale) : "el";
  // One pair for the whole list: a language is empty here when any row holds nothing in it, and missing in words when any row lacks it while its other half is filled.
  const empty = {
    el: value.some((row) => emptyLocales(row).el),
    en: value.some((row) => emptyLocales(row).en),
  };
  const missing = {
    el: value.some((row) => missingLocales(row, englishEnabled).el),
    en: value.some((row) => missingLocales(row, englishEnabled).en),
  };
  const meta = fieldMeta(path);
  // The heading stands over both languages, so it drops the leaf's
  // «(Ελληνικά)»; each row names the language it is showing (see
  // `LocalizedFieldBody`).
  const heading = stripLocaleSuffix(meta.label);
  const labelId = useId();
  const rows = useRowKeys(value.length);
  const { keys: rowKeys, rootRef, addRef, moved, removed, added } = rows;
  const undo = usePlainListUndo(value, onChange, rows);
  return (
    <div ref={rootRef} className="field" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="field-label">
        {heading}
      </span>
      {meta.description ? <p className="field-desc">{meta.description}</p> : null}
      {value.length === 0 ? <p className="field-desc">{ui("Καμία εγγραφή ακόμη.")}</p> : englishEnabled ? <FieldLocaleTabs shown={shown} onShow={(locale) => setOverride({ locale, base: pageLocale })} empty={empty} missing={missing} fieldName={heading} /> : <MissingWords missing={missing} />}
      {value.map((item, index) => (
        <div key={rowKeys[index]} className="list-row" data-row-key={rowKeys[index]}>
          <LocalizedField
            path={path}
            value={item}
            locale={shown}
            rowLabel={`${heading} ${index + 1}`}
            onChange={(next) => onChange(value.map((v, i) => (i === index ? next : v)))}
          />
          <ListRowActions
            index={index}
            count={value.length}
            label={`${heading} ${index + 1}`}
            onMove={(to) => {
              onChange(moveItem(value, index, to));
              moved(index, to);
            }}
            onRemove={() => {
              const next = value.filter((_, i) => i !== index);
              onChange(next);
              undo.rememberRemoval(index, `${heading} ${index + 1}`, next);
              removed(index);
            }}
          />
        </div>
      ))}
      <RemovedRowNotice removed={undo.removed} onRestore={undo.restore} />
      <div className="section-add">
        <button
          ref={addRef}
          type="button"
          className="button-ghost"
          aria-label={addButtonName(heading)}
          onClick={() => {
            onChange([...value, { el: "", en: "" }]);
            added();
          }}
        >
          {ui("+ Προσθήκη")}
        </button>
      </div>
    </div>
  );
}
