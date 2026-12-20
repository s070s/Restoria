"use client";

import type { SpecVertical } from "@/lib/field-spec";
import { fieldsForVertical, isFieldless } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import { ui } from "@/lib/ui-text";
import { SpecEditor } from "./spec-editor";

/**
 * Per-section props editors, drawn from the field specs (plan 34, DESIGN §3.4). A page section's `props` is
 * an untyped bag in `schema.ts` — each type's registry entry (`src/components/sections/registry/`) reads its
 * own keys — so each type declares its fields once, in `src/lib/field-specs/`, and `SpecEditor` draws them
 * with the field-kit widgets and their Greek labels. A type with no spec at all gets a short Greek notice, never
 * a raw key/value or JSON form (DESIGN §3.4).
 *
 * Bilingual props are written as `{el, en}` pairs, which `resolveLocale` (`src/lib/content-resolve.ts`) turns
 * into one string per locale when the page renders. Labels are `editor-labels.el.ts`'s `sections.<type>.<prop>`
 * group, which is derived from the specs.
 */
export interface SectionEditorProps {
  /** The section's `props` bag, exactly as stored. */
  props: Record<string, unknown>;
  /** Writes the whole next bag. Every widget spreads the current one first,
   * so a key no widget shows passes through untouched. */
  onChange: (next: Record<string, unknown>) => void;
  /** The ids of the document's `forms[]` — what the `contact-form` editor
   * offers in its «Ποια φόρμα» dropdown. The other editors ignore it. */
  formIds?: string[];
}

/** What the props form says for a section type that has no field spec (DESIGN §3.4). */
export const UNKNOWN_SECTION_NOTICE = "Αυτός ο τύπος ενότητας δεν επεξεργάζεται από εδώ.";

/**
 * The editor for one `{type, props}` section: the spec editor when the type has a spec, its note when the
 * spec has nothing to draw, else `UNKNOWN_SECTION_NOTICE`. With the document's `vertical`, the fields and
 * choices that belong to another vertical's sites are left out (`fieldsForVertical`), unless the section
 * already stores something for them.
 */
export function SectionPropsEditor({
  type,
  props,
  onChange,
  formIds,
  vertical,
  pane,
}: SectionEditorProps & { type: string; vertical?: SpecVertical; pane?: "content" | "look" }) {
  const whole = specFor(type);
  // The notice is said once, under «Περιεχόμενο»: «Εμφάνιση» of such a section holds only its animation (UXF2-B4-J), which is editable.
  if (whole === undefined) return pane === "look" ? null : <p className="field-desc">{ui(UNKNOWN_SECTION_NOTICE)}</p>;
  if (isFieldless(whole)) return pane === "look" ? null : <p className="field-desc">{ui(whole.data?.note ?? "Χωρίς ρυθμίσεις.")}</p>;
  const fields = fieldsForVertical(whole.fields, vertical, props);
  const spec = fields === whole.fields ? whole : { ...whole, fields };
  return <SpecEditor spec={spec} props={props} onChange={onChange} formIds={formIds} pane={pane} />;
}
