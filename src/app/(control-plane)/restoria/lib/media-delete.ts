import { findMediaUsage } from "@/lib/media-refs";
import { usedInSentence } from "@/lib/media-usage";

/**
 * The check in front of the media route's delete (UXF-05), pure so `npm test` runs it without a site
 * on disk. A file a page, a block or the settings still use is never deleted: the answer names those places, so the
 * Owner changes them first (the editor's list shows the same sentence before it even asks).
 */

type DeleteVerdict = { ok: true } | { ok: false; message: string };

/** `{ok: true}` when nothing in `content` holds `path`, else the sentence naming where it is used. */
export function guardMediaDelete(content: unknown, path: string): DeleteVerdict {
  const places = findMediaUsage(content, path);
  if (places.length === 0) return { ok: true };
  return { ok: false, message: usedInSentence(places) };
}
