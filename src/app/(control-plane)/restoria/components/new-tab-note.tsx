import { ExternalLink } from "lucide-react";
import { ui } from "@/lib/ui-text";

/** What a screen reader hears after the link's own text (UXF2-B7-C): the page is not this one's next step but another tab. */
const NEW_TAB_NOTE = "(ανοίγει σε νέα καρτέλα)";

/** The same, as the visible hint of a menu item that opens a new tab (a menu item is no link, so it has no `NewTabNote`). */
export const NEW_TAB_HINT = "Ανοίγει σε νέα καρτέλα.";

/** The words are visually hidden by inline style: the dashboard and the dialogs have no `.visually-hidden` class of their own. */
const HIDDEN_STYLE = {
  position: "absolute",
  width: "1px",
  height: "1px",
  margin: "-1px",
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
} as const;

/** The arrow sits on the text's line, at the text's size. */
const ICON_STYLE = { marginInlineStart: "0.25em", verticalAlign: "-0.05em" } as const;

/**
 * The note every `target="_blank"` link carries after its text: the hidden words for a screen reader and a small
 * «opens elsewhere» arrow for everyone else. One component, so the new-tab links of the publish dialogs, the key list,
 * the guide and the client panels all say it the same way.
 */
export function NewTabNote() {
  return (
    <>
      <span style={HIDDEN_STYLE}>{` ${ui(NEW_TAB_NOTE)}`}</span>
      <ExternalLink aria-hidden="true" focusable="false" size="0.8em" style={ICON_STYLE} />
    </>
  );
}

/**
 * The `aria-label` of a new-tab link that has one: a label replaces the link's inner text, so the hidden words of
 * `NewTabNote` would be skipped; the label carries them instead (the link still draws `<NewTabNote />` for its arrow).
 */
export function withNewTabNote(label: string): string {
  return `${label} ${ui(NEW_TAB_NOTE)}`;
}
