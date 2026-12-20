import { mapHeightClass, type MapHeight } from "@/lib/media-layouts";
import { safeEmbedSrc } from "@/lib/safe-urls";
import { MAP_EMBED_SECTION_CLASS, type PresetTree } from "../recipes";
import type { Part } from "../schema";

/*
 * `map-embed` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): one map part in the section's box, drawn by
 * the part renderer byte for byte like the section's old markup (`parts-equivalence-wave-c.test.ts` proves it).
 */

/** What the section reads: its props and the site's own map. */
interface MapEmbedInput {
  /** The section's pasted Google embed address; only an allow-listed one counts (`safeEmbedSrc`), else the site's map. */
  embedUrl?: string;
  /** The site's map from its facts (`partsData`'s `siteMapUrl`), or null without any. */
  siteMapUrl: string | null;
  /** true keeps the click-to-load card; false (the default since plan 41) loads the map by itself, on demand. */
  requireConsent: boolean;
  height: MapHeight;
  /** The shown address, printed in the on-demand box until the map arrives. */
  address?: string;
  /** RS-UI-C01 «Εύκολη χρήση»: the larger click-to-load card. */
  easy?: boolean;
}

/** The section as a part tree, or null with no map to show (the section then draws nothing, as today). */
export function mapEmbedPreset({ embedUrl, siteMapUrl, requireConsent, height, address, easy }: MapEmbedInput): PresetTree | null {
  const ownMap = safeEmbedSrc(embedUrl);
  if (!ownMap && !siteMapUrl) return null;
  const map: Part = { id: "map-embed-map", kind: "map", props: ownMap ? { embedUrl: ownMap } : {} };
  return {
    tree: { id: "map-embed", kind: "box", children: [map] },
    recipes: {
      "map-embed": MAP_EMBED_SECTION_CLASS,
      "map-embed-map": { className: "", map: { heightClass: mapHeightClass(height), onDemand: !requireConsent, ...(address ? { address } : {}), ...(easy ? { easy: true as const } : {}) } },
    },
  };
}
