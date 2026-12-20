import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import type { ConcernEntry } from "@/lib/concerns";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { concernsPreset, type ConcernsInput } from "@/lib/parts/presets/concerns";
import type { SectionTone } from "@/lib/tone";

/** The preset's input, with the entries as `concernEntries` returns them. `as` is "h1" when this is a page's first section (plan 20/26 §11). */
type ConcernsProps = Omit<ConcernsInput, "entries" | "tone"> & SiteMotion & { entries: ConcernEntry[]; tone: SectionTone };

/**
 * «Τι σας απασχολεί» (RS-UI-S01): complaints in the patient's own words, each leading to the service page the Owner chose.
 * Links only, no script. Nothing to show ⇒ nothing; the editor then shows its placeholder. Drawn from its preset tree
 * (`concernsPreset`).
 */
export function Concerns({ components, section, ...props }: ConcernsProps) {
  return drawPreset(concernsPreset(props), props.as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
