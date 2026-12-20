import { ariaKeyShortcuts, shortcutLabel } from "@/lib/editor-shortcuts";
import { publishClickTarget } from "@/lib/task-bar-copy";
import type { Locale } from "@/lib/types";
import type { UiLanguage } from "@/lib/ui-text";
import type { SectionCommand } from "../editor-context";
import { siteItemDisabled, siteItemHint, type EditorApi, type SiteCommands, type SiteMenuItem } from "../host";
import { DEVICE_LABELS, DEVICES, type PreviewDevice } from "../live-preview";
import type { MenuCommand, MenuDef, MenuShortcut } from "../menubar";
import type { EditorShortcut } from "../preview/protocol";
import type { OpenDialog } from "./shell-types";

/**
 * What the editor's commands depend on: stable callbacks and plain facts, so a keystroke in a field changes none
 * of them. The same facts build «Περισσότερα» (`more-menu.tsx`) and the command search (`palette-commands.ts`).
 */
export interface EditorMenuFacts {
  mac: boolean;
  readOnly: boolean;
  commands: SiteCommands | undefined;
  editorApi: EditorApi;
  siteName: string | null | undefined;
  onRenamed: (name: string) => void;
  onSave: () => void;
  /** A problem of the document blocks publishing: the host's publishing items are held back too (`siteItemDisabled`). */
  publishBlocked: boolean;
  /** The sentence that says why (`usePublishGates`): the second line of an item it holds back. */
  publishBlockedReason?: string | null;
  openDialog: (dialog: OpenDialog) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  sectionCommand: (command: SectionCommand, index?: number) => void;
  hasActivePage: boolean;
  canRestructure: boolean;
  selectedIndex: number;
  sectionCount: number;
  selectedHidden: boolean;
  canToggleHidden: boolean;
  /** Why the selected section cannot be deleted or hidden (the last visible one of the home or a legal page), or null. */
  lockReason: string | null;
  insertAt: number;
  isPhone: boolean;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Whether the site has a second text language to switch to: a Greek-only site lists no «Ελληνικά»/«English» (UXF2 V3-5). */
  textLanguageShown: boolean;
  device: PreviewDevice;
  setDevice: (device: PreviewDevice) => void;
  showOutlines: boolean;
  toggleOutlines: () => void;
  advanced: boolean;
}

/** The site's own items (new, open, copy, rename), only when the host gives its commands. */
function siteItems(facts: EditorMenuFacts): { first: MenuCommand[]; middle: MenuCommand[]; last: MenuCommand[] } {
  const { commands, editorApi, siteName, onRenamed } = facts;
  if (!commands) return { first: [], middle: [], last: [] };
  // The control plane's own actions for this site (the delivery guide, the client's record), after «Μετονομασία…».
  const siteActions: MenuCommand[] = (commands.siteActions ?? []).map((item) => ({
    label: item.label,
    disabled: item.disabled === true,
    onSelect: () => item.onSelect(editorApi),
  }));
  return {
    first: [
      { label: "Νέος ιστότοπος…", onSelect: () => commands.newSite(editorApi) },
      { label: "Άνοιγμα…", onSelect: () => commands.openSite(editorApi) },
    ],
    middle: [
      // A read-only site's task bar has «Διπλότυπο ιστότοπου…» as its primary button (RS-UX-REDUNDANT RD-04); an editable site's only place is here.
      { label: "Διπλότυπο ιστότοπου…", onSelect: () => commands.duplicateSite(editorApi), paletteOnly: facts.readOnly },
      {
        label: "Μετονομασία…",
        onSelect: () =>
          void commands.renameSite().then((name) => {
            if (!name || name === siteName) return;
            onRenamed(name);
          }),
      },
      ...siteActions,
    ],
    // The way back first, the move to the trash last and apart (UXF2 V3-4: it sat right above «Κλείσιμο»; it has a confirm dialog besides).
    last: [
      // The task bar's back button is always on screen (RS-UX-REDUNDANT RD-03): only Ctrl K lists it.
      { label: "Πίσω στους ιστότοπούς μου", onSelect: () => commands.close(editorApi), separatorBefore: true, paletteOnly: true },
      { label: "Μεταφορά ιστότοπου στον κάδο…", onSelect: () => commands.deleteSite(editorApi), separatorBefore: true, danger: true },
    ],
  };
}

function fileItems(facts: EditorMenuFacts, shortcut: (action: EditorShortcut) => MenuShortcut): MenuCommand[] {
  const { commands, editorApi, readOnly, onSave, openDialog, publishBlocked, publishBlockedReason } = facts;
  const site = siteItems(facts);
  // Plan 35: the host's publishing items, as one group after «Ιστορικό εκδόσεων…».
  const publishing: MenuCommand[] = (commands?.publishing ?? []).map((item, index) => ({
    label: item.label,
    disabled: siteItemDisabled(item, publishBlocked),
    hint: siteItemHint(item, publishBlocked, publishBlockedReason),
    // «Δημοσίευση» goes the way the bar's button goes (`runPublish`, V3-7).
    onSelect: () => (item.publishes === true ? runPublish(item, commands, editorApi) : item.onSelect(editorApi)),
    separatorBefore: index === 0,
    // They live in the menu of the publish button (`publishMenuItems`); the command search still lists them.
    paletteOnly: true,
  }));
  return [
    ...site.first,
    { label: "Αποθήκευση", onSelect: onSave, disabled: readOnly, shortcut: shortcut("save"), separatorBefore: Boolean(commands) },
    ...site.middle,
    { label: "Ιστορικό εκδόσεων…", onSelect: () => openDialog({ kind: "history" }) },
    { label: "Τυχαία παραλλαγή ιστότοπου…", onSelect: () => openDialog({ kind: "variation" }), disabled: readOnly },
    ...publishing,
    ...site.last,
  ];
}

/** Every command here has a control on screen (↶ ↷, the sections' own toolbar, «Ενότητες»): only Ctrl K lists them. */
function editItems(facts: EditorMenuFacts, shortcut: (action: EditorShortcut) => MenuShortcut): MenuCommand[] {
  const { undo, redo, canUndo, canRedo, openDialog, sectionCommand, readOnly, hasActivePage, canRestructure } = facts;
  const { selectedIndex, sectionCount, selectedHidden, canToggleHidden, lockReason, insertAt } = facts;
  const commands: MenuCommand[] = [
    { label: "Αναίρεση", onSelect: undo, disabled: !canUndo, shortcut: shortcut("undo") },
    { label: "Επανάληψη", onSelect: redo, disabled: !canRedo, shortcut: shortcut("redo") },
    { label: "Προσθήκη ενότητας…", onSelect: () => openDialog({ kind: "insert", at: insertAt }), disabled: readOnly || !hasActivePage, separatorBefore: true },
    { label: "Διπλότυπο ενότητας", onSelect: () => sectionCommand("duplicate"), disabled: !canRestructure, shortcut: shortcut("duplicate") },
    { label: "Μετακίνηση πάνω", onSelect: () => sectionCommand("move-up"), disabled: !canRestructure || selectedIndex === 0, shortcut: shortcut("move-up") },
    {
      label: "Μετακίνηση κάτω",
      onSelect: () => sectionCommand("move-down"),
      disabled: !canRestructure || selectedIndex >= sectionCount - 1,
      shortcut: shortcut("move-down"),
    },
    {
      label: selectedHidden ? "Εμφάνιση ενότητας" : "Απόκρυψη ενότητας",
      id: "toggle-hidden",
      onSelect: () => sectionCommand("toggle-hidden"),
      disabled: !canToggleHidden,
      hint: lockReason ?? undefined,
      shortcut: shortcut("toggle-hidden"),
    },
    {
      label: "Διαγραφή ενότητας",
      onSelect: () => sectionCommand("delete"),
      disabled: !canRestructure || lockReason !== null,
      hint: lockReason ?? undefined,
      shortcut: shortcut("delete"),
    },
  ];
  return commands.map((command) => ({ ...command, paletteOnly: true }));
}

function viewItems(facts: EditorMenuFacts, shortcut: (action: EditorShortcut) => MenuShortcut): MenuCommand[] {
  const { isPhone, locale, setLocale, textLanguageShown, device, setDevice, showOutlines, toggleOutlines } = facts;
  // A phone shows the site-text ΕΛ/EN pills in the toolbar row; the command search lists them too (not on a Greek-only site).
  const languages: MenuCommand[] = isPhone && textLanguageShown
    ? (["el", "en"] as const).map((option) => ({
        label: option === "el" ? "Ελληνικά" : "English",
        id: "locale-" + option,
        kind: "radio",
        checked: locale === option,
        group: "Γλώσσα",
        onSelect: () => setLocale(option),
        paletteOnly: true, // the toolbar's «ΕΛ» «EN» pills are on screen on a phone
      }))
    : [];
  const devices: MenuCommand[] = DEVICES.map((option) => ({
    label: DEVICE_LABELS[option],
    kind: "radio",
    checked: device === option,
    group: "Συσκευή προεπισκόπησης",
    onSelect: () => setDevice(option),
    separatorBefore: isPhone && option === DEVICES[0],
    paletteOnly: true, // the toolbar's device switch is always on screen
  }));
  return [
    ...languages,
    ...devices,
    { label: "Περιγράμματα ενοτήτων", kind: "checkbox", checked: showOutlines, onSelect: toggleOutlines, separatorBefore: true },
  ];
}

function helpItems(facts: EditorMenuFacts, shortcut: (action: EditorShortcut) => MenuShortcut): MenuCommand[] {
  const { openDialog, advanced } = facts;
  return [
    // The help is a task list ending in the handover guide; it leads the «Βοήθεια» group, where the Owner looks for help (UXF2 V3-4, moved from beside «Οδηγός παράδοσης…» of UXF-30).
    { label: GUIDE_MENU_LABEL, onSelect: () => openDialog({ kind: "guide" }) },
    { label: "Συντομεύσεις πληκτρολογίου…", onSelect: () => openDialog({ kind: "shortcuts" }), shortcut: shortcut("shortcuts") },
    ...(advanced ? [{ label: "Δεδομένα JSON…", onSelect: () => openDialog({ kind: "json" }) }] : []),
  ];
}

/** The name of the «Προβολή» group, after which a narrow task bar's preference switches are listed. */
const VIEW_MENU = "Προβολή";
/** The group of those preference switches: its own heading, not «Προβολή» again (UXF2 V3-4). */
const PREFERENCES_MENU = "Προτιμήσεις";

/** The help's title and its menu item: the job, from the example to the publish (UXF-30; «παράδειγμα», UXF2-B8-D B8-27). */
export const GUIDE_LABEL = "Βοήθεια: από το παράδειγμα στη δημοσίευση";
/** The same words as the menu item, which opens that dialog (UXF-42, R-182: «…» = opens a dialog). */
export const GUIDE_MENU_LABEL = "Βοήθεια: από το παράδειγμα στη δημοσίευση…";

/** The help's four steps, in order: fill the details, check «Τι λείπει πριν τη δημοσίευση», publish, hand over. */
export const GUIDE_STEP_TEXTS = [
  "Συμπληρώστε τα στοιχεία: όνομα, επικοινωνία, ωράριο και φωτογραφίες.",
  "Ανοίξτε το «Τι λείπει πριν τη δημοσίευση» και διορθώστε ό,τι τη σταματά.",
  "Πατήστε «Δημοσίευση» και περιμένετε να ανέβει ο ιστότοπος.",
  "Παραδώστε τον ιστότοπο στον πελάτη με τον οδηγό παράδοσης.",
] as const;

/** One step of the help's task list: what to do, and the link that does it (absent where the site does not offer it). */
export interface GuideStep {
  text: string;
  action?: { label: string; run: () => void };
}

/**
 * The help's four steps (fill the details, check «Τι λείπει», publish, hand over), each linked to the command that does
 * it. A read-only site has no links; a step whose command the host does not give is a plain sentence.
 */
export function guideSteps(options: {
  openSettings: () => void;
  commands: SiteCommands | undefined;
  editorApi: EditorApi;
  readOnly: boolean;
  publishBlocked: boolean;
}): GuideStep[] {
  const { openSettings, commands, editorApi, readOnly, publishBlocked } = options;
  const linked = !readOnly;
  const publish = (commands?.publishing ?? []).find((item) => item.publishes === true);
  const handover = commands?.siteActions?.find((item) => item.handover === true);
  const missing = commands?.missing;
  const [fill, check, publishText, handoverText] = GUIDE_STEP_TEXTS;
  return [
    { text: fill, action: linked ? { label: "Ρυθμίσεις ιστότοπου", run: openSettings } : undefined },
    { text: check, action: linked && missing ? { label: "Τι λείπει πριν τη δημοσίευση…", run: () => missing.open(editorApi) } : undefined },
    {
      text: publishText,
      action: linked && publish && !siteItemDisabled(publish, publishBlocked) ? { label: publish.label, run: () => runPublish(publish, commands, editorApi) } : undefined,
    },
    { text: handoverText, action: linked && handover && handover.disabled !== true ? { label: handover.label, run: () => handover.onSelect(editorApi) } : undefined },
  ];
}

/** The task bar's preference switches (Γλώσσα επεξεργαστή, theme), for «Περισσότερα» when the bar has no room for them. */
interface BarPreferences {
  uiLanguage: UiLanguage;
  setUiLanguage: (language: UiLanguage) => void;
  darkTheme: boolean;
  toggleTheme: () => void;
}

/**
 * The same switches as menu items, with the language written out («Γλώσσα επεξεργαστή: English», «Σκούρο θέμα»): a task bar
 * under 1600 px shows them here instead (`TASKBAR_PREFERENCES_IN_MENU_QUERY`). The site-text switch «ΕΛ» «EN» is never
 * listed: it is on the bar from 1200 px and in the toolbar row under it (`TASKBAR_TEXTS_IN_TOOLBAR_QUERY`).
 */
export function preferenceItems(preferences: BarPreferences): MenuCommand[] {
  const { uiLanguage, setUiLanguage, darkTheme, toggleTheme } = preferences;
  const menuItems: MenuCommand[] = (["el", "en"] as const).map((option) => ({
    label: option === "el" ? "Γλώσσα επεξεργαστή: Ελληνικά" : "Γλώσσα επεξεργαστή: English",
    id: "ui-language-" + option,
    kind: "radio",
    checked: uiLanguage === option,
    group: "Γλώσσα επεξεργαστή",
    onSelect: () => setUiLanguage(option),
    separatorBefore: option === "el",
  }));
  const theme: MenuCommand = { label: "Σκούρο θέμα", id: "dark-theme", kind: "checkbox", checked: darkTheme, onSelect: toggleTheme, separatorBefore: true };
  return [...menuItems, theme];
}

/** The menus with the preference items as a group of their own, «Προτιμήσεις», right after «Προβολή». */
export function withPreferenceItems(menus: readonly MenuDef[], items: MenuCommand[]): MenuDef[] {
  return menus.flatMap((menu) => (menu.label === VIEW_MENU ? [menu, { label: PREFERENCES_MENU, items }] : [menu]));
}

/**
 * The editor's commands in four groups (Ιστότοπος · Επεξεργασία · Προβολή · Βοήθεια), as plain data: the command
 * search lists every one of them, «Περισσότερα» and the publish button's menu draw the ones without a control of
 * their own (one source, plan 62 Phase 5, plan 64).
 */
export function editorMenus(facts: EditorMenuFacts): MenuDef[] {
  const shortcut = (action: EditorShortcut): MenuShortcut => ({ text: shortcutLabel(action, facts.mac), aria: ariaKeyShortcuts(action, facts.mac) });
  return [
    { label: "Ιστότοπος", items: fileItems(facts, shortcut) },
    { label: "Επεξεργασία", items: editItems(facts, shortcut) },
    { label: VIEW_MENU, items: viewItems(facts, shortcut) },
    { label: "Βοήθεια", items: helpItems(facts, shortcut) },
  ];
}

/**
 * The groups as one menu's items, without the commands that have a control on screen (`paletteOnly`): the first item
 * of each group carries the group's heading («Ιστότοπος», «Προβολή», «Βοήθεια»), and a separator stands between two
 * groups, never first, last or doubled. A group left empty is skipped; two groups of one name share one heading.
 */
export function flattenMenus(menus: readonly MenuDef[]): MenuCommand[] {
  const items: MenuCommand[] = [];
  let lastHeading: string | null = null;
  for (const menu of menus) {
    const shown = menu.items.filter((item) => !item.paletteOnly);
    shown.forEach((item, index) => {
      if (index > 0) {
        items.push(item);
        return;
      }
      const heading = menu.label === lastHeading ? undefined : menu.label;
      lastHeading = menu.label;
      items.push(items.length > 0 ? { ...item, separatorBefore: true, heading } : { ...item, heading });
    });
  }
  return items;
}

/**
 * «Δημοσίευση» from any place (the bar's button, Ctrl K, the help's step), so each gives the same result (V3-7): while
 * rows are missing it opens «Τι λείπει» first (they would stop the publish anyway; its lead says so), else it publishes.
 */
export function runPublish(publish: SiteMenuItem, commands: SiteCommands | undefined, editorApi: EditorApi): void {
  const missing = commands?.missing;
  if (missing && publishClickTarget(missing.count) === "missing") {
    missing.open(editorApi);
    return;
  }
  publish.onSelect(editorApi);
}

/** The menu of the publish button: the host's publishing commands except the one the button itself runs. */
export function publishMenuItems(facts: Pick<EditorMenuFacts, "commands" | "editorApi" | "publishBlocked" | "publishBlockedReason">): MenuCommand[] {
  const { commands, editorApi, publishBlocked, publishBlockedReason } = facts;
  return (commands?.publishing ?? [])
    .filter((item) => item.publishes !== true)
    .map((item) => ({ label: item.label, disabled: siteItemDisabled(item, publishBlocked), hint: siteItemHint(item, publishBlocked, publishBlockedReason), onSelect: () => item.onSelect(editorApi) }));
}
