/**
 * The words of the dashboard's «Τομείς» card (plan 66, D66-5): pure functions from the facts to Greek sentences
 * (`ui()` gives the English one). Imported by client components: types only from server modules.
 */
import { ui } from "@/lib/ui-text";
import type { DomainRecord, ExpiryState } from "./domain-rules";

export const DOMAINS_TITLE = "Τομείς";
export const CHECK_NOW_LABEL = "Έλεγχος τώρα";
export const CHANGE_LABEL = "Αλλαγή…";
export const EXPIRES_LABEL = "Λήξη";
export const AUTO_RENEW_LABEL = "Αυτόματη ανανέωση";
export const NO_DATE_SENTENCE = "Γράψτε την ημερομηνία λήξης (πατήστε «Αλλαγή…»).";
const NOT_CHECKED_SENTENCE = "δεν ελέγχθηκε";
export const CHECKING_SENTENCE = "Γίνεται έλεγχος…";
export const CHECKED_SENTENCE = "Ο έλεγχος τελείωσε.";

export type AutoRenewChoice = "yes" | "no" | "unknown";

export const AUTO_RENEW_CHOICES: readonly { value: AutoRenewChoice; label: string }[] = [
  { value: "yes", label: "Ναι" },
  { value: "no", label: "Όχι" },
  { value: "unknown", label: "Άγνωστο" },
];

export function autoRenewChoiceOf(value: boolean | null): AutoRenewChoice {
  if (value === null) return "unknown";
  return value ? "yes" : "no";
}

export function autoRenewValueOf(choice: AutoRenewChoice): boolean | null {
  if (choice === "unknown") return null;
  return choice === "yes";
}

/** «Ναι» / «Όχι» / «Άγνωστο». */
export function autoRenewText(value: boolean | null): string {
  const choice = autoRenewChoiceOf(value);
  return ui(AUTO_RENEW_CHOICES.find((item) => item.value === choice)?.label ?? "Άγνωστο");
}

/** How many days are left, or that the domain has expired. */
export function daysSentence(days: number): string {
  if (days < 0) return ui("Έχει λήξει πριν από {days} ημέρες", { days: -days });
  if (days === 0) return ui("Λήγει σήμερα");
  if (days === 1) return ui("Απομένει 1 ημέρα");
  return ui("Απομένουν {days} ημέρες", { days });
}

/** The state's badge text; `ok` and `unknown` have none. */
export function stateBadge(state: ExpiryState, days: number | null): string | null {
  if (state === "danger") return ui(days !== null && days < 0 ? "Έχει λήξει" : "Επείγον");
  if (state === "warning") return ui("Προσοχή");
  if (state === "notice") return ui("Σύντομα");
  return null;
}

/** The source line of a row (typed by hand, or the automatic check), plus "δεν ελέγχθηκε" after a failed try; a domain with no date has none. */
export function sourceLine(record: DomainRecord | null, lastCheckFailed: boolean): string | null {
  if (!record || record.expires === null) return null;
  const source = ui(record.source === "manual" ? "Την γράψατε εσείς" : "Αυτόματος έλεγχος");
  return lastCheckFailed ? `${source} · ${ui(NOT_CHECKED_SENTENCE)}` : source;
}
