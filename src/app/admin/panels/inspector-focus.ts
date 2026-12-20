/**
 * The inspector's heading takes the keyboard (plan 62 Phase 5): after «Ρυθμίσεις σελίδας», or when the chosen
 * section has no field to focus (a read-only site, a section without fields). The kit's heading is not in the tab
 * order, so it is made focusable by script first (`tabindex="-1"`: focus by script only, never by Tab).
 */
export function focusInspectorHeading(): void {
  const heading = document.querySelector<HTMLElement>('[data-editor-panel="inspector"] h2');
  if (!heading) return;
  if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
  heading.focus();
}
