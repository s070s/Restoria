import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import type { InsuranceStyle } from "@/lib/insurance-style";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { insurancePreset, type InsuranceFee } from "@/lib/parts/presets/insurance";
import type { SectionSizing } from "@/lib/section-size";
import { trimmedText } from "@/lib/trimmed-text";

export type { InsuranceFee };

/**
 * The rows of a section's already-localized `fees` prop: each row with a service name, its price as typed
 * (blank when missing). Not a list — unset, a string, an object — is no rows, so a malformed prop shows no
 * table instead of breaking the build.
 */
export function insuranceFees(value: unknown): InsuranceFee[] {
  if (!Array.isArray(value)) return [];
  const rows: InsuranceFee[] = [];
  for (const row of value) {
    const { service, price } = (row ?? {}) as { service?: unknown; price?: unknown };
    const name = trimmedText(service);
    if (!name) continue;
    rows.push({ service: name, price: trimmedText(price) });
  }
  return rows;
}

interface InsuranceProps extends SiteMotion {
  /** `readers.getPractice(locale).insurance` — derived by the section registry. */
  insurance: string[];
  kicker?: string;
  title?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** `chips` (default, the markup before plan 34), `checklist`, or `strip`: one slim row (RS-UI-S03). */
  style?: InsuranceStyle;
  /** 'strip' only: the row's button; drawn only with both. */
  linkLabel?: string;
  linkHref?: string;
  /** The list's «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
  /** The fees table under the insurers (`insuranceFees`); none, no table. */
  fees?: InsuranceFee[];
  /** The table's caption; empty falls back to the messages' «Τιμοκατάλογος». */
  feesTitle?: string;
  /** A short note under the table (e.g. «Οι τιμές περιλαμβάνουν ΦΠΑ.»); empty, none. */
  feesNote?: string;
}

/**
 * Accepted insurers/funds (plan 17 §3). Renders nothing when the practice
 * lists none — a private-only practice simply omits this section, rather
 * than the site inventing a claim the owner never confirmed. Registered in
 * the section registry as `insurance` (`src/components/sections/index.tsx`).
 *
 * Plan 34 adds an optional fees table under the insurers (a private practice may list prices and no insurer):
 * the section renders when it has insurers or fees. With fees and no insurer the heading is the fees title alone
 * (`insurancePreset`). Drawn from its preset tree (plan 42 phase 3); this component reads its messages once.
 */
export function Insurance({ insurance, kicker, title, as = "h2", style = "chips", linkLabel, linkHref, size = null, fees = [], feesTitle, feesNote, components, section }: InsuranceProps) {
  const t = useTranslations("insurance");
  const messages = { kicker: t("kicker"), title: t("title"), feesTitle: t("feesTitle"), service: t("service"), price: t("price") };
  const preset = insurancePreset({ names: insurance, kicker, title, style, linkLabel, linkHref, size, fees, feesTitle, feesNote, messages });
  return drawPreset(preset, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
