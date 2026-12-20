"use client";

import { useEffect, useState } from "react";
import { useAnnouncer } from "@/app/admin/shell/frame-hooks";
import { folderUsedNotice, typedFolder, typedFolderLine, typedFolderNotice } from "../lib/dashboard-copy";

/**
 * A folder-name field typed by hand (UXF2-B12-K, B1-14), in every dialog that makes a site: the checks and the request
 * use the typed text made into a folder name (`typedFolder`, the same `greeklishSlug` the name's own folder comes from),
 * so «Bad Name!» becomes `bad-name` instead of being refused. Typing is never rewritten; leaving the field writes the
 * folder name back and says it once in the dialog's live region (the focus has left the field by then).
 */
export function useTypedFolder(draft: string, setDraft: (folder: string) => void) {
  const { announce } = useAnnouncer();
  // What leaving the field changed the draft into: said under the field until the next key.
  const [changedTo, setChangedTo] = useState<string | null>(null);
  const folder = typedFolder(draft);

  /** On blur: the field shows the folder name that will be used. `refused`: its error shows, so nothing is said. */
  const leave = (refused: boolean) => {
    if (!folder || folder === draft) return;
    const changed = typedFolderNotice(draft) !== null;
    setDraft(folder);
    setChangedTo(changed ? folder : null);
    if (changed && !refused) announce(folderUsedNotice(folder));
  };

  /** The line under the field (`typedFolderLine`). */
  const line = (refused: boolean) => typedFolderLine(draft, changedTo, refused);

  return { folder, leave, line };
}

/**
 * A soft line that appears while the Owner types (the «already exists» hint under a name, B1-15) is said once when it
 * appears: `aria-describedby` alone is read only when the field gets the focus.
 */
export function useSaidWhenShown(text: string | null) {
  const { announce } = useAnnouncer();
  useEffect(() => {
    if (text) announce(text);
  }, [text, announce]);
}
