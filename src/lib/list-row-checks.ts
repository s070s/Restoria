/**
 * The per-row help of the editor's object lists (plan 39, SECTA-05 and SECTA-06): which rows the site will not use,
 * said in a line under the row's title, and a new row that starts on a language no other row has. Pure and
 * React-free: the list widget (`field-kit-lists.tsx`) calls it on every render and `npm test` pins it.
 */
import type { FieldSpec, ListRowCheck } from "@/lib/field-spec";
import { asBag } from "@/lib/field-spec-helpers";
import { rowLinkProblem } from "@/lib/episode-list";
import { videoCaptionProblem, videoPosterProblem, videoSourceProblem } from "@/lib/intro-video";
import { socialLinkProblem } from "@/lib/social-links";
import { youtubeLinkProblem } from "@/lib/video-list";

type ListFieldSpec = Extract<FieldSpec, { kind: "list" }>;

/** Each named row test, mapped to the function that applies it. */
const ROW_CHECKS: Readonly<Record<ListRowCheck, (row: unknown) => string | null>> = {
  "video-file": videoSourceProblem,
  "video-poster": videoPosterProblem,
  "video-caption": videoCaptionProblem,
  "youtube-link": youtubeLinkProblem,
  "row-link": rowLinkProblem,
  "social-link": socialLinkProblem,
};

/** The stored value of a row's unique choice (the caption's language), `""` when it has none. */
function uniqueValue(row: unknown, field: string): string {
  const value = asBag(row)[field];
  return typeof value === "string" ? value : "";
}

/**
 * One line per row of `rows`: what is wrong with it, or `null`. A row that repeats an earlier row's unique choice
 * says so (the site keeps the first); otherwise the list's `rowCheck` speaks. A list with neither has no problems.
 */
export function listRowProblems(field: ListFieldSpec, rows: readonly unknown[]): (string | null)[] {
  const check = field.rowCheck ? ROW_CHECKS[field.rowCheck] : undefined;
  const unique = field.uniqueChoice;
  const seen = new Set<string>();
  return rows.map((row) => {
    if (unique) {
      const value = uniqueValue(row, unique.field);
      if (seen.has(value)) return unique.warning;
      seen.add(value);
    }
    return check ? check(row) : null;
  });
}

/**
 * The row «Προσθήκη» appends: a copy of the spec's `newItem`, except that a list with a `uniqueChoice` starts the
 * row on the first option no row uses yet (a second caption file starts on English, not on Greek again). When
 * every option is taken it keeps the default, and the row warns.
 */
export function newListRow(field: ListFieldSpec, rows: readonly unknown[]): Record<string, unknown> {
  const row = structuredClone(field.newItem);
  const unique = field.uniqueChoice;
  const choice = unique ? field.fields.find((sub) => sub.name === unique.field) : undefined;
  if (!unique || choice?.kind !== "choice") return row;
  const taken = new Set(rows.map((existing) => uniqueValue(existing, unique.field)));
  const free = choice.options.find((option) => !taken.has(option.value));
  if (free) row[unique.field] = free.value;
  return row;
}
