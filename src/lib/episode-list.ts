import { safeHref } from "@/lib/safe-urls";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure decisions behind the `episode-list` and `audiobook` sections (plan 71): a row is drawn only with a usable
 * link, an episode's date reads in the page's language. Kept out of the components so the field spec and the row
 * warnings need no React.
 */

/** A link as the component draws it: safe, and opening in a new tab when it leaves the site. */
export interface MediaLink {
  label: string;
  href: string;
  external: boolean;
}

export interface EpisodeEntry {
  title: string;
  description: string;
  /** The date as written on the page ("" when unset or not a date). */
  dateLabel: string;
  /** `YYYY-MM` or `YYYY-MM-DD` for the `datetime` attribute, "" without one. */
  dateValue: string;
  href: string;
  external: boolean;
}

const EXTERNAL_PATTERN = /^https?:\/\//i;
const DATE_PATTERN = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;
export const MISSING_LINK_PROBLEM = "Λείπει ο σύνδεσμος";
const MISSING_NAME_PROBLEM = "Λείπει το όνομα";

/** The host of an `http(s)` link without `www.`, the name of a button that has none. */
function linkHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * Platform buttons (`shows`, `links`) of an already-localized list: a row without a safe link is left out; one
 * without a label is named after its link's site. Another site opens in a new tab.
 */
export function mediaLinks(value: unknown): MediaLink[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): MediaLink[] => {
    const { label, href } = (row ?? {}) as { label?: unknown; href?: unknown };
    const safe = safeHref(href);
    if (!safe) return [];
    const external = EXTERNAL_PATTERN.test(safe);
    const name = trimmedText(label) || (external ? linkHost(safe) : "");
    return name ? [{ label: name, href: safe, external }] : [];
  });
}

/** A stored date ("2026-03" or "2026-03-14") in the page's language, or "" for anything else (an impossible month too). */
export function episodeDateLabel(date: string, locale: string): string {
  const found = DATE_PATTERN.exec(date);
  if (!found) return "";
  const [, year, month, day] = found;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day ?? "1")));
  const valid = parsed.getUTCMonth() === Number(month) - 1 && (day === undefined || parsed.getUTCDate() === Number(day));
  if (!valid) return "";
  const options: Intl.DateTimeFormatOptions = { timeZone: "UTC", year: "numeric", month: "long", ...(day === undefined ? {} : { day: "numeric" }) };
  return new Intl.DateTimeFormat(locale, options).format(parsed);
}

/** The episodes of an already-localized `props.episodes`: a row without a safe link is left out. */
export function episodeEntries(value: unknown, locale: string): EpisodeEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): EpisodeEntry[] => {
    const { title, description, date, href } = (row ?? {}) as { title?: unknown; description?: unknown; date?: unknown; href?: unknown };
    const safe = safeHref(href);
    if (!safe) return [];
    const dateText = trimmedText(date);
    const dateLabel = episodeDateLabel(dateText, locale);
    return [
      {
        title: trimmedText(title),
        description: trimmedText(description),
        dateLabel,
        dateValue: dateLabel ? dateText : "",
        href: safe,
        external: EXTERNAL_PATTERN.test(safe),
      },
    ];
  });
}

/**
 * Why the site leaves this row (an episode, a show or a store link) out, or null when it is drawn. A show or link
 * row (it has a `label`) with a site path and no name is left out too: only another site's name can stand in.
 */
export function rowLinkProblem(row: unknown): string | null {
  const { href, label } = (row ?? {}) as { href?: unknown; label?: unknown };
  const safe = safeHref(href);
  if (!safe) return MISSING_LINK_PROBLEM;
  const isNamedRow = typeof label === "string";
  if (isNamedRow && !trimmedText(label) && !EXTERNAL_PATTERN.test(safe)) return MISSING_NAME_PROBLEM;
  return null;
}
