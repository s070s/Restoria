import type { CvGroup } from "@/lib/cv-groups";
import { splitCvEntries, type CvLayout } from "@/lib/cv-layout";
import type { HeadingTag } from "@/lib/heading-level";
import type { CvEntryResolved } from "@/lib/readers";
import type { SectionSizing } from "@/lib/section-size";
import {
  CV_COMPACT_ENTRY_CLASS,
  CV_COMPACT_PERIOD_CLASS,
  CV_COMPACT_SUBTITLE_CLASS,
  CV_COMPACT_TITLE_CLASS,
  CV_GROUP_CLASS,
  CV_GROUP_HEADING_CLASS,
  CV_GROUPS_CLASS,
  CV_LANGUAGES_CLASS,
  CV_LANGUAGES_TEXT_CLASS,
  CV_LINK_CLASS,
  CV_LIST_CLASS,
  CV_MORE_CLASS,
  CV_MORE_SUMMARY_CLASS,
  CV_PERIOD_CLASS,
  CV_REGISTRATION_CLASS,
  CV_REVEAL_CLASS,
  CV_SECTION_CLASS,
  CV_SUBTITLE_CLASS,
  CV_TITLE_CLASS,
  FACT_VALUE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText, wordsPart } from "./inline-parts";
import { sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `cv` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the doctor's CV groups (each a list of entries,
 * a long one optionally folded behind «Εμφάνιση όλων»), then the languages and the registration line, in one fade-in
 * block. Drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence.test.ts`).
 */

/** One CV group as the section shows it: its heading (none when empty), entries, and the «show all» label. */
interface CvGroupInput {
  group: CvGroup;
  heading?: string;
  entries: readonly CvEntryResolved[];
  /** «Εμφάνιση όλων ({count})», already filled in. */
  showAllLabel: string;
}

/** What the section reads: its non-empty groups, the languages as printed, the registration line, its props. */
interface CvInput {
  groups: readonly CvGroupInput[];
  /** The languages as printed (`languageLabels`). */
  spoken: readonly string[];
  languagesHeading?: string;
  /** The registration line's label and number, both trimmed; drawn only when both have text. */
  registration: { label: string; number: string } | null;
  kicker?: string;
  title: string;
  /** The level of the section's own heading; the group headings go one under it. */
  groupHeadingLevel: HeadingTag;
  layout: CvLayout;
  collapse: boolean;
  size: SectionSizing | null;
}

/** A group title (or the languages title) in the CV's small gold capitals, at its fixed level. */
function groupHeading(id: string, words: string, level: HeadingTag, recipes: RecipeMap): Part {
  recipes[id] = { className: CV_GROUP_HEADING_CLASS, level };
  return { id, kind: "text", props: { role: "title", text: words } };
}

/** The entry's title, as a link to its source (a new tab) when it has one. */
function entryTitle(id: string, entry: CvEntryResolved, recipes: RecipeMap): Part {
  const words = wordsPart(`${id}-words`, entry.title, recipes);
  if (!entry.url) return words;
  return linkedBox(`${id}-link`, entry.url, true, CV_LINK_CLASS, [words], recipes);
}

/** One entry on one line: «period · title — subtitle». */
function compactEntry(id: string, entry: CvEntryResolved, recipes: RecipeMap): Part {
  const parts: Part[] = [];
  if (entry.period) {
    const period = [wordsPart(`${id}-period-words`, entry.period, recipes), wordsPart(`${id}-period-dot`, " · ", recipes)];
    parts.push(taggedBox(`${id}-period`, "span", CV_COMPACT_PERIOD_CLASS, period, recipes));
  }
  parts.push(taggedBox(`${id}-title`, "span", CV_COMPACT_TITLE_CLASS, [entryTitle(`${id}-title`, entry, recipes)], recipes));
  if (entry.subtitle) {
    const subtitle = [wordsPart(`${id}-subtitle-dash`, " — ", recipes), wordsPart(`${id}-subtitle-words`, entry.subtitle, recipes)];
    parts.push(taggedBox(`${id}-subtitle`, "span", CV_COMPACT_SUBTITLE_CLASS, subtitle, recipes));
  }
  return taggedBox(id, "li", CV_COMPACT_ENTRY_CLASS, parts, recipes);
}

/** One entry as three short lines: period, title, subtitle. */
function timelineEntry(id: string, entry: CvEntryResolved, recipes: RecipeMap): Part {
  const lines: Part[] = [];
  if (entry.period) lines.push(taggedText(`${id}-period`, entry.period, CV_PERIOD_CLASS, recipes));
  lines.push(taggedBox(`${id}-title`, "p", CV_TITLE_CLASS, [entryTitle(`${id}-title`, entry, recipes)], recipes));
  if (entry.subtitle) lines.push(taggedText(`${id}-subtitle`, entry.subtitle, CV_SUBTITLE_CLASS, recipes));
  return taggedBox(id, "li", "", lines, recipes);
}

/** A numbered list of entries; `start` continues the numbering of the list before it. */
function entryList(id: string, entries: readonly CvEntryResolved[], firstIndex: number, layout: CvLayout, recipes: RecipeMap, start?: number): Part {
  const items = entries.map((entry, index) => {
    const entryId = `${id}-${firstIndex + index}`;
    return layout === "compact" ? compactEntry(entryId, entry, recipes) : timelineEntry(entryId, entry, recipes);
  });
  recipes[id] = { className: CV_LIST_CLASS[layout], tag: "ol", start };
  return { id, kind: "box", children: items };
}

/** One group: its heading, its entries, and the rest of a long one inside a native disclosure. */
function groupBox({ group, heading, entries, showAllLabel }: CvGroupInput, input: CvInput, recipes: RecipeMap): Part {
  const id = `cv-${group}`;
  const { shown, hidden } = splitCvEntries(entries, input.collapse);
  const parts: Part[] = [];
  if (heading) parts.push(groupHeading(`${id}-heading`, heading, input.groupHeadingLevel, recipes));
  parts.push(entryList(`${id}-list`, shown, 0, input.layout, recipes));
  if (hidden.length > 0) {
    // A native disclosure: keyboard, screen readers and no-JS all work, and the hidden entries stay in the HTML.
    const summary = taggedText(`${id}-more-label`, showAllLabel, CV_MORE_SUMMARY_CLASS, recipes, "summary");
    const rest = entryList(`${id}-more-list`, hidden, shown.length, input.layout, recipes, shown.length + 1);
    parts.push(taggedBox(`${id}-more`, "details", CV_MORE_CLASS, [summary, rest], recipes));
  }
  return taggedBox(id, "div", CV_GROUP_CLASS[input.layout], parts, recipes);
}

/** The groups: in the two-column grid, or straight in the fade-in block. */
function groupsBox(input: CvInput, recipes: RecipeMap): Part {
  const groups = input.groups.map((group) => groupBox(group, input, recipes));
  const groupsClass = CV_GROUPS_CLASS[input.layout];
  if (groupsClass && groups.length > 0) return taggedBox("cv-groups", "div", groupsClass, groups, recipes);
  return taggedBox("cv-groups", "fragment", "", groups, recipes);
}

/** The languages: their heading (when given) over the names. */
function languagesBox(input: CvInput, recipes: RecipeMap): Part {
  const parts: Part[] = [];
  if (input.languagesHeading) parts.push(groupHeading("cv-languages-heading", input.languagesHeading, input.groupHeadingLevel, recipes));
  parts.push(taggedText("cv-languages-names", input.spoken.join(", "), CV_LANGUAGES_TEXT_CLASS, recipes));
  return taggedBox("cv-languages", "div", CV_LANGUAGES_CLASS, parts, recipes);
}

/** «label: number», the CV's last line. */
function registrationLine({ label, number }: { label: string; number: string }, recipes: RecipeMap): Part {
  const words = [
    wordsPart("cv-registration-label", label, recipes),
    wordsPart("cv-registration-colon", ": ", recipes),
    taggedText("cv-registration-number", number, FACT_VALUE_CLASS, recipes, "span"),
  ];
  return taggedBox("cv-registration", "p", CV_REGISTRATION_CLASS, words, recipes);
}

/** The section as a part tree, or null when it has nothing to show (it then draws nothing). */
export function cvPreset(input: CvInput): PresetTree | null {
  const { groups, spoken, registration, kicker, title, size } = input;
  if (groups.length === 0 && spoken.length === 0 && !registration) return null;
  const recipes: RecipeMap = { cv: CV_SECTION_CLASS };
  const blocks: Part[] = [groupsBox(input, recipes)];
  if (spoken.length > 0) blocks.push(languagesBox(input, recipes));
  if (registration) blocks.push(registrationLine(registration, recipes));
  const reveal = taggedBox("cv-reveal", "reveal", CV_REVEAL_CLASS, blocks, recipes);
  const children: Part[] = [sectionHeadingBox("cv-heading", { kicker, title }, recipes), sizeScopeBox("cv-size", size, [reveal], recipes)];
  return { tree: { id: "cv", kind: "box", children }, recipes };
}
