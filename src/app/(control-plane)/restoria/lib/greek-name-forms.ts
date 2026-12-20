// ui-text-keep-file: Greek name endings used to write a doctor name into site texts, not editor text
/**
 * A doctor's name in the three Greek cases a page text uses (finding 14 of the test handover): «Ο Δρ. Ιωάννης
 * Παπαδόπουλος», «του Δρ. Ιωάννη Παπαδόπουλου», «με τον Δρ. Ιωάννη Παπαδόπουλο». The client-file import uses it to
 * find the example doctor in every form and to write the client's name in the same case; the pre-publish checks use
 * it to find the example's forms.
 *
 * The rules are the common ones, not a full grammar: a man's given names and surname decline (-ος → -ου/-ο,
 * -ης → -η, -ας → -α); a woman's given name declines (-α/-η → -ας/-ης in the genitive) and her surname does not
 * (Ιωαννίδου, Παπαδάκη). A given name that ends in «ς» marks a man; any other ending a woman.
 */

export type GreekCase = "nominative" | "genitive" | "accusative";

export interface GreekNameForms {
  /** «Δρ.», «Dr.» or `""` when the name has no title. */
  readonly title: string;
  readonly female: boolean;
  /** The whole name (title included) in each case. */
  readonly full: Readonly<Record<GreekCase, string>>;
  /** The title and the surname only («Δρ. Παπαδόπουλο»), or the whole name when there is no title. */
  readonly short: Readonly<Record<GreekCase, string>>;
}

const TITLE = /^(Δρ\.?|Dr\.?)\s+/i;

/** A man's word endings: nominative → [genitive, accusative]. Accented and plain forms alike. */
const MALE_ENDINGS: readonly (readonly [string, string, string])[] = [
  ["ος", "ου", "ο"],
  ["ός", "ού", "ό"],
  ["ης", "η", "η"],
  ["ής", "ή", "ή"],
  ["ας", "α", "α"],
  ["άς", "ά", "ά"],
];

/** A woman's given-name endings that take «ς» in the genitive (Ελένη → Ελένης, Μαρία → Μαρίας). */
const FEMALE_GENITIVE_ENDINGS = ["α", "ά", "η", "ή"];

/** `ending` in the case of `word`'s last letter, so «ΠΑΠΑΔΟΠΟΥΛΟΣ» declines to «ΠΑΠΑΔΟΠΟΥΛΟΥ». */
function inCaseOf(word: string, ending: string): string {
  const last = word.slice(-1);
  return last === last.toUpperCase() && last !== last.toLowerCase() ? ending.toUpperCase() : ending;
}

function declineMale(word: string, grammaticalCase: GreekCase): string {
  if (grammaticalCase === "nominative") return word;
  const lower = word.toLowerCase();
  for (const [nominative, genitive, accusative] of MALE_ENDINGS) {
    if (!lower.endsWith(nominative)) continue;
    const ending = grammaticalCase === "genitive" ? genitive : accusative;
    return word.slice(0, -nominative.length) + inCaseOf(word, ending);
  }
  return word;
}

function declineFemaleGivenName(word: string, grammaticalCase: GreekCase): string {
  if (grammaticalCase !== "genitive") return word;
  const lower = word.toLowerCase();
  return FEMALE_GENITIVE_ENDINGS.some((ending) => lower.endsWith(ending)) ? word + inCaseOf(word, "ς") : word;
}

function declineWords(words: readonly string[], female: boolean, grammaticalCase: GreekCase): string {
  const lastIndex = words.length - 1;
  const declined = words.map((word, index) => {
    if (!female) return declineMale(word, grammaticalCase);
    // A woman's surname (the last word of two or more) never declines.
    return index === lastIndex && lastIndex > 0 ? word : declineFemaleGivenName(word, grammaticalCase);
  });
  return declined.join(" ");
}

function withTitle(title: string, words: string): string {
  return title ? `${title} ${words}` : words;
}

/** The name `name` («Δρ. Ελένη Ιωαννίδου») in the three cases. */
export function greekNameForms(name: string): GreekNameForms {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const titleMatch = TITLE.exec(trimmed);
  const title = titleMatch ? titleMatch[1] : "";
  const words = (titleMatch ? trimmed.slice(titleMatch[0].length) : trimmed).split(" ").filter(Boolean);
  const female = words.length > 0 && !/[ςσ]$/i.test(words[0]);
  const surname = words.slice(-1);
  const cases: GreekCase[] = ["nominative", "genitive", "accusative"];
  const full = {} as Record<GreekCase, string>;
  const short = {} as Record<GreekCase, string>;
  for (const grammaticalCase of cases) {
    full[grammaticalCase] = withTitle(title, declineWords(words, female, grammaticalCase));
    // A woman's surname stays as it is in every case.
    const shortSurname = female ? surname.join(" ") : declineWords(surname, false, grammaticalCase);
    short[grammaticalCase] = title ? withTitle(title, shortSurname) : full[grammaticalCase];
  }
  return { title, female, full, short };
}

/** The last word of an English name («Dr. Ioannis Papadopoulos» → «Papadopoulos»). */
export function surnameOf(name: string): string {
  const words = name.trim().split(/\s+/);
  return words[words.length - 1] ?? "";
}
