import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root (this file is `scripts/e2e-steps/`). */
const REPOSITORY = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/*
 * What the hover, play and click steps write through the editor's draft route (RS-ANIM-04). Exported so a check can parse each value
 * against `Animation` / `ComponentAnimations` / `Part` (`src/lib/animation/schema.ts`, `src/lib/parts/schema.ts`): a part's `style.animation`
 * is a full `Animation` ({ enter, hover, play, follow, stillOn, reducedMotion }), a site kind's a `ComponentAnimation` (no `enter`), and a
 * section's `SectionAnimation` takes only `enter` and the two inherited choices.
 */
const LINK = { type: "link", href: "#a04" };
const textPart = (id, text) => ({ id, kind: "text", props: { text } });
const buttonPart = (id, label, animation) => ({ id, kind: "button", props: { label, target: LINK }, ...(animation ? { style: { animation } } : {}) });
const boxPart = (id, animation, children) => ({ id, kind: "box", ...(animation ? { style: { animation } } : {}), children });

/** The animations of the fixture's parts: an own hover, an automatic play with a scroll-linked effect, a hover loop, a flash. */
export const PART_ANIMATIONS = Object.freeze({
  hover: { hover: { effect: "scaleUp", intensity: 100 } },
  auto: { play: { effect: "bob", trigger: "load", duration: 800, repeat: 10 }, follow: { effect: "parallax", intensity: 20 } },
  loop: { play: { effect: "pulse", trigger: "hover", repeat: "infinite", duration: 600 } },
  flash: { play: { effect: "flash", trigger: "load", duration: 600, repeat: 3 } },
});

/** The site kinds the steps set: a click play on every button, or an own «none» for every button (it leaves the level lift). */
export const KIND_CLICK = Object.freeze({ button: { play: { effect: "shake", trigger: "click" } } });
export const KIND_NONE = Object.freeze({ button: { hover: { effect: "none" } } });

/** A section with one part of each: the page's first section, so it is on the first screen at 390 and 1280 px. Its links go to an anchor, so a click navigates without leaving the page. */
export const FIXTURE_SECTION = Object.freeze({
  type: "parts",
  props: {
    partsVersion: 1,
    root: boxPart("a04-root", undefined, [
      buttonPart("a04-hover", "Hover", PART_ANIMATIONS.hover),
      boxPart("a04-auto", PART_ANIMATIONS.auto, [textPart("a04-auto-text", "Auto"), buttonPart("a04-auto-link", "Auto link")]),
      boxPart("a04-loop", PART_ANIMATIONS.loop, [textPart("a04-loop-text", "Loop"), buttonPart("a04-loop-link", "Loop link")]),
      boxPart("a04-flash", PART_ANIMATIONS.flash, [textPart("a04-flash-text", "Flash")]),
      buttonPart("a04-click", "Click"),
    ]),
  },
});

/** The marks the generated rules key on (design 6.1), as the steps find the fixture's elements. */
const HOVER_BUTTON = '[data-ra-hover="scaleUp"]';
const AUTO_BOX = '[data-ra-play-on="load"][data-ra-follow]';
const LOOP_BOX = '[data-ra-play-on="hover"]';
const FLASH_BOX = '[data-ra-play="flash"]';
const CLICK_BUTTON = '[data-ra-play-on="click"]';

/**
 * The editor run's steps for the entrance runtime of the per-component animation setting (RS-ANIM-03, design 6.3 and 7):
 *
 * The test site's sections get a scroll entrance (`animation.enter`, written through the editor's own draft route, as the
 * editor has no panel for it before RS-ANIM-05), and a visitor's view of the site (`/restoria/sites/<slug>/view`, in its own
 * browser context that only reaches the editor's own address) shows, at 390 and 1280 px:
 * 1. an entrance plays: a section's element below the first screen waits hidden (`data-ra-state="pending"`, opacity 0), is set
 *    `in` when scrolled to (the browser reports an `ra-enter-slide` animation starting) and ends `done`, fully opaque; the
 *    `display: contents` wrapper never gets a state of its own; and scrolling the whole page shifts nothing (layout shift 0);
 * 2. `stillOn: { phone: true }`: at 390 nothing waits or moves, at 1280 the entrance still plays;
 * 3. reduced motion emulated: nothing waits, no entrance animation runs, every target is opaque, layout shift 0;
 * 4. `reducedMotion: "fade"` under reduced motion: the block still waits hidden and plays only the opacity fade;
 * 5. scripts off (design rule 18): a static page of the engine's own server drawing (`SectionRenderer`, wrapper and generated
 *    stylesheet, written by `anim-fixture-page.mts` from the doctor example) shows every animated block fully opaque after 1500 ms
 *    at 390 and 1280, a load entrance included, and no element holds a waiting state.
 * 6. hover, play and click (RS-ANIM-04): a fixture section (`FIXTURE_SECTION`) is added as the home page's first section, the site's
 *    motion level is set to «lively» and a site kind is set, and a visitor's view shows: an own hover moves its button under the pointer and
 *    under a keyboard (Tab) and ends when either leaves; on a touch phone (`hover: none`) a tap leaves no hover state; reduced motion
 *    moves nothing and plays nothing (a flash included); an automatic play is cut to at most 5 s, pauses on hover and on focus while the
 *    scroll-linked effect on the same element keeps running, and ends; a hover loop runs only while hover or focus is on its element; a site
 *    kind's own hover «none» keeps a level-lifted button still where the level lifts it otherwise; a site kind's click play starts, restarts
 *    on a second click and never prevents the click, so its link still navigates.
 * The site is left as it was (the draft is put back, no `animation` key on any section). Steps 1 to 4 drive the editor's preview frame,
 * which draws the same sections and the same script (`PreviewSections`); the public page's own script island is only drawn by a built
 * page, which this run does not serve.
 *
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page (open on `siteA`), the first test site
 * and the run's helpers (`step`, `assert`, `api`, …).
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
export async function animRuntimeSteps(run, page, siteA, helpers) {
  const { step, assert, api, waitUntil, waitForPreview, readDraft } = helpers;
  const { baseUrl } = run.config;
  const slug = siteA.slug;
  const editorUrl = `${baseUrl}/restoria/sites/${slug}`;
  const viewUrl = `${editorUrl}/view`;
  const PHONE = { width: 390, height: 844 };
  const DESKTOP = { width: 1280, height: 800 };
  /** The entrance every section gets: a 60 px rise over half a second, so it is long enough to catch and far enough to see. */
  const ENTRANCE = { enter: { effect: "slide", distance: 60, duration: 500 } };

  /** Writes (or, with `null`, removes) `animation` on every inline section of the home page but the first, and reopens the editor on the saved draft. */
  async function setAnimation(animation) {
    const draft = await readDraft(page, slug);
    const sections = draft.base.pages.find((entry) => entry.slug === "home").sections;
    let changed = false;
    sections.forEach((section, index) => {
      if (index === 0 || !("type" in section)) return;
      if (animation === null && "animation" in section) {
        delete section.animation;
        changed = true;
      } else if (animation !== null) {
        section.animation = animation;
        changed = true;
      }
    });
    if (!changed) return;
    const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, draft.base, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 200 && put.json?.ok, `writing the sections' animation answered ${put.status} ${JSON.stringify(put.json)}`);
    await page.goto(editorUrl);
    await waitForPreview(page);
  }

  /** A visitor's own browser context: it reaches only the editor's address, whatever the site asks for. */
  async function visitor(viewport, { reducedMotion = false, scripts = true, touch = false } = {}) {
    // `touch`: a phone with no pointer to hover with (`hover: none`), so a tap must leave no hover state behind.
    const context = await page.context().browser().newContext({ viewport, locale: "el-GR", reducedMotion: reducedMotion ? "reduce" : "no-preference", javaScriptEnabled: scripts, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      const local = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.protocol === "data:" || url.protocol === "blob:";
      return local ? route.continue() : route.abort();
    });
    const tab = await context.newPage();
    tab.setDefaultTimeout(30_000);
    return { context, tab };
  }

  /** Opens the site's view and waits until its sections are drawn, the entrance script has run and the page is quiet. */
  async function openView(tab) {
    await tab.goto(viewUrl);
    await tab.locator('[data-section-index][data-ra-scope="section"]').first().waitFor({ state: "attached" });
    await tab.waitForLoadState("load");
    await tab.waitForTimeout(1_500);
    // Every start of an entrance is recorded from here on.
    await tab.evaluate(() => {
      window.__raStarted = [];
      document.addEventListener("animationstart", (event) => window.__raStarted.push(event.animationName));
    });
  }

  /** The elements the entrances act on: the real children of every section wrapper that carries one (the editor's empty card has no box). */
  const TARGETS = `() => [...document.querySelectorAll('[data-section-index][data-ra-scope="section"]')].flatMap((wrapper) => [...wrapper.children].filter((child) => child.getClientRects().length > 0))`;

  /** What the entrance script has done to the targets now. */
  function readTargets(tab) {
    return tab.evaluate(`(() => {
      const targets = (${TARGETS})();
      const wrappers = [...document.querySelectorAll('[data-section-index][data-ra-scope="section"]')];
      return {
        wrappers: wrappers.length,
        wrapperStates: wrappers.map((wrapper) => wrapper.getAttribute("data-ra-state")),
        states: targets.map((target) => target.getAttribute("data-ra-state")),
        pendingOpacity: targets.filter((target) => target.getAttribute("data-ra-state") === "pending").map((target) => getComputedStyle(target).opacity),
        unmarkedBelow: targets.filter((target) => target.getAttribute("data-ra-state") === null && target.getBoundingClientRect().top > window.innerHeight + 200).length,
        opacities: targets.map((target) => getComputedStyle(target).opacity),
        started: window.__raStarted,
      };
    })()`);
  }

  /** Scrolls the whole page down and up again in half-screen steps, and answers the summed layout shift (started after the page settled). */
  async function scrollShift(tab) {
    await tab.evaluate(() => {
      window.__raShifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__raShifts.push(entry.value);
      }).observe({ type: "layout-shift", buffered: false });
    });
    await tab.evaluate(async () => {
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      const stepSize = Math.max(200, Math.floor(window.innerHeight / 2));
      for (let top = 0; top <= document.documentElement.scrollHeight; top += stepSize) {
        window.scrollTo({ top, behavior: "instant" });
        await wait(150);
      }
      await wait(1_000);
      window.scrollTo({ top: 0, behavior: "instant" });
      await wait(300);
    });
    const shifts = await tab.evaluate(() => window.__raShifts);
    return shifts.reduce((sum, value) => sum + value, 0);
  }

  /** Scrolls the first waiting target into the middle of the screen. */
  function scrollToFirstPending(tab) {
    return tab.evaluate(`(() => {
      const target = (${TARGETS})().find((candidate) => candidate.getAttribute("data-ra-state") === "pending");
      target?.scrollIntoView({ block: "center", behavior: "instant" });
      return target !== undefined;
    })()`);
  }

  /** The draft as it was before the hover, play and click steps changed it (null until they do). */
  let originalBase = null;

  /** Changes the draft (the fixture section, the motion level, the site kinds) and reopens the editor on it; the first change keeps the draft as it was. */
  async function editDraft(change) {
    const draft = await readDraft(page, slug);
    if (originalBase === null) originalBase = structuredClone(draft.base);
    change(draft.base);
    const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, draft.base, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 200 && put.json?.ok, `writing the hover, play and click fixture answered ${put.status} ${JSON.stringify(put.json)}`);
    await page.goto(editorUrl);
    await waitForPreview(page);
  }

  /** Puts the draft back as it was. */
  async function restoreDraft() {
    if (originalBase === null) return;
    const draft = await readDraft(page, slug);
    const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, originalBase, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 200 && put.json?.ok, `putting the draft back answered ${put.status} ${JSON.stringify(put.json)}`);
    originalBase = null;
  }

  /** The draft with the fixture as the home page's first section, the level «lively» (so the level lifts a button) and the given site kinds. */
  const withFixture = (components) => (base) => {
    const home = base.pages.find((entry) => entry.slug === "home");
    if (!home.sections.some((section) => section.props?.root?.id === "a04-root")) home.sections.unshift(structuredClone(FIXTURE_SECTION));
    base.theme.motion = { level: "lively", ...(components ? { components: structuredClone(components) } : {}) };
  };

  /** Opens the visitor's view and waits for the fixture to be drawn and the page to settle for `settle` ms. */
  async function openFixture(tab, settle = 800) {
    await tab.goto(viewUrl);
    await tab.locator(HOVER_BUTTON).first().waitFor({ state: "attached" });
    await tab.waitForLoadState("load");
    await tab.waitForTimeout(settle);
  }

  /** One computed style property of the first element that matches. */
  const computed = (tab, selector, property) =>
    tab.evaluate(([target, name]) => {
      const element = document.querySelector(target);
      return element ? getComputedStyle(element)[name] : null;
    }, [selector, property]);

  /** The animations of the elements that match `selector` (or the whole page), whose name starts with `prefix`: name, play state, time and length. */
  const animationsOf = (tab, selector, prefix) =>
    tab.evaluate(
      ([target, start]) => {
        const element = target === null ? null : document.querySelector(target);
        return document
          .getAnimations()
          .filter((animation) => (animation.animationName ?? "").startsWith(start) && (element === null || animation.effect?.target === element))
          .map((animation) => {
            const timing = animation.effect.getComputedTiming();
            return { name: animation.animationName, state: animation.playState, time: Number(animation.currentTime), end: Number(timing.endTime), iterations: String(timing.iterations) };
          });
      },
      [selector, prefix],
    );
  const playsOf = (tab, selector = null) => animationsOf(tab, selector, "ra-play");

  /** Presses Tab until the focus is on an element that matches `selector` (a keyboard reaches it: `:focus-visible`). */
  async function tabTo(tab, selector, presses = 120) {
    for (let count = 0; count < presses; count++) {
      await tab.keyboard.press("Tab");
      if (await tab.evaluate((target) => document.activeElement?.matches(target) === true, selector)) return;
    }
    throw new Error(`the keyboard did not reach ${selector} in ${presses} presses of Tab`);
  }

  const blur = (tab) => tab.evaluate(() => document.activeElement?.blur());
  /** The pointer parked on the page's top-left corner, away from the fixture. */
  const parkPointer = (tab) => tab.mouse.move(1, 1);

  try {
    await setAnimation(ENTRANCE);

    for (const [name, viewport] of [["390", PHONE], ["1280", DESKTOP]]) {
      await step(run, page, `a section's entrance plays at ${name}: waits hidden below the fold, plays when scrolled to, ends opaque, the wrapper never gets a state, layout shift 0`, async () => {
        const { context, tab } = await visitor(viewport);
        try {
          await openView(tab);
          const before = await readTargets(tab);
          assert(before.wrappers > 0, `${name}: no section wrapper carries the entrance`);
          assert(before.wrapperStates.every((state) => state === null), `${name}: a display:contents wrapper has a state: ${JSON.stringify(before.wrapperStates)}`);
          assert(before.states.includes("pending"), `${name}: nothing below the first screen waits for its entrance: ${JSON.stringify(before.states)}`);
          assert(before.pendingOpacity.every((opacity) => opacity === "0"), `${name}: a waiting block is not hidden: ${JSON.stringify(before.pendingOpacity)}`);
          assert(before.unmarkedBelow === 0, `${name}: ${before.unmarkedBelow} blocks far below the screen do not wait`);
          assert(await scrollToFirstPending(tab), `${name}: no waiting block to scroll to`);
          await waitUntil(async () => (await readTargets(tab)).started.includes("ra-enter-slide"), `${name}: an ra-enter-slide animation to start`);
          await waitUntil(async () => (await readTargets(tab)).states.includes("done"), `${name}: the entrance to end (data-ra-state="done")`);
          const after = await readTargets(tab);
          assert(after.wrapperStates.every((state) => state === null), `${name}: a wrapper got a state while playing`);
          const shift = await scrollShift(tab);
          assert(shift === 0, `${name}: scrolling the page shifted the layout by ${shift}`);
        } finally {
          await context.close();
        }
      });
    }

    await setAnimation({ ...ENTRANCE, stillOn: { phone: true } });
    await step(run, page, "stillOn phone: at 390 nothing waits or moves, at 1280 the entrance still plays", async () => {
      for (const [name, viewport, waits] of [["390", PHONE, false], ["1280", DESKTOP, true]]) {
        const { context, tab } = await visitor(viewport);
        try {
          await openView(tab);
          const state = await readTargets(tab);
          assert(state.states.includes("pending") === waits, `${name}: waiting blocks ${waits ? "missing" : "present on a phone"}: ${JSON.stringify(state.states)}`);
          if (!waits) {
            assert(state.opacities.every((opacity) => opacity === "1"), `${name}: a still block is not fully opaque`);
            const shift = await scrollShift(tab);
            assert(shift === 0, `${name}: layout shift ${shift}`);
            assert(!(await readTargets(tab)).started.includes("ra-enter-slide"), `${name}: a still block played its entrance`);
          }
        } finally {
          await context.close();
        }
      }
    });

    await setAnimation(ENTRANCE);
    for (const [name, viewport] of [["390", PHONE], ["1280", DESKTOP]]) {
      await step(run, page, `reduced motion at ${name}: nothing waits, no entrance runs, every block is opaque, layout shift 0`, async () => {
        const { context, tab } = await visitor(viewport, { reducedMotion: true });
        try {
          await openView(tab);
          const shift = await scrollShift(tab);
          const state = await readTargets(tab);
          assert(state.wrappers > 0, `${name}: no section wrapper carries the entrance`);
          assert(state.states.every((value) => value === null), `${name}: a block waits or played under reduced motion: ${JSON.stringify(state.states)}`);
          assert(state.opacities.every((opacity) => opacity === "1"), `${name}: not fully opaque: ${JSON.stringify(state.opacities)}`);
          assert(!state.started.some((animation) => animation.startsWith("ra-enter")), `${name}: an entrance animation started: ${JSON.stringify(state.started)}`);
          assert(shift === 0, `${name}: layout shift ${shift}`);
        } finally {
          await context.close();
        }
      });
    }

    for (const [name, viewport] of [["390", PHONE], ["1280", DESKTOP]]) {
      await step(run, page, `scripts off at ${name}: the engine's own page with entrances shows every block at once, and nothing holds a waiting state`, async () => {
        const file = join(tmpdir(), `anim-fixture-${run.stamp}.html`);
        execFileSync(process.execPath, ["--import", "tsx", join(REPOSITORY, "scripts", "e2e-steps", "anim-fixture-page.mts"), file], { cwd: REPOSITORY, stdio: "pipe", timeout: 120_000 });
        const { context, tab } = await visitor(viewport, { scripts: false });
        try {
          await tab.setContent(readFileSync(file, "utf8"), { waitUntil: "load" });
          await tab.waitForTimeout(1_500);
          const result = await tab.evaluate(() => {
            const targets = [...document.querySelectorAll("[data-ra-enter]")].flatMap((carrier) => (carrier.hasAttribute("data-ra-scope") ? [...carrier.children] : [carrier]));
            return {
              wrappers: document.querySelectorAll("[data-ra-scope]").length,
              loads: document.querySelectorAll('[data-ra-enter-on="load"]').length,
              states: document.querySelectorAll("[data-ra-state]").length,
              hidden: targets.filter((target) => target.getClientRects().length > 0 && getComputedStyle(target).opacity !== "1").length,
              counted: targets.length,
            };
          });
          assert(result.wrappers > 0 && result.loads > 0 && result.counted > 0, `${name}: the fixture page carries no entrances: ${JSON.stringify(result)}`);
          assert(result.states === 0, `${name}: ${result.states} elements hold a waiting state without a script`);
          assert(result.hidden === 0, `${name}: ${result.hidden} of ${result.counted} animated blocks are not fully opaque with scripts off`);
        } finally {
          await context.close();
          rmSync(file, { force: true });
        }
      });
    }

    await setAnimation({ ...ENTRANCE, reducedMotion: "fade" });
    await step(run, page, "reducedMotion fade at 1280: the block still waits hidden and plays only the opacity fade", async () => {
      const { context, tab } = await visitor(DESKTOP, { reducedMotion: true });
      try {
        await openView(tab);
        const before = await readTargets(tab);
        assert(before.states.includes("pending"), `a fade choice does not wait: ${JSON.stringify(before.states)}`);
        assert(await scrollToFirstPending(tab), "no waiting block to scroll to");
        await waitUntil(async () => (await readTargets(tab)).started.includes("ra-enter-fade"), "the ra-enter-fade animation to start");
        const started = (await readTargets(tab)).started;
        assert(started.every((animation) => animation === "ra-enter-fade"), `more than the fade ran: ${JSON.stringify(started)}`);
      } finally {
        await context.close();
      }
    });

    // ---- RS-ANIM-04: hover, play and click ------------------------------------------------------------------------------------------
    await setAnimation(null);
    await hoverPlayClickSteps();
  } finally {
    // A failure above must not leave an animation on the test site; a failure here is logged, so it cannot hide the first one.
    try {
      await restoreDraft();
      await setAnimation(null);
    } catch (err) {
      console.log(`[anim-runtime] could not reset the test site: ${err instanceof Error ? err.message : err}`);
    }
  }

  async function hoverPlayClickSteps() {
    await editDraft(withFixture(null));

    await step(run, page, "an own hover at 1280: the pointer moves the button and leaving ends it; a keyboard on it moves it too and leaving ends that", async () => {
      const { context, tab } = await visitor(DESKTOP);
      try {
        await openFixture(tab);
        assert((await computed(tab, HOVER_BUTTON, "scale")) === "none", "at rest the hover button is scaled");
        await tab.hover(HOVER_BUTTON);
        await tab.waitForTimeout(600);
        const pointer = await computed(tab, HOVER_BUTTON, "scale");
        assert(pointer !== "none" && parseFloat(pointer) > 1, `the pointer on the button did not grow it: scale ${pointer}`);
        await parkPointer(tab);
        await tab.waitForTimeout(600);
        assert((await computed(tab, HOVER_BUTTON, "scale")) === "none", "the button stays grown after the pointer left");
        await tabTo(tab, HOVER_BUTTON);
        await tab.waitForTimeout(600);
        const keyboard = await computed(tab, HOVER_BUTTON, "scale");
        assert(keyboard !== "none" && parseFloat(keyboard) > 1, `a keyboard on the button did not grow it: scale ${keyboard}`);
        await blur(tab);
        await tab.waitForTimeout(600);
        assert((await computed(tab, HOVER_BUTTON, "scale")) === "none", "the button stays grown after the focus left");
      } finally {
        await context.close();
      }
    });

    await step(run, page, "touch at 390 (a phone with no hover): a tap leaves no hover state behind", async () => {
      const { context, tab } = await visitor(PHONE, { touch: true });
      try {
        await openFixture(tab);
        assert((await tab.evaluate(() => matchMedia("(hover: hover)").matches)) === false, "the emulated phone claims a pointer that hovers");
        await tab.locator(HOVER_BUTTON).first().tap();
        await tab.waitForTimeout(600);
        const scale = await computed(tab, HOVER_BUTTON, "scale");
        assert(scale === "none", `a tap left the hover end state on the button: scale ${scale}`);
        await tab.locator(LOOP_BOX).first().tap();
        await tab.waitForTimeout(400);
        assert((await playsOf(tab, LOOP_BOX)).length === 0, "a tap started a hover loop that nothing stops");
      } finally {
        await context.close();
      }
    });

    await step(run, page, "reduced motion at 1280: a hover moves nothing, no play runs (a flash included), a hover loop stays still", async () => {
      const { context, tab } = await visitor(DESKTOP, { reducedMotion: true });
      try {
        await openFixture(tab, 300);
        assert((await playsOf(tab)).length === 0, `a play runs under reduced motion: ${JSON.stringify(await playsOf(tab))}`);
        assert((await computed(tab, FLASH_BOX, "opacity")) === "1", "a flash dips the opacity under reduced motion");
        await tab.hover(HOVER_BUTTON);
        await tab.waitForTimeout(600);
        assert((await computed(tab, HOVER_BUTTON, "scale")) === "none", "a hover grew a button under reduced motion");
        await tab.hover(LOOP_BOX);
        await tab.waitForTimeout(400);
        assert((await playsOf(tab, LOOP_BOX)).length === 0, "a hover loop ran under reduced motion");
      } finally {
        await context.close();
      }
    });

    await step(run, page, "an automatic play at 1280: it is cut to at most 5 s, pauses on hover and on focus while its scroll-linked effect keeps running, and ends", async () => {
      const { context, tab } = await visitor(DESKTOP);
      try {
        await openFixture(tab, 300);
        const flash = await playsOf(tab, FLASH_BOX);
        assert(flash.length === 1 && flash[0].name === "ra-play-flash", `the flash does not play without reduced motion (the control of the step above): ${JSON.stringify(flash)}`);
        const [auto] = await playsOf(tab, AUTO_BOX);
        assert(auto?.name === "ra-play-bob" && auto.state === "running", `the automatic play is not running: ${JSON.stringify(auto)}`);
        assert(auto.end <= 5000, `the automatic play lasts ${auto.end} ms: the server cuts it to 5000`);
        await tab.locator(`${AUTO_BOX} :is(a,button)`).first().focus();
        await tab.waitForTimeout(250);
        assert((await playsOf(tab, AUTO_BOX))[0]?.state === "paused", "the play did not pause while focus is inside its element");
        assert((await animationsOf(tab, AUTO_BOX, "ra-follow")).every((entry) => entry.state === "running"), "the scroll-linked effect froze with the play");
        await blur(tab);
        await tab.waitForTimeout(250);
        assert((await playsOf(tab, AUTO_BOX))[0]?.state === "running", "the play stays paused after the focus left");
        // `force`: the bobbing box never holds still, and Playwright's hover would wait for it until the play had ended.
        await tab.hover(AUTO_BOX, { force: true });
        await tab.waitForTimeout(250);
        const hovered = await playsOf(tab, AUTO_BOX);
        assert(hovered[0]?.state === "paused", `the play did not pause under the pointer: ${JSON.stringify(hovered)}`);
        const followed = await animationsOf(tab, AUTO_BOX, "ra-follow");
        assert(followed.length > 0 && followed.every((entry) => entry.state === "running"), `the scroll-linked effect did not keep running under the pointer: ${JSON.stringify(followed)}`);
        await parkPointer(tab);
        await tab.waitForTimeout(250);
        assert((await playsOf(tab, AUTO_BOX))[0]?.state === "running", "the play stays paused after the pointer left");
      } finally {
        await context.close();
      }
    });

    await step(run, page, "an automatic play at 1280 left alone ends: no play of the fixture is left after 6 s", async () => {
      const { context, tab } = await visitor(DESKTOP);
      try {
        await openFixture(tab, 300);
        await waitUntil(async () => (await playsOf(tab, AUTO_BOX)).length === 0, "the automatic play to end", 6000);
        assert((await tab.evaluate((target) => document.querySelector(target)?.getAttribute("data-ra-state"), AUTO_BOX)) === null, "a load play left a state on its element");
      } finally {
        await context.close();
      }
    });

    await step(run, page, "a hover loop at 1280 runs only while hover or focus is on its element: the pointer starts it and leaving stops it, a keyboard starts it and leaving stops it", async () => {
      const { context, tab } = await visitor(DESKTOP);
      try {
        await openFixture(tab);
        assert((await playsOf(tab, LOOP_BOX)).length === 0, "a hover loop runs at rest");
        await tab.hover(LOOP_BOX);
        await tab.waitForTimeout(300);
        const pointer = await playsOf(tab, LOOP_BOX);
        assert(pointer.length === 1 && pointer[0].iterations === "Infinity" && pointer[0].state === "running", `the pointer did not start the loop: ${JSON.stringify(pointer)}`);
        await parkPointer(tab);
        await tab.waitForTimeout(400);
        assert((await playsOf(tab, LOOP_BOX)).length === 0, "the loop goes on after the pointer left");
        await tabTo(tab, `${LOOP_BOX} :is(a,button)`);
        await tab.waitForTimeout(300);
        assert((await playsOf(tab, LOOP_BOX)).length === 1, "a keyboard on the element did not start the loop");
        await blur(tab);
        await tab.waitForTimeout(400);
        assert((await playsOf(tab, LOOP_BOX)).length === 0, "the loop goes on after the focus left");
      } finally {
        await context.close();
      }
    });

    /** The first button the level lifts (the hook class `.m-button`, drawn by the site's presets) that a visitor can see. */
    const LIFTED = ".m-button:visible";
    await step(run, page, "a level-lifted button at 1280: the level moves it under the pointer; an own hover «none» (the site's button kind) keeps it still", async () => {
      for (const [components, moves] of [[null, true], [KIND_NONE, false]]) {
        await editDraft(withFixture(components));
        const { context, tab } = await visitor(DESKTOP);
        try {
          await openFixture(tab);
          const button = tab.locator(LIFTED).first();
          assert((await button.count()) > 0, "the site has no visible .m-button for the level to lift");
          await button.hover();
          await tab.waitForTimeout(700);
          const translate = await button.evaluate((element) => getComputedStyle(element).translate);
          if (moves) assert(translate !== "none", `the level did not lift the button (the control of this step): translate ${translate}`);
          else {
            assert(translate === "none", `a button with an own hover «none» moved: translate ${translate}`);
            assert((await button.getAttribute("data-ra-hover")) === "none", "the server did not mark the button with its own none");
          }
        } finally {
          await context.close();
        }
      }
    });

    await step(run, page, "a site kind's click play at 1280: a click starts it, a second click restarts it from the first frame, the click is never prevented and the link still navigates", async () => {
      await editDraft(withFixture(KIND_CLICK));
      const { context, tab } = await visitor(DESKTOP);
      try {
        await openFixture(tab);
        await tab.evaluate(() => {
          const target = [...document.querySelectorAll('[data-ra-play-on="click"]')].find((element) => element.textContent?.trim() === "Click");
          target?.setAttribute("data-e2e-click", "");
          window.__raClicks = [];
          window.addEventListener("click", (event) => window.__raClicks.push(event.defaultPrevented));
        });
        const target = '[data-e2e-click]';
        assert((await tab.locator(target).count()) === 1, "no button of the click fixture carries the site kind's click play");
        assert((await playsOf(tab, target)).length === 0, "a click play runs before any click");
        // The play moves the box by `transform`: sampled while it runs, it never leaves 12 px (design rule 16, review 1, finding 2).
        await tab.evaluate((selector) => {
          const element = document.querySelector(selector);
          window.__raReach = 0;
          const sample = () => {
            const matrix = new DOMMatrix(getComputedStyle(element).transform);
            window.__raReach = Math.max(window.__raReach, Math.abs(matrix.m41), Math.abs(matrix.m42));
            window.__raSampling = requestAnimationFrame(sample);
          };
          sample();
        }, target);
        await tab.locator(target).click();
        await waitUntil(async () => (await playsOf(tab, target)).length === 1, "the click play to start");
        assert((await tab.locator(target).getAttribute("data-ra-state")) === "play", "the first click did not set the play state");
        await tab.waitForTimeout(400);
        const [before] = await playsOf(tab, target);
        // `force`: the button is mid-shake, and a plain click would wait for it to stand still, which is the end of the play.
        await tab.locator(target).click({ force: true });
        const [after] = await playsOf(tab, target);
        assert(after && after.time < before.time - 150, `the second click did not restart the play: ${before.time} ms then ${after?.time} ms`);
        const clicks = await tab.evaluate(() => window.__raClicks);
        assert(clicks.length === 2 && clicks.every((prevented) => prevented === false), `a click was prevented: ${JSON.stringify(clicks)}`);
        assert((await tab.evaluate(() => location.hash)) === "#a04", "the link did not navigate to its anchor");
        await waitUntil(async () => (await playsOf(tab, target)).length === 0 && (await tab.locator(target).getAttribute("data-ra-state")) === "done", "the click play to end and the state to be done", 4000);
        // The end of the play gives back no finished animation: the top section's welcome and an entrance would restart from their first frame (review 1, finding 1).
        await tab.waitForTimeout(150);
        for (const prefix of ["hero-welcome", "ra-enter-"]) assert((await animationsOf(tab, target, prefix)).length === 0, `${prefix} ran again when the click play ended`);
        assert((await tab.locator(target).evaluate((element) => Number(getComputedStyle(element).opacity))) === 1, "the button is not faded out after its click play");
        const reach = await tab.evaluate(() => {
          cancelAnimationFrame(window.__raSampling);
          return window.__raReach;
        });
        assert(reach > 0 && reach <= 12.5, `the click play moved the box ${reach} px: it must move, and at most 12 px`);
      } finally {
        await context.close();
      }
    });
  }
}
