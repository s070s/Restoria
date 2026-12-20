import type { RecipeTag } from "../recipes";
import type { Part } from "../schema";
import type { RecipeMap } from "./shared";

/*
 * Small pieces the wave-B presets share (plan 42 phase 3): a link around parts, words with no element of their own,
 * and a text drawn as a given element. Each adds its recipe to the preset's `recipes` while the tree is built.
 */

/**
 * `children` inside a link (`ActionLink`: another site in a new tab when `newTab`), or inside a plain `<span>` when
 * there is no link. The link is drawn as given: the section made it safe where it read it. `ariaLabel` names a link
 * whose words alone would read alike (the reviews' platform links); a new tab adds its notice to that name.
 */
export function linkedBox(id: string, href: string | null, newTab: boolean, className: string, children: Part[], recipes: RecipeMap, ariaLabel?: string): Part {
  if (!href) {
    recipes[id] = { className, tag: "span" };
    return { id, kind: "box", children };
  }
  recipes[id] = ariaLabel ? { className, tag: "a", newTab, ariaLabel } : { className, tag: "a", newTab };
  return { id, kind: "box", props: { link: { type: "link", href } }, children };
}

/** Words with no element of their own (a label before its value, a separator), drawn exactly as given. */
export function wordsPart(id: string, words: string, recipes: RecipeMap): Part {
  recipes[id] = { className: "", tag: "fragment" };
  return { id, kind: "text", props: { role: "paragraph", text: words } };
}

/** A text drawn as `tag` with `className` (a `<p>` when no tag is given), even when it is empty. */
export function taggedText(id: string, words: string, className: string, recipes: RecipeMap, tag?: RecipeTag): Part {
  recipes[id] = tag ? { className, tag } : className;
  return { id, kind: "text", props: { role: "paragraph", text: words } };
}

/** A box drawn as `tag` with `className` (no class at all when it is empty). */
export function taggedBox(id: string, tag: RecipeTag, className: string, children: Part[], recipes: RecipeMap): Part {
  recipes[id] = { className, tag };
  return { id, kind: "box", children };
}
