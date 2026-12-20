"use client";

import { useState } from "react";
import { fieldProblem, type FieldProblem } from "@/lib/field-checks";
import { idProblem, type IdKind } from "@/lib/form-ids";
import { ui } from "@/lib/ui-text";
import { TextField } from "./field-kit";
import { RequiredLegend } from "./required-mark";

/**
 * The identifier of a form, a form field or a dropdown option, shown only under «Για προχωρημένους» (nobody
 * needs it: it is made from the name). What is typed is kept here, and goes into the document only while it is
 * valid and not shared with a sibling (`idProblem`) — so typing «contactus» over «contact» never locks the box
 * halfway or saves a repeat (audit 38 MEDIA-01/02/04), and an id the schema refuses is never sent (MEDIA-13). When
 * the keyboard leaves the box with an unaccepted text in it, the saved id comes back.
 */
export function IdField({
  path,
  kind,
  value,
  others,
  onChange,
  readOnly = false,
  legend = true,
}: {
  /** The label path: `forms.id`, `forms.fields.id` or `forms.fields.options.id`. */
  path: string;
  kind: IdKind;
  value: string;
  /** The ids of the siblings this one must not repeat. */
  others: readonly string[];
  onChange: (next: string) => void;
  readOnly?: boolean;
  /** «* Υποχρεωτικό» above the field; `false` where the caller's form shows one legend for all its fields. */
  legend?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);

  function handleChange(next: string) {
    if (idProblem(next, kind, others) !== null) {
      setTyped(next);
      return;
    }
    setTyped(null);
    onChange(next);
  }

  // An identifier is never saved empty (`idProblem`), so it is a required field.
  const required = idProblem("", kind, []) !== null;
  return (
    <>
      {required && legend ? <RequiredLegend /> : null}
      <TextField
        path={path}
        value={typed ?? value}
        readOnly={readOnly}
        problem={shownProblem(path, kind, typed, value, others)}
        required={required}
        onChange={handleChange}
        onBlur={() => setTyped(null)}
      />
    </>
  );
}

/** Under the box: why the typed text was not kept, else what is wrong with the saved id (an old site's repeat or empty one). */
function shownProblem(path: string, kind: IdKind, typed: string | null, saved: string, others: readonly string[]): FieldProblem | null {
  if (typed !== null) {
    const reason = idProblem(typed, kind, others);
    return reason === null ? null : { text: ui("{reason} Δεν αποθηκεύτηκε.", { reason: ui(reason) }), blocksSave: false };
  }
  const schemaProblem = fieldProblem(path, saved);
  if (schemaProblem) return schemaProblem;
  const reason = idProblem(saved, kind, others);
  return reason === null ? null : { text: reason, blocksSave: false };
}
