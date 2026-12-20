import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { contrastRatio, drawnColor, resolvePalette, suggestPassingTone } from "@/lib/contrast";
import { HERO_COLOR_FILL_PROP, HERO_COLOR_LAYOUT, resolveHeroColorFill, resolveHeroLayout } from "@/lib/doctor-hero";
import { isRecord } from "@/lib/is-record";
import type { Content } from "@/lib/schema";
import { resolveContactDetailsLayout } from "@/lib/text-variants";

/*
 * The site's strong colour (RS-UI-S24): the first screen's «Χρώμα και φωτογραφία» look with «Έντονο χρώμα» fills the
 * screen with the site's brand colour and writes white text on it. White needs 4.5:1 on that colour, so the colour is
 * the site's own accent darkened (same hue, only darker) until it does.
 *
 * It reaches the page as one CSS variable, `--site-strong`, written into the theme stylesheet like the preset tones of
 * `tone-colors.ts`: the class `bg-[color:var(--site-strong,#262626)]` is the same for every site and the colour is
 * worked out per site at build time. A site that uses no strong colour gets no variable at all, so its pages stay byte
 * for byte what they were.
 */

type ThemeTokens = Content["theme"]["tokens"];
type Mode = "light" | "dark";

export const STRONG_COLOR_VARIABLE = "--site-strong";
/** What the variable falls back to when the site's colours cannot be read (a near-black that white text always passes on). */
export const STRONG_COLOR_FALLBACK = "#262626";
/** The ratio white text needs on the strong colour (WCAG AA for normal text). */
export const STRONG_TEXT_MINIMUM = 4.5;

const MODES: readonly Mode[] = ["light", "dark"];
const WHITE = "#ffffff";

/** The site's brand colour (`gold`) in `mode`, or its nearest darker tone that white text reads on, as lower-case hex. */
export function strongColor(tokens: ThemeTokens, mode: Mode): string {
  const palette = resolvePalette(BASE_CSS_TEXT, tokens, mode);
  const page = drawnColor(palette, "background", WHITE);
  const gold = page ? drawnColor(palette, "gold", page) : null;
  if (!gold) return STRONG_COLOR_FALLBACK;
  if (contrastRatio(WHITE, gold) >= STRONG_TEXT_MINIMUM) return gold.toLowerCase();
  const tone = suggestPassingTone(gold, WHITE, STRONG_TEXT_MINIMUM);
  return tone?.direction === "darker" ? tone.value.toLowerCase() : STRONG_COLOR_FALLBACK;
}

/**
 * The theme stylesheet's part for the strong colour: its variable in the light theme and, when it differs, in the dark
 * theme's `prefers-color-scheme` block — or "" when the site uses no strong colour (`used` false). The same `:root:root`
 * selector as `themeStyleSheet` (`theme.ts`), so it wins over `globals.css` likewise.
 */
export function strongColorStyleSheet(theme: Pick<Content["theme"], "tokens">, used: boolean): string {
  if (!used) return "";
  const [light, dark] = MODES.map((mode) => strongColor(theme.tokens, mode));
  let css = `:root:root{${STRONG_COLOR_VARIABLE}:${light}}`;
  if (dark !== light) css += `@media (prefers-color-scheme: dark){:root:root{${STRONG_COLOR_VARIABLE}:${dark}}}`;
  return css;
}

/**
 * The sections that draw the strong colour, by section type: each answers for its own props. A section that starts to use
 * the colour adds its line here.
 */
export const STRONG_COLOR_USERS: Readonly<Record<string, (props: Record<string, unknown>) => boolean>> = {
  "doctor-hero": (props) =>
    resolveHeroLayout(props.layout) === HERO_COLOR_LAYOUT && resolveHeroColorFill(props[HERO_COLOR_FILL_PROP]) === "strong",
  // The contact page's opening panel (RS-UI-S17).
  "contact-details": (props) => resolveContactDetailsLayout(props.layout) === "opening",
};

/** The section type an entry is: its own `type`, or for a placement of a shared block (`$ref`, synced or copy) the block's. */
function entryType(entry: Record<string, unknown>, blocks: Content["blocks"]): unknown {
  if (typeof entry.type === "string") return entry.type;
  return typeof entry.$ref === "string" ? blocks[entry.$ref]?.type : undefined;
}

/**
 * Whether any section stored under `value` is one that draws the strong colour, read from the stored values wherever it
 * sits. A copy-mode placement of a shared block carries its own props under the block's type (a synced one has none: the
 * block itself is walked).
 */
function holdsStrongColorUser(value: unknown, blocks: Content["blocks"]): boolean {
  if (Array.isArray(value)) return value.some((item) => holdsStrongColorUser(item, blocks));
  if (!isRecord(value)) return false;
  const type = entryType(value, blocks);
  const user = typeof type === "string" && Object.hasOwn(STRONG_COLOR_USERS, type) ? STRONG_COLOR_USERS[type] : undefined;
  if (user && isRecord(value.props) && user(value.props)) return true;
  return Object.values(value).some((inner) => holdsStrongColorUser(inner, blocks));
}

/** Whether the site's pages or shared blocks hold a section that draws the strong colour (a copy-mode placement among them). */
export function usesStrongColor(content: Pick<Content, "pages" | "blocks">): boolean {
  return holdsStrongColorUser(content.pages, content.blocks) || holdsStrongColorUser(content.blocks, content.blocks);
}
