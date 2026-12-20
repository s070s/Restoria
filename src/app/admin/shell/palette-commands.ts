import type { FinderSource, FinderTarget } from "@/lib/editor-finder";
import type { MenuDef } from "../menubar";
import type { PaletteCommand } from "@/lib/command-search";
import { formerNamesIn } from "@/lib/editor-glossary";
import { ui } from "@/lib/ui-text";
import { SITE_GROUP_LABELS } from "../editor-context";

/**
 * The command search's entries (Ctrl K, plan 62 Phase 5): one list of everything the editor can do or open, built
 * from the very sources the screen draws — the «Περισσότερα» menu's groups (`editorMenus`), the settings sheet's
 * cards, the pages and their sections, and the single settings «Αναζήτηση…» used to find (`finder-settings.ts`).
 * Pure, so `palette-commands.test.ts` proves that every menu item, card and page has an entry.
 */

/** A card of «Ρυθμίσεις ιστότοπου», as `SETTINGS_CARDS` lists it. */
interface SettingsCardEntry {
  id: string;
  label: string;
}

interface EditorCommandSources {
  /** The «Περισσότερα» menu's groups (`editorMenus`). */
  menus: readonly MenuDef[];
  /** Actions the screen shows as buttons of its own («Ενότητες», «Ρυθμίσεις ιστότοπου»…), listed first. */
  actions: readonly PaletteCommand[];
  /** The settings sheet's cards, in its order. */
  cards: readonly SettingsCardEntry[];
  /** Opens the settings sheet at card `id`. */
  openCard: (id: string) => void;
  /** The pages, their sections and the single settings (`finderSource`); its groups and tabs are not used. */
  places: FinderSource;
  /** Goes to a page, a section or a single setting. */
  goTo: (target: FinderTarget) => void;
}

/** The words a card is also found by: the sheet's name, so «ρυθμίσεις» lists every card. */
const CARD_KEYWORDS: readonly string[] = ["Ρυθμίσεις ιστότοπου"];

/**
 * More words a card is found by (its heading alone misses what the Owner calls the thing: «γραμματοσειρά» for «Στυλ»,
 * «διακοπές» for «Επικοινωνία», «εικόνες» for «Πολυμέσα»; AUD-09-e-002).
 */
const CARD_KEYWORDS_BY_ID: Readonly<Record<string, readonly string[]>> = {
  style: ["Γραμματοσειρά", "Γραμματοσειρές", "Στυλ κειμένου", "Χρώματα"], // ui-text-keep: match keys, never shown
  media: ["Εικόνες", "Φωτογραφίες", "Αρχεία"], // ui-text-keep: match keys, never shown
  contact: ["Διακοπές", "Κλειστό", "Αργίες", "Δευτέρα", "Τρίτη", "Τετάρτη", "Πέμπτη", "Παρασκευή", "Σάββατο", "Κυριακή"], // ui-text-keep: match keys, never shown
};

/** The closures block of the contact card: it has no entry among the single settings, so it is listed here by its own heading. */
const CLOSURES_LABEL = "Κλειστό για διακοπές";
const CLOSURES_PATH = "contact.closures";

/** Every item of the «Περισσότερα» menu as an action, its shortcut shown and a disabled one kept (and said) disabled. */
function menuCommands(menus: readonly MenuDef[]): PaletteCommand[] {
  const commands: PaletteCommand[] = [];
  for (const menu of menus) {
    for (const item of menu.items) {
      commands.push({
        id: menuCommandId(menu.label, item.id ?? item.label),
        group: "actions",
        label: item.label,
        keywords: item.group ? [menu.label, item.group] : [menu.label],
        shortcut: item.shortcut?.text,
        disabled: item.disabled,
        hint: item.hint,
        start: !item.disabled,
        run: item.onSelect,
      });
    }
  }
  return commands;
}

/** The id of a menu item's entry: its group and its own id (or label). */
export function menuCommandId(menuLabel: string, itemKey: string): string {
  return `menu:${menuLabel}:${itemKey}`;
}

function cardCommands(cards: readonly SettingsCardEntry[], openCard: (id: string) => void): PaletteCommand[] {
  return cards.map((card) => ({ id: `card:${card.id}`, group: "settings", label: card.label, keywords: [...CARD_KEYWORDS, ...(CARD_KEYWORDS_BY_ID[card.id] ?? [])], run: () => openCard(card.id) }));
}

function settingCommands(places: FinderSource, goTo: (target: FinderTarget) => void): PaletteCommand[] {
  const site = (places.settings ?? []).map(
    (setting): PaletteCommand => ({
      id: `setting:${setting.path}`,
      group: "settings",
      label: setting.label,
      keywords: [setting.groupLabel, ...formerNamesIn(setting.label)],
      hint: setting.groupLabel,
      run: () => goTo({ kind: "setting", group: setting.group, field: setting.path }),
    }),
  );
  const page = (places.pageSettings ?? []).map(
    (setting): PaletteCommand => ({
      id: `page-setting:${setting.slug}:${setting.path}`,
      group: "settings",
      label: setting.label,
      keywords: [setting.pageName, "Ρυθμίσεις σελίδας", ...formerNamesIn(setting.label)],
      hint: ui("Σελίδα «{name}»", { name: setting.pageName }),
      run: () => goTo({ kind: "page-setting", slug: setting.slug, name: setting.pageName, field: setting.path }),
    }),
  );
  const closures: PaletteCommand = {
    id: `setting:${CLOSURES_PATH}`,
    group: "settings",
    label: CLOSURES_LABEL,
    keywords: CARD_KEYWORDS_BY_ID.contact,
    hint: SITE_GROUP_LABELS.contact,
    run: () => goTo({ kind: "setting", group: "contact", field: CLOSURES_PATH }),
  };
  return [...site, closures, ...page];
}

function pageCommands(places: FinderSource, goTo: (target: FinderTarget) => void): PaletteCommand[] {
  return places.pages.map((page) => ({
    id: `page:${page.slug}`,
    group: "pages",
    label: page.name,
    keywords: [`/${page.slug}`],
    start: true,
    run: () => goTo({ kind: "page", slug: page.slug, name: page.name }),
  }));
}

/** The sections of every page, the active page's first (they are what the Owner most likely wants). */
function sectionCommands(places: FinderSource, goTo: (target: FinderTarget) => void): PaletteCommand[] {
  const active = places.pages.filter((page) => page.slug === places.activeSlug);
  const others = places.pages.filter((page) => page.slug !== places.activeSlug);
  return [...active, ...others].flatMap((page) =>
    page.sections.map(
      (section): PaletteCommand => ({
        id: `section:${page.slug}:${section.key}`,
        group: "sections",
        label: section.name,
        keywords: [page.name],
        // The start list shows the active page's sections; a section of another page says which page it is on.
        hint: page.slug === places.activeSlug ? undefined : page.name,
        start: page.slug === places.activeSlug,
        run: () => goTo({ kind: "section", slug: page.slug, key: section.key }),
      }),
    ),
  );
}

/** Every entry of the editor's command search, in the order an empty search lists them. */
export function buildEditorCommands(sources: EditorCommandSources): PaletteCommand[] {
  const { menus, actions, cards, openCard, places, goTo } = sources;
  return [
    ...actions.map((action) => ({ ...action, start: true })),
    ...menuCommands(menus),
    ...cardCommands(cards, openCard),
    ...settingCommands(places, goTo),
    ...pageCommands(places, goTo),
    ...sectionCommands(places, goTo),
  ];
}
