/**
 * `src/generated/media-dimensions.json` is gitignored build output, so a
 * checkout where neither `postinstall` nor `prebuild` has run has no file for
 * `src/lib/media-dimensions.ts` to import. This ambient declaration gives
 * `tsc --noEmit` the shape anyway, so the CI gate's type-check never depends
 * on a generated artifact existing.
 *
 * When the file IS present — every normal checkout, since `npm ci` runs the
 * `postinstall` guard and every build rewrites it — TypeScript resolves the
 * real JSON and this declaration is simply unused. Both outcomes satisfy the
 * single `as MediaDimensionsMap` cast in media-dimensions.ts.
 *
 * No top-level import/export on purpose: that would make this a module and the
 * declaration would stop being ambient.
 */
declare module "@/generated/media-dimensions.json" {
  const dimensions: Record<string, { width: number; height: number }>;
  export default dimensions;
}
