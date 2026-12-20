"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { useEditor } from "./editor-context";
import { SiteStylePicker } from "./site-style-picker";
import { StyleEditor } from "./style-editor";

/**
 * The Στυλ tab (plan 34, DESIGN §4.1): colours and fonts, with the contrast check. Loaded with `next/dynamic`.
 * A removal goes through the frame's `commit` (its own undo step, «Αναίρεση» in the notice line), which takes
 * the whole document — hence `content`, not only its theme.
 */
export default function TabStyle({ content }: { content: Content }) {
  const { setContent, readOnly, announce, commit } = useEditor();
  const onTheme = useCallback((next: Content["theme"]) => setContent((c) => ({ ...c, theme: next })), [setContent]);
  // The document as it is when «Αφαίρεση» is pressed, so the callback below is made once and the memo'd
  // `StyleEditor` is not drawn again by every keystroke elsewhere in the sheet (EDITOR-PANELS-12).
  const latest = useRef(content);
  useLayoutEffect(() => {
    latest.current = content;
  });
  // The pressed «Αφαίρεση» is gone with its row, so focus goes to the notice's «Αναίρεση» (THEME-09).
  const onCommitTheme = useCallback(
    (next: Content["theme"], text: string) => commit({ ...latest.current, theme: next }, text, { focusUndo: true }),
    [commit],
  );
  // «Ύφος ιστότοπου» hands over the whole document: one step of its own, taken back by the notice's «Αναίρεση».
  const onApplyStyle = useCallback((next: Content, text: string) => commit(next, text, { focusUndo: true }), [commit]);
  return (
    <fieldset className="editor-lock" disabled={readOnly}>
      <p className="field-desc">{ui("Χρώματα και γραμματοσειρές του ιστότοπου, με αυτόματο έλεγχο ότι τα κείμενα διαβάζονται.")}</p>
      <SiteStylePicker content={content} disabled={readOnly} onApply={onApplyStyle} />
      <StyleEditor value={content.theme} onChange={onTheme} onCommit={onCommitTheme} onAnnounce={announce} />
    </fieldset>
  );
}
