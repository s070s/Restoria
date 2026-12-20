import { builtReaders } from "@/lib/content";

/**
 * Contact and practice readers of the built site, bound from `content.ts`'s
 * single parse (`src/lib/readers.ts` holds the bodies). `getPracticeSeo()`
 * narrows to the doctor branch only when called.
 */
export const getContactFacts = builtReaders.getContactFacts;
export const getPracticeSeo = builtReaders.getPracticeSeo;

/** Content-free helpers (`src/lib/shop-pure.ts`), re-exported for existing callers. */
export {
  phoneDisplay,
} from "@/lib/shop-pure";
