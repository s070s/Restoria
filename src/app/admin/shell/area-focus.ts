import { areaOfFocus, BAR_AREA_SELECTOR, EDITOR_AREA_COUNT, nextEditorArea, PREVIEW_AREA_SELECTOR, SETTINGS_AREA_SELECTOR, type EditorArea, type FocusTarget } from "@/lib/editor-shortcuts";
import { focusInspectorHeading } from "../panels/inspector-focus";

/** What the bar's first stop is: the first control that takes Tab (the ← back button on a site, else the first field). */
const BAR_FIRST_CONTROL = `${BAR_AREA_SELECTOR} button:not(:disabled), ${BAR_AREA_SELECTOR} a[href], ${BAR_AREA_SELECTOR} input:not(:disabled)`;

/**
 * Puts the focus into an area. The preview is its frame, so the preview's own keys (arrows, Esc) work at once.
 * `true` when the focus landed there: an area that cannot take it (the frame not there yet, the settings hidden) is
 * passed over by the caller.
 */
function focusArea(area: EditorArea): boolean {
  if (area === "settings") focusInspectorHeading();
  else if (area === "preview") document.querySelector<HTMLIFrameElement>(`${PREVIEW_AREA_SELECTOR} iframe`)?.focus();
  else document.querySelector<HTMLElement>(BAR_FIRST_CONTROL)?.focus();
  return areaOfFocus(document.activeElement as FocusTarget | null) === area && document.activeElement !== document.body;
}

/** F6 (`step` 1) / Shift+F6 (`step` -1): moves the focus to the next area of the editor (UXF2-B7-D). `true` when it acted. */
export function moveToNextArea(step: 1 | -1): boolean {
  if (typeof document === "undefined") return false;
  const settingsOpen = document.querySelector(SETTINGS_AREA_SELECTOR) !== null;
  let area = areaOfFocus(document.activeElement as FocusTarget | null);
  for (let tries = 0; tries < EDITOR_AREA_COUNT; tries += 1) {
    area = nextEditorArea(area, step, settingsOpen);
    if (focusArea(area)) return true;
  }
  return true;
}
