/**
 * The editor run's animation-panel step (RS-ANIM-05): the «Κίνηση ενότητας…» command of the outline opens the section's animation panel,
 * an effect is picked, a slider and its number input change a setting, and the draft stores the section's `animation` as the schema reads it
 * (`SectionAnimation`: `{ enter: { effect, duration } }`). It also shows that opening the panel writes nothing, that the preview frame draws
 * the section's entrance marks, and that «Επαναφορά στις ρυθμίσεις του ιστότοπου» deletes the key again.
 *
 * It uses the home page's second section (an inline one, the section `drk1112-motion.mjs` opts out of motion) and leaves the site as it
 * was: no `animation` key on any section, the outline closed.
 *
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario, after the animation runtime step, with the run, the page (open on `siteA`), the
 * first test site and the run's helpers (`step`, `assert`, `api`, …).
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
export async function animPanelSteps(run, page, siteA, helpers) {
  const { step, assert, api, waitUntil, waitForPreview, readDraft, inspector } = helpers;
  const { baseUrl } = run.config;
  const slug = siteA.slug;
  const editorUrl = `${baseUrl}/restoria/sites/${slug}`;

  const outlineButton = page.locator("[data-outline-button]");
  const handles = page.locator(".outline-list .outline-handle");
  const animationItem = page.getByRole("menuitem", { name: "Κίνηση ενότητας…", exact: true });
  const homeSection = (draft) => draft.base.pages.find((candidate) => candidate.slug === "home").sections[1];
  const stored = async () => homeSection(await readDraft(page, slug)).animation;

  async function openRowMenu() {
    if ((await outlineButton.getAttribute("aria-expanded")) !== "true") await outlineButton.click();
    await handles.first().waitFor();
    await handles.nth(1).click();
    await animationItem.waitFor();
  }

  /** Leaves the test site as it was, whatever failed before: no `animation` on the second home section, the outline closed. */
  async function resetSite() {
    const draft = await readDraft(page, slug);
    const section = homeSection(draft);
    if ("animation" in section) {
      delete section.animation;
      const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, draft.base, { "If-Match": `${draft.siteId}:${draft.revision}` });
      assert(put.status === 200 && put.json?.ok, `taking the section's animation off answered ${put.status} ${JSON.stringify(put.json)}`);
    }
    await page.goto(editorUrl);
    await waitForPreview(page);
  }

  await page.goto(editorUrl);
  await waitForPreview(page);

  try {
    await step(run, page, "«Ενότητες» → ⋮⋮ → «Κίνηση ενότητας…» opens the section's animation panel, and opening it writes nothing", async () => {
      const before = await readDraft(page, slug);
      assert(!("animation" in homeSection(before)), "the test section already stores an animation");
      await openRowMenu();
      await animationItem.click();
      const panel = inspector(page).locator("section.admin-anim");
      await panel.waitFor();
      assert((await inspector(page).locator("[data-animation-toggle]").first().getAttribute("aria-expanded")) === "true", "the panel's button is not open");
      // The section's animation lives under «Εμφάνιση» (UXF2-B4-J): the command shows that tab.
      const lookTab = inspector(page).getByRole("tab", { name: "Εμφάνιση", exact: true });
      assert((await lookTab.getAttribute("aria-selected")) === "true", "«Κίνηση ενότητας…» did not open the «Εμφάνιση» tab");
      // A section takes only the entrance: its effect picker is there, with «Καμία» first, and no tab bar.
      assert((await panel.getByRole("tab").count()) === 0, "a section's panel shows tabs");
      assert((await panel.getByRole("button", { name: "Καμία", exact: true }).count()) === 1, "no «Καμία» tile");
      if ((await outlineButton.getAttribute("aria-expanded")) === "true") await outlineButton.click();
      // Anything the panel wrongly saved on opening would land within a second or two.
      await page.waitForTimeout(1_500);
      const after = await readDraft(page, slug);
      assert(after.revision === before.revision, `opening the panel saved the draft (revision ${before.revision} to ${after.revision})`);
    });

    const panel = inspector(page).locator("section.admin-anim");

    await step(run, page, "the panel: an effect, a slider and a number are stored as the section's `animation`", async () => {
      // Pick «Ολίσθηση».
      await panel.getByRole("button", { name: "Ολίσθηση", exact: true }).click();
      await waitUntil(async () => JSON.stringify(await stored()) === JSON.stringify({ enter: { effect: "slide" } }), "the draft to store { enter: { effect: slide } }");

      // The slider: its end is the longest duration the schema takes (3000 ms).
      const slider = panel.locator('[data-anim-field="duration"] input[type="range"]');
      await slider.focus();
      await page.keyboard.press("End");
      await waitUntil(async () => JSON.stringify(await stored()) === JSON.stringify({ enter: { effect: "slide", duration: 3000 } }), "the draft to store the slider's duration of 3000");

      // The number input beside it: a typed value in range is stored, and the slider follows it.
      const number = panel.locator('[data-anim-field="duration"] input[type="number"]');
      await number.fill("900");
      await waitUntil(async () => JSON.stringify(await stored()) === JSON.stringify({ enter: { effect: "slide", duration: 900 } }), "the draft to store the typed duration of 900");
      assert((await slider.inputValue()) === "900", `the slider shows ${await slider.inputValue()}, not the typed 900`);

      // The preview frame draws the section's entrance marks.
      const frame = await waitForPreview(page);
      await frame.locator('[data-section-index="1"][data-ra-enter="slide"]').waitFor({ state: "attached" });
    });

    await step(run, page, "«Επαναφορά στις ρυθμίσεις του ιστότοπου» deletes the section's `animation` key", async () => {
      await panel.getByRole("button", { name: "Επαναφορά στις ρυθμίσεις του ιστότοπου", exact: true }).click();
      await waitUntil(async () => (await stored()) === undefined, "the draft to lose the section's animation key");
      const frame = await waitForPreview(page);
      await waitUntil(async () => (await frame.locator('[data-section-index="1"][data-ra-enter]').count()) === 0, "the preview to lose the entrance marks");
    });
  } finally {
    // A failure above must not leave an animation on the test site; a failure here is logged, so it cannot hide the first one.
    try {
      await resetSite();
    } catch (err) {
      console.log(`[anim-panel] could not reset the test site: ${err instanceof Error ? err.message : err}`);
    }
  }
}
