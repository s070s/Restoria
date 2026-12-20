/**
 * Refuses, at upload, a photo the site build cannot read (AUD-03-d-001). `scripts/optimize-media.mjs` stops the whole
 * build on any unreadable JPEG or PNG in `content/media`, so a cut-off file kept here would fail the next publish.
 */
import { basename } from "node:path";
import sharp from "sharp";
import { isOptimizableRaster } from "@/lib/media-optimize";
import { ui } from "@/lib/ui-text";
import { base64FromDataUrl } from "@/worker/staged-media";
import { SiteError } from "./site-error";

/** The width of the throw-away copy: small, but making it forces `sharp` to read the whole picture, not only the header. */
const CHECK_WIDTH = 64;

/** Whether `sharp` reads the whole picture, with the options `encodeVariants` opens a source with (default `failOn`). */
async function decodesCompletely(bytes: Buffer): Promise<boolean> {
  try {
    await sharp(bytes).resize({ width: CHECK_WIDTH, withoutEnlargement: true }).toBuffer();
    return true;
  } catch {
    return false;
  }
}

/** Throws `invalid_media` (400) naming the first JPEG or PNG in `files` that does not decode; other types are not decoded. */
export async function assertPhotosDecode(files: readonly { path: string; dataUrl: string }[]): Promise<void> {
  for (const file of files) {
    if (!isOptimizableRaster(file.path)) continue;
    const bytes = Buffer.from(base64FromDataUrl(file.dataUrl), "base64");
    if (await decodesCompletely(bytes)) continue;
    throw new SiteError(
      "invalid_media",
      400,
      ui("Η εικόνα «{name}» δεν διαβάζεται ολόκληρη: το αρχείο είναι κομμένο ή χαλασμένο. Ανεβάστε ξανά το αρχικό αρχείο.", {
        name: basename(file.path),
      }),
    );
  }
}
