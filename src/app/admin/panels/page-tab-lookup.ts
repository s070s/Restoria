/**
 * The button of page `slug` (`data-page-slug`) under `root`. Found by comparing the attribute's value, never by
 * putting the slug into a selector: `Page.slug` is any string, and a quote or a backslash in one made
 * `[data-page-slug="…"]` a SyntaxError that took the editor down (EDITOR-SHELL-09).
 */
export function findPageTab(root: ParentNode | null | undefined, slug: string): HTMLElement | null {
  if (!root) return null;
  for (const button of root.querySelectorAll<HTMLElement>("[data-page-slug]")) {
    if (button.dataset.pageSlug === slug) return button;
  }
  return null;
}

/**
 * Scrolls page `slug`'s tab into view, sideways only as far as needed. A page chosen from Ctrl K, a preview link or
 * an undo changes the active tab without touching the strip, and on a phone the strip has no scrollbar (EDITOR-SHELL-10).
 */
export function revealPageTab(root: ParentNode | null | undefined, slug: string | undefined): void {
  if (slug === undefined) return;
  findPageTab(root, slug)?.scrollIntoView({ inline: "nearest", block: "nearest" });
}
