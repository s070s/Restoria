/**
 * The editor run's «fit» steps (RS-UI-FIT): how the editor's screens use their space, measured in the browser at three
 * widths (1024, 1366, 1920 px, 900 px high) in Greek and then in English:
 *
 * 1. The main page's top bar (`.cp-dash-header .cp-dash-actions`): its boxes (search field, buttons, menu buttons) share one
 *    height and one top (±1 px), sit in one row and do not intersect.
 * 2. «Νέος πελάτης…», step 1 with every group opened: no two text boxes intersect; every text box, drop-down and text area has
 *    a `field-size-*` class and is no wider than its cap; no text area has a resize handle (`resize: none`) and each grows
 *    after six lines are typed into it (the typed text is taken out again and the draft the typing started is dropped).
 *
 * 3. «Πελάτες» (a client's record open, or the empty list's new card), «Ρυθμίσεις δημοσίευσης…» and the site editor's «Ρυθμίσεις
 *    ιστότοπου» sheet (every card of it opened in turn): the same field rules as in 2, with no typing (nothing may be saved).
 *
 * The field rules (class, width, overlap, no resize handle) are one function, `checkFields`, for every screen. `scripts/e2e-editor.mjs` calls `editorFitSteps` in the desktop scenario with the run, the page and the run's
 * helpers (see `STEP_HELPERS` there). It ends on the desktop window size and in Greek, where it began.
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.created`, …).
 * @param {import("playwright-core").Page} page The editor page.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */

const WIDTHS = [1024, 1366, 1920];
const HEIGHT = 900;
const LANGUAGES = ["el", "en"];
/** The words the steps look for, in the editor's two interface languages. */
const WORDS = {
  el: { dashboard: "Οι ιστότοποί μου", newClient: "Νέος πελάτης…", publishSettings: "Ρυθμίσεις δημοσίευσης…", more: "Περισσότερα", siteSettings: "Ρυθμίσεις ιστότοπου", preview: "Ζωντανή προεπισκόπηση περιεχομένου" },
  en: { dashboard: "My sites", newClient: "New client…", publishSettings: "Publish settings…", more: "More", siteSettings: "Site settings", preview: "Live preview of the content" },
};
/** How long the editor's preview may take to draw its first section (as the run's own `waitForPreview`). */
const PREVIEW_TIMEOUT_MS = 30_000;
/** The text boxes, drop-downs and text areas: every control that takes typed or chosen text (not a tick, a file or a colour). */
const TEXT_CONTROLS = ":is(input:not([type=checkbox],[type=radio],[type=file],[type=hidden],[type=range],[type=color],[type=submit],[type=button]), select, textarea)";
const TOP_BAR_CHILDREN = ".cp-dash-header .cp-dash-actions > *";
/** What an equal height or top may differ by, in px (sub-pixel rounding). */
const TOLERANCE = 1;
/** Two boxes intersect when the shared area is larger than this, in px². */
const MIN_OVERLAP_AREA = 1;
/** The search field of the top bar is at least this wide (12rem = 192 px; the field may not shrink to a stub). */
const MIN_SEARCH_WIDTH = 190;
/** Six lines typed into a text area: it must have grown by then (its smallest size is three lines). */
const SIX_LINES = Array.from({ length: 6 }, (_, index) => `Γραμμή ${index + 1}`).join("\n");

/**
 * Runs inside the page: the visible boxes of the elements `selector` finds in the last element of `scope` (the whole page
 * for no scope), with what a failure message needs.
 */
function readBoxes({ scope, selector }) {
  const roots = scope ? [...document.querySelectorAll(scope)].slice(-1) : [document];
  const elements = roots.flatMap((root) => [...root.querySelectorAll(selector)]);
  return elements.flatMap((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (rect.width < 2 || rect.height < 2 || style.visibility === "hidden" || style.display === "none") return [];
    const labelElement = element.id ? document.querySelector(`label[for="${CSS.escape(element.id)}"]`) : null;
    const name = element.getAttribute("aria-label") || labelElement?.textContent || element.getAttribute("placeholder") || element.getAttribute("name") || element.textContent || "";
    const maxInline = style.maxInlineSize;
    return [
      {
        // A box in a closed fold has a size and a place but is not drawn: it cannot lie over another.
        drawn: element.checkVisibility(),
        label: name.trim().replace(/\s+/g, " ").slice(0, 40),
        tag: element.tagName.toLowerCase(),
        type: element.getAttribute("type") || "",
        classes: String(element.className),
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        // A cap in px is compared as it is; a percentage or `none` is bounded by the parent's width instead.
        maxPx: maxInline.endsWith("px") ? Number.parseFloat(maxInline) : null,
        parentWidth: element.parentElement ? element.parentElement.clientWidth : 0,
      },
    ];
  });
}

/** One box in words: what it is, its classes, where it sits and how big it is. */
function describeBox(box) {
  const kind = box.type ? `${box.tag}[${box.type}]` : box.tag;
  return `${kind} «${box.label}» (${box.classes || "no class"}) at ${Math.round(box.left)},${Math.round(box.top)} size ${Math.round(box.width)}x${Math.round(box.height)}`;
}

/** Every pair of drawn boxes whose shared area is more than a pixel, in words. */
function intersections(allBoxes) {
  const boxes = allBoxes.filter((box) => box.drawn);
  const found = [];
  for (let first = 0; first < boxes.length; first++) {
    for (let second = first + 1; second < boxes.length; second++) {
      const a = boxes[first];
      const b = boxes[second];
      const sharedWidth = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const sharedHeight = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (sharedWidth > 0 && sharedHeight > 0 && sharedWidth * sharedHeight > MIN_OVERLAP_AREA) found.push(`${describeBox(a)} overlaps ${describeBox(b)}`);
    }
  }
  return found;
}

const spread = (numbers) => Math.max(...numbers) - Math.min(...numbers);

/** The top bar's boxes: one row, one height, one top, no overlap, and a search field that is not a stub. */
function assertTopBar(assert, boxes, context) {
  assert(boxes.length >= 4, `${context}: the top bar has only ${boxes.length} visible boxes`);
  const problems = [];
  if (spread(boxes.map((box) => box.height)) > TOLERANCE) problems.push(`heights differ by ${spread(boxes.map((box) => box.height)).toFixed(1)} px`);
  if (spread(boxes.map((box) => box.top)) > TOLERANCE) problems.push(`tops differ by ${spread(boxes.map((box) => box.top)).toFixed(1)} px (more than one row?)`);
  problems.push(...intersections(boxes));
  const search = boxes.find((box) => box.classes.includes("cp-command-field"));
  if (!search) problems.push("no search field in the top bar");
  else if (search.width < MIN_SEARCH_WIDTH) problems.push(`the search field is only ${Math.round(search.width)} px wide`);
  assert(problems.length === 0, `${context}: ${problems.join("; ")}. Boxes: ${boxes.map(describeBox).join(" | ")}`);
}

/** Text controls: each has a `field-size-*` class and no more than its cap's width; none intersects another. */
function assertFields(assert, boxes, context) {
  const problems = [];
  for (const box of boxes) {
    if (!/\bfield-size-/.test(box.classes)) {
      problems.push(`no field-size class: ${describeBox(box)}`);
      continue;
    }
    const cap = box.maxPx ?? box.parentWidth;
    if (box.width > cap + TOLERANCE) problems.push(`wider than its cap of ${Math.round(cap)} px: ${describeBox(box)}`);
  }
  problems.push(...intersections(boxes));
  assert(problems.length === 0, `${context}: ${problems.join("; ")}`);
}

/**
 * Text areas of `area` (a locator): none has a resize handle; with `grow`, each editable one also grows after six lines are
 * typed into it (its own text is put back afterwards). `grow` stays off where typing would save something.
 */
async function assertTextAreas({ assert, waitUntil }, area, context, grow) {
  const areas = area.locator("textarea");
  for (let index = 0; index < (await areas.count()); index++) {
    const textArea = areas.nth(index);
    if (!(await textArea.isVisible())) continue;
    const name = (await textArea.getAttribute("id")) ?? `#${index}`;
    const resize = await textArea.evaluate((element) => getComputedStyle(element).resize);
    assert(resize === "none", `${context}: the text area ${name} has resize «${resize}», not «none»`);
    if (!grow || !(await textArea.isEditable())) continue;
    const original = await textArea.inputValue();
    const before = (await textArea.boundingBox())?.height ?? 0;
    await textArea.fill(SIX_LINES);
    await waitUntil(async () => ((await textArea.boundingBox())?.height ?? 0) > before, `${context}: the text area ${name} to grow after six lines (it stayed ${Math.round(before)} px high)`);
    await textArea.fill(original);
  }
}

/**
 * The field rules on the last element of `scopeSelector` (a CSS selector, e.g. `dialog[open]`): class, width, overlap, then the
 * text areas of `area`.
 */
async function checkFields(page, helpers, { scopeSelector, area, context, grow }) {
  const boxes = await page.evaluate(readBoxes, { scope: scopeSelector, selector: TEXT_CONTROLS });
  helpers.assert(boxes.length > 0, `${context}: no visible text box found`);
  assertFields(helpers.assert, boxes, context);
  await assertTextAreas(helpers, area, context, grow);
}

/** Opens every closed fold (`<details>`) inside `area`, one click each (the page re-reads the list after every click). */
async function openAllFolds(area) {
  const closed = area.locator("details:not([open]) > summary");
  for (let guard = 0; guard < 12 && (await closed.count()) > 0; guard++) await closed.first().click();
}

/** A site of this run that the editor opens (the first one whose draft answers), or null. */
async function openableSite(page, run, helpers) {
  for (const slug of run.created) {
    const answer = await helpers.api(page, "GET", `/restoria/sites/${slug}/api/draft`);
    if (answer.status === 200) return slug;
  }
  return null;
}

/** The site editor's «Ρυθμίσεις ιστότοπου» sheet: from the toolbar's button, or from «Περισσότερα» where the bar has folded it away. */
async function openSettingsSheet(page, helpers, language) {
  if (await page.locator("[data-site-settings-button]").isVisible()) return helpers.openSiteSettings(page);
  await page.getByRole("button", { name: WORDS[language].more, exact: true }).click();
  await page.getByRole("menuitem", { name: WORDS[language].siteSettings }).first().click();
  const sheet = page.locator("dialog[open]").filter({ has: page.locator("[data-settings-card]") }).last();
  await sheet.waitFor();
  return sheet;
}

/** Switches the editor's interface language with the dashboard's «ΕΛ / EN» shortcut and waits for the page to say so. */
async function chooseLanguage(page, baseUrl, language) {
  await page.goto(`${baseUrl}/restoria`);
  await page.locator(`[data-ui-language="${language}"]`).first().click();
  await page.getByRole("heading", { name: WORDS[language].dashboard }).waitFor();
}

export async function editorFitSteps(run, page, helpers) {
  const { step, assert, waitUntil, openDialog, closeTop } = helpers;
  const { baseUrl } = run.config;
  const desktop = page.viewportSize();

  const closeSheet = async (context) => {
    await closeTop(page);
    await waitUntil(async () => (await page.locator("dialog[open]").count()) === 0, `${context}: the sheet to close`);
  };

  try {
    for (const language of LANGUAGES) {
      if (desktop) await page.setViewportSize(desktop);
      await chooseLanguage(page, baseUrl, language);
      for (const width of WIDTHS) {
        const where = `editor fit ${language} ${width}px`;
        await page.setViewportSize({ width, height: HEIGHT });

        await step(run, page, `${where}: the main page's top bar has one height, one top, one row and no overlap`, async () => {
          await page.goto(`${baseUrl}/restoria`);
          await page.getByRole("heading", { name: WORDS[language].dashboard }).waitFor();
          const boxes = await page.evaluate(readBoxes, { scope: null, selector: TOP_BAR_CHILDREN });
          assertTopBar(assert, boxes, where);
        });

        await step(run, page, `${where}: «Νέος πελάτης…» step 1 with every group open: sized boxes, no overlap, text areas without a handle that grow`, async () => {
          await page.goto(`${baseUrl}/restoria`);
          await page.getByRole("heading", { name: WORDS[language].dashboard }).waitFor();
          // Typing into the sheet starts its draft after half a second: the browser's stored values are put back afterwards.
          const storedBefore = await page.evaluate(() => JSON.stringify(localStorage));
          await page.getByRole("button", { name: WORDS[language].newClient, exact: true }).first().click();
          const sheet = openDialog(page);
          await sheet.getByRole("textbox").first().waitFor();
          await openAllFolds(sheet);
          await checkFields(page, helpers, { scopeSelector: "dialog[open]", area: sheet, context: `${where}, «New client»`, grow: true });
          await closeSheet(`${where}, «New client»`);
          await page.evaluate((stored) => {
            localStorage.clear();
            for (const [key, value] of Object.entries(JSON.parse(stored))) localStorage.setItem(key, value);
          }, storedBefore);
        });

        await step(run, page, `${where}: «Ρυθμίσεις δημοσίευσης…»: sized boxes and no overlap`, async () => {
          await page.goto(`${baseUrl}/restoria`);
          await page.getByRole("heading", { name: WORDS[language].dashboard }).waitFor();
          await page.locator(".cp-dash-header .cp-more-menu").click();
          await page.getByRole("menuitem", { name: WORDS[language].publishSettings, exact: true }).click();
          const sheet = openDialog(page);
          await sheet.getByRole("textbox").first().waitFor();
          await checkFields(page, helpers, { scopeSelector: "dialog[open]", area: sheet, context: `${where}, «Publish settings»`, grow: false });
          await closeSheet(`${where}, «Publish settings»`);
        });

        await step(run, page, `${where}: «Πελάτες»: the list's search and filters and a record's boxes are sized and do not overlap`, async () => {
          await page.goto(`${baseUrl}/restoria/clients`);
          const panel = page.locator(".cp-clients-panel");
          const opener = page.locator(".cp-clients-row, .cp-clients-empty button").first();
          await opener.waitFor();
          // A click before the page is hydrated does nothing: it is repeated until the record's form is there.
          await waitUntil(async () => {
            if ((await panel.locator("form").count()) === 0) await opener.click();
            return (await panel.locator("form").count()) > 0;
          }, `${where}: the record's form to open on «Πελάτες»`);
          await openAllFolds(panel);
          await checkFields(page, helpers, { scopeSelector: "main", area: page.locator("main"), context: `${where}, «Clients»`, grow: false });
        });

        await step(run, page, `${where}: the site editor's «Ρυθμίσεις ιστότοπου»: every card's boxes are sized and do not overlap`, async () => {
          await page.goto(`${baseUrl}/restoria`);
          const slug = await openableSite(page, run, helpers);
          assert(slug !== null, `${where}: the run has no site the editor opens`);
          await page.goto(`${baseUrl}/restoria/sites/${slug}`);
          // The preview's frame is found by its title, which follows the interface language (the run's `waitForPreview` knows the Greek one).
          await page.frameLocator(`iframe[title="${WORDS[language].preview}"]`).locator("[data-section-index]").first().waitFor({ state: "visible", timeout: PREVIEW_TIMEOUT_MS });
          const sheet = await openSettingsSheet(page, helpers, language);
          const cards = await sheet.locator("[data-settings-card]").evaluateAll((elements) => elements.map((element) => element.getAttribute("data-settings-card")));
          assert(cards.length > 0, `${where}: the settings sheet has no cards`);
          for (const card of cards) {
            await helpers.openSettingsCard(sheet, card);
            const context = `${where}, «Site settings» card ${card}`;
            const boxes = await page.evaluate(readBoxes, { scope: "dialog[open]", selector: TEXT_CONTROLS });
            assertFields(assert, boxes, context);
            await assertTextAreas(helpers, sheet, context, false);
          }
          await closeSheet(`${where}, «Site settings»`);
        });
      }
    }
  } finally {
    // Whatever happened, the rest of the run meets the desktop window and Greek again.
    if (desktop) await page.setViewportSize(desktop).catch(() => {});
    await chooseLanguage(page, baseUrl, "el").catch(() => {});
  }
}
