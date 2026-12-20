"use client";

import { useEffect, useId, useRef, type MouseEvent } from "react";

// The form loads this module only after a send with mistakes, and takes the «what to do» chooser with it.
import type { FormField } from "@/lib/schema";

export { fieldFixText } from "@/lib/form-fix-text";

type SummaryHeading = "h2" | "h3";

interface SendErrorsProps {
  title: string;
  /** The count of sends: the list shows only after one, and takes the focus once for each that ended with mistakes. */
  run: number;
  /** A send is on its way (the Worker's refused fields are marked before it ends). */
  busy: boolean;
  fields: readonly FormField[];
  /** The form's errors by its own field names (`f0`, `f1`, …). */
  errors: Readonly<Record<string, { message?: unknown } | undefined>>;
  /** What each control's DOM id starts with; the field's own id follows. */
  idPrefix: string;
  textOf: (field: FormField, code: unknown) => string;
  /** The title's heading level: h3 unless the form's section opens with the page's h1 (then h2, so no level is skipped). */
  heading?: SummaryHeading;
}

/** The summary of a sent form: one line per field in error, in the form's order, with the field's own words. */
export function SendErrors({ title, run, busy, fields, errors, idPrefix, textOf, heading }: SendErrorsProps) {
  const items = fields.flatMap((field, index) => {
    const error = errors[`f${index}`];
    return error ? [{ fieldId: idPrefix + field.id, text: textOf(field, error.message) }] : [];
  });
  // A sent form that passed starts its count again, so nothing shows before the next send.
  return run > 0 ? <FormErrorSummary title={title} items={items} focusRun={busy ? 0 : run} heading={heading} /> : null;
}

interface FormErrorSummaryProps {
  title: string;
  /** One line per field in error: the control's DOM id and what to do about it. */
  items: readonly { fieldId: string; text: string }[];
  /** The send the box answers: it takes the focus once for each new number. Absent or 0 = it takes none. */
  focusRun?: number;
  heading?: SummaryHeading;
}

/** A link of the list: puts the focus on its field and brings it to the middle of the screen. */
function focusField(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  target?.focus();
  target?.scrollIntoView({ block: "center" });
}

/**
 * RS-UI-C07: what is wrong with a form that was sent, at its top: a heading and one link per field. It is no alert: the
 * focus moving to it announces it, and each field keeps its own message.
 */
export function FormErrorSummary({ title, items, focusRun = 0, heading: Heading = "h3" }: FormErrorSummaryProps) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const focusedRunRef = useRef(0);
  // A send that ended is answered once, with or without a box, so a later mistake never pulls the focus away.
  useEffect(() => {
    if (focusRun <= focusedRunRef.current) return;
    focusedRunRef.current = focusRun;
    boxRef.current?.focus();
  }, [focusRun]);
  if (items.length === 0) return null;
  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="space-y-2 rounded-lg border-2 border-destructive p-4 outline-none focus-visible:ring-3 focus-visible:ring-destructive/40"
    >
      <Heading id={titleId} className="text-base font-medium text-foreground">
        {title}
      </Heading>
      <ul className="space-y-1 text-sm">
        {items.map(({ fieldId, text }) => (
          <li key={fieldId}>
            <a href={`#${fieldId}`} onClick={focusField} className="text-destructive underline underline-offset-2">
              {text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
