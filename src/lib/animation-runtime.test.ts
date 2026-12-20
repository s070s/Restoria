import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { ended, release, replay, scan } from "@/components/shared/animation-runtime-core";
import { clicked, playEnded, releasePlays, scanPlays } from "@/components/shared/animation-runtime-play";
import { revealRole } from "@/components/shared/reveal";
import { ANIMATION_EVENT, STILL_QUERIES } from "@/lib/animation/runtime-rules";

/*
 * RS-ANIM-03 (review M5): the entrance script driven in a stub of the few browser parts it uses: a fake IntersectionObserver, fake
 * elements with rects, `matchMedia`, the scroll listener and the animation frame. Its states (pending, in, done, out), the one
 * observer, the one scroll listener, the nested rule, replay and the end of the page are checked as the page would live them.
 */

type Rect = { top: number; bottom: number; height: number };

/** The attribute selectors the script and `Reveal` use, matched on the fake elements: `[a]`, `[a="v"]` and `:not([a])`. */
function matchesSelector(element: FakeElement, selector: string): boolean {
  return selector.split(",").some((part) => {
    if (/^[a-z]+$/.test(part)) return element.tagName.toLowerCase() === part;
    const negatives = [...part.matchAll(/:not\(\[([\w-]+)(?:="([^"]*)")?\]\)/g)];
    const positives = [...part.replace(/:not\([^)]*\)/g, "").matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
    const holds = (match: RegExpMatchArray) => (match[2] === undefined ? element.hasAttribute(match[1]) : element.getAttribute(match[1]) === match[2]);
    return positives.length > 0 && positives.every(holds) && !negatives.some(holds);
  });
}

class FakeStyle {
  properties = new Map<string, string>();
  /** What the script wrote to `animationName`, in order (a restarted load entrance: "none", then ""). */
  nameHistory: string[] = [];
  getPropertyValue(name: string) {
    return this.properties.get(name) ?? "";
  }
  setProperty(name: string, value: string) {
    this.properties.set(name, value);
  }
  removeProperty(name: string) {
    if (name === "animation-name") this.nameHistory.push("");
    this.properties.delete(name);
  }
  set animationName(value: string) {
    this.nameHistory.push(value);
  }
}

class FakeElement {
  tagName = "DIV";
  attributes = new Map<string, string>();
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  style = new FakeStyle();
  rect: Rect = { top: 0, bottom: 100, height: 100 };
  hasBox = true;
  offsetWidth = 0;
  scrollHeight = 0;
  /** The animations the browser reports for the element (`getAnimations`): each counts the restarts it was given. */
  animations: FakeAnimation[] = [];
  constructor(attributes: Record<string, string> = {}, ...children: FakeElement[]) {
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value);
    for (const child of children) this.append(child);
  }
  append(child: FakeElement) {
    child.parentElement = this;
    this.children.push(child);
  }
  remove() {
    this.parentElement?.children.splice(this.parentElement.children.indexOf(this), 1);
    this.parentElement = null;
  }
  get isConnected(): boolean {
    let node: FakeElement = this;
    while (node.parentElement) node = node.parentElement;
    return node === currentRoot;
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }
  hasAttribute(name: string) {
    return this.attributes.has(name);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  descendants(): FakeElement[] {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }
  querySelectorAll(selector: string) {
    return this.descendants().filter((element) => matchesSelector(element, selector));
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  matches(selector: string) {
    return matchesSelector(this, selector);
  }
  closest(selector: string): FakeElement | null {
    for (let node: FakeElement | null = this; node; node = node.parentElement) if (node.matches(selector)) return node;
    return null;
  }
  getClientRects() {
    return this.hasBox ? [this.rect] : [];
  }
  getAnimations(options?: { subtree?: boolean }) {
    return options?.subtree === true ? this.animations : [];
  }
  getBoundingClientRect() {
    return this.rect;
  }
}

class FakeAnimation {
  cancelled = 0;
  played = 0;
  /** `target`: the element the animation runs on (`effect.target`); the element that holds it when not given. */
  readonly effect: { target: FakeElement | null };
  constructor(
    readonly animationName: string,
    target: FakeElement | null = null,
  ) {
    this.effect = { target };
  }
  cancel() {
    this.cancelled++;
  }
  play() {
    this.played++;
  }
}

class FakeObserver {
  static created = 0;
  static observed = new Set<unknown>();
  static current: FakeObserver | null = null;
  constructor(readonly callback: (entries: { target: unknown; isIntersecting: boolean }[]) => void) {
    FakeObserver.created++;
    FakeObserver.current = this;
  }
  observe(element: unknown) {
    FakeObserver.observed.add(element);
  }
  unobserve(element: unknown) {
    FakeObserver.observed.delete(element);
  }
  static fire(...entries: [unknown, boolean][]) {
    FakeObserver.current?.callback(entries.map(([target, isIntersecting]) => ({ target, isIntersecting })));
  }
}

// ---- the page the script lives in ------------------------------------------------------------------------------------
let currentRoot: FakeElement;
let scrollListeners: Set<unknown>;
let scrollAdds: number;
let frames: (() => void)[];
let motion: Record<string, boolean>;
const win = { innerHeight: 800, scrollY: 0, matchMedia: (query: string) => ({ matches: motion[query] === true }), addEventListener: (name: string, listener: unknown) => {
  if (name === "scroll") {
    scrollListeners.add(listener);
    scrollAdds++;
  }
}, removeEventListener: (name: string, listener: unknown) => {
  if (name === "scroll") scrollListeners.delete(listener);
} };

const globals = globalThis as unknown as Record<string, unknown>;
globals.HTMLElement = FakeElement;
globals.IntersectionObserver = FakeObserver;
globals.window = win;
globals.getComputedStyle = () => ({ getPropertyValue: () => "" });
globals.requestAnimationFrame = (callback: () => void) => frames.push(callback);
globals.cancelAnimationFrame = () => undefined;
/** The page's listeners on `document`: name, listener and the options the script asked for. */
let documentListeners: { name: string; listener: unknown; options: unknown }[] = [];
globals.document = {
  get documentElement() {
    return currentRoot;
  },
  querySelectorAll: (selector: string) => currentRoot.querySelectorAll(selector),
  addEventListener: (name: string, listener: unknown, options?: unknown) => {
    documentListeners.push({ name, listener, options });
  },
  removeEventListener: (name: string, listener: unknown) => {
    documentListeners = documentListeners.filter((entry) => entry.name !== name || entry.listener !== listener);
  },
};

beforeEach(() => {
  currentRoot = new FakeElement();
  currentRoot.scrollHeight = 5000;
  scrollListeners = new Set();
  scrollAdds = 0;
  frames = [];
  motion = {};
  win.scrollY = 0;
  win.innerHeight = 800;
  FakeObserver.observed.clear();
});

afterEach(() => {
  release();
  releasePlays();
});

/** A section wrapper (`display: contents`) with an entrance, holding one block per given top edge; the page is `currentRoot`. */
function wrapperWith(attributes: Record<string, string>, tops: number[]) {
  const blocks = tops.map((top) => {
    const block = new FakeElement();
    block.rect = { top, bottom: top + 300, height: 300 };
    return block;
  });
  const wrapper = new FakeElement({ "data-ra-enter": "slide", "data-ra-scope": "section", ...attributes }, ...blocks);
  const main = new FakeElement({}, wrapper);
  currentRoot.append(main);
  return { wrapper, blocks, main };
}

const state = (element: FakeElement) => element.getAttribute("data-ra-state");
/** The scroll frame the page's one listener asked for. */
const runFrame = () => frames.splice(0).forEach((frame) => frame());
/** The visitor scrolls: the page's one listener runs and asks for its frame, which runs. */
const scrollNow = () => {
  scrollListeners.forEach((listener) => (listener as () => void)());
  runFrame();
};
const endOf = (element: FakeElement, name = "ra-enter-slide") => ended({ target: element, animationName: name } as unknown as AnimationEvent);

test("a section wrapper's children wait hidden below the fold, play when scrolled to and end done; the wrapper never gets a state; there is one observer", () => {
  const { wrapper, blocks } = wrapperWith({}, [1500, 2200]);
  const onScreen = new FakeElement();
  onScreen.rect = { top: 100, bottom: 400, height: 300 };
  wrapper.append(onScreen);
  scan(currentRoot as never);
  assert.deepEqual(blocks.map(state), ["pending", "pending"]);
  assert.equal(state(onScreen), null, "a block on the first screen is never hidden");
  assert.equal(state(wrapper), null, "the wrapper has no box and no state");
  assert.equal(FakeObserver.created, 1, "one observer for the whole page");
  assert.equal(FakeObserver.observed.size, 2);
  blocks[0].rect = { top: 600, bottom: 900, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  assert.equal(state(blocks[0]), "in");
  assert.ok(!FakeObserver.observed.has(blocks[0]), "once: watched no more");
  assert.equal(state(blocks[1]), "pending");
  endOf(blocks[0]);
  assert.equal(state(blocks[0]), "done");
  endOf(blocks[0], "ra-follow-parallax");
  assert.equal(state(blocks[0]), "done", "another animation's end changes nothing");
  scan(currentRoot as never);
  assert.equal(state(blocks[0]), "done", "a second scan leaves an armed block as it is");
  assert.equal(FakeObserver.created, 1);
});

test("mirror: in, done, then out when it falls back below the line, then pending when the exit ends; it stays watched", () => {
  const { blocks } = wrapperWith({ "data-ra-replay": "mirror" }, [1500]);
  scan(currentRoot as never);
  blocks[0].rect = { top: 600, bottom: 900, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  endOf(blocks[0]);
  assert.equal(state(blocks[0]), "done");
  assert.ok(FakeObserver.observed.has(blocks[0]), "a replaying block stays watched");
  blocks[0].rect = { top: 760, bottom: 1060, height: 300 };
  FakeObserver.fire([blocks[0], false]);
  assert.equal(state(blocks[0]), "out");
  endOf(blocks[0]);
  assert.equal(state(blocks[0]), "pending", "after the backwards entrance it waits hidden for the next time");
  blocks[0].rect = { top: 650, bottom: 950, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  assert.equal(state(blocks[0]), "in", "and plays again when it comes back");
});

test("everyTime waits hidden again only once it is wholly off the screen, through a scroll while it is still partly shown", () => {
  const { blocks } = wrapperWith({ "data-ra-replay": "everyTime" }, [1500]);
  scan(currentRoot as never);
  blocks[0].rect = { top: 600, bottom: 900, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  endOf(blocks[0]);
  blocks[0].rect = { top: 760, bottom: 1060, height: 300 };
  FakeObserver.fire([blocks[0], false]);
  assert.equal(state(blocks[0]), "done", "a sliver still shows: it is not hidden in front of the visitor");
  assert.equal(scrollListeners.size, 1, "one scroll listener, while it waits to leave");
  blocks[0].rect = { top: 900, bottom: 1200, height: 300 };
  scrollNow();
  assert.equal(state(blocks[0]), "pending");
  assert.equal(scrollListeners.size, 0, "and the listener goes with the last waiting block");
});

test("H1: a block that can never reach its centre line near the end of the page plays when the page cannot scroll further; one scroll listener, then none", () => {
  const { blocks } = wrapperWith({ "data-ra-anchor": "center" }, [1500, 1600]);
  scan(currentRoot as never);
  currentRoot.scrollHeight = 1500;
  win.scrollY = 300;
  for (const block of blocks) block.rect = { top: 700, bottom: 1000, height: 300 };
  FakeObserver.fire([blocks[0], true], [blocks[1], true]);
  assert.deepEqual(blocks.map(state), ["pending", "pending"], "below the centre line: they wait");
  assert.equal(scrollListeners.size, 1, "two waiting blocks, one listener");
  assert.equal(scrollAdds, 1);
  win.scrollY = 700;
  scrollNow();
  assert.deepEqual(blocks.map(state), ["in", "in"], "the page ended: nothing waits for a line it cannot reach");
  assert.equal(scrollListeners.size, 0, "no listener is left behind");
});

test("H1: a block already at the end of the page when it enters plays at once", () => {
  const { blocks } = wrapperWith({ "data-ra-anchor": "center", "style-note": "x" }, [1500]);
  scan(currentRoot as never);
  currentRoot.scrollHeight = 1500;
  win.scrollY = 700;
  blocks[0].rect = { top: 700, bottom: 1000, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  assert.equal(state(blocks[0]), "in");
  assert.equal(scrollAdds, 0);
});

test("visible: a block waits until its share has passed the line, then plays; a left-out block stops waiting", () => {
  const { wrapper, blocks } = wrapperWith({}, [1500, 1700]);
  wrapper.style.setProperty("--ra-visible", "0.5");
  scan(currentRoot as never);
  blocks[0].rect = { top: 700, bottom: 1000, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  assert.equal(state(blocks[0]), "pending", "20 of 300 px is past the line: not half yet");
  blocks[0].rect = { top: 560, bottom: 860, height: 300 };
  runFrame();
  assert.equal(state(blocks[0]), "pending", "the frame was not asked for: nothing scrolled");
  win.scrollY = 10;
  scrollNow();
  assert.equal(state(blocks[0]), "in");
  blocks[1].rect = { top: 740, bottom: 1040, height: 300 };
  FakeObserver.fire([blocks[1], true]);
  assert.equal(scrollListeners.size, 1);
  FakeObserver.fire([blocks[1], false]);
  scrollNow();
  assert.equal(state(blocks[1]), "pending");
});

test("items: the children of the carrier wait and play in a batch, each after min(n x stagger, 1500 ms)", () => {
  const carrier = new FakeElement({ "data-ra-enter": "slide", "data-ra-items": "" });
  carrier.style.setProperty("--ra-stagger", "90ms");
  const items = [1500, 1800, 2100].map((top) => {
    const item = new FakeElement();
    item.rect = { top, bottom: top + 200, height: 200 };
    return item;
  });
  for (const item of items) carrier.append(item);
  currentRoot.append(new FakeElement({}, carrier));
  scan(currentRoot as never);
  assert.deepEqual(items.map(state), ["pending", "pending", "pending"]);
  for (const item of items) item.rect = { top: 600, bottom: 800, height: 200 };
  FakeObserver.fire(...items.map((item): [unknown, boolean] => [item, true]));
  assert.deepEqual(items.map((item) => item.style.getPropertyValue("--ra-wait")), ["0ms", "90ms", "180ms"]);
  endOf(items[1]);
  assert.equal(items[1].style.getPropertyValue("--ra-wait"), "", "the wait is dropped once it has played");
});

test("the nested rule: an entrance inside another entrance is never armed, and a Reveal inside one never hides itself", () => {
  const inner = new FakeElement({ "data-ra-enter": "fade" });
  inner.rect = { top: 2000, bottom: 2200, height: 200 };
  const outer = new FakeElement({ "data-ra-enter": "slide" }, new FakeElement({}, inner));
  outer.rect = { top: 1500, bottom: 2400, height: 900 };
  currentRoot.append(new FakeElement({}, outer));
  scan(currentRoot as never);
  assert.equal(state(outer), "pending", "the whole box enters");
  assert.equal(state(inner), null, "what is inside shows with it");
  const plain = new FakeElement();
  currentRoot.append(plain);
  assert.equal(revealRole(plain as never), "own", "outside any entrance a Reveal is the old fade-and-rise");
  assert.equal(revealRole(inner as never), "nested");
  const items = new FakeElement({ "data-ra-enter": "slide", "data-ra-items": "" }, new FakeElement());
  assert.equal(revealRole(items.children[0] as never), "item", "an item of an items entrance is played by the script");
  const load = new FakeElement({ "data-ra-enter": "slide", "data-ra-items": "", "data-ra-enter-on": "load" }, new FakeElement());
  assert.equal(revealRole(load.children[0] as never), "nested", "a load entrance has no items");
});

test("a block never hides under reduced motion (unless it chose the fade), on a device it is still on, or inside «no motion»", () => {
  const first = wrapperWith({}, [1500]);
  motion["(prefers-reduced-motion: reduce)"] = true;
  scan(currentRoot as never);
  assert.equal(state(first.blocks[0]), null, "reduced motion: nothing waits");
  const fade = wrapperWith({ "data-ra-rm": "fade" }, [1600]);
  scan(currentRoot as never);
  assert.equal(state(fade.blocks[0]), "pending", "the fade choice still waits: it plays the opacity fade");
  motion["(prefers-reduced-motion: reduce)"] = false;
  const still = wrapperWith({ "data-ra-still": "phone" }, [1700]);
  motion[STILL_QUERIES.phone] = true;
  scan(currentRoot as never);
  assert.equal(state(still.blocks[0]), null, "still on this device");
  const off = wrapperWith({}, [1800]);
  off.main.setAttribute("data-motion", "off");
  scan(currentRoot as never);
  assert.equal(state(off.blocks[0]), null, "inside «no motion»");
});

test("M3: a replaying block that is on screen when the page opens is watched as shown; a once block is not touched", () => {
  const replaying = wrapperWith({ "data-ra-replay": "mirror" }, [200]);
  const once = wrapperWith({}, [300]);
  scan(currentRoot as never);
  assert.equal(state(replaying.blocks[0]), "done");
  assert.ok(FakeObserver.observed.has(replaying.blocks[0]));
  assert.equal(state(once.blocks[0]), null);
  assert.ok(!FakeObserver.observed.has(once.blocks[0]));
  replaying.blocks[0].rect = { top: -400, bottom: -100, height: 300 };
  FakeObserver.fire([replaying.blocks[0], false]);
  assert.equal(state(replaying.blocks[0]), "pending", "scrolled away: it waits for its next entrance");
});

test("M3: a mirror block whose top sits in the band under the line at load is not hidden by the first report", () => {
  const { blocks } = wrapperWith({ "data-ra-replay": "mirror" }, [760]);
  scan(currentRoot as never);
  assert.equal(state(blocks[0]), "done");
  FakeObserver.fire([blocks[0], false]);
  assert.equal(state(blocks[0]), "done", "seen on screen: no exit at load");
});

test("L4: a block that has left the page is let go of: unwatched and not waited for", () => {
  const { blocks } = wrapperWith({ "data-ra-anchor": "center" }, [1500, 1600]);
  scan(currentRoot as never);
  blocks[0].rect = { top: 700, bottom: 1000, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  assert.equal(scrollListeners.size, 1);
  blocks[0].remove();
  scan(currentRoot as never);
  assert.ok(!FakeObserver.observed.has(blocks[0]), "no longer observed");
  assert.equal(scrollListeners.size, 0, "and the listener, which only it needed, is gone");
  assert.ok(FakeObserver.observed.has(blocks[1]));
});

test("L5: the editor's replay restarts a load entrance, and plays a scroll one again from hidden", () => {
  const load = new FakeElement({ "data-ra-enter": "slide", "data-ra-enter-on": "load" });
  const scroll = wrapperWith({}, [200]);
  currentRoot.append(load);
  replay(currentRoot as never);
  assert.deepEqual(load.style.nameHistory, ["none", ""], "the animation name is taken off and given back");
  assert.equal(state(scroll.blocks[0]), "in", "a block on screen plays again too");
  motion["(prefers-reduced-motion: reduce)"] = true;
  replay(currentRoot as never);
  assert.equal(load.style.nameHistory.length, 2, "nothing restarts for a visitor who asked for less motion");
});

test("release shows every block again and lets go of the observer and the listener", () => {
  const { blocks } = wrapperWith({ "data-ra-anchor": "center" }, [1500]);
  scan(currentRoot as never);
  blocks[0].rect = { top: 700, bottom: 1000, height: 300 };
  FakeObserver.fire([blocks[0], true]);
  release();
  assert.equal(state(blocks[0]), null);
  assert.equal(scrollListeners.size, 0);
  assert.equal(FakeObserver.observed.size, 0);
  assert.equal(FakeObserver.created, 1, "one observer for the whole run");
});

/* ---- RS-ANIM-04: the plays the script starts (click, scroll, load after an entrance) -------------------------------------------- */

const playElement = (trigger: string, extra: Record<string, string> = {}) => new FakeElement({ "data-ra-play": "pulse", "data-ra-play-on": trigger, ...extra });
const click = (target: FakeElement) => {
  let prevented = 0;
  clicked({ target, preventDefault: () => prevented++ } as unknown as Event);
  return prevented;
};
const playEnd = (element: FakeElement, name: string) => playEnded({ target: element, animationName: name } as unknown as AnimationEvent);

test("click: the first click sets the play state, a click while it plays restarts it, a click after it ended plays it again; nothing is prevented", () => {
  const inner = new FakeElement();
  const button = playElement("click");
  button.append(inner);
  currentRoot.append(button);
  assert.equal(click(inner), 0, "a click on something inside the element counts, and is never prevented");
  assert.equal(state(button), "play");
  button.animations = [new FakeAnimation("ra-play-pulse", button), new FakeAnimation("ra-enter-slide", button)];
  assert.equal(click(button), 0);
  assert.deepEqual(button.animations.map((animation) => [animation.cancelled, animation.played]), [[1, 1], [0, 0]], "only the play restarts (cancel, then play), never another animation");
  assert.equal(state(button), "play");
  playEnd(button, "ra-play-pulse");
  assert.equal(state(button), "done", "the end of the play is done: its will-change goes");
  button.animations = [];
  click(button);
  assert.equal(state(button), "play", "after it ended the next click plays it again");
  const outside = new FakeElement();
  currentRoot.append(outside);
  assert.equal(click(outside), 0);
  assert.equal(state(outside), null, "a click elsewhere does nothing");
});

test("click: only the element's own play restarts (and the icon or picture it moves), never a nested element's own play; a nested play's end leaves the click play running (RS-ANIM-04 review 1, finding 8)", () => {
  const nested = new FakeElement({ "data-ra-play": "pulse", "data-ra-play-on": "hover" });
  const button = playElement("click");
  button.append(nested);
  currentRoot.append(button);
  const own = new FakeAnimation("ra-play-pulse", button);
  const loop = new FakeAnimation("ra-play-pulse", nested);
  click(button);
  assert.equal(state(button), "play");
  button.animations = [own, loop];
  click(button);
  assert.deepEqual([own, loop].map((animation) => [animation.cancelled, animation.played]), [[1, 1], [0, 0]], "the nested hover loop is not restarted");
  // The click play is running while a nested hover loop ends: the ancestor's state stays `play`.
  playEnd(nested, "ra-play-pulse");
  assert.equal(state(nested), null, "the nested element's own play has no state to end");
  assert.equal(state(button), "play", "a nested play ending does not end the ancestor's click play");
  // A click play with a target restarts the picture or icon it moves, and nothing else inside.
  const icon = Object.assign(new FakeElement(), { tagName: "SVG" });
  const other = new FakeElement();
  const mover = playElement("click", { "data-ra-play-target": "icon" });
  mover.append(icon);
  mover.append(other);
  currentRoot.append(mover);
  const moving = new FakeAnimation("ra-play-pulse", icon);
  const stray = new FakeAnimation("ra-play-pulse", other);
  mover.animations = [moving, stray];
  click(mover);
  assert.deepEqual([moving, stray].map((animation) => [animation.cancelled, animation.played]), [[1, 1], [0, 0]], "the icon moves with the play; another element inside does not");
});

test("click: a click never cuts short an entrance that is waiting or running", () => {
  for (const waiting of ["pending", "in", "out"]) {
    const button = playElement("click", { "data-ra-state": waiting });
    click(button);
    assert.equal(state(button), waiting, waiting);
  }
});

test("scroll plays: watched by the one observer, started when scrolled to, done when they end; an entrance hands over to its element's play; a play starts once", () => {
  const plain = playElement("scroll");
  plain.rect = { top: 1500, bottom: 1600, height: 100 };
  const waiting = playElement("scroll", { "data-ra-state": "pending" });
  const replaying = playElement("load", { "data-ra-state": "done" });
  const idle = playElement("load");
  const hover = playElement("hover");
  for (const element of [plain, waiting, replaying, idle, hover]) currentRoot.append(element);
  scan(currentRoot as never);
  scanPlays(currentRoot as never);
  assert.equal(FakeObserver.created, 1, "the one shared observer serves the plays too");
  assert.ok(FakeObserver.observed.has(plain), "a scroll play waits to be scrolled to");
  assert.ok(!FakeObserver.observed.has(waiting) && !FakeObserver.observed.has(idle) && !FakeObserver.observed.has(hover), "an element with an entrance still waiting, a load play and a hover play are not watched");
  assert.equal(state(replaying), "play", "a load play whose entrance already ended starts at once");
  assert.equal(state(idle), null, "a load play with nothing before it is plain CSS");
  assert.equal(state(hover), null, "a hover play is plain CSS");
  FakeObserver.fire([plain, true]);
  assert.equal(state(plain), "play");
  assert.ok(!FakeObserver.observed.has(plain), "once: watched no more");
  playEnd(plain, "ra-play-pulse");
  assert.equal(state(plain), "done");
  scanPlays(currentRoot as never);
  assert.equal(state(plain), "done", "a second scan does not start it again");
  waiting.setAttribute("data-ra-state", "in");
  playEnd(waiting, "ra-enter-slide");
  assert.equal(state(waiting), "play", "the entrance ended: its play begins");
  endOf(waiting);
  assert.equal(state(waiting), "play", "and the entrance script leaves a state it did not set alone");
  playEnd(waiting, "ra-play-pulse");
  assert.equal(state(waiting), "done");
  const other = new FakeElement({ "data-ra-state": "in" });
  playEnd(other, "ra-enter-slide");
  assert.equal(state(other), "in", "an entrance of an element with no play is the entrance script's alone");
});

test("a scroll play that gets an entrance after it was watched waits for that entrance instead of starting under it", () => {
  const element = playElement("scroll");
  element.rect = { top: 1500, bottom: 1600, height: 100 };
  currentRoot.append(element);
  scanPlays(currentRoot as never);
  element.setAttribute("data-ra-state", "pending");
  FakeObserver.fire([element, true]);
  assert.equal(state(element), "pending", "the entrance owns the state until it has ended");
});

test("the plays' two listeners: one passive click on the document and the animation end, heard first; both let go with the script", () => {
  scanPlays(currentRoot as never);
  scanPlays(currentRoot as never);
  assert.deepEqual(documentListeners.map((entry) => entry.name).sort(), ["animationend", "click"], "added once, however often the page is scanned");
  assert.deepEqual(documentListeners.find((entry) => entry.name === "click")?.options, { passive: true });
  assert.equal(documentListeners.find((entry) => entry.name === "animationend")?.options, true, "capture: before the entrance script's own listener");
  releasePlays();
  assert.deepEqual(documentListeners, []);
  scan(currentRoot as never);
  assert.equal(documentListeners.length, 0, "the entrance script on its own adds none of them");
  const gone = playElement("scroll");
  currentRoot.append(gone);
  scanPlays(currentRoot as never);
  assert.ok(FakeObserver.observed.has(gone));
  gone.remove();
  scanPlays(currentRoot as never);
  assert.ok(!FakeObserver.observed.has(gone), "a scroll play whose element left the page is let go of by the next scan");
});

test("the play script's component spells the editor's event as the entrance script does, and shares no module with it (design rule 26: the entrance chunk has no room for a shared one)", () => {
  const plays = readFileSync("src/components/shared/animation-plays.tsx", "utf8");
  assert.ok(plays.includes(`const ANIMATION_EVENT = "${ANIMATION_EVENT}";`), "the same event name");
  assert.ok(!plays.includes("runtime-rules") || plays.includes("(`ANIMATION_EVENT` in `runtime-rules.ts`)"), "only a comment names the rules module");
  const entranceModules = /from "@\/(lib\/animation\/|components\/shared\/animation-runtime-core)/;
  assert.ok(!entranceModules.test(plays), "no import of the entrance script's modules");
  const play = readFileSync("src/components/shared/animation-runtime-play.ts", "utf8");
  assert.ok(!entranceModules.test(play), "nor does the play logic");
});
