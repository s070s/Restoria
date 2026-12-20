import { foldText } from "@/lib/text-fold";
import { SITE_GROUP_LABELS, type EditorTab, type SiteGroup } from "../editor-context";

/** One card of «Ρυθμίσεις ιστότοπου»: a group of the site's own data, or one of the former tabs. */
export type SettingsCardId = SiteGroup | "style" | "media" | "forms" | "blocks";

interface SettingsCard {
  id: SettingsCardId;
  /** The card's title and its index entry (Greek; shown through `ui()`). */
  label: string;
}

/**
 * The cards of «Ρυθμίσεις ιστότοπου», top to bottom (plan 62 Phase 5, PHASE5 §1.3; reordered by RS-UX-FIX-08, UX-027): by how
 * often an Owner opens them — the practice's own data first («Ιατρείο», where the sheet opens), then the contact data, the
 * identity and the online presence, the rating, the look and the libraries, and the rarely needed settings last. The
 * announcement is near the end: it has its own button in the task bar. The command search lists one entry per card
 * (`buildEditorCommands`).
 */
export const SETTINGS_CARDS: readonly SettingsCard[] = [
  { id: "practice", label: SITE_GROUP_LABELS.practice },
  { id: "contact", label: SITE_GROUP_LABELS.contact },
  { id: "identity", label: SITE_GROUP_LABELS.identity },
  { id: "presence", label: SITE_GROUP_LABELS.presence },
  { id: "rating", label: SITE_GROUP_LABELS.rating },
  { id: "style", label: "Στυλ" },
  { id: "media", label: "Πολυμέσα" },
  { id: "forms", label: "Φόρμες" },
  { id: "blocks", label: "Κοινές ενότητες" },
  { id: "chrome", label: SITE_GROUP_LABELS.chrome },
  { id: "mobileBar", label: SITE_GROUP_LABELS.mobileBar },
  { id: "announcement", label: SITE_GROUP_LABELS.announcement },
  { id: "advanced", label: SITE_GROUP_LABELS.advanced },
];

/** The cards that were tabs of their own before the sheet; each still has its `EditorTab` id. */
const TAB_CARDS: ReadonlySet<SettingsCardId> = new Set<SettingsCardId>(["style", "media", "forms", "blocks"]);

/** Whether card `id` is one of the site's data groups (`SITE_GROUP_LABELS`), which carry `data-site-group` too. */
export function isSiteGroupCard(id: SettingsCardId): id is SiteGroup {
  return !TAB_CARDS.has(id);
}

/** The DOM id of card `id` (`<section id="site-settings-<id>">`), the target of the index and of a jump. */
export function settingsCardElementId(id: SettingsCardId): string {
  return `site-settings-${id}`;
}

/**
 * The card a settings tab opens at: the old tab's own card for Στυλ · Πολυμέσα · Φόρμες · «Κοινές ενότητες», the first card («Ιατρείο») for
 * «Ιστότοπος» (a group asked for by a focus request wins over it), none for «Σελίδες» (the sheet is closed then).
 */
export function cardOfTab(tab: EditorTab): SettingsCardId | null {
  if (tab === "pages") return null;
  if (tab === "site") return SETTINGS_CARDS[0].id;
  return tab;
}

/** What decides whether a card of the sheet is open (see `isCardOpen`). */
interface CardOpenState {
  /** The tests that read the whole sheet at once. */
  allCardsOpen: boolean;
  /** A search is typed: every card is drawn, to be read. */
  searching: boolean;
  /** The one open card of the accordion. */
  openCard: SettingsCardId | null;
  /** The cards a heading was clicked shut on while searching. */
  closedInSearch: ReadonlySet<SettingsCardId>;
}

/** Whether card `id` is open: all of them while searching (except those closed by hand), else the accordion's one card. */
export function isCardOpen(id: SettingsCardId, state: CardOpenState): boolean {
  if (state.allCardsOpen) return true;
  if (state.searching) return !state.closedInSearch.has(id);
  return state.openCard === id;
}

/** `closed` with card `id` added, or taken out when it is in (a heading clicked during a search); a new set, as React state needs. */
export function toggledInSearch(closed: ReadonlySet<SettingsCardId>, id: SettingsCardId): Set<SettingsCardId> {
  const next = new Set(closed);
  if (!next.delete(id)) next.add(id);
  return next;
}

/**
 * Whether the settings sheet makes the editor's bar inert: the full modal sheet does; the panel beside the preview
 * (not modal) leaves the bar live, so the bar's own notice and alert are the ones to read there.
 */
export function sheetCoversBar(sheetOpen: boolean, panelBesidePreview: boolean): boolean {
  return sheetOpen && !panelBesidePreview;
}

/** What a search found in one matching card: its heading, a field label (label, legend, summary, h4), or only help text. */
interface CardHit {
  id: SettingsCardId;
  headingHit: boolean;
  labelHit: boolean;
}

/** The card a search brings into view: the first whose heading matches, else the first whose field label matches, else the first that matched at all; null for none. */
export function preferredMatch(cards: readonly CardHit[]): SettingsCardId | null {
  const chosen = cards.find((card) => card.headingHit) ?? cards.find((card) => card.labelHit) ?? cards[0];
  return chosen ? chosen.id : null;
}

/**
 * Whether a card whose shown text is `text` matches «Αναζήτηση ρυθμίσεων…»: every typed word is in it, with case,
 * accents and a final «ς» ignored (`foldText`). Field labels, hints and option names are all text of the card, so
 * «τηλέφωνο» finds «Επικοινωνία & ωράριο». A blank query matches every card.
 */
export function textMatchesQuery(text: string, query: string): boolean {
  const words = foldText(query).split(" ").filter(Boolean);
  const folded = foldText(text);
  return words.every((word) => folded.includes(word));
}
