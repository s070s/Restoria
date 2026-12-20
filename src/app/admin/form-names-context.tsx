"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

/**
 * The Greek name of each form by its id, for «Ποια φόρμα» (audit 38 MEDIA-12): the dropdown shows «Κράτηση», not
 * `booking`. Shared through context, like the media list, so the name reaches the section form without being
 * threaded through every panel. The editor frame owns it; outside a provider a form is shown by its id.
 */
const NO_NAMES: Readonly<Record<string, string>> = {};
const FormNamesContext = createContext<Readonly<Record<string, string>>>(NO_NAMES);

/** Each form's label by id: its name; the name and the id when another form has the same name. */
export function formLabels(forms: readonly { id: string; name: { el: string } }[]): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const form of forms) {
    const name = form.name.el.trim();
    const repeated = forms.filter((other) => other.name.el.trim() === name).length > 1;
    labels[form.id] = name === "" ? form.id : repeated ? `${name} (${form.id})` : name;
  }
  return labels;
}

export function FormNamesProvider({ forms, children }: { forms: readonly { id: string; name: { el: string } }[]; children?: ReactNode }) {
  const names = useMemo(() => formLabels(forms), [forms]);
  return <FormNamesContext.Provider value={names}>{children}</FormNamesContext.Provider>;
}

/** The text to show for the form with `id`: its name, else the id. */
export function useFormLabel(): (id: string) => string {
  const names = useContext(FormNamesContext);
  return (id) => names[id] || id;
}
