import { PartsSection } from "@/components/parts/parts-section";
import { partsData, partsOrigins, partsTree } from "@/lib/parts/section-data";
import type { RegistryMap } from "./props";

/**
 * The building parts' section (plan 42 phase 2): «Σύνθεση», a tree of parts. The tree is made ready to draw and its
 * data gathered here, from the readers, so `PartsSection` only draws what it is given (the site and the preview
 * alike). One map per group (plan 34 §7.1), composed into `registry` by `../index.tsx`.
 */
export const PARTS_REGISTRY: RegistryMap = {
  parts: ({ props, locale, as, readers, section }) => {
    const tree = partsTree(props, readers, locale);
    const data = partsData(readers, locale, section);
    // The editor preview marks every part for the builder (plan 42 phase 4); the site draws no mark.
    const marked = readers.partMarks ? { ...data, origins: partsOrigins(props, tree) } : data;
    return <PartsSection tree={tree} as={as} data={marked} />;
  },
};
