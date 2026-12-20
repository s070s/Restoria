import { ui } from "@/lib/ui-text";

/**
 * The task bar's words that are built from a fact (UXF-13), kept apart from the bar's markup so each one is tested:
 * the «Τι λείπει» badge with its count, the announcement chip, undo's lifetime and the device button's target.
 */

/** The badge's words from 768 px: it says what it counts, not a bare number. */
export function missingBadgeWords(count: number): string {
  return ui("Τι λείπει: {count}", { count });
}

/** The badge's words on a phone, where the bar has no room for the long form. */
export function missingBadgeShortWords(count: number): string {
  return count === 1 ? ui("{count} λείπει", { count }) : ui("{count} λείπουν", { count });
}

/** The announcement chip: its state, and that pressing it goes on to set it up (it opens the settings sheet, it is no switch). */
export function announcementChipText(announcementOn: boolean): string {
  return ui(announcementOn ? "Ανακοίνωση: ενεργή · Ρύθμιση…" : "Ανακοίνωση: ανενεργή · Ρύθμιση…");
}

/** The word before the site-text pills, on the bar and in the toolbar row: «Κείμενα:» (one source for the screen and the width sums). */
export function textsSwitchWord(): string {
  return `${ui("Κείμενα")}:`;
}

/** The chip's short words while the announcement is on, under 1800 px (UXF2 V3-4): the state in words, since the dot alone is a colour only. */
export function announcementOnWords(): string {
  return ui("Ανακοίνωση ενεργή");
}

/** Said in undo's and redo's tooltip: the history is kept in the tab only (`undo-stack.ts`). */
export function undoLifetimeHint(): string {
  return ui("Η αναίρεση ισχύει μέχρι να κλείσει η καρτέλα.");
}

/** The phone's one device button names the device a press goes to (`deviceLabel`: the Greek name, e.g. «Κινητό»). */
export function deviceCycleName(deviceLabel: string): string {
  return ui("Προβολή: {device}", { device: ui(deviceLabel) });
}

/** Which device the preview shows now: said as the cycle button's tooltip tail and its description (the button's own name is the target). */
export function deviceNowText(deviceLabel: string): string {
  return ui("Τώρα: {device}", { device: ui(deviceLabel) });
}

/** The cycle button's tooltip: where a press goes, then what is shown now. */
export function deviceCycleTitle(targetLabel: string, currentLabel: string): string {
  return `${deviceCycleName(targetLabel)} · ${deviceNowText(currentLabel)}`;
}

/** Where a press on «Δημοσίευση» goes (V3-7): to «Τι λείπει» while rows are missing (they would stop the publish anyway), else to the publish itself. */
export function publishClickTarget(missingCount: number | null): "missing" | "publish" {
  return missingCount !== null && missingCount > 0 ? "missing" : "publish";
}

/** The publish button's description while it leads to «Τι λείπει» first. */
export function publishFirstWords(count: number): string {
  return count === 1 ? ui("Πρώτα: {count} στοιχείο λείπει.", { count }) : ui("Πρώτα: {count} στοιχεία λείπουν.", { count });
}

/**
 * The one line under the bar on a site's first open (V3-7): shown while rows are missing, some of them still the
 * example's (its sentence speaks of the sample: a blank site is not told it has one), and until it is dismissed.
 */
export function firstOpenLineShown(facts: { missingCount: number | null; sampleLeft: boolean; dismissed: boolean }): boolean {
  const { missingCount, sampleLeft, dismissed } = facts;
  return !dismissed && sampleLeft && missingCount !== null && missingCount > 0;
}

/** The first-open line's sentence; its button «Τι λείπει πριν τη δημοσίευση…» opens the list (UXF2-B8-D B8-25: the command's full name). */
export function firstOpenLineWords(): string {
  return ui("Ο ιστότοπος έχει ακόμη κείμενα και εικόνες του παραδείγματος. Ξεκινήστε από το «Τι λείπει πριν τη δημοσίευση».");
}

/** The browser-storage key that remembers the dismissal, one per site. */
export function firstOpenStorageKey(siteKey: string): string {
  return `restoria-admin:first-open-line:${siteKey}`;
}
