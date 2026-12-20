import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { stepsPreset, type StepsInput } from "@/lib/parts/presets/steps";
import type { SectionSizing } from "@/lib/section-size";
import type { StepEntry, StepsLayout } from "@/lib/steps";
import type { SectionTone } from "@/lib/tone";

interface StepsProps extends SiteMotion, Pick<StepsInput, "photo" | "primaryLabel" | "primaryHref" | "secondaryLabel" | "secondaryHref"> {
  /** `stepEntries(props.items)`. */
  steps: StepEntry[];
  /** `bringEntries(props.bring)`: the «Φέρτε μαζί σας» lines. */
  bring: string[];
  layout: StepsLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  bringTitle?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as: "h1" | "h2";
  /** The steps' «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
}

/**
 * The steps of a visit («Η πρώτη σας επίσκεψη», plan 34, DESIGN §5.3): a numbered `<ol>` side by side, as a
 * vertical timeline, as cards or under large numerals (with a photo and two buttons), then an optional «Φέρτε μαζί σας»
 * checklist. No steps and nothing to bring ⇒ nothing at all; the editor then shows its placeholder card. Drawn from its preset tree (plan 42 phase 3,
 * `stepsPreset`); this component reads its messages once.
 */
export function Steps({ size = null, components, section, ...props }: StepsProps) {
  const t = useTranslations("steps");
  const messages = { kicker: t("kicker"), title: t("title"), bringTitle: t("bringTitle") };
  return drawPreset(stepsPreset({ ...props, size, messages }), props.as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
