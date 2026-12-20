import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { LogoStripEntry, LogoStripLayout } from "@/lib/logo-strip";
import type { PartsData } from "@/lib/parts/parts-data";
import { logoStripPreset } from "@/lib/parts/presets/logo-strip";
import type { SectionTone } from "@/lib/tone";

interface LogoStripProps {
  entries: LogoStripEntry[];
  layout: LogoStripLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as: "h1" | "h2";
  /** `partsData(readers, locale)`: the logos' URLs and sizes come from its `mediaUrl` and `mediaDimensions`. */
  data: PartsData;
}

/**
 * Affiliations and memberships (plan 34, DESIGN §5.3): the logos of the societies, hospitals or insurers the
 * practice belongs to, each optionally linked to that body's site. A logo's alternative text is its name; a row
 * without a logo shows the name. No marquee. Nothing to show ⇒ nothing; the editor then shows its placeholder.
 * Drawn from its preset tree (plan 42 phase 3, `logoStripPreset`); this component reads its messages once.
 */
export function LogoStrip({ entries, layout, tone, kicker, title, as, data }: LogoStripProps) {
  const t = useTranslations("logoStrip");
  const messages = { kicker: t("kicker"), title: t("title") };
  return drawPreset(logoStripPreset({ entries, layout, tone, kicker, title, messages }), as, data);
}
