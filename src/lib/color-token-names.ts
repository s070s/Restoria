/**
 * What each colour of the site is for, in the Owner's words (UXF-06, A4-02). The «Στυλ» tab names a colour row by its
 * role («Κείμενο σε αναδυόμενα πλαίσια»), with the CSS name (`--popover-foreground`) small under it; the contrast
 * check names the pair the same way. The names are Greek texts: `ui()` gives their English entry (`ui-text/en/admin.ts`).
 */

import { SECTION_BAND_COLORS, type SectionBandColor } from "@/lib/section-look";

/** The Greek role name of every colour of the base palette (`base-palette.ts`), by token name without the `--`. */
const COLOR_TOKEN_NAMES: Readonly<Record<string, string>> = {
  background: "Φόντο σελίδας",
  foreground: "Κείμενο",
  surface: "Απαλό φόντο ενοτήτων",
  gold: "Χρώμα έμφασης",
  "gold-soft": "Χρώμα έμφασης, ελαφρύτερο",
  card: "Φόντο καρτών",
  "card-foreground": "Κείμενο σε κάρτες",
  popover: "Φόντο αναδυόμενων πλαισίων",
  "popover-foreground": "Κείμενο σε αναδυόμενα πλαίσια",
  primary: "Κύριο κουμπί",
  "primary-foreground": "Κείμενο σε κύριο κουμπί",
  secondary: "Δευτερεύον κουμπί",
  "secondary-foreground": "Κείμενο σε δευτερεύον κουμπί",
  muted: "Ήσυχο φόντο",
  "muted-foreground": "Δευτερεύον κείμενο",
  accent: "Φόντο επισήμανσης",
  "accent-foreground": "Κείμενο σε επισήμανση",
  destructive: "Χρώμα σφάλματος",
  border: "Περιγράμματα",
  input: "Περίγραμμα πεδίων",
  ring: "Περίγραμμα εστίασης",
  "chart-1": "Χρώμα γραφήματος 1",
  "chart-2": "Χρώμα γραφήματος 2",
  "chart-3": "Χρώμα γραφήματος 3",
  "chart-4": "Χρώμα γραφήματος 4",
  "chart-5": "Χρώμα γραφήματος 5",
  sidebar: "Φόντο πλευρικής στήλης",
  "sidebar-foreground": "Κείμενο σε πλευρική στήλη",
  "sidebar-primary": "Κύριο κουμπί πλευρικής στήλης",
  "sidebar-primary-foreground": "Κείμενο σε κύριο κουμπί πλευρικής στήλης",
  "sidebar-accent": "Επισήμανση πλευρικής στήλης",
  "sidebar-accent-foreground": "Κείμενο σε επισήμανση πλευρικής στήλης",
  "sidebar-border": "Περιγράμματα πλευρικής στήλης",
  "sidebar-ring": "Περίγραμμα εστίασης πλευρικής στήλης",
};

/**
 * The Owner's name of each colour a section band may take, as the section look editor and the contrast notice both say it (one
 * source: a band is never called by its CSS name or by the name of a button).
 */
export const SECTION_BAND_COLOR_NAMES: Readonly<Record<SectionBandColor, string>> = {
  background: "Φόντο σελίδας",
  surface: "Επιφάνεια",
  secondary: "Δευτερεύον",
  muted: "Ήπιο",
  tint: "Απόχρωση χρώματος",
};

/** What the contrast notice calls the colour a text sits on: a band's own name for a section band colour, else the colour's role name. */
export function contrastBehindName(behind: string): string {
  const key = behind.replace(/^--/, "");
  const isBand = (SECTION_BAND_COLORS as readonly string[]).includes(key);
  // The page and its card keep their role names (`colorTokenName`): the main checks judge them as colours of the palette.
  if (isBand && key !== "background" && key !== "surface") return SECTION_BAND_COLOR_NAMES[key as SectionBandColor];
  return colorTokenName(behind);
}

/** The colours the Owner changes most, shown first and open: the page, its text, the accent and the two kinds of problem text. */
const MAIN_COLOR_TOKENS: readonly string[] = ["background", "foreground", "surface", "gold", "muted-foreground", "destructive"];

export const COLOR_TOKEN_MAIN_GROUP = "main";
export const COLOR_TOKEN_DETAIL_GROUP = "details";

interface ColorTokenGroup {
  id: typeof COLOR_TOKEN_MAIN_GROUP | typeof COLOR_TOKEN_DETAIL_GROUP;
  /** The group's Greek name. */
  name: string;
  /** The theme's tokens (`--name`) of the group, in the theme's order. */
  tokens: string[];
}

/** The Greek role name of a token (`--ring`), or the token itself when it has no role name (a colour the Owner added by hand). */
export function colorTokenName(token: string): string {
  return COLOR_TOKEN_NAMES[token.replace(/^--/, "")] ?? token;
}

/** The theme's colour tokens in the two groups of the «Στυλ» tab; a group with no colour is left out. */
export function colorTokenGroups(tokens: readonly string[]): ColorTokenGroup[] {
  const isMain = (token: string) => MAIN_COLOR_TOKENS.includes(token.replace(/^--/, ""));
  const groups: ColorTokenGroup[] = [
    { id: COLOR_TOKEN_MAIN_GROUP, name: "Βασικά", tokens: tokens.filter(isMain) },
    { id: COLOR_TOKEN_DETAIL_GROUP, name: "Λεπτομέρειες", tokens: tokens.filter((token) => !isMain(token)) },
  ];
  return groups.filter((group) => group.tokens.length > 0);
}
