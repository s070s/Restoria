/**
 * Machine-assisted translation and its review gate (plan 27 §3.3, plan 06 §3.2, todo p27-04).
 *
 * The local editor's «Αυτόματη μετάφραση» fills every empty English half of a bilingual text (`{ el, en }` with
 * Greek and no English) in one undoable step. Every text it fills is recorded in `content.translationReview` as
 * the `{ el, en }` pair it wrote, and a pair stays «to check» while the field still holds exactly that pair:
 * «Ελέγχθηκε» under the field removes it, and so does any edit of either half (the person has looked at it). While
 * one is left, Publish is refused (`translationReviewProblem`) — a machine translation is never published unread.
 *
 * Matching by the texts, not by a path, keeps a mark on its field when sections or list rows move. Pure and
 * structural: the editor calls these on every render without pulling zod in.
 */
import { ui } from "./ui-text";

/** One bilingual text: the Greek and the English half. */
export interface TextPair {
  el: string;
  en: string;
}

/** The part of the document these functions read and write. */
interface ReviewedDocument {
  translationReview?: TextPair[];
  /** `englishEnabled` off: a Greek-only site, whose English is neither built nor shown in the editor. */
  identity?: { englishEnabled?: boolean };
}

/** The top-level key of the review list: it holds `{ el, en }` pairs itself, which are never texts of the site. */
const REVIEW_KEY = "translationReview";

/** The sentence that refuses Publish while machine translations wait; `{count}` is how many. */
export const TRANSLATION_REVIEW_PROBLEM_ONE = "1 αυτόματη μετάφραση περιμένει έλεγχο: πατήστε «Ελέγχθηκε» κάτω από το πεδίο της.";
const TRANSLATION_REVIEW_PROBLEM_MANY = "{count} αυτόματες μεταφράσεις περιμένουν έλεγχο: πατήστε «Ελέγχθηκε» κάτω από το πεδίο καθεμίας.";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether `value` is a bilingual text: exactly the two keys `el` and `en`, both strings. */
export function isTextPair(value: unknown): value is TextPair {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 2 && typeof value.el === "string" && typeof value.en === "string";
}

/** The key one pair is compared by (a NUL cannot be typed into a field, so two different pairs never meet). */
export function pairKey(pair: TextPair): string {
  return `${pair.el}\u0000${pair.en}`;
}

/** Calls `visit` on every bilingual text of the document, the review list itself left out. */
function forEachPair(node: unknown, visit: (pair: TextPair) => void, isRoot: boolean): void {
  if (Array.isArray(node)) {
    for (const child of node) forEachPair(child, visit, false);
    return;
  }
  if (!isPlainObject(node)) return;
  if (isTextPair(node)) {
    visit(node);
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (isRoot && key === REVIEW_KEY) continue;
    forEachPair(child, visit, false);
  }
}

/** Whether a pair has Greek and no English: what «Αυτόματη μετάφραση» fills. */
function needsEnglish(pair: TextPair): boolean {
  return pair.el.trim() !== "" && pair.en.trim() === "";
}

/** The Greek texts that have no English yet, each once, in document order. */
export function untranslatedTexts(content: unknown): string[] {
  const found = new Set<string>();
  forEachPair(content, (pair) => {
    if (needsEnglish(pair)) found.add(pair.el);
  }, true);
  return [...found];
}

/** A copy of `node` with every empty English half whose Greek is in `translations` filled; counts what it filled. */
function fillPairs(node: unknown, translations: ReadonlyMap<string, string>, filled: TextPair[], isRoot: boolean): unknown {
  if (Array.isArray(node)) return node.map((child) => fillPairs(child, translations, filled, false));
  if (!isPlainObject(node)) return node;
  if (isTextPair(node)) {
    const english = translations.get(node.el)?.trim() ?? "";
    if (!needsEnglish(node) || english === "") return node;
    const pair = { el: node.el, en: english };
    filled.push(pair);
    return pair;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(node)) {
    copy[key] = isRoot && key === REVIEW_KEY ? child : fillPairs(child, translations, filled, false);
  }
  return copy;
}

/** The pairs of the document's review list that still match a text of the document. */
export function pendingReviews(content: ReviewedDocument): TextPair[] {
  const entries = content.translationReview ?? [];
  if (entries.length === 0) return [];
  const present = new Set<string>();
  forEachPair(content, (pair) => present.add(pairKey(pair)), true);
  return entries.filter((entry) => present.has(pairKey(entry)));
}

/** The document with `entries` as its review list; the key is left out when the list is empty. */
function withReviewList<Doc extends ReviewedDocument>(content: Doc, entries: TextPair[]): Doc {
  const copy: Doc = { ...content };
  if (entries.length === 0) {
    delete copy.translationReview;
    return copy;
  }
  copy.translationReview = entries;
  return copy;
}

/**
 * The document after a machine translation: every empty English half whose Greek is in `translations` filled,
 * and each filled pair added to the review list (entries no field matches any more are dropped). `filled` is how
 * many fields changed; 0 means the document is returned as it was.
 */
export function applyMachineTranslations<Doc extends ReviewedDocument>(content: Doc, translations: ReadonlyMap<string, string>): { doc: Doc; filled: number } {
  const filled: TextPair[] = [];
  const doc = fillPairs(content, translations, filled, true) as Doc;
  if (filled.length === 0) return { doc: content, filled: 0 };
  const known = new Set<string>();
  const entries: TextPair[] = [];
  for (const entry of [...pendingReviews(doc), ...filled]) {
    if (known.has(pairKey(entry))) continue;
    known.add(pairKey(entry));
    entries.push(entry);
  }
  return { doc: withReviewList(doc, entries), filled: filled.length };
}

/** «Ελέγχθηκε»: the document without `pair` in its review list (and without entries no field matches). */
export function markTranslationReviewed<Doc extends ReviewedDocument>(content: Doc, pair: TextPair): Doc {
  const key = pairKey(pair);
  return withReviewList(content, pendingReviews(content).filter((entry) => pairKey(entry) !== key));
}

/**
 * The pairs that ask for a check now: `pendingReviews`, but none on a Greek-only site, which publishes no English and whose editor
 * hides it (UXF2 V3-5 review R2). The list itself stays in the document, so ticking English again asks for them again.
 */
export function reviewsAsked(content: ReviewedDocument): TextPair[] {
  if (content.identity?.englishEnabled === false) return [];
  return pendingReviews(content);
}

/** `null` when no machine translation waits for review; otherwise the sentence that refuses Publish. */
export function translationReviewProblem(content: ReviewedDocument): string | null {
  const count = reviewsAsked(content).length;
  if (count === 0) return null;
  if (count === 1) return ui(TRANSLATION_REVIEW_PROBLEM_ONE);
  return ui(TRANSLATION_REVIEW_PROBLEM_MANY, { count });
}
