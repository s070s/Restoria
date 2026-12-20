"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { memo, useState } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { localizedOrNull } from "@/lib/editor-values";
import { focusAfterMove, listMove, listRemove, listRowKeys, listUpdate } from "@/lib/field-spec-helpers";
import { listInsert } from "@/lib/list-rows";
import { formUsageSentence } from "@/lib/form-usage";
import { idAfterRename, idFromName, otherIds, shownIndex } from "@/lib/form-ids";
import type { FormDefinition, FormField, FormFieldOption, FormFieldType } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { LocalizedField, RemovedRowNotice, fieldMeta, useRemovedRow, useRowFocus } from "./field-kit";
import { EMPTY_LOCALIZED, FieldListEditorRowFields, FormsBuilderPanelAdd, FormsBuilderPanelTabs } from "./forms-builder-parts";
import { IdField } from "./id-field";
import type { LookHint } from "@/lib/section-look-hints";
import { MoreHint } from "./more-hint";
import { RequiredLegend } from "./required-mark";
import { REORDER_ROW, usePointerReorder } from "./pointer-reorder";
import { SubgroupLevelProvider, SubgroupTitle, useSubgroupLevel } from "./ui-kit/subgroup-title";

/**
 * The forms-builder panel (plan 15 task 14 / SPEC.md §3.6) — add/remove/
 * reorder `content.forms[]` entries and their fields, against the contract
 * plan 23 already shipped (`src/lib/schema.ts`'s `FormDefinition`/`FormField`,
 * `src/worker/forms.ts`/`turnstile.ts`/`index.ts`'s `POST /api/forms/:formId`).
 * This task owns the editor UI only; every persisted field already has a
 * Greek label in `editor-labels.el.ts` (plan 23 shipped those too), so no
 * `schema.ts`/`editor-labels.el.ts` change was needed here.
 *
 * Turnstile is auto-embedded with no per-form opt-out: the live site's forms read
 * `content.integrations.turnstile.siteKey` themselves — there is deliberately
 * no toggle anywhere in this file to remove it.
 *
 * A form is tested on the published site, once it is published (`LOCAL_TEST_SEND_NOTE`): the Worker resolves
 * `:formId` against the published `content.json` (`src/worker/forms.ts`), never this editor's document.
 */

/** The tab's help (UXF3-K): the spam check in one line, the size limit behind «Περισσότερα». */
const FORMS_HELP: LookHint = {
  short: "Κάθε φόρμα έχει έλεγχο κατά των spam· ρυθμίζεται μία φορά με «Ρύθμιση ελέγχου κατά των spam…».",
  more: "Κάθε υποβολή περιορίζεται σε 10 MB συνολικά (άθροισμα όλων των συνημμένων αρχείων), κάτι που ελέγχεται στο πρόγραμμα περιήγησης του επισκέπτη πριν σταλεί οτιδήποτε.",
};

/** The field list's drag grip (its cursor and the insertion line come from `usePointerReorder`, as in the outline). */
const FIELD_LIST_STYLES = (
  <style href="admin-forms-builder" precedence="default">
    {`
.form-field-list { position: relative; display: flex; flex-direction: column; gap: 0.6rem; }
.form-field-grip { display: inline-grid; place-items: center; flex: none; min-width: 24px; min-height: 24px; color: ${P.muted}; }
.form-field-list .element-row[data-dragged="true"] { opacity: 0.5; }
@media (pointer: coarse) {
  .form-field-grip { min-width: 44px; min-height: 44px; }
}
`}
  </style>
);

const FIELD_TYPES: FormFieldType[] = ["text", "email", "phone", "message", "dropdown", "checkbox", "date", "file"];

/** Enum-member display text for the `<select>` below — a plain literal map,
 * same precedent as `animations-behaviors.tsx`'s `ELEMENT_TYPE_LABELS`: the
 * schema leaf itself (`forms.fields.type`) already has its own Greek label
 * in `editor-labels.el.ts`, but the individual enum values it picks between
 * are UI-only strings, not separate leaf fields. */
const FIELD_TYPE_LABELS_EL: Record<FormFieldType, string> = {
  text: "Κείμενο",
  email: "Email",
  phone: "Τηλέφωνο",
  message: "Πολυγραμμικό κείμενο",
  dropdown: "Αναπτυσσόμενη λίστα",
  checkbox: "Πλαίσιο επιλογής",
  date: "Ημερομηνία",
  file: "Αρχείο",
};

/** Where a form is tried out, said under each form: only the published site answers a submission. */
export const LOCAL_TEST_SEND_NOTE = "Μια φόρμα δοκιμάζεται στον δημοσιευμένο ιστότοπο, αφού δημοσιευτεί.";

const NO_PLACES: Readonly<Record<string, readonly string[]>> = {};
const NO_FORM_PLACES: readonly string[] = [];

function newField(type: FormFieldType, siblingIds: readonly string[]): FormField {
  const label = { el: "Νέο πεδίο", en: "" };
  return {
    id: idFromName(label.el, "field", siblingIds),
    type,
    label,
    required: false,
    placeholder: null,
    options: [],
  };
}

/** A field's new type: only a dropdown has options, so the hidden ones go (undo brings them back, audit 38 MEDIA-15). */
export function typePatch(type: FormFieldType): Partial<FormField> {
  return type === "dropdown" ? { type } : { type, options: [] };
}

type PointerReorder = ReturnType<typeof usePointerReorder>;
type RowFocus = ReturnType<typeof useRowFocus>;

/** What a form field's row buttons call it: its position plus its Greek label
 * (or id) — the label alone repeats, a freshly added field is «Νέο πεδίο». */
function fieldName(field: FormField, index: number): string {
  return `${index + 1}. ${field.label.el || field.id}`;
}

export const FormsBuilderPanel = memo(function FormsBuilderPanel({
  value,
  onChange,
  readOnly = false,
  formPlaces = NO_PLACES,
  onRemoveForm,
}: {
  value: FormDefinition[];
  onChange: (next: FormDefinition[]) => void;
  /** A read-only site: the field grip does not drag (the surrounding `fieldset` disables every control). */
  readOnly?: boolean;
  /** Where each form is shown, by its id (`formUsages`): a form in use keeps its identifier. */
  formPlaces?: Readonly<Record<string, readonly string[]>>;
  /**
   * «Αφαίρεση φόρμας» through the editor frame (asked first, then one undoable step with «Αναίρεση», audit 37
   * B-6); resolves to whether the form went. Without it the form is removed at once.
   */
  onRemoveForm?: (index: number) => Promise<boolean>;
}) {
  const [chosenIndex, setActiveIndex] = useState(0);
  // After an undo of «+ Προσθήκη φόρμας» the chosen position may be past the end (audit 38 MEDIA-03).
  const activeIndex = shownIndex(chosenIndex, value.length);
  const activeForm = value[activeIndex] ?? null;
  // Stable keys: a form's id is edited live, so keying by it would remount on every keystroke.
  const formKeys = listRowKeys(value);

  function addForm() {
    const name = { el: "Νέα φόρμα", en: "" };
    const id = idFromName(name.el, "form", value.map((form) => form.id));
    onChange([...value, { id, name, fields: [], submitLabel: null, successMessage: null }]);
    setActiveIndex(value.length);
  }

  function updateActive(next: FormDefinition) {
    onChange(listUpdate(value, activeIndex, next));
  }

  async function removeActive() {
    if (onRemoveForm) {
      if (await onRemoveForm(activeIndex)) setActiveIndex(0);
      return;
    }
    onChange(value.filter((_, i) => i !== activeIndex));
    setActiveIndex(0);
  }

  return (
    <div className="field-group">
      <p className="field-desc">
        <MoreHint hint={FORMS_HELP} about={ui("Φόρμες")} />
      </p>

      <FormsBuilderPanelTabs value={value} formKeys={formKeys} activeIndex={activeIndex} onSelect={setActiveIndex} />
      <FormsBuilderPanelAdd onAdd={addForm} />

      {activeForm ? (
        <FormEditor
          key={activeIndex}
          value={activeForm}
          onChange={updateActive}
          onRemove={removeActive}
          readOnly={readOnly}
          places={formPlaces[activeForm.id] ?? NO_FORM_PLACES}
          siblingIds={otherIds(value, activeIndex)}
        />
      ) : (
        <p className="field-desc">{ui("Καμία φόρμα ακόμη.")}</p>
      )}
    </div>
  );
});

function FormEditor({
  value,
  onChange,
  onRemove,
  readOnly,
  places,
  siblingIds,
}: {
  value: FormDefinition;
  onChange: (next: FormDefinition) => void;
  onRemove: () => void;
  readOnly: boolean;
  places: readonly string[];
  /** The other forms' ids: this one's must not repeat any. */
  siblingIds: readonly string[];
}) {
  // The id follows a new form's name until a section shows the form (then it must not change).
  function renameForm(name: FormDefinition["name"]) {
    onChange({ ...value, name, id: idAfterRename(value.id, value.name, name, "form", siblingIds, places.length > 0) });
  }
  // A form in use keeps its identifier (audit 37 B-15) — unless another form repeats it, which must stay fixable.
  const idLocked = places.length > 0 && !siblingIds.includes(value.id);

  return (
    <div className="field-group">
      <div className="field-header">
        <SubgroupTitle>{ui("Ρυθμίσεις φόρμας")}</SubgroupTitle>
        <button
          type="button"
          className="button-ghost"
          onClick={onRemove}
          aria-label={ui("Αφαίρεση φόρμας: {name}", { name: value.name.el || value.id })}
        >
          {ui("Αφαίρεση φόρμας")}
        </button>
      </div>

      <RequiredLegend />
      <LocalizedField path="forms.name.el" value={value.name} onChange={renameForm} />
      <p className="field-desc" data-form-places="">
        {formUsageSentence(places)}
      </p>
      <LocalizedField
        path="forms.submitLabel.el"
        value={value.submitLabel ?? EMPTY_LOCALIZED}
        onChange={(submitLabel) => onChange({ ...value, submitLabel: localizedOrNull(submitLabel) })}
      />
      <LocalizedField
        path="forms.successMessage.el"
        value={value.successMessage ?? EMPTY_LOCALIZED}
        onChange={(successMessage) => onChange({ ...value, successMessage: localizedOrNull(successMessage) })}
        multiline
      />

      <FieldListEditor fields={value.fields} onChange={(fields) => onChange({ ...value, fields })} readOnly={readOnly} />

      <details className="admin-details">
        <summary>{ui("Για προχωρημένους")}</summary>
        <IdField path="forms.id" kind="form" legend={false} value={value.id} others={siblingIds} readOnly={idLocked} onChange={(id) => onChange({ ...value, id })} />
      </details>

      <p className="field-desc">{ui(LOCAL_TEST_SEND_NOTE)}</p>
    </div>
  );
}

/**
 * Add/edit/reorder `FormField[]` (plan 15 task 14 step 1) — drag by the ⠿ grip
 * (`usePointerReorder`, the outline's code: mouse and touch, an insertion line)
 * plus ↑/↓ buttons as the keyboard-operable equivalent (WCAG 2.5.7). Rows keep stable keys (`listRowKeys`, not
 * the editable id, which changed the key on every keystroke), and the ↑ / ↓ / Αφαίρεση buttons put the keyboard
 * back on the right row (`useRowFocus`).
 */
function FieldListEditor({
  fields,
  onChange,
  readOnly,
}: {
  fields: FormField[];
  onChange: (next: FormField[]) => void;
  readOnly: boolean;
}) {
  const [addType, setAddType] = useState<FormFieldType>("text");
  // Inside «Ρυθμίσεις φόρμας», so one level below it; a field's own groups (the dropdown's options) one further.
  const fieldsLevel = useSubgroupLevel(true);
  const { rootRef: listRef, addRef, requestFocus } = useRowFocus();
  const keys = listRowKeys(fields);
  // The last removed field, offered back with «Αναίρεση» while the list is unchanged (audit 37 B-6).
  const { removed, remember, forget } = useRemovedRow(fields);

  function move(from: number, to: number) {
    if (to < 0 || to >= fields.length || from === to) return;
    onChange(listMove(fields, from, to));
  }

  /** ↑ / ↓: the move, then the keyboard back on the moved row (a move down re-inserts its DOM, which may blur it). */
  function moveByButton(from: number, to: number) {
    move(from, to);
    requestFocus({ key: keys[from], target: focusAfterMove(from, to, fields.length) });
  }

  function update(index: number, patch: Partial<FormField>) {
    onChange(listUpdate(fields, index, { ...fields[index], ...patch }));
  }

  /** The label changed: the field's id follows it while it is still the one the old label made. */
  function relabel(index: number, label: FormField["label"]) {
    const field = fields[index];
    update(index, { label, id: idAfterRename(field.id, field.label, label, "field", otherIds(fields, index)) });
  }

  function retype(index: number, type: FormFieldType) {
    update(index, typePatch(type));
  }

  function remove(index: number) {
    const next = listRemove(fields, index);
    onChange(next);
    remember({ row: fields[index], index, label: ui("πεδίο {name}", { name: fieldName(fields[index], index) }), after: next });
    requestFocus({ key: keys[index + 1] ?? keys[index - 1] ?? null, target: "control" });
  }

  function restore() {
    if (!removed) return;
    onChange(listInsert(fields, removed.index, removed.row));
    forget();
    requestFocus({ key: listRowKeys([removed.row])[0], target: "control" });
  }

  function add() {
    const field = newField(addType, fields.map((existing) => existing.id));
    onChange([...fields, field]);
    requestFocus({ key: listRowKeys([field])[0], target: "control" });
  }

  // Drag by the grip only (pointer events: mouse, pen and touch alike), so the row's inputs stay selectable —
  // Firefox starts no native drag from a row that holds inputs. The ↑ / ↓ buttons are the keyboard way.
  const reorder = usePointerReorder({ listRef, onMove: move, disabled: readOnly });

  return (
    <div className="field-group">
      {FIELD_LIST_STYLES}
      <SubgroupTitle level={fieldsLevel}>{ui("Πεδία φόρμας")}</SubgroupTitle>
      {fields.length === 0 ? <p className="field-desc">{ui("Κανένα πεδίο ακόμη.")}</p> : null}
      <SubgroupLevelProvider level={fieldsLevel}>
      <div ref={listRef} className="form-field-list">
      {fields.map((field, index) => (
        <FieldListEditorRow
          key={keys[index]}
          rowKey={keys[index]}
          field={field}
          index={index}
          fields={fields}
          reorder={reorder}
          onRetype={retype}
          onMoveByButton={moveByButton}
          onRemove={remove}
          onUpdate={update}
          onRelabel={relabel}
        />
      ))}
      {reorder.lineStyle ? <div style={reorder.lineStyle} aria-hidden="true" /> : null}
      </div>
      </SubgroupLevelProvider>
      <RemovedRowNotice removed={removed} onRestore={restore} />
      <FieldListEditorAdd addType={addType} addRef={addRef} onAddType={setAddType} onAdd={add} />
    </div>
  );
}

/** One field's row: its drag grip, type and buttons, then its texts, options and identifier. */
function FieldListEditorRow({
  rowKey,
  field,
  index,
  fields,
  reorder,
  onRetype,
  onMoveByButton,
  onRemove,
  onUpdate,
  onRelabel,
}: {
  rowKey: string;
  field: FormField;
  index: number;
  fields: FormField[];
  reorder: PointerReorder;
  onRetype: (index: number, type: FormFieldType) => void;
  onMoveByButton: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onUpdate: (index: number, patch: Partial<FormField>) => void;
  onRelabel: (index: number, label: FormField["label"]) => void;
}) {
  return (
    <div
      data-row-key={rowKey}
      className="element-row"
      role="group"
      aria-label={fieldName(field, index)}
      {...{ [REORDER_ROW]: "" }}
      data-dragged={reorder.dragging === index ? "true" : undefined}
    >
      <FieldListEditorRowHeader
        field={field}
        index={index}
        count={fields.length}
        reorder={reorder}
        onRetype={onRetype}
        onMoveByButton={onMoveByButton}
        onRemove={onRemove}
      />
      <FieldListEditorRowFields field={field} index={index} fields={fields} onUpdate={onUpdate} onRelabel={onRelabel} />
    </div>
  );
}

/** A field row's top line: the drag grip, the type picker and the ↑ / ↓ / Αφαίρεση buttons. */
function FieldListEditorRowHeader({
  field,
  index,
  count,
  reorder,
  onRetype,
  onMoveByButton,
  onRemove,
}: {
  field: FormField;
  index: number;
  count: number;
  reorder: PointerReorder;
  onRetype: (index: number, type: FormFieldType) => void;
  onMoveByButton: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="element-row-header">
      <span className="form-field-grip" aria-hidden="true" title={ui("Σύρετε για αλλαγή σειράς")} {...reorder.handleProps(index)}>
        ⠿
      </span>
      <select
        className="field-input field-size-fit"
        value={field.type}
        onChange={(e) => onRetype(index, e.target.value as FormFieldType)}
        aria-label={fieldMeta("forms.fields.type").label}
      >
        {FIELD_TYPES.map((t) => (
          <option key={t} value={t}>
            {ui(FIELD_TYPE_LABELS_EL[t])}
          </option>
        ))}
      </select>
      <span className="section-row-actions">
        <button
          type="button"
          className="button-ghost"
          data-row-action="up"
          onClick={() => onMoveByButton(index, index - 1)}
          disabled={index === 0}
          aria-label={ui("Μετακίνηση πάνω: {name}", { name: fieldName(field, index) })}
          title={ui("Μετακίνηση πάνω")}
        >
          <ArrowUp aria-hidden="true" size={16} />
        </button>
        <button
          type="button"
          className="button-ghost"
          data-row-action="down"
          onClick={() => onMoveByButton(index, index + 1)}
          disabled={index === count - 1}
          aria-label={ui("Μετακίνηση κάτω: {name}", { name: fieldName(field, index) })}
          title={ui("Μετακίνηση κάτω")}
        >
          <ArrowDown aria-hidden="true" size={16} />
        </button>
        <button
          type="button"
          className="button-ghost"
          onClick={() => onRemove(index)}
          aria-label={ui("Αφαίρεση πεδίου: {name}", { name: fieldName(field, index) })}
        >
          {ui("Αφαίρεση")}
        </button>
      </span>
    </div>
  );
}

/** The type picker and «+ Προσθήκη πεδίου» under the field list. */
function FieldListEditorAdd({
  addType,
  addRef,
  onAddType,
  onAdd,
}: {
  addType: FormFieldType;
  addRef: RowFocus["addRef"];
  onAddType: (type: FormFieldType) => void;
  onAdd: () => void;
}) {
  return (
    <div className="section-add">
      <select
        className="field-input field-size-fit"
        aria-label={ui("Τύπος πεδίου προς προσθήκη")}
        value={addType}
        onChange={(e) => onAddType(e.target.value as FormFieldType)}
      >
        {FIELD_TYPES.map((t) => (
          <option key={t} value={t}>
            {ui(FIELD_TYPE_LABELS_EL[t])}
          </option>
        ))}
      </select>
      <button ref={addRef} type="button" className="button-ghost" onClick={onAdd}>
        {ui("+ Προσθήκη πεδίου")}
      </button>
    </div>
  );
}

