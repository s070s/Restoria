import { colorMix } from "@/lib/color";
import type { Content } from "@/lib/schema";

/**
 * The built-in look kits (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): seventy-nine curated colour palettes
 * in seven colour families, each with a light and a dark version, and a heading/body font pair. The Στυλ tab lists them
 * by family next to the kits an operator saved, and «Τυχαίο στυλ» picks one of all seventy-nine. The seeded site
 * variation (`variation.ts`) draws only from the first seven, `SEEDED_THEME_KITS`. No kit is red or purple (the Owner's
 * decision, 2026-11-13): a site made with one that was removed keeps its stored colours and simply matches no kit.
 *
 * Every kit passes the editor's contrast gate (`validateThemeContrast`) in both modes, and every font is a Google
 * family with the Greek subset and the listed weights — `theme-kits.test.ts` checks both, the fonts against the
 * font data `next/font/google` validates its calls with.
 *
 * Pure data and helpers: types only from the schema, so the editor loads this without zod.
 */

type Theme = Content["theme"];
type TokenPair = Theme["tokens"][string];
type FontRef = Theme["fonts"][string];

/** The few colours a kit chooses per mode; `kitTokens` spreads them over the site's colour tokens. */
interface KitColors {
  /** The page. */
  background: string;
  /** Cards, the soft section background, pop-ups. */
  surface: string;
  /** Quiet fills: secondary buttons, chips, hover rows. */
  subtle: string;
  /** Body text. */
  foreground: string;
  /** Secondary text. */
  muted: string;
  /** Buttons, links, kickers (the `--gold` role). */
  accent: string;
  /** The accent's lighter hover shade. */
  accentSoft: string;
  /** Text on an accent button. */
  onAccent: string;
  /** Error text. */
  destructive: string;
}

interface KitFont {
  /** A Google Fonts family name with the Greek subset. */
  family: string;
  serif: boolean;
  /** Weights loaded by `next/font` — each one the family offers. */
  weights: readonly number[];
}

/** The colour family a kit is listed under in the Στυλ tab. */
type KitGroupId = "blue" | "teal" | "green" | "warm" | "neutral" | "pastel" | "contrast";

interface KitGroup {
  id: KitGroupId;
  /** Greek heading shown in the Στυλ tab. */
  name: string;
}

/** The families in the order the Στυλ tab lists them. */
export const KIT_GROUPS: readonly KitGroup[] = [
  { id: "blue", name: "Μπλε" },
  { id: "teal", name: "Τιρκουάζ και πετρόλ" },
  { id: "green", name: "Πράσινα" },
  { id: "warm", name: "Ζεστοί γήινοι τόνοι" },
  { id: "neutral", name: "Ουδέτερα και μονόχρωμα" },
  { id: "pastel", name: "Απαλά παστέλ" },
  { id: "contrast", name: "Υψηλή αντίθεση" },
];

export interface ThemeKit {
  /** Stable id (lower-case Latin), for tests and the Στυλ tab's list. */
  id: string;
  /** Greek name shown in the Στυλ tab. */
  name: string;
  /** The colour family it is listed under. */
  group: KitGroupId;
  light: KitColors;
  dark: KitColors;
  heading: KitFont;
  body: KitFont;
}

/** Field borders and outlines are the text colour at these strengths (the base palette's own mix). */
const BORDER_PERCENT = 12;
const INPUT_PERCENT = 55;
const RING_PERCENT = 60;

const HEADING_WEIGHTS = [400, 700] as const;
const BODY_WEIGHTS = [300, 400, 500, 700] as const;

const serif = (family: string, weights: readonly number[] = HEADING_WEIGHTS): KitFont => ({ family, serif: true, weights });
const sans = (family: string, weights: readonly number[] = BODY_WEIGHTS): KitFont => ({ family, serif: false, weights });

const LIGHT_DESTRUCTIVE = "#b3261e";
const DARK_DESTRUCTIVE = "#f2876f";

export const THEME_KITS: readonly ThemeKit[] = [
  {
    id: "gold",
    name: "Χρυσό και κρεμ",
    group: "warm",
    light: { background: "#faf7f2", surface: "#f1ece3", subtle: "#e8e1d5", foreground: "#1c1915", muted: "#5c544a", accent: "#7a5a1f", accentSoft: "#94712f", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0c0b09", surface: "#161411", subtle: "#241f19", foreground: "#f3ede3", muted: "#a89f91", accent: "#c9a25f", accentSoft: "#d9b87a", onAccent: "#0c0b09", destructive: "#cd7259" },
    heading: serif("EB Garamond"),
    body: sans("Manrope"),
  },
  {
    id: "sea",
    name: "Θαλασσί",
    group: "blue",
    light: { background: "#f5f9fb", surface: "#e8f1f5", subtle: "#d9e8ef", foreground: "#10232e", muted: "#425c69", accent: "#0b5e7e", accentSoft: "#127399", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0b1820", surface: "#11232d", subtle: "#1a303c", foreground: "#e6f1f6", muted: "#9db7c4", accent: "#6cc3e0", accentSoft: "#8fd3ea", onAccent: "#0b1820", destructive: DARK_DESTRUCTIVE },
    heading: serif("Literata"),
    body: sans("Inter"),
  },
  {
    id: "sage",
    name: "Πράσινο φασκόμηλο",
    group: "green",
    light: { background: "#f6f8f4", surface: "#e9eee4", subtle: "#dce4d5", foreground: "#1b261d", muted: "#4b594d", accent: "#3d6b45", accentSoft: "#4a7f53", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0f1611", surface: "#17211a", subtle: "#223025", foreground: "#e8efe6", muted: "#a3b5a6", accent: "#8fc79a", accentSoft: "#a9d6b2", onAccent: "#0f1611", destructive: DARK_DESTRUCTIVE },
    heading: serif("Source Serif 4"),
    body: sans("Source Sans 3"),
  },
  {
    id: "graphite",
    name: "Γραφίτης",
    group: "neutral",
    light: { background: "#ffffff", surface: "#f2f2f2", subtle: "#e6e6e6", foreground: "#1a1a1a", muted: "#555555", accent: "#2f4f8f", accentSoft: "#3c62ad", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#121212", surface: "#1d1d1d", subtle: "#2a2a2a", foreground: "#ededed", muted: "#a8a8a8", accent: "#8fb0f0", accentSoft: "#adc5f5", onAccent: "#121212", destructive: DARK_DESTRUCTIVE },
    heading: sans("Inter", HEADING_WEIGHTS),
    body: sans("Inter"),
  },
  {
    id: "navy",
    name: "Μπλε της νύχτας",
    group: "blue",
    light: { background: "#f4f6fa", surface: "#e6ebf3", subtle: "#d8dfeb", foreground: "#0f1a2e", muted: "#47546c", accent: "#1f4b99", accentSoft: "#2a5cb5", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a1020", surface: "#121a2e", subtle: "#1c263d", foreground: "#e7ecf6", muted: "#9aa7c2", accent: "#e0b45a", accentSoft: "#e9c67f", onAccent: "#0a1020", destructive: DARK_DESTRUCTIVE },
    heading: serif("Roboto Slab"),
    body: sans("Roboto"),
  },
  {
    id: "olive",
    name: "Ελιά",
    group: "green",
    light: { background: "#f9f8f1", surface: "#efede0", subtle: "#e3e0cd", foreground: "#24231a", muted: "#575545", accent: "#555b1c", accentSoft: "#676e24", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#13130d", surface: "#1d1d14", subtle: "#2a2a1e", foreground: "#eeedde", muted: "#b2b096", accent: "#c9cf7a", accentSoft: "#d7dc9a", onAccent: "#13130d", destructive: DARK_DESTRUCTIVE },
    heading: serif("Brygada 1918"),
    body: sans("Open Sans"),
  },
  {
    id: "teal",
    name: "Πετρόλ",
    group: "teal",
    light: { background: "#f3faf9", surface: "#e2f1ef", subtle: "#d0e7e4", foreground: "#0f2624", muted: "#405b58", accent: "#0f6b63", accentSoft: "#147f76", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a1918", surface: "#112322", subtle: "#1b3230", foreground: "#e3f3f1", muted: "#95bab6", accent: "#5fd0c3", accentSoft: "#85ddd3", onAccent: "#0a1918", destructive: DARK_DESTRUCTIVE },
    heading: sans("Commissioner", HEADING_WEIGHTS),
    body: sans("IBM Plex Sans", [300, 400, 500, 700]),
  },
  {
    id: "skyblue",
    name: "Γαλάζιο ουρανού",
    group: "blue",
    light: { background: "#f2f9fd", surface: "#e2f4fb", subtle: "#c8ecfb", foreground: "#101a1e", muted: "#3a505a", accent: "#00596b", accentSoft: "#00738a", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#091218", surface: "#0e1d28", subtle: "#132e41", foreground: "#e6edf1", muted: "#a9bac6", accent: "#38c5f5", accentSoft: "#5fd1f7", onAccent: "#091218", destructive: DARK_DESTRUCTIVE },
    heading: serif("Noto Serif Display"),
    body: sans("Open Sans"),
  },
  {
    id: "cobalt",
    name: "Κοβάλτιο",
    group: "blue",
    light: { background: "#f6f7f9", surface: "#eaedf2", subtle: "#dadfea", foreground: "#10151e", muted: "#3c475d", accent: "#0f44b8", accentSoft: "#1251d9", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a0e17", surface: "#0f1627", subtle: "#16223e", foreground: "#e6eaf1", muted: "#a6afc4", accent: "#86b0f9", accentSoft: "#adc9fb", onAccent: "#0a0e17", destructive: DARK_DESTRUCTIVE },
    heading: sans("Fira Sans", HEADING_WEIGHTS),
    body: sans("Fira Sans"),
  },
  {
    id: "steel",
    name: "Μπλε ατσάλι",
    group: "blue",
    light: { background: "#f6f7f9", surface: "#ebeef2", subtle: "#dae1e9", foreground: "#10161e", muted: "#3b4959", accent: "#325176", accentSoft: "#3d628f", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0d1014", surface: "#141a21", subtle: "#1f2935", foreground: "#e8ecf0", muted: "#abb7c4", accent: "#94b8db", accentSoft: "#b3cce6", onAccent: "#0d1014", destructive: DARK_DESTRUCTIVE },
    heading: serif("Libertinus Serif"),
    body: sans("Open Sans"),
  },
  {
    id: "indigo",
    name: "Ινδικό μπλε",
    group: "blue",
    light: { background: "#f5f5fa", surface: "#e8e8f5", subtle: "#d5d6ef", foreground: "#10111e", muted: "#404164", accent: "#3636ba", accentSoft: "#4949ca", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a0a17", surface: "#101026", subtle: "#17173d", foreground: "#e6e6f1", muted: "#a6a6c4", accent: "#9ca2f7", accentSoft: "#c2c5fa", onAccent: "#0a0a17", destructive: DARK_DESTRUCTIVE },
    heading: serif("Vollkorn"),
    body: sans("Source Sans 3"),
  },
  {
    id: "denim",
    name: "Τζιν",
    group: "blue",
    light: { background: "#faf8f5", surface: "#f4f0e9", subtle: "#ede5d7", foreground: "#1e1910", muted: "#544936", accent: "#00517d", accentSoft: "#036498", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0c0f15", surface: "#131823", subtle: "#1c2538", foreground: "#e7eaf0", muted: "#a6b0c4", accent: "#5dafea", accentSoft: "#8cc3ed", onAccent: "#0c0f15", destructive: DARK_DESTRUCTIVE },
    heading: sans("Ubuntu", HEADING_WEIGHTS),
    body: sans("Ubuntu"),
  },
  {
    id: "turquoise",
    name: "Τιρκουάζ",
    group: "teal",
    light: { background: "#f3fcfa", surface: "#e4f8f6", subtle: "#cef6f0", foreground: "#101e1c", muted: "#385753", accent: "#006154", accentSoft: "#007a6a", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#091818", surface: "#0e2827", subtle: "#13413f", foreground: "#e6f1f1", muted: "#bcd2d1", accent: "#3be3c7", accentSoft: "#5ee8d1", onAccent: "#091818", destructive: DARK_DESTRUCTIVE },
    heading: sans("Comfortaa", HEADING_WEIGHTS),
    body: sans("Noto Sans"),
  },
  {
    id: "aqua",
    name: "Ακουαμαρίνα",
    group: "teal",
    light: { background: "#f4fbf9", surface: "#e6f7f3", subtle: "#d1f2ea", foreground: "#101e1a", muted: "#36544c", accent: "#046876", accentSoft: "#058090", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a1715", surface: "#0f2722", subtle: "#163e36", foreground: "#e6f1ef", muted: "#b6cec9", accent: "#66e0e8", accentSoft: "#8de8ee", onAccent: "#0a1715", destructive: DARK_DESTRUCTIVE },
    heading: sans("Ysabeau Office", HEADING_WEIGHTS),
    body: sans("Ysabeau Office"),
  },
  {
    id: "lagoon",
    name: "Λιμνοθάλασσα",
    group: "teal",
    light: { background: "#f9f8f5", surface: "#f4f1e9", subtle: "#ece7d7", foreground: "#1e1a10", muted: "#544c36", accent: "#04737d", accentSoft: "#1e8691", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#081519", surface: "#0c222a", subtle: "#113743", foreground: "#e6eff1", muted: "#b3c6cc", accent: "#5ad0e7", accentSoft: "#7edaed", onAccent: "#081519", destructive: DARK_DESTRUCTIVE },
    heading: sans("Noto Sans Display", HEADING_WEIGHTS),
    body: sans("Noto Sans"),
  },
  {
    id: "peacock",
    name: "Παγώνι",
    group: "teal",
    light: { background: "#f6f9f9", surface: "#ebf1f2", subtle: "#dae8e9", foreground: "#101d1e", muted: "#375053", accent: "#014853", accentSoft: "#045764", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#051a1c", surface: "#062c2f", subtle: "#07484d", foreground: "#e6f0f1", muted: "#c8d9da", accent: "#ead49e", accentSoft: "#f2e3c0", onAccent: "#051a1c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Gentium Book Plus"),
    body: sans("Fira Sans"),
  },
  {
    id: "emerald",
    name: "Σμαράγδι",
    group: "green",
    light: { background: "#f5faf7", surface: "#e9f4ee", subtle: "#d7ede2", foreground: "#101e17", muted: "#365445", accent: "#086336", accentSoft: "#0a7b42", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a1711", surface: "#0f271c", subtle: "#163e2b", foreground: "#e6f1ec", muted: "#b3ccc0", accent: "#7dd9a8", accentSoft: "#9ce2bd", onAccent: "#0a1711", destructive: DARK_DESTRUCTIVE },
    heading: serif("Cardo"),
    body: sans("Open Sans"),
  },
  {
    id: "forest",
    name: "Πράσινο του δάσους",
    group: "green",
    light: { background: "#f6f8f7", surface: "#ecf1ed", subtle: "#dde6df", foreground: "#121c14", muted: "#3b4f40", accent: "#2f5029", accentSoft: "#3e6938", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0c160f", surface: "#122418", subtle: "#1b3925", foreground: "#e7f1ea", muted: "#acc8b6", accent: "#94c38d", accentSoft: "#accfa6", onAccent: "#0c160f", destructive: DARK_DESTRUCTIVE },
    heading: serif("Eczar"),
    body: sans("Noto Sans"),
  },
  {
    id: "mint",
    name: "Μέντα",
    group: "green",
    light: { background: "#f4fbf6", surface: "#e6f7ec", subtle: "#d1f2dc", foreground: "#101e15", muted: "#365440", accent: "#24605b", accentSoft: "#2d7670", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0c1612", surface: "#12241e", subtle: "#1b392f", foreground: "#e7f1ed", muted: "#acc8bf", accent: "#85d1c4", accentSoft: "#a3dcd2", onAccent: "#0c1612", destructive: DARK_DESTRUCTIVE },
    heading: sans("Manrope", HEADING_WEIGHTS),
    body: sans("Manrope"),
  },
  {
    id: "moss",
    name: "Βρύο",
    group: "green",
    light: { background: "#f8f9f6", surface: "#f0f2eb", subtle: "#e4e9da", foreground: "#191e10", muted: "#475035", accent: "#495a16", accentSoft: "#5d721d", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#11140d", surface: "#1c2115", subtle: "#2c3420", foreground: "#ecefe8", muted: "#bac3ac", accent: "#adca72", accentSoft: "#bed590", onAccent: "#11140d", destructive: DARK_DESTRUCTIVE },
    heading: serif("Bona Nova"),
    body: sans("Commissioner"),
  },
  {
    id: "eucalyptus",
    name: "Ευκάλυπτος",
    group: "green",
    light: { background: "#f6f8f8", surface: "#ecf1ef", subtle: "#dde6e3", foreground: "#121c19", muted: "#3b4f48", accent: "#205149", accentSoft: "#29685d", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0f1312", surface: "#171e1d", subtle: "#24302d", foreground: "#eaeeed", muted: "#adbdb9", accent: "#71c0b1", accentSoft: "#91cdc0", onAccent: "#0f1312", destructive: DARK_DESTRUCTIVE },
    heading: serif("STIX Two Text"),
    body: sans("Inter"),
  },
  {
    id: "sand",
    name: "Άμμος",
    group: "warm",
    light: { background: "#faf8f4", surface: "#f5f0e7", subtle: "#f0e5d4", foreground: "#1e1910", muted: "#544936", accent: "#704a2e", accentSoft: "#8a5a38", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#14110e", surface: "#201c15", subtle: "#332c21", foreground: "#efece9", muted: "#c2b9ad", accent: "#d9b47d", accentSoft: "#e2c69c", onAccent: "#14110e", destructive: DARK_DESTRUCTIVE },
    heading: serif("Noto Serif Display"),
    body: sans("Fira Sans"),
  },
  {
    id: "honey",
    name: "Μέλι",
    group: "warm",
    light: { background: "#fdfaf2", surface: "#fbf4e2", subtle: "#fbeec8", foreground: "#1e1a10", muted: "#574f38", accent: "#755200", accentSoft: "#8f6400", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#17130a", surface: "#271f0f", subtle: "#3e3116", foreground: "#f1eee6", muted: "#cac1af", accent: "#f4b72a", accentSoft: "#f6c451", onAccent: "#17130a", destructive: DARK_DESTRUCTIVE },
    heading: serif("Piazzolla"),
    body: sans("Noto Sans"),
  },
  {
    id: "copper",
    name: "Χαλκός",
    group: "warm",
    light: { background: "#faf7f4", surface: "#f6eee7", subtle: "#f0e2d3", foreground: "#1e1710", muted: "#574738", accent: "#794406", accentSoft: "#9b5608", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#160f0c", surface: "#241812", subtle: "#39261b", foreground: "#f1ebe7", muted: "#c6b4a9", accent: "#eda85a", accentSoft: "#f1bb7e", onAccent: "#160f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Roboto Slab"),
    body: sans("Open Sans"),
  },
  {
    id: "chocolate",
    name: "Σοκολάτα",
    group: "warm",
    light: { background: "#f8f7f7", surface: "#f0eeed", subtle: "#e5e0de", foreground: "#1c1512", muted: "#544740", accent: "#5e3b1c", accentSoft: "#7a4c26", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#150f0c", surface: "#231813", subtle: "#38251c", foreground: "#f0eae7", muted: "#c6b3a9", accent: "#c9b282", accentSoft: "#d6c39f", onAccent: "#150f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("EB Garamond"),
    body: sans("Source Sans 3"),
  },
  {
    id: "slate",
    name: "Σχιστόλιθος",
    group: "neutral",
    light: { background: "#f7f7f8", surface: "#eeefef", subtle: "#e0e2e4", foreground: "#14181a", muted: "#414a4e", accent: "#3f535a", accentSoft: "#4d676f", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0f1112", surface: "#181b1e", subtle: "#252b2f", foreground: "#eaecee", muted: "#b0b9bf", accent: "#94becc", accentSoft: "#b0cfd9", onAccent: "#0f1112", destructive: DARK_DESTRUCTIVE },
    heading: sans("IBM Plex Sans", HEADING_WEIGHTS),
    body: sans("IBM Plex Sans"),
  },
  {
    id: "mono",
    name: "Ασπρόμαυρο",
    group: "neutral",
    light: { background: "#f7f7f7", surface: "#eeeeee", subtle: "#e2e2e2", foreground: "#191515", muted: "#514848", accent: "#525252", accentSoft: "#636363", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#111111", surface: "#1b1b1b", subtle: "#2a2a2a", foreground: "#edebeb", muted: "#bab5b5", accent: "#b5b5b5", accentSoft: "#c9c9c9", onAccent: "#111111", destructive: DARK_DESTRUCTIVE },
    heading: sans("Inter Tight", HEADING_WEIGHTS),
    body: sans("Inter"),
  },
  {
    id: "stone",
    name: "Πέτρα",
    group: "neutral",
    light: { background: "#f8f8f7", surface: "#f0efed", subtle: "#e5e3de", foreground: "#1c1812", muted: "#514a3e", accent: "#604f3e", accentSoft: "#76614c", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#12110f", surface: "#1d1c18", subtle: "#2e2b26", foreground: "#eeecea", muted: "#bcb7af", accent: "#c9b69c", accentSoft: "#d8c9b6", onAccent: "#12110f", destructive: DARK_DESTRUCTIVE },
    heading: serif("Cardo"),
    body: sans("Noto Sans"),
  },
  {
    id: "ivory",
    name: "Ελεφαντόδοντο",
    group: "neutral",
    light: { background: "#faf9f4", surface: "#f6f3e7", subtle: "#f0ead3", foreground: "#1e1b10", muted: "#544e36", accent: "#475b43", accentSoft: "#576f52", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#12120f", surface: "#1e1d18", subtle: "#2f2d25", foreground: "#eeedea", muted: "#bcbaae", accent: "#cbba76", accentSoft: "#d6c994", onAccent: "#12120f", destructive: DARK_DESTRUCTIVE },
    heading: serif("EB Garamond"),
    body: sans("Fira Sans"),
  },
  {
    id: "butter",
    name: "Βούτυρο",
    group: "pastel",
    light: { background: "#fdfcf2", surface: "#fcfae1", subtle: "#fdf9c6", foreground: "#1e1d10", muted: "#575438", accent: "#705c10", accentSoft: "#816b12", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#16140c", surface: "#242112", subtle: "#39351b", foreground: "#f1efe7", muted: "#c8c4ac", accent: "#dac452", accentSoft: "#e2cf74", onAccent: "#16140c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Comfortaa", HEADING_WEIGHTS),
    body: sans("Fira Sans"),
  },
  {
    id: "pistachio",
    name: "Φυστικί",
    group: "pastel",
    light: { background: "#f6fbf4", surface: "#ecf7e6", subtle: "#dcf2d1", foreground: "#151e10", muted: "#405436", accent: "#296037", accentSoft: "#347945", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0f140d", surface: "#182114", subtle: "#25351f", foreground: "#eaf0e8", muted: "#b1c4ab", accent: "#85d175", accentSoft: "#a0db94", onAccent: "#0f140d", destructive: DARK_DESTRUCTIVE },
    heading: sans("Noto Sans Display", HEADING_WEIGHTS),
    body: sans("Open Sans"),
  },
  {
    id: "babyblue",
    name: "Απαλό γαλάζιο",
    group: "pastel",
    light: { background: "#f2f8fc", surface: "#e3f0fa", subtle: "#cae6fa", foreground: "#10181e", muted: "#384a57", accent: "#1f5f96", accentSoft: "#2672b3", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0b1116", surface: "#101b25", subtle: "#182b3c", foreground: "#e6ecf1", muted: "#a9b9c6", accent: "#5abff2", accentSoft: "#80cef5", onAccent: "#0b1116", destructive: DARK_DESTRUCTIVE },
    heading: sans("Comfortaa", HEADING_WEIGHTS),
    body: sans("Commissioner"),
  },
  {
    id: "hc-blue",
    name: "Υψηλή αντίθεση, μπλε",
    group: "contrast",
    light: { background: "#ffffff", surface: "#f2f2f2", subtle: "#e2e2e2", foreground: "#000000", muted: "#393232", accent: "#002c94", accentSoft: "#0037b8", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#000000", surface: "#0f0f0f", subtle: "#1f1f1f", foreground: "#ffffff", muted: "#cecaca", accent: "#a8ccff", accentSoft: "#d1e4ff", onAccent: "#000000", destructive: DARK_DESTRUCTIVE },
    heading: sans("Noto Sans", HEADING_WEIGHTS),
    body: sans("Noto Sans"),
  },
  {
    id: "hc-green",
    name: "Υψηλή αντίθεση, πράσινο",
    group: "contrast",
    light: { background: "#ffffff", surface: "#f2f2f2", subtle: "#e2e2e2", foreground: "#000000", muted: "#393232", accent: "#004216", accentSoft: "#005c1f", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#000000", surface: "#0f0f0f", subtle: "#1f1f1f", foreground: "#ffffff", muted: "#cecaca", accent: "#2ce86a", accentSoft: "#51ec84", onAccent: "#000000", destructive: DARK_DESTRUCTIVE },
    heading: sans("Ubuntu Sans", HEADING_WEIGHTS),
    body: sans("Ubuntu Sans"),
  },
  {
    id: "classic-blue",
    name: "Κλασικό μπλε",
    group: "blue",
    light: { background: "#f8f8f8", surface: "#e8effc", subtle: "#dce3f0", foreground: "#16202c", muted: "#3d4958", accent: "#2c5f9b", accentSoft: "#3a6daa", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#06101c", surface: "#0d1a2a", subtle: "#152840", foreground: "#ebebeb", muted: "#b5b8bb", accent: "#73a8e9", accentSoft: "#82b8fa", onAccent: "#06101c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Sofia Sans", HEADING_WEIGHTS),
    body: sans("Commissioner"),
  },
  {
    id: "latte",
    name: "Λατέ",
    group: "warm",
    light: { background: "#fbf9f0", surface: "#f7eddf", subtle: "#f3e0c4", foreground: "#261d18", muted: "#53463d", accent: "#705a38", accentSoft: "#7e6745", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1d1816", subtle: "#2c2622", foreground: "#edebe2", muted: "#bbb8a9", accent: "#dfc7a2", accentSoft: "#f0d7b1", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Alegreya"),
    body: sans("Manrope"),
  },
  {
    id: "harbour",
    name: "Μπλε του λιμανιού",
    group: "blue",
    light: { background: "#f2faff", surface: "#e1f1fb", subtle: "#dbe4eb", foreground: "#17202d", muted: "#3e4a59", accent: "#466075", accentSoft: "#536e83", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#07101c", surface: "#0e1a2a", subtle: "#19283d", foreground: "#e4ecf3", muted: "#acb9c3", accent: "#8ca9bf", accentSoft: "#9bb8d0", onAccent: "#07101c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Geologica", HEADING_WEIGHTS),
    body: sans("Sofia Sans"),
  },
  {
    id: "caramel",
    name: "Καραμέλα και κρεμ",
    group: "warm",
    light: { background: "#fcf8f3", surface: "#f6ece7", subtle: "#f2dfd4", foreground: "#251d17", muted: "#52463d", accent: "#7e5535", accentSoft: "#8b6140", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1d1916", subtle: "#2c2622", foreground: "#eeeae6", muted: "#beb6ae", accent: "#c99b79", accentSoft: "#d9ab88", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Libertinus Serif"),
    body: sans("Roboto Flex"),
  },
  {
    id: "fern",
    name: "Φτέρη",
    group: "green",
    light: { background: "#fcf8f3", surface: "#e8f2e4", subtle: "#d6eacf", foreground: "#182316", muted: "#404d3e", accent: "#51644b", accentSoft: "#5c6f56", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0b110a", surface: "#141c13", subtle: "#202b1e", foreground: "#efeae6", muted: "#beb6ae", accent: "#bdd2b6", accentSoft: "#cde2c6", onAccent: "#0b110a", destructive: DARK_DESTRUCTIVE },
    heading: sans("Commissioner", HEADING_WEIGHTS),
    body: sans("Inter"),
  },
  {
    id: "spring-leaf",
    name: "Φύλλο άνοιξης",
    group: "green",
    light: { background: "#f8f9f0", surface: "#e8f2e3", subtle: "#e2e6cb", foreground: "#192316", muted: "#404c3c", accent: "#326a39", accentSoft: "#3f7746", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0b110a", surface: "#141c12", subtle: "#202b1d", foreground: "#ebece3", muted: "#b7b9aa", accent: "#7bb581", accentSoft: "#8bc590", onAccent: "#0b110a", destructive: DARK_DESTRUCTIVE },
    heading: serif("Literata"),
    body: sans("Roboto"),
  },
  {
    id: "dusty-blue",
    name: "Γκριζογάλανο και κρεμ",
    group: "blue",
    light: { background: "#faf9f1", surface: "#f6edde", subtle: "#efe1ca", foreground: "#10222a", muted: "#374b55", accent: "#416271", accentSoft: "#4d6e7e", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#01121a", surface: "#041d26", subtle: "#0e2b37", foreground: "#ecebe3", muted: "#bab8aa", accent: "#93b7c7", accentSoft: "#a3c6d7", onAccent: "#01121a", destructive: DARK_DESTRUCTIVE },
    heading: sans("Manrope", HEADING_WEIGHTS),
    body: sans("Ysabeau Office"),
  },
  {
    id: "cocoa",
    name: "Κακάο",
    group: "warm",
    light: { background: "#fcf8f3", surface: "#f7eddf", subtle: "#ede1d1", foreground: "#261d18", muted: "#53463d", accent: "#735846", accentSoft: "#806552", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1d1816", subtle: "#2d2622", foreground: "#efeae6", muted: "#beb6ae", accent: "#d5b6a2", accentSoft: "#e5c6b2", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Source Serif 4"),
    body: sans("Geologica"),
  },
  {
    id: "royal-blue",
    name: "Βασιλικό μπλε",
    group: "blue",
    light: { background: "#f3f9ff", surface: "#e5effe", subtle: "#cee6fe", foreground: "#16202c", muted: "#3e4a59", accent: "#205295", accentSoft: "#3264a8", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#06101c", surface: "#0e1a2a", subtle: "#152840", foreground: "#e5ecf3", muted: "#aeb9c4", accent: "#73a8f2", accentSoft: "#85b8ff", onAccent: "#06101c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Roboto Flex", HEADING_WEIGHTS),
    body: sans("Noto Sans Display"),
  },
  {
    id: "celadon",
    name: "Σελαδόν",
    group: "green",
    light: { background: "#fcf7f3", surface: "#e8f2e4", subtle: "#d8e9d2", foreground: "#182318", muted: "#3f4d3f", accent: "#50644c", accentSoft: "#5c7158", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a120b", surface: "#131c13", subtle: "#202b20", foreground: "#efeae6", muted: "#beb6ae", accent: "#acc3a8", accentSoft: "#bcd3b7", onAccent: "#0a120b", destructive: DARK_DESTRUCTIVE },
    heading: sans("TikTok Sans", HEADING_WEIGHTS),
    body: sans("Ubuntu Sans"),
  },
  {
    id: "fjord",
    name: "Φιόρδ",
    group: "blue",
    light: { background: "#f0fbf8", surface: "#def3f4", subtle: "#c6ebec", foreground: "#1a2121", muted: "#404b4b", accent: "#375b65", accentSoft: "#476c76", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001218", surface: "#021d24", subtle: "#092d35", foreground: "#e3eeeb", muted: "#aabcb7", accent: "#86adb8", accentSoft: "#96bdc8", onAccent: "#001218", destructive: DARK_DESTRUCTIVE },
    heading: sans("Noto Sans Display", HEADING_WEIGHTS),
    body: sans("Fira Sans"),
  },
  {
    id: "seaweed",
    name: "Φύκι",
    group: "teal",
    light: { background: "#f1fbf7", surface: "#e1f4ec", subtle: "#ccebe0", foreground: "#162127", muted: "#3b4c54", accent: "#406657", accentSoft: "#4c7264", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#071116", surface: "#101b21", subtle: "#1e2a2f", foreground: "#e4eeea", muted: "#abbcb6", accent: "#87af9f", accentSoft: "#96bfaf", onAccent: "#071116", destructive: DARK_DESTRUCTIVE },
    heading: serif("Noto Serif"),
    body: sans("Noto Sans"),
  },
  {
    id: "coastal",
    name: "Παραλιακό μπλε",
    group: "blue",
    light: { background: "#fbf9f0", surface: "#e0f2fb", subtle: "#c8e9fa", foreground: "#12212b", muted: "#3a4b57", accent: "#266489", accentSoft: "#347197", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#03111b", surface: "#081c28", subtle: "#0b2b3e", foreground: "#edebe2", muted: "#bbb8a9", accent: "#71aed7", accentSoft: "#80bee7", onAccent: "#03111b", destructive: DARK_DESTRUCTIVE },
    heading: sans("Inter Tight", HEADING_WEIGHTS),
    body: sans("Source Sans 3"),
  },
  {
    id: "seafoam",
    name: "Αφρός θάλασσας",
    group: "pastel",
    light: { background: "#f2fbf5", surface: "#e2f3eb", subtle: "#c7ede1", foreground: "#11241d", muted: "#384e46", accent: "#366959", accentSoft: "#427564", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#07120e", surface: "#0f1d18", subtle: "#172d25", foreground: "#e5eee8", muted: "#aebbb2", accent: "#8ec3b0", accentSoft: "#9ed3c0", onAccent: "#07120e", destructive: DARK_DESTRUCTIVE },
    heading: serif("Piazzolla"),
    body: sans("Alegreya Sans"),
  },
  {
    id: "ink-blue",
    name: "Μπλε μελάνι",
    group: "blue",
    light: { background: "#f4f9fc", surface: "#e7effe", subtle: "#dfe4e7", foreground: "#191f2d", muted: "#414959", accent: "#394867", accentSoft: "#495979", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#090f1c", surface: "#11192a", subtle: "#1e273b", foreground: "#e7ecef", muted: "#afb9bf", accent: "#93a5c9", accentSoft: "#a2b5d9", onAccent: "#090f1c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Ubuntu Sans", HEADING_WEIGHTS),
    body: sans("Inter"),
  },
  {
    id: "deep-sea",
    name: "Βαθιά θάλασσα",
    group: "blue",
    light: { background: "#f0fbfe", surface: "#dff2f8", subtle: "#c5eaf7", foreground: "#181f2d", muted: "#414a5a", accent: "#006880", accentSoft: "#00758f", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#080f1c", surface: "#10192a", subtle: "#1a2741", foreground: "#e3edf1", muted: "#aabbc1", accent: "#27b6da", accentSoft: "#40c6eb", onAccent: "#080f1c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Roboto Slab"),
    body: sans("Sofia Sans"),
  },
  {
    id: "juniper",
    name: "Άρκευθος",
    group: "green",
    light: { background: "#f9f9f0", surface: "#eaf2e2", subtle: "#e7e5c5", foreground: "#11241d", muted: "#374d45", accent: "#51643a", accentSoft: "#5e7046", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#07120e", surface: "#0f1d18", subtle: "#172d25", foreground: "#ecece3", muted: "#b9b8aa", accent: "#a6bb8d", accentSoft: "#b6cb9c", onAccent: "#07120e", destructive: DARK_DESTRUCTIVE },
    heading: serif("STIX Two Text"),
    body: sans("Roboto Flex"),
  },
  {
    id: "amber",
    name: "Κεχριμπάρι",
    group: "warm",
    light: { background: "#fcf8f3", surface: "#f4ede5", subtle: "#eee1d1", foreground: "#251e17", muted: "#52463c", accent: "#8b4f00", accentSoft: "#9d5a00", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1c1915", subtle: "#2c2622", foreground: "#eeeae6", muted: "#bdb6ad", accent: "#e99131", accentSoft: "#faa044", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Vollkorn"),
    body: sans("IBM Plex Sans"),
  },
  {
    id: "wheat",
    name: "Σιτάρι",
    group: "warm",
    light: { background: "#fbf8f0", surface: "#f3efde", subtle: "#ece3c4", foreground: "#231f10", muted: "#4d4937", accent: "#6f5c34", accentSoft: "#7c6840", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#11100a", surface: "#1b1a12", subtle: "#2a281c", foreground: "#eeebe2", muted: "#bcb7a9", accent: "#b8a379", accentSoft: "#c8b388", onAccent: "#11100a", destructive: DARK_DESTRUCTIVE },
    heading: serif("Brygada 1918"),
    body: sans("Roboto"),
  },
  {
    id: "twilight-blue",
    name: "Μπλε λυκόφωτος",
    group: "blue",
    light: { background: "#fcf8f3", surface: "#eaeef9", subtle: "#dfe3ee", foreground: "#1a1f2d", muted: "#424859", accent: "#4d5d89", accentSoft: "#596997", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0a0f1d", surface: "#12192a", subtle: "#1d2641", foreground: "#eeeae6", muted: "#bdb6ad", accent: "#92a5d5", accentSoft: "#a1b4e6", onAccent: "#0a0f1d", destructive: DARK_DESTRUCTIVE },
    heading: serif("Bona Nova"),
    body: sans("Ysabeau Office"),
  },
  {
    id: "reed",
    name: "Καλάμι",
    group: "green",
    light: { background: "#f9f9f0", surface: "#eef0e0", subtle: "#e5e5c6", foreground: "#172317", muted: "#3e4c3d", accent: "#52633f", accentSoft: "#5f704b", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0b110a", surface: "#141c13", subtle: "#1f2c1e", foreground: "#ecece3", muted: "#b8b9aa", accent: "#9bad86", accentSoft: "#aabd95", onAccent: "#0b110a", destructive: DARK_DESTRUCTIVE },
    heading: serif("Eczar"),
    body: sans("Geologica"),
  },
  {
    id: "sea-glass",
    name: "Θαλασσινό γυαλί",
    group: "teal",
    light: { background: "#fbf9f1", surface: "#f2eee7", subtle: "#c3ecee", foreground: "#0e2326", muted: "#354e51", accent: "#33676e", accentSoft: "#3f727a", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001316", surface: "#011e22", subtle: "#002e34", foreground: "#edebe3", muted: "#bbb7aa", accent: "#92c7cf", accentSoft: "#a2d7df", onAccent: "#001316", destructive: DARK_DESTRUCTIVE },
    heading: sans("Alegreya Sans", HEADING_WEIGHTS),
    body: sans("Noto Sans Display"),
  },
  {
    id: "jade",
    name: "Νεφρίτης",
    group: "green",
    light: { background: "#f2fbf6", surface: "#e3f3e9", subtle: "#ccecd9", foreground: "#11241d", muted: "#384e47", accent: "#006d4a", accentSoft: "#007b55", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#07120e", surface: "#0f1d18", subtle: "#172d26", foreground: "#e4eee9", muted: "#acbcb3", accent: "#62d2a2", accentSoft: "#73e3b2", onAccent: "#07120e", destructive: DARK_DESTRUCTIVE },
    heading: serif("EB Garamond"),
    body: sans("TikTok Sans"),
  },
  {
    id: "toffee",
    name: "Τοφί",
    group: "warm",
    light: { background: "#fdf8f0", surface: "#f6edde", subtle: "#f1e1c4", foreground: "#251e17", muted: "#52463c", accent: "#7b5800", accentSoft: "#8b6400", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1c1915", subtle: "#2c2622", foreground: "#efebe2", muted: "#beb6a9", accent: "#eec373", accentSoft: "#ffd383", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Cardo"),
    body: sans("Commissioner"),
  },
  {
    id: "mist-blue",
    name: "Μπλε ομίχλης",
    group: "blue",
    light: { background: "#f4f9ff", surface: "#e8eff8", subtle: "#d4e5f7", foreground: "#15202c", muted: "#3d4a59", accent: "#4a6076", accentSoft: "#566c83", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#05101c", surface: "#0e1a27", subtle: "#1c2936", foreground: "#e6ecf3", muted: "#afb8c4", accent: "#b5cee7", accentSoft: "#c5def8", onAccent: "#05101c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Ysabeau", HEADING_WEIGHTS),
    body: sans("Manrope"),
  },
  {
    id: "dusk-blue",
    name: "Μπλε του σούρουπου",
    group: "blue",
    light: { background: "#f0fbfb", surface: "#dff3f8", subtle: "#c4ebf5", foreground: "#171f2d", muted: "#404a5a", accent: "#365486", accentSoft: "#466599", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#080f1c", surface: "#0f192a", subtle: "#182841", foreground: "#e3eeed", muted: "#a9bcbb", accent: "#85a7df", accentSoft: "#94b7ef", onAccent: "#080f1c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Sofia Sans", HEADING_WEIGHTS),
    body: sans("Source Sans 3"),
  },
  {
    id: "meadow",
    name: "Λιβάδι",
    group: "green",
    light: { background: "#faf9f0", surface: "#eaf2e2", subtle: "#dae9cc", foreground: "#0d2325", muted: "#354e50", accent: "#4f6636", accentSoft: "#5a7242", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001315", surface: "#001e20", subtle: "#002e32", foreground: "#ecece3", muted: "#b9b8aa", accent: "#bad5a0", accentSoft: "#cae5b0", onAccent: "#001315", destructive: DARK_DESTRUCTIVE },
    heading: serif("Gentium Book Plus"),
    body: sans("Alegreya Sans"),
  },
  {
    id: "teal-sand",
    name: "Τιρκουάζ και άμμος",
    group: "teal",
    light: { background: "#fbf8f3", surface: "#f6edde", subtle: "#f0e1c8", foreground: "#0d2323", muted: "#344d4c", accent: "#006969", accentSoft: "#007777", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001313", surface: "#011e1e", subtle: "#002f2f", foreground: "#eeeae6", muted: "#bdb6ad", accent: "#54bab9", accentSoft: "#65cac9", onAccent: "#001313", destructive: DARK_DESTRUCTIVE },
    heading: serif("Gentium Plus"),
    body: sans("Inter"),
  },
  {
    id: "lapis",
    name: "Μπλε λάπις",
    group: "blue",
    light: { background: "#f9f9f0", surface: "#e3f1fd", subtle: "#d4e5f5", foreground: "#181f2d", muted: "#3f4959", accent: "#18438d", accentSoft: "#2955a0", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#080f1c", surface: "#10192a", subtle: "#192741", foreground: "#ecece3", muted: "#b8b8aa", accent: "#75a6f8", accentSoft: "#8bb6ff", onAccent: "#080f1c", destructive: DARK_DESTRUCTIVE },
    heading: sans("Geologica", HEADING_WEIGHTS),
    body: sans("Roboto"),
  },
  {
    id: "cornflower",
    name: "Μπλε αγριολούλουδο",
    group: "blue",
    light: { background: "#f4f9ff", surface: "#e5f0fe", subtle: "#d1e5ff", foreground: "#102229", muted: "#374c55", accent: "#335f99", accentSoft: "#406ca7", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#011219", surface: "#041d26", subtle: "#022c3b", foreground: "#e6ecf3", muted: "#afb8c5", accent: "#86b6f6", accentSoft: "#9bc6ff", onAccent: "#011219", destructive: DARK_DESTRUCTIVE },
    heading: sans("Commissioner", HEADING_WEIGHTS),
    body: sans("Ysabeau Office"),
  },
  {
    id: "mocha",
    name: "Μόκα",
    group: "warm",
    light: { background: "#fcf8f3", surface: "#f5ede5", subtle: "#efe0d2", foreground: "#261d18", muted: "#53463d", accent: "#875210", accentSoft: "#945f21", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1d1816", subtle: "#2d2622", foreground: "#eeeae6", muted: "#beb6ae", accent: "#ecb176", accentSoft: "#fdc186", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Noto Serif Display"),
    body: sans("Geologica"),
  },
  {
    id: "grass",
    name: "Πράσινο χορτάρι",
    group: "green",
    light: { background: "#f7faf1", surface: "#e7f2e5", subtle: "#dfe8c9", foreground: "#1f1f1f", muted: "#494a48", accent: "#1b6e00", accentSoft: "#287b12", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0b110a", surface: "#141c12", subtle: "#202b1d", foreground: "#eaece4", muted: "#b5baab", accent: "#6abc5a", accentSoft: "#7acc69", onAccent: "#0b110a", destructive: DARK_DESTRUCTIVE },
    heading: serif("Alegreya"),
    body: sans("Noto Sans Display"),
  },
  {
    id: "apricot-meadow",
    name: "Βερίκοκο και λιβάδι",
    group: "pastel",
    light: { background: "#f8f9f0", surface: "#eef0e0", subtle: "#f0e0d2", foreground: "#1c2213", muted: "#434b39", accent: "#7d5634", accentSoft: "#8a6340", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0e100b", surface: "#181b14", subtle: "#252a1f", foreground: "#ebece3", muted: "#b8b9aa", accent: "#e6ba95", accentSoft: "#f7caa5", onAccent: "#0e100b", destructive: DARK_DESTRUCTIVE },
    heading: serif("Libertinus Serif"),
    body: sans("TikTok Sans"),
  },
  {
    id: "kingfisher",
    name: "Αλκυόνα",
    group: "teal",
    light: { background: "#f0fbfe", surface: "#def3f6", subtle: "#dae5e9", foreground: "#0f2228", muted: "#354c53", accent: "#006974", accentSoft: "#007783", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001218", surface: "#041d24", subtle: "#132c33", foreground: "#e3edf1", muted: "#aabbc1", accent: "#51c4d3", accentSoft: "#63d4e3", onAccent: "#001218", destructive: DARK_DESTRUCTIVE },
    heading: sans("Manrope", HEADING_WEIGHTS),
    body: sans("Commissioner"),
  },
  {
    id: "smoky-teal",
    name: "Καπνισμένο τιρκουάζ",
    group: "teal",
    light: { background: "#f8f8f8", surface: "#e0f3f2", subtle: "#c4ecec", foreground: "#0d2324", muted: "#354e4e", accent: "#3c6666", accentSoft: "#477272", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001314", surface: "#011e1f", subtle: "#002f2f", foreground: "#ebebeb", muted: "#b3b9b8", accent: "#a7d5d5", accentSoft: "#b7e5e5", onAccent: "#001314", destructive: DARK_DESTRUCTIVE },
    heading: sans("Roboto Flex", HEADING_WEIGHTS),
    body: sans("Manrope"),
  },
  {
    id: "bottle-green",
    name: "Πράσινο μπουκαλιού",
    group: "green",
    light: { background: "#fbf8f4", surface: "#f4ede5", subtle: "#dbe6de", foreground: "#152319", muted: "#3c4d40", accent: "#1c542f", accentSoft: "#2e663f", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#09120b", surface: "#121c14", subtle: "#1c2c20", foreground: "#eeebe7", muted: "#bcb6ae", accent: "#7cb48a", accentSoft: "#8bc499", onAccent: "#09120b", destructive: DARK_DESTRUCTIVE },
    heading: serif("Literata"),
    body: sans("Sofia Sans"),
  },
  {
    id: "linen-teal",
    name: "Τιρκουάζ και λινό",
    group: "teal",
    light: { background: "#fbf8f0", surface: "#f5eede", subtle: "#eae2d1", foreground: "#1f1f1f", muted: "#464949", accent: "#2c676a", accentSoft: "#397477", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#001314", surface: "#001e20", subtle: "#002e31", foreground: "#eeebe3", muted: "#bcb7aa", accent: "#79b4b7", accentSoft: "#89c4c7", onAccent: "#001314", destructive: DARK_DESTRUCTIVE },
    heading: sans("TikTok Sans", HEADING_WEIGHTS),
    body: sans("Roboto Flex"),
  },
  {
    id: "khaki",
    name: "Χακί",
    group: "warm",
    light: { background: "#fbf8f0", surface: "#f4eede", subtle: "#ece3c9", foreground: "#241f11", muted: "#4f4836", accent: "#685e41", accentSoft: "#736a4c", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#110f09", surface: "#1c1912", subtle: "#2b271c", foreground: "#eeebe2", muted: "#bcb7a9", accent: "#c8be9e", accentSoft: "#d8cead", onAccent: "#110f09", destructive: DARK_DESTRUCTIVE },
    heading: serif("Source Serif 4"),
    body: sans("IBM Plex Sans"),
  },
  {
    id: "deep-lake",
    name: "Βαθιά λίμνη",
    group: "blue",
    light: { background: "#f8f8f8", surface: "#e1f1fb", subtle: "#e3e3e3", foreground: "#12212b", muted: "#3a4b57", accent: "#145374", accentSoft: "#296486", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#03111b", surface: "#081c28", subtle: "#0b2b3e", foreground: "#ebebeb", muted: "#b4b8bb", accent: "#71add2", accentSoft: "#81bde2", onAccent: "#03111b", destructive: DARK_DESTRUCTIVE },
    heading: sans("Noto Sans Display", HEADING_WEIGHTS),
    body: sans("Roboto"),
  },
  {
    id: "deep-teal",
    name: "Βαθύ τιρκουάζ",
    group: "teal",
    light: { background: "#f1fbf8", surface: "#e0f2fa", subtle: "#c6ede2", foreground: "#16202c", muted: "#3f4b5a", accent: "#046c5c", accentSoft: "#1c7867", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#06101c", surface: "#0e1a2a", subtle: "#162840", foreground: "#e3eeeb", muted: "#aabcb7", accent: "#8adeca", accentSoft: "#9aeeda", onAccent: "#06101c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Noto Serif"),
    body: sans("Ysabeau Office"),
  },
  {
    id: "citrus",
    name: "Εσπεριδοειδή",
    group: "warm",
    light: { background: "#fbf8f3", surface: "#f4eede", subtle: "#c4ecec", foreground: "#261d17", muted: "#54473e", accent: "#934d00", accentSoft: "#a45600", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1d1916", subtle: "#2c2622", foreground: "#eeeae6", muted: "#bdb6ad", accent: "#ffa45b", accentSoft: "#ffbc8a", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Piazzolla"),
    body: sans("Geologica"),
  },
  {
    id: "sandstone",
    name: "Ψαμμίτης",
    group: "warm",
    light: { background: "#fcf8f0", surface: "#f7eddf", subtle: "#ebe2cc", foreground: "#15202c", muted: "#3c4a59", accent: "#735a34", accentSoft: "#806641", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#05101c", surface: "#0b1b29", subtle: "#13293e", foreground: "#eeebe2", muted: "#bdb7a9", accent: "#cbaf87", accentSoft: "#dbbf96", onAccent: "#05101c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Roboto Slab"),
    body: sans("Noto Sans Display"),
  },
  {
    id: "lime-sorbet",
    name: "Σορμπέ λάιμ",
    group: "pastel",
    light: { background: "#f9f9f0", surface: "#ebf1e2", subtle: "#dae9cc", foreground: "#1b2214", muted: "#434c3b", accent: "#436a02", accentSoft: "#4e7517", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#0d1109", surface: "#161c11", subtle: "#232b1b", foreground: "#ebece3", muted: "#b8b9aa", accent: "#afdb81", accentSoft: "#bfec91", onAccent: "#0d1109", destructive: DARK_DESTRUCTIVE },
    heading: serif("STIX Two Text"),
    body: sans("TikTok Sans"),
  },
  {
    id: "ochre",
    name: "Ώχρα",
    group: "warm",
    light: { background: "#f8f9f0", surface: "#f2efdf", subtle: "#eae4c4", foreground: "#251e17", muted: "#53473e", accent: "#865300", accentSoft: "#975e00", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#120f0c", surface: "#1c1915", subtle: "#2c2622", foreground: "#ebece3", muted: "#b7b9aa", accent: "#dea057", accentSoft: "#efb067", onAccent: "#120f0c", destructive: DARK_DESTRUCTIVE },
    heading: serif("Vollkorn"),
    body: sans("Commissioner"),
  },
  {
    id: "azure",
    name: "Λαμπερό γαλάζιο",
    group: "blue",
    light: { background: "#f0fafe", surface: "#e2f1fc", subtle: "#d1e7f0", foreground: "#13212b", muted: "#3a4b58", accent: "#006398", accentSoft: "#0070ab", onAccent: "#ffffff", destructive: LIGHT_DESTRUCTIVE },
    dark: { background: "#03111b", surface: "#081b28", subtle: "#0c2a3e", foreground: "#e3edf1", muted: "#aabbc1", accent: "#47b5ff", accentSoft: "#74c4ff", onAccent: "#03111b", destructive: DARK_DESTRUCTIVE },
    heading: sans("Inter Tight", HEADING_WEIGHTS),
    body: sans("Manrope"),
  },
];

/** The kits that existed before the list grew, minus the red and purple ones the Owner removed: the first seven of `THEME_KITS`, which never move. */
const SEEDED_KIT_COUNT = 7;

/**
 * The kits a seed draws from. A seed picks `kits[n]` by position, so it must keep drawing from these seven: with all
 * seventy-nine, every existing seed (new sites made with a seed, quick-start files, saved «Παραλλαγή #n» numbers, test
 * fixtures and goldens) would land on another kit. (Removing lavender, coral and terracotta on 2026-11-13 changed the
 * list length from ten to seven, so a seed's kit moved; its other variation choices did not.) New kits go after the
 * seventh place of `THEME_KITS`, and only the unseeded choices (the Στυλ tab, «Τυχαίο στυλ», a quick-start file's
 * named style) offer all of them.
 */
export const SEEDED_THEME_KITS: readonly ThemeKit[] = THEME_KITS.slice(0, SEEDED_KIT_COUNT);

/** The kits by colour family, in `KIT_GROUPS` order; a family with no kit is left out. */
export function kitsByGroup(kits: readonly ThemeKit[] = THEME_KITS): { group: KitGroup; kits: ThemeKit[] }[] {
  return KIT_GROUPS.map((group) => ({ group, kits: kits.filter((kit) => kit.group === group.id) })).filter((entry) => entry.kits.length > 0);
}

/** One mode's value of every colour token a kit sets, keyed by the bare token name. */
function modeTokens(c: KitColors): Record<string, string> {
  return {
    background: c.background,
    foreground: c.foreground,
    surface: c.surface,
    gold: c.accent,
    "gold-soft": c.accentSoft,
    card: c.surface,
    "card-foreground": c.foreground,
    popover: c.surface,
    "popover-foreground": c.foreground,
    primary: c.accent,
    "primary-foreground": c.onAccent,
    secondary: c.subtle,
    "secondary-foreground": c.foreground,
    muted: c.subtle,
    "muted-foreground": c.muted,
    accent: c.subtle,
    "accent-foreground": c.foreground,
    destructive: c.destructive,
    border: colorMix(c.foreground, BORDER_PERCENT),
    input: colorMix(c.foreground, INPUT_PERCENT),
    ring: colorMix(c.accent, RING_PERCENT),
  };
}

/** The kit's colours as `theme.tokens` entries (`--name: {light, dark}`). */
export function kitTokens(kit: ThemeKit): Record<string, TokenPair> {
  const light = modeTokens(kit.light);
  const dark = modeTokens(kit.dark);
  const tokens: Record<string, TokenPair> = {};
  for (const name of Object.keys(light)) tokens[`--${name}`] = { light: light[name], dark: dark[name] };
  return tokens;
}

function fontRef(font: KitFont): FontRef {
  return { family: font.family, source: "google", url: null, fallback: font.serif ? "serif" : "sans-serif", weights: [...font.weights] };
}

/** The theme with `kit` applied: its colour tokens and its two fonts; every other token, font and text style stays. */
export function applyKit(theme: Theme, kit: ThemeKit): Theme {
  return {
    ...theme,
    tokens: { ...theme.tokens, ...kitTokens(kit) },
    fonts: { ...theme.fonts, heading: fontRef(kit.heading), body: fontRef(kit.body) },
  };
}

/** The kit the theme shows right now (its tokens and fonts match the kit's), or `undefined`. */
export function kitOf(theme: Theme, kits: readonly ThemeKit[] = THEME_KITS): ThemeKit | undefined {
  return kits.find((kit) => JSON.stringify(applyKit(theme, kit)) === JSON.stringify(theme));
}

/** A kit by id. */
export function kitById(id: string, kits: readonly ThemeKit[] = THEME_KITS): ThemeKit | undefined {
  return kits.find((kit) => kit.id === id);
}
