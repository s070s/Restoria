/*
 * RS-UI-C07: each contact-form error worded as what to do («Γράψτε το τηλέφωνό σας»). Pure: it imports types only. The
 * texts are the server-translated `formErrors` messages (`useFormErrorTexts`). The form loads this module only after a
 * send with mistakes.
 */
import type { FormField } from "@/lib/schema";
import type { FormErrorTexts } from "@/lib/submit";

/** The summary's heading and the «what to do» texts, in `formErrors`. */
export const FORM_FIX_TEXT_KEYS = [
  "summaryTitle",
  "fixName",
  "fixEmail",
  "fixEmailFormat",
  "fixPhone",
  "fixMessage",
  "fixChoice",
  "fixDate",
  "fixFile",
  "fixConsent",
  "fixField",
] as const;
export type FormFixTextKey = (typeof FORM_FIX_TEXT_KEYS)[number];

/** What to ask for when a required field of this kind is empty; a kind not listed is asked for by its own label. */
const REQUIRED_TEXT_BY_TYPE: Partial<Record<FormField["type"], FormFixTextKey>> = {
  email: "fixEmail",
  phone: "fixPhone",
  message: "fixMessage",
  dropdown: "fixChoice",
  date: "fixDate",
  file: "fixFile",
};

function requiredTextKey(field: Pick<FormField, "id" | "type">): FormFixTextKey {
  // The name field's id (`NAME_FIELD_ID` in `definition-form.tsx`).
  if (field.id === "name") return "fixName";
  return REQUIRED_TEXT_BY_TYPE[field.type] ?? "fixField";
}

function fixTextKey(field: Pick<FormField, "id" | "type">, code: unknown): FormFixTextKey | null {
  if (code === "required") return requiredTextKey(field);
  if (code === "emailInvalid") return "fixEmailFormat";
  if (code === "consentRequired") return "fixConsent";
  return null;
}

/** The «what to do» words of a field's error, or null for an error that keeps its present text. */
export function fieldFixText(field: Pick<FormField, "id" | "type">, code: unknown, label: string, texts: FormErrorTexts): string | null {
  const key = fixTextKey(field, code);
  // A function, so a label holding `$` is put in as written.
  return key === null ? null : texts[key].replace("{label}", () => label);
}
