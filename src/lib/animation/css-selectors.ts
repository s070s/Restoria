/**
 * The selector pieces the generated stylesheet shares (design 6.2): the prefixes that outrank `globals.css`, and the two forms
 * of an element's active state, a pointer on it (`:hover`, only where there is a pointer) and a keyboard on it (`:focus-visible`,
 * on any device). Pure strings; this folder is outside Tailwind's scan (`@source not` in `globals.css`).
 */

/** Every generated selector starts with this, so it outranks `globals.css` whatever the order. */
export const ROOT = ":root:root";
/** The three-colon form that outranks the level's photo fade (`img[loading="lazy"]`, specificity (0,3,1), `globals.css`). */
export const IMAGE_ROOT = ":root:root:root";
/** The four-colon form of the level hooks (`.m-button`, `.m-card`): the reset and the rules written after it outrank the level lift and the hero welcome. */
export const HOOK_ROOT = ":root:root:root:root";
/** The level's two hook classes (`globals.css`); they appear only with a `data-ra-*` mark (rule 36). */
export const HOOKS = ":is(.m-button,.m-card)";

const FOCUS = ":is(:focus-visible,:has(:focus-visible))";
const NESTED_HOST = "[data-ra-host] [data-ra-host]";

/** The two spellings of one rule: `hover` goes inside `@media (hover: hover)`, `focus` stays outside it (a touch screen gets no stuck state, a keyboard on it still gets the effect). */
export interface ActiveForms {
  hover: string;
  focus: string;
}

/**
 * The selectors of the state in which an element's effect is on. `subject` is the element's attributes (`[data-ra-hover="lift"]`),
 * `tag` what the element must be (`img`, a hook class), `child` what the effect acts on inside it (` svg`, `::before`).
 * `host`: the element is moved by its nearest pressable host (`[data-ra-trigger="host"]`, design 4.3 step 2): hosts nest, so the rule
 * reads the nearest one only, and an element inside a nested host that is not active itself stays put.
 */
export function activeForms(subject: string, host: boolean, child = "", tag = ""): ActiveForms {
  const element = `${tag}${subject}`;
  if (!host) return { hover: `${element}:hover${child}`, focus: `${element}${FOCUS}${child}` };
  const target = `${element}[data-ra-trigger="host"]`;
  return {
    hover: `[data-ra-host]:hover ${target}:not(${NESTED_HOST}:not(:hover) *)${child}`,
    focus: `[data-ra-host]${FOCUS} ${target}:not(${NESTED_HOST}:not(:focus-visible,:has(:focus-visible)) *)${child}`,
  };
}

/**
 * The selector of a rule for several elements, then `suffix` (a pseudo-element, which cannot sit inside the grouping): the prefix
 * once with the selectors in an `:is()` (which counts as its strongest member), in a `:where()` (which counts for nothing, for a
 * rule the variants must outrank), or the prefix written before each selector (each counts as itself).
 */
export function behind(prefix: string, selectors: readonly string[], suffix = "", group: "is" | "where" | "each" = "is"): string {
  if (group === "each") return selectors.map((selector) => `${prefix} ${selector}${suffix}`).join(",");
  if (selectors.length === 1 && group === "is") return `${prefix} ${selectors[0]}${suffix}`;
  return `${prefix} :${group}(${selectors.join(",")})${suffix}`;
}

/**
 * How the sections' focus (`section-look.ts`) joins an animation list it does not write: a block's focus animations are in these
 * custom properties (each value starts with a comma, set on the block by the focus's own rule), and the engine's play lists end
 * with them when the site has the focus on (`animationStyleSheet`'s `focus`), as they begin with `--ra-hold`. Without the focus
 * the lists are written without them, byte for byte as before. The properties are registered as not inherited (`section-look.ts`),
 * so a play element inside a block never takes the block's.
 */
export const FOCUS_JOIN_NAMES = { animation: "--ra-focus-a", state: "--ra-focus-p", timeline: "--ra-focus-t", range: "--ra-focus-r" } as const;
export interface Joined {
  animation: string;
  state: string;
  timeline: string;
  range: string;
}
export const NO_FOCUS_JOIN: Joined = { animation: "", state: "", timeline: "", range: "" };
// Each starts with a space: glued to the item before it (`autovar(`), the browser would read one unknown function and drop the declaration.
export const FOCUS_JOIN: Joined = {
  animation: ` var(${FOCUS_JOIN_NAMES.animation},)`,
  state: ` var(${FOCUS_JOIN_NAMES.state},)`,
  timeline: ` var(${FOCUS_JOIN_NAMES.timeline},)`,
  range: ` var(${FOCUS_JOIN_NAMES.range},)`,
};

/** The media query of each device a block may stand still on (`stillOn`). */
export const DEVICE_QUERIES = {
  phone: "(max-width:639.98px)",
  tablet: "(min-width:640px) and (max-width:1023.98px)",
  desktop: "(min-width:1024px)",
} as const;
export type Device = keyof typeof DEVICE_QUERIES;
export const stillOf = (device: Device) => `[data-ra-still~="${device}"]`;
/** The block of one device (`stillOn`): the element itself, a section wrapper's children and the items below an `items` carrier. */
export const stillTargets = (device: Device) => {
  const still = stillOf(device);
  return `:is(${still},[data-ra-scope="section"]${still} > *,[data-ra-items]${still} [data-ra-state])`;
};
