import { DEFAULT_SHEET_DVH } from "./inspector-sheet";

/**
 * The editor frame's fixed sizes (plan 62 Phase 5, option B): one source for the stylesheets (`ui-kit/styles.ts`,
 * `admin-styles.ts`) and the components that measure or stack layers. The phone width (`PHONE_QUERY`,
 * "(max-width: 767px)") stays in `src/app/admin/editor-context.ts`.
 */

/** The inspector's width beside the preview, in CSS pixels. */
export const INSPECTOR_WIDTH = 380;
/** The inspector's width on a narrower screen (`COMPACT_QUERY`). */
export const INSPECTOR_WIDTH_COMPACT = 340;
/** A side sheet's width (status, settings, handover). */
export const SHEET_WIDTH = 560;
/** A wide side sheet's width («Ρυθμίσεις ιστότοπου», the section catalogue). */
export const SHEET_WIDTH_WIDE = 980;
/** «Ρυθμίσεις ιστότοπου» as a panel beside the preview (not modal): its width from `SETTINGS_PANEL_WIDE_FROM` up. */
export const SETTINGS_PANEL_WIDTH = 480;
/** The same panel between 1100 and 1279 px wide (V3-10): the preview keeps room beside it at 125-175 % Windows scaling. */
export const SETTINGS_PANEL_WIDTH_NARROW = 400;
/** The viewport width (px) from which the panel is `SETTINGS_PANEL_WIDTH` wide. */
const SETTINGS_PANEL_WIDE_FROM = 1280;
/** The viewport width (px) from which the settings sheet is a panel beside the preview at all. */
export const SETTINGS_PANEL_FROM = 1100;
/** The `<html>` property the panel's width is read from (`dialogs.tsx` draws the panel, `site-settings-sheet.tsx` the preview's margin). */
export const SETTINGS_PANEL_WIDTH_VAR = "--settings-panel-w";


/** The stylesheet rules that set `SETTINGS_PANEL_WIDTH_VAR`: one source for both widths and the width where they change. */
export const SETTINGS_PANEL_WIDTH_CSS = `:root { ${SETTINGS_PANEL_WIDTH_VAR}: ${SETTINGS_PANEL_WIDTH_NARROW}px; }
@media (min-width: ${SETTINGS_PANEL_WIDE_FROM}px) { :root { ${SETTINGS_PANEL_WIDTH_VAR}: ${SETTINGS_PANEL_WIDTH}px; } }`;
/**
 * From 1100 px wide the settings sheet is a panel beside the live preview (V3-10; it was 1280); narrower, the full modal
 * sheet. Also only from 561 px high: at 560 px or less the bars scroll away (`admin-styles.ts`), and a panel fixed under them
 * would cover them until the page scrolls, so a short screen gets the full modal sheet.
 */
export const SETTINGS_PANEL_QUERY = `(min-width: ${SETTINGS_PANEL_FROM}px) and (min-height: 561px)`;

/** Under 1200 px: the inspector narrows, the toolbar's device switch shows icons only. */
export const COMPACT_QUERY = "(max-width: 1199px)";
/** Under 900 px: the inspector becomes a bottom sheet over the preview. */
export const NARROW_QUERY = "(max-width: 899px)";

/**
 * The stacking order of the layers that are not dialogs (dialogs use the browser's top layer, above all of these):
 * the activity tray over the docked «Επόμενο που λείπει» bar (`missingDock`, which must stay reachable over the
 * inspector's bottom sheet), over that sheet, which is over a popover, which is over the settings panel (a non-modal
 * dialog, so not in the top layer), which is over the editor's bars (20). The «Αποθήκευση πριν την έξοδο…» sign is above
 * the tray and the bottom sheet.
 */
export const Z_LAYERS = { leavingSign: 60, tray: 55, missingDock: 52, inspectorSheet: 50, popover: 40, settingsPanel: 30 } as const;

/** The `<html>` property the handle or «Μεγέθυνση» sets to resize the inspector's bottom sheet (`inspector-frame.tsx`, UXF-15). */
export const SHEET_HEIGHT_VAR = "--editor-sheet-h";

/** How much of a narrow screen the inspector's bottom sheet takes (the preview stays visible above it): 62 dvh until the
 *  handle or «Μεγέθυνση» sets `SHEET_HEIGHT_VAR`; the docked bars above the sheet follow it. */
export const BOTTOM_SHEET_HEIGHT = `var(${SHEET_HEIGHT_VAR}, ${DEFAULT_SHEET_DVH}dvh)`;
