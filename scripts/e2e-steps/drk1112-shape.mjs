/**
 * The editor run's steps for the roundness and the review links of the dr-deigmatias release (DRK1112, stream
 * `feat/drk1112-shape`): switching the corners, the buttons and the menu bar in «Στυλ» and the review links between
 * plain and card, and seeing the preview follow. `scripts/e2e-editor.mjs` calls it in the desktop scenario with the
 * run, the page, the first test site and the run's helpers (`step`, `assert`, `api`, …).
 *
 * What is checked, in the editor's own preview frame (it is the built site's `SiteShell`, drawn at the width of the
 * device switch: 390, 768 and 1280 px), in the light and the dark scheme:
 * - every `corners` value, the buttons `rounded` and the `floating` menu bar: the CSS variable and the radius the
 *   cards, the buttons and the bar really draw with, no sideways scroll, the header inside the screen and nothing in it
 *   past its bar, and (floating) the inset, the corner, the soft background, the border and the shadow, with text that
 *   stays readable over any picture;
 * - today's keyword in every row stores nothing (`theme.shape` leaves the document);
 * - the review links: plain, card and (DRK1113) group, the same targets; a card at least 44 px tall with bold text in the
 *   text colour, stacked at 390 px and side by side from 768 px; the group is ONE centred card, snug around its title and buttons (never wider than the widest of them plus its padding), with its title and a pill
 *   button per platform (44 px tall, the platform's name, an accessible name with the full text), never wider than the screen.
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, `run.created`, …).
 * @param {import("playwright-core").Page} page The editor page, open on `siteA`.
 * @param {{ slug: string }} siteA The first test site.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */

/** The device switch's three widths (`DEVICE_WIDTH` in `src/app/admin/live-preview.tsx`) and the names of its buttons. */
const DEVICES = [
  { button: "Κινητό", width: 390 },
  { button: "Tablet", width: 768 },
  { button: "Υπολογιστής", width: 1280 },
];
const SCHEMES = ["light", "dark"];
/** How long a choice may take to reach the saved draft (the autosave waits 2 s after the last edit). */
const SAVE_WAIT_MS = 20_000;

/** `--radius` per `corners` keyword, in rem (`CORNER_RADIUS` in `src/lib/theme-shape.ts`). */
const CORNER_REM = { square: 0, standard: 0.375, soft: 0.75, round: 1.25 };
/** The `rounded` button's corner and the floating bar's phone corner, in rem; the bar's inset in rem. */
const ROUNDED_BUTTON_REM = 0.75;
const MENU_PHONE_REM = 1.5;
const MENU_INSET_REM = 0.75;
/** The `lg` breakpoint in px: from here the floating bar is a pill. */
const LG_PX = 1024;

/** The rows of the «Στρογγυλότητα» group, by `theme.shape` key: the name of the list and each keyword's value. */
const ROWS = {
  corners: "Στρογγυλότητα: Γωνίες κουτιών και καρτών",
  buttons: "Στρογγυλότητα: Σχήμα κουμπιών",
  menuBar: "Στρογγυλότητα: Μπάρα μενού",
};
const TODAYS_LOOK = { corners: "standard", buttons: "pill", menuBar: "bar" };

/** The states checked: each `corners` value, then the buttons, then the bar, then all three together. */
const STATES = [
  { corners: "square" },
  { corners: "standard" },
  { corners: "soft" },
  { corners: "round" },
  { buttons: "rounded" },
  { menuBar: "floating" },
  { corners: "round", buttons: "rounded", menuBar: "floating" },
];

/**
 * Runs in the preview frame: everything the checks need, as plain numbers and strings. A function of no arguments (it
 * is serialized into the page), so it uses nothing from this file.
 */
function measureShape() {
  const root = document.documentElement;
  const rem = parseFloat(getComputedStyle(root).fontSize);
  const box = (element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
  };
  const visible = (element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 1 && rect.height > 1 && style.visibility !== "hidden" && style.display !== "none";
  };
  // A computed colour is `rgb()` only for a plain colour; a theme colour can be `oklab(…)` or `oklch(…)`, whose numbers are not
  // red, green and blue. A one-pixel canvas turns any CSS colour into [red, green, blue, alpha 0..1].
  const pixel = document.createElement("canvas");
  pixel.width = 1;
  pixel.height = 1;
  const drawing = pixel.getContext("2d", { willReadFrequently: true });
  const channels = (color) => {
    drawing.clearRect(0, 0, 1, 1);
    drawing.fillStyle = color;
    drawing.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = drawing.getImageData(0, 0, 1, 1).data;
    return [red, green, blue, alpha / 255];
  };
  const luminance = ([red, green, blue]) => {
    const linear = (value) => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  };
  const ratio = (first, second) => {
    const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  };

  const header = document.querySelector("header");
  const card = header ? header.querySelector(':scope > div[class*="shape-menu-radius"]') : null;
  const bar = card ?? header;
  const result = {
    innerWidth: window.innerWidth,
    scrollWidth: root.scrollWidth,
    clientWidth: root.clientWidth,
    rem,
    radiusVariable: getComputedStyle(root).getPropertyValue("--radius").trim(),
    // The same value in rem as a number: the built stylesheet writes today's value as `.375rem`, the inline rule as `0.75rem`.
    radiusRem: /rem$/.test(getComputedStyle(root).getPropertyValue("--radius").trim()) ? parseFloat(getComputedStyle(root).getPropertyValue("--radius")) : null,
    hasHeader: Boolean(header),
    floatingCard: Boolean(card),
  };
  if (bar) {
    const barBox = box(bar);
    result.bar = barBox;
    result.outside = [...bar.querySelectorAll("a, button, img, svg")]
      .filter(visible)
      .map((element) => ({ name: element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 30) ?? element.tagName, box: box(element) }))
      .filter(({ box: inner }) => inner.right > barBox.right + 1 || inner.left < barBox.left - 1)
      .map(({ name }) => name);
    const style = getComputedStyle(bar);
    result.barRadius = parseFloat(style.borderTopLeftRadius);
    result.barBorder = parseFloat(style.borderTopWidth);
    result.barShadow = style.boxShadow;
    const background = channels(style.backgroundColor);
    result.barAlpha = background.length > 3 ? background[3] : 1;
    // Text over a picture: the worst case is the bar's colour over pure white and over pure black.
    const text = header.querySelector("a.group span, a.group");
    if (text) {
      const ink = channels(getComputedStyle(text).color);
      const mix = (behind) => background.slice(0, 3).map((value, index) => value * result.barAlpha + behind[index] * (1 - result.barAlpha));
      result.textContrast = Math.min(ratio(ink, mix([255, 255, 255])), ratio(ink, mix([0, 0, 0])));
    }
  }
  // The first visible heading or paragraph of the page: with the page scrolled to the top it must start below the bar,
  // which proves the extra room under a floating bar (theme-shape floatingRoomRules) reaches this page's structure.
  const firstText = [...document.querySelectorAll("main h1, main h2, main h3, main p")].find(visible);
  if (firstText && root.scrollTop === 0) result.firstTextTop = box(firstText).top;
  const cta = header?.querySelector("a.site-button");
  if (cta && visible(cta)) result.cta = { radius: parseFloat(getComputedStyle(cta).borderTopLeftRadius), height: box(cta).height };
  const card0 = document.querySelector(".m-card");
  if (card0) result.card = { radius: parseFloat(getComputedStyle(card0).borderTopLeftRadius) };
  const button = document.querySelector("main .m-button, .m-button");
  if (button) result.button = { radius: parseFloat(getComputedStyle(button).borderTopLeftRadius), height: box(button).height };
  return result;
}

/** Runs in the preview frame: the platform links of the reviews strip, with what the review-link checks read. */
function measureReviewLinks() {
  const visible = (element) => element.getBoundingClientRect().width > 1;
  // A group button's visible text is the platform's name only; the full «Όλες οι κριτικές στο …» is its aria-label.
  const named = (link) => /Όλες οι κριτικές στο/.test(`${link.textContent ?? ""} ${link.getAttribute("aria-label") ?? ""}`);
  const links = [...document.querySelectorAll("a[target=_blank]")].filter((link) => named(link) && visible(link));
  const cards = [...new Set(links.map((link) => link.closest(".m-card")).filter(Boolean))];
  const groupRect = cards.length === 1 ? cards[0].getBoundingClientRect() : null;
  const bodyColor = getComputedStyle(document.body).color;
  return {
    rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
    radiusVariable: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--radius")),
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    // Names what sticks out on the right, so a sideways-scroll failure says which element to fix.
    wide: (() => {
      const sticksOut = (element) => element.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5;
      const name = (element) => `${element.tagName.toLowerCase()}.${String(element.getAttribute("class") ?? "").slice(0, 80)}`;
      return [...document.body.querySelectorAll("*")]
        .filter((element) => sticksOut(element) && !(element.parentElement && sticksOut(element.parentElement)))
        .slice(0, 3)
        .map((element) => {
          const section = element.closest("[data-section-type]")?.getAttribute("data-section-type") ?? "no section";
          const style = getComputedStyle(element);
          return `${name(element)} in ${section} under ${name(element.parentElement ?? element)} right ${element.getBoundingClientRect().right.toFixed(1)} transform ${style.transform} translate ${style.translate} anims ${element.getAnimations().length}`;
        });
    })(),
    // The distinct `.m-card` boxes around the links: one for the group, none for the plain links, one per link for the cards (a card IS its link).
    holdingCards: cards.length,
    group: groupRect
      ? {
          left: groupRect.left,
          right: groupRect.right,
          // What the card must hug: the buttons' own extent and the title's text, plus its padding and border.
          buttonsWidth: Math.max(...links.map((link) => link.getBoundingClientRect().right)) - Math.min(...links.map((link) => link.getBoundingClientRect().left)),
          titleWidth: (() => {
            const title = cards[0].querySelector(":scope > p");
            if (!title) return 0;
            const range = document.createRange();
            range.selectNodeContents(title);
            return range.getBoundingClientRect().width;
          })(),
          paddingX: parseFloat(getComputedStyle(cards[0]).paddingLeft) + parseFloat(getComputedStyle(cards[0]).paddingRight),
          borderX: parseFloat(getComputedStyle(cards[0]).borderLeftWidth) + parseFloat(getComputedStyle(cards[0]).borderRightWidth),
          title: cards[0].querySelector(":scope > p")?.textContent?.trim() ?? null,
          titleTag: cards[0].querySelector(":scope > p") ? "p" : null,
          headings: cards[0].querySelectorAll("h1,h2,h3,h4,h5,h6").length,
        }
      : null,
    links: links.map((link) => {
      const rect = link.getBoundingClientRect();
      const style = getComputedStyle(link);
      return {
        text: (link.textContent ?? "").trim(),
        label: link.getAttribute("aria-label"),
        href: link.getAttribute("href"),
        target: link.getAttribute("target"),
        rel: link.getAttribute("rel"),
        className: link.className,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
        weight: Number(style.fontWeight),
        color: style.color,
        sameColourAsBody: style.color === bodyColor,
        borderWidth: parseFloat(style.borderTopWidth),
        radius: parseFloat(style.borderTopLeftRadius),
        icons: link.querySelectorAll("svg").length,
        hiddenIcons: link.querySelectorAll('svg[aria-hidden="true"]').length,
      };
    }),
  };
}

export async function drk1112ShapeSteps(run, page, siteA, helpers) {
  const { step, assert, waitUntil, waitForPreview, waitForSave, readDraft, openSiteSettings, openSettingsCard, closeTop, showInInspector, inspector, chooseRow, choosePageTab } = helpers;
  const frame = () => page.frameLocator('iframe[title="Ζωντανή προεπισκόπηση περιεχομένου"]');
  const deviceButton = (name) => page.locator('[data-device-switch="toolbar"]').getByRole("button", { name, exact: true });

  /** Shows the preview at `device` and waits for the frame to have that width. */
  async function showDevice(device) {
    await deviceButton(device.button).click();
    await waitUntil(async () => (await frame().locator("body").evaluate(() => window.innerWidth)) === device.width, `the preview frame to be ${device.width} px wide`);
  }

  /** True when every measured button has the shape `look.buttons` asks for (the same rule `checkShape` asserts). */
  function buttonsDrawAs(shown, look) {
    return [shown.button, shown.cta].every((found) => {
      if (!found) return true;
      if (look.buttons === "rounded") return Math.abs(found.radius - ROUNDED_BUTTON_REM * shown.rem) <= 0.6;
      return found.radius >= found.height / 2 - 0.5;
    });
  }

  /** Sets the three lists of «Στρογγυλότητα» to `look` (today's keyword for a key it leaves out) and closes the sheet. */
  async function setShape(look) {
    const next = { ...TODAYS_LOOK, ...look };
    const sheet = await openSiteSettings(page);
    const card = await openSettingsCard(sheet, "style");
    await card.scrollIntoViewIfNeeded();
    for (const [key, name] of Object.entries(ROWS)) await card.getByRole("combobox", { name, exact: true }).selectOption(next[key]);
    await closeTop(page);
    const expected = CORNER_REM[next.corners];
    await waitUntil(async () => {
      const shown = await frame().locator("body").evaluate(measureShape);
      // The buttons' shape is a separate class from --radius and can arrive a frame later: wait for it too.
      return shown.radiusRem === expected && shown.floatingCard === (next.menuBar === "floating") && buttonsDrawAs(shown, next);
    }, `the preview to draw ${JSON.stringify(next)} (--radius ${expected}rem)`);
    return next;
  }

  /** The checks of one state at one device in one scheme. */
  function checkShape(m, look, where) {
    const rem = m.rem;
    const px = (value) => value * rem;
    assert(m.hasHeader, `${where}: the preview has no header`);
    assert(m.scrollWidth <= m.clientWidth, `${where}: the page scrolls sideways (${m.scrollWidth} > ${m.clientWidth})`);
    assert(m.bar.left >= -0.5 && m.bar.right <= m.innerWidth + 0.5, `${where}: the header is outside the screen (${m.bar.left}..${m.bar.right} of ${m.innerWidth})`);
    assert(m.outside.length === 0, `${where}: ${m.outside.join(", ")} reach past the bar`);
    assert(m.radiusRem === CORNER_REM[look.corners], `${where}: --radius is ${m.radiusVariable}, want ${CORNER_REM[look.corners]}rem`);
    if (m.card) {
      // Standard keeps the plain rounded-lg corner; the other three put a card one step above the fields (× 1.4).
      const factor = look.corners === "standard" ? 1 : 1.4;
      const want = px(CORNER_REM[look.corners]) * factor;
      assert(Math.abs(m.card.radius - want) <= 0.6, `${where}: a card has radius ${m.card.radius}px, want ${want}px`);
    }
    for (const [name, found] of [["a button", m.button], ["the header's button", m.cta]]) {
      if (!found) continue;
      if (look.buttons === "rounded") assert(Math.abs(found.radius - px(ROUNDED_BUTTON_REM)) <= 0.6, `${where}: ${name} has radius ${found.radius}px, want ${px(ROUNDED_BUTTON_REM)}px`);
      else assert(found.radius >= found.height / 2 - 0.5, `${where}: ${name} is not a pill (radius ${found.radius}px, height ${found.height}px)`);
    }
    if (look.menuBar !== "floating") {
      assert(!m.floatingCard, `${where}: a bar that is not floating draws the card`);
      return;
    }
    assert(m.floatingCard, `${where}: the floating bar has no card`);
    const inset = px(MENU_INSET_REM);
    assert(m.bar.left >= inset - 1 && m.innerWidth - m.bar.right >= inset - 1, `${where}: the bar is not inset by ${inset}px (${m.bar.left}, ${m.innerWidth - m.bar.right})`);
    assert(Math.abs(m.bar.left - (m.innerWidth - m.bar.right)) <= 1.5, `${where}: the bar is not centred`);
    assert(m.bar.top >= inset - 1, `${where}: the bar is ${m.bar.top}px from the top, want at least ${inset}px`);
    if (m.innerWidth >= LG_PX) assert(m.barRadius >= m.bar.height / 2, `${where}: the bar is not a pill (radius ${m.barRadius}px, height ${m.bar.height}px)`);
    else assert(Math.abs(m.barRadius - px(MENU_PHONE_REM)) <= 0.6, `${where}: the phone bar has radius ${m.barRadius}px, want ${px(MENU_PHONE_REM)}px`);
    assert(m.barBorder >= 1, `${where}: the bar has no border`);
    assert(m.barShadow && m.barShadow !== "none", `${where}: the bar has no shadow`);
    assert(m.barAlpha >= 0.9, `${where}: the bar's background is too see-through (${m.barAlpha})`);
    if (m.textContrast !== undefined) assert(m.textContrast >= 4.5, `${where}: the bar's name reads ${m.textContrast.toFixed(2)}:1 over the worst picture`);
    if (m.firstTextTop !== undefined) assert(m.firstTextTop >= m.bar.bottom - 1, `${where}: the page's first text starts at ${m.firstTextTop}px, under the floating bar (bottom ${m.bar.bottom}px)`);
  }

  /** Checks every device in both schemes for the state now shown. */
  async function checkEverywhere(look, label) {
    try {
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const device of DEVICES) {
          await showDevice(device);
          const measured = await frame().locator("body").evaluate(measureShape);
          checkShape(measured, look, `${label}, ${device.width} px, ${scheme}`);
        }
      }
    } finally {
      await page.emulateMedia({ colorScheme: "light" });
      await showDevice(DEVICES[2]);
    }
  }

  await step(run, page, "roundness: every corners value, the rounded buttons and the floating menu bar draw as chosen at 390, 768 and 1280 px, light and dark", async () => {
    // The steps before this one may leave the page elsewhere: open the test site's editor first.
    await page.goto(`${run.config.baseUrl}/restoria/sites/${siteA.slug}`);
    await waitForPreview(page);
    for (const state of STATES) {
      const look = await setShape(state);
      await checkEverywhere(look, JSON.stringify(state));
    }
  });

  await step(run, page, "roundness: the chosen look is in the draft, and today's keyword in every row takes theme.shape out of it", async () => {
    const before = (await readDraft(page, siteA.slug)).revision;
    await setShape({ corners: "round", buttons: "rounded", menuBar: "floating" });
    const saved = await waitForSave(page, siteA.slug, before);
    assert(JSON.stringify(saved.base.theme.shape) === JSON.stringify({ corners: "round", buttons: "rounded", menuBar: "floating" }), `the draft holds ${JSON.stringify(saved.base.theme.shape)}`);
    await setShape(TODAYS_LOOK);
    const reverted = await waitForSave(page, siteA.slug, saved.revision);
    assert(!("shape" in reverted.base.theme), `a site left as it was still stores theme.shape: ${JSON.stringify(reverted.base.theme.shape)}`);
  });

  /** The home page's reviews strip: opens its settings and returns the «Μορφή συνδέσμων πλατφορμών» radio group. */
  async function reviewsGroup() {
    await choosePageTab(page, "home", "Αρχική");
    await chooseRow(page, "Λωρίδα κριτικών");
    const group = inspector(page).getByRole("radiogroup", { name: "Μορφή συνδέσμων πλατφορμών" });
    assert(await showInInspector(page, group), "the reviews strip has no «Μορφή συνδέσμων πλατφορμών» setting");
    return group;
  }

  /** The platform links as the preview frame draws them at `device`. */
  async function measureLinks(device) {
    await showDevice(device);
    const frameBody = frame().locator("body");
    // Scrolled inside the page: the preview redraws the strip when its look changes, so an element a locator found can
    // be replaced before Playwright scrolls it ("Element is not attached to the DOM"). No link yet → the caller polls.
    await frameBody.evaluate(() => {
      const named = (link) => /Όλες οι κριτικές στο/.test(`${link.textContent ?? ""} ${link.getAttribute("aria-label") ?? ""}`);
      const link = [...document.querySelectorAll("a[target=_blank]")].find(named);
      link?.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    return frameBody.evaluate(measureReviewLinks);
  }

  const targets = (links) => links.map((link) => `${link.href}|${link.target}|${link.rel}`);

  await step(run, page, "review links: plain and card show the same two links with the same targets; the card has an icon, an external-link mark, bold text and 44 px; they stack at 390 px and sit side by side from 768 px", async () => {
    const group = await reviewsGroup();
    let plain;
    try {
      await group.getByRole("radio", { name: "Απλός σύνδεσμος" }).check({ force: true });
      await waitUntil(async () => (await measureLinks(DEVICES[2])).links.some((link) => link.className.includes("text-gold")), "the plain links in the preview");
      plain = await measureLinks(DEVICES[2]);
      assert(plain.links.length === 2, `plain: ${plain.links.length} platform links`);
      assert(plain.links.every((link) => !link.className.includes("bg-card")), "plain: a link is drawn as a card");

      await group.getByRole("radio", { name: "Κάρτα", exact: true }).check({ force: true });
      await waitUntil(async () => (await measureLinks(DEVICES[2])).links.every((link) => link.className.includes("bg-card")), "the card links in the preview");
    } finally {
      await closeTop(page).catch(() => {});
    }
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const device of DEVICES) {
        const where = `${device.width} px, ${scheme}`;
        // The editor's section toolbar in the frame moves to its new place a frame after the width changes (on resize,
        // in an animation frame), so the page is measured once it has settled; a page that keeps scrolling sideways fails.
        const measured = await waitUntil(async () => {
          const settled = await measureLinks(device);
          return settled.scrollWidth <= settled.clientWidth ? settled : null;
        }, `${where}: the page to stop scrolling sideways`, 3_000).catch(() => measureLinks(device));
        assert(measured.links.length === 2, `${where}: ${measured.links.length} cards`);
        assert(measured.scrollWidth <= measured.clientWidth, `${where}: the page scrolls sideways (${measured.scrollWidth} > ${measured.clientWidth}; ${measured.wide.join(" | ")})`);
        assert(JSON.stringify(targets(measured.links)) === JSON.stringify(targets(plain.links)), `${where}: the targets changed: ${JSON.stringify(targets(measured.links))}`);
        for (const link of measured.links) {
          assert(link.height >= 44 - 0.5, `${where}: a card is ${link.height}px tall`);
          assert(link.weight >= 700, `${where}: the card text weighs ${link.weight}`);
          assert(link.sameColourAsBody, `${where}: the card text is not the text colour (${link.color})`);
          assert(link.borderWidth >= 1, `${where}: a card has no border`);
          assert(Math.abs(link.radius - measured.radiusVariable * 1.4 * measured.rem) <= 0.6, `${where}: a card has radius ${link.radius}px, want --radius-xl`);
          assert(link.icons === 2 && link.hiddenIcons === 2, `${where}: a card has ${link.icons} icons, ${link.hiddenIcons} hidden from screen readers (want 2 and 2)`);
          assert(link.right <= device.width + 0.5 && link.left >= -0.5, `${where}: a card is outside the screen`);
        }
        const [first, second] = measured.links;
        if (device.width < 640) assert(first.bottom <= second.top + 1 && Math.abs(first.left - second.left) <= 1, `${where}: the cards are not stacked`);
        else assert(Math.abs(first.top - second.top) <= 2 && first.right <= second.left + 0.5, `${where}: the cards are not side by side`);
      }
    }
    await page.emulateMedia({ colorScheme: "light" });
    await showDevice(DEVICES[2]);
  });

  await step(run, page, "review links: group is ONE centred card with its title and a pill button per platform, the same targets, 44 px tall, bold, named in full; at 390, 768 and 1280 px, light and dark", async () => {
    const group = await reviewsGroup();
    let plain;
    try {
      await group.getByRole("radio", { name: "Απλός σύνδεσμος" }).check({ force: true });
      await waitUntil(async () => (await measureLinks(DEVICES[2])).links.some((link) => link.className.includes("text-gold")), "the plain links in the preview");
      plain = await measureLinks(DEVICES[2]);

      await group.getByRole("radio", { name: "Μία κάρτα με κουμπιά" }).check({ force: true });
      await waitUntil(async () => (await measureLinks(DEVICES[2])).links.every((link) => link.className.includes("rounded-full")), "the group buttons in the preview");
    } finally {
      await closeTop(page).catch(() => {});
    }
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const device of DEVICES) {
        const where = `group, ${device.width} px, ${scheme}`;
        const measured = await waitUntil(async () => {
          const settled = await measureLinks(device);
          return settled.scrollWidth <= settled.clientWidth ? settled : null;
        }, `${where}: the page to stop scrolling sideways`, 3_000).catch(() => measureLinks(device));
        assert(measured.links.length === 2, `${where}: ${measured.links.length} buttons`);
        assert(measured.holdingCards === 1 && measured.group, `${where}: ${measured.holdingCards} cards hold the buttons, want one`);
        assert(measured.scrollWidth <= measured.clientWidth, `${where}: the page scrolls sideways (${measured.scrollWidth} > ${measured.clientWidth}; ${measured.wide.join(" | ")})`);
        assert(JSON.stringify(targets(measured.links)) === JSON.stringify(targets(plain.links)), `${where}: the targets changed: ${JSON.stringify(targets(measured.links))}`);
        const { group: card } = measured;
        assert(card.left >= -0.5 && card.right <= device.width + 0.5, `${where}: the card is outside the screen`);
        assert(Math.abs(card.left + card.right - device.width) <= 4, `${where}: the card is not centred (${card.left}..${card.right} on ${device.width})`);
        const snugLimit = Math.max(card.buttonsWidth, card.titleWidth) + card.paddingX + card.borderX + 1;
        assert(card.right - card.left <= snugLimit, `${where}: the card is ${card.right - card.left}px wide, more than its content (buttons ${card.buttonsWidth}px, title ${card.titleWidth}px) plus padding ${card.paddingX}px and border ${card.borderX}px = ${snugLimit}px`);
        assert(card.titleTag === "p" && card.title === "Όλες οι κριτικές" && card.headings === 0, `${where}: the card's title is ${card.titleTag}: ${card.title}, headings ${card.headings}`);
        for (const link of measured.links) {
          assert(/^(Google|DoctorAnytime)$/.test(link.text), `${where}: a button reads «${link.text}», want the platform's name`);
          // UXF-37: a link that opens a new tab says so at the end of its name.
          assert(link.label && link.label === `Όλες οι κριτικές στο ${link.text} (ανοίγει σε νέα καρτέλα)`, `${where}: a button's accessible name is «${link.label}»`);
          assert(link.height >= 44 - 0.5, `${where}: a button is ${link.height}px tall`);
          assert(link.weight >= 700, `${where}: the button text weighs ${link.weight}`);
          assert(link.sameColourAsBody, `${where}: the button text is not the text colour (${link.color})`);
          assert(link.borderWidth >= 1, `${where}: a button has no border`);
          assert(link.radius >= link.height / 2 - 0.5, `${where}: a button is not a pill (radius ${link.radius}px, height ${link.height}px)`);
          assert(link.icons === 2 && link.hiddenIcons === 2, `${where}: a button has ${link.icons} icons, ${link.hiddenIcons} hidden from screen readers (want 2 and 2)`);
          assert(link.left >= card.left - 0.5 && link.right <= card.right + 0.5, `${where}: a button sticks out of its card`);
        }
        const [first, second] = measured.links;
        // Side by side from 640 px (sm); below it they stack, one centred under the other.
        if (device.width >= 640) assert(Math.abs(first.top - second.top) <= 2 && first.right <= second.left + 0.5, `${where}: the buttons are not side by side`);
        else assert(first.bottom <= second.top + 1 && Math.abs((first.left + first.right) - (second.left + second.right)) <= 2, `${where}: the buttons are not stacked and centred`);
      }
    }
    await page.emulateMedia({ colorScheme: "light" });
    await showDevice(DEVICES[2]);
  });

  await step(run, page, "review links: the choice is saved in the draft, and plain is saved when chosen", async () => {
    const group = await reviewsGroup();
    const find = (draft) => draft.base.pages.flatMap((entry) => entry.sections ?? []).find((section) => section.type === "reviews-strip");
    // A save of the earlier step's choice may still land first, so each check waits for a save that holds the new choice.
    const savedAs = (style, what) =>
      waitUntil(async () => {
        const draft = await readDraft(page, siteA.slug);
        return (find(draft)?.props?.linkStyle ?? "plain") === style ? draft : null;
      }, what, SAVE_WAIT_MS).catch(async () => {
        const draft = await readDraft(page, siteA.slug);
        throw new Error(`${what}: the draft holds ${find(draft)?.props?.linkStyle}`);
      });
    await group.getByRole("radio", { name: "Απλός σύνδεσμος" }).check({ force: true });
    await savedAs("plain", "plain saved");
    await group.getByRole("radio", { name: "Κάρτα", exact: true }).check({ force: true });
    await savedAs("card", "card saved");
    await group.getByRole("radio", { name: "Μία κάρτα με κουμπιά" }).check({ force: true });
    await savedAs("group", "group saved");
    await closeTop(page).catch(() => {});
  });

  await step(run, page, "review links: the group card's title is edited in the form, saved and drawn; cleared, the title line goes", async () => {
    const TITLE = "Κριτικές ασθενών e2e";
    await reviewsGroup();
    // A bilingual text box is named by its label and the language shown («… (Ελληνικά)»).
    const box = inspector(page).getByRole("textbox", { name: /^Τίτλος κάρτας κριτικών/ }).first();
    assert(await showInInspector(page, box), "the reviews strip has no «Τίτλος κάρτας κριτικών» field");
    const find = (draft) => draft.base.pages.flatMap((entry) => entry.sections ?? []).find((section) => section.type === "reviews-strip");
    const savedTitle = (want, what) =>
      waitUntil(async () => {
        const draft = await readDraft(page, siteA.slug);
        const el = find(draft)?.props?.linksTitle?.el ?? "";
        return el === want ? draft : null;
      }, what, SAVE_WAIT_MS);
    const titleLine = () => frame().locator(".m-card-static p", { hasText: TITLE });
    await box.fill(TITLE);
    await savedTitle(TITLE, "the new title saved");
    await waitUntil(async () => (await titleLine().count()) === 1, "the new title drawn in the card");
    await box.fill("");
    await savedTitle("", "the cleared title saved");
    // Any `<p>` left in the card (empty, or a fallback title) would still be a title line.
    await waitUntil(async () => (await frame().locator(".m-card-static > p").count()) === 0, "the title line gone");
    await closeTop(page).catch(() => {});
  });
}
