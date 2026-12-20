import { resolveKeyword } from "@/lib/keyword";

/** `site.footer.layout`: today's columns, or «Μεγάλο όνομα» with the office's name large at the bottom (RS-UI-V07). */
export const FOOTER_LAYOUTS = ["columns", "wordmark"] as const;
export type FooterLayout = (typeof FOOTER_LAYOUTS)[number];

export function resolveFooterLayout(value: unknown): FooterLayout {
  return resolveKeyword(value, FOOTER_LAYOUTS, "columns");
}
