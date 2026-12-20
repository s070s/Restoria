import { uiLanguage } from "@/lib/ui-text";
import type { SpecialtyChoice } from "../lib/specialties";

/** The doctor's specialty title in the interface language (the choices carry both Greek and English). */
export function specialtyLabel(specialty: SpecialtyChoice): string {
  return uiLanguage() === "en" ? specialty.en : specialty.el;
}
