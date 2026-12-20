/**
 * The rating's per-platform figures (plan 36, «Ανάγνωση αριθμών»): what the local
 * editor's read-out answers, how its findings become the document's rating, and the reviews strip's note that
 * quotes each platform's count. Pure and type-only on the schema, so the editor and the site both import it
 * without pulling zod in.
 *
 * The read-out itself (the page fetch, the browser) lives in the control plane
 * (`src/app/(control-plane)/restoria/lib/rating-scan.ts`), which client builds never contain.
 */
import type { Content, RatingSourceFigures, RatingSources } from "@/lib/schema";

type RatingSourceKey = keyof RatingSources;

/** The platforms in the order the dialog lists them and the combined figure adds them. */
export const RATING_SOURCE_KEYS: readonly RatingSourceKey[] = ["doctorAnytime", "google"];

/** Each platform's name as the editor prints it. */
export const RATING_SOURCE_NAMES: Readonly<Record<RatingSourceKey, string>> = {
  doctorAnytime: "DoctorAnytime",
  google: "Google",
};

/**
 * One platform's answer from the read-out: its figures, or one Greek sentence saying why there are none, with the
 * command for the technician when the sentence asks the Owner to ask for one (UXF-18, UXF2-B8-B).
 */
export type RatingSourceScan = { ok: true; figures: RatingSourceFigures } | { ok: false; message: string; technician?: string };

/** The read-out's whole answer (`POST <base>/api/rating-scan`). */
export type RatingScanResult = Record<RatingSourceKey, RatingSourceScan>;

type Rating = NonNullable<Content["rating"]>;

/** `value` rounded to `decimals` places (an average is stored to one place, a platform's own to two). */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * `value` rounded DOWN to one place, so a shown score never overstates (operator 2026-10-04: 9.9/10 = 4.95 → 4.9).
 * The small epsilon keeps an exact 4.8 that floats store as 4.7999… at 4.8.
 */
function floorToOnePlace(value: number): number {
  return Math.floor(value * 10 + 1e-9) / 10;
}

/**
 * The combined figure of every platform present: the counts added up, the average weighted by each count and
 * rounded down to one place. `null` when no platform has figures.
 */
export function combineSources(sources: RatingSources | undefined): RatingSourceFigures | null {
  const present = RATING_SOURCE_KEYS.flatMap((key) => (sources?.[key] ? [sources[key]] : []));
  if (present.length === 0) return null;
  const count = present.reduce((sum, figures) => sum + figures.count, 0);
  if (count === 0) return { count: 0, average: 0 };
  const weighted = present.reduce((sum, figures) => sum + figures.average * figures.count, 0);
  return { count, average: floorToOnePlace(weighted / count) };
}

/** The figures the read-out found, by platform; a platform it could not read is left out. */
export function foundFigures(result: RatingScanResult): Partial<Record<RatingSourceKey, RatingSourceFigures>> {
  const found: Partial<Record<RatingSourceKey, RatingSourceFigures>> = {};
  for (const key of RATING_SOURCE_KEYS) {
    const scan = result[key];
    if (scan.ok) found[key] = scan.figures;
  }
  return found;
}

/**
 * The rating after «Εφαρμογή»: each platform found replaces its own figures (a platform not read keeps what
 * it had), the combined `count`/`average` are recomputed from them, and `asOf` becomes `today` — the figure
 * and its date change in one write, as `schema.ts` asks. `null` when nothing was found.
 */
export function applyFoundFigures(
  rating: Rating,
  found: Partial<Record<RatingSourceKey, RatingSourceFigures>>,
  today: string,
): Rating | null {
  if (Object.keys(found).length === 0) return null;
  const sources: RatingSources = { ...rating.sources, ...found };
  const combined = combineSources(sources);
  if (!combined) return null;
  return { ...rating, sources, count: combined.count, average: combined.average, asOf: today };
}

/** Today's date in this computer's time zone, as the `YYYY-MM-DD` that `rating.asOf` holds. */
export function localIsoDate(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** The separator between the note's parts, e.g. «87 στο DoctorAnytime · 12 στο Google». */
const NOTE_SEPARATOR = "·";

/**
 * The reviews strip's note with each platform's count filled in: `{doctorAnytime}` and `{google}` become that
 * platform's number of reviews. A part (text between «·») whose platform has no count is left out, so «{doctorAnytime}
 * στο DoctorAnytime · {google} στο Google» reads «87 στο DoctorAnytime» until Google is read. A note without
 * placeholders prints as it is; one that comes out blank prints nothing (`null`).
 */
export function renderRatingNote(template: string | undefined, sources: RatingSources | undefined): string | null {
  if (template === undefined) return null;
  const parts = template.split(NOTE_SEPARATOR).flatMap((part) => {
    let missing = false;
    const filled = part.replace(/\{(doctorAnytime|google)\}/g, (_match, key: RatingSourceKey) => {
      const figures = sources?.[key];
      if (!figures) missing = true;
      return figures ? String(figures.count) : "";
    });
    const trimmed = filled.trim();
    return missing || trimmed === "" ? [] : [trimmed];
  });
  return parts.length === 0 ? null : parts.join(` ${NOTE_SEPARATOR} `);
}

/**
 * The caption under the average, from the section's `basedOn` template
 * (engine-doctor-parity spec §3.6). `{count}` is the number of reviews behind the
 * average; `{date}` — optional — is the month and year the figure was captured
 * (`rating.asOf`, already formatted for the locale).
 *
 * - No template, or one that comes out blank: `null`, and the strip prints no
 *   caption. Nothing falls back to the messages file.
 * - The date appears only where the template says `{date}`: a template without it
 *   never prints one, whatever `asOf` holds.
 * - No printable date (`asOf` missing or malformed): the template is still
 *   rendered, minus the placeholder and the " ()" it sits in — «… στο Google
 *   ({date})» reads «… στο Google». A bad date never suppresses the caption.
 *
 * Replaced with functions, not strings, so a `$` in a date or a template is text.
 */
export function renderBasedOn(template: string | undefined, count: number, date: string | null): string | null {
  if (template === undefined) return null;
  let text = template.replace(/\{count\}/g, () => String(count));
  if (date) {
    text = text.replace(/\{date\}/g, () => date);
  } else {
    text = text
      .replace(/\s*\(\s*\{date\}\s*\)/g, "")
      .replace(/\{date\}/g, "")
      .replace(/ {2,}/g, " ");
  }
  text = text.trim();
  return text === "" ? null : text;
}
