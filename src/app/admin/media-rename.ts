import { renameMediaRefs } from "@/lib/media-refs";

/**
 * Renaming a photo (UXF-05) is two moves that must never be seen apart: the file on disk gets its new name, and every
 * reference to it in the document follows. The references are rewritten in the live document AND in every undo and
 * redo step, so Ctrl+Z never brings back a name the site no longer has, and the result is saved at once, so the saved
 * site never points at a file that is gone.
 */

/** What `renameMediaEverywhere` needs from the editor. */
interface MediaRenameSteps {
  /** Renames the file on disk: the failure's sentence, or `null` when it worked. */
  renameFile: (path: string, newPath: string) => Promise<string | null>;
  /** Moves every reference from `path` to `newPath` (see `rewriteMediaRefsInHistory`). */
  rewriteReferences: (path: string, newPath: string) => Promise<void>;
}

/** The file first, then the references (never when the file could not move). The failure's sentence, or `null`. */
export async function renameMediaEverywhere(path: string, newPath: string, steps: MediaRenameSteps): Promise<string | null> {
  const failure = await steps.renameFile(path, newPath);
  if (failure) return failure;
  await steps.rewriteReferences(path, newPath);
  return null;
}

/** The part of the editor's undo history the rename touches (`UndoHistory.rewriteAll`). */
interface RewritableHistory<T> {
  /** Applies `rewrite` to the live document and to every undo and redo step; the new live document, or `null` when it changed nothing. */
  rewriteAll: (rewrite: (doc: T) => T) => T | null;
}

/**
 * Moves every reference to `path` to `newPath` in the live document and in the whole undo history, then saves the
 * live document at once (`save`: the editor's save, which keeps retrying when it fails). A document that did not use the
 * file changes nothing and saves nothing.
 */
export async function rewriteMediaRefsInHistory<T>(
  history: RewritableHistory<T>,
  save: (doc: T) => Promise<boolean>,
  path: string,
  newPath: string,
): Promise<void> {
  const rewritten = history.rewriteAll((doc) => renameMediaRefs(doc, path, newPath));
  if (rewritten === null) return;
  await save(rewritten);
}
