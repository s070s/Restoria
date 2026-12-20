import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import type { ExpertiseStyle } from "@/lib/expertise-links";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { expertisePreset, type ExpertiseInput } from "@/lib/parts/presets/expertise";
import type { SectionSizing } from "@/lib/section-size";

interface ExpertiseProps extends SiteMotion, Pick<ExpertiseInput, "chips" | "intro" | "portrait" | "doctorName" | "specialty"> {
  /** `readers.getPractice(locale).expertise` — derived by the section registry. */
  expertise: string[];
  kicker?: string;
  title?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** `chips` (default, the markup before plan 34), `checklist` or `portrait` (RS-UI-S13: the only one that reads the five props above). */
  style?: ExpertiseStyle;
  /** The list's «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
}

/**
 * Short expertise/focus-area chips (plan 17 §3's 2026-07-25 delta), distinct
 * from the fuller `services` list. Renders nothing when the practice lists
 * none. Registered in the section registry as `expertise`
 * (`src/components/sections/index.tsx`). Drawn from its preset tree (plan 42
 * phase 3, `expertisePreset`); this component reads its messages once.
 */
export function Expertise({ expertise, kicker, title, as = "h2", style = "chips", size = null, components, section, ...portraitProps }: ExpertiseProps) {
  const t = useTranslations("expertise");
  const messages = { kicker: t("kicker"), title: t("title") };
  const preset = expertisePreset({ ...portraitProps, names: expertise, kicker, title, style, size, messages });
  return drawPreset(preset, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
