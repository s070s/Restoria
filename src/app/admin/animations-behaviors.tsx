"use client";

import { useId, useState } from "react";
import { freeformKind, freeformLegacy, shownFreeformAnimation, withFreeformAnimation } from "@/lib/animation/edit";
import type { Animation } from "@/lib/animation/schema";
import { asPath } from "@/lib/editor-values";
import { ADDABLE_ELEMENT_TYPES, ELEMENT_TYPE_LABELS } from "@/lib/freeform-canvas";
import { asElementText, type PageLinkOption } from "@/lib/freeform-values";
import { withoutKey } from "@/lib/field-spec-helpers";
import { frameKey, type ChosenFrame } from "@/lib/image-frame";
import { LAYOUT_BREAKPOINTS, LAYOUT_LIMITS, type LayoutBreakpoint, type LayoutField } from "@/lib/layout-breakpoints";
import type { FreeformElement, LayoutOverride } from "@/lib/schema";
import { embedSrcFromPaste } from "@/lib/safe-urls";
import { ui } from "@/lib/ui-text";
import { fieldMeta, LocalizedField, MediaPathField, TextField } from "./field-kit";
import { breakpointOfDevice, deviceOfBreakpoint, useEditorDevice } from "./device-context";
import { AnimationControl } from "./animation-control";
import { requestAnimationReplay } from "./animation-replay";
import { GalleryImagesField, LinkTargetField } from "./freeform-fields";
import { DeviceBadge } from "./ui-kit";
import { useNumberDraft } from "./use-number-draft";
import { isRecord } from "@/lib/is-record";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

type ElementType = FreeformElement["type"];
const ELEMENT_TYPES = Object.keys(ELEMENT_TYPE_LABELS) as ElementType[];

/** The types an element's type list offers: «Κενό» only to an element that already is one (plan 62 Phase 5). */
function offeredTypes(current: ElementType): readonly ElementType[] {
  return ADDABLE_ELEMENT_TYPES.includes(current) ? ADDABLE_ELEMENT_TYPES : [...ADDABLE_ELEMENT_TYPES, current];
}

/**
 * A block's own `props.elements` — the exact `FreeformElement[]` shape
 * `schema.test.ts` already exercises inside a block's untyped `props` bag
 * (see "a document combining a $ref block, a per-breakpoint free-offset
 * element…"). `props` stays `Record<string, unknown>` in `schema.ts`, so
 * this reads/writes it defensively rather than trusting its runtime shape.
 */
type EditableElement = Omit<FreeformElement, "layout"> & {
  /** `animations` (the old presets) is kept only while the element stores it: the panel deletes it when it writes `animation` (RS-ANIM-05). */
  layout: Omit<FreeformElement["layout"], "animations"> & { animations?: FreeformElement["layout"]["animations"]; desktop: LayoutOverride; tablet: LayoutOverride; mobile: LayoutOverride };
};
const BREAKPOINT_LABELS: Record<LayoutBreakpoint, string> = {
  desktop: "Υπολογιστής",
  tablet: "Tablet",
  mobile: "Κινητό",
};

function normalizeOverride(raw: unknown): LayoutOverride {
  const o = isRecord(raw) ? raw : {};
  return {
    x: typeof o.x === "number" ? o.x : null,
    y: typeof o.y === "number" ? o.y : null,
    w: typeof o.w === "number" ? o.w : null,
    h: typeof o.h === "number" ? o.h : null,
    order: typeof o.order === "number" ? o.order : null,
    hidden: o.hidden === true,
  };
}

function normalizeElement(raw: unknown): EditableElement {
  const r = isRecord(raw) ? raw : {};
  const layout = isRecord(r.layout) ? r.layout : {};
  const type = ELEMENT_TYPES.includes(r.type as ElementType) ? (r.type as ElementType) : "text";
  return {
    id: typeof r.id === "string" && r.id ? r.id : "",
    type,
    props: isRecord(r.props) ? r.props : {},
    layout: {
      desktop: normalizeOverride(layout.desktop),
      tablet: normalizeOverride(layout.tablet),
      mobile: normalizeOverride(layout.mobile),
      // The old presets stay as they are while the element keeps them, and the element's `animation` passes through untouched.
      ...(isRecord(layout.animations) ? { animations: freeformLegacy(layout.animations) } : {}),
      ...(isRecord(layout.animation) ? { animation: layout.animation as Animation } : {}),
    },
    modalBlockId: typeof r.modalBlockId === "string" ? r.modalBlockId : null,
  };
}

const LAYOUT_FIELDS: readonly LayoutField[] = ["x", "y", "w", "h", "order"];

/**
 * A labelled number box of an element (the spacer's height, a position field): typed in like every number box (`useNumberDraft`),
 * so a half-typed value never reaches the document (audit 38 FREE-5), an out-of-range number waits with a line naming the range
 * and is moved inside it when the box is left, and an emptied box means `onEmpty` (a position field becomes «not set») or stores nothing.
 */
function ElementNumberBox({
  label,
  title,
  min,
  max,
  value,
  inputMode,
  placeholder,
  onSet,
  onEmpty,
}: {
  label: string;
  title?: string;
  min: number;
  max?: number;
  value: number | undefined;
  inputMode?: "numeric";
  placeholder?: string;
  onSet: (next: number) => void;
  onEmpty?: () => void;
}) {
  const id = useId();
  const draft = useNumberDraft({ value, storedText: value === undefined ? "" : String(value), min, max, step: 1, onSet, onEmpty });
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode={inputMode}
        className="field-input field-size-xs"
        min={min}
        max={max}
        step={1}
        title={title}
        aria-invalid={draft.note ? true : undefined}
        value={draft.text}
        placeholder={placeholder}
        onChange={draft.onChange}
        onBlur={draft.onBlur}
      />
      {draft.note ? (
        <p role="status" className="save-status save-status-warn">
          {draft.note}
        </p>
      ) : null}
    </div>
  );
}

/** What the notice line says after element `index` (0-based) of type `type` is removed. */
export function elementRemovedText(index: number, type: ElementType): string {
  return ui("Το στοιχείο {position} («{type}») αφαιρέθηκε.", { position: index + 1, type: ui(ELEMENT_TYPE_LABELS[type]) });
}

/** An image element's props after its picture changes: clearing the picture also removes its frame, which belongs to it. */
export function imageSrcProps(props: Record<string, unknown>, src: string | null): Record<string, unknown> {
  return src ? { ...props, src } : withoutKey({ ...props, src: "" }, frameKey("src"));
}

/** An image element's props after its frame choice: "free" or "plain" is stored, null deletes the key. */
export function imageFrameProps(props: Record<string, unknown>, next: ChosenFrame | null): Record<string, unknown> {
  return next === null ? withoutKey(props, frameKey("src")) : { ...props, [frameKey("src")]: next };
}

let elementSeq = 0;
function newElementId(): string {
  elementSeq += 1;
  return `el-${Date.now().toString(36)}-${elementSeq}`;
}

type ElementsAnimationsEditorProps = {
  props: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  /** A removed element: the frame's `commit` (own undo step, «Αναίρεση» notice). Without it, a plain `onChange`. */
  onCommit?: (next: Record<string, unknown>, text: string) => void;
  /** Blocks flagged `hidden: true` — the only valid `modalBlockId` targets. */
  modalBlockOptions: { id: string; label: string }[];
  /** The site's pages a button or link can lead to (`pageLinkOptions`); without them only a typed address. */
  pageOptions?: readonly PageLinkOption[];
  /** The preview's screen size: the position fields switch to it, so an element dragged on the canvas shows its
   *  numbers here as it moves (plan 42). Without it the fields start at «Υπολογιστής». */
  screen?: LayoutBreakpoint;
  /**
   * The inspector's tab (plan 62 Phase 5): «content» each element's type and texts, «look» its effects, «layout» its
   * position on each screen size. Absent: all of it (the old sidebar, the «Κοινές ενότητες» card).
   */
  pane?: "content" | "look" | "layout";
  /** The section holds «Χωρίς κίνηση»: what each element stores does not play, and its panel says so. */
  insideOffSection?: boolean;
};

type ElementUpdate = (index: number, patch: Partial<EditableElement>) => unknown;

/** The writes of the element list: each builds the next `props.elements` and hands it to `onChange` (or `onCommit`). */
function elementEditors({
  props,
  elements,
  breakpoint,
  onChange,
  onCommit,
}: {
  props: Record<string, unknown>;
  elements: EditableElement[];
  breakpoint: LayoutBreakpoint;
  onChange: ElementsAnimationsEditorProps["onChange"];
  onCommit: ElementsAnimationsEditorProps["onCommit"];
}) {
  function setElements(next: EditableElement[]) {
    onChange({ ...props, elements: next });
  }

  function update(index: number, patch: Partial<EditableElement>) {
    setElements(elements.map((el, i) => (i === index ? { ...el, ...patch } : el)));
  }

  /** The element's new `animation` (null: the key is deleted); the old `animations` presets go with it. */
  function updateAnimation(index: number, next: Animation | null) {
    setElements(elements.map((el, i) => (i === index ? { ...el, layout: withFreeformAnimation(el.layout, next) } : el)));
  }

  function updateOverride(index: number, patch: Partial<LayoutOverride>) {
    setElements(
      elements.map((el, i) =>
        i === index
          ? { ...el, layout: { ...el.layout, [breakpoint]: { ...el.layout[breakpoint], ...patch } } }
          : el,
      ),
    );
  }

  function add() {
    setElements([...elements, normalizeElement({ id: newElementId(), type: "text" })]);
  }

  /** One undo step of its own, said with «Αναίρεση» in the notice line when the caller passes `onCommit`. */
  function remove(index: number) {
    const next = { ...props, elements: elements.filter((_, i) => i !== index) };
    if (!onCommit) {
      onChange(next);
      return;
    }
    onCommit(next, elementRemovedText(index, elements[index].type));
  }

  return { update, updateAnimation, updateOverride, add, remove };
}

/**
 * Per-element grid/free-placement position (plan 15 task 9), animation-preset
 * toggles, per-type content fields, and the "opens a modal" click behavior
 * (plan 15 task 12 / SPEC.md §3.4.2-3) — editing a section's or block's own
 * `props.elements` array in place. One shared breakpoint switch (above the
 * list) selects which of `layout.desktop/tablet/mobile` the position fields
 * below edit; every element's grid position, hover/entrance/scroll presets,
 * and modal target are all `ElementLayout`/`FreeformElement.modalBlockId`
 * carries. Per-type content fields (`text`/`label`/`href`/`src`/`alt`/
 * `images`/`url`/`embedUrl`/`height`) are plain conventions this editor,
 * `src/components/sections/freeform.tsx` (the real renderer), and
 * `/admin/preview`'s simulation all agree on — `props` has no fixed shape in
 * `schema.ts` (every element type owns its own), which is why section props
 * get their fields from the field specs (`src/lib/field-specs/`).
 */
export function ElementsAnimationsEditor({
  props,
  onChange,
  onCommit,
  modalBlockOptions,
  pageOptions = [],
  screen,
  pane,
  insideOffSection,
}: ElementsAnimationsEditorProps) {
  const showContent = pane === undefined || pane === "content";
  const showLook = pane === undefined || pane === "look";
  const showLayout = pane === undefined || pane === "layout";
  // One device choice for the editor (plan 62 Phase 5): the fields follow the preview's device, and a screen size
  // chosen here also switches the preview. Without a provider (the old frame) the choice stays local.
  const { device, setDevice } = useEditorDevice();
  const previewScreen = screen ?? breakpointOfDevice(device);
  const [breakpoint, setBreakpoint] = useState<LayoutBreakpoint>(previewScreen);
  // The preview switched to another screen size: the fields follow (a choice made here stays until then).
  const [followedScreen, setFollowedScreen] = useState(previewScreen);
  if (previewScreen !== followedScreen) {
    setFollowedScreen(previewScreen);
    setBreakpoint(previewScreen);
  }
  function chooseBreakpoint(next: LayoutBreakpoint) {
    setBreakpoint(next);
    setDevice(deviceOfBreakpoint(next));
  }
  const rawElements = Array.isArray(props.elements) ? props.elements : [];
  const elements = rawElements.map(normalizeElement);
  const { update, updateAnimation, updateOverride, add, remove } = elementEditors({ props, elements, breakpoint, onChange, onCommit });

  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Στοιχεία")}</SubgroupTitle>
      {showLayout ? (
        <ElementsAnimationsEditorIntro pane={pane} breakpoint={breakpoint} showCanvasHint={elements.length > 0 && Boolean(screen)} onChooseBreakpoint={chooseBreakpoint} />
      ) : null}
      {elements.length === 0 ? <p className="field-desc">{ui("Κανένα στοιχείο ακόμη.")}</p> : null}
      {elements.map((el, index) => (
        <div className="element-row" key={el.id || index}>
          {showContent ? null : <ElementsAnimationsEditorRowTitle el={el} index={index} pane={pane} breakpoint={breakpoint} />}
          {showContent ? <ElementsAnimationsEditorRowHeader el={el} index={index} update={update} remove={remove} /> : null}
          {showContent ? <ElementsAnimationsEditorTextFields el={el} index={index} pageOptions={pageOptions} update={update} /> : null}
          {showContent ? <ElementsAnimationsEditorTypeFields el={el} index={index} update={update} /> : null}
          {showLayout ? <ElementsAnimationsEditorLayoutFields el={el} index={index} breakpoint={breakpoint} updateOverride={updateOverride} /> : null}

          {showLook ? (
            <AnimationControl
              title={ui("Κίνηση")}
              owner="freeform"
              elementKind={freeformKind(el.type)}
              freeImage={el.type === "image" && el.props.srcFrame === "free"}
              insideOffSection={insideOffSection}
              value={shownFreeformAnimation(el.layout)}
              onChange={(next) => updateAnimation(index, next)}
              onReplay={() => requestAnimationReplay()}
            />
          ) : null}

          {showContent ? <ElementsAnimationsEditorModalTarget el={el} index={index} modalBlockOptions={modalBlockOptions} update={update} /> : null}
        </div>
      ))}
      {showContent ? (
        <button type="button" className="button-ghost" onClick={add}>
          {ui("+ Προσθήκη στοιχείου")}
        </button>
      ) : null}
    </div>
  );
}

/** The explanation, the screen-size switch and the canvas hint above the list (the «Διάταξη» tab and the old sidebar). */
function ElementsAnimationsEditorIntro({
  pane,
  breakpoint,
  showCanvasHint,
  onChooseBreakpoint,
}: {
  pane: ElementsAnimationsEditorProps["pane"];
  breakpoint: LayoutBreakpoint;
  showCanvasHint: boolean;
  onChooseBreakpoint: (next: LayoutBreakpoint) => unknown;
}) {
  return (
    <>
      {pane === undefined ? (
        <p className="field-desc">
          {ui(
            "Κάθε στοιχείο έχει τη δική του θέση σε πλέγμα 12 στηλών ανά μέγεθος οθόνης (προαιρετική — αν δεν ορίσετε θέση, το στοιχείο ρέει κανονικά στη σελίδα), καθώς και δικό του εφέ κατά το πέρασμα του δείκτη, εφέ εμφάνισης και εφέ κύλισης — ένα σταθερό σύνολο έτοιμων επιλογών, όχι ελεύθερη σύνθεση κίνησης. Η σειρά με την οποία εμφανίζονται τα στοιχεία στον κώδικα της σελίδας δεν αλλάζει ποτέ ανά μέγεθος οθόνης — μόνο η οπτική τους θέση.",
          )}
        </p>
      ) : null}
      {/* In the inspector's «Διάταξη» its own device switch stands above; elsewhere this one. */}
      {pane === "layout" ? null : (
        <div className="locale-tabs">
          {LAYOUT_BREAKPOINTS.map((bp) => (
            <button
              key={bp}
              type="button"
              aria-pressed={breakpoint === bp}
              className={breakpoint === bp ? "locale-tab locale-tab-active" : "locale-tab"}
              onClick={() => onChooseBreakpoint(bp)}
            >
              {ui(BREAKPOINT_LABELS[bp])}
            </button>
          ))}
        </div>
      )}
      {/* The canvas (plan 42): the same positions, set with the mouse on the preview (a page's section, not a block). */}
      {showCanvasHint ? (
        <p className="field-desc">
          {ui("Στην προεπισκόπηση: πατήστε ένα στοιχείο, σύρετέ το για να το μετακινήσετε ή σύρετε τα τετραγωνάκια του πλαισίου για να αλλάξετε το μέγεθός του.")}
        </p>
      ) : null}
    </>
  );
}

/** The element's heading when its type and texts are on another tab: its number and type, and on the layout tab the screen size. */
function ElementsAnimationsEditorRowTitle({ el, index, pane, breakpoint }: { el: EditableElement; index: number; pane: ElementsAnimationsEditorProps["pane"]; breakpoint: LayoutBreakpoint }) {
  return (
    <p className="field-label element-row-title">
      {ui("Στοιχείο {position}: {type}", { position: index + 1, type: ui(ELEMENT_TYPE_LABELS[el.type]) })}
      {pane === "layout" ? <> <DeviceBadge device={deviceOfBreakpoint(breakpoint)} /></> : null}
    </p>
  );
}

/** The element's type list and its remove button. */
function ElementsAnimationsEditorRowHeader({ el, index, update, remove }: { el: EditableElement; index: number; update: ElementUpdate; remove: (index: number) => unknown }) {
  return (
    <div className="element-row-header">
      <select
        className="field-input field-size-fit"
        aria-label={ui("Τύπος στοιχείου {position}", { position: index + 1 })}
        value={el.type}
        onChange={(e) => update(index, { type: e.target.value as ElementType })}
      >
        {offeredTypes(el.type).map((type) => (
          <option key={type} value={type}>
            {ui(ELEMENT_TYPE_LABELS[type])}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="button-ghost"
        onClick={() => remove(index)}
        aria-label={ui("Αφαίρεση στοιχείου {position}: {type}", { position: index + 1, type: ui(ELEMENT_TYPE_LABELS[el.type]) })}
      >
        {ui("Αφαίρεση")}
      </button>
    </div>
  );
}

/** The texts of a text, button or link element. */
function ElementsAnimationsEditorTextFields({ el, index, pageOptions, update }: { el: EditableElement; index: number; pageOptions: readonly PageLinkOption[]; update: ElementUpdate }) {
  return (
    <>
      {/* Texts in ΕΛ and EN (audit 38 FREE-3); an old plain string is the Greek half (`asElementText`). */}
      {el.type === "text" ? (
        <LocalizedField
          path="elements.props.text"
          multiline
          rich
          value={asElementText(el.props.text)}
          onChange={(text) => update(index, { props: { ...el.props, text } })}
        />
      ) : null}

      {el.type === "button" || el.type === "link" ? (
        <>
          <LocalizedField
            path="elements.props.label"
            value={asElementText(el.props.label)}
            onChange={(label) => update(index, { props: { ...el.props, label } })}
          />
          {/* A page picker, or a typed address whose field warns when the site would drop it (audit 37 B-8). */}
          <LinkTargetField
            href={typeof el.props.href === "string" ? el.props.href : ""}
            pages={pageOptions}
            onChange={(href) => update(index, { props: { ...el.props, href } })}
          />
        </>
      ) : null}
    </>
  );
}

/** The fields of an image, gallery, video, map or spacer element. */
function ElementsAnimationsEditorTypeFields({ el, index, update }: { el: EditableElement; index: number; update: ElementUpdate }) {
  return (
    <>
      {el.type === "image" ? (
        <>
          <MediaPathField
            path="elements.props.src"
            rowLabel={ui("στοιχείο {position}", { position: index + 1 })}
            value={asPath(el.props.src)}
            onChange={(src) => update(index, { props: imageSrcProps(el.props, src) })}
            frame={{
              noun: "photo",
              value: el.props.srcFrame,
              onChange: (next) => update(index, { props: imageFrameProps(el.props, next) }),
            }}
          />
          <LocalizedField
            path="elements.props.alt"
            value={asElementText(el.props.alt)}
            onChange={(alt) => update(index, { props: { ...el.props, alt } })}
          />
        </>
      ) : null}

      {el.type === "gallery" ? (
        <GalleryImagesField images={el.props.images} onChange={(images) => update(index, { props: { ...el.props, images } })} />
      ) : null}

      {el.type === "video" ? (
        <TextField
          path="elements.props.url"
          value={typeof el.props.url === "string" ? el.props.url : ""}
          onChange={(url) => update(index, { props: { ...el.props, url: embedSrcFromPaste(url) } })}
        />
      ) : null}

      {el.type === "map" ? (
        <TextField
          path="elements.props.embedUrl"
          type="url"
          value={typeof el.props.embedUrl === "string" ? el.props.embedUrl : ""}
          onChange={(embedUrl) => update(index, { props: { ...el.props, embedUrl } })}
        />
      ) : null}

      {el.type === "spacer" ? (
        <ElementNumberBox
          label={fieldMeta("elements.props.height").label}
          min={0}
          value={typeof el.props.height === "number" ? el.props.height : 32}
          onSet={(height) => update(index, { props: { ...el.props, height } })}
        />
      ) : null}
    </>
  );
}

/** The position fields of one screen size and its «hidden» switch. */
function ElementsAnimationsEditorLayoutFields({
  el,
  index,
  breakpoint,
  updateOverride,
}: {
  el: EditableElement;
  index: number;
  breakpoint: LayoutBreakpoint;
  updateOverride: (index: number, patch: Partial<LayoutOverride>) => unknown;
}) {
  return (
    <div className="element-layout-fields">
      {LAYOUT_FIELDS.map((key) => (
        <ElementNumberBox
          key={key}
          label={fieldMeta(`elements.layout.${key}`).label}
          title={fieldMeta(`elements.layout.${key}`).description}
          inputMode="numeric"
          min={LAYOUT_LIMITS[key].min}
          max={LAYOUT_LIMITS[key].max}
          value={el.layout[breakpoint][key] ?? undefined}
          placeholder="—"
          onSet={(next) => updateOverride(index, { [key]: next })}
          onEmpty={() => updateOverride(index, { [key]: null })}
        />
      ))}
      <label className="field-toggle">
        <input
          type="checkbox"
          checked={el.layout[breakpoint].hidden}
          onChange={(e) => updateOverride(index, { hidden: e.target.checked })}
        />
        <span>{fieldMeta("elements.layout.hidden").label}</span>
      </label>
    </div>
  );
}

/** The «opens a modal» choice of a button or link element. */
function ElementsAnimationsEditorModalTarget({ el, index, modalBlockOptions, update }: { el: EditableElement; index: number; modalBlockOptions: { id: string; label: string }[]; update: ElementUpdate }) {
  if (el.type !== "button" && el.type !== "link") return null;
  return (
    <label className="field">
      <span className="field-label">{fieldMeta("elements.modalBlockId").label}</span>
      <p className="field-desc">{fieldMeta("elements.modalBlockId").description}</p>
      <select
        className="field-input field-size-fit"
        value={el.modalBlockId ?? ""}
        onChange={(e) => update(index, { modalBlockId: e.target.value === "" ? null : e.target.value })}
      >
        <option value="">{ui("— καμία ενέργεια —")}</option>
        {modalBlockOptions.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label}
          </option>
        ))}
      </select>
      {modalBlockOptions.length === 0 ? (
        <p className="field-desc">
          {ui(
            "Δεν υπάρχει ακόμη καμία κρυφή κοινή ενότητα — σημειώστε μια κοινή ενότητα ως «κρυφή» στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες» για να τη χρησιμοποιήσετε εδώ ως αναδυόμενο παράθυρο.",
          )}
        </p>
      ) : null}
    </label>
  );
}
