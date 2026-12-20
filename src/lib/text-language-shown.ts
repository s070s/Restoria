import type { EditorLocale } from "@/app/admin/locale-context";

/**
 * Whether the editor draws the controls for the site's second text language (the ΕΛ/EN switch of the bar and the toolbar, the
 * ΕΛ/EN pair under a bilingual field, «ΕΛ»/«EN» in the command search). A Greek-only site (`identity.englishEnabled` off) publishes
 * no English, so it is not asked for any (UXF2 V3-5). The stored English texts stay in the content: this only hides the controls.
 * A site without the flag counts as English on, as its schema default does.
 */
export function textLanguageShown(content: { identity: { englishEnabled?: boolean } }): boolean {
  return content.identity.englishEnabled !== false;
}

/** The language of the texts being edited: Greek while English is hidden, the Owner's choice again as soon as English is on. */
export function textLocaleFor(chosen: EditorLocale, englishShown: boolean): EditorLocale {
  return englishShown ? chosen : "el";
}
