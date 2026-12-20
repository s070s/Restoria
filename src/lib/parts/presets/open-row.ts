import { EASY_HIDE_WORD_CLASS, EASY_SHOW_WORD_CLASS, EASY_WORDS_CLASS } from "@/lib/easy-use";
import { OPEN_ROW_CHEVRON_CLASS } from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText } from "./inline-parts";
import { glyphPart } from "./services";
import type { RecipeMap } from "./shared";

/** An open/close row's own classes. `row` must include `group`, which turns the chevron when the row opens. */
interface OpenRowClasses {
  row: string;
  summary: string;
  panel: string;
}

/** RS-UI-C01 «Εύκολη χρήση»: the words a row shows beside its chevron while closed and while open. */
export interface OpenRowWords {
  show: string;
  hide: string;
}

/** The two words and the chevron, as the accordion item's (`AccordionItem`), at the row's end. */
function wordsBeside(id: string, words: OpenRowWords, chevron: Part, recipes: RecipeMap): Part {
  const word = (name: keyof OpenRowWords, className: string) => {
    const part = taggedText(`${id}-${name}`, words[name], className, recipes, "span");
    // The words are decoration: screen readers hear the open state of the `<details>` itself.
    recipes[part.id] = { className, tag: "span", attributes: { "aria-hidden": "true" } };
    return part;
  };
  const children = [word("show", EASY_SHOW_WORD_CLASS), word("hide", EASY_HIDE_WORD_CLASS), chevron];
  return taggedBox(`${id}-words`, "span", `ml-auto ${EASY_WORDS_CLASS}`, children, recipes);
}

/**
 * One row that opens on a tap or from the keyboard with no script (RS-UI-V05): a `<details>` whose whole `<summary>` is the
 * target, with a decorative chevron after `summary` (and the easy words beside it, when given), over a panel holding `panel`.
 */
export function openRow(id: string, summary: Part[], panel: Part[], classes: OpenRowClasses, recipes: RecipeMap, words?: OpenRowWords): Part {
  const chevron = glyphPart(`${id}-chevron`, "chevron-down", OPEN_ROW_CHEVRON_CLASS, true, recipes);
  const end = words ? wordsBeside(id, words, chevron, recipes) : chevron;
  const head = taggedBox(`${id}-summary`, "summary", classes.summary, [...summary, end], recipes);
  const body = taggedBox(`${id}-panel`, "div", classes.panel, panel, recipes);
  return taggedBox(id, "details", classes.row, [head, body], recipes);
}
