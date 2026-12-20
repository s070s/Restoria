import { PART_ICONS, type PartIcon } from "@/lib/parts/tokens";
import { safeHref } from "@/lib/safe-urls";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * «Τι σας απασχολεί» (RS-UI-S01): complaints in the patient's own words, each leading to the service page the Owner chose;
 * links only, no script. Pure decisions, kept out of the component so the field spec can import the limits without React.
 */

/** How many rows the section draws at most. */
export const CONCERNS_MAX = 10;
export const CONCERNS_DEFAULT_ICON: PartIcon = "lucide:activity";

/** One complaint as the section draws it: its words, its safe link and its icon. */
export interface ConcernEntry {
  text: string;
  /** A safe link (`safeHref`), or null: the row is then drawn without one. */
  href: string | null;
  icon: PartIcon;
}

/**
 * The complaints of an already-localized `props.items`: a row without words is left out, an unsafe link (`javascript:`…) is no
 * link, an icon outside the parts' list is the default one, and at most `CONCERNS_MAX` rows come out. Not a list is no rows.
 */
export function concernEntries(value: unknown): ConcernEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: ConcernEntry[] = [];
  for (const row of value) {
    const { text, href, icon } = (row ?? {}) as { text?: unknown; href?: unknown; icon?: unknown };
    const words = trimmedText(text);
    if (!words) continue;
    const knownIcon = PART_ICONS.find((candidate) => candidate === icon);
    entries.push({ text: words, href: safeHref(href) ?? null, icon: knownIcon ?? CONCERNS_DEFAULT_ICON });
    if (entries.length === CONCERNS_MAX) break;
  }
  return entries;
}
