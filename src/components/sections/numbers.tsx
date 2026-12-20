import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import type { NumberEntry } from "@/lib/numbers";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { numbersPreset, type NumbersInput } from "@/lib/parts/presets/numbers";

/** The preset's input, with the entries as `numberEntries` returns them. `as` is "h1" when this is a page's first section (plan 20/26 §11). */
type NumbersProps = Omit<NumbersInput, "entries"> & SiteMotion & { entries: NumberEntry[]; as: "h1" | "h2" };

/**
 * «Αριθμοί» (RS-UI-S04): three or four large figures, each with a one-line caption, as static text. The figures are the
 * Doctor's own. Nothing to show ⇒ nothing; the editor then shows its placeholder. Drawn from its preset tree (`numbersPreset`).
 */
export function Numbers({ as, components, section, ...input }: NumbersProps) {
  const t = useTranslations("numbers");
  return drawPreset(numbersPreset({ ...input, sourceHint: t("sourceHint") }), as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
