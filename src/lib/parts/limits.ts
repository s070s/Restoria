/**
 * The part trees' limits (plan 42 phase 2, DESIGN-PHASES-2-5 §2.8): one source for the schema, the renderer, the
 * editor and its messages. They keep a build fast and an editor page light; a tree past one is refused by the
 * schema, and the renderer never draws more than these allow.
 */
export const PARTS_LIMITS = {
  /** Levels of nesting below the root box (the root is level 1). */
  maxDepth: 8,
  /** Parts in one tree, the root and every list template counted once. */
  maxPartsPerTree: 120,
  /** Lists in one tree. */
  maxListsPerTree: 6,
  /** Items one list draws (its own items, or the first ones of the site's data). */
  maxListItems: 50,
  /** Parts one page draws after every list is expanded. */
  maxDrawnPartsPerPage: 600,
  /** Characters of one text, per language. */
  maxTextLength: 4000,
  /** Saved components («Στοιχεία») one site may keep: its `blocks` entries of type `parts`. */
  maxSavedComponents: 40,
  /** Characters of one part id: short, because it is stored on every part and in instance overrides. */
  maxIdLength: 32,
  /** Characters of a saved component's name (one or two words, «Κάρτα γιατρού»). */
  maxComponentNameLength: 40,
  /** Characters of a library version's one-line note. */
  maxVersionNoteLength: 120,
} as const;

/** How deep `use` parts may nest (a component placing another): the tree depth limit. */
export const MAX_COMPONENT_NESTING = PARTS_LIMITS.maxDepth;
