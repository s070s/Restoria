import type { ChipListVariant } from "@/components/shared/chip-list";
import { resolveKeyword } from "@/lib/keyword";

/**
 * The insurance «Εμφάνιση λίστας»: the chip styles both lists share, plus `strip` (RS-UI-S03), one slim row. Anything else is
 * chips.
 */
export const INSURANCE_STYLES = ["chips", "checklist", "strip"] as const;
export type InsuranceStyle = (typeof INSURANCE_STYLES)[number];

export function resolveInsuranceStyle(value: unknown): InsuranceStyle {
  return resolveKeyword(value, INSURANCE_STYLES, "chips");
}

/** Whether the names are drawn by the shared chip list (every style but the strip). */
export function isChipStyle(style: InsuranceStyle): style is ChipListVariant {
  return style !== "strip";
}
