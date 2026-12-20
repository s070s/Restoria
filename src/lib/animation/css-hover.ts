/**
 * The hover group of the generated stylesheet (RS-ANIM-04, design 2.1, 4.3 and 6.2): every kept hover effect as rules keyed on the
 * element's own `data-ra-*` marks and `--ra-hover-*` values, the level-lift reset of a `.m-button` / `.m-card`, and the `::before`
 * layers of the effects that draw one. Only what the document uses is written (`usedFeatures`).
 *
 * Every effect is on while the pointer is on the element (`:hover`, inside `@media (hover: hover)`, so a tap never leaves it stuck)
 * or while a keyboard is (`:focus-visible` / `:has(:focus-visible)`, outside that query, with the same declarations). Effects that
 * move the element or the icon / picture inside it transition `translate`, `scale`, `rotate` (and `transform` for a skew); the ones
 * that draw a layer animate only the layer's `opacity` and `scale`, so nothing is laid out or repainted per frame (NFR-001). An
 * element of the image and icon kinds is moved by its pressable host (`data-ra-trigger="host"`, FR-007).
 *
 * The moves are written behind the four-colon prefix, which is also the level-lift reset's: written after it, at the same
 * specificity, they win over the reset by order, and they outrank every level rule of a `.m-button` / `.m-card`.
 */
import { HOOK_ROOT, HOOKS, ROOT, activeForms, behind, type ActiveForms } from "./css-selectors";
import { CLIPPING_FILL_VARIANTS, effectOptions, feature } from "./vocabulary";

const INTENSITY = "var(--ra-hover-i,0.5)";
/** The hover's own length and curve; the level's lift duration and `easeOut` behind them, as the level lift itself. */
const DURATION = "var(--ra-hover-dur,var(--motion-lift-duration,200ms))";
const EASING = "var(--ra-hover-ease,cubic-bezier(0,0,0.58,1))";

/** What an effect that moves the element (or the icon or picture inside it) sets while it is on. */
const MOVES: Readonly<Record<string, string>> = {
  lift: "translate:var(--ra-hover-x,0px) var(--ra-hover-y,calc(var(--motion-lift-distance,4px) * -1))",
  scaleUp: `scale:calc(1 + 0.2 * ${INTENSITY})`,
  scaleDown: `scale:calc(1 - 0.2 * ${INTENSITY})`,
  rotateTo: `rotate:calc(15deg * ${INTENSITY})`,
  skewTo: `transform:skewX(calc(-20deg * ${INTENSITY}))`,
};

/** What a variant changes of its effect's move (the plain form is the effect's own). */
const MOVE_VARIANTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  rotateTo: { grow: `rotate:calc(15deg * ${INTENSITY});scale:1.1`, spin: "rotate:360deg" },
  skewTo: { backward: `transform:skewX(calc(20deg * ${INTENSITY}))` },
};

/** Every property a move transitions, and the colours an element keeps transitioning (the level reset keeps the same three). */
const MOVE_TRANSITION = `transition-property:translate,scale,rotate,transform,color,background-color,border-color;transition-duration:${DURATION};transition-timing-function:${EASING}`;

/** The element inside an effect's element that a `target` moves. */
const CHILD = { icon: " svg", image: " img" } as const;
const NO_TARGET = ":not([data-ra-hover-target])";

const subjectOf = (effect: string, extra = "") => `[data-ra-hover="${effect}"]${extra}`;
const variantMark = (variant: string) => `[data-ra-hover-variant="${variant}"]`;

/** One place an effect acts: the element's selector part and what it acts on inside it. */
interface Place {
  subject: string;
  child: string;
  /** The element itself (it may be an image or icon of a site kind, moved by its host). */
  self: boolean;
}

/** The element itself, and the icon or picture inside it where an element of the document names one as its `target`. */
function placesOf(effect: string, features: ReadonlySet<string>, extra = ""): Place[] {
  const places: Place[] = [{ subject: subjectOf(effect, `${extra}${NO_TARGET}`), child: "", self: true }];
  for (const target of effectOptions("hover", effect)?.targets ?? []) {
    if (target !== "self" && features.has(feature.target("hover", target))) {
      places.push({ subject: subjectOf(effect, `${extra}[data-ra-hover-target="${target}"]`), child: CHILD[target], self: false });
    }
  }
  return places;
}

/** The two forms of a rule's selectors, collected rule by rule. */
interface Collected {
  hover: string[];
  focus: string[];
}

const collect = (into: Collected, forms: ActiveForms) => {
  into.hover.push(forms.hover);
  into.focus.push(forms.focus);
};

/** The hover rules and the focus twins, built in the same order (the hover ones go inside one `@media (hover: hover)`). */
interface Output {
  rest: string[];
  hover: string[];
  focus: string[];
}

/** The hover rule and the focus twin of one form (the plain move or one variant) of an effect. */
function moveFormRules(effect: string, features: ReadonlySet<string>, mark: string, declarations: string, out: Output): void {
  const own: Collected = { hover: [], focus: [] };
  const hosted: Collected = { hover: [], focus: [] };
  for (const place of placesOf(effect, features, mark)) {
    collect(own, activeForms(place.subject, false, place.child));
    // An image or icon of a site kind is moved by its pressable host, not by its own pointer: a rule of its own, so its strong selector never lifts the others'.
    if (place.self && features.has(feature.host)) collect(hosted, activeForms(place.subject, true));
  }
  for (const set of hosted.hover.length > 0 ? [own, hosted] : [own]) {
    out.hover.push(`${behind(HOOK_ROOT, set.hover)}{${declarations}}`);
    out.focus.push(`${behind(HOOK_ROOT, set.focus)}{${declarations}}`);
  }
}

/** The moves of the effects a site uses: their rest transition and the state in which they are on. */
function moveRules(effects: readonly string[], features: ReadonlySet<string>, out: Output): void {
  if (effects.length === 0) return;
  const restSelectors: string[] = [];
  for (const effect of effects) {
    for (const place of placesOf(effect, features)) restSelectors.push(`${place.subject}${place.child}`);
    const variants = Object.keys(MOVE_VARIANTS[effect] ?? {}).filter((variant) => features.has(feature.variant(effect, variant)));
    const forms: [string, string][] = [["", MOVES[effect]], ...variants.map((variant): [string, string] => [variantMark(variant), MOVE_VARIANTS[effect][variant]])];
    for (const [mark, declarations] of forms) moveFormRules(effect, features, mark, declarations, out);
  }
  out.rest.push(`${behind(HOOK_ROOT, restSelectors)}{${MOVE_TRANSITION}}`);
}

/* ---- the layers: one `::before`, animated by `opacity` and `scale` only ---------------------------------------------------- */

const LAYER = `content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;opacity:0;transition-property:opacity,scale;transition-duration:${DURATION};transition-timing-function:${EASING}`;
const TONE_PROPERTY = "--ra-tone";
const TONE = `var(${TONE_PROPERTY})`;
const tint = (share: string) => `color-mix(in oklab,${TONE} ${share},transparent)`;
const SHADOW = "box-shadow:0 8px 22px color-mix(in oklab,var(--foreground) 16%,transparent)";
/** The sweeps and the grown-from-the-middle fills start flat and fill their element; `round` starts as a point and ends larger than the element, which clips it. */
const FILL_START: Readonly<Record<string, string>> = {
  sweepRight: "opacity:1;scale:0 1;transform-origin:0 50%",
  sweepLeft: "opacity:1;scale:0 1;transform-origin:100% 50%",
  sweepUp: "opacity:1;scale:1 0;transform-origin:50% 100%",
  sweepDown: "opacity:1;scale:1 0;transform-origin:50% 0",
  center: "opacity:1;scale:0",
  centerX: "opacity:1;scale:0 1",
  centerY: "opacity:1;scale:1 0",
  round: "opacity:1;scale:0;border-radius:50%",
};
const LINE_THICKNESS = `calc(1px + 3px * ${INTENSITY})`;
const LINE_START: Readonly<Record<string, string>> = {
  underCenter: "transform-origin:50% 50%",
  underRight: "transform-origin:100% 50%",
  overLeft: "top:0;bottom:auto",
  overCenter: "top:0;bottom:auto;transform-origin:50% 50%",
  overRight: "top:0;bottom:auto;transform-origin:100% 50%",
};
const FRAME_START: Readonly<Record<string, string>> = { grow: "scale:1.12", shrink: "scale:0.88", inset: "inset:4px" };

/** The elements that draw a layer, per used effect: a glow, a fill, a line, a frame, and the shadow of a lift or a grow. */
function layerSubjects(effects: readonly string[]): string[] {
  const subjects = effects.filter((effect) => ["glow", "fill", "lineIn", "frameIn"].includes(effect)).map((effect) => subjectOf(effect));
  if (effects.includes("lift")) subjects.push(subjectOf("lift", `:not([data-ra-hover-shadow="off"])${NO_TARGET}`));
  if (effects.includes("scaleUp")) subjects.push(subjectOf("scaleUp", `[data-ra-hover-shadow="on"]${NO_TARGET}`));
  return subjects;
}

function layerRules(effects: readonly string[], features: ReadonlySet<string>, out: Output): void {
  const subjects = layerSubjects(effects);
  if (subjects.length === 0) return;
  const { rest } = out;
  const used = (effect: string, variants: Readonly<Record<string, string>>) => Object.entries(variants).filter(([variant]) => features.has(feature.variant(effect, variant)));
  rest.push(`${behind(ROOT, subjects)}{position:relative;isolation:isolate;${TONE_PROPERTY}:var(--gold)}`);
  rest.push(`${ROOT} [data-ra-tone="primary"]{${TONE_PROPERTY}:var(--primary)}${ROOT} [data-ra-tone="foreground"]{${TONE_PROPERTY}:var(--foreground)}`);
  const clipping = CLIPPING_FILL_VARIANTS.filter((variant) => features.has(feature.variant("fill", variant)));
  if (effects.includes("fill") && clipping.length > 0) rest.push(`${behind(ROOT, clipping.map((variant) => subjectOf("fill", variantMark(variant))))}{overflow:hidden}`);
  // `:where()`: the variants' looks below must outrank this base, which `:is()` would raise to its strongest subject.
  rest.push(`${behind(ROOT, subjects, "::before", "where")}{${LAYER}}`);
  const look = (selector: string, declarations: string) => rest.push(`${ROOT} ${selector}::before{${declarations}}`);
  const shadowed = subjects.filter((subject) => subject.includes('"lift"') || subject.includes('"scaleUp"'));
  if (shadowed.length > 0) rest.push(`${behind(ROOT, shadowed, "::before", "where")}{${SHADOW}}`);
  if (effects.includes("glow")) look(subjectOf("glow"), `box-shadow:0 0 0 calc(1px + 2px * ${INTENSITY}) ${tint("45%")},0 0 calc(8px + 20px * ${INTENSITY}) ${tint("35%")}`);
  if (effects.includes("fill")) {
    look(subjectOf("fill"), `background:${tint(`calc(4% + 16% * ${INTENSITY})`)}`);
    for (const [variant, declarations] of used("fill", FILL_START)) look(subjectOf("fill", variantMark(variant)), declarations);
  }
  if (effects.includes("lineIn")) {
    look(subjectOf("lineIn"), `top:auto;height:${LINE_THICKNESS};background:${TONE};opacity:1;scale:0 1;transform-origin:0 50%`);
    for (const [variant, declarations] of used("lineIn", LINE_START)) look(subjectOf("lineIn", variantMark(variant)), declarations);
  }
  if (effects.includes("frameIn")) {
    look(subjectOf("frameIn"), `box-shadow:inset 0 0 0 2px ${TONE}`);
    for (const [variant, declarations] of used("frameIn", FRAME_START)) look(subjectOf("frameIn", variantMark(variant)), declarations);
  }
  const on: Collected = { hover: [], focus: [] };
  for (const subject of subjects) collect(on, activeForms(subject, false));
  const declarations = "opacity:1;scale:1";
  // Each selector counts as itself, so the `round` fill's own rule below outranks this one.
  out.hover.push(`${behind(ROOT, on.hover, "::before", "each")}{${declarations}}`);
  out.focus.push(`${behind(ROOT, on.focus, "::before", "each")}{${declarations}}`);
  if (effects.includes("fill") && features.has(feature.variant("fill", "round"))) {
    const round = activeForms(subjectOf("fill", variantMark("round")), false);
    out.hover.push(`${ROOT} ${round.hover}::before{scale:1.5}`);
    out.focus.push(`${ROOT} ${round.focus}::before{scale:1.5}`);
  }
}

/* ---- the level lift ------------------------------------------------------------------------------------------------------- */

/**
 * A `.m-button` / `.m-card` that gets a hover (own or from its site kind, `none` included) or scrolls with a parallax leaves the
 * level's lift (design 4.3): the reset outranks every level rule it overrides ((0,6,0) at rest, (0,7,0) on hover and focus), and
 * keeps Tailwind's focus ring, which is a box-shadow too, so it is never `none`. An own `none` is only this reset: the element
 * stays still.
 */
export function levelLiftReset(hover: boolean, parallax: boolean): string[] {
  const marks = hover && parallax ? ':is([data-ra-hover],[data-ra-follow="parallax"])' : hover ? "[data-ra-hover]" : '[data-ra-follow="parallax"]';
  const base = `${HOOK_ROOT} ${HOOKS}${marks}`;
  return [
    `${base}{translate:none;transition-property:border-color,background-color,color;transition-duration:${DURATION};transition-timing-function:${EASING}}`,
    `${base}:is(:hover,:focus-visible,:focus-within){translate:none;box-shadow:var(--tw-ring-offset-shadow,0 0 #0000),var(--tw-ring-shadow,0 0 #0000)}`,
  ];
}

/**
 * The pressed `.m-button` with a lift goes back to rest, so the press is felt (`globals.css` does the same for the level's lift). One
 * colon more than the lift's own rule, whose `:is()` also holds the icon form (a type selector): the press outranks it.
 */
const LIFT_PRESSED = `${HOOK_ROOT}:root .m-button${subjectOf("lift")}:active{translate:none}`;

/** Whether the effect is one this module writes. */
export const isHoverEffect = (effect: string): boolean => Object.hasOwn(MOVES, effect) || ["glow", "fill", "lineIn", "frameIn"].includes(effect);

/** The hover rules of the effects a site uses: rests first, then the state in which each is on (the hover query, then the keyboard's twin). */
export function hoverRules(used: readonly string[], features: ReadonlySet<string>): string[] {
  const effects = used.filter(isHoverEffect);
  if (effects.length === 0) return [];
  const out: Output = { rest: [], hover: [], focus: [] };
  moveRules(effects.filter((effect) => Object.hasOwn(MOVES, effect)), features, out);
  layerRules(effects, features, out);
  const rules = [...out.rest, `@media (hover:hover){${out.hover.join("")}}`, ...out.focus];
  if (effects.includes("lift")) rules.push(LIFT_PRESSED);
  return rules;
}
