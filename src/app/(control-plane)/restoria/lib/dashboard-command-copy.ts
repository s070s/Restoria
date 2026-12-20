/**
 * The dashboard's command field «Βρείτε ιστότοπο ή ενέργεια…» (plan 62 Phase 5, option B, D1): Ctrl K or a click opens
 * the kit's command search over the header's commands (the «Νέος ιστότοπος…» and «Περισσότερα» menus, «Νέος
 * πελάτης…») and every site (opens its editor). The same lists the menus show, so search never holds a command the
 * page lacks. Pure, so a node test pins it.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import type { PaletteCommand } from "@/lib/command-search";
import { ui } from "@/lib/ui-text";

export const COMMAND_FIELD_LABEL = "Βρείτε ιστότοπο ή ενέργεια…";
/** The key shown beside the field, spelled as the editor spells it (Cmd K on a Mac works too). */
export const COMMAND_SHORTCUT_TEXT = "Ctrl+K";

/**
 * «Νέος ιστότοπος…» → «Από αρχείο…» (UXF-11, the one file door): opens «Νέος πελάτης…» at its file row, which reads a
 * quick-start file, a client file or the legacy intake JSON. It replaces the old intake page's entry.
 */
export const FROM_FILE_COMMAND_LABEL = "Από αρχείο…";
export const FROM_FILE_COMMAND_HINT = "Το αρχείο γρήγορης έναρξης από τον ιατρό, ή αρχείο πελάτη (JSON).";


/** A header command as the menus hold it (`MenuCommand`'s fields the search needs). */
export interface HeaderCommand {
  readonly id?: string;
  readonly label: string;
  readonly hint?: string;
  /** More words the search finds it by (an older or a sibling name), besides its label and hint. */
  readonly keywords?: readonly string[];
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}

interface CommandSite {
  readonly slug: string;
  readonly displayName: string;
  /** The site's state in words («Δημοσιευμένος», «Μόνο στον υπολογιστή»), shown with its folder name under the name (UXF-28). */
  readonly state?: string;
}

/** The header's commands (once each, by label) and then every site, which opens its editor. */
export function dashboardCommands(actions: readonly HeaderCommand[], sites: readonly CommandSite[], openSite: (slug: string) => void): PaletteCommand[] {
  const byLabel = new Map<string, PaletteCommand>();
  const commands: PaletteCommand[] = [];
  for (const action of actions) {
    const keywords = [...(action.hint ? [action.hint] : []), ...(action.keywords ?? [])];
    const listed = byLabel.get(action.label);
    if (listed) {
      // A command both a menu and Ctrl K hold is one row; the second listing's search words still find it.
      listed.keywords = [...(listed.keywords ?? []), ...keywords.filter((word) => !listed.keywords?.includes(word))];
      continue;
    }
    const command: PaletteCommand = {
      id: `action:${action.id ?? action.label}`,
      group: "actions",
      label: action.label,
      ...(keywords.length > 0 ? { keywords } : {}),
      ...(action.hint ? { hint: action.hint } : {}),
      ...(action.disabled ? { disabled: true } : {}),
      // The empty box lists the header's commands and every site (a disabled one is found by typing).
      start: true,
      run: action.onSelect,
    };
    byLabel.set(action.label, command);
    commands.push(command);
  }
  for (const site of sites) {
    // The folder name and the state under the name tell same-name sites apart (UXF-28).
    const hint = site.state ? `${site.slug} · ${site.state}` : site.slug;
    commands.push({ id: `site:${site.slug}`, group: "sites", label: site.displayName, keywords: [site.slug], hint, start: true, run: () => openSite(site.slug) });
  }
  return commands;
}

/** A site's state for the search's second line: it cannot open, it is read-only, else its badge («Online»…) or nothing. */
export function siteStateText(site: { readOnly?: boolean; broken?: string | null }, badgeText: string | null): string {
  if (site.broken) return ui("Δεν ανοίγει");
  if (site.readOnly) return ui("Μόνο για ανάγνωση");
  return badgeText ?? "";
}

interface ShortcutKey {
  readonly key: string;
  /** The physical key: «KeyK» also on a Greek layout, where `key` is «κ». */
  readonly code?: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

/** Ctrl K (Cmd K on a Mac), without Shift or Alt, on a Latin or a Greek layout: opens the command search. */
export function isCommandShortcut(event: ShortcutKey): boolean {
  if (event.shiftKey || event.altKey) return false;
  if (!event.ctrlKey && !event.metaKey) return false;
  return event.code === "KeyK" || event.key.toLowerCase() === "k";
}
