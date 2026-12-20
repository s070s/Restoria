import type { EditorLabel } from "../editor-labels.el";
import type { FieldSpec, SectionSpec, SpecMap } from "../field-spec";
import { ADDED_SPECS } from "./added";
import { MEDIA_SPECS } from "./media";
import { MEDIA_LISTS_SPECS } from "./media-lists";
import { PARTS_SPECS } from "./parts";
import { PEOPLE_SPECS } from "./people";
import { PRACTICE_SPECS } from "./practice";
import { TEXT_SPECS } from "./text";

/**
 * Every registry section type's field spec (plan 34, DESIGN §3.4), composed from one map per group so the
 * packages that fill them never edit the same file.
 */
export const FIELD_SPECS: SpecMap = {
  ...PEOPLE_SPECS,
  ...PRACTICE_SPECS,
  ...MEDIA_SPECS,
  ...MEDIA_LISTS_SPECS,
  ...TEXT_SPECS,
  ...ADDED_SPECS,
  ...PARTS_SPECS,
};

/** A type's spec, or `undefined` for a type without one (own keys only: `constructor` is no section type). */
export function specFor(type: string): SectionSpec | undefined {
  if (Object.hasOwn(FIELD_SPECS, type)) return FIELD_SPECS[type];
  return undefined;
}

/**
 * The labels a spec map declares, keyed type → path (`f`, `f.s`, the variant's `name`) — the shape of
 * `sectionPropLabels`. A field without a label (only site/page specs omit it) declares none.
 */
export function specLabelMap(specs: SpecMap): Record<string, Record<string, EditorLabel>> {
  const out: Record<string, Record<string, EditorLabel>> = {};
  for (const [type, spec] of Object.entries(specs)) {
    const labels: Record<string, EditorLabel> = {};
    if (spec.variant) labels[spec.variant.name] = { label: spec.variant.label, description: spec.variant.description };
    collectFieldLabels(spec.fields, "", labels);
    if (Object.keys(labels).length > 0) out[type] = labels;
  }
  return out;
}

function collectFieldLabels(fields: readonly FieldSpec[], prefix: string, into: Record<string, EditorLabel>): void {
  for (const field of fields) {
    const path = prefix + field.name;
    if (field.label !== undefined) into[path] = { label: field.label, description: field.description ?? "" };
    if (field.kind === "list" || field.kind === "object") collectFieldLabels(field.fields, `${path}.`, into);
  }
}
