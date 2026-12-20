/**
 * The build's own record of every image's intrinsic pixel size:
 * `src/generated/media-dimensions.json`, written by
 * `scripts/optimize-media.mjs` while it is already decoding every raster
 * (`prebuild`), and created as `{}` by
 * `scripts/ensure-generated-media-dimensions.mjs` (`postinstall`/`pretest`) on
 * a checkout that has not built yet.
 *
 * This is BUILD OUTPUT, not content: `content/media/_index.json` remains the
 * operator's authored metadata (alt text, usage, hand-corrected sizes) and
 * nothing here is ever written into `content/`. Keeping the import in one
 * five-line module means exactly one place knows the generated file's path,
 * carries the cast that reconciles "real file present" with the ambient
 * declaration in `src/types/generated-media-dimensions.d.ts`, and knows that
 * `{}` is a legitimate value (a site with no media, or a clone that has not
 * built).
 *
 * The alias specifier is deliberate: only a non-relative module name can be
 * matched by that ambient declaration, which is what lets `tsc --noEmit` pass
 * on a tree where the generated file does not exist yet.
 *
 * `src/lib/readers.ts` imports this, so it rides into the `/admin` preview
 * bundle too — the preview renders the same components and needs the same
 * widths to build the same `srcset`s (~10 KB for 145 entries).
 */
import generated from "@/generated/media-dimensions.json";
import type { MediaDimensionsMap } from "@/lib/media-optimize";

export const generatedMediaDimensions = generated as MediaDimensionsMap;
