import type { Practice } from "@/lib/readers";
import { staggerDelay } from "@/lib/reveal-delay";
import type { SectionSizing } from "@/lib/section-size";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  CREDENTIALS_CARD_CLASS,
  CREDENTIALS_CARD_TITLE_CLASS,
  CREDENTIALS_CARDS_CLASS,
  CREDENTIALS_FACTS_CLASS,
  CREDENTIALS_INNER_CLASS,
  CREDENTIALS_INSTITUTION_CLASS,
  CREDENTIALS_STAGGER_SECONDS,
  CREDENTIALS_TIMELINE_CLASS,
  CREDENTIALS_TITLE_CLASS,
  CREDENTIALS_YEAR_CLASS,
  FACT_VALUE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText, wordsPart } from "./inline-parts";
import { sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `credentials` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the qualifications as a timeline (each
 * entry fading in after the one before) or as cards, then the medical-council number and the spoken languages.
 * Drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence.test.ts` proves it).
 */

/** How the qualifications are drawn: `timeline` (the markup before plan 34) or `cards`. */
type CredentialsLook = "timeline" | "cards";

/** What the section reads: the practice's qualifications and facts, its props and its `credentials.*` messages. */
interface CredentialsInput {
  credentials: Practice["credentials"];
  registrationNo: string | null;
  /** The languages as printed (`languageLabels`). */
  spoken: readonly string[];
  kicker?: string;
  title?: string;
  registrationNoLabel?: string;
  languagesLabel?: string;
  layout: CredentialsLook;
  tone: SectionTone;
  size: SectionSizing | null;
  messages: { kicker: string; title: string };
}

type Credential = Practice["credentials"][number];

/** One card: the year (when known), the title and the institution (when given). */
function credentialCard(id: string, credential: Credential, recipes: RecipeMap): Part {
  const lines: Part[] = [];
  if (credential.year) lines.push(taggedText(`${id}-year`, String(credential.year), CREDENTIALS_YEAR_CLASS, recipes));
  lines.push(taggedText(`${id}-title`, credential.title, CREDENTIALS_CARD_TITLE_CLASS, recipes));
  if (credential.institution) lines.push(taggedText(`${id}-institution`, credential.institution, CREDENTIALS_INSTITUTION_CLASS, recipes));
  return taggedBox(id, "li", CREDENTIALS_CARD_CLASS, lines, recipes);
}

/** One timeline entry, fading in after the ones before it: the year line (empty when unknown), title, institution. */
function timelineEntry(id: string, credential: Credential, index: number, recipes: RecipeMap): Part {
  const lines: Part[] = [
    taggedText(`${id}-year`, String(credential.year ?? ""), CREDENTIALS_YEAR_CLASS, recipes),
    taggedText(`${id}-title`, credential.title, CREDENTIALS_TITLE_CLASS, recipes),
  ];
  if (credential.institution) lines.push(taggedText(`${id}-institution`, credential.institution, CREDENTIALS_INSTITUTION_CLASS, recipes));
  recipes[id] = { className: "", tag: "reveal", revealAs: "li", delay: staggerDelay(index, CREDENTIALS_STAGGER_SECONDS) };
  return { id, kind: "box", children: lines };
}

/** The qualifications in the chosen look. */
function credentialList(credentials: Practice["credentials"], layout: CredentialsLook, recipes: RecipeMap): Part {
  if (layout === "cards") {
    const cards = credentials.map((credential, index) => credentialCard(`credentials-${index}`, credential, recipes));
    return taggedBox("credentials-list", "ul", CREDENTIALS_CARDS_CLASS, cards, recipes);
  }
  const entries = credentials.map((credential, index) => timelineEntry(`credentials-${index}`, credential, index, recipes));
  return taggedBox("credentials-list", "ol", CREDENTIALS_TIMELINE_CLASS, entries, recipes);
}

/** «label: value» as one `<span>`: the label (when given) then the value in the foreground colour. */
function factLine(id: string, label: string | undefined, value: string, recipes: RecipeMap): Part {
  const words: Part[] = [];
  if (label) words.push(wordsPart(`${id}-label`, `${label}: `, recipes));
  words.push(taggedText(`${id}-value`, value, FACT_VALUE_CLASS, recipes, "span"));
  return taggedBox(id, "span", "min-w-0", words, recipes);
}

/** The registration number and the languages in one fade-in row, or null with neither. */
function factsBox(input: CredentialsInput, recipes: RecipeMap): Part | null {
  const { registrationNo, spoken, registrationNoLabel, languagesLabel } = input;
  if (!registrationNo && spoken.length === 0) return null;
  const facts: Part[] = [];
  if (registrationNo) facts.push(factLine("credentials-registration", registrationNoLabel, registrationNo, recipes));
  if (spoken.length > 0) facts.push(factLine("credentials-languages", languagesLabel, spoken.join(", "), recipes));
  return taggedBox("credentials-facts", "reveal", CREDENTIALS_FACTS_CLASS, facts, recipes);
}

/** The section as a part tree, or null with no qualification and no registration number (it then draws nothing). */
export function credentialsPreset(input: CredentialsInput): PresetTree | null {
  const { credentials, registrationNo, kicker, title, layout, tone, size, messages } = input;
  if (credentials.length === 0 && !registrationNo) return null;
  const recipes: RecipeMap = { credentials: toneClass(tone), "credentials-inner": CREDENTIALS_INNER_CLASS };
  const inner: Part[] = [sectionHeadingBox("credentials-heading", { kicker: kicker || messages.kicker, title: title || messages.title }, recipes)];
  if (credentials.length > 0) inner.push(sizeScopeBox("credentials-size", size, [credentialList(credentials, layout, recipes)], recipes));
  const facts = factsBox(input, recipes);
  if (facts) inner.push(facts);
  return { tree: { id: "credentials", kind: "box", children: [{ id: "credentials-inner", kind: "box", children: inner }] }, recipes };
}
