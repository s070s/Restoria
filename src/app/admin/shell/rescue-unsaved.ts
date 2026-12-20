import { writeRecoveryCopy, type RecoveryStorage } from "@/lib/recovery-copy";
import type { PersistenceController } from "../use-persistence";

/** The part of the save controller the rescue uses. */
type RescueController<T extends object> = Pick<PersistenceController<T>, "setDoc" | "flush" | "savedRevision" | "isPreviewing">;

interface RescueOptions<T extends object> {
  readOnly: boolean;
  /** The working document differs from the last saved one. */
  dirty: boolean;
  /** The document the frame was showing when it broke. */
  content: T;
  controller: RescueController<T>;
  storage: RecoveryStorage | null;
  key: string;
  now: Date;
}

/**
 * Keeps the working document in this browser's recovery copy at once (AUD-17-b-004). `false` for a read-only site, a
 * clean document, a version only being previewed (its copy would replace the newer saved site on restore), or when
 * the storage refused the copy.
 */
export function keepUnsavedCopy<T extends object>({
  readOnly,
  dirty,
  content,
  controller,
  storage,
  key,
  now,
}: RescueOptions<T>): boolean {
  if (readOnly || !dirty || controller.isPreviewing()) return false;
  return writeRecoveryCopy(storage, key, content, now, controller.savedRevision());
}

/**
 * The frame broke while drawing (`FrameErrorBoundary`, audit EDITOR-SHELL-03): the edit typed in the last two seconds
 * is not saved yet. It is kept in this browser first (a save may fail too), then handed to the save controller and
 * sent at once. The controller learns the document in an effect that runs after the commit that broke, so it is told
 * here instead of trusting that it already knows. A successful save removes the copy again (`useSaveProblems`).
 */
export async function rescueUnsavedEdit<T extends object>({ readOnly, dirty, content, controller, storage, key, now }: RescueOptions<T>): Promise<void> {
  if (readOnly || !dirty) return;
  controller.setDoc(content);
  // A version only being previewed is not an edit: its copy would replace the newer saved site on restore.
  if (controller.isPreviewing()) return;
  writeRecoveryCopy(storage, key, content, now, controller.savedRevision());
  await controller.flush();
}
