"use client";

import type { ComponentProps, ReactElement, ReactNode } from "react";
import { HERO_COLOR_LAYOUT } from "@/lib/doctor-hero";
import { editorLabels } from "@/lib/editor-labels.el";
import { asLocalized, asPath } from "@/lib/editor-values";
import type { FieldGroup, FieldSpec, FieldSubgroup, SectionSpec } from "@/lib/field-spec";
import {
  listRows,
  resolveChoice,
  resolveNumber,
  storedNumber,
  stringList,
  variantOf,
  visibleFields,
  withoutKey,
  withVariant,
} from "@/lib/field-spec-helpers";
import { frameKey, isFreeFrame } from "@/lib/image-frame";
import { ui } from "@/lib/ui-text";
import { AnimationField } from "./animation-control";
import { HeroBackgroundField } from "./hero-background-field";
import { HeroButtonFields, isHeroButtonLabel } from "./hero-button-fields";
import { HeroVideoField } from "./hero-video-field";
import { YoutubeThumbButton } from "./youtube-thumb-button";
import { specFieldTab } from "./panels/inspector-tabs";
import {
  ChoiceField,
  LocalizedField,
  LocalizedListField,
  MediaPathField,
  OptionalNumberField,
  partsImageFrameNote,
  StringListField,
  ToggleField,
} from "./field-kit";
import {
  ChoiceListField,
  FieldListStyles,
  FormIdField,
  formIdValue,
  ObjectField,
  ObjectListField,
  PageLinkField,
  PageSlugField,
  PlainTextField,
  VariantField,
} from "./field-kit-lists";

/**
 * The editor drawn from a field spec (plan 34, DESIGN §3.4). Both functions are **hook-free**: they return
 * the widget elements directly, so a test calls them as plain functions and walks the tree they return
 * (`section-editors.test.ts`'s `widgetPaths`). The widgets themselves are the field-kit components.
 */

export interface FieldsEditorProps {
  fields: readonly FieldSpec[];
  /** The bag the fields read and write (a section's props, a list row, a site group). */
  value: Record<string, unknown>;
  /** Writes the whole next bag; every widget spreads the current one first, so a key no widget shows stays. */
  onChange: (next: Record<string, unknown>) => void;
  /** `sections.<type>` for a section; `announcement`, `site.header`, … for the site and page forms. */
  pathPrefix: string;
  /** Which fields to draw; by default `visibleFields(fields, value, variant)`. */
  isShown?: (field: FieldSpec) => boolean;
  /** The section's variant, for `showIf.variants` (lists and objects pass it on to their sub-fields). */
  variant?: string;
  /** The ids of the document's `forms[]`, for a `form-id` field. */
  formIds?: string[];
  /** Set by a list row («Φωτογραφία 2»): names the row's image controls apart from the other rows'. */
  rowLabel?: string;
  /** The section's variant chooser, drawn first inside the «Διάταξη» group when the spec has fields of that group (UXF-34); given the label to show there. */
  layoutLead?: (label?: string) => ReactNode;
}

/**
 * The widget's label path: `path` itself, or — for a bilingual field of a site or page form, whose label
 * lives on the schema's `.el` leaf (`announcement.message.el`) — that leaf, which `LocalizedField` reads for
 * both languages. Section fields carry their label in the spec, so their path is always labelled as is.
 */
function localizedLabelPath(path: string): string {
  return Object.hasOwn(editorLabels, path) || !Object.hasOwn(editorLabels, `${path}.el`) ? path : `${path}.el`;
}

type MediaField = Extract<FieldSpec, { kind: "media" }>;
type TextFieldSpec = Extract<FieldSpec, { kind: "text" }>;

/**
 * The bag after the picker wrote `next`: with a cleared image, in the same write, a field with a frame choice loses its
 * frame key and a field that takes a video loses its video (never a video without its still).
 */
export function writeMedia(bag: Record<string, unknown>, field: MediaField, next: string | null): Record<string, unknown> {
  const written = { ...bag, [field.name]: next };
  if (next !== null && next !== "") return written;
  const framed = field.frame ? withoutKey(written, frameKey(field.name)) : written;
  return field.video ? withoutKey(framed, field.video.field) : framed;
}

/** The frame choice of a media field: «Ελεύθερη» writes "free", «Με πλαίσιο» deletes the key. */
function frameProps(field: MediaField, p: FieldsEditorProps): NonNullable<ComponentProps<typeof MediaPathField>["frame"]> {
  const key = frameKey(field.name);
  const value = p.value[key];
  // A free «Μεγάλο» hero portrait is drawn 512 px wide, so its photo must be wider than the framed large box needs.
  const largeFreeHero = field.name === "portrait" && p.pathPrefix === "sections.doctor-hero" && p.value.portraitSize === "large" && isFreeFrame(value);
  // A parts «Εικόνα» set to «Ελεύθερη» ignores its shape, fit, border, corners and shadow.
  const freePartsImage = field.name === "src" && p.pathPrefix === "sections.parts.image" && isFreeFrame(value);
  const largeNote = largeFreeHero ? ui("Με «Ελεύθερη» και «Μεγάλο» μέγεθος η φωτογραφία πρέπει να έχει πλάτος τουλάχιστον 1024 px.") : undefined;
  return {
    noun: field.frame ?? "photo",
    value,
    onChange: (next) => p.onChange(next === null ? withoutKey(p.value, key) : { ...p.value, [key]: next }),
    note: freePartsImage ? partsImageFrameNote() : largeNote,
  };
}

/**
 * The picker with, for a field that takes a video, the video lines under it on the first screen's «Χρώμα και
 * φωτογραφία»; the other layouts keep a stored video unseen. A field without a video is the picker alone.
 */
function withVideoLines(picker: ReactElement, field: MediaField, p: FieldsEditorProps): ReactNode {
  if (!field.video || p.variant !== HERO_COLOR_LAYOUT) return picker;
  const key = field.video.field;
  return (
    <>
      {picker}
      <HeroVideoField
        photo={asPath(p.value[field.name])}
        value={p.value[key]}
        onChange={(next) => p.onChange(next === undefined ? withoutKey(p.value, key) : { ...p.value, [key]: next })}
      />
    </>
  );
}

/** What a widget needs of its field: the path its label hangs on, the stored value and the writer of the bag. */
type WidgetBinding = { path: string; stored: unknown; write: (next: unknown) => void };

/** The widget of a `text` field: a localized box, a page slug or link, or a plain box (with the YouTube thumbnail button). */
function fieldWidgetText(field: TextFieldSpec, p: FieldsEditorProps, { path, stored, write }: WidgetBinding): ReactNode {
    return field.localized ? (
      <LocalizedField
        path={localizedLabelPath(path)}
        value={asLocalized(stored)}
        multiline={field.multiline ?? false}
        rich={field.rich ?? false}
        advisoryMax={field.advisoryMax}
        titled={field.titled}
        onChange={write}
      />
    ) : field.pageSlug ? (
      <PageSlugField path={path} value={typeof stored === "string" ? stored : ""} onChange={write} />
    ) : field.pageLink ? (
      <PageLinkField path={path} value={typeof stored === "string" ? stored : ""} onChange={write} />
    ) : field.youtubeThumb ? (
      <>
        <PlainTextField path={path} value={stored} input={field.input} nullable={field.nullable} onChange={write} />
        <YoutubeThumbButton url={stored} posterField={field.youtubeThumb.posterField} bag={p.value} onBag={p.onChange} />
      </>
    ) : (
      <PlainTextField path={path} value={stored} input={field.input} nullable={field.nullable} onChange={write} />
    );
}

/** The widget of a `media` field: the hero background, or the photo picker with its video lines. */
function fieldWidgetMedia(field: MediaField, p: FieldsEditorProps, { path, stored, write }: WidgetBinding): ReactNode {
    return field.blur ? (
      <HeroBackgroundField path={path} field={field.name} blur={field.blur} value={asPath(stored)} onChange={write} bag={p.value} onBag={p.onChange} />
    ) : (
      withVideoLines(
        <MediaPathField
          path={path}
          value={asPath(stored)}
          rowLabel={p.rowLabel}
          onChange={(next) => p.onChange(writeMedia(p.value, field, next))}
          frame={field.frame ? frameProps(field, p) : undefined}
        />,
        field,
        p,
      )
    );
}

/** The one widget for `field`, bound to `p.value[field.name]`. */
function fieldWidget(field: FieldSpec, p: FieldsEditorProps): ReactNode {
  const path = `${p.pathPrefix}.${field.name}`;
  const stored = p.value[field.name];
  const write = (next: unknown) => p.onChange({ ...p.value, [field.name]: next });
  const binding: WidgetBinding = { path, stored, write };
  switch (field.kind) {
    case "text":
      return fieldWidgetText(field, p, binding);
    case "number":
      return (
        <OptionalNumberField
          path={path}
          value={storedNumber(stored)}
          resolve={(value) => resolveNumber(field, value)}
          min={field.min}
          max={field.max}
          unsetShowsDefault={field.required !== true}
          onChange={(next) => p.onChange(next === undefined ? withoutKey(p.value, field.name) : { ...p.value, [field.name]: next })}
        />
      );
    case "choice":
      return <ChoiceField path={path} value={resolveChoice(field, stored)} options={field.options} onChange={write} label={labelInsideGroup(field)} />;
    case "choice-list":
      return <ChoiceListField path={path} value={stringList(stored)} options={field.options} onChange={write} />;
    case "toggle":
      return <ToggleField path={path} value={typeof stored === "boolean" ? stored : field.default} onChange={write} />;
    case "media":
      return fieldWidgetMedia(field, p, binding);
    case "list":
      return (
        <ObjectListField
          path={path}
          field={field}
          value={stored}
          onChange={write}
          variant={p.variant}
          formIds={p.formIds}
          renderFields={FieldsEditor}
        />
      );
    case "string-list":
      return field.localized ? (
        <LocalizedListField path={localizedLabelPath(path)} value={listRows(stored).map(asLocalized)} onChange={write} />
      ) : (
        <StringListField path={path} value={stringList(stored)} onChange={write} />
      );
    case "object":
      return (
        <ObjectField
          path={path}
          field={field}
          value={stored}
          onChange={write}
          variant={p.variant}
          formIds={p.formIds}
          rowLabel={p.rowLabel}
          renderFields={FieldsEditor}
        />
      );
    case "form-id":
      return <FormIdField path={path} value={formIdValue(stored)} formIds={p.formIds ?? []} onChange={write} />;
    case "animation":
      // An emptied animation deletes the key, so a hero that never chose one stores nothing.
      return <AnimationField path={path} value={stored} onChange={(next) => p.onChange(next === null ? withoutKey(p.value, field.name) : { ...p.value, [field.name]: next })} />;
  }
}

/**
 * The field loop, shared by section, site and page forms: one widget per shown field, in spec order, each
 * wrapped in `<div data-field-path="<name>">` (the target a canvas pick focuses). Each widget's path is
 * `<pathPrefix>.<name>` and its label `fieldMeta(path)` — for a section the spec's own label, which
 * `editor-labels.el.ts` derives from the spec.
 */
export function FieldsEditor(p: FieldsEditorProps): ReactNode[] {
  const shown = p.isShown ? p.fields.filter(p.isShown) : visibleFields(p.fields, p.value, p.variant);
  const rows = shown.map((field) => (
    <div key={field.name} data-field-path={field.name}>
      {fieldWidget(field, p)}
    </div>
  ));
  if (p.pathPrefix === DOCTOR_HERO_PREFIX) return withHeroButtonGroup(rows);
  return withSubgroups(rows, shown, p.layoutLead);
}

/** The legend of each subgroup, in Greek (the keys of their English entries). */
const SUBGROUP_LEGENDS: Readonly<Record<FieldSubgroup, string>> = { layout: "Διάταξη", size: "Μέγεθος", side: "Στήλη δίπλα", details: "Λεπτομέρειες" };

/** What the choice that carries a group's own name is called inside the group: the other choice there is «Στο κινητό» (UXF-34 review M4). */
const FIRST_CHOICE_IN_GROUP = "Σε υπολογιστή και tablet";

/** The label to show for a choice drawn inside its subgroup: never the group's own title again; undefined keeps the field label. */
function labelInsideGroup(field: FieldSpec): string | undefined {
  const repeatsTitle = field.subgroup !== undefined && field.label === SUBGROUP_LEGENDS[field.subgroup];
  return repeatsTitle ? ui(FIRST_CHOICE_IN_GROUP) : undefined;
}

/**
 * One titled group for the fields that share a `subgroup`, in the place of the first of them (UXF-34): «Διάταξη» holds
 * the variant chooser (`lead`) and the layout's phone choice, «Μέγεθος» the size and its phone choice, so a section's
 * «Εμφάνιση» shows one of each instead of four loose choices. A `lead` with no «Διάταξη» field shown is drawn first on its own.
 */
function withSubgroups(rows: ReactElement[], shown: readonly FieldSpec[], lead: FieldsEditorProps["layoutLead"]): ReactNode[] {
  const membersOf = (subgroup: FieldSubgroup) => rows.filter((_row, index) => shown[index].subgroup === subgroup);
  const result: ReactNode[] = [];
  const placed = new Set<FieldSubgroup>();
  rows.forEach((row, index) => {
    const subgroup = shown[index].subgroup;
    if (subgroup === undefined) {
      result.push(row);
      return;
    }
    if (placed.has(subgroup)) return;
    placed.add(subgroup);
    if (subgroup === "details") {
      // A closed fold, not a titled group: `openFoldsAround` opens it for a search or «Μετάβαση» to a field inside.
      result.push(
        <details key="subgroup-details" className="admin-details">
          <summary>{ui(SUBGROUP_LEGENDS[subgroup])}</summary>
          <div className="field-group" style={{ marginTop: "0.6rem" }}>
            {membersOf(subgroup)}
          </div>
        </details>,
      );
      return;
    }
    result.push(
      <fieldset key={`subgroup-${subgroup}`} className="spec-group spec-subgroup">
        <legend>{ui(SUBGROUP_LEGENDS[subgroup])}</legend>
        {subgroup === "layout" ? lead?.(ui(FIRST_CHOICE_IN_GROUP)) : null}
        {membersOf(subgroup)}
      </fieldset>,
    );
  });
  if (lead && !placed.has("layout")) result.unshift(<div key="layout-lead">{lead()}</div>);
  return result;
}

const DOCTOR_HERO_PREFIX = "sections.doctor-hero";

/**
 * The doctor hero's four button-text rows as one group in the place of the first (UXF-33): `HeroButtonFields` shows
 * the texts of the buttons the site draws and keeps the others under «Άλλα κουμπιά».
 */
function withHeroButtonGroup(rows: ReactElement[]): ReactNode[] {
  const isButtonRow = (row: ReactElement) => isHeroButtonLabel(String(row.key));
  const buttonRows = rows.filter(isButtonRow);
  if (buttonRows.length === 0) return rows;
  const firstButtonAt = rows.findIndex(isButtonRow);
  const otherRows: ReactNode[] = rows.filter((row) => !isButtonRow(row));
  otherRows.splice(firstButtonAt, 0, <HeroButtonFields key="hero-buttons">{buttonRows}</HeroButtonFields>);
  return otherRows;
}

type SpecPane = "content" | "look";

/** What a section's settings editor takes, whole or as one inspector tab's half. */
type SpecEditorProps = {
  spec: SectionSpec;
  props: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  formIds?: string[];
};

/** The chooser of a section's variant; switching writes the variant and keeps the fields it hides. A function, not a component: the element it returns is the field itself. */
function specVariantField({ spec, props, variant, onChange, label }: Pick<SpecEditorProps, "spec" | "props" | "onChange"> & { variant: string | undefined; label?: string }): ReactNode {
  const variantSpec = spec.variant;
  if (!variantSpec || variant === undefined) return null;
  return (
    <VariantField
      path={`sections.${spec.type}.${variantSpec.name}`}
      value={variant}
      options={variantSpec.options}
      onChange={(next) => onChange(withVariant(spec, props, next))}
      label={label}
      descriptionMore={variantSpec.more}
    />
  );
}

/** The variant chooser, for the «Διάταξη» group, when the spec has a field of that group (a phone choice for the layout); else `undefined`. */
function variantInLayoutGroup(p: Pick<SpecEditorProps, "spec" | "props" | "onChange"> & { variant: string | undefined }): FieldsEditorProps["layoutLead"] {
  const hasLayoutGroup = p.spec.fields.some((field) => field.subgroup === "layout");
  const hasChooser = p.spec.variant !== undefined && p.variant !== undefined;
  return hasLayoutGroup && hasChooser ? (label) => specVariantField({ ...p, label }) : undefined;
}

/**
 * One section's settings from its spec: the data note (where the section's data is edited), the variant
 * chooser, then «Περιεχόμενο» and — when any is shown — «Εμφάνιση», each in spec order. A field hidden by the
 * variant keeps its value in the bag, so switching the variant back and forth loses nothing.
 *
 * In the inspector (plan 62 Phase 5) one tab draws one half: `pane` «content» the data note and the content fields,
 * «look» the variant and the look fields (`specFieldTab`), each without the group's legend (the tab names it).
 */
export function SpecEditor({
  spec,
  props,
  onChange,
  formIds,
  pane,
}: SpecEditorProps & { pane?: SpecPane }): ReactNode {
  const pathPrefix = `sections.${spec.type}`;
  const variant = variantOf(spec, props);
  // A spec with a «Διάταξη» group folds the variant chooser into it, here and in the inspector's «Εμφάνιση» tab (UXF-34).
  const layoutLead = variantInLayoutGroup({ spec, props, variant, onChange });
  const group = (name: FieldGroup) =>
    FieldsEditor({
      fields: spec.fields.filter((field) => (field.group ?? "content") === name),
      value: props,
      onChange,
      pathPrefix,
      variant,
      formIds,
      layoutLead: name === "style" ? layoutLead : undefined,
    });
  if (pane) return <SpecEditorPane spec={spec} props={props} onChange={onChange} formIds={formIds} pane={pane} />;
  const content = group("content");
  const style = group("style");
  return (
    <div className="field-group spec-editor">
      <FieldListStyles />
      {spec.data ? <p className="field-desc spec-note">{ui(spec.data.note)}</p> : null}
      {layoutLead ? null : specVariantField({ spec, props, variant, onChange })}
      {content.length > 0 ? (
        <fieldset className="spec-group">
          <legend>{ui("Περιεχόμενο")}</legend>
          {content}
        </fieldset>
      ) : null}
      {style.length > 0 ? (
        <fieldset className="spec-group">
          <legend>{ui("Εμφάνιση")}</legend>
          {style}
        </fieldset>
      ) : null}
    </div>
  );
}

/** One inspector tab's half of a section's settings (see `SpecEditor`'s `pane`). */
function SpecEditorPane({
  spec,
  props,
  onChange,
  formIds,
  pane,
}: SpecEditorProps & { pane: SpecPane }): ReactNode {
  const pathPrefix = `sections.${spec.type}`;
  const variant = variantOf(spec, props);
  const layoutLead = pane === "look" ? variantInLayoutGroup({ spec, props, variant, onChange }) : undefined;
  const fields = FieldsEditor({
    fields: spec.fields.filter((field) => specFieldTab(spec.type, field) === pane),
    value: props,
    onChange,
    pathPrefix,
    variant,
    formIds,
    layoutLead,
  });
  return (
    <div className="field-group spec-editor">
      <FieldListStyles />
      {pane === "content" && spec.data ? <p className="field-desc spec-note">{ui(spec.data.note)}</p> : null}
      {pane === "look" && !layoutLead ? specVariantField({ spec, props, variant, onChange }) : null}
      {fields}
    </div>
  );
}
