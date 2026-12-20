/**
 * Folder names and page addresses from Greek names (plan 34, DESIGN §3.9/§4.7). The New-site and New-page
 * dialogs ask only for a name — «Δρ. Παπαδόπουλος», «Συχνές ερωτήσεις» — and show, live, the ASCII slug it
 * becomes («dr-papadopoulos», «/el/syxnes-erotiseis»), editable under «Αλλαγή».
 *
 * The transliteration is ELOT 743 simplified to what people expect in a Greek URL: every letter has one
 * Latin spelling (`χ` → x, `ξ` → ks, `θ` → th, `ψ` → ps, `η`/`ι` → i, `υ` → y), plus the few digraphs a
 * reader would otherwise stumble on — `ου` → ou, `αυ`/`ευ`/`ηυ` → av/ev/iv (af/ef/if before a voiceless
 * consonant or at the end of a word), `γγ` → ng, `γκ` → gk, `γξ` → nks, `γχ` → nx, `μπ` → b at the start of a
 * word and mp inside it. An accent on the first vowel or a diaeresis on the second splits a digraph
 * («άυλος» → aylos, «αϋπνία» → aypnia), as it does when the word is read. Latin letters lose their accents,
 * digits stay, everything else becomes one hyphen.
 *
 * Pure, so the dialogs run it on every keystroke.
 */
import { SLUG_SHAPE_SENTENCE, SLUG_WINDOWS_NAME_SENTENCE, slugLengthSentence } from "./slug-sentences";
import { isWindowsSafeName } from "./windows-names";

/** The one slug shape (site folders and page addresses alike): lower-case ASCII words joined by single hyphens, starting with a letter. */
export const SLUG_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** The longest slug: a DNS label (a site folder becomes a repo and a hostname), and plenty for a page address. */
export const SLUG_MAX_LENGTH = 63;

const GREEK_LETTERS: Readonly<Record<string, string>> = {
  α: "a",
  β: "v",
  γ: "g",
  δ: "d",
  ε: "e",
  ζ: "z",
  η: "i",
  θ: "th",
  ι: "i",
  κ: "k",
  λ: "l",
  μ: "m",
  ν: "n",
  ξ: "ks",
  ο: "o",
  π: "p",
  ρ: "r",
  σ: "s",
  ς: "s",
  τ: "t",
  υ: "y",
  φ: "f",
  χ: "x",
  ψ: "ps",
  ω: "o",
};

/** After `αυ`/`ευ`/`ηυ`, these make the `υ` an «f» (ELOT 743); anything else, a «v». */
const VOICELESS = new Set(["θ", "κ", "ξ", "π", "σ", "ς", "τ", "φ", "χ", "ψ"]);

/** `γ` before these is a nasal: `γγ` → ng, `γκ` → gk, `γξ` → nks, `γχ` → nx. */
const GAMMA_CLUSTERS: Readonly<Record<string, string>> = { γ: "ng", κ: "gk", ξ: "nks", χ: "nx" };

const U_DIGRAPH_VOWELS: Readonly<Record<string, string>> = { α: "a", ε: "e", η: "i" };

interface Letter {
  ch: string;
  accent: boolean;
  diaeresis: boolean;
}

/** `text` as base letters (lower-case) with their accent/diaeresis marks remembered, other marks dropped. */
function letters(text: string): Letter[] {
  const out: Letter[] = [];
  for (const cp of text.normalize("NFD")) {
    if (cp === "̈") {
      if (out.length > 0) out[out.length - 1].diaeresis = true;
    } else if (cp === "́" || cp === "̀" || cp === "͂") {
      if (out.length > 0) out[out.length - 1].accent = true;
    } else if (!/[̀-ͯ]/.test(cp)) {
      out.push({ ch: cp.toLowerCase(), accent: false, diaeresis: false });
    }
  }
  return out;
}

function isGreek(letter: Letter | undefined): boolean {
  return letter !== undefined && letter.ch in GREEK_LETTERS;
}

function isWordChar(letter: Letter | undefined): boolean {
  return letter !== undefined && (isGreek(letter) || /^[a-z0-9]$/.test(letter.ch));
}

/**
 * `text` as lower-case ASCII words joined by single hyphens, Greek transliterated (see the file comment) and
 * leading digits kept: «2024 Φωτογραφία ιατρείου» → `2024-fotografia-iatreiou`. The upload names use it
 * (audit 38 MEDIA-11); `greeklishSlug` below is the same with the slug's own rules on top.
 */
export function greeklishKebab(text: string): string {
  const chars = letters(text);
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const cur = chars[i];
    const next = chars[i + 1];
    if (isGreek(cur)) {
      const secondIsPlainU = next?.ch === "υ" && !next.diaeresis;
      if (!cur.accent && secondIsPlainU && cur.ch === "ο") {
        out += "ou";
        i++;
      } else if (!cur.accent && secondIsPlainU && cur.ch in U_DIGRAPH_VOWELS) {
        const after = chars[i + 2];
        out += U_DIGRAPH_VOWELS[cur.ch] + (after === undefined || !isGreek(after) || VOICELESS.has(after.ch) ? "f" : "v");
        i++;
      } else if (cur.ch === "γ" && next !== undefined && next.ch in GAMMA_CLUSTERS) {
        out += GAMMA_CLUSTERS[next.ch];
        i++;
      } else if (cur.ch === "μ" && next?.ch === "π") {
        out += isWordChar(chars[i - 1]) ? "mp" : "b";
        i++;
      } else {
        out += GREEK_LETTERS[cur.ch];
      }
    } else if (/^[a-z0-9]$/.test(cur.ch)) {
      out += cur.ch;
    } else {
      out += "-";
    }
  }
  return out.replace(/-+/g, "-").replace(/^-+/, "").replace(/-+$/, "");
}

/**
 * The ASCII kebab-case slug of `text` (see the file comment): «Συχνές ερωτήσεις» → `syxnes-erotiseis`,
 * «Δρ. Παπαδόπουλος» → `dr-papadopoulos`. Leading digits and hyphens are dropped so the result starts with a
 * letter (`SLUG_PATTERN`), and a long result is cut at a word boundary to `maxLength`. `""` when `text` holds
 * no letter at all — the caller's validation says what to do.
 */
export function greeklishSlug(text: string, maxLength = SLUG_MAX_LENGTH): string {
  const slug = greeklishKebab(text).replace(/^[^a-z]+/, "");
  if (slug.length <= maxLength) return slug;
  const cut = slug.slice(0, maxLength + 1);
  const boundary = cut.lastIndexOf("-");
  return (boundary > 0 ? cut.slice(0, boundary) : slug.slice(0, maxLength)).replace(/-+$/, "");
}

/**
 * Why `slug` cannot be a folder name or page address, as a full Greek sentence (DESIGN §4.7), or `null` when
 * its shape is fine and it is no Windows device name (`aux`, `com1` …). Only that: whether it is taken, or
 * reserved, is the caller's check.
 */
export function slugFormatProblem(slug: string): string | null {
  if (!SLUG_PATTERN.test(slug)) return SLUG_SHAPE_SENTENCE;
  if (slug.length > SLUG_MAX_LENGTH) return slugLengthSentence(SLUG_MAX_LENGTH);
  if (!isWindowsSafeName(slug)) return SLUG_WINDOWS_NAME_SENTENCE;
  return null;
}
