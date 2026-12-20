"use client";

import { localizedOrNull } from "@/lib/editor-values";
import { listRemove, listRowKeys, listUpdate } from "@/lib/field-spec-helpers";
import { idAfterRename, idFromName, otherIds } from "@/lib/form-ids";
import { listInsert } from "@/lib/list-rows";
import type { FormDefinition, FormField, FormFieldOption } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { LocalizedField, RemovedRowNotice, ToggleField, useRemovedRow, useRowFocus } from "./field-kit";
import { IdField } from "./id-field";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

export const EMPTY_LOCALIZED = { el: "", en: "" };

/** The row of form tabs: one button per form, the shown one pressed. */
export function FormsBuilderPanelTabs({
  value,
  formKeys,
  activeIndex,
  onSelect,
}: {
  value: FormDefinition[];
  formKeys: string[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="locale-tabs">
      {value.map((f, i) => (
        <button
          key={formKeys[i]}
          type="button"
          aria-pressed={activeIndex === i}
          className={activeIndex === i ? "locale-tab locale-tab-active" : "locale-tab"}
          onClick={() => onSelect(i)}
        >
          {f.name.el || f.id || ui("Φόρμα {number}", { number: i + 1 })}
        </button>
      ))}
    </div>
  );
}

/** «+ Προσθήκη φόρμας». */
export function FormsBuilderPanelAdd({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="section-add">
      <button type="button" className="button-ghost" onClick={onAdd}>
        {ui("+ Προσθήκη φόρμας")}
      </button>
    </div>
  );
}

/** Only meaningful for `type === "dropdown"` (`FormField.options`'s own doc
 * comment in `schema.ts`) — the submitted value is validated against
 * `option.id`, never `option.label`, so both are editable here but only
 * `id` is what the Worker's `validateSubmission` actually checks. */
export function OptionsEditor({
  options,
  onChange,
}: {
  options: FormFieldOption[];
  onChange: (next: FormFieldOption[]) => void;
}) {
  // Stable keys, as for the fields: an option's id is edited live.
  const keys = listRowKeys(options);
  const { rootRef: listRef, addRef, requestFocus } = useRowFocus();
  // The last removed option, offered back with «Αναίρεση», as for the fields (audit 38 MEDIA-07).
  const { removed, remember, forget } = useRemovedRow(options);

  function update(index: number, patch: Partial<FormFieldOption>) {
    onChange(listUpdate(options, index, { ...options[index], ...patch }));
  }

  /** The label changed: the option's id follows it while it is still the one the old label made. */
  function relabel(index: number, label: FormFieldOption["label"]) {
    const option = options[index];
    update(index, { label, id: idAfterRename(option.id, option.label, label, "option", otherIds(options, index)) });
  }

  function remove(index: number) {
    const next = listRemove(options, index);
    onChange(next);
    remember({ row: options[index], index, label: ui("επιλογή {position}. {name}", { position: index + 1, name: options[index].label.el || options[index].id }), after: next });
    requestFocus({ key: keys[index + 1] ?? keys[index - 1] ?? null, target: "control" });
  }

  function restore() {
    if (!removed) return;
    onChange(listInsert(options, removed.index, removed.row));
    forget();
    requestFocus({ key: listRowKeys([removed.row])[0], target: "control" });
  }

  function add() {
    const label = { el: "Νέα επιλογή", en: "" };
    const option = { id: idFromName(label.el, "option", options.map((existing) => existing.id)), label };
    onChange([...options, option]);
    requestFocus({ key: listRowKeys([option])[0], target: "control" });
  }

  return (
    <div className="field-group">
      <SubgroupTitle nested>{ui("Επιλογές αναπτυσσόμενης λίστας")}</SubgroupTitle>
      {options.length === 0 ? <p className="field-desc">{ui("Καμία επιλογή ακόμη.")}</p> : null}
      <div ref={listRef} className="field-group">
      {options.map((opt, index) => (
        <div className="token-row" key={keys[index]} data-row-key={keys[index]}>
          <OptionsEditorRow
            opt={opt}
            index={index}
            others={otherIds(options, index)}
            onRelabel={(label) => relabel(index, label)}
            onIdChange={(id) => update(index, { id })}
            onRemove={() => remove(index)}
          />
        </div>
      ))}
      </div>
      <RemovedRowNotice removed={removed} onRestore={restore} />
      <button ref={addRef} type="button" className="button-ghost" onClick={add}>
        {ui("+ Προσθήκη επιλογής")}
      </button>
    </div>
  );
}

/** What one option's row holds: its label, its identifier under «Για προχωρημένους» and «Αφαίρεση». */
export function OptionsEditorRow({
  opt,
  index,
  others,
  onRelabel,
  onIdChange,
  onRemove,
}: {
  opt: FormFieldOption;
  index: number;
  /** The other options' ids: this one's must not repeat any. */
  others: readonly string[];
  onRelabel: (label: FormFieldOption["label"]) => void;
  onIdChange: (next: string) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <LocalizedField path="forms.fields.options.label.el" value={opt.label} onChange={onRelabel} />
      <details className="admin-details">
        <summary>{ui("Για προχωρημένους")}</summary>
        <IdField path="forms.fields.options.id" kind="option" legend={false} value={opt.id} others={others} onChange={onIdChange} />
      </details>
      <button
        type="button"
        className="button-ghost"
        onClick={onRemove}
        aria-label={ui("Αφαίρεση επιλογής: {position}. {name}", { position: index + 1, name: opt.label.el || opt.id })}
      >
        {ui("Αφαίρεση")}
      </button>
    </>
  );
}

/** A field row's body: its label, placeholder, hint, required switch, dropdown options and identifier. */
export function FieldListEditorRowFields({
  field,
  index,
  fields,
  onUpdate,
  onRelabel,
}: {
  field: FormField;
  index: number;
  fields: FormField[];
  onUpdate: (index: number, patch: Partial<FormField>) => void;
  onRelabel: (index: number, label: FormField["label"]) => void;
}) {
  return (
    <>
      <LocalizedField path="forms.fields.label.el" value={field.label} onChange={(label) => onRelabel(index, label)} />
      <LocalizedField
        path="forms.fields.placeholder.el"
        value={field.placeholder ?? EMPTY_LOCALIZED}
        onChange={(placeholder) => onUpdate(index, { placeholder: localizedOrNull(placeholder) })}
      />
      <LocalizedField
        path="forms.fields.hint.el"
        value={field.hint ?? EMPTY_LOCALIZED}
        onChange={(hint) => onUpdate(index, { hint: localizedOrNull(hint) })}
      />
      <ToggleField path="forms.fields.required" value={field.required} onChange={(required) => onUpdate(index, { required })} />

      {field.type === "dropdown" ? (
        <OptionsEditor options={field.options} onChange={(options) => onUpdate(index, { options })} />
      ) : null}

      <details className="admin-details">
        <summary>{ui("Για προχωρημένους")}</summary>
        <IdField
          path="forms.fields.id"
          kind="field"
          legend={false}
          value={field.id}
          others={otherIds(fields, index)}
          onChange={(id) => onUpdate(index, { id })}
        />
      </details>
    </>
  );
}
