import type { ListDisplay } from "../parts/tokens";
import { LIST_DISPLAYS } from "../parts/tokens";
import type { ChoiceOption } from "../field-spec";

/**
 * The «Εμφάνιση» choice of a «Λίστα» part (plan 42 phase 2, D4 b), for the «Σύνθεση» side panel: one short label per
 * display, in `LIST_DISPLAYS` order, and the hint that says what each one does and needs. The editor shows them
 * through `ui()`; their English is in `src/lib/ui-text/en/field-specs.ts`.
 */
const LIST_DISPLAY_LABELS: Record<ListDisplay, string> = {
  grid: "Πλέγμα",
  stack: "Στήλη",
  carousel: "Καρουζέλ",
  accordion: "Ακορντεόν",
  gallery: "Συλλογή",
  tabs: "Καρτέλες",
};

export const LIST_DISPLAY_CHOICES: readonly ChoiceOption[] = LIST_DISPLAYS.map((value) => ({ value, label: LIST_DISPLAY_LABELS[value] }));

export const LIST_DISPLAY_HINT =
  "Πώς δείχνει η λίστα τα στοιχεία της. Καρουζέλ: ένα έως τρία τη φορά, με βέλη και παύση. Ακορντεόν και Καρτέλες: κάθε στοιχείο κάτω από τον τίτλο του, που είναι το πρώτο κείμενο του στοιχείου. Συλλογή: φωτογραφίες που ανοίγουν σε πλήρη οθόνη.";
