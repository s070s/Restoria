/**
 * What the header does when its row is too full (RS-HEADER-POLISH). Pure and React-free: `navbar.tsx` measures the row in
 * the browser and asks these functions what to do, and `header-fit.test.ts` pins the rules with plain numbers.
 *
 * The row has four shapes, best first:
 *   A  the name and the desktop menu          B  the logo and the desktop menu (the name left out)
 *   C  the name and the hamburger             D  the logo and the hamburger
 * A row that overflows steps down one shape (A to B to C to D); a row that has grown wide enough steps back up. The
 * menu comes before the name: a menu never vanishes while a name that could simply be left out is still drawn, and the
 * name returns as soon as it fits (also beside the hamburger). The logo stays as the home link in every shape and the name
 * stays in the link as screen-reader text.
 */

/**
 * `site.header.nameBesideLogo` — whether the header draws the business name next to the logo.
 * `"auto"` (default, also when the key is absent): the name is drawn where the row has room for it (the fit rules below).
 * `"never"`: the name is only screen-reader text, in every language and at every width; the logo alone stands for it.
 */
export const NAME_BESIDE_LOGO_SETTINGS = ["auto", "never"] as const;
export type NameBesideLogo = (typeof NAME_BESIDE_LOGO_SETTINGS)[number];
export const DEFAULT_NAME_BESIDE_LOGO: NameBesideLogo = "auto";

/** The name is left out for good only where a logo stands in for it: a header with no logo always draws its name. */
export function nameAlwaysHidden(setting: NameBesideLogo | undefined, hasLogo: boolean): boolean {
  return setting === "never" && hasLogo;
}

/** A row item that reaches this far past the row's content edge counts as overflow (sub-pixel rounding is not). */
export const OVERFLOW_TOLERANCE_PX = 1;

/** From this width the centred header draws its name (`xl`): one query for `navbar.tsx` and the pre-paint script. */
export const XL_QUERY = "(min-width: 1280px)";

/** An element narrower than this is not drawn (`display: none`, or the 1 px screen-reader text). */
export const DRAWN_MIN_WIDTH_PX = 2;

/** What the browser measured of the header row, in px. */
interface RowMeasure {
  /** Right edge of the row's last item. */
  lastRight: number;
  /** Right edge of the row's content box (the row's right edge minus its padding). */
  contentRight: number;
  /** How far the brand link's content (logo and name) reaches past the link's own box: a name that does not fit it. */
  brandSlack: number;
  /** The widest overlap between two neighbouring row items (0 when none touches the next). */
  overlap: number;
}

/**
 * How many px the row needs beyond what it has (0 when it fits): the last item past the content edge, a brand whose
 * content runs out of its box, or two items drawn over each other, whichever is the most.
 */
export function rowOverflowPx(measure: RowMeasure): number {
  const pastEdge = Math.max(0, measure.lastRight - measure.contentRight);
  return Math.max(pastEdge, measure.brandSlack, measure.overlap);
}

/** The shapes of the row that can fail, by what they hold: A name and menu, B logo and menu, C name and hamburger. */
type FitKey = "A" | "B" | "C";
/** The row width (px) each shape needed when it overflowed; 0 = not measured (a shape that never failed fits anywhere). */
export type NeededWidths = Record<FitKey, number>;

export const NOTHING_NEEDED: NeededWidths = { A: 0, B: 0, C: 0 };

type FitStep = "keep" | "hide-name" | "collapse" | "show-name" | "open-menu";

export interface FitState {
  /** `rowOverflowPx` of the row as it is drawn now. */
  overflow: number;
  /** The row's width now, in px. */
  rowWidth: number;
  /** The menu is collapsed to the hamburger. */
  collapsed: boolean;
  /** The name is left out of the row (drawn as screen-reader text only). */
  nameHidden: boolean;
  /** The name can be drawn at this width (the centred header draws it from xl, the classic header always). */
  nameDrawn: boolean;
  /** The header has a logo to stand in for the name. */
  hasLogo: boolean;
  needed: NeededWidths;
}

/** A name can be left out only where it is drawn and a logo stands in for it. */
function canHideName(state: Pick<FitState, "nameDrawn" | "hasLogo">): boolean {
  return state.nameDrawn && state.hasLogo;
}

/** The shape the row is in now, for recording what it needed. */
export function fitKey(state: Pick<FitState, "collapsed" | "nameHidden" | "nameDrawn">): FitKey {
  if (state.collapsed) return "C";
  return state.nameHidden || !state.nameDrawn ? "B" : "A";
}

/** The shape the menu opens into: with the name left out where it can be, else as the name is. */
function openTarget(state: FitState): FitKey {
  if (canHideName(state)) return "B";
  return state.nameDrawn ? "A" : "B";
}

/** Whether the name is left out right after the menu opens again (so the reopen check can bring the name back). */
export function nameHiddenAfterOpen(state: Pick<FitState, "nameDrawn" | "hasLogo">): boolean {
  return canHideName(state);
}

/** A closed-up part (the menu, the name) opens again once the row is at least as wide as it needed when it closed. */
export function shouldReopen(rowWidth: number, neededWidth: number): boolean {
  return rowWidth >= neededWidth;
}

/** The next step for a row that is measured as `state` says. */
export function nextFitStep(state: FitState): FitStep {
  if (state.overflow > OVERFLOW_TOLERANCE_PX) {
    if (canHideName(state) && !state.nameHidden) return "hide-name";
    return state.collapsed ? "keep" : "collapse";
  }
  if (state.collapsed) {
    if (canHideName(state) && state.nameHidden) {
      return shouldReopen(state.rowWidth, state.needed.C) ? "show-name" : "keep";
    }
    return shouldReopen(state.rowWidth, state.needed[openTarget(state)]) ? "open-menu" : "keep";
  }
  if (canHideName(state) && state.nameHidden && shouldReopen(state.rowWidth, state.needed.A)) return "show-name";
  return "keep";
}
