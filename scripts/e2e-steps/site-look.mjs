/**
 * The editor run's steps for the look of the sections (RS-SITE-LOOK-01, stream `feat/site-look-01`):
 *
 * 1. «Στυλ» → «Όψη ενοτήτων» → «Φόντο ενοτήτων» «Εναλλαγή χρωμάτων»: the draft stores `theme.sections.background` (alternate, the page
 *    and the tint, a soft edge) and the preview frame draws each section in a `.section-band` (the first one marked `data-band-first`,
 *    the colours cycling); a second colour list, the edge and a third colour are saved too.
 * 2. «Εστίαση στην κύλιση» «Ξεθώριασμα»: the draft stores `theme.sections.focus`, the frame's stylesheet carries the focus rule
 *    and no section of the frame is marked (a section being edited is never dimmed).
 * 3. «Κίνηση» → «Επιπλέον χρόνος εισόδου» 350: the draft stores `theme.motion.enterExtra`, the frame's reveal duration is what it
 *    was (the engine's 700 ms for a theme with no motion level) plus 350.
 * 4. Every setting set back to «Χωρίς» / 0: the draft holds `theme.sections` and `theme.motion` as the run found them (for a site
 *    from the doctor example neither exists, so nothing stays stored).
 * The site is left as it was.
 *
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page (open on `siteA`), the first test site
 * and the run's helpers (`step`, `assert`, `waitUntil`, …).
 *
 * @param {object} run The run state (`run.config.baseUrl`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
export async function siteLookSteps(run, page, siteA, helpers) {
  const { step, assert, waitUntil, waitForPreview, waitForSave, readDraft, openSiteSettings, openSettingsCard, closeTop } = helpers;
  const { baseUrl } = run.config;
  const slug = siteA.slug;

  const EXTRA = "Επιπλέον χρόνος εισόδου";

  /**
   * The control of the «Όψη ενοτήτων» group named `label` (a list), or of the extra time in «Κίνηση» (UXF-35: a number box like every
   * other number, no longer a list), in «Ρυθμίσεις ιστότοπου» → «Στυλ».
   */
  async function list(sheet, group, label) {
    const card = await openSettingsCard(sheet, "style");
    const select = label === EXTRA ? card.locator('[data-motion-field="enterExtra"] input[type="number"]') : card.getByLabel(`${group}: ${label}`, { exact: true });
    await select.scrollIntoViewIfNeeded();
    return select;
  }

  /** Picks `value` in a list (types it into the extra time's box) and waits for the draft to carry the change; returns the draft (unchanged when the control already showed it). */
  async function choose(group, label, value) {
    const sheet = await openSiteSettings(page);
    const select = await list(sheet, group, label);
    const before = await readDraft(page, slug);
    const draft = (await select.inputValue()) === value ? before : await (async () => {
      if (label === EXTRA) await select.fill(value);
      else await select.selectOption(value);
      return waitForSave(page, slug, before.revision);
    })();
    await closeTop(page);
    return draft;
  }

  const LOOK = "Όψη ενοτήτων";
  const BAND = "Φόντο ενοτήτων";
  const FOCUS = "Εστίαση στην κύλιση";

  /** Every stylesheet of the preview frame, as one text. */
  async function frameStyles() {
    const frame = await waitForPreview(page);
    return (await frame.locator("style").allTextContents()).join("\n");
  }

  /** Sets the three settings to none, whatever failed before (the site starts with none of them: checked below). */
  async function resetSite() {
    await choose(LOOK, BAND, "none");
    await choose(LOOK, FOCUS, "none");
    await choose("Κίνηση", EXTRA, "0");
  }

  /** The reveal duration the engine uses while the theme writes none (`ENGINE_REVEAL_DURATION_MS`, src/lib/motion.ts). */
  const ENGINE_REVEAL_DURATION_MS = 700;

  /** The preview's reveal duration in ms: the property's value, or the engine's own while the theme writes none. */
  async function revealDuration() {
    const frame = await waitForPreview(page);
    const text = await frame.locator("html").evaluate((root) => getComputedStyle(root).getPropertyValue("--motion-reveal-duration").trim());
    return text === "" ? ENGINE_REVEAL_DURATION_MS : parseFloat(text);
  }

  await page.goto(`${baseUrl}/restoria/sites/${slug}`);
  await waitForPreview(page);
  // What the earlier steps left on the site (nothing, for a site from the doctor example): the last step compares with it, and the
  // entrance step adds its extra to whatever the theme's own motion level gives, so neither assumes a theme with no `motion`.
  const initial = (await readDraft(page, slug)).base.theme;
  const initialSections = JSON.stringify(initial.sections ?? null);
  const initialMotion = JSON.stringify(initial.motion ?? null);
  const initialExtra = initial.motion?.enterExtra ?? 0;
  assert(initial.sections === undefined && !initialExtra, "siteA must start with no section look and no extra entrance time");

  try {
    await step(run, page, "«Στυλ» → «Όψη ενοτήτων»: the band is saved and the preview draws a band behind each section", async () => {
      const draft = await choose(LOOK, BAND, "alternate");
      assert(
        JSON.stringify(draft.base.theme.sections?.background) === JSON.stringify({ pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "medium" }),
        `the draft stores ${JSON.stringify(draft.base.theme.sections)}`,
      );
      const frame = await waitForPreview(page);
      await waitUntil(async () => (await frame.locator(".section-band").count()) >= 2, "the preview to draw the section bands");
      assert((await frame.locator(".section-band[data-band-first]").count()) === 1, "exactly one band is the first");
      assert((await frame.locator('.section-band[data-band="0"]').count()) >= 1 && (await frame.locator('.section-band[data-band="1"]').count()) >= 1, "the bands do not cycle through both colours");
      assert((await frame.locator("[data-section-index] > .section-band").count()) === (await frame.locator(".section-band").count()), "a band is not inside its section's slot");

      const second = await choose(LOOK, "Δεύτερο χρώμα", "muted");
      assert(second.base.theme.sections.background.colors.join() === "background,muted", `the colours are ${second.base.theme.sections.background.colors}`);
      const third = await choose(LOOK, "Τρίτο χρώμα", "secondary");
      assert(third.base.theme.sections.background.colors.join() === "background,muted,secondary", "a third colour is not saved");
      // The soft edge blends across the boundary: the first band's colour above it is the last colour (the third).
      const SOFT_EDGE = '[data-band="0"]{background-color:var(--background);--blend-own:var(--background);--blend-top:var(--secondary);--blend-bottom:var(--muted)}';
      await waitUntil(async () => (await frameStyles()).includes(SOFT_EDGE), "the preview to carry the soft edge of three colours");
      const hard = await choose(LOOK, "Όριο ανάμεσα στις ενότητες", "hard");
      assert(hard.base.theme.sections.background.edge === "hard", "the hard edge is not saved");
      await waitUntil(async () => !(await frameStyles()).includes("--blend-top"), "the preview to lose the soft edge");
      const flow = await choose(LOOK, BAND, "flow");
      assert(flow.base.theme.sections.background.pattern === "flow", "the flow pattern is not saved");
      await waitUntil(async () => (await frameStyles()).includes("linear-gradient(to bottom,var(--background),var(--muted))"), "the preview to carry the flow gradient");
    });

    await step(run, page, "«Εστίαση στην κύλιση»: the focus is saved, its rule reaches the preview, and no section of the preview is dimmed", async () => {
      const draft = await choose(LOOK, FOCUS, "fade");
      assert(draft.base.theme.sections?.focus === "fade", `the draft stores focus ${JSON.stringify(draft.base.theme.sections?.focus)}`);
      await waitUntil(async () => (await frameStyles()).includes("@keyframes focus-in{"), "the preview to carry the focus rule");
      const frame = await waitForPreview(page);
      assert((await frame.locator("[data-focus-section], [data-focus]").count()) === 0, "a section of the preview is marked for the focus");
    });

    await step(run, page, "«Κίνηση» → «Επιπλέον χρόνος εισόδου»: 350 ms is saved and the preview's entrance is 350 ms longer", async () => {
      const without = (await revealDuration()) - initialExtra;
      const draft = await choose("Κίνηση", EXTRA, "350");
      assert(draft.base.theme.motion?.enterExtra === 350, `the draft stores ${JSON.stringify(draft.base.theme.motion)}`);
      await waitUntil(async () => (await revealDuration()) === without + 350, `the preview's reveal duration to be ${without + 350}ms`);
    });

    await step(run, page, "every setting set back stores nothing: no `theme.sections`, no `theme.motion`", async () => {
      await resetSite();
      const draft = await readDraft(page, slug);
      assert(JSON.stringify(draft.base.theme.sections ?? null) === initialSections, `«Χωρίς» left \`theme.sections\` as ${JSON.stringify(draft.base.theme.sections)}`);
      assert(JSON.stringify(draft.base.theme.motion ?? null) === initialMotion, `0 left \`theme.motion\` as ${JSON.stringify(draft.base.theme.motion)}`);
      const frame = await waitForPreview(page);
      await waitUntil(async () => (await frame.locator(".section-band").count()) === 0, "the preview to lose the bands");
    });
  } finally {
    await resetSite();
  }
}
