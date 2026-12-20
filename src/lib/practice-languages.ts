/**
 * The «Γλώσσες» field of the Ιατρείο form (live test plan 41): the languages the site prints by name are ticked,
 * not typed as codes, and any other language is still typed by name («Γερμανικά»), as the site prints it as typed
 * (`language-names.ts`). Pure, so `npm test` pins it; the form is `LanguagesField` in `admin/practice-forms.tsx`.
 */

/** The codes the site prints as a name (`languageNames` in `src/messages/*.json`), in the order it lists them. */
export const NAMED_LANGUAGE_CODES = ["el", "en"] as const;

export type NamedLanguageCode = (typeof NAMED_LANGUAGE_CODES)[number];

function isNamedCode(entry: string): boolean {
  return (NAMED_LANGUAGE_CODES as readonly string[]).includes(entry.trim());
}

/** Whether `languages` holds `code` (a stored « en » counts, as the site trims it too). */
export function hasLanguage(languages: readonly string[], code: NamedLanguageCode): boolean {
  return languages.some((entry) => entry.trim() === code);
}

/** The typed languages: every entry that is not a named code, blank rows included (one may just have been added). */
export function otherLanguages(languages: readonly string[]): string[] {
  return languages.filter((entry) => !isNamedCode(entry));
}

/** `entries` without the ones that are a named code. */
function withoutCodes(entries: readonly string[]): string[] {
  return entries.filter((entry) => !isNamedCode(entry));
}

/**
 * The rows «Άλλες γλώσσες» shows while the owner types in them: the typed rows (`typed`), as long as they still
 * stand for the stored languages; else the stored ones (an undo or another edit moved the document under them).
 * A typed «en» is a row for now, not a code (EDITOR-PANELS-08): it may be the start of «english».
 */
export function shownOtherLanguages(languages: readonly string[], typed: readonly string[] | null): string[] {
  const stored = otherLanguages(languages);
  if (typed === null) return stored;
  const typedNames = withoutCodes(typed);
  const same = typedNames.length === stored.length && typedNames.every((entry, index) => entry === stored[index]);
  return same ? [...typed] : stored;
}

/** The ticked codes, in the site's order, then `others` as they are. */
function joined(ticked: readonly NamedLanguageCode[], others: readonly string[]): string[] {
  return [...NAMED_LANGUAGE_CODES.filter((code) => ticked.includes(code)), ...others];
}

/** `languages` with `code` ticked (`on`) or unticked; the typed languages stay after the ticked ones. */
export function withNamedLanguage(languages: readonly string[], code: NamedLanguageCode, on: boolean): string[] {
  const ticked = NAMED_LANGUAGE_CODES.filter((named) => (named === code ? on : hasLanguage(languages, named)));
  return joined(ticked, otherLanguages(languages));
}

/** `languages` with its typed languages replaced by `others`; the ticked codes stay first. */
export function withOtherLanguages(languages: readonly string[], others: readonly string[]): string[] {
  const ticked = NAMED_LANGUAGE_CODES.filter((code) => hasLanguage(languages, code));
  return joined(ticked, others);
}

/** `languages` after a keystroke in a typed row (`rows`): a row that reads «en» or «el» waits, it is not stored yet. */
export function withTypedLanguages(languages: readonly string[], rows: readonly string[]): string[] {
  return withOtherLanguages(languages, withoutCodes(rows));
}

/** `languages` once the typed rows are left: a row that reads «en» or «el» is that language, so its box is ticked. */
export function withCommittedLanguages(languages: readonly string[], rows: readonly string[]): string[] {
  const typedCodes = rows.map((row) => row.trim());
  const ticked = NAMED_LANGUAGE_CODES.filter((code) => hasLanguage(languages, code) || typedCodes.includes(code));
  return joined(ticked, withoutCodes(rows));
}

/**
 * What to store when the typed rows are left, or null when nothing is to be written (EDITOR-PANELS-08): only a row
 * that reads «en» or «el» is committed, and only while the typed rows still stand for the stored languages. After an
 * undo moved the document the rows are stale: writing them back would revert the undo and clear redo.
 */
export function languagesToCommit(languages: readonly string[], typed: readonly string[] | null): string[] | null {
  if (typed === null || !typed.some(isNamedCode)) return null;
  const shown = shownOtherLanguages(languages, typed);
  const current = shown.length === typed.length && shown.every((entry, index) => entry === typed[index]);
  return current ? withCommittedLanguages(languages, typed) : null;
}
