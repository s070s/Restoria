/**
 * «Βιβλιοθήκη…» → «Ενημέρωση όλων» (plan 42 phase 4, CP-PUBLISH-08): the sentences and small decisions of the plan the
 * dialog lists before it updates anything. Pure, so a node test pins them.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ui } from "@/lib/ui-text";
import type { BatchUpdatePlanEntry } from "./component-library";

/** The two requests of a row's «Ενημέρωση όλων»: the dry run, then the update. */
export type UpdateAllStep = "plan" | "update";

/** What the dialog says when the plan is empty. */
export const ALL_UP_TO_DATE = "Όλοι οι ιστότοποι έχουν ήδη την τελευταία έκδοση.";

/** A planned site component as the dialog lists it: the site's name, and a note when it is left for its own «Ενημέρωση». */
export function planLine(entry: BatchUpdatePlanEntry): string {
  const line = ui("{site}: έκδοση {from} → {to}.", { site: entry.displayName, from: entry.fromVersion, to: entry.toVersion });
  return entry.droppedCount > 0 ? `${line} ${ui("Θα μείνει για τη δική του «Ενημέρωση», γιατί κάποιες αλλαγές θέσεων θα αφαιρούνταν.")}` : line;
}

/** The sites the confirmation button names: the planned ones the batch would really update. */
export function updatableSlugs(plan: readonly BatchUpdatePlanEntry[]): string[] {
  return [...new Set(plan.filter((entry) => entry.droppedCount === 0).map((entry) => entry.slug))];
}

/** The newest version the plan brings its sites to, which the update sends back so a library saved since is noticed; null for no updatable site. */
export function planVersion(plan: readonly BatchUpdatePlanEntry[]): number | null {
  const versions = plan.filter((entry) => entry.droppedCount === 0).map((entry) => entry.toVersion);
  return versions.length > 0 ? Math.max(...versions) : null;
}

/** The line above the planned sites: they will change, or none of them does from here (all are left for their own «Ενημέρωση»). */
export function planHeading(plan: readonly BatchUpdatePlanEntry[]): string {
  return updatableSlugs(plan).length > 0 ? ui("Θα αλλάξουν αυτοί οι ιστότοποι:") : ui("Κανένας ιστότοπος δεν ενημερώνεται από εδώ:");
}

/** The confirmation button, naming how many sites it updates. */
export function updateButtonLabel(count: number): string {
  return count === 1 ? ui("Ενημέρωση 1 ιστότοπου") : ui("Ενημέρωση {count} ιστότοπων", { count });
}

/** The row's button while a step runs: the dry run «Έλεγχος…», the update «Ενημέρωση…», else «Ενημέρωση όλων». */
export function updateAllLabel(step: UpdateAllStep | null): string {
  if (step === "plan") return ui("Έλεγχος…");
  return step === "update" ? ui("Ενημέρωση…") : ui("Ενημέρωση όλων");
}
