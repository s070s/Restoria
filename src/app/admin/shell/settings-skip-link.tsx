"use client";

import { ui } from "@/lib/ui-text";
import { focusInspectorHeading } from "../panels/inspector-focus";
import { EDITOR_SETTINGS_ID } from "./shell-types";

/**
 * The second skip link, after «Μετάβαση στο περιεχόμενο»: «Μετάβαση στις ρυθμίσεις» (UXF2-B7-D). The settings are drawn
 * after the preview, so a keyboard user would tab through the whole page first. Drawn only while the settings (a
 * section's or the page's) are open, so Tab never stops on a link that goes nowhere. It names the settings panel;
 * the click puts the focus on their heading (the panel itself takes no focus).
 */
export function SettingsSkipLink({ open }: { open: boolean }) {
  if (!open) return null;
  return (
    <a
      className="editor-skip-link"
      href={`#${EDITOR_SETTINGS_ID}`}
      onClick={(event) => {
        event.preventDefault();
        focusInspectorHeading();
      }}
    >
      {ui("Μετάβαση στις ρυθμίσεις")}
    </a>
  );
}
