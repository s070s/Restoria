import { resolveKeyword } from "./keyword";

/**
 * A section's «Μέγεθος» (plan 42): how big its cards, icons, texts and gaps are, with an optional value of its own
 * for phones. Pure and free of React, so the schema, the field specs and plain unit tests can import it.
 *
 * The sizes act through ONE mechanism: the sized part of a section carries `data-section-size` (and, when the phone
 * differs, `data-section-size-phone`), and `globals.css` re-sets Tailwind's spacing unit and text steps inside it, so
 * every `p-7`, `gap-6`, `size-14` and `text-2xl` there grows or shrinks together. «Κανονικό» on both is no attribute
 * at all: a section that never set a size keeps today's markup byte for byte.
 */

/** The sizes, smallest first; "normal" is today's look. */
export const SECTION_SIZES = ["small", "normal", "large"] as const;
export type SectionSize = (typeof SECTION_SIZES)[number];

/** The phone value: one of the sizes, or "same" = whatever `size` is. */
export const PHONE_SIZES = ["same", ...SECTION_SIZES] as const;
export type PhoneSize = (typeof PHONE_SIZES)[number];

export const SIZE_DEFAULT: SectionSize = "normal";
export const PHONE_SIZE_DEFAULT: PhoneSize = "same";

/** The prop names, in one place for the registry, the schema check and the field specs. */
export const SIZE_PROP = "size";
export const SIZE_PHONE_PROP = "sizePhone";

/** A section's two size props, resolved: the size from a tablet up, and the size on a phone. */
export interface SectionSizing {
  size: SectionSize;
  phone: SectionSize;
}

/**
 * The stored `size` and `sizePhone` props, resolved; anything unknown counts as unset. `null` when both come out
 * "normal": nothing changes, so the section renders its markup exactly as before.
 */
export function resolveSectionSizing(size: unknown, sizePhone: unknown): SectionSizing | null {
  const desktop = resolveKeyword(size, SECTION_SIZES, SIZE_DEFAULT);
  const phoneChoice = resolveKeyword(sizePhone, PHONE_SIZES, PHONE_SIZE_DEFAULT);
  const phone = phoneChoice === "same" ? desktop : phoneChoice;
  if (desktop === "normal" && phone === "normal") return null;
  return { size: desktop, phone };
}

/**
 * The attributes the sized part of a section carries (`globals.css` reads them): always the size, and the phone
 * size only when it differs. No sizing, no attributes.
 */
export function sizeAttributes(sizing: SectionSizing | null | undefined): Record<string, string> {
  if (!sizing) return {};
  const attributes: Record<string, string> = { "data-section-size": sizing.size };
  if (sizing.phone !== sizing.size) attributes["data-section-size-phone"] = sizing.phone;
  return attributes;
}

/**
 * Why a stored `size` / `sizePhone` is refused, or null when it is fine (absent is fine: today's look). The schema
 * runs it on every section's props, so a typo is reported instead of being silently read as «Κανονικό».
 */
export function sizePropProblem(props: Record<string, unknown>): { prop: string; message: string } | null {
  const size = props[SIZE_PROP];
  if (size !== undefined && !(SECTION_SIZES as readonly unknown[]).includes(size)) {
    return { prop: SIZE_PROP, message: `size must be one of ${SECTION_SIZES.join(", ")}` };
  }
  const sizePhone = props[SIZE_PHONE_PROP];
  if (sizePhone !== undefined && !(PHONE_SIZES as readonly unknown[]).includes(sizePhone)) {
    return { prop: SIZE_PHONE_PROP, message: `sizePhone must be one of ${PHONE_SIZES.join(", ")}` };
  }
  return null;
}
