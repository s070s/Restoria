import { editorLabels, type EditorLabel } from "./editor-labels.el";
import { ui } from "./ui-text";

/**
 * Locale-aware label lookup for the `/admin` bilingual field widgets (p32-05).
 *
 * A bilingual `{el, en}` field is labelled by its Greek leaf,
 * `identity.name.el` — «Όνομα ιατρείου (Ελληνικά)» — but the widget's
 * ΕΛ/EN tabs decide which half is edited, and the English half has a leaf of
 * its own (`identity.name.en`, «… (Αγγλικά)»). Reading only the `.el` entry
 * made the label say «Ελληνικά» over the input that was editing the English
 * text. Pure, so it is unit-tested apart from the component.
 *
 * Every label and description these return is in the interface language (`ui()`, plan 39 W3): the Greek
 * entries of `editor-labels.el.ts` and the field specs are the keys of their English entries.
 */

export type FieldLocale = "el" | "en";

const LOCALE_NAME: Record<FieldLocale, string> = { el: "Ελληνικά", en: "Αγγλικά" };

/** What a language tab shows: «ΕΛ» is Greek capitals, «EN» Latin ones. */
export const LOCALE_TAB_TEXT: Record<FieldLocale, string> = { el: "ΕΛ", en: "EN" };

/** The « (Ελληνικά)» / « (Αγγλικά)» tail that a bilingual leaf's label
 *  carries, in either interface language. Only these words — «Τίτλος (Εκπαίδευση)» keeps its group. */
const LOCALE_SUFFIX = /\s*\((?:Ελληνικά|Αγγλικά|Greek|English)\)\s*$/;

/** A label entry in the interface language. */
export function shownLabel(entry: EditorLabel): EditorLabel {
  return { label: ui(entry.label), description: ui(entry.description) };
}

/** A bilingual label without its language tail — the heading of a widget that
 *  stands over both languages (a list of `{el, en}` rows). */
export function stripLocaleSuffix(label: string): string {
  return label.replace(LOCALE_SUFFIX, "");
}

/**
 * A label named outside its ΕΛ/EN widget (a save error) keeps the language its leaf holds: a bilingual leaf's
 * label carries no language tail (the widget's tabs show it), so `….el` / `….en` get it here.
 */
function withLocaleOfLeaf(label: string, leaf: string): string {
  if (leaf !== "el" && leaf !== "en") return label;
  return stripLocaleSuffix(label) + localeSuffix(leaf);
}

/** « (Ελληνικά)» / « (Αγγλικά)» — what follows a label to name the language. */
export function localeSuffix(locale: FieldLocale): string {
  return ` (${ui(LOCALE_NAME[locale])})`;
}

/** Which language halves of a bilingual value hold nothing (blank, or only
 *  whitespace) — the ones whose ΕΛ/EN tab gets the «κενό» dot. What that means
 *  on the site differs by half (`L()`, `content-resolve.ts`): an empty EN falls
 *  back to the Greek text, so the English site shows the Greek there; only an
 *  empty ΕΛ leaves the Greek site with a blank. */
export function emptyLocales(value: { el: string; en: string }): Record<FieldLocale, boolean> {
  return { el: value.el.trim() === "", en: value.en.trim() === "" };
}

/**
 * The accessible name of a field's ΕΛ/EN tab: what the button shows, the language
 * spelled out, and « — κενό» when that half is empty (the dot itself is
 * decoration and hidden from assistive technology). The visible text stays in
 * the name so a voice-control user can say what they read («EN»), which the
 * bare «Αγγλικά» would not match.
 */
export function localeTabName(locale: FieldLocale, empty: boolean): string {
  const emptyNote = empty ? ` — ${ui("κενό")}` : "";
  return `${LOCALE_TAB_TEXT[locale]} — ${ui(LOCALE_NAME[locale])}${emptyNote}`;
}

/** «Λείπει το EN»: said in words beside a ΕΛ/EN pair whose `locale` half is empty (the amber dot is decoration). */
export function localeMissingText(locale: FieldLocale): string {
  return ui("Λείπει το {language}", { language: LOCALE_TAB_TEXT[locale] });
}

/**
 * The label and description to show over the `locale` half of the bilingual
 * field whose Greek leaf is `path` (`….el`):
 *
 * - the sibling leaf for that locale (`….en`), when it has an entry;
 * - else the `….el` entry with its language tail swapped for the shown one;
 * - else (no entry at all) the path with the language tail.
 *
 * A path that does not end in `.el` (a section prop such as
 * `sections.doctor-hero.doctorName`) names no language in its label, so there
 * is nothing to follow: its own entry is returned, or the path itself.
 * `labels` is injectable for tests; production callers use the default.
 */
export function localizedFieldLabel(
  path: string,
  locale: FieldLocale,
  labels: Record<string, EditorLabel> = editorLabels,
): EditorLabel {
  if (!path.endsWith(".el")) {
    const own = labels[path];
    return own ? shownLabel(own) : { label: path, description: "" };
  }
  const stem = path.slice(0, -".el".length);
  const sibling = labels[`${stem}.${locale}`];
  if (sibling) return shownLabel(sibling);
  const greek = labels[path];
  if (greek) return { label: stripLocaleSuffix(ui(greek.label)) + localeSuffix(locale), description: ui(greek.description) };
  return { label: stem + localeSuffix(locale), description: "" };
}

/**
 * The label of the field a validation issue points at, or `null` when no
 * label is known. An issue's `path` — a zod issue's, as `PUT /api/draft` sends
 * it back — is `["practice", "services", 0, "slug"]`, while `editor-labels.el.ts`
 * is keyed by the path without its positions (`practice.services.slug`), and a
 * bilingual field has only its `.el` / `.en` leaves labelled: an issue on the
 * pair itself (`identity.name`) reads the `.el` leaf without its language tail.
 * A path with no entry falls back to the nearest enclosing one that has (a
 * section's own prop, `pages.sections.props.title`, names the section's props;
 * a theme token, `theme.tokens.primary`, the tokens). `labels` is injectable for
 * tests; production callers use the default.
 */
export function fieldLabelForPath(
  path: readonly (string | number)[],
  labels: Record<string, EditorLabel> = editorLabels,
): string | null {
  const names = path.filter((segment): segment is string => typeof segment === "string");
  for (let end = names.length; end > 0; end--) {
    const key = names.slice(0, end).join(".");
    const own = labels[key];
    if (own) return withLocaleOfLeaf(ui(own.label), names[end - 1]);
    const greek = labels[`${key}.el`];
    if (greek) return stripLocaleSuffix(ui(greek.label));
  }
  return null;
}
