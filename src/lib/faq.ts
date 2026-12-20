import { resolveKeyword } from "@/lib/keyword";
import { rowPhoto, type RowPhoto, type RowPhotoReaders } from "@/lib/row-photo";
import { splitParagraphs } from "@/lib/service-pages";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure decisions behind the `faq` section (plan 34, DESIGN §5.3), kept out of the component so a plain unit test
 * needs no renderer. React-free and content-free: the registry, the field spec and the tests all import it.
 */

/**
 * `props.layout`: one column (the default), questions under group headings, two columns from `lg`, or `open` (RS-UI-S22):
 * every answer shown in full under its question, no opening and closing; or `tinted` (RS-UI-V12): each question a row on its
 * own soft tint that opens to its answer and a small picture.
 */
export const FAQ_LAYOUTS = ["single", "grouped", "two-column", "open", "tinted"] as const;
export type FaqLayout = (typeof FAQ_LAYOUTS)[number];

export function resolveFaqLayout(value: unknown): FaqLayout {
  return resolveKeyword(value, FAQ_LAYOUTS, "single");
}

/** One question as the site draws it: the answer already split into paragraphs, `group` blank-trimmed or null. */
export interface FaqEntry {
  q: string;
  paragraphs: string[];
  group: string | null;
  /** The small picture for the «Χρωματιστές γραμμές» look; absent without one. */
  photo?: RowPhoto;
}

/**
 * The questions of an already-localized `props.items`: a row without a question or without an answer is left out,
 * so a half-written row never shows an empty summary or a question that opens onto nothing. Not a list ⇒ none.
 * With `readers`, a row's `image` the site has a file for is carried as its `photo`.
 */
export function faqEntries(value: unknown, readers?: RowPhotoReaders): FaqEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): FaqEntry[] => {
    const { q, a, group, image } = (row ?? {}) as { q?: unknown; a?: unknown; group?: unknown; image?: unknown };
    const question = trimmedText(q);
    if (!question) return [];
    const paragraphs = splitParagraphs(trimmedText(a));
    if (paragraphs.length === 0) return [];
    const photo = readers ? rowPhoto(image, readers) : null;
    return [{ q: question, paragraphs, group: trimmedText(group) || null, ...(photo ? { photo } : {}) }];
  });
}
