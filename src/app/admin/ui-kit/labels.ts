/**
 * Greek labels the editor's frame shares between its parts (plan 62 Phase 5): written once here so the task bar,
 * the toolbar, the command search and the tests name a control the same way. Shown through `ui()`; English in
 * `src/lib/ui-text/en/common.ts`.
 */

/** The task bar's «⋯» menu: the site, view and help commands that have no control of their own. */
export const MORE_LABEL = "Περισσότερα";

/** The «▾» beside «Δημοσίευση»: the menu of the other publishing commands. */
export const PUBLISH_OPTIONS_LABEL = "Επιλογές δημοσίευσης";

/** The toolbar's popover with the page's sections in order. */
export const OUTLINE_LABEL = "Ενότητες";

/** The toolbar's settings button, also a command search action (one source for its name). */
export const SITE_SETTINGS_LABEL = "Ρυθμίσεις ιστότοπου";
/** The short word of that button between 600 and 1199 px, where the long one does not fit beside the page strip (its name stays the long one). */
export const SITE_SETTINGS_SHORT_LABEL = "Ρυθμίσεις";

/** The command search's title and its box's name. */
export const COMMAND_SEARCH_LABEL = "Αναζήτηση εντολών";

/** The copy buttons (a command to run, a read-only value): the name, the word said when it worked, and how long that stays. */
export const COPY_LABEL = "Αντιγραφή";
export const COPIED_LABEL = "Αντιγράφηκε";
export const COPIED_MS = 2000;
