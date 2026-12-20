/**
 * The doctor's languages as the public CV and credentials sections print them.
 *
 * `practice.languages` is a free-text list in the editor (`StringListField`),
 * but both sections used to run every entry through the `languageNames`
 * messages, which know only `el` and `en`: an owner who typed «Γερμανικά» got
 * the raw key `languageNames.Γερμανικά` on the site, and a blank row printed
 * `languageNames`. Now an entry the catalogue knows (`en` → «Αγγλικά» /
 * "English") prints as its name, any other prints as it was typed, and a blank
 * one is skipped. Pure, so `npm test` holds it apart from the components.
 */

/** What `useTranslations("languageNames")` returns, as far as this needs it:
 *  the name for a code, and whether the catalogue has one. */
export interface LanguageNames {
  (code: string): string;
  has(code: string): boolean;
}

/** The labels to print for `languages`, in order: trimmed, blanks dropped,
 *  a code the catalogue has translated, anything else left as typed. */
export function languageLabels(languages: readonly string[], names: LanguageNames): string[] {
  const labels: string[] = [];
  for (const entry of languages) {
    const text = entry.trim();
    if (text === "") continue;
    labels.push(names.has(text) ? names(text) : text);
  }
  return labels;
}
