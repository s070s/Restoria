import { ui } from "./ui-text";

/**
 * Where the operator is in the editor, as words (task 36-3, `plans/36-later-tasks/EDITOR-UI.md` §1): the line that
 * names the page being edited, and the name every surface gives one section — the outline row, the canvas
 * toolbar and the header all say «3. Κεντρική εικόνα — Καλώς ήρθατε». Pure: the editor shell supplies the names.
 */

/** The dashboard's name (DESIGN §4.7 «Οι ιστότοποί μου»): the task bar's ← goes back to it. */
export const DASHBOARD_CRUMB = "Οι ιστότοποί μου";

/** One section's name on every surface: its position on the page (from 1) and its outline label. */
export function sectionName(index: number, label: string): string {
  return `${index + 1}. ${label}`;
}

/** The line under «Ρυθμίσεις σελίδας» that names the page. */
export function pageSettingsSubject(page: string): string {
  return ui("Σελίδα «{page}»", { page });
}
