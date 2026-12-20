import type { ChipListVariant } from "@/components/shared/chip-list";
import { resolveKeyword } from "@/lib/keyword";

/**
 * Pure decisions behind the expertise «Εμφάνιση λίστας»: the chip styles the practice lists share, plus `portrait`
 * (RS-UI-S13), wrapped chips beside the doctor's portrait, each linking to the service page of the same name.
 */
export const EXPERTISE_STYLES = ["chips", "checklist", "portrait"] as const satisfies readonly (ChipListVariant | "portrait")[];
export type ExpertiseStyle = (typeof EXPERTISE_STYLES)[number];

export function resolveExpertiseStyle(value: unknown): ExpertiseStyle {
  return resolveKeyword(value, EXPERTISE_STYLES, "chips");
}

/** One topic as the portrait look draws it: its words and the page it opens, or null for none. */
export interface ExpertiseChip {
  name: string;
  href: string | null;
}

/** What two names are compared by: case, accents (tonos, dialytika) and spare spaces do not tell them apart. */
function topicKey(words: string): string {
  return words.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("el").replace(/\s+/g, " ").trim();
}

/** Each topic with the service page of the same name; of two pages with one name, the first wins. */
export function expertiseChips(names: readonly string[], pages: readonly { name: string; path: string }[]): ExpertiseChip[] {
  const pathOfKey = new Map<string, string>();
  for (const page of pages) {
    const key = topicKey(page.name);
    if (!pathOfKey.has(key)) pathOfKey.set(key, page.path);
  }
  return names.map((name) => ({ name, href: pathOfKey.get(topicKey(name)) ?? null }));
}
