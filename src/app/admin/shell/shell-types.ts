import type { Content } from "@/lib/schema";
import type { SelectTarget } from "../editor-context";

/** The preview region the skip link «Μετάβαση στο περιεχόμενο» jumps to; where the keyboard goes when a button that had it unmounts. */
export const EDITOR_CONTENT_ID = "editor-content";
/** The settings panel the second skip link «Μετάβαση στις ρυθμίσεις» names (its click puts the focus on their heading). */
export const EDITOR_SETTINGS_ID = "editor-settings";

/** One notice line under the bar (DESIGN §4.6): replaced by the next action, hidden once the document moves on. */
export interface Notice {
  kind: "info" | "ok" | "warn";
  text: string;
  action?: { label: string; run: () => void };
  /** A second button after `action` (the version bar's «Πίσω στην τρέχουσα»). */
  secondAction?: { label: string; run: () => void };
  /** Set while the notice is the bar of a version only looked at: its ISO date. The status area says «Προβολή έκδοσης» then. */
  previewedVersion?: string;
  /** The document the notice is about; a later edit (or an undo) hides it. */
  doc: Content;
}

/** The editor frame's one open dialog, or none. */
export type OpenDialog =
  | { kind: "history" }
  | { kind: "insert"; at: number }
  | { kind: "shortcuts" }
  | { kind: "guide" }
  | { kind: "json" }
  | { kind: "variation" }
  /** The command search (Ctrl K). */
  | { kind: "palette" }
  | null;

/** The selected section, with the nonce that makes a re-selection of the same one a new selection. */
export interface Selection extends SelectTarget {
  nonce: number;
}
