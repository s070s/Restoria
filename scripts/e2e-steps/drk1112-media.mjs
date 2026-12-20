/**
 * The editor run's steps for the media page of the dr-deigmatias release (DRK1112, stream `feat/drk1112-media`): a
 * «Πολυμέσα» page with no links is not shown and has no menu entry; then one item of each kind (a YouTube video, a
 * podcast episode and an audiobook link that play on the page, a social link) is added, ordered and removed in the
 * editor, and the page, loaded afresh, asks no third-party host before a click. `scripts/e2e-editor.mjs` calls it in
 * the desktop scenario with the run, the page, the first test site and the run's helpers (`step`, `assert`, `api`, …).
 *
 * Every locator and label below is one the editor's own steps already use (`chooseRow`, the «Προσθήκη: …» buttons,
 * the row buttons of `ListRowActions`, the outline's handle menu).
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, `run.created`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
export async function drk1112MediaSteps(run, page, siteA, helpers) {
  const { step, assert, waitUntil, waitForPreview, readDraft, chooseRow, choosePageTab } = helpers;
  const slug = siteA.slug;

  const YOUTUBE = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
  const SPOTIFY_EPISODE = "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk";
  const SOUNDCLOUD = "https://soundcloud.com/iatreio-test/episode-1";
  const FACEBOOK = "https://www.facebook.com/iatreio.test";
  const INSTAGRAM = "https://www.instagram.com/iatreio.test";
  const MEDIA_SLUG = "polymesa";
  // The hosts the editor itself may reach (the local server, and the font hosts the run's router lets through).
  const ALLOWED_HOSTS = new Set([new URL(run.config.baseUrl).hostname, "fonts.googleapis.com", "fonts.gstatic.com"]);

  const preview = () => page.frameLocator('iframe[title="Ζωντανή προεπισκόπηση περιεχομένου"]');
  const settingsPane = () => page.locator("[data-editor-panel]").last();
  // A switch's label is its name followed by « — » and its description, so it is found by the start of that text.
  const playSwitch = () => settingsPane().getByRole("checkbox", { name: /^Αναπαραγωγή στη σελίδα/ });
  const outlineButton = () => page.locator("[data-outline-button]");
  const outlineRows = () => page.locator(".outline-list .outline-select");
  const outlineHandles = () => page.locator(".outline-list .outline-handle");
  const mediaPageEntry = () => page.locator(`[data-page-slug="${MEDIA_SLUG}"]`);

  const mediaPageOf = (draft) => draft.base.pages.find((candidate) => candidate.slug === MEDIA_SLUG);
  const sectionOf = (draft, type) => mediaPageOf(draft)?.sections.find((section) => section.type === type);

  /** Opens the «Ενότητες» popover unless it is open. */
  async function openOutline() {
    if ((await outlineButton().getAttribute("aria-expanded")) !== "true") await outlineButton().click();
    await outlineRows().first().waitFor();
  }

  /** Closes the «Ενότητες» popover if it is open. */
  async function closeOutline() {
    if ((await outlineButton().getAttribute("aria-expanded")) === "true") await outlineButton().click();
  }

  /** Shows the section whose outline row says `label` (the media page seeds the audiobook and the social links hidden). */
  async function showSection(label) {
    await openOutline();
    const texts = await outlineRows().allInnerTexts();
    const index = texts.findIndex((text) => new RegExp(`^\\d+\\. ${label}`).test(text));
    assert(index >= 0, `no outline row «${label}» on the media page`);
    await outlineHandles().nth(index).click();
    await page.getByRole("menuitem", { name: "Εμφάνιση ενότητας" }).first().click();
    await closeOutline();
  }

  /** Chooses the media page in the page list and waits for its preview. */
  async function openMediaPage() {
    await choosePageTab(page, MEDIA_SLUG, "Πολυμέσα");
    await waitForPreview(page);
  }

  /** A fresh run of the same flow the editor's own step uses, only when an earlier step has not added the page already. */
  async function ensureMediaPage() {
    if (mediaPageOf(await readDraft(page, slug))) return;
    await page.getByRole("button", { name: "+ Νέα σελίδα", exact: true }).click();
    const dialog = page.locator("dialog[open]").last();
    await dialog.getByLabel("Τύπος σελίδας").selectOption("media");
    await waitUntil(async () => (await dialog.getByLabel("Τίτλος σελίδας").inputValue()) === "Πολυμέσα", "the proposed title of the media page");
    await dialog.getByRole("button", { name: "Δημιουργία", exact: true }).click();
    await mediaPageEntry().waitFor();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => mediaPageOf(await readDraft(page, slug)) !== undefined, "the media page saved");
  }

  await step(run, page, "media page: with no links the page has no menu entry; the preview of «Αρχική» lists no «Πολυμέσα»", async () => {
    // The quickstart steps before this one leave the page on the dashboard: open the test site's editor first.
    await page.goto(`${run.config.baseUrl}/restoria/sites/${slug}`);
    await waitForPreview(page);
    await ensureMediaPage();
    const draft = await readDraft(page, slug);
    const media = mediaPageOf(draft);
    assert(media.enabled !== false, "the media page is switched off, so the check below proves nothing");
    // The seeded rows are empty or placeholders: nothing the site would draw.
    const videos = sectionOf(draft, "video-list")?.props.videos ?? [];
    assert(videos.every((row) => !/youtube\.com|youtu\.be/.test(row.url ?? "")), "the video rows already hold a YouTube link");
    await choosePageTab(page, "home", "Αρχική");
    const frame = await waitForPreview(page);
    await frame.locator("header a[href]").first().waitFor();
    // The frame can still show the media page for a moment (its language link points at the media page), so wait for
    // the home page to replace it; a real menu entry never goes away and still fails here.
    await waitUntil(
      async () => (await frame.locator(`a[href*="${MEDIA_SLUG}"]`).count()) === 0,
      "the empty «Πολυμέσα» page has a menu entry",
    );
  });

  await step(run, page, "media page: add a video, an episode that plays on the page, an audio link and social links", async () => {
    await openMediaPage();
    await chooseRow(page, "Βίντεο YouTube");
    await settingsPane().getByLabel("Σύνδεσμος YouTube προαιρετικό", { exact: true }).first().fill(YOUTUBE);

    await chooseRow(page, "Επεισόδια podcast");
    const episodeSwitch = playSwitch();
    assert(await episodeSwitch.isChecked(), "the media page's podcast does not start with «Αναπαραγωγή στη σελίδα» on");
    await settingsPane().getByLabel("Σύνδεσμος επεισοδίου προαιρετικό", { exact: true }).first().fill(SPOTIFY_EPISODE);

    await showSection("Ηχητικό βιβλίο");
    await chooseRow(page, "Ηχητικό βιβλίο");
    await settingsPane().getByRole("button", { name: "Προσθήκη: σύνδεσμος", exact: true }).click();
    await settingsPane().getByLabel("Πλατφόρμα προαιρετικό", { exact: true }).last().fill("SoundCloud");
    await settingsPane().getByLabel("Σύνδεσμος προαιρετικό", { exact: true }).last().fill(SOUNDCLOUD);

    await showSection("Κοινωνικά δίκτυα");
    await chooseRow(page, "Κοινωνικά δίκτυα");
    await settingsPane().getByRole("button", { name: "Προσθήκη: σύνδεσμος", exact: true }).click();
    await settingsPane().getByLabel("Όνομα προαιρετικό", { exact: true }).last().fill("Η σελίδα μας");
    await settingsPane().getByLabel("Σύνδεσμος προαιρετικό", { exact: true }).last().fill(FACEBOOK);
    await settingsPane().getByRole("button", { name: "Προσθήκη: σύνδεσμος", exact: true }).click();
    await settingsPane().getByLabel("Όνομα προαιρετικό", { exact: true }).last().fill("Instagram");
    await settingsPane().getByLabel("Σύνδεσμος προαιρετικό", { exact: true }).last().fill(INSTAGRAM);

    await page.keyboard.press("Control+S");
    const draft = await waitUntil(async () => {
      const current = await readDraft(page, slug);
      const saved = sectionOf(current, "social-links")?.props.links?.length === 2 && sectionOf(current, "audiobook")?.props.links?.length === 1;
      return saved ? current : null;
    }, "the media page's links saved");
    assert(sectionOf(draft, "video-list").props.videos[0].url === YOUTUBE, "the video link is not saved");
    assert(sectionOf(draft, "episode-list").props.episodes[0].href === SPOTIFY_EPISODE, "the episode link is not saved");
    assert(sectionOf(draft, "episode-list").props.playInPage === true, "the episode list lost its «Αναπαραγωγή στη σελίδα»");
    assert(sectionOf(draft, "audiobook").hidden !== true && sectionOf(draft, "social-links").hidden !== true, "a section is still hidden");
  });

  await step(run, page, "media page: order and remove a social link", async () => {
    await chooseRow(page, "Κοινωνικά δίκτυα");
    await settingsPane().getByRole("button", { name: "Μετακίνηση πάνω: Σύνδεσμος 2", exact: true }).click();
    await page.keyboard.press("Control+S");
    const moved = await waitUntil(async () => {
      const links = sectionOf(await readDraft(page, slug), "social-links")?.props.links ?? [];
      return links[0]?.url === INSTAGRAM && links[1]?.url === FACEBOOK ? links : null;
    }, "the social links in the new order");
    assert(moved.length === 2, "a social link went missing while moving");
    await settingsPane().getByRole("button", { name: "Αφαίρεση: Σύνδεσμος 2", exact: true }).click();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (sectionOf(await readDraft(page, slug), "social-links")?.props.links ?? []).length === 1, "the removed social link gone from the draft");
    const left = sectionOf(await readDraft(page, slug), "social-links").props.links;
    assert(left[0].url === INSTAGRAM, "the wrong social link was removed");
  });

  await step(run, page, "media page: undo and redo the audiobook's «Αναπαραγωγή στη σελίδα» switch and a social link's name", async () => {
    // The task bar's icon buttons are named «Αναίρεση» and «Επανάληψη» (UXF-13); the notice line has an «Αναίρεση» too, so look in the bar only.
    const undo = () => page.locator(".editor-taskbar").getByRole("button", { name: "Αναίρεση", exact: true }).click();
    const redo = () => page.locator(".editor-taskbar").getByRole("button", { name: "Επανάληψη", exact: true }).click();
    const switchOn = async () => sectionOf(await readDraft(page, slug), "audiobook")?.props.playInPage === true;
    const socialName = async () => sectionOf(await readDraft(page, slug), "social-links")?.props.links?.[0]?.label;

    await chooseRow(page, "Ηχητικό βιβλίο");
    const before = await switchOn();
    await playSwitch().click();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await switchOn()) === !before, "the audiobook's switch saved");
    await undo();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await switchOn()) === before, "undo to put the audiobook's switch back");
    await redo();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await switchOn()) === !before, "redo to set the audiobook's switch again");

    await chooseRow(page, "Κοινωνικά δίκτυα");
    const name = await socialName();
    await settingsPane().getByLabel("Όνομα προαιρετικό", { exact: true }).first().fill(`${name} 2`);
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await socialName()) === `${name} 2`, "the social link's new name saved");
    await undo();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await socialName()) === name, "undo to bring the social link's name back");
    await redo();
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await socialName()) === `${name} 2`, "redo to set the social link's name again");

    // The page is left as the step found it: the name written back, the audiobook's switch put as it was (the next step
    // needs the audiobook to play on the page).
    await settingsPane().getByLabel("Όνομα προαιρετικό", { exact: true }).first().fill(name);
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await socialName()) === name, "the social link's first name written back");
    await chooseRow(page, "Ηχητικό βιβλίο");
    await playSwitch().setChecked(before);
    await page.keyboard.press("Control+S");
    await waitUntil(async () => (await switchOn()) === before, "the audiobook's switch put back as it was");
  });

  await step(run, page, "media page: loaded afresh it shows every kind, has a menu entry and asks no third-party host", async () => {
    const asked = new Set();
    const onRequest = (request) => {
      let url;
      try {
        url = new URL(request.url());
      } catch {
        return;
      }
      if ((url.protocol === "http:" || url.protocol === "https:") && !ALLOWED_HOSTS.has(url.hostname)) asked.add(`${url.hostname} (${request.resourceType()})`);
    };
    page.on("request", onRequest);
    let frame;
    try {
      await page.reload();
      await waitForPreview(page);
      await openMediaPage();
      frame = preview();
      await frame.locator("[data-audio-facade]").first().waitFor();
      await frame.getByRole("button", { name: /Αναπαραγωγή βίντεο/ }).first().waitFor();
      // Let anything the page would fetch after load start before the listener comes off.
      await page.waitForTimeout(2_000);
    } finally {
      page.off("request", onRequest);
    }
    assert(asked.size === 0, `the media page asked other hosts before a click: ${[...asked].join(", ")}`);
    assert((await frame.locator("iframe").count()) === 0, "a player frame exists before any click");
    assert((await frame.locator("[data-audio-facade]").count()) >= 2, "the podcast episode and the audiobook link are not both audio cards");
    assert((await frame.getByRole("link", { name: /Instagram/ }).count()) > 0, "the social link is not shown");
    await choosePageTab(page, "home", "Αρχική");
    await waitForPreview(page);
    // With this many pages the site's bar folds its links behind the hamburger, so the link is in the header but not visible.
    await frame.locator(`header a[href*="${MEDIA_SLUG}"]`).first().waitFor({ state: "attached" });
  });
}
