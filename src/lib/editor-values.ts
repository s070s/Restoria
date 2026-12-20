/**
 * Pure value-shaping helpers behind the `/admin` field widgets and forms
 * (`src/app/admin/field-kit.tsx`, `practice-forms.tsx`, `section-editors.tsx`):
 * reordering a list, turning an emptied optional field back into `null`,
 * checking what a form can cheaply check, reading a loosely-typed `props`
 * value as the shape a widget needs.
 *
 * They live here, not beside the widgets, because the widgets are
 * `"use client"` React modules and this repo has no component renderer (see
 * `section-registry.test.ts`) — `npm test` runs `node:test` over `src/lib`,
 * so this is where their logic can actually be pinned. Content-free: nothing
 * here reads `content.json`, so it is safe in the `/admin` bundle.
 */
import { isLocPair } from "@/lib/content-resolve";
import { emptyLocales } from "@/lib/field-labels";
import type { Content, Localized } from "@/lib/schema";
import { ui, uiLanguage } from "@/lib/ui-text";

/**
 * `list` with the item at `from` moved to index `to` — a new array, never a
 * mutation of the one React state holds. An out-of-range index, or `from ===
 * to`, returns an unchanged copy (the ↑/↓ buttons disable themselves at the
 * ends, so this is only ever reached defensively).
 */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * The value an optional bilingual field (`Localized | null` in the schema — an
 * identity's `wordmark` / `seoSiteName`, a legal name, a form's submit label, a
 * CV entry's `subtitle` / `period`) is stored as: `null` once both locales are
 * empty, so clearing a field writes back the "absent" value the schema default
 * and the renderers already use, instead of a pair of empty strings — which is
 * not the same to them: `getSeoSiteName` answers `""` for a pair (the fallback
 * `?? t("siteName")` never runs, and every page title becomes `%s | `) and
 * `undefined` for `null`. Empty means what the ΕΛ/EN tabs' «κενό» dot means
 * (`emptyLocales`): blank or only whitespace. A pair with any text is returned
 * untouched, never trimmed, so a space typed mid-edit stays.
 */
export function localizedOrNull(value: Localized): Localized | null {
  const empty = emptyLocales(value);
  return empty.el && empty.en ? null : value;
}

/** A service row with no identifier yet (D4): the schema refuses it, so it waits in the form, out of the save. */
function hasNoServiceSlug(service: { slug: string }): boolean {
  return service.slug.trim() === "";
}

/**
 * The document to save, without the practice form's blank list rows. «+
 * Προσθήκη» appends an empty row to `practice.languages`, `insurance` and
 * `expertise` for the owner to type into, and a row left empty is a stray
 * empty pill (or, for a language, a blank in the sentence) on the public site.
 * The form itself must keep the row — dropping it as it is added would leave
 * nowhere to type — so it is dropped on the way to the server instead.
 * The same for a service with no identifier yet (`+ Προσθήκη υπηρεσίας`, audit 38 SITE-06, plan 44 D4): its empty
 * identifier would otherwise refuse every save of the site until it is typed; the form names it in its warnings.
 * Anything else, in particular the text of a row that has some, is untouched;
 * a document with nothing to drop comes back as the same object.
 */
export function withoutBlankPracticeRows(content: Content): Content {
  const { practice } = content;
  const insurance = practice.insurance.filter((name) => name.el.trim() !== "" || name.en.trim() !== "");
  const languages = practice.languages.filter((name) => name.trim() !== "");
  const expertise = practice.expertise.filter((item) => item.el.trim() !== "" || item.en.trim() !== "");
  const keptServices = practice.services.filter((service) => !hasNoServiceSlug(service));
  // The same array when nothing goes, so the document is the same object as before.
  const services = keptServices.length === practice.services.length ? practice.services : keptServices;
  if (
    insurance.length === practice.insurance.length &&
    languages.length === practice.languages.length &&
    expertise.length === practice.expertise.length &&
    services.length === practice.services.length
  ) {
    return content;
  }
  return { ...content, practice: { ...practice, insurance, languages, expertise, services } };
}

/**
 * A section prop read as the bilingual pair a `LocalizedField` edits. A
 * section's `props` is an untyped bag, so one prop may be stored as `{el, en}`
 * (what the editors write, and what `resolveLocale` turns into a single string
 * per locale at render time), as one plain string (hand-authored content,
 * rendered as-is for both languages — so it seeds both locales), or be absent
 * or malformed (an empty pair).
 */
export function asLocalized(v: unknown): Localized {
  if (isLocPair(v)) return v;
  if (typeof v === "string") return { el: v, en: v };
  return { el: "", en: "" };
}

/**
 * A section prop read as the `content/media/...` path a `NullableTextField`
 * edits: a non-empty string, else `null` (no path set).
 */
export function asPath(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/**
 * A number typed into a `NumberField` as the document should hold it: inside
 * `min`/`max` when they are given and, for a whole-number `step` (`step={1}` —
 * a count), cut to an integer, which is all such a field's schema
 * (`z.number().int()`) accepts. `<input type="number">` only advertises its
 * bounds (the spinner stops there, `:invalid` matches); it lets 12 be typed into
 * a 0–5 rating or 3.5 into a count, and either would then fail the publish.
 */
export function boundedNumber(n: number, bounds: { min?: number; max?: number; step?: number } = {}): number {
  const { min, max, step } = bounds;
  let out = n;
  if (step !== undefined && Number.isInteger(step) && step >= 1) out = Math.trunc(out);
  if (min !== undefined && out < min) out = min;
  if (max !== undefined && out > max) out = max;
  // `Math.trunc(-0.5)` is -0: equal to 0 but not the value to put in a document.
  return out === 0 ? 0 : out;
}

/**
 * A number typed as a Greek owner writes it, with a decimal comma («4,7») or a point («4.7»); `NaN` while the
 * text is not a number yet (a «-», «abc»). A trailing «4,» is 4: the comma was just typed.
 */
export function parseDecimalText(text: string): number {
  const normal = text.trim().replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(normal)) return Number.NaN;
  return Number(normal);
}

/** A number as the editor shows it: with the decimal comma in Greek («4,7»), with the point in English («4.7»). */
export function shownNumber(n: number): string {
  const text = String(n);
  return uiLanguage() === "el" ? text.replace(".", ",") : text;
}

/** The allowed range in words: «από 0 έως 5», «τουλάχιστον 1», «το πολύ 5». */
function rangeText(min: number | undefined, max: number | undefined): string {
  if (min !== undefined && max !== undefined) return ui("από {min} έως {max}", { min: shownNumber(min), max: shownNumber(max) });
  if (min !== undefined) return ui("τουλάχιστον {min}", { min: shownNumber(min) });
  if (max !== undefined) return ui("το πολύ {max}", { max: shownNumber(max) });
  return ui("ακέραιος αριθμός");
}

function isOutside(value: number, bounds: { min?: number; max?: number }): boolean {
  return (bounds.min !== undefined && value < bounds.min) || (bounds.max !== undefined && value > bounds.max);
}

/**
 * The short line under a number field when what was typed is not what is kept (`boundedNumber` moved it): the
 * range, and the number that was kept. `null` when nothing changed. Said instead of changing the value silently
 * (audit 38 SITE-05).
 */
export function boundsNote(typed: number, kept: number, bounds: { min?: number; max?: number } = {}): string | null {
  if (typed === kept) return null;
  const range = isOutside(typed, bounds) ? rangeText(bounds.min, bounds.max) : ui("ακέραιος αριθμός");
  return ui("Η τιμή πρέπει να είναι {range}· κρατήθηκε το {kept}.", { range, kept: shownNumber(kept) });
}

/** A gentle line for a stored number outside its range, which is kept as it is (a year, a duration); else `null`. */
export function outsideRangeWarning(value: number | null, bounds: { min?: number; max?: number }): string | null {
  if (value === null || !isOutside(value, bounds)) return null;
  return ui("Η τιμή πρέπει να είναι {range}.", { range: rangeText(bounds.min, bounds.max) });
}

/**
 * The calendar day of `now` on this PC's clock (`YYYY-MM-DD`), which is the day the owner means by «today».
 * `toISOString()` is the UTC day: in Greece it still says yesterday between midnight and 02:00 / 03:00.
 */
export function localDateString(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** A gentle line for a date (`YYYY-MM-DD`) after `today`; `null` for a date that is not later, or no date. */
export function futureDateWarning(date: string, today: string): string | null {
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(date);
  return isDay && date > today ? ui("Η ημερομηνία είναι στο μέλλον. Γράψτε την ημέρα που διαβάσατε τη βαθμολογία.") : null;
}

/**
 * A stored ISO date as the `value` of an `<input type="date">`: `YYYY-MM-DD`,
 * or `""`. A stamp that carries a time (`"2026-08-01T00:30:00+03:00"`) shows its
 * calendar date — the part the site prints (`formatMonthYear`) — and anything
 * else shows empty, since a date input silently blanks a value it cannot parse
 * and the caller should not depend on that. Display only: the stored string is
 * left alone until the owner picks a date.
 */
export function dateInputValue(stored: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(stored.trim());
  return match ? match[1] : "";
}
