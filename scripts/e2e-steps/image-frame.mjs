/*
 * The editor run's steps for the «Ελεύθερη» image frame (RS-IMGFRAME-05, IMAGE-FRAME-DESIGN §7 rule 18):
 *
 * 1. A small transparent PNG cut-out (4:5) is written into the test site's media and picked, through the editor's own picker, as the
 *    portrait of a split «Κεντρική εικόνα»; «Πλαίσιο φωτογραφίας» starts on «Με πλαίσιο».
 * 2. «Ελεύθερη (χωρίς πλαίσιο)» stores `portraitFrame: "free"` and the preview draws the whole photo: its box has a transparent
 *    background, radius 0 and visible overflow, the picture is `object-fit: contain`, has no radius or shadow, and, because the
 *    editor's media list carries every file's size (`withMediaSizes`, the sizes the build writes to `media-dimensions.json`), the
 *    picture is sized (`width` and `height` attributes), its drawn ratio equals its natural ratio within 1 % and it is never
 *    drawn larger than the file: the recipe a published site draws.
 *    Run in the light and the dark colour scheme.
 * 3. At 390, 768 and 1280 px the visitor's view of the site shows the same and nothing scrolls sideways, in both schemes.
 * 4. «Με πλαίσιο» brings the framed box back (a background, rounded corners, clipped overflow) and the draft holds no `portraitFrame`.
 * 4b. «Χωρίς φόντο» (RS-IMGFRAME-06) stores `portraitFrame: "plain"`: the box keeps its rounded corners and clipped overflow and the picture
 *    stays `cover`, but the box background is transparent (preview and visitor's view, light and dark); «Με πλαίσιο» deletes the key.
 * 5. A list's bound «Εικόνα» part (a «Σύνθεση» whose list holds two rows of the cut-out) has no picker but shows «Πλαίσιο φωτογραφίας»:
 *    «Ελεύθερη» stores `srcFrame: "free"` on the part and every row draws `object-fit: contain`; «Με πλαίσιο» deletes the key.
 *
 * The draft is put back as it was (in a `finally`, so a failed run puts it back too). The editor has no way to delete a media file,
 * so the two PNGs stay in the test site's media until the run's cleanup removes the site.
 *
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page (open on `siteA`), the first test site and the
 * run's helpers (`step`, `assert`, `api`, …).
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */

/** The cut-out: a 4:5 portrait, small enough that no height cap of the free recipe applies. */
const PNG_WIDTH = 240;
const PNG_HEIGHT = 300;
/** The widths of the three viewports of rule 18, and the two colour schemes the visual asserts run in. */
const VIEWPORTS = Object.freeze([
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1280", width: 1280, height: 800 },
]);
const SCHEMES = Object.freeze(["light", "dark"]);
const TRANSPARENT = "rgba(0, 0, 0, 0)";
/** Within 1 % of each other. */
const RATIO_TOLERANCE = 0.01;
/** The ids of the bound list's parts. */
const LIST_PICTURE_ID = "e2e-if-pic";
const LIST_ROW_COUNT = 2;

export async function imageFrameSteps(run, page, siteA, helpers) {
  const { step, assert, api, waitUntil, waitForPreview, waitForSave, readDraft, inspector, chooseRow, showInInspector } = helpers;
  const slug = siteA.slug;
  const editorUrl = `${run.config.baseUrl}/restoria/sites/${slug}`;
  const viewUrl = `${editorUrl}/view`;
  const portrait = { stem: `e2e-free-${run.stamp}` };
  portrait.path = `content/media/e2e/${portrait.stem}.png`;
  const listPhoto = { stem: `e2e-free-list-${run.stamp}` };
  listPhoto.path = `content/media/e2e/${listPhoto.stem}.png`;

  const frameGroup = () => inspector(page).getByRole("group", { name: "Πλαίσιο φωτογραφίας", exact: true });
  const framedRadio = () => frameGroup().getByLabel("Με πλαίσιο", { exact: true });
  const freeRadio = () => frameGroup().getByLabel("Ελεύθερη (χωρίς πλαίσιο)", { exact: true });
  const plainRadio = () => frameGroup().getByLabel("Χωρίς φόντο", { exact: true });

  const homeOf = (draft) => draft.base.pages.find((entry) => entry.slug === "home");
  const heroOf = (draft) => homeOf(draft).sections.find((section) => section.type === "doctor-hero");
  /** The bound list's picture part (the shape the editor stores: `src: { bind }`). */
  const listPictureOf = (draft) => {
    const section = homeOf(draft).sections.find((entry) => entry.props?.root?.id === "e2e-if-root");
    return section?.props.root.children[0].children.find((part) => part.id === LIST_PICTURE_ID);
  };

  /** The draft as it was before the step changed it (null until it does). */
  let originalBase = null;

  /** Waits for the autosave that follows the change `change` makes, and answers the draft it saved. */
  async function saved(change) {
    const before = (await readDraft(page, slug)).revision;
    await change();
    return waitForSave(page, slug, before);
  }

  /** Changes the draft through the editor's own draft route and reopens the editor on it; the first change keeps the draft as it was. */
  async function editDraft(change) {
    const draft = await readDraft(page, slug);
    if (originalBase === null) originalBase = structuredClone(draft.base);
    change(draft.base);
    const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, draft.base, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 200 && put.json?.ok, `writing the image frame fixture answered ${put.status} ${JSON.stringify(put.json)}`);
    await page.goto(editorUrl);
    await waitForPreview(page);
  }

  /** Puts the draft back as it was. */
  async function restoreDraft() {
    if (originalBase === null) return;
    await waitUntil(async () => (await page.locator(".editor-status").getAttribute("data-save-state")) === "clean", "the last change to be saved");
    const draft = await readDraft(page, slug);
    const put = await api(page, "PUT", `/restoria/sites/${slug}/api/draft?reason=manual`, originalBase, { "If-Match": `${draft.siteId}:${draft.revision}` });
    assert(put.status === 200 && put.json?.ok, `putting the draft back answered ${put.status} ${JSON.stringify(put.json)}`);
    originalBase = null;
    await page.goto(editorUrl);
    await waitForPreview(page);
  }

  /** The fixture's «Σύνθεση»: a list of two own rows whose «Εικόνα» is bound by the one picture part of its template. */
  const listSection = () => ({
    type: "parts",
    props: {
      partsVersion: 1,
      root: {
        id: "e2e-if-root",
        kind: "box",
        children: [
          {
            id: "e2e-if-list",
            kind: "list",
            props: {
              source: "own",
              items: [
                { title: "Ένα", image: listPhoto.path, alt: "Α" },
                { title: "Δύο", image: listPhoto.path, alt: "Β" },
              ],
            },
            children: [{ id: LIST_PICTURE_ID, kind: "image", props: { src: { bind: "image" }, alt: { bind: "alt" }, aspect: "1:1" }, style: { radius: "l", shadow: "soft" } }],
          },
        ],
      },
    },
  });

  /** A transparent 4:5 PNG cut-out (an ellipse on nothing), drawn in the browser so the step needs no image file. */
  const pngDataUrl = () =>
    page.evaluate(
      ([width, height]) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        context.fillStyle = "#c4553a";
        context.beginPath();
        context.ellipse(width / 2, height * 0.62, width * 0.45, height * 0.36, 0, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.arc(width / 2, height * 0.24, width * 0.2, 0, Math.PI * 2);
        context.fill();
        return canvas.toDataURL("image/png");
      },
      [PNG_WIDTH, PNG_HEIGHT],
    );

  /**
   * What the pictures that show `stem` draw, scrolled into view first (a lazy picture below the fold loads then): per picture
   * its loaded state and sizes, its fit, corners and shadow, and the computed look of its box (the picture's parent; a `<picture>` is skipped).
   */
  function pictures(root, stem) {
    return root.locator("img").evaluateAll((images, name) => {
      const shown = images.filter((image) => decodeURIComponent(image.currentSrc || image.src).includes(name));
      return shown.map((image) => {
        image.scrollIntoView({ block: "center", behavior: "instant" });
        const own = getComputedStyle(image);
        const parent = image.parentElement.tagName === "PICTURE" ? image.parentElement.parentElement : image.parentElement;
        const box = getComputedStyle(parent);
        return {
          loaded: image.complete && image.naturalWidth > 0,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
          width: image.offsetWidth,
          height: image.offsetHeight,
          sized: image.hasAttribute("width") && image.hasAttribute("height"),
          fit: own.objectFit,
          radius: own.borderTopLeftRadius,
          shadow: own.boxShadow,
          boxBackground: box.backgroundColor,
          boxRadius: box.borderTopLeftRadius,
          boxOverflow: box.overflow,
        };
      });
    }, stem);
  }

  /** Waits until `count` pictures of `stem` are drawn and loaded, and answers what they draw. */
  async function loadedPictures(root, stem, count, what) {
    return waitUntil(async () => {
      const found = await pictures(root, stem);
      return found.length === count && found.every((picture) => picture.loaded) ? found : null;
    }, what);
  }

  /** The whole photo, no frame (rule 18): a transparent box with radius 0 and visible overflow, the picture contained, and its own ratio when its size is known. */
  function assertFree(picture, label, { box = true } = {}) {
    assert(picture.fit === "contain", `${label}: the picture is drawn ${picture.fit}, not contain: part of the photo is cut off`);
    assert(parseFloat(picture.radius) === 0 && picture.shadow === "none", `${label}: the picture has a radius ${picture.radius} or a shadow ${picture.shadow}`);
    if (!box) return;
    assert(picture.boxBackground === TRANSPARENT, `${label}: the box background is ${picture.boxBackground}, not transparent`);
    assert(parseFloat(picture.boxRadius) === 0, `${label}: the box radius is ${picture.boxRadius}, not 0`);
    assert(picture.boxOverflow === "visible", `${label}: the box overflow is ${picture.boxOverflow}, not visible`);
    assert(picture.sized, `${label}: the picture has no width and height: the preview does not know the file's size, so it draws the unsized recipe, not the published one`);
    // A photo of known size gets width and height attributes: the drawn box has the natural ratio and is never larger than the file.
    const natural = picture.naturalWidth / picture.naturalHeight;
    assert(Math.abs(picture.width / picture.height / natural - 1) <= RATIO_TOLERANCE, `${label}: drawn ${picture.width}x${picture.height}, natural ${picture.naturalWidth}x${picture.naturalHeight}: the ratio differs by more than 1 %`);
    assert(picture.width <= picture.naturalWidth + 1, `${label}: drawn ${picture.width} px wide, larger than the file's ${picture.naturalWidth} px`);
  }

  /** The framed box «Με πλαίσιο» brings back: a background, rounded corners, clipped overflow, the picture covering it. */
  function assertFramed(picture, label) {
    assert(picture.boxBackground !== TRANSPARENT, `${label}: the framed box has no background`);
    assert(parseFloat(picture.boxRadius) > 0, `${label}: the framed box has no rounded corners`);
    assert(picture.boxOverflow === "hidden", `${label}: the framed box overflow is ${picture.boxOverflow}, not hidden`);
    assert(picture.fit === "cover", `${label}: the framed picture is drawn ${picture.fit}, not cover`);
  }

  /** «Χωρίς φόντο»: the framed box (rounded corners, clipped overflow, the picture covering it) with a transparent background. */
  function assertPlain(picture, label) {
    assert(picture.boxBackground === TRANSPARENT, `${label}: the box background is ${picture.boxBackground}, not transparent`);
    assert(parseFloat(picture.boxRadius) > 0, `${label}: the box has no rounded corners: it is not the framed box`);
    assert(picture.boxOverflow === "hidden", `${label}: the box overflow is ${picture.boxOverflow}, not hidden`);
    assert(picture.fit === "cover", `${label}: the picture is drawn ${picture.fit}, not cover`);
  }

  /** A visitor's own browser context in `scheme`: it reaches only the editor's address, whatever the site asks for. */
  async function visitor(viewport, scheme) {
    const context = await page.context().browser().newContext({ viewport: { width: viewport.width, height: viewport.height }, locale: "el-GR", colorScheme: scheme });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      const local = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.protocol === "data:" || url.protocol === "blob:";
      return local ? route.continue() : route.abort();
    });
    const tab = await context.newPage();
    tab.setDefaultTimeout(30_000);
    return { context, tab };
  }

  /** Nothing scrolls sideways: the page is no wider than the window. */
  async function assertNoSidewaysScroll(tab, label) {
    const widths = await tab.evaluate(() => ({ window: window.innerWidth, root: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    assert(widths.root <= widths.window && widths.body <= widths.window, `${label}: the page scrolls sideways (${JSON.stringify(widths)})`);
  }

  /** Opens the visitor's view in each viewport and scheme and runs `check(tab, label)` on it. */
  async function inEveryView(viewports, check) {
    for (const viewport of viewports) {
      for (const scheme of SCHEMES) {
        const { context, tab } = await visitor(viewport, scheme);
        try {
          await tab.goto(viewUrl);
          await tab.locator("[data-section-index]").first().waitFor({ state: "attached" });
          await tab.waitForLoadState("load");
          await check(tab, `${viewport.name} px, ${scheme}`);
        } finally {
          await context.close();
        }
      }
    }
  }

  /** Runs `check(label)` in the editor's preview in each colour scheme, and gives the page its own scheme back. */
  async function inPreviewSchemes(check) {
    try {
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme });
        await check(`preview, ${scheme}`);
      }
    } finally {
      await page.emulateMedia({ colorScheme: null });
    }
  }

  try {
    await step(run, page, "image frame: a transparent PNG cut-out is picked as the split hero's portrait, shown framed", async () => {
      await page.goto(editorUrl);
      await waitForPreview(page);
      for (const photo of [portrait, listPhoto]) {
        const uploaded = await api(page, "POST", `/restoria/sites/${slug}/api/media`, { files: [{ path: photo.path, dataUrl: await pngDataUrl() }] });
        assert(uploaded.status === 200 && uploaded.json?.ok, `the PNG upload answered ${uploaded.status} ${JSON.stringify(uploaded.json)}`);
      }
      // The stored shapes: a split hero with no portrait frame, and the «Σύνθεση» with the bound list as the home page's last section.
      await editDraft((base) => {
        const home = base.pages.find((entry) => entry.slug === "home");
        const hero = home.sections.find((section) => section.type === "doctor-hero");
        assert(hero, "the example's top section is missing");
        hero.props.layout = "split";
        delete hero.props.portraitFrame;
        delete hero.props.portraitSize;
        home.sections.push(listSection());
      });

      await chooseRow(page, "Κεντρική εικόνα");
      // The example's hero keeps its portrait (only the frame keys go), so the picker is spoken «Αλλαγή …» (UXF3-C14-W).
      const opener = inspector(page).getByRole("button", { name: "Αλλαγή φωτογραφίας: Πορτρέτο", exact: true });
      assert(await showInInspector(page, opener), "the split hero's «Πορτρέτο» picker is missing");
      await saved(async () => {
        await opener.click();
        // A tile is named «Εικόνα: <name>» without the media folder (UXF2-B4-G, `tileName` in field-kit.tsx).
        await inspector(page).getByRole("button", { name: `Εικόνα: e2e/${portrait.stem}.png`, exact: true }).click();
      });
      const props = heroOf(await readDraft(page, slug)).props;
      assert(props.portrait === portrait.path, `the picked cut-out is stored as ${JSON.stringify(props.portrait)}`);
      assert(!("portraitFrame" in props), `a new portrait stores portraitFrame ${JSON.stringify(props.portraitFrame)}`);
      assert(await showInInspector(page, frameGroup()), "the «Πλαίσιο φωτογραφίας» choice is missing under the portrait");
      assert(await framedRadio().isChecked(), "«Με πλαίσιο» is not the choice of a new portrait");
      assert(!(await freeRadio().isChecked()), "«Ελεύθερη (χωρίς πλαίσιο)» is ticked on a new portrait");

      const frame = await waitForPreview(page);
      const [drawn] = await loadedPictures(frame, portrait.stem, 1, "the preview to draw the framed cut-out");
      assertFramed(drawn, "framed portrait");
    });

    await step(run, page, "image frame: «Ελεύθερη (χωρίς πλαίσιο)» stores portraitFrame and the preview draws the whole photo, light and dark", async () => {
      await saved(() => freeRadio().check());
      const props = heroOf(await readDraft(page, slug)).props;
      assert(props.portraitFrame === "free", `«Ελεύθερη (χωρίς πλαίσιο)» stored portraitFrame ${JSON.stringify(props.portraitFrame)}`);
      assert(props.portrait === portrait.path, "choosing «Ελεύθερη» changed the portrait");
      const frame = await waitForPreview(page);
      await inPreviewSchemes(async (label) => {
        const [drawn] = await loadedPictures(frame, portrait.stem, 1, `the preview to draw the free cut-out (${label})`);
        assertFree(drawn, label);
      });
    });

    for (const viewport of VIEWPORTS) {
      await step(run, page, `image frame: the free portrait shows whole and nothing scrolls sideways at ${viewport.name} px, light and dark`, async () => {
        await inEveryView([viewport], async (tab, label) => {
          const [drawn] = await loadedPictures(tab, portrait.stem, 1, `the view to draw the free cut-out (${label})`);
          assertFree(drawn, label);
          await assertNoSidewaysScroll(tab, label);
        });
      });
    }

    await step(run, page, "image frame: «Με πλαίσιο» brings the framed box back and the draft holds no portraitFrame", async () => {
      await saved(() => framedRadio().check());
      const props = heroOf(await readDraft(page, slug)).props;
      assert(!("portraitFrame" in props), `«Με πλαίσιο» left portraitFrame ${JSON.stringify(props.portraitFrame)} in the draft`);
      assert(props.portrait === portrait.path, "choosing «Με πλαίσιο» changed the portrait");
      const frame = await waitForPreview(page);
      await inPreviewSchemes(async (label) => {
        const [drawn] = await waitUntil(async () => {
          const found = await pictures(frame, portrait.stem);
          return found.length === 1 && found[0].loaded && found[0].fit === "cover" ? found : null;
        }, `the preview to draw the framed cut-out again (${label})`);
        assertFramed(drawn, label);
      });
    });

    await step(run, page, "image frame: «Χωρίς φόντο» stores portraitFrame plain and the preview keeps the framed box without its background, light and dark", async () => {
      await saved(() => plainRadio().check());
      const props = heroOf(await readDraft(page, slug)).props;
      assert(props.portraitFrame === "plain", `«Χωρίς φόντο» stored portraitFrame ${JSON.stringify(props.portraitFrame)}`);
      assert(props.portrait === portrait.path, "choosing «Χωρίς φόντο» changed the portrait");
      const frame = await waitForPreview(page);
      await inPreviewSchemes(async (label) => {
        const [drawn] = await waitUntil(async () => {
          const found = await pictures(frame, portrait.stem);
          return found.length === 1 && found[0].loaded && found[0].boxBackground === TRANSPARENT ? found : null;
        }, `the preview to draw the portrait without its background (${label})`);
        assertPlain(drawn, label);
      });
      await inEveryView([VIEWPORTS[0]], async (tab, label) => {
        const [drawn] = await loadedPictures(tab, portrait.stem, 1, `the view to draw the portrait without its background (${label})`);
        assertPlain(drawn, label);
        await assertNoSidewaysScroll(tab, label);
      });
      // Back to the framed look: the key goes, as the next step expects.
      await saved(() => framedRadio().check());
      assert(!("portraitFrame" in heroOf(await readDraft(page, slug)).props), "«Με πλαίσιο» left portraitFrame in the draft after «Χωρίς φόντο»");
    });

    await step(run, page, "image frame: a list's bound «Εικόνα» has no picker, «Ελεύθερη» draws every row free and «Με πλαίσιο» deletes srcFrame", async () => {
      // Home's last section is the fixture «Σύνθεση»: open it and its picture part (the list's template).
      const outlineButton = page.locator("[data-outline-button]");
      if ((await outlineButton.getAttribute("aria-expanded")) !== "true") await outlineButton.click();
      await page.locator(".outline-list .outline-select").filter({ hasText: /^\d+\. Σύνθεση/ }).last().click();
      await inspector(page).waitFor();
      const row = inspector(page).locator(`.parts-row .outline-select[data-part-id="${LIST_PICTURE_ID}"]`);
      assert(await showInInspector(page, row), "the part tree has no row for the list's picture");
      await row.click();
      assert(await showInInspector(page, frameGroup()), "a list's bound «Εικόνα» shows no «Πλαίσιο φωτογραφίας»");
      assert((await inspector(page).getByRole("button", { name: /^(Επιλογή|Αλλαγή) (εικόνας|φωτογραφίας)/ }).count()) === 0, "a bound «Εικόνα» has a picker");
      assert(await framedRadio().isChecked(), "«Με πλαίσιο» is not the choice of a bound «Εικόνα» without srcFrame");

      const frame = await waitForPreview(page);
      const framedRows = await loadedPictures(frame, listPhoto.stem, LIST_ROW_COUNT, "the preview to draw both framed rows");
      assert(framedRows.every((picture) => picture.fit === "cover"), `the framed rows are drawn ${framedRows.map((picture) => picture.fit)}, not cover`);
      // The part's own radius and shadow are what «Ελεύθερη» takes away, so the framed rows must show them first.
      assert(framedRows.every((picture) => parseFloat(picture.radius) > 0 && picture.shadow !== "none"), `the framed rows have radius ${framedRows.map((picture) => picture.radius)} and shadow ${framedRows.map((picture) => picture.shadow)}: the part's style is not drawn`);

      await saved(() => freeRadio().check());
      const free = listPictureOf(await readDraft(page, slug));
      assert(free.props.srcFrame === "free", `«Ελεύθερη» stored srcFrame ${JSON.stringify(free.props.srcFrame)} on the bound picture`);
      assert(free.props.src?.bind === "image", `«Ελεύθερη» changed the picture's src to ${JSON.stringify(free.props.src)}`);
      await inPreviewSchemes(async (label) => {
        const rows = await waitUntil(async () => {
          const found = await pictures(frame, listPhoto.stem);
          return found.length === LIST_ROW_COUNT && found.every((picture) => picture.loaded && picture.fit === "contain") ? found : null;
        }, `both list rows to be drawn free (${label})`);
        for (const picture of rows) assertFree(picture, `${label}, list row`, { box: false });
      });
      await inEveryView([VIEWPORTS[0]], async (tab, label) => {
        const rows = await loadedPictures(tab, listPhoto.stem, LIST_ROW_COUNT, `the view to draw the free list rows (${label})`);
        for (const picture of rows) assertFree(picture, `${label}, list row`, { box: false });
        await assertNoSidewaysScroll(tab, label);
      });

      await saved(() => framedRadio().check());
      const framed = listPictureOf(await readDraft(page, slug));
      assert(!("srcFrame" in framed.props), `«Με πλαίσιο» left srcFrame ${JSON.stringify(framed.props.srcFrame)} on the bound picture`);
      await waitUntil(async () => {
        const found = await pictures(frame, listPhoto.stem);
        return found.length === LIST_ROW_COUNT && found.every((picture) => picture.loaded && picture.fit === "cover") ? found : null;
      }, "both list rows to be framed again");
    });
  } finally {
    try {
      await restoreDraft();
    } catch (cleanupError) {
      // A failing restore must not replace the step's real error.
      console.error(cleanupError);
    }
  }
}
