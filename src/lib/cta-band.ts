import { resolveKeyword } from "@/lib/keyword";

/** `props.layout` of the call band: today's centred band, or a photo with one large line and one button (RS-UI-V04). */
export const CTA_BAND_LAYOUTS = ["band", "photo"] as const;
export type CtaBandLayout = (typeof CTA_BAND_LAYOUTS)[number];

export function resolveCtaBandLayout(value: unknown): CtaBandLayout {
  return resolveKeyword(value, CTA_BAND_LAYOUTS, "band");
}
