/**
 * Which item of a section a click in the preview landed on (plan 34, DESIGN §3.4/§3.5): the number the pick
 * carries (`PREVIEW_PICK.item`), which the editor answers by opening that row — of the section's own list
 * (the third gallery photo) or of the site's data it draws (the third service card, `DataSourceForm`).
 *
 * Nothing here knows a component; an item is found by the shape of the markup, first rule that applies:
 *
 * 1. an element the field marks numbered (`data-field-item`, an image row of a list);
 * 2. a carousel slide (`role="group"` with an `aria-roledescription`), else a list item (`<li>`): its position among the
 *    section's slides or list items;
 * 3. in a section that has neither — a grid of cards (`services`: `<div>`s), a row of chips (`expertise`,
 *    `insurance`: `<span>`s) — the **outermost** element around the click that stands among siblings of its
 *    own shape (same tag, same classes): its position among those. The outermost, because a card repeats
 *    things inside itself (five stars, two badges), and the card is the item.
 *
 * A click on anything else — the section's heading, its one-off blocks — names no item.
 *
 * DOM-free: `ItemNode` is the four members used, so a node test drives it with the real sections' markup
 * (`preview-items.test.ts`) and the sending end stays held to the receiving one (`dataItemTarget`).
 */

/** What the rules read: a DOM `Element`, or a test's parsed stand-in. */
export interface ItemNode {
  readonly tagName: string;
  readonly parentElement: ItemNode | null;
  readonly children: ArrayLike<ItemNode>;
  getAttribute(name: string): string | null;
}

/**
 * The attribute the field marks put on a numbered image (`inline-fields.ts`). The preview frame writes, clears
 * and looks it up by this name (`preview/PreviewApp.tsx`), so the mark and its reader cannot drift apart.
 */
export const FIELD_ITEM_ATTRIBUTE = "data-field-item";

/**
 * A carousel's parts (`Carousel`) by their roles, never by the words of `aria-roledescription`: those are in the page's
 * language («διαφάνεια» / "slide", SITE-007). A slide is the only `role="group"` that has a role description, the
 * track the only such `role="region"`. Also the selector the frame scrolls a slide into view with.
 */
export const SLIDE_SELECTOR = '[role="group"][aria-roledescription]';
const isCarouselPart = (node: ItemNode, role: string): boolean =>
  node.getAttribute("role") === role && node.getAttribute("aria-roledescription") !== null;

const isSlide = (node: ItemNode): boolean => isCarouselPart(node, "group");
const isListItem = (node: ItemNode): boolean => node.tagName.toLowerCase() === "li";

/** `target` and its ancestors below `slot`, innermost first; empty when `target` is not inside `slot`. */
function pathBelow(slot: ItemNode, target: ItemNode): ItemNode[] {
  const path: ItemNode[] = [];
  for (let node: ItemNode | null = target; node; node = node.parentElement) {
    if (node === slot) return path;
    path.push(node);
  }
  return [];
}

/** Every element under `root` that `matches`, in document order. */
function descendants(root: ItemNode, matches: (node: ItemNode) => boolean, found: ItemNode[] = []): ItemNode[] {
  for (const child of Array.from(root.children)) {
    if (matches(child)) found.push(child);
    descendants(child, matches, found);
  }
  return found;
}

/** `node` and the siblings of its shape — same tag, same `class` — in document order. */
function sameShape(node: ItemNode): ItemNode[] {
  const parent = node.parentElement;
  if (!parent) return [node];
  const tag = node.tagName;
  const classes = node.getAttribute("class") ?? "";
  return Array.from(parent.children).filter((sibling) => sibling.tagName === tag && (sibling.getAttribute("class") ?? "") === classes);
}

/**
 * The item of the section in `slot` that a click on `target` names (see the rules above), or `undefined`
 * when it names none, or `target` is outside `slot`.
 */
export function pickedItemIndex(slot: ItemNode, target: ItemNode): number | undefined {
  const path = pathBelow(slot, target);
  if (path.length === 0) return undefined;

  const marked = path.find((node) => node.getAttribute(FIELD_ITEM_ATTRIBUTE) !== null);
  if (marked) return Number(marked.getAttribute(FIELD_ITEM_ATTRIBUTE));

  for (const matches of [isSlide, isListItem]) {
    const hit = path.find(matches);
    if (hit) return descendants(slot, matches).indexOf(hit);
  }
  // A section with slides or list items says itself what its items are: a click beside them names none.
  if (descendants(slot, (node) => isSlide(node) || isListItem(node)).length > 0) return undefined;

  for (let depth = path.length - 1; depth >= 0; depth -= 1) {
    const alike = sameShape(path[depth]);
    if (alike.length > 1) return alike.indexOf(path[depth]);
  }
  return undefined;
}

/** A carousel's scrolling track (`Carousel`): its box holds it, and the controls, as children. */
const isTrack = (node: ItemNode): boolean => isCarouselPart(node, "region");

/**
 * Whether a click on `target` inside `slot` is on a carousel's own control — a button beside its track: an arrow, a
 * dot, a thumbnail or the pause button. A button inside the track (on a slide) is not one. The preview lets such a
 * click do its job, so the slides can be looked through in the editor (live test 2026-10-04).
 */
export function isCarouselControl(slot: ItemNode, target: ItemNode): boolean {
  const path = pathBelow(slot, target);
  const buttonAt = path.findIndex((node) => node.tagName.toLowerCase() === "button");
  if (buttonAt < 0) return false;
  const around = [...path.slice(buttonAt + 1), slot];
  if (around.some(isTrack)) return false;
  return around.some((node) => Array.from(node.children).some(isTrack));
}
