import type { Part } from "./schema";

/*
 * Which stored part each drawn part comes from (plan 42 phase 4, the builder in the preview). `resolvePartTree`
 * gives every list copy and every placed component new ids (`-1`, `-2`, … for the items, `-<use id>` for a
 * component), so the preview could not tell which part of the stored tree a click landed on. This walks the stored
 * tree and the drawn tree side by side and names, for every drawn id, the stored part the editor selects:
 * - a part drawn as itself, or as one copy of a list's template, is that part (every item selects the template);
 * - everything a component draws is its `use` part (the component's own parts are edited where it is kept).
 * Pure: only the preview asks for it (`partsOrigins` in `section-data.ts`); the site never draws the marks.
 */

/** The children of a container part (none for any other kind). */
function childrenOf(part: Part): readonly Part[] {
  if (part.kind !== "box" && part.kind !== "list") return [];
  return part.children ?? [];
}

/** Every id of a drawn subtree. */
function drawnIds(part: Part, into: string[] = []): string[] {
  into.push(part.id);
  for (const child of childrenOf(part)) drawnIds(child, into);
  return into;
}

/** The drawn part of a `use` part: its component's root, whose id ends with the `use` part's own (suffixed) id. */
function drawnComponent(drawnSiblings: readonly Part[], useId: string): Part | undefined {
  return drawnSiblings.find((candidate) => candidate.id.endsWith(`-${useId}`));
}

/** Names `part` as the origin of every id of the drawn subtree `drawn`. */
function markSubtree(drawn: Part, part: Part, origins: Map<string, string>): void {
  for (const id of drawnIds(drawn)) origins.set(id, part.id);
}

/** Walks the drawn copies of a list's template: a component template is one `use` part, any other is walked per copy. */
function walkListCopies(template: Part, drawnCopies: readonly Part[], suffix: string, origins: Map<string, string>): void {
  drawnCopies.forEach((copy, index) => {
    if (template.kind === "use") markSubtree(copy, template, origins);
    else walk(template, copy, `${suffix}-${index + 1}`, origins);
  });
}

/** Walks one child of a stored container against the drawn children that carry the stored ids plus `suffix`. */
function walkChild(child: Part, drawnChildren: readonly Part[], suffix: string, origins: Map<string, string>): void {
  const id = child.id + suffix;
  if (child.kind === "use") {
    const component = drawnComponent(drawnChildren, id);
    if (component) markSubtree(component, child, origins);
    return;
  }
  const match = drawnChildren.find((candidate) => candidate.id === id);
  if (match) walk(child, match, suffix, origins);
}

/**
 * Walks stored part `stored` and the part it was drawn as, `drawn`, whose ids carry `suffix` (the list items'
 * numbers added on the way down).
 */
function walk(stored: Part, drawn: Part, suffix: string, origins: Map<string, string>) {
  origins.set(drawn.id, stored.id);
  const drawnChildren = childrenOf(drawn);
  if (stored.kind === "list") {
    const template = childrenOf(stored)[0];
    if (template) walkListCopies(template, drawnChildren, suffix, origins);
    return;
  }
  for (const child of childrenOf(stored)) walkChild(child, drawnChildren, suffix, origins);
}

/** Drawn part id → stored part id, for the tree `stored` drawn as `drawn` (`resolvePartTree`). */
export function partOrigins(stored: Part, drawn: Part): Map<string, string> {
  const origins = new Map<string, string>();
  walk(stored, drawn, "", origins);
  return origins;
}
