import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { ui } from "@/lib/ui-text";

/**
 * The mark of a required field (RS-EDITOR-REQUIRED): a small «*» after its label, in the label's muted colour (red
 * reads as an error), and one legend line in a form or panel that has at least one. Only a field whose emptiness
 * stops a save or a publish is marked (`isRequiredPath`, or the dialog's own check); most fields stay unmarked.
 * The word «προαιρετικό» (`OptionalMark`) marks the optional fields of a form that has a required field or a text box.
 * Its own file with its own stylesheet, so the editor's frame and the dashboard's dialogs share it.
 */

/** The word the legend and a screen reader say; its English entry is «Required». */
export const REQUIRED_WORD = "Υποχρεωτικό";

/** The word beside an optional field's label (RS-UI-E09); its English entry is «optional». */
export const OPTIONAL_WORD = "προαιρετικό";

const REQUIRED_MARK_STYLES = `
.required-mark, .required-legend { color: ${P.muted}; font-weight: 400; }
.required-mark { font-size: 0.85em; }
.optional-mark { color: ${P.muted}; font-weight: 400; font-size: 0.85em; }
.required-legend { margin: 0 0 0.5rem; font-size: 0.8rem; }
/* The hidden word is hidden here too: the dashboard and the intake page have no .visually-hidden of their own. */
.required-mark + .visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
`;

/**
 * Goes inside the label of a required field. The «*» is hidden from screen readers; the hidden word takes its
 * place, so the field reads as «Name Required». `spoken={false}` for a control that has its own accessible name
 * (an `aria-label`), where `aria-required` on the control says it.
 */
export function RequiredMark({ spoken = true }: { spoken?: boolean }) {
  return (
    <>
      <style href="required-mark" precedence="default">
        {REQUIRED_MARK_STYLES}
      </style>
      <span className="required-mark" aria-hidden="true">
        {" *"}
      </span>
      {spoken ? <span className="visually-hidden">{` ${ui(REQUIRED_WORD)}`}</span> : null}
    </>
  );
}

/**
 * Goes inside the label of an optional text field: «Name προαιρετικό». Not `aria-hidden`: unlike the «*», the word is the
 * text a screen reader should hear; its leading space keeps it apart from the label.
 */
export function OptionalMark() {
  return (
    <>
      <style href="required-mark" precedence="default">
        {REQUIRED_MARK_STYLES}
      </style>
      <span className="optional-mark">{` ${ui(OPTIONAL_WORD)}`}</span>
    </>
  );
}

/**
 * «* Υποχρεωτικό»: shown once at the top of a form or panel that has a marked field, and nowhere else. A form whose
 * «*» stands for more than a field (the hours: one mark per open day) gives its own `text`, a Greek source string
 * with an English entry.
 */
export function RequiredLegend({ text = REQUIRED_WORD }: { text?: string }) {
  return (
    <p className="required-legend">
      <style href="required-mark" precedence="default">
        {REQUIRED_MARK_STYLES}
      </style>
      <span aria-hidden="true">*</span> {ui(text)}
    </p>
  );
}
