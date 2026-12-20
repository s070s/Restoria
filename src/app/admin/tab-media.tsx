"use client";

import { useMemo, type ComponentProps } from "react";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { collectMediaRefs, findMediaUsage } from "@/lib/media-refs";
import { mediaFileName, renamedMediaPath, usedInSentence } from "@/lib/media-usage";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { useEditor } from "./editor-context";
import { MediaLibraryPanel, type MediaAction, type UploadFiles } from "./media-library";
import { renameMediaEverywhere } from "./media-rename";

/**
 * «Αναίρεση» covers the document, not the files, so it cannot bring a deleted photo back; the file itself is moved to
 * the site's `.history/media/<stamp>/` (`deleteSiteMedia`), and the done line offers «Επαναφορά», which moves it back
 * (`restoreSiteMedia`). The question says both (UXF2-B4-G, B4-28; UXF3-E, C2-09).
 */
export const DELETE_PHOTO_MESSAGE =
  "Να διαγραφεί η φωτογραφία «{name}»; Η «Αναίρεση» δεν τη φέρνει πίσω· αμέσως μετά μπορείτε να πατήσετε «Επαναφορά».";

type EditorDialogs = ReturnType<typeof useEditor>["dialogs"];
type TakenPaths = ComponentProps<typeof MediaLibraryPanel>["takenPaths"];

/** The «Μετονομασία φωτογραφίας» question: the typed new name, or `null` when it is cancelled. */
function tabMediaRenamePrompt(dialogs: EditorDialogs, path: string, takenPaths: TakenPaths) {
  const name = mediaFileName(path);
  return dialogs.prompt({
    title: "Μετονομασία φωτογραφίας",
    message: ui("Το νέο όνομα απλοποιείται αυτόματα. Οι σελίδες που χρησιμοποιούν τη φωτογραφία ακολουθούν το νέο όνομα."),
    label: "Νέο όνομα",
    initialValue: name.slice(0, name.lastIndexOf(".")),
    confirmLabel: "Μετονομασία",
    validate: (value) => {
      const renamed = renamedMediaPath(path, value, takenPaths);
      return renamed.ok ? null : renamed.message;
    },
  });
}

/**
 * The Πολυμέσα tab (plan 34, DESIGN §4.1/§4.6): the media library. Uploads and crops go straight to the site's
 * folder (`onUpload`); a rename and a delete (UXF-05) go through `onRename` / `onDelete` (the media route's PATCH and
 * DELETE, which answer with a sentence when they fail). A rename also moves every reference in the open document; a
 * delete of a photo the document uses is explained, never sent. Loaded with `next/dynamic`.
 */
export default function TabMedia({
  committed,
  takenPaths,
  onUpload,
  content,
  onRename,
  onDelete,
  onRestore,
}: {
  committed: MediaLibraryEntry[];
  takenPaths: ReadonlySet<string>;
  onUpload: UploadFiles;
  content: Content;
  /** Renames the file on disk: the failure's sentence, or `null` when it worked. */
  onRename: (path: string, newPath: string) => Promise<string | null>;
  /** Deletes the file: the failure's sentence, or `null` when it worked. */
  onDelete: (path: string) => Promise<string | null>;
  /** Brings a just-deleted file back: the failure's sentence, or `null` when it worked. */
  onRestore: (path: string) => Promise<string | null>;
}) {
  const { readOnly, dialogs, renameMediaReferences, saveNow } = useEditor();
  const usedPaths = useMemo(() => new Set(collectMediaRefs(content)), [content]);

  const renamePhoto: MediaAction = async (path) => {
    const typed = await tabMediaRenamePrompt(dialogs, path, takenPaths);
    if (typed === null) return null;
    const renamed = renamedMediaPath(path, typed, takenPaths);
    if (!renamed.ok) return { text: renamed.message, failed: true };
    const failure = await renameMediaEverywhere(path, renamed.newPath, { renameFile: onRename, rewriteReferences: renameMediaReferences });
    if (failure) return { text: failure, failed: true };
    return { text: ui("Η φωτογραφία μετονομάστηκε σε «{name}».", { name: mediaFileName(renamed.newPath) }), failed: false };
  };

  const deletePhoto: MediaAction = async (path) => {
    const name = mediaFileName(path);
    const places = findMediaUsage(content, path);
    if (places.length > 0) {
      // Said here, before anything is sent: the route refuses it too, with the same sentence.
      await dialogs.confirm({ title: "Η φωτογραφία χρησιμοποιείται", message: usedInSentence(places), confirmLabel: "Εντάξει", cancelLabel: null });
      return null;
    }
    const confirmed = await dialogs.confirm({
      title: "Διαγραφή φωτογραφίας",
      message: ui(DELETE_PHOTO_MESSAGE, { name }),
      confirmLabel: "Διαγραφή",
      destructive: true,
    });
    if (!confirmed) return null;
    // The server judges the delete against the saved site: a photo just taken off a page must be saved off it first.
    await saveNow();
    const failure = await onDelete(path);
    if (failure) return { text: failure, failed: true };
    const restore = async () => {
      const restoreFailure = await onRestore(path);
      if (restoreFailure) return { text: restoreFailure, failed: true };
      return { text: ui("Η φωτογραφία «{name}» επανήλθε.", { name }), failed: false, reveal: path };
    };
    return { text: ui("Η φωτογραφία «{name}» διαγράφηκε.", { name }), failed: false, undo: { label: "Επαναφορά", run: restore } };
  };

  // Not a locked fieldset: the search changes nothing, so only the upload, the crop, the rename and the delete lock.
  return (
    <MediaLibraryPanel
      committed={committed}
      takenPaths={takenPaths}
      onUpload={onUpload}
      readOnly={readOnly}
      usedPaths={usedPaths}
      onRename={renamePhoto}
      onDelete={deletePhoto}
    />
  );
}
