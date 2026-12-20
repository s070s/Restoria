"use client";

import { useContext, useId, useRef, useState, type ReactNode } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { dateInputValue } from "@/lib/editor-values";
import type { ChoiceOption, FieldSpec, SchematicBox, VariantOption } from "@/lib/field-spec";
import { listInsert } from "@/lib/list-rows";
import { listRowProblems, newListRow } from "@/lib/list-row-checks";
import { useFormLabel } from "./form-names-context";
import { ITEM_INDEX_ATTRIBUTE } from "@/lib/settings-focus";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import {
  asBag,
  capitalizeFirst,
  focusAfterMove,
  listAdd,
  listAddMany,
  listMove,
  listRemove,
  listRoom,
  listRowKeys,
  listRows,
  listUpdate,
  missingAltRows,
  missingAltSummary,
  missingAltWarning,
  pickFit,
  toggleChoice,
  togglePick,
} from "@/lib/field-spec-helpers";
import {
  ChoiceField,
  FieldShell,
  fieldMeta,
  MediaPicker,
  NullableTextField,
  RemovedRowNotice,
  TextField,
  useRemovedRow,
  useRowFocus,
  type ChoiceLook,
  type TextFieldType,
} from "./field-kit";
import { PageChoicesContext, PageLinkOptionsContext } from "./editor-context";
import { LinkTargetField } from "./link-target-field";
import { usePickableMedia } from "./media-context";
import type { FieldsEditorProps } from "./spec-editor";
import {
  ObjectListFieldAddBar,
  ObjectListFieldAltNotice,
  ObjectListFieldAltStatus,
  ObjectListFieldRowHeader,
  ObjectListFieldRowWarnings,
} from "./field-kit-lists-parts";

/**
 * The widgets the field specs need beyond `field-kit.tsx` (plan 34, DESIGN §3.4): a variant chooser with
 * schematic thumbnails, a list of objects with add / remove / reorder and a multi-image picker, a nested
 * object, a set of checkboxes, a plain or dated text, and the `forms[]` dropdown. Like every field-kit widget
 * each is keyed by its `editor-labels.el.ts` path and reads its label with `fieldMeta(path)`.
 *
 * A list or object draws its sub-fields **in its own body** through `renderFields` (the spec editor's
 * `FieldsEditor`, passed in so the two modules do not import each other) — never as `children` — so a walk
 * over the spec editor's element tree sees only the top-level path (`sections.<type>.<list>`), the one the
 * registry reads. These components may use hooks: they are elements, not the hook-free editors themselves.
 */

/** The spec editor's field loop, handed to the list and object widgets. */
type FieldsRenderer = (p: FieldsEditorProps) => ReactNode[];

type ListFieldSpec = Extract<FieldSpec, { kind: "list" }>;
type ObjectFieldSpec = Extract<FieldSpec, { kind: "object" }>;

const SCHEMATIC_CLASS: Record<SchematicBox[4], string> = {
  text: "schematic-text",
  image: "schematic-image",
  block: "schematic-block",
  line: "schematic-line",
};

/** Styles of the widgets below and of the spec editor's groups, hoisted once into `<head>` by React. */
const STYLES = `
.spec-editor .spec-note { padding: 0.5rem 0.7rem; border-radius: var(--rs-radius-md); background: ${P.surfaceAlt}; color: ${P.ink}; }
.spec-group { border: 0; margin: 0; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: 0.9rem; }
.spec-group > legend { padding: 0 0 0.3rem; margin: 0 0 0.2rem; width: 100%; font-weight: 700; font-size: 0.8rem; color: ${P.subtle}; border-bottom: 1px solid ${P.hairline}; }
.variant-options { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: 0.5rem; }
.variant-option { display: flex; flex-direction: column; gap: 0.35rem; min-height: 44px; padding: 0.5rem; border: 1px solid ${P.border}; border-radius: var(--rs-radius-md); background: ${P.surface}; font-size: 0.8rem; cursor: pointer; }
.variant-option:hover { background: ${P.surfaceAlt}; }
.variant-option:has(input:checked) { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; background: ${P.accentBg}; color: ${P.accentInk}; font-weight: 600; }
.variant-option input { margin: 0; }
.variant-schematic { display: block; width: 100%; height: auto; aspect-ratio: 16 / 10; }
.schematic-frame { fill: ${P.surface}; stroke: ${P.border}; stroke-width: 1; }
/* Pictures and text lines of a layout's sketch: the muted ink, faded, so the sketch reads in both themes. */
.schematic-image { fill: ${P.muted}; fill-opacity: 0.3; }
.schematic-text { fill: ${P.muted}; }
.schematic-line { fill: ${P.muted}; fill-opacity: 0.55; }
.schematic-block { fill: none; stroke: ${P.muted}; stroke-width: 1.5; }
.object-field { margin: 0; padding: 0.6rem 0.8rem; min-width: 0; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); display: flex; flex-direction: column; gap: 0.6rem; }
.object-field > legend { padding: 0 0.3rem; }
.choice-list-field { margin: 0; padding: 0; min-width: 0; border: 0; display: flex; flex-direction: column; gap: 0.3rem; }
.choice-list-field > legend { padding: 0; margin-bottom: 0.25rem; }
.list-field { display: flex; flex-direction: column; gap: 0.5rem; }
.list-field .element-row { gap: 0.6rem; }
.list-row-title { border-radius: var(--rs-radius-sm); }
.list-alt-notice { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
.list-alt-status:empty { margin-top: -0.5rem; }
.list-row-warning { font-size: 0.75rem; margin: 0; padding: 0.3rem 0.5rem; border-radius: var(--rs-radius-sm); color: ${P.warnInk}; background: ${P.warnBg}; }
.media-picker-actions { position: sticky; bottom: 0; padding: 0.4rem 0; background: ${P.surfaceAlt}; }
.list-field .media-pick-grid .media-pick[aria-pressed="true"]::after { content: "✓"; position: absolute; top: 4px; right: 4px; width: 1.25rem; height: 1.25rem; border-radius: 50%; display: grid; place-items: center; background: ${P.accent}; color: ${P.onAccent}; font-size: 0.75rem; }
`;

const FIELD_LIST_STYLES = (
  <style href="restoria-field-kit-lists" precedence="medium">
    {STYLES}
  </style>
);

/** The spec editor's own `<style>` (the groups and the data note), shared so it is emitted once. */
export function FieldListStyles() {
  return FIELD_LIST_STYLES;
}

/** A variant's thumbnail: its boxes in a 0–100 frame. Decorative — the option's text names it. */
export function SchematicSvg({ boxes }: { boxes: readonly SchematicBox[] }) {
  return (
    <svg className="variant-schematic" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect className="schematic-frame" x={0.5} y={0.5} width={99} height={99} rx={3} />
      {boxes.map(([x, y, w, h, kind], index) => (
        <rect key={index} className={SCHEMATIC_CLASS[kind]} x={x} y={y} width={w} height={h} rx={kind === "block" ? 3 : 1} />
      ))}
    </svg>
  );
}

/** `ChoiceField`'s radiogroup dressed as the variant cards: each option its schematic and its name. */
const VARIANT_LOOK: ChoiceLook<VariantOption> = {
  className: "field variant-field",
  before: FIELD_LIST_STYLES,
  listClassName: "variant-options",
  optionClassName: "variant-option",
  decoration: (option) => <SchematicSvg boxes={option.schematic} />,
};

/**
 * The variant chooser: `ChoiceField`'s native radio buttons in one `radiogroup`, each option a card with its
 * schematic and its name. `value` is the variant the bag shows (`variantOf`: a missing or unknown keyword is the
 * default), so exactly one option is checked.
 */
export function VariantField({
  path,
  value,
  options,
  onChange,
  label,
  descriptionMore,
}: {
  path: string;
  value: string;
  options: readonly VariantOption[];
  onChange: (next: string) => void;
  /** Shown in place of the field's own label (inside a group of the same name, UXF-34). */
  label?: string;
  /** The rest of the layout's description, behind «Περισσότερα» (V3-9). */
  descriptionMore?: string;
}) {
  return (
    <ChoiceField path={path} value={value} options={options} onChange={onChange} look={VARIANT_LOOK} label={label} descriptionMore={descriptionMore} />
  );
}

/** A `string[]` of chosen options: one checkbox per option, written back in options order. */
export function ChoiceListField({
  path,
  value,
  options,
  onChange,
}: {
  path: string;
  value: readonly string[];
  options: readonly ChoiceOption[];
  onChange: (next: string[]) => void;
}) {
  const meta = fieldMeta(path);
  const id = useId();
  const descId = meta.description ? `${id}-desc` : undefined;
  return (
    <fieldset className="field choice-list-field" aria-describedby={descId}>
      {FIELD_LIST_STYLES}
      <legend className="field-label">{meta.label}</legend>
      {meta.description ? (
        <p id={descId} className="field-desc">
          {meta.description}
        </p>
      ) : null}
      {options.map((option) => (
        <label key={option.value} className="field-toggle">
          <input
            type="checkbox"
            checked={value.includes(option.value)}
            onChange={(e) => onChange(toggleChoice(options, value, option.value, e.target.checked))}
          />
          <span>{ui(option.label)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * A plain (not bilingual) text prop: a link, a phone number, a date. `input` picks the keyboard and, for a
 * date, the picker, which shows the calendar date of a stored stamp (`dateInputValue`). `nullable` writes
 * `null` for an emptied field, as such a prop's absence is read; otherwise `""`.
 */
export function PlainTextField({
  path,
  value,
  input,
  nullable = false,
  onChange,
}: {
  path: string;
  value: unknown;
  input?: TextFieldType;
  nullable?: boolean;
  onChange: (next: string | null) => void;
}) {
  const text = typeof value === "string" ? value : "";
  const shown = input === "date" ? dateInputValue(text) : text;
  return nullable ? (
    <NullableTextField path={path} value={shown === "" ? null : shown} type={input} onChange={onChange} />
  ) : (
    <TextField path={path} value={shown} type={input} onChange={onChange} />
  );
}

/** The line under a page dropdown that holds an address no page has: the group would lead nowhere. */
function missingPageProblem(slug: string): { text: string; blocksSave: false } {
  const text = ui("Δεν υπάρχει σελίδα «{slug}», οπότε ο σύνδεσμος δεν θα λειτουργεί. Διαλέξτε μια σελίδα από τη λίστα.", { slug });
  return { text, blocksSave: false };
}

/**
 * A dropdown of the site's pages (audit 38 SITE-09), for a field that holds a page's slug: «— Καμία —» (empty),
 * then each page by the name the editor gives it. A stored slug that names no page stays in the list, marked, so
 * what the editor shows is what is stored, and is warned about.
 */
export function PageSlugField({ path, value, onChange }: { path: string; value: string; onChange: (next: string) => void }) {
  const pages = useContext(PageChoicesContext);
  const known = value === "" || pages.some((page) => page.slug === value);
  return (
    <FieldShell path={path} problem={known ? null : missingPageProblem(value)}>
      {(ids) => (
        <select
          id={ids.id}
          aria-describedby={ids.describedBy}
          aria-invalid={known ? undefined : true}
          className={`field-input ${fieldSizeClass(path, "select")}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{ui("— Καμία —")}</option>
          {known ? null : <option value={value}>{ui("{value} (δεν υπάρχει)", { value })}</option>}
          {pages.map((page) => (
            <option key={page.slug} value={page.slug}>
              {page.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/**
 * Where a section's button leads (plan 40, `pageLink` in the field spec): the site's pages in a dropdown, «— καμία —»,
 * and «Εξωτερικός σύνδεσμος» with a text field for an address typed by hand — the picker the freeform buttons have
 * (`LinkTargetField`), under the field's own label. The stored value stays a path or a full address.
 */
export function PageLinkField({ path, value, onChange }: { path: string; value: string; onChange: (next: string) => void }) {
  const pages = useContext(PageLinkOptionsContext);
  return <LinkTargetField href={value} pages={pages} targetPath={path} onChange={onChange} />;
}

/** A stored `formId` as the dropdown shows it (the default for a missing or blank one): one rule with the Φόρμες tab's. */
export { formIdValue } from "@/lib/form-usage";

/**
 * The «Ποια φόρμα» dropdown of `contact-form`: one option per `forms[]` id.
 * When the stored id names no form — a deleted one, or the default "contact" a
 * document never defined — it stays in the list, marked, so what the editor
 * shows is what is stored (a controlled `<select>` whose value matches no
 * option would show its first one instead) and the section, which then renders
 * nothing, is not silently repointed. With no forms at all there is nothing to
 * choose from, so it says where to make one.
 */
export function FormIdField({
  path,
  value,
  formIds,
  onChange,
}: {
  path: string;
  value: string;
  formIds: string[];
  onChange: (next: string) => void;
}) {
  const formLabel = useFormLabel();
  if (formIds.length === 0) {
    return (
      <div className="field">
        <span className="field-label">{fieldMeta(path).label}</span>
        <p className="field-desc">{ui("Δημιουργήστε πρώτα μια φόρμα στις «Ρυθμίσεις ιστότοπου» → «Φόρμες».")}</p>
      </div>
    );
  }
  return (
    <FieldShell path={path}>
      {(ids) => (
        <select
          id={ids.id}
          aria-describedby={ids.describedBy}
          className={`field-input ${fieldSizeClass(path, "select")}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {formIds.includes(value) ? null : <option value={value}>{ui("{name} (δεν υπάρχει τέτοια φόρμα)", { name: formLabel(value) })}</option>}
          {formIds.map((formId) => (
            <option key={formId} value={formId}>
              {formLabel(formId)}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/**
 * A nested bag (`cv.headings`, `hero.primaryCta`): its sub-fields, drawn here under the object's own label,
 * each writing `{...object, [sub]: next}` back through `onChange`.
 */
export function ObjectField({
  path,
  field,
  value,
  onChange,
  variant,
  formIds,
  rowLabel,
  renderFields,
}: {
  path: string;
  field: ObjectFieldSpec;
  value: unknown;
  onChange: (next: Record<string, unknown>) => void;
  variant?: string;
  formIds?: string[];
  /** The list row this object sits in, if any (see `FieldsEditorProps.rowLabel`). */
  rowLabel?: string;
  renderFields: FieldsRenderer;
}) {
  const meta = fieldMeta(path);
  const id = useId();
  const descId = meta.description ? `${id}-desc` : undefined;
  return (
    <fieldset className="field object-field" aria-describedby={descId}>
      {FIELD_LIST_STYLES}
      <legend className="field-label">{meta.label}</legend>
      {meta.description ? (
        <p id={descId} className="field-desc">
          {meta.description}
        </p>
      ) : null}
      {renderFields({ fields: field.fields, value: asBag(value), onChange, pathPrefix: path, variant, formIds, rowLabel })}
    </fieldset>
  );
}

/** The button of the count line after a bulk add: to the first photo without a description. */
export const FIRST_WITHOUT_ALT = "Μετάβαση στην πρώτη φωτογραφία χωρίς περιγραφή";

/** «Προσθήκη 3 εικόνων» — the multi-picker's confirm button for `n` chosen images. */
function addImagesLabel(n: number): string {
  if (n === 0) return ui("Προσθήκη εικόνων");
  return n === 1 ? ui("Προσθήκη 1 εικόνας") : ui("Προσθήκη {n} εικόνων", { n });
}

/** Why a full list's add buttons are disabled. */
export function listFullSentence(max: number): string {
  return ui("Η λίστα έχει ήδη το μέγιστο πλήθος εγγραφών ({max})· αφαιρέστε μία για να προσθέσετε άλλη.", { max });
}

/** The multi-picker's first sentence: how many images it takes when the list has a limit (none once it filled up). */
export function pickIntro(room: number | undefined): string {
  if (room === undefined) return ui("Επιλέξτε μία ή περισσότερες εικόνες· κάθε εικόνα γίνεται μια νέα γραμμή της λίστας.");
  if (room === 0) return ui("Η λίστα γέμισε και δεν χωράει άλλες εικόνες· αφαιρέστε πρώτα μία γραμμή για να προσθέσετε εικόνα.");
  if (room === 1) return ui("Επιλέξτε 1 εικόνα· κάθε εικόνα γίνεται μια νέα γραμμή της λίστας.");
  return ui("Επιλέξτε έως {room} εικόνες· κάθε εικόνα γίνεται μια νέα γραμμή της λίστας.", { room });
}

/** Said (politely) once the choice fills what the list still holds, so a further tile doing nothing is explained. */
const PICK_FULL = "Η λίστα δεν χωράει άλλες εικόνες· για να διαλέξετε άλλη, αφαιρέστε πρώτα μία από τις επιλεγμένες.";

/**
 * A list of objects (`items[{q, a}]`, gallery photos): one card per row with its title («Ερώτηση 2»), ↑ / ↓ /
 * Αφαίρεση, and the row's sub-fields; «Προσθήκη: {itemLabel}» appends a copy of `newItem` (up to `max`). With
 * `bulkMedia`, «Πολλές εικόνες…» opens the image picker in multi-select and appends one row per
 * picked image. Rows are keyed by stable ids (`listRowKeys`), so a move carries the row's DOM with it; after a
 * move the keyboard is put back on the same ↑ / ↓ of the moved row (its title once that button is disabled),
 * and after a removal or an addition it lands on a sensible row. A row whose image
 * has no description is marked (`missingAltRows`). Right after «Πολλές εικόνες…» a photo list also says
 * how many photos have no description, with a button to the first of them — only then, since a standing count
 * would nag about photos that are decorative on purpose.
 */
export function ObjectListField({
  path,
  field,
  value,
  onChange,
  variant,
  formIds,
  renderFields,
}: {
  path: string;
  field: ListFieldSpec;
  value: unknown;
  onChange: (next: unknown[]) => void;
  variant?: string;
  formIds?: string[];
  renderFields: FieldsRenderer;
}) {
  const meta = fieldMeta(path);
  const labelId = useId();
  const pickerId = useId();
  const { rootRef, addRef, requestFocus: setFocusRequest } = useRowFocus();
  const [picking, setPicking] = useState(false);
  // Set by a bulk add of photos: the count of photos without a description shows until it is closed or reaches 0.
  const [bulkAdded, setBulkAdded] = useState(false);
  const bulkRef = useRef<HTMLButtonElement>(null);

  const rows = listRows(value);
  const keys = listRowKeys(rows);
  // The last removed row, offered back with «Αναίρεση» while the list is unchanged (audit 37 B-6).
  const { removed, remember, forget } = useRemovedRow(rows);
  const noAlt = new Set(missingAltRows(field, rows));
  // Rows the site will not use (a video file with no usable path, a repeated caption language), each with its reason.
  const rowProblems = listRowProblems(field, rows);
  // The count line is about photos; a list with its own image text (logos) warns per row only.
  const countsPhotos = field.bulkMedia !== undefined && field.imageText === undefined;
  const noAltSummary = bulkAdded && field.imageText === undefined ? missingAltSummary(noAlt.size) : null;
  // Once every photo has a description the count is done: a later single add must not bring it back.
  if (bulkAdded && noAlt.size === 0) setBulkAdded(false);
  const firstNoAlt = rows.findIndex((_, index) => noAlt.has(index));
  const room = listRoom(rows, field.max);
  const full = room === 0;
  const title = (index: number) => `${capitalizeFirst(ui(field.itemLabel))} ${index + 1}`;

  function add() {
    const row = newListRow(field, rows);
    onChange(listAdd(rows, row, field.max));
    setFocusRequest({ key: listRowKeys([row])[0], target: "control" });
  }

  function addImages(paths: string[]) {
    const media = field.bulkMedia;
    if (media === undefined || paths.length === 0) return;
    // Only what the list still holds, so the keyboard lands on a row that was really added.
    const added = pickFit(paths, room).map((picked) => ({ ...structuredClone(field.newItem), [media]: picked }));
    if (added.length > 0) onChange(listAddMany(rows, added, field.max));
    setBulkAdded(added.length > 0);
    setPicking(false);
    setFocusRequest({ key: listRowKeys(added)[0] ?? keys.at(-1) ?? null, target: "title" });
  }

  /** The keyboard back to «Πολλές εικόνες…», or to the last row once the list is full (the button is disabled then). */
  function focusBulkButton() {
    if (full) setFocusRequest({ key: keys.at(-1) ?? null, target: "title" });
    else bulkRef.current?.focus();
  }

  function focusFirstNoAlt() {
    setFocusRequest({ key: keys[firstNoAlt] ?? null, target: "title" });
  }

  function closePicker() {
    setPicking(false);
    focusBulkButton();
  }

  /** Close the count of photos without a description; its «Κλείσιμο» had the keyboard, so it goes somewhere useful. */
  function closeNotice() {
    setBulkAdded(false);
    focusBulkButton();
  }

  function move(index: number, to: number) {
    onChange(listMove(rows, index, to));
    // Always put the keyboard back on the moved row ourselves: a move down re-inserts the pressed row's DOM
    // node, which the browser may blur, and a button the move disabled (the row reached an end) cannot hold it.
    setFocusRequest({ key: keys[index], target: focusAfterMove(index, to, rows.length) });
  }

  function remove(index: number) {
    const next = listRemove(rows, index);
    onChange(next);
    remember({ row: rows[index], index, label: title(index), after: next });
    setFocusRequest({ key: keys[index + 1] ?? keys[index - 1] ?? null, target: "title" });
  }

  function restore() {
    if (!removed) return;
    onChange(listInsert(rows, removed.index, removed.row));
    forget();
    setFocusRequest({ key: listRowKeys([removed.row])[0], target: "title" });
  }

  return (
    <div ref={rootRef} className="field list-field" role="group" aria-labelledby={labelId}>
      {FIELD_LIST_STYLES}
      <span id={labelId} className="field-label">
        {meta.label}
      </span>
      {meta.description ? <p className="field-desc">{meta.description}</p> : null}
      {rows.length === 0 ? <p className="field-desc">{ui("Καμία εγγραφή ακόμη.")}</p> : null}
      {rows.map((row, index) => (
        <div
          key={keys[index]}
          className="element-row"
          role="group"
          aria-labelledby={`${labelId}-${keys[index]}`}
          {...{ [ITEM_INDEX_ATTRIBUTE]: index }}
          data-row-key={keys[index]}
          data-missing-alt={noAlt.has(index) ? "true" : undefined}
        >
          <ObjectListFieldRowHeader
            labelId={labelId}
            keys={keys}
            title={title(index)}
            index={index}
            count={rows.length}
            onMove={(to) => move(index, to)}
            onRemove={() => remove(index)}
          />
          <ObjectListFieldRowWarnings altWarning={noAlt.has(index) ? missingAltWarning(field) : null} problem={rowProblems[index]} />
          {renderFields({
            fields: field.fields,
            value: asBag(row),
            onChange: (next) => onChange(listUpdate(rows, index, next)),
            pathPrefix: path,
            variant,
            formIds,
            rowLabel: title(index),
          })}
        </div>
      ))}
      {countsPhotos ? <ObjectListFieldAltStatus summary={noAltSummary} /> : null}
      {noAltSummary ? (
        <ObjectListFieldAltNotice summary={noAltSummary} firstTitle={ui(FIRST_WITHOUT_ALT)} onFirst={focusFirstNoAlt} onClose={closeNotice} />
      ) : null}
      <RemovedRowNotice removed={removed} onRestore={restore} />
      {full && field.max !== undefined ? <p className="field-desc">{listFullSentence(field.max)}</p> : null}
      <ObjectListFieldAddBar
        addRef={addRef}
        bulkRef={bulkRef}
        itemLabel={field.itemLabel}
        full={full}
        bulk={field.bulkMedia !== undefined}
        picking={picking}
        pickerId={pickerId}
        onAdd={add}
        onTogglePicking={() => setPicking((open) => !open)}
      />
      {picking ? (
        <MultiMediaPicker
          id={pickerId}
          room={room}
          onAdd={addImages}
          onClose={closePicker}
        />
      ) : null}
    </div>
  );
}

/**
 * The image picker in multi-select: `MediaPathField`'s picker (`MediaPicker`), where a tile toggles its image
 * in or out of the choice (in the order picked), and one button adds them all. `room` is how many rows the
 * list still holds: the choice never grows past it (`togglePick`), and the picker says so rather than letting
 * the extra images vanish on «Προσθήκη». When the list fills up while the picker is open, the choice shrinks
 * with it (`pickFit`): the tiles, the button's count and what it adds are the images that still fit.
 */
function MultiMediaPicker({
  id,
  room,
  onAdd,
  onClose,
}: {
  id: string;
  room: number | undefined;
  onAdd: (paths: string[]) => void;
  onClose: () => void;
}) {
  const items = usePickableMedia();
  const [picked, setChosen] = useState<string[]>([]);
  const chosen = pickFit(picked, room);
  const filled = room !== undefined && room > 0 && chosen.length >= room;

  function toggle(path: string) {
    setChosen((current) => togglePick(current, path, room));
  }

  return (
    <MediaPicker
      id={id}
      items={items}
      label="Πολλές εικόνες"
      several
      intro={
        <>
          <p className="field-desc">{pickIntro(room)}</p>
          <p className="field-desc" role="status">
            {filled ? ui(PICK_FULL) : ""}
          </p>
        </>
      }
      actions={
        <div className="media-path-row media-picker-actions">
          <button type="button" className="button-ghost" disabled={chosen.length === 0} onClick={() => onAdd(chosen)}>
            {addImagesLabel(chosen.length)}
          </button>
        </div>
      }
      isPicked={(path) => chosen.includes(path)}
      onTile={toggle}
      onClose={onClose}
    />
  );
}
