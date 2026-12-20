import { createHash } from "node:crypto";

/**
 * The editor run's steps for the CV and the top section of the dr-deigmatias release (DRK1112, stream
 * `feat/drk1112-cv-hero`): hiding a CV part and showing it again, and picking a hero photo, blurring it and checking
 * the preview. `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page, the first test site
 * and the run's helpers (`step`, `assert`, `api`, …).
 *
 * Site A is a doctor example site: its About page has the CV, its home page the centred top section with the example's
 * `hero-bg.jpg`. Both steps change the draft through the editor's own controls, check the stored props and the
 * preview, and put the stored props back (the hero step in a `finally`, so a failed run puts them back too), so the
 * steps after them see the site as before. The one thing that stays is the photo the hero step uploads and its blurred
 * copy: the editor has no way to delete a media file, so they live in the test site's media until the run's cleanup
 * removes the site.
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, `run.created`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
export async function drk1112CvHeroSteps(run, page, siteA, helpers) {
  const { step, assert, api, waitUntil, waitForPreview, waitForSave, readDraft, inspector, showInInspector, chooseRow, choosePageTab } = helpers;
  const slug = siteA.slug;
  const editorUrl = `${run.config.baseUrl}/restoria/sites/${slug}`;

  /** The first section of `type` on page `pageSlug` of the saved draft. */
  const sectionOf = async (pageSlug, type) => {
    const draft = await readDraft(page, slug);
    return draft.base.pages.find((entry) => entry.slug === pageSlug)?.sections.find((section) => section.type === type);
  };

  /** Waits for the autosave that follows the change `change` makes, and answers the draft it saved. */
  const saved = async (change) => {
    const before = (await readDraft(page, slug)).revision;
    await change();
    return waitForSave(page, slug, before);
  };

  /**
   * Puts the top section's photo props back to `original` through the editor's own draft route (`PUT api/draft`, the call
   * its autosave makes): the photo, and the keys a step may have added (`backgroundSource`, `backgroundBlur`,
   * `backgroundFocusX`) deleted when the section lacked them. The editor has no way to delete a media file, so the uploaded
   * photo and its blurred copy stay in the test site's media, which the run's cleanup removes with the site. Nothing is
   * written when the section already matches; the editor is opened again after a write so it holds the saved draft.
   */
  const restoreHero = async (original) => {
    await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the last change to be saved");
    const draft = await readDraft(page, slug);
    const hero = draft.base.pages.find((entry) => entry.slug === "home")?.sections.find((section) => section.type === "doctor-hero");
    assert(hero, "the example's top section is missing");
    let changed = false;
    for (const key of ["background", "backgroundSource", "backgroundBlur", "backgroundFocusX"]) {
      if (JSON.stringify(hero.props[key]) === JSON.stringify(original[key])) continue;
      changed = true;
      if (key in original) hero.props[key] = original[key];
      else delete hero.props[key];
    }
    if (!changed) return;
    const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, draft.base, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 200 && put.json?.ok, `putting the top section back answered ${put.status} ${JSON.stringify(put.json)}`);
    await page.goto(editorUrl);
    await waitForPreview(page);
  };

  await step(run, page, "CV: «Κρυφές ομάδες» hides the languages in the preview and shows them again", async () => {
    // The quickstart steps before this one leave the page on the dashboard: open the test site's editor first.
    await page.goto(editorUrl);
    await waitForPreview(page);
    // The example's title since UXF-39 (sentence case). It matters only when the tab is in «Περισσότερες σελίδες», as
    // on the Linux runner, whose wider font leaves no room for the tab.
    await choosePageTab(page, "about", "Ο ιατρός");
    const frame = await waitForPreview(page);
    await chooseRow(page, "Βιογραφικό");
    const heading = frame.getByText("Ξένες γλώσσες", { exact: true });
    await heading.first().waitFor({ state: "visible" });
    const tick = inspector(page).getByRole("checkbox", { name: "Ξένες γλώσσες", exact: true });
    assert(await showInInspector(page, tick), "«Κρυφές ομάδες» has no «Ξένες γλώσσες» box");
    assert(!(await tick.isChecked()), "a new CV hides nothing: the box starts unticked");
    assert((await inspector(page).getByRole("checkbox").count()) >= 6, "the box list has the five groups and the languages");

    const hidden = await saved(() => tick.check());
    const cv = hidden.base.pages.find((entry) => entry.slug === "about").sections.find((section) => section.type === "cv");
    assert(JSON.stringify(cv.props.hiddenGroups) === JSON.stringify(["languages"]), `the box wrote ${JSON.stringify(cv.props.hiddenGroups)}`);
    await waitUntil(async () => (await heading.count()) === 0, "the languages to leave the preview");
    assert((await frame.getByText("Σπουδές", { exact: true }).count()) > 0, "the other groups stay in the preview");
    assert(JSON.stringify(hidden.base.practice.languages) === JSON.stringify(["el", "en"]), "the languages themselves are not deleted");

    // Shown again: the box unticked, the key left as an empty list (the CV is whole again), the heading back.
    const shown = await saved(() => tick.uncheck());
    const again = shown.base.pages.find((entry) => entry.slug === "about").sections.find((section) => section.type === "cv");
    assert((again.props.hiddenGroups ?? []).length === 0, `unticked, the list is ${JSON.stringify(again.props.hiddenGroups)}`);
    await heading.first().waitFor({ state: "visible" });
    assert(JSON.stringify(shown.base.practice.languages) === JSON.stringify(["el", "en"]), "the languages are still there");
  });

  await step(run, page, "hero: pick a photo, blur it, see the blurred copy in the preview, then give the sharp photo back", async () => {
    // What the example's top section holds before the step, so the end can put exactly that back (a key it lacked is deleted again).
    const original = (await sectionOf("home", "doctor-hero")).props;
    let failed = false;
    try {
      // A photo of the site's own: drawn in the browser as a JPEG, so the step needs no image file.
      const stem = `e2e-hero-${run.stamp}`;
      const photoPath = `content/media/e2e/${stem}.jpg`;
      // The copy is named by the photo and the first 8 hex characters of the SHA-256 of its path (`hero-blur.ts`).
      const copyName = `${stem}-${createHash("sha256").update(photoPath).digest("hex").slice(0, 8)}-blur-soft`;
      const dataUrl = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 1500;
        canvas.height = 1000;
        const context = canvas.getContext("2d");
        for (let x = 0; x < 1500; x += 50) {
          for (let y = 0; y < 1000; y += 50) {
            context.fillStyle = (x / 50 + y / 50) % 2 === 0 ? "#203f6a" : "#e9e0cf";
            context.fillRect(x, y, 50, 50);
          }
        }
        return canvas.toDataURL("image/jpeg", 0.9);
      });
      const uploaded = await api(page, "POST", `/restoria/sites/${slug}/api/media`, { files: [{ path: photoPath, dataUrl }] });
      assert(uploaded.status === 200 && uploaded.json?.ok, `the photo upload answered ${uploaded.status} ${JSON.stringify(uploaded.json)}`);
      // The editor reads the site's media when it opens: open it again so the picker lists the new photo.
      await page.goto(editorUrl);
      const frame = await waitForPreview(page);
      await choosePageTab(page, "home", "Αρχική");
      await chooseRow(page, "Κεντρική εικόνα");

      // Pick it in the library (no blur yet: the photo is stored as it is). The example's hero holds a photo, so the
      // picker reads «Αλλαγή φωτογραφίας…» and is spoken so (UXF3-C14-W).
      const opener = inspector(page).getByRole("button", { name: "Αλλαγή φωτογραφίας: Φωτογραφία φόντου", exact: true });
      assert(await showInInspector(page, opener), "the hero's «Φωτογραφία φόντου» picker is missing");
      const picked = await saved(async () => {
        await opener.click();
        // A tile is named «Εικόνα: <name>» without the media folder (UXF2-B4-G, `tileName` in field-kit.tsx).
        await inspector(page).getByRole("button", { name: `Εικόνα: e2e/${stem}.jpg`, exact: true }).click();
      });
      const plain = (await sectionOf("home", "doctor-hero")).props;
      assert(plain.background === photoPath && !("backgroundBlur" in plain) && !("backgroundSource" in plain), `the picked photo is stored as ${JSON.stringify(plain)}`);
      void picked;

      // Blur it: the server makes content/media/hero/<name>-<hash>-blur-soft.jpg, 1920 px wide, and the section stores the three props.
      const blurGroup = inspector(page).getByRole("radiogroup", { name: "Θόλωμα φωτογραφίας", exact: true });
      assert(await showInInspector(page, blurGroup), "the «Θόλωμα φωτογραφίας» choice is missing");
      const copyPath = `content/media/hero/${copyName}.jpg`;
      // A click, not `check()`: the radio is controlled and takes its state only when the server has answered with the copy, so
      // `check()`'s immediate state test would fail; the wait is the save that follows the answer.
      await saved(() => blurGroup.getByLabel("Απαλό", { exact: true }).click());
      const blurred = (await sectionOf("home", "doctor-hero")).props;
      assert(
        blurred.background === copyPath && blurred.backgroundSource === photoPath && blurred.backgroundBlur === "soft",
        `the blurred photo is stored as ${JSON.stringify({ background: blurred.background, source: blurred.backgroundSource, blur: blurred.backgroundBlur })}`,
      );
      // The copy is a real 1920 px wide JPEG that the editor serves, and the picker still shows the photo that was chosen.
      const served = await page.evaluate(async (url) => {
        const response = await fetch(url);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const bitmap = await createImageBitmap(new Blob([bytes]));
        return { status: response.status, type: response.headers.get("content-type"), start: [...bytes.slice(0, 3)], width: bitmap.width, height: bitmap.height, size: bytes.length };
      }, `/restoria/sites/${slug}/media/hero/${copyName}.jpg`);
      assert(served.status === 200 && served.type?.includes("image/jpeg"), `the copy is served as ${JSON.stringify(served)}`);
      assert(served.start.join() === "255,216,255", "the copy starts like a JPEG");
      assert(served.width === 1920 && served.height === 1280, `the copy is ${served.width}x${served.height}, not 1920x1280`);
      assert(served.size < 120 * 1024, `the copy is ${served.size} bytes`);
      // The path box sits under «Για προχωρημένους» since UXF-05; its value is read without opening it.
      assert((await inspector(page).locator("input[data-path-box]").first().inputValue()) === photoPath, "the picker shows the chosen photo, not its copy");

      // The preview draws the blurred copy as the top section's photo.
      await waitUntil(
        async () => (await frame.locator("img").evaluateAll((images, name) => images.some((image) => image.currentSrc.includes(name) || image.src.includes(name)), `${copyName}`)) === true,
        "the preview to draw the blurred copy",
      );
      const drawn = await frame.locator("img").evaluateAll((images, name) => images.filter((image) => (image.currentSrc || image.src).includes(name)).map((image) => image.naturalWidth), `${copyName}`);
      assert(drawn.length > 0 && drawn.every((width) => width > 0), `the copy did not load in the preview: ${JSON.stringify(drawn)}`);

      // The photo's sideways position is an inline object-position of the same image (the focal point with «Θέση φωτογραφίας»).
      const left = inspector(page).getByRole("radiogroup", { name: "Οριζόντια θέση φωτογραφίας", exact: true });
      assert(await showInInspector(page, left), "the sideways position is missing");
      await saved(() => left.getByLabel("Αριστερά", { exact: true }).check());
      assert((await sectionOf("home", "doctor-hero")).props.backgroundFocusX === "left", "the sideways position was not stored");
      await waitUntil(async () => (await frame.locator("img").evaluateAll((images) => images.some((image) => image.style.objectPosition === "left center"))) === true, "the preview to crop from the left");
      await saved(() => left.getByLabel("Στο κέντρο", { exact: true }).check());

      // None: the sharp photo comes back and the two helper props go.
      assert(await showInInspector(page, blurGroup), "the blur choice is missing");
      await saved(() => blurGroup.getByLabel("Καθόλου", { exact: true }).check());
      const back = (await sectionOf("home", "doctor-hero")).props;
      assert(back.background === photoPath && !("backgroundBlur" in back) && !("backgroundSource" in back), `none stored ${JSON.stringify(back)}`);
      await waitUntil(
        async () => (await frame.locator("img").evaluateAll((images, name) => images.some((image) => (image.currentSrc || image.src).includes(name)), `${copyName}`)) === false,
        "the preview to leave the blurred copy",
      );

      // The example's own photo goes back, as the steps after this one expect it.
      await saved(async () => {
        await opener.click();
        await inspector(page).getByRole("button", { name: "Εικόνα: hero-bg.jpg", exact: true }).click();
      });
      assert((await sectionOf("home", "doctor-hero")).props.background === "content/media/hero-bg.jpg", "the example's hero photo was not put back");
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      try {
        await restoreHero(original);
      } catch (cleanupError) {
        // A failing restore must not replace the step's real error.
        if (!failed) throw cleanupError;
        console.error(cleanupError);
      }
    }
  });
}
