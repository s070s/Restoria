/**
 * The editor run's steps for the motion of the dr-deigmatias release (DRK1112, stream `feat/drk1112-motion`):
 *
 * 1. «Στυλ» → «Κίνηση»: each choice is saved with the draft, the preview frame carries `data-motion`, and «Όπως πριν»
 *    stores nothing (the draft has no `theme.motion`).
 * 2. «Ενότητες» → ⋮⋮ → «Χωρίς κίνηση» keeps one section still (the key is saved, the frame's slot carries `data-motion="off"`)
 *    and the same item turns it back (the key is gone).
 * 3. A visitor's view of the site (`/restoria/sites/<slug>/view`, the site drawn with no editor around it), in its own
 *    browser context that only reaches the editor's own address:
 *    - the level's entrance runs (calm, lively) or does not (off), and the summed layout shift of scrolling the whole
 *      page is 0 at 390 and 1280 (`PerformanceObserver` `layout-shift`, started after the page has settled);
 *    - with reduced motion emulated, every section is shown at once: no block waits for its entrance, no time-based
 *      animation runs, every section's first element is fully opaque;
 * 4. With scripts off, the engine's own server-rendered page (`/el`, which carries no level: no route serves the test
 *    site's built HTML, and its `/view` needs scripts) shows every section; a non-200 answer fails the step.
 * The site is left as it was (no level, no section opted out).
 *
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page (open on `siteA`), the first test site
 * and the run's helpers (`step`, `assert`, `api`, …).
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, `run.created`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
export async function drk1112MotionSteps(run, page, siteA, helpers) {
  const { step, assert, waitUntil, waitForPreview, waitForSave, readDraft, openSiteSettings, openSettingsCard, closeTop } = helpers;
  const { baseUrl } = run.config;
  const slug = siteA.slug;
  const viewUrl = `${baseUrl}/restoria/sites/${slug}/view`;
  const PHONE = { width: 390, height: 844 };
  const DESKTOP = { width: 1280, height: 800 };

  /** The radio of the «Κίνηση» list whose words start with `words` (each choice's sentence follows its name). */
  const levelChoices = {
    asBefore: /^Όπως πριν/,
    off: /^Καμία κίνηση/,
    calm: /^Ήρεμη \(προτεινόμενη\)/,
    lively: /^Ζωντανή/,
  };

  /** Picks a level in «Ρυθμίσεις ιστότοπου» → «Στυλ» and waits for the draft to carry it (`expected`: the keyword, or null for none). */
  async function chooseLevel(choice, expected) {
    const sheet = await openSiteSettings(page);
    const group = (await openSettingsCard(sheet, "style")).getByRole("radiogroup", { name: "Κίνηση", exact: true });
    const radio = group.getByRole("radio", { name: levelChoices[choice] });
    await radio.scrollIntoViewIfNeeded();
    const alreadyChosen = await radio.isChecked();
    const before = (await readDraft(page, slug)).revision;
    await radio.check();
    const draft = alreadyChosen ? await readDraft(page, slug) : await waitForSave(page, slug, before);
    const stored = draft.base.theme.motion;
    assert((stored?.level ?? null) === expected, `the draft stores motion ${JSON.stringify(stored)}, not ${expected}`);
    if (expected === null) assert(!("motion" in draft.base.theme), "«Όπως πριν» left an empty `theme.motion` in the draft");
    await closeTop(page);
    return draft;
  }

  /** The preview frame's `data-motion` (null when the root has none). */
  async function frameLevel() {
    const frame = await waitForPreview(page);
    return frame.locator("html").getAttribute("data-motion");
  }

  const outlineButton = page.locator("[data-outline-button]");
  const handles = page.locator(".outline-list .outline-handle");
  const stillItem = page.getByRole("menuitemcheckbox", { name: "Χωρίς κίνηση", exact: true });
  const homeSection = (draft) => draft.base.pages.find((candidate) => candidate.slug === "home").sections[1];

  async function openRowMenu() {
    if ((await outlineButton.getAttribute("aria-expanded")) !== "true") await outlineButton.click();
    await handles.first().waitFor();
    await handles.nth(1).click();
    await stillItem.waitFor();
  }

  /** Leaves the test site as it was, whatever failed before: no level in the draft, the second home section not opted out. */
  async function resetSite() {
    await chooseLevel("asBefore", null);
    const draft = await readDraft(page, slug);
    if (homeSection(draft).motion === "off") {
      await openRowMenu();
      await stillItem.click();
      await waitForSave(page, slug, draft.revision);
    }
    if ((await outlineButton.getAttribute("aria-expanded")) === "true") await outlineButton.click();
  }

  await page.goto(`${baseUrl}/restoria/sites/${slug}`);
  await waitForPreview(page);

  try {

    await step(run, page, "«Στυλ» → «Κίνηση»: every choice is saved, the preview carries data-motion, «Όπως πριν» stores nothing", async () => {
      assert((await frameLevel()) === null, "a site that sets no level shows a data-motion in the preview");
      for (const [choice, level] of [["calm", "calm"], ["lively", "lively"], ["off", "off"]]) {
        await chooseLevel(choice, level);
        await waitUntil(async () => (await frameLevel()) === level, `the preview to carry data-motion="${level}"`);
      }
      await chooseLevel("asBefore", null);
      await waitUntil(async () => (await frameLevel()) === null, "the preview to lose data-motion again");
    });

    await step(run, page, "«Ενότητες» → ⋮⋮ → «Χωρίς κίνηση» keeps one section still, and turns back", async () => {
      await openRowMenu();
      assert((await stillItem.getAttribute("aria-checked")) === "false", "«Χωρίς κίνηση» starts ticked");
      const before = (await readDraft(page, slug)).revision;
      await stillItem.click();
      const saved = await waitForSave(page, slug, before);
      assert(homeSection(saved).motion === "off", `the section stores motion ${JSON.stringify(homeSection(saved).motion)}`);
      const frame = await waitForPreview(page);
      await frame.locator('[data-section-index="1"][data-motion="off"]').waitFor({ state: "attached" });
      assert((await frame.locator('[data-motion="off"]').count()) === 1, "more than one slot says «no motion»");

      // The same item turns it back, and the key is removed (nothing stays stored).
      await openRowMenu();
      assert((await stillItem.getAttribute("aria-checked")) === "true", "«Χωρίς κίνηση» is not ticked on a section that is still");
      await stillItem.click();
      const restored = await waitForSave(page, slug, saved.revision);
      assert(!("motion" in homeSection(restored)), "turning it back left the key in the draft");
      await waitUntil(async () => (await frame.locator('[data-motion="off"]').count()) === 0, "the slot to lose data-motion");
      if ((await outlineButton.getAttribute("aria-expanded")) === "true") await outlineButton.click();
    });

    /** A visitor's own browser context: it reaches only the editor's address, whatever the site asks for. */
    async function visitor(viewport, { reducedMotion = false, scripts = true } = {}) {
      const context = await page.context().browser().newContext({
        viewport,
        locale: "el-GR",
        reducedMotion: reducedMotion ? "reduce" : "no-preference",
        javaScriptEnabled: scripts,
      });
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        const local = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.protocol === "data:" || url.protocol === "blob:";
        return local ? route.continue() : route.abort();
      });
      const tab = await context.newPage();
      tab.setDefaultTimeout(30_000);
      return { context, tab };
    }

    /** Opens the site's view and waits until its sections are drawn and quiet. */
    async function openView(tab) {
      await tab.goto(viewUrl);
      await tab.locator("[data-section-index]").first().waitFor({ state: "attached" });
      await tab.waitForLoadState("load");
      await tab.waitForTimeout(1_500);
    }

    /** What the scroll entrance has done on the open view: blocks waiting for it and blocks that played it. */
    const entranceCounts = (tab) =>
      tab.evaluate(() => ({ pending: document.querySelectorAll(".reveal-pending").length, played: document.querySelectorAll(".reveal-in").length }));

    /** The summed layout shift of scrolling the whole page down and up again, started after the page settled. */
    async function scrollShift(tab) {
      await tab.evaluate(() => {
        window.__motionShifts = [];
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.hadRecentInput) continue;
            window.__motionShifts.push({ value: entry.value, nodes: (entry.sources ?? []).map((source) => `${source.node?.nodeName ?? "?"}.${source.node?.className ?? ""}`) });
          }
        }).observe({ type: "layout-shift", buffered: false });
      });
      await tab.evaluate(async () => {
        const wait = (ms) => new Promise((done) => setTimeout(done, ms));
        const stepSize = Math.max(200, Math.floor(window.innerHeight / 2));
        for (let top = 0; top <= document.documentElement.scrollHeight; top += stepSize) {
          window.scrollTo({ top, behavior: "instant" });
          await wait(120);
        }
        await wait(800);
        window.scrollTo({ top: 0, behavior: "instant" });
        await wait(300);
      });
      const shifts = await tab.evaluate(() => window.__motionShifts);
      return { total: shifts.reduce((sum, shift) => sum + shift.value, 0), shifts };
    }

    /**
     * Every section of the open view is shown: its first element is opaque, nothing waits for an entrance, nothing is mid-animation.
     * With `colourFades`, a transition of a colour, border, shadow or backdrop only (the top bar after scrolling back up) is
     * allowed: «Χωρίς κίνηση» keeps colour changes (docs/owner/MOTION-AUDIT/), only movement stops.
     */
    async function assertShownAtOnce(tab, what, { colourFades = false } = {}) {
      const state = await tab.evaluate((colourFadesAllowed) => {
        const colourOnly = /^(color|background-color|border(-[a-z]+)*-(color|width)|box-shadow|backdrop-filter|outline-color|fill|stroke)$/;
        const isColourFade = (animation) => colourFadesAllowed && colourOnly.test(animation.transitionProperty ?? "");
        const slots = [...document.querySelectorAll("[data-section-index]")];
        const faded = slots.flatMap((slot) => [...slot.children].filter((child) => child.getBoundingClientRect().height > 0 && getComputedStyle(child).opacity !== "1")).map((child) => `${child.tagName}.${child.className}`);
        const running = document.getAnimations().filter((animation) => animation.timeline instanceof DocumentTimeline && animation.playState === "running");
        const timed = running.filter((animation) => !isColourFade(animation)).map((animation) => {
            const target = animation.effect?.target;
            const where = target ? `${target.tagName?.toLowerCase()}.${String(target.className).slice(0, 60)}` : "?";
            return `${animation.animationName ?? animation.transitionProperty ?? animation.constructor.name} on ${where}`;
          });
        return { sections: slots.length, faded, timed, pending: document.querySelectorAll(".reveal-pending").length, played: document.querySelectorAll(".reveal-in").length };
      }, colourFades);
      assert(state.sections > 0, `${what}: no section is drawn`);
      assert(state.pending === 0 && state.played === 0, `${what}: ${state.pending} blocks wait for an entrance and ${state.played} played one`);
      assert(state.faded.length === 0, `${what}: not fully opaque: ${state.faded.join(", ")}`);
      assert(state.timed.length === 0, `${what}: time-based animations are running: ${state.timed.join(", ")}`);
    }

    for (const [level, choice] of [["calm", "calm"], ["lively", "lively"]]) {
      await step(run, page, `${level}: the entrance runs, and scrolling the whole page shifts nothing (390 and 1280)`, async () => {
        await chooseLevel(choice, level);
        for (const [name, viewport] of [["390", PHONE], ["1280", DESKTOP]]) {
          const { context, tab } = await visitor(viewport);
          try {
            await openView(tab);
            assert((await tab.locator("html").getAttribute("data-motion")) === level, `${name}: the view's root lost data-motion="${level}"`);
            const counts = await entranceCounts(tab);
            assert(counts.pending + counts.played > 0, `${name}: no block waits for its entrance, so the level does nothing`);
            const { total, shifts } = await scrollShift(tab);
            assert(total === 0, `${level} at ${name}: layout shift ${total}: ${JSON.stringify(shifts)}`);
          } finally {
            await context.close();
          }
        }
      });
    }

    for (const [level, choice] of [["calm", "calm"], ["lively", "lively"]]) {
      await step(run, page, `${level} with reduced motion emulated: every section is shown at once (390 and 1280)`, async () => {
        await chooseLevel(choice, level);
        for (const [name, viewport] of [["390", PHONE], ["1280", DESKTOP]]) {
          const { context, tab } = await visitor(viewport, { reducedMotion: true });
          try {
            await openView(tab);
            await assertShownAtOnce(tab, `${level} at ${name}, before scrolling`);
            const { total, shifts } = await scrollShift(tab);
            assert(total === 0, `${level} at ${name} with reduced motion: layout shift ${total}: ${JSON.stringify(shifts)}`);
            await assertShownAtOnce(tab, `${level} at ${name}, after scrolling`);
          } finally {
            await context.close();
          }
        }
      });
    }

    await step(run, page, "off: no block waits for an entrance, and scrolling shifts nothing", async () => {
      await chooseLevel("off", "off");
      const { context, tab } = await visitor(DESKTOP);
      try {
        await openView(tab);
        const counts = await entranceCounts(tab);
        assert(counts.pending === 0 && counts.played === 0, `off: ${counts.pending} blocks wait and ${counts.played} played an entrance`);
        const { total, shifts } = await scrollShift(tab);
        assert(total === 0, `off: layout shift ${total}: ${JSON.stringify(shifts)}`);
        await assertShownAtOnce(tab, "off", { colourFades: true });
      } finally {
        await context.close();
      }
    });

    await step(run, page, "with scripts off, every section of the engine's own server-rendered page is shown", async () => {
      // The scripts are what hide a block below the fold, so with them off nothing may be hidden. The editor's server draws
      // the engine's public page (`/el`, from the repository's own content) as the built site does. That page carries no
      // level (the test site's level lives in its draft, and `/view` draws it with scripts, so it cannot serve a scripts-off
      // check): this checks the level-free rules only. No route serves the test site's built HTML.
      const { context, tab } = await visitor(PHONE, { scripts: false });
      try {
        const response = await tab.goto(`${baseUrl}/el`, { waitUntil: "load" });
        assert(response?.status() === 200, `the scripts-off check: ${baseUrl}/el answered ${response?.status() ?? "nothing"}, not 200`);
        const state = await tab.evaluate(() => {
          const sections = [...document.querySelectorAll("main section")];
          const hidden = sections.filter((section) => getComputedStyle(section).opacity !== "1" || getComputedStyle(section).visibility === "hidden");
          return { count: sections.length, hidden: hidden.length, pending: document.querySelectorAll(".reveal-pending").length, mainOpacity: getComputedStyle(document.querySelector("main") ?? document.body).opacity };
        });
        assert(state.count > 0, "the page has no section");
        assert(state.hidden === 0, `${state.hidden} of ${state.count} sections are hidden with scripts off`);
        assert(state.pending === 0, "a block carries the class that hides it, with scripts off");
        assert(state.mainOpacity === "1", `<main> is not fully opaque with scripts off (${state.mainOpacity})`);
      } finally {
        await context.close();
      }
    });

    await step(run, page, "the site is left as it was: no level in the draft", async () => {
      await chooseLevel("asBefore", null);
      await waitUntil(async () => (await frameLevel()) === null, "the preview to lose data-motion");
    });
  } finally {
    // A failure above must not leave the level or the opted-out section on the test site; a failure here is logged, so it cannot hide the first one.
    try {
      await resetSite();
    } catch (err) {
      console.log(`[motion] could not reset the test site: ${err instanceof Error ? err.message : err}`);
    }
  }
}
