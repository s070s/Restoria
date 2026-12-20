/**
 * The play group of the generated stylesheet (RS-ANIM-04, design 2.1, 6.2 and 7): the attention and loop effects (pulse, bounce, shake,
 * swing, tada, wobble, jello, heartbeat, rubber band, pop, bob, flash) and the click effects, as keyframes and rules keyed on the
 * element's own `data-ra-*` marks and `--ra-play-*` values. Only the triggers, targets and variants the document uses are written.
 *
 * Where a play starts depends on its trigger. `load`: with the page (or, after the element's own entrance, once it has ended).
 * `scroll`: when the script has set the element `data-ra-state="play"` (after its entrance, if it has one). `click`: the same
 * state, set by the page's one click listener. `hover`: while the pointer or the keyboard is on the element (or on its pressable
 * host, FR-007), and only there may a play repeat for ever. An automatic play (load, scroll) is cut to 5 s by the server
 * (`--ra-play-n`) and pauses while the element is hovered or holds focus (WCAG 2.2.2); only the play pauses: `animation-play-state`
 * is a list as long as the element's `animation` list, `--ra-pp` (paused) sitting at the play's place.
 *
 * Plays animate only `transform` and `opacity`; a `flash` dips once per cycle and a cycle lasts at least 500 ms (WCAG 2.3.1).
 * Every rule that sets `animation` starts with the four-colon prefix: its list replaces the top section's welcome of a `.m-button`
 * and the level's photo fade of an image, both of which a lighter prefix would lose to.
 */
import { FOCUS_JOIN, HOOK_ROOT, NO_FOCUS_JOIN, ROOT, activeForms, behind, type ActiveForms, type Joined } from "./css-selectors";
import { EASING_CSS, FLASH_MIN_CYCLE, PLAY_DURATIONS, feature } from "./vocabulary";

const INTENSITY = "var(--ra-play-i,0.5)";
const scale = (value: string) => `transform:scale(${value})`;
/** A squash and stretch: the width and the height move by opposite shares of the intensity. */
const stretch = (wide: number, tall: number) => scale(`calc(1 + ${wide} * ${INTENSITY}),calc(1 + ${tall} * ${INTENSITY})`);
/** `size * i` as a CSS number: the effect's formula (design 2.1) at the element's intensity (default 0.5; a downward bob is negative). */
const by = (size: number, unit = "") => `calc(${size}${unit} * ${INTENSITY})`;

/**
 * The most a play moves and turns: unset (far beyond any frame) for a hover or an automatic play, 12 px and 8 degrees for a click
 * play (design 7 rule 16, set on the element by `CLICK_LIMITS`). Every translate, rotate and skew amount is held between its two limits.
 */
const moved = (amount: string) => `clamp(var(--ra-mv-lo,-1000px),${amount},var(--ra-mv-hi,1000px))`;
const turned = (amount: string) => `clamp(var(--ra-tn-lo,-360deg),${amount},var(--ra-tn-hi,360deg))`;
/** A click play moves at most 12 px and turns at most 8 degrees (design 7 rule 16); the effect table's formulas stay the defaults of a hover and an automatic play. */
const CLICK_LIMITS = [
  `${ROOT} [data-ra-play-on="click"]{--ra-mv-lo:-12px;--ra-mv-hi:12px;--ra-tn-lo:-8deg;--ra-tn-hi:8deg}`,
  // The limits inherit: a hover or automatic play inside a click play keeps the table's formulas.
  `${ROOT} [data-ra-play-on="click"] [data-ra-play-on]:not([data-ra-play-on="click"]){--ra-mv-lo:initial;--ra-mv-hi:initial;--ra-tn-lo:initial;--ra-tn-hi:initial}`,
];

/** A scale and a tilt together (tada). */
const tilt = (size: number, degrees: number) => `transform:scale(calc(1 + ${size} * ${INTENSITY})) rotate(${turned(`calc(${degrees}deg * ${INTENSITY})`)})`;

/** The decaying swing of a shake: its amplitude at each step, as a share of the full one. */
const SHAKE_STEPS: readonly (readonly [number, number])[] = [[10, -1], [25, 1], [40, -0.7], [55, 0.5], [70, -0.3], [85, 0.15]];

function shake(move: (amount: string) => string, limit: (amount: string) => string, size: number, unit: string): string {
  const steps = SHAKE_STEPS.map(([percent, share]) => `${percent}%{transform:${move(limit(by(+(size * share).toFixed(2), unit)))}}`);
  return `0%,100%{transform:${move("0")}}${steps.join("")}`;
}

/** The jello's skew: each wobble is half the one before. */
function jello(): string {
  const steps = [[22.2, -1], [33.3, 0.5], [44.4, -0.25], [55.5, 0.125], [66.6, -0.0625], [77.7, 0.03125]] as const;
  const skews = steps.map(([percent, share]) => `${percent}%{transform:skew(${turned(by(25 * share, "deg"))},${turned(by(25 * share, "deg"))})}`);
  return `0%,11.1%,100%{transform:none}${skews.join("")}`;
}

function wobble(axis: "X" | "Y"): string {
  const steps = [[15, -25, -10], [30, 20, 6], [45, -15, -6], [60, 10, 4], [75, -5, -2]] as const;
  const frames = steps.map(([percent, offset, angle]) => `${percent}%{transform:translate${axis}(${moved(by(offset, "%"))}) rotate(${turned(by(angle, "deg"))})}`);
  return `0%,100%{transform:none}${frames.join("")}`;
}

/** The keyframes of every play effect, per variant (`""` is the plain form). Only `transform` and `opacity`, so nothing is laid out. */
export const PLAY_FRAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  pulse: {
    "": `0%,100%{${scale("1")}}50%{${scale(`calc(1 + 0.1 * ${INTENSITY})`)}}`,
    shrink: `0%,100%{${scale("1")}}50%{${scale(`calc(1 - 0.1 * ${INTENSITY})`)}}`,
  },
  heartBeat: { "": `0%,28%,70%,100%{${scale("1")}}14%,42%{${scale(`calc(1 + 0.3 * ${INTENSITY})`)}}` },
  bounce: {
    "": `0%,20%,53%,100%{transform:none}40%,43%{transform:translateY(${moved(by(-30, "px"))}) scaleY(1.05)}70%{transform:translateY(${moved(by(-15, "px"))}) scaleY(1.025)}80%{transform:scaleY(0.95)}90%{transform:translateY(${moved(by(-4, "px"))}) scaleY(1.02)}`,
  },
  shake: {
    "": shake((amount) => `translateX(${amount})`, moved, 12, "px"),
    y: shake((amount) => `translateY(${amount})`, moved, 12, "px"),
    rotate: shake((amount) => `rotate(${amount})`, turned, 8, "deg"),
  },
  swing: { "": `0%,100%{transform:rotate(0)}20%{transform:rotate(${turned(by(30, "deg"))})}40%{transform:rotate(${turned(by(-20, "deg"))})}60%{transform:rotate(${turned(by(10, "deg"))})}80%{transform:rotate(${turned(by(-10, "deg"))})}` },
  wobble: { "": wobble("X"), y: wobble("Y") },
  jello: { "": jello() },
  rubberBand: {
    "": `0%,100%{${scale("1")}}30%{${stretch(0.5, -0.5)}}40%{${stretch(-0.5, 0.5)}}50%{${stretch(0.3, -0.3)}}65%{${stretch(-0.1, 0.1)}}75%{${stretch(0.1, -0.1)}}`,
  },
  tada: {
    "": `0%,100%{transform:scale(1) rotate(0)}10%,20%{${tilt(-0.1, -6)}}30%,50%,70%,90%{${tilt(0.1, 6)}}40%,60%,80%{${tilt(0.1, -6)}}`,
  },
  pop: {
    "": `0%,100%{${scale("1")}}50%{${scale(`calc(1 + 0.2 * ${INTENSITY})`)}}`,
    in: `0%,100%{${scale("1")}}50%{${scale(`calc(1 - 0.2 * ${INTENSITY})`)}}`,
  },
  bob: { "": `0%,100%{transform:none}50%{transform:translateY(${moved(by(-8, "px"))})}` },
  // One dip per cycle: the opacity falls once and returns (design rule 1).
  flash: { "": `0%,100%{opacity:1}50%{opacity:calc(1 - ${INTENSITY})}` },
};

/** An effect that is not eased in and out: a shake and a flash keep their own pace. */
const LINEAR_EFFECTS: readonly string[] = ["shake", "flash"];

const keyframeName = (effect: string, variant: string) => `ra-play-${effect}${variant === "" ? "" : `-${variant}`}`;

/** The pieces of the entrance the combined lists need (`css.ts` owns them): its load list item, its own duration and who has a load entrance. */
interface EnterParts {
  load: string;
  duration: string;
  /** The elements a load entrance acts on (the element itself, or a section wrapper's children). */
  targets: string;
}

interface PlayContext {
  /** The site uses an entrance: an element with a load entrance and a load play runs them one after the other. */
  enter: EnterParts | null;
  /** The site uses a scroll-linked effect: its list item goes last in every list of an element that has one. */
  follow: string | null;
  /** The sections' focus is on (`FOCUS_JOIN`): every list of a play ends with the block's focus animations. Absent: the lists are written as before. */
  focus?: boolean;
}

const DELAY = "var(--ra-play-delay,0ms)";
const item = (wait: string) => `var(--ra-pn) var(--ra-pd) var(--ra-pe) ${wait} var(--ra-play-n,1)`;
const PLAY = item(DELAY);
/** The play's place in `animation-play-state`: running, until a hover or focus on its element sets `--ra-pp` (design 6.2). */
const PLAYING = "var(--ra-pp,running)";
const NO_TIMELINE = "animation-timeline:auto";

/* ---- who a rule is for ---------------------------------------------------------------------------------------------------- */

const NO_TARGET = ":not([data-ra-play-target])";
const on = (trigger: string) => `[data-ra-play-on="${trigger}"]`;
/** The kinds of start: with the page, after the element's own load entrance, and by the script's state (`play`). */
const STARTS = {
  idle: (carrier: string) => `${on("load")}${carrier}:not([data-ra-state]):not([data-ra-enter-on="load"]:not([data-ra-enter] *))`,
  afterEntrance: (carrier: string) => `${on("load")}${carrier}[data-ra-enter-on="load"]:not([data-ra-enter] *)`,
};
const running = (triggers: readonly string[], carrier: string) =>
  `${triggers.length === 1 ? on(triggers[0]) : `:is(${triggers.map(on).join(",")})`}${carrier}[data-ra-state="play"]`;
/** A hover play never runs while its element's own scroll entrance does (design 6.2). */
const NOT_ENTERING = ":not([data-ra-state=in],[data-ra-state=out])";

/**
 * An element with a load entrance (itself, or a child of a section wrapper that holds it) must not restart it when a play starts or
 * ends: the play's list keeps the entrance's item first, with the same name, so the finished animation stays and is not run again.
 * One rule (`heldRules`) gives such an element `--ra-hold` (the item, with its comma) and the matching play state, timeline and range;
 * every play rule of a site with an entrance writes them in front of its own, and they are empty on any other element, so one rule
 * serves the element with and without an entrance (the list of every form would else be written twice, design rule 26).
 */
interface Held {
  animation: string;
  state: string;
  timeline: string;
  range: string;
}
const NOT_HELD: Held = { animation: "", state: "", timeline: "", range: "" };
const HELD: Held = { animation: "var(--ra-hold,)", state: "var(--ra-hp,)", timeline: "var(--ra-ht,)", range: "var(--ra-hr,)" };
const heldOf = (context: PlayContext): Held => (context.enter ? HELD : NOT_HELD);
/** A play button at rest with the focus on: no play, then the block's focus animations. The `animation` shorthand resets the timeline and range, so both follow it. */
const REST_WITH_FOCUS = `animation:none${FOCUS_JOIN.animation};animation-timeline:auto${FOCUS_JOIN.timeline};animation-range:normal${FOCUS_JOIN.range}`;
const joinedOf = (context: PlayContext): Joined => (context.focus ? FOCUS_JOIN : NO_FOCUS_JOIN);
/**
 * The timelines and ranges of a list of `before` items (the held entrance, the play) that run with time, then the focus's own. Without
 * the focus: one `auto` (every item of the list), exactly as the play rules always wrote it.
 */
const timeBased = (context: PlayContext, held: Held, before = "auto") =>
  context.focus ? `animation-timeline:${held.timeline}${before}${FOCUS_JOIN.timeline};animation-range:${held.range}${before.replace(/auto/g, "normal")}${FOCUS_JOIN.range}` : NO_TIMELINE;
/**
 * The held entrance's variables on its elements, and their reset on every play element and on the icon or picture inside one: custom
 * properties inherit, so a play element nested in an element with an entrance would otherwise run that entrance too. The second rule (the
 * entrance's elements) is the stronger wherever both reach one element.
 */
const heldRules = (enter: EnterParts) => [
  `${ROOT} :is([data-ra-play],[data-ra-play] :is(svg,img)){--ra-hold:initial;--ra-hp:initial;--ra-ht:initial;--ra-hr:initial}`,
  `${ROOT} ${enter.targets}{--ra-hold:${enter.load},;--ra-hp:running,;--ra-ht:auto,;--ra-hr:normal,}`,
];
/** The timelines and ranges of a list: the held entrance (if any), the play, the scroll-linked effect last. */
const followTimelines = (held: Held, joined: Joined = NO_FOCUS_JOIN) => `animation-timeline:${held.timeline}auto,view()${joined.timeline};animation-range:${held.range}normal,var(--ra-fr)${joined.range}`;
/** The same for the lists that name the entrance themselves (a load play after its entrance): `before` items without a timeline. */
const explicitTimelines = (before: number, joined: Joined = NO_FOCUS_JOIN) =>
  `animation-timeline:${"auto,".repeat(before)}view()${joined.timeline};animation-range:${"normal,".repeat(before)}var(--ra-fr)${joined.range}`;

/** The icon and picture an effect's `target` moves, where the document names one: the carrier mark and what moves inside it. */
function insideOf(features: ReadonlySet<string>): { carrier: string; child: string }[] {
  const places = [] as { carrier: string; child: string }[];
  if (features.has(feature.target("play", "icon"))) places.push({ carrier: '[data-ra-play-target="icon"]', child: " svg" });
  if (features.has(feature.target("play", "image"))) places.push({ carrier: '[data-ra-play-target="image"]', child: " img" });
  return places;
}

function effectRules(effect: string, features: ReadonlySet<string>): string[] {
  const duration = effect === "flash" ? `max(${FLASH_MIN_CYCLE}ms,var(--ra-play-dur,${PLAY_DURATIONS[effect]}ms))` : `var(--ra-play-dur,${PLAY_DURATIONS[effect]}ms)`;
  const easing = `var(--ra-play-ease,${LINEAR_EFFECTS.includes(effect) ? EASING_CSS.linear : EASING_CSS.easeInOut})`;
  const variants = Object.keys(PLAY_FRAMES[effect]).filter((variant) => variant === "" || features.has(feature.variant(effect, variant)));
  const rules = variants.map((variant) => `@keyframes ${keyframeName(effect, variant)}{${PLAY_FRAMES[effect][variant]}}`);
  rules.push(`${ROOT} [data-ra-play="${effect}"]{--ra-pn:${keyframeName(effect, "")};--ra-pd:${duration};--ra-pe:${easing}${effect === "swing" ? ";transform-origin:top center" : ""}}`);
  for (const variant of variants) {
    if (variant !== "") rules.push(`${ROOT} [data-ra-play="${effect}"][data-ra-play-variant="${variant}"]{--ra-pn:${keyframeName(effect, variant)}}`);
  }
  return rules;
}

/** The plays that start with the page or by the script's state, on the element itself and on the icon or picture inside it. */
function automaticRules(context: PlayContext, features: ReadonlySet<string>): string[] {
  const loads = features.has(feature.trigger("load"));
  const scripted = ["scroll", "click"].filter((trigger) => features.has(feature.trigger(trigger)));
  // A load play after a scroll entrance starts when the script hands over (`play`), so `load` joins the scripted starts when the site has an entrance.
  const states = [...(loads && context.enter ? ["load"] : []), ...scripted];
  const inside = insideOf(features);
  const places = (start: (carrier: string) => string, withInside: boolean) => [start(NO_TARGET), ...(withInside ? inside.map(({ carrier, child }) => `${start(carrier)}${child}`) : [])];
  const rules: string[] = [];
  const list = (selectors: string[], declarations: string) => rules.push(`${behind(HOOK_ROOT, selectors)}{${declarations}}`);
  // The finished load entrance of the element, where it has one, keeps its place in front of the play (`Held`), so the play's start and end never restart it.
  const held = heldOf(context);
  const joined = joinedOf(context);
  const plain = `animation:${held.animation}${PLAY}${joined.animation};animation-play-state:${held.state}${PLAYING}${joined.state};${timeBased(context, held)}`;
  if (context.enter) rules.push(...heldRules(context.enter));
  if (loads) list(places(STARTS.idle, true), plain);
  if (states.length > 0) list(places((carrier) => running(states, carrier), true), `${plain};will-change:transform,opacity`);
  if (loads && context.enter) {
    const after = item(`calc(var(--ra-enter-delay,0ms) + ${context.enter.duration} + ${DELAY})`);
    list(places(STARTS.afterEntrance, false), `animation:${context.enter.load},${after}${joined.animation};animation-play-state:running,${PLAYING}${joined.state};${timeBased(context, NOT_HELD, "auto,auto")}`);
    if (inside.length > 0) list(inside.map(({ carrier, child }) => `${STARTS.afterEntrance(carrier)}${child}`), `animation:${after};animation-play-state:${PLAYING};${NO_TIMELINE}`);
  }
  return rules;
}

/** The same lists with a scroll-linked effect last (only where the browser has view timelines, `@supports`). */
function followRules(context: PlayContext, features: ReadonlySet<string>): string[] {
  if (context.follow === null) return [];
  const follow = context.follow;
  const loads = features.has(feature.trigger("load"));
  const scripted = ["scroll", "click"].filter((trigger) => features.has(feature.trigger(trigger)));
  const states = [...(loads && context.enter ? ["load"] : []), ...scripted];
  const rules: string[] = [];
  const list = (start: (carrier: string) => string, declarations: string) => rules.push(`${behind(HOOK_ROOT, [`${start(NO_TARGET)}[data-ra-follow]`])}{${declarations}}`);
  const held = heldOf(context);
  const joined = joinedOf(context);
  const together = `animation:${held.animation}${PLAY},${follow}${joined.animation};animation-play-state:${held.state}${PLAYING},running${joined.state}`;
  if (loads) list(STARTS.idle, `${together};${followTimelines(held, joined)}`);
  if (states.length > 0) list((carrier) => running(states, carrier), `${together};will-change:transform,opacity;${followTimelines(held, joined)}`);
  if (loads && context.enter) {
    const after = item(`calc(var(--ra-enter-delay,0ms) + ${context.enter.duration} + ${DELAY})`);
    list(STARTS.afterEntrance, `animation:${context.enter.load},${after},${follow}${joined.animation};animation-play-state:running,${PLAYING},running${joined.state};${explicitTimelines(2, joined)}`);
  }
  return rules.length > 0 ? [`@supports (animation-timeline:view()){${rules.join("")}}`] : [];
}

/** Hover plays: on while the pointer or the keyboard is on the element or on its pressable host; they may repeat for ever and stop when it leaves. */
function hoverStartRules(context: PlayContext, features: ReadonlySet<string>): string[] {
  if (!features.has(feature.trigger("hover"))) return [];
  const inside = insideOf(features);
  const forms = (follow: boolean) => {
    const element = `${on("hover")}${NOT_ENTERING}${NO_TARGET}${follow ? "[data-ra-follow]" : ""}`;
    const sets: ActiveForms[] = [activeForms(element, false)];
    if (features.has(feature.host)) sets.push(activeForms(element, true));
    // The icon or picture inside never follows the scroll: only the element itself carries the follow.
    if (!follow) for (const { carrier, child } of inside) sets.push(activeForms(`${on("hover")}${NOT_ENTERING}${carrier}`, false, child));
    return { hover: sets.map((set) => set.hover), focus: sets.map((set) => set.focus) };
  };
  const block = (set: { hover: string[]; focus: string[] }, declarations: string) => [
    `@media (hover:hover){${behind(HOOK_ROOT, set.hover)}{${declarations}}}`,
    `${behind(HOOK_ROOT, set.focus)}{${declarations}}`,
  ];
  // The element's finished load entrance, where it has one, stays in front of the play (`Held`): leaving the element never restarts it.
  const held = heldOf(context);
  const joined = joinedOf(context);
  const plain = forms(false);
  const rules = block(plain, `animation:${held.animation}${PLAY}${joined.animation};${timeBased(context, held)}`);
  if (context.follow !== null) {
    const linked = forms(true);
    rules.push(`@supports (animation-timeline:view()){${block(linked, `animation:${held.animation}${PLAY},${context.follow}${joined.animation};${followTimelines(held, joined)}`).join("")}}`);
  }
  return rules;
}

/** An automatic play pauses while its element is hovered or holds focus: the only thing the pause sets is `--ra-pp`, which the play's own place in its list reads. */
function pauseRules(features: ReadonlySet<string>): string[] {
  const triggers = ["load", "scroll"].filter((trigger) => features.has(feature.trigger(trigger)));
  if (triggers.length === 0) return [];
  const carrier = triggers.length === 1 ? on(triggers[0]) : `:is(${triggers.map(on).join(",")})`;
  return [`@media (hover:hover){${ROOT} ${carrier}:hover{--ra-pp:paused}}`, `${ROOT} ${carrier}:focus-within{--ra-pp:paused}`];
}

export function isPlayEffect(effect: string): boolean {
  return Object.hasOwn(PLAY_FRAMES, effect);
}

/** The play rules of the effects a site uses: keyframes and the values each effect brings, the automatic starts, the hover starts and the pause. */
export function playRules(used: readonly string[], context: PlayContext, features: ReadonlySet<string>): string[] {
  const effects = used.filter(isPlayEffect);
  if (effects.length === 0) return [];
  return [
    ...effects.flatMap((effect) => effectRules(effect, features)),
    ...(features.has(feature.trigger("click")) ? CLICK_LIMITS : []),
    // The top section's welcome of a `.m-button` would come back (and restart) whenever a play's own list ends or is left; a button that plays has none.
    // Skipped only where an entrance or follow rule writes the list: a follow, a scroll entrance while it runs (`in`, `out`; a `done` one has
    // no rule left), a load entrance of its own or of its section. Inside `:where()` the rule is (0,6,0): above the welcome (0,4,5), below the play rules.
    `${HOOK_ROOT} .m-button[data-ra-play]:not(:where([data-ra-follow],[data-ra-state=in],[data-ra-state=out],[data-ra-enter-on="load"]:not([data-ra-enter] *),[data-ra-scope="section"][data-ra-enter-on="load"] > *)){${context.focus ? REST_WITH_FOCUS : "animation:none"}}`,
    ...automaticRules(context, features),
    ...followRules(context, features),
    ...hoverStartRules(context, features),
    ...pauseRules(features),
  ];
}
