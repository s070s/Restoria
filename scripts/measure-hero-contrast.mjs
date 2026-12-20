/**
 * Measures the contrast of the centred hero's texts and buttons over a BLURRED gallery photo (DRK1112, RS-HERO-BLUR-BG)
 * and writes a Markdown report that names the best photo, its blur and its veil.
 *
 * Without a site build: for each photo and each blur strength it makes the same blurred copy the editor writes
 * (`hero-blur.ts`), crops it the way the hero does (`object-cover` at the chosen position), lays the hero's veil
 * (`--background` at N %) and the header scrim over it, then looks at every 8 px cell under each text and button box
 * and compares the cell's colour with that element's own text colour using `src/lib/contrast.ts`.
 *
 * IT MEASURES WITH A GEOMETRIC ESTIMATE, NOT A BROWSER: the boxes of the texts are computed from the hero's layout
 * classes and an average glyph width (see THE APPROXIMATION below); nothing is rendered or screenshotted.
 *
 * Usage (from the repository root; tsx resolves the `@/` alias like the other scripts that import `src/`):
 *   node node_modules/tsx/dist/cli.mjs scripts/measure-hero-contrast.mjs [--photos <folder>] [--content <content.json>]
 *        --out <report.md> [--only gallery-01,gallery-04] [--position top|center|bottom]
 *        [--layout centered|split] [--veil 83]   (`split`: THE SPLIT MODEL below; the photos are used as they are)
 *   or: npx tsx scripts/measure-hero-contrast.mjs …
 * The photos folder and the content file default to the dr-deigmatias repository's gallery and document, which are
 * only READ (the repository is never written). `--out` is required (there is no default place for the report); the
 * report is the only file written, plus nothing else.
 *
 * THE APPROXIMATION (also printed in the report). The hero is not rendered by a browser. Its boxes are computed from the
 * layout classes of `src/lib/parts/recipes.ts` (`heroCenteredClass`, `HERO_CENTERED_*`, `HERO_LOGO_CLASS`,
 * `HERO_BUTTON_CLASS`) in CSS pixels at the three widths 390, 768 and 1280:
 *   - the section height is its `min-h` (26rem, 30rem from 640 px, 36rem from 768 px, 866 px from 1024 px) or, when the
 *     content is taller, the content plus its padding;
 *   - the column is `max-w-4xl` inside `px-4`; the logo (`identity.logo`, a picture, not measured) the name, the
 *     specialty, an optional trust line and the button row are stacked with the flex gaps, and the stack is centred
 *     vertically between the paddings;
 *   - a text's lines are found by wrapping its words at an average glyph width per font size (`GLYPH_EM`), and each
 *     line box is as wide as its text, centred in the column; its height is the line height of its Tailwind size.
 *     The real glyphs cover less than their line box, so measuring the whole box is the cautious side.
 * A browser measurement would differ by a few pixels at most in a box's position; the 8 px cells and the 3 widths make
 * the minimum contrast insensitive to that, because the blurred photo has no detail on that scale.
 *
 * THE SPLIT MODEL (`--layout split`, RS-HERO-SPLIT-BG). The split hero draws the same photo, veil and header scrim behind its
 * grid. Its boxes come from `HERO_SPLIT_*` and the hero's text classes of `src/lib/parts/recipes.ts`: below 768 px one stacked,
 * centred column (kicker, name, specialty, portrait, buttons, trust line); from 768 px the left of two columns (`md:grid-cols-[1.15fr_0.85fr]`, from 1024 px
 * `1.1fr/0.9fr` or `1fr/1fr` for a large portrait), left aligned, vertically centred against the portrait. The section has no
 * `min-h`: its height is the padding plus the taller of the two columns. The kicker (gold, 0.7rem), the name, the specialty
 * (gold; `text-xl` below 768 px is normal text, `md:text-2xl` is large), the trust line (`text-muted-foreground`) and the
 * outline button each take their own colour and target. The photo is used as it is: the stored `background` already is the
 * blurred copy. `--veil` is the stored veil. Same estimate caveats as above.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { blurredCopy, HERO_BLUR_LEVELS, HERO_BLUR_SIGMA } from "../src/app/(control-plane)/restoria/lib/hero-blur.ts";
import { compositeOver, contrastRatio, parseHex, relativeLuminance } from "../src/lib/contrast.ts";
import { HERO_VEIL_DEFAULT, HERO_VEIL_MAX, HERO_VEIL_MIN } from "../src/lib/doctor-hero.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..");
const WORKSPACE = resolve(REPO_ROOT, "..");
const DEFAULT_PHOTOS = join(WORKSPACE, "dr-deigmatias", "content", "media", "gallery");

/** The widths the Owner's task names, in CSS pixels. */
const VIEWPORTS = [390, 768, 1280];
const MODES = ["light", "dark"];
const CELL = 8;
/** Contrast targets of the house rule (CLAUDE.md of the workspace): normal text, large text, Light (weight 300) text. */
const NORMAL = 4.5;
const LARGE = 3;
const LIGHT = 7;
/** Extra veil points added to the least veil that passes, as the recommendation's safety margin. */
const VEIL_MARGIN = 3;
/** Veils that differ by this many points or fewer count as equal: the boxes are approximated, so a finer difference is noise. */
const VEIL_TIE = 2;
/** The veil at which the photos' brightness spread is compared, so every photo is judged at the same one. */
const SPREAD_VEIL = 80;
/** Average glyph advance in em, per font role (bold display Greek is the widest). */
const GLYPH_EM = { name: 0.62, specialty: 0.56, trust: 0.54, button: 0.58, kicker: 0.95 };
const REM = 16;
/** The split layout's stand-in kicker (his hero has none): a typical length, upper-case with 0.28em tracking. */
const SPLIT_KICKER = "Ιατρείο στην Ηλιούπολη";
/** The split layout's call button label (his hero stores none; the centred model uses the same words). */
const SPLIT_OUTLINE = "Καλέστε μας";

// ---- the hero's layout, from the Tailwind classes ------------------------------------------------------------------

/** `min-h` of the centred hero at `width`: `min-h-[26rem] sm:min-h-[30rem] md:min-h-[36rem] lg:min-h-[866px]`. */
function minHeight(width) {
  if (width >= 1024) return 866;
  if (width >= 768) return 36 * REM;
  if (width >= 640) return 30 * REM;
  return 26 * REM;
}

/** The type of each text at `width` (Tailwind sizes and line heights): `text-4xl/5xl/6xl` leading-tight, `text-2xl/3xl`, `text-base/lg`. */
function typeAt(width) {
  const name = width >= 1024 ? 60 : width >= 640 ? 48 : 36;
  return {
    name: { size: name, line: name * 1.25 },
    specialty: width >= 768 ? { size: 30, line: 36 } : { size: 24, line: 32 },
    trust: width >= 768 ? { size: 18, line: 29.25 } : { size: 16, line: 26 },
    button: { size: 14, line: 20 },
  };
}

/** The words of `text` wrapped to `limit` px at `role`'s glyph width: each line's width in px. */
function wrap(text, role, size, limit) {
  const advance = GLYPH_EM[role] * size;
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (candidate.length * advance <= limit || current === "") current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") lines.push(current);
  // text-balance: the lines of a wrapped text are evened out, so they are as wide as the average, not the greedy fill.
  const widths = lines.map((line) => Math.min(limit, line.length * advance));
  if (widths.length > 1) {
    const total = lines.join(" ").length * advance;
    const even = Math.min(limit, total / widths.length + advance * 2);
    return widths.map(() => even);
  }
  return widths;
}

/**
 * The hero's boxes at `width` in one of two scenes. `his` is his hero as his document builds it: the logo, the name, the
 * specialty and the one DoctorAnytime button (shown below `sm` only unless the hero sets `desktopButtons`, which his does not).
 * `extra` adds what his hero does not have today but a later change may add, so the headroom is known: a trust line (Light
 * text) and an outline button, with the button row shown at every width. Returns the hero's height and the line boxes
 * `{x, y, w, h}` per element.
 */
function layout(width, texts, scene) {
  const type = typeAt(width);
  const padTop = width >= 768 ? 28 * 4 : 24 * 4;
  const padBottom = width >= 768 ? 14 * 4 : 12 * 4;
  const gap = width >= 768 ? 16 : 12;
  const column = Math.min(896, width - 32);
  const logoHeight = width >= 1024 ? 280 : width >= 768 ? 208 : width >= 640 ? 144 : 112;
  const logoMargin = width >= 768 ? 20 : 12;
  const items = [];
  const add = (kind, height, build) => items.push({ kind, height, build });
  add("logo", logoHeight + logoMargin, () => []);
  const nameLines = wrap(texts.name, "name", type.name.size, column);
  add("name", nameLines.length * type.name.line, (top) => lineBoxes(nameLines, top, type.name.line, width));
  const specialtyLines = wrap(texts.specialty, "specialty", type.specialty.size, column);
  add("specialty", specialtyLines.length * type.specialty.line, (top) => lineBoxes(specialtyLines, top, type.specialty.line, width));
  if (scene === "extra") {
    const trustLines = wrap(texts.trust, "trust", type.trust.size, Math.min(672, column));
    add("trust", trustLines.length * type.trust.line + 8, (top) => lineBoxes(trustLines, top + 8, type.trust.line, width));
  }
  // The buttons are 48 px high; a row from `sm` up, a column below it.
  const filledWidth = texts.filled.length * GLYPH_EM.button * type.button.size + 64;
  const outlineWidth = texts.outline.length * GLYPH_EM.button * type.button.size + 64 + 24;
  const row = width >= 640;
  const withOutline = scene === "extra";
  const showButtons = scene === "extra" || width < 640 || texts.desktopButtons;
  if (showButtons) {
    const buttonsHeight = withOutline && !row ? 48 * 2 + 12 : 48;
    add("buttons", buttonsHeight + 12, (top) => {
      const y = top + 12;
      if (!withOutline) return [{ kind: "filled", x: (width - filledWidth) / 2, y, w: filledWidth, h: 48 }];
      if (row) {
        const left = (width - (filledWidth + outlineWidth + 12)) / 2;
        return [
          { kind: "filled", x: left, y, w: filledWidth, h: 48 },
          { kind: "outline", x: left + filledWidth + 12, y, w: outlineWidth, h: 48 },
        ];
      }
      return [
        { kind: "filled", x: (width - filledWidth) / 2, y, w: filledWidth, h: 48 },
        { kind: "outline", x: (width - outlineWidth) / 2, y: y + 60, w: outlineWidth, h: 48 },
      ];
    });
  }
  const stack = items.reduce((sum, item) => sum + item.height, 0) + gap * (items.length - 1);
  const height = Math.max(minHeight(width), padTop + stack + padBottom);
  let cursor = padTop + (height - padTop - padBottom - stack) / 2;
  const boxes = { name: [], specialty: [], trust: [], filled: [], outline: [] };
  for (const item of items) {
    for (const box of item.build(cursor)) (boxes[box.kind ?? item.kind] ??= []).push(box);
    cursor += item.height + gap;
  }
  return { height, boxes };
}

/** The line boxes of a text centred on the page: one `{kind, x, y, w, h}` per line (the kind is filled in by the caller's key). */
function lineBoxes(widths, top, lineHeight, pageWidth) {
  return widths.map((w, index) => ({ x: (pageWidth - w) / 2, y: top + index * lineHeight, w, h: lineHeight }));
}

// ---- the picture: crop, cells ---------------------------------------------------------------------------------------

/** The mean colour of every `CELL` px cell of the photo cropped to `width` × `height`: `{cols, rows, data}` (RGB floats). */
async function cellMeans(copy, width, height, position) {
  const { data, info } = await sharp(copy)
    .resize({ width, height: Math.round(height), fit: "cover", position })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const cols = Math.ceil(info.width / CELL);
  const rows = Math.ceil(info.height / CELL);
  const sums = new Float64Array(cols * rows * 3);
  const counts = new Uint32Array(cols * rows);
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const cell = Math.floor(y / CELL) * cols + Math.floor(x / CELL);
      const at = (y * info.width + x) * 3;
      sums[cell * 3] += data[at];
      sums[cell * 3 + 1] += data[at + 1];
      sums[cell * 3 + 2] += data[at + 2];
      counts[cell] += 1;
    }
  }
  for (let cell = 0; cell < counts.length; cell += 1) for (let c = 0; c < 3; c += 1) sums[cell * 3 + c] /= counts[cell];
  return { cols, rows, width: info.width, height: info.height, data: sums };
}

/** The indexes of the cells whose centre lies inside `box`. */
function cellsInside(grid, box) {
  const cells = [];
  const x0 = Math.max(0, Math.floor(box.x / CELL));
  const x1 = Math.min(grid.cols - 1, Math.floor((box.x + box.w - 1) / CELL));
  const y0 = Math.max(0, Math.floor(box.y / CELL));
  const y1 = Math.min(grid.rows - 1, Math.floor((box.y + box.h - 1) / CELL));
  for (let row = y0; row <= y1; row += 1) for (let col = x0; col <= x1; col += 1) cells.push({ index: row * grid.cols + col, y: row * CELL + CELL / 2 });
  return cells;
}

const toHex = (channels) => `#${channels.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("")}`;

/** The header scrim's opacity at `y`: 75 % of `--background` down to 70 % of 160 px, then fading to nothing at 160 px. */
const scrimAlpha = (y) => (y <= 112 ? 0.75 : y >= 160 ? 0 : 0.75 * (1 - (y - 112) / 48));

/** The colour a cell shows under the veil `veil` % of `background` and the scrim: `photo` is the cell's mean RGB. */
function shown(photo, veil, background, y) {
  const v = veil / 100;
  const a = scrimAlpha(y);
  return photo.map((c, i) => {
    const veiled = c * (1 - v) + background[i] * v;
    return veiled * (1 - a) + background[i] * a;
  });
}

// ---- the elements ---------------------------------------------------------------------------------------------------

/**
 * What each measured element is made of, per mode (his tokens): its text colour (a hex, or a function of the cell for a
 * translucent text), the target it must reach and why, and what sits behind the text.
 *  - name: `--foreground`, large bold heading: 3:1;
 *  - specialty: `--gold`, 24-30 px `font-display`: large text: 3:1;
 *  - trust: `--foreground` at 80 %, Light body text: 7:1 (his hero has none; measured to show the headroom);
 *  - filled button: `--primary-foreground` on `--primary`: the photo is not behind the text, so one fixed number;
 *  - outline button: `--foreground` text; its fill is `--background` in light and `--input` at 30 % in dark (button-classes.ts).
 */
function elementsOf(tokens, mode) {
  const token = (name) => tokens[name][mode];
  return [
    { id: "name", label: "name (h1, bold)", scene: "his", target: LARGE, text: () => token("--foreground") },
    { id: "specialty", label: "specialty", scene: "his", target: LARGE, text: () => token("--gold") },
    { id: "trust", label: "trust line (Light; not on his site)", scene: "extra", target: LIGHT, extra: true, text: (cell) => compositeOver(token("--foreground"), 80, cell) },
    { id: "outline", label: "outline button text (not on his site)", scene: "extra", target: NORMAL, extra: true, text: () => token("--foreground") },
  ];
}

/** The colour behind an outline button's text for a cell: solid `--background` in light, `--input` at 30 % over the cell in dark. */
function outlineFill(tokens, mode, cellHex) {
  if (mode === "light") return tokens["--background"].light;
  const input = tokens["--input"].dark;
  const match = /#[0-9a-f]{6}/i.exec(input);
  const base = match ? match[0] : tokens["--foreground"].dark;
  const percent = /(\d+)%/.exec(input);
  const alpha = (percent ? Number(percent[1]) : 100) * 0.3;
  return compositeOver(base, alpha, cellHex);
}

/** A token's colour in `mode` as a plain hex (`color-mix(...)` tokens are read as their colour and percentage). */
function hexToken(value) {
  return /^#[0-9a-f]{3,6}$/i.test(value) ? value : (/#[0-9a-f]{6}/i.exec(value)?.[0] ?? "#000000");
}

// ---- the measurement ------------------------------------------------------------------------------------------------

/** Least contrast of `element` over its cells at `veil`, with the brightness figures of those cells. */
function measure(element, cells, grid, veil, tokens, mode) {
  const background = parseHex(hexToken(tokens["--background"][mode]));
  let min = Infinity;
  for (const { index, y } of cells) {
    const photo = [grid.data[index * 3], grid.data[index * 3 + 1], grid.data[index * 3 + 2]];
    const cellHex = toHex(shown(photo, veil, background, y));
    const text = element.text(cellHex);
    const behind = element.id === "outline" ? outlineFill(tokens, mode, cellHex) : cellHex;
    min = Math.min(min, contrastRatio(hexToken(text), hexToken(behind)));
  }
  return min;
}

/** The brightness of the cells under all text boxes at `veil`: mean, standard deviation and spread (max - min) of relative luminance. */
function brightness(cellSets, grid, veil, tokens, mode) {
  const background = parseHex(hexToken(tokens["--background"][mode]));
  const values = [];
  for (const cells of cellSets) {
    for (const { index, y } of cells) {
      const photo = [grid.data[index * 3], grid.data[index * 3 + 1], grid.data[index * 3 + 2]];
      values.push(relativeLuminance(shown(photo, veil, background, y)));
    }
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
  return { mean, deviation, spread: Math.max(...values) - Math.min(...values) };
}

/** Everything one photo at one strength gives at one width and mode: the grids of the two scenes and the contrast per veil. */
async function measureOne({ copy, width, mode, position, tokens, texts }) {
  const scenes = {};
  for (const scene of ["his", "extra"]) {
    const { height, boxes } = layout(width, texts, scene);
    scenes[scene] = { height, boxes, grid: await cellMeans(copy, width, height, position) };
  }
  const elements = elementsOf(tokens, mode).map((element) => {
    const { boxes, grid } = scenes[element.scene];
    return { ...element, grid, cells: boxes[element.id].flatMap((box) => cellsInside(grid, box)) };
  });
  const textCells = [...scenes.his.boxes.name, ...scenes.his.boxes.specialty].map((box) => cellsInside(scenes.his.grid, box));
  const perVeil = (veil) => {
    const result = {};
    for (const element of elements) result[element.id] = measure(element, element.cells, element.grid, veil, tokens, mode);
    return result;
  };
  // What each rule asks of an element: `house` the targets of the house rule for his texts; `strict` 4.5:1 on his texts
  // (the recommendation: the specialty is thin teal on a veil); `extras` strict plus the trust line at 7:1 and the outline text at 4.5:1.
  const asked = (element, rule) => {
    if (rule === "house") return element.extra ? null : element.target;
    if (rule === "strict") return element.extra ? null : Math.max(NORMAL, element.target);
    return element.extra ? element.target : Math.max(NORMAL, element.target);
  };
  const passes = (veil, rule) => {
    const min = perVeil(veil);
    return elements.every((element) => asked(element, rule) === null || min[element.id] >= asked(element, rule));
  };
  // Contrast only grows with the veil (it mixes the photo toward `--background`), so the least passing veil is found by halving.
  const firstPassing = (rule) => {
    if (!passes(HERO_VEIL_MAX, rule)) return null;
    let low = HERO_VEIL_MIN;
    let high = HERO_VEIL_MAX;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (passes(middle, rule)) high = middle;
      else low = middle + 1;
    }
    return low;
  };
  return {
    height: scenes.his.height,
    grid: scenes.his.grid,
    elements,
    textCells,
    perVeil,
    house: firstPassing("house"),
    strict: firstPassing("strict"),
    extras: firstPassing("extras"),
  };
}

// ---- the split layout -----------------------------------------------------------------------------------------------

/** The widths of a text's lines: balanced like `text-balance` (name, specialty) or, for the trust line, every line but the last as wide as the column (the cautious side). */
function splitLineWidths(text, role, size, limit, balanced) {
  if (balanced) return wrap(text, role, size, limit);
  const widths = wrap(text, role, size, limit);
  const advance = GLYPH_EM[role] * size;
  const single = text.length * advance;
  return single <= limit ? [single] : widths.map(() => limit);
}

/**
 * The split hero's section height and text boxes at `width`, from `HERO_SPLIT_*`: `{height, boxes}` with the line boxes
 * `{x, y, w, h}` of the kicker, name, specialty, trust line, and the filled and outline buttons.
 */
export function splitLayout(width, texts, portraitSize) {
  const wide = width >= 768;
  const large = portraitSize === "large";
  const padTop = wide ? 28 * 4 : 24 * 4;
  const padBottom = wide ? 14 * 4 : 12 * 4;
  const sidePad = wide ? 24 : 16;
  const gridWidth = Math.min(1152, width);
  const left = (width - gridWidth) / 2 + sidePad;
  const inner = gridWidth - 2 * sidePad;
  const columnGap = width >= 1024 ? 40 : 32;
  const share = width >= 1024 ? (large ? [1, 1] : [1.1, 0.9]) : [1.15, 0.85];
  const textWidth = wide ? ((inner - columnGap) * share[0]) / (share[0] + share[1]) : inner;
  const portraitColumn = wide ? inner - columnGap - textWidth : inner;
  const portraitSide = Math.min(portraitColumn, width >= 1024 && large ? 440 : 384);
  const nameSize = width >= 1024 ? 60 : width >= 640 ? 48 : 36;
  const type = {
    kicker: { size: 11.2, line: 16.8 },
    name: { size: nameSize, line: nameSize * 1.25 },
    specialty: wide ? { size: 24, line: 32 } : { size: 20, line: 28 },
    trust: wide ? { size: 18, line: 29.25 } : { size: 16, line: 26 },
  };
  const rows = [
    { kind: "kicker", margin: 0, lines: splitLineWidths(texts.kicker, "kicker", type.kicker.size, textWidth, true), line: type.kicker.line },
    { kind: "name", margin: 16, lines: splitLineWidths(texts.name, "name", type.name.size, textWidth, true), line: type.name.line },
    { kind: "specialty", margin: 12, lines: splitLineWidths(texts.specialty, "specialty", type.specialty.size, textWidth, true), line: type.specialty.line },
    { kind: "trust", margin: 24, lines: splitLineWidths(texts.trust, "trust", type.trust.size, Math.min(512, textWidth), false), line: type.trust.line },
  ];
  // The buttons: a column below 640 px, a row from there (centred below 768 px, left from it); 48 px high, 12 px apart.
  const filledWidth = texts.filled.length * GLYPH_EM.button * 14 + 64;
  const outlineWidth = texts.outline.length * GLYPH_EM.button * 14 + 64 + 24;
  const column = width < 640;
  const buttonsHeight = column ? 48 * 2 + 12 : 48;
  const textHeight = rows.reduce((sum, row) => sum + row.margin + row.lines.length * row.line, 0) + 36 + buttonsHeight;
  const rowHeight = wide ? Math.max(textHeight, portraitSide) : textHeight + 40 + portraitSide;
  const height = padTop + rowHeight + padBottom;
  const boxes = { kicker: [], name: [], specialty: [], trust: [], filled: [], outline: [] };
  let cursor = padTop + (wide ? (rowHeight - textHeight) / 2 : 0);
  const placeRow = (row) => {
    cursor += row.margin;
    row.lines.forEach((w, index) => {
      const x = wide ? left : left + (textWidth - w) / 2;
      boxes[row.kind].push({ x, y: cursor + index * row.line, w, h: row.line });
    });
    cursor += row.lines.length * row.line;
  };
  const placeButtons = () => {
    cursor += 36;
    if (column) {
      boxes.filled.push({ x: left + (textWidth - filledWidth) / 2, y: cursor, w: filledWidth, h: 48 });
      boxes.outline.push({ x: left + (textWidth - outlineWidth) / 2, y: cursor + 60, w: outlineWidth, h: 48 });
    } else {
      const start = wide ? left : left + (textWidth - (filledWidth + 12 + outlineWidth)) / 2;
      boxes.filled.push({ x: start, y: cursor, w: filledWidth, h: 48 });
      boxes.outline.push({ x: start + filledWidth + 12, y: cursor, w: outlineWidth, h: 48 });
    }
    cursor += buttonsHeight;
  };
  const trustRow = rows.pop();
  rows.forEach(placeRow);
  if (wide) {
    // Desktop: the left column reads trust line, then buttons, beside the portrait.
    placeRow(trustRow);
    placeButtons();
  } else {
    // Phone (DOM order): the portrait (40 px gap above it) comes before the buttons, the trust line is last.
    cursor += 40 + portraitSide;
    placeButtons();
    placeRow(trustRow);
  }
  return { height, boxes };
}

/**
 * The split hero's texts at `width`, each in its own colour and with its own target: the kicker (`text-gold`, 0.7rem) 4.5:1; the
 * name (`--foreground`, 36-60 px) 3:1; the specialty (`text-gold`: `text-xl` below 768 px is normal text 4.5:1, `md:text-2xl` is
 * large 3:1); the trust line (`text-muted-foreground`, 16-18 px) 4.5:1; the outline button text (`--foreground`) 4.5:1.
 */
function splitElements(tokens, mode, width) {
  const token = (name) => tokens[name][mode];
  const wide = width >= 768;
  return [
    { id: "kicker", label: "kicker (gold, 0.7rem)", target: NORMAL, text: () => token("--gold") },
    { id: "name", label: "name (h1, foreground)", target: LARGE, text: () => token("--foreground") },
    { id: "specialty", label: wide ? "specialty (gold, text-2xl, large)" : "specialty (gold, text-xl, normal)", target: wide ? LARGE : NORMAL, text: () => token("--gold") },
    { id: "trust", label: "trust line (muted-foreground)", target: NORMAL, text: () => token("--muted-foreground") },
    { id: "outline", label: "outline button text (foreground)", target: NORMAL, text: () => token("--foreground") },
  ];
}

/** The least veil (whole points, 50-95 %) at which `passes(veil)` holds, found by halving (contrast only grows with the veil); `null` when 95 % is not enough. */
function leastVeil(passes) {
  if (!passes(HERO_VEIL_MAX)) return null;
  let low = HERO_VEIL_MIN;
  let high = HERO_VEIL_MAX;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (passes(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** The split model of every photo of the folder at the stored veil: one report, `{width, mode, element}` rows with their least contrast and the least veil that passes. */
async function mainSplit(options, tokens, hero) {
  const veil = options.veil ?? hero.backgroundVeil ?? HERO_VEIL_DEFAULT;
  const texts = {
    kicker: SPLIT_KICKER,
    name: hero.doctorName.el,
    specialty: hero.specialty.el,
    trust: hero.trustLine?.el ?? "Άνω των 15 ετών εμπειρίας στην ουρολογική φροντίδα.",
    filled: hero.bookOnlineLabel?.el ?? hero.bookDoctorAnytimeLabel.el,
    outline: SPLIT_OUTLINE,
  };
  const portraitSize = hero.portraitSize ?? "normal";
  const started = Date.now();
  const sections = [];
  for (const name of photoNames(options.photos, options.only)) {
    const photo = readFileSync(join(options.photos, name));
    const cases = [];
    for (const width of VIEWPORTS) {
      const { height, boxes } = splitLayout(width, texts, portraitSize);
      const grid = await cellMeans(photo, width, height, options.position);
      for (const mode of MODES) {
        const elements = splitElements(tokens, mode, width).map((element) => ({ ...element, cells: boxes[element.id].flatMap((box) => cellsInside(grid, box)) }));
        cases.push({ width, mode, height, grid, elements });
      }
    }
    sections.push({ photo: name.replace(/\.[^.]+$/, ""), cases });
    console.log(`measured ${name} (split)`);
  }
  const report = buildSplitReport(sections, { options, tokens, texts, veil, portraitSize, seconds: Math.round((Date.now() - started) / 1000) });
  mkdirSync(dirname(options.out), { recursive: true });
  writeFileSync(options.out, report);
  console.log(`wrote ${options.out}`);
}

function buildSplitReport(sections, { options, tokens, texts, veil, portraitSize, seconds }) {
  const filledContrast = contrastRatio(hexToken(tokens["--primary-foreground"].light), hexToken(tokens["--primary"].light));
  const lines = ["# Split hero contrast over its background photo", ""];
  lines.push(
    `Measured by \`scripts/measure-hero-contrast.mjs --layout split\` in ${seconds} s at the stored veil ${veil} % (the photo is used as stored: it already is the blurred copy), cropped as the hero crops it (\`object-cover\`, position ${options.position}), under the veil and the header scrim, at 390, 768 and 1280 px, in light and dark. Portrait size ${portraitSize}. A geometric estimate of the boxes from the \`HERO_SPLIT_*\` classes (see the script header), not a browser measurement. Texts: name «${texts.name}», specialty «${texts.specialty}», kicker «${texts.kicker}» (a stand-in: his hero has none), call button «${texts.outline}» (a stand-in). The two modes read his tokens, which are the same in both.`,
    "",
  );
  for (const { photo, cases } of sections) {
    lines.push(`## ${photo}`, "");
    lines.push(`Filled button text (white on \`--primary\`, its own fill, not the photo): ${fmt(filledContrast)}:1 against ${NORMAL}:1.`, "");
    lines.push(`| layout | width | text | light | dark | target | least veil that passes |`, "|---|---|---|---|---|---|---|");
    const ids = cases[0].elements.map((element) => element.id);
    for (const width of VIEWPORTS) {
      for (const id of ids) {
        const ratios = {};
        let label = "";
        let target = 0;
        for (const mode of MODES) {
          const found = cases.find((one) => one.width === width && one.mode === mode);
          const element = found.elements.find((one) => one.id === id);
          label = element.label;
          target = element.target;
          ratios[mode] = measure(element, element.cells, found.grid, veil, tokens, mode);
        }
        const needed = leastVeil((candidate) => MODES.every((mode) => {
          const found = cases.find((one) => one.width === width && one.mode === mode);
          const element = found.elements.find((one) => one.id === id);
          return measure(element, element.cells, found.grid, candidate, tokens, mode) >= element.target;
        }));
        const layoutName = width < 768 ? "stacked, centred" : "left column";
        lines.push(`| ${layoutName} | ${width} | ${label} | ${fmt(ratios.light)}:1 | ${fmt(ratios.dark)}:1 | ${target}:1 | ${veilText(needed)} |`);
      }
    }
    const overall = leastVeil((candidate) => cases.every((found) => found.elements.every((element) => measure(element, element.cells, found.grid, candidate, tokens, found.mode) >= element.target)));
    lines.push("", `Least veil at which every text above passes at every width and mode: **${veilText(overall)} %** (stored ${veil} %).`, "");
  }
  lines.push("## Re-running it", "", "```", "npx tsx scripts/measure-hero-contrast.mjs --layout split --veil 83 --photos <folder with the stored background> --content <content.json> --out <report.md>", "```", "");
  return `${lines.join("\n")}\n`;
}

// ---- the report -----------------------------------------------------------------------------------------------------

const fmt = (value) => (value === Infinity ? "n/a" : value.toFixed(2));
const veilText = (veil) => (veil === null ? `> ${HERO_VEIL_MAX}` : String(veil));
const photoNames = (folder, only) =>
  readdirSync(folder)
    .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
    .filter((name) => only === null || only.includes(basename(name).replace(/\.[^.]+$/, "")))
    .sort();

function parseArguments(argv) {
  const options = { photos: DEFAULT_PHOTOS, content: null, out: null, only: null, position: "center", layout: "centered", veil: null };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    if (flag === "--photos") options.photos = resolve(value);
    else if (flag === "--content") options.content = resolve(value);
    else if (flag === "--out") options.out = resolve(value);
    else if (flag === "--only") options.only = value.split(",");
    else if (flag === "--position") options.position = value === "top" ? "top" : value === "bottom" ? "bottom" : "centre";
    else if (flag === "--layout") options.layout = value === "split" ? "split" : "centered";
    else if (flag === "--veil") {
      const veil = Number(value);
      if (!Number.isFinite(veil) || veil < 50 || veil > 95) throw new Error("--veil needs a number from 50 to 95");
      options.veil = veil;
    } else throw new Error(`unknown option ${flag}`);
  }
  if (options.out === null) throw new Error("--out <report.md> is required: say where the report is written");
  options.content ??= join(options.photos, "..", "..", "content.json");
  return options;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const document = JSON.parse(readFileSync(options.content, "utf8"));
  const tokens = document.theme.tokens;
  const hero = document.pages.find((page) => page.slug === "home").sections.find((section) => section.type === "doctor-hero").props;
  if (options.layout === "split") {
    await mainSplit(options, tokens, hero);
    return;
  }
  const texts = {
    name: hero.doctorName.el,
    specialty: hero.specialty.el,
    // His hero has no trust line and no phone button; both are measured as extras so a later change keeps its headroom.
    trust: "Άνω των 15 ετών εμπειρίας στην ουρολογική φροντίδα.",
    filled: hero.bookDoctorAnytimeLabel.el,
    outline: "Καλέστε μας",
    desktopButtons: hero.desktopButtons === true,
  };
  const storedVeil = hero.backgroundVeil ?? HERO_VEIL_DEFAULT;
  const started = Date.now();
  const results = [];
  for (const name of photoNames(options.photos, options.only)) {
    const original = readFileSync(join(options.photos, name));
    for (const level of HERO_BLUR_LEVELS) {
      const copy = await blurredCopy(original, level, false);
      const byWidth = {};
      for (const width of VIEWPORTS) {
        for (const mode of MODES) {
          byWidth[`${width}-${mode}`] = await measureOne({ copy, width, mode, position: options.position, tokens, texts });
        }
      }
      results.push({ photo: name.replace(/\.[^.]+$/, ""), level, byWidth });
      console.log(`measured ${name} ${level}`);
    }
  }
  const report = buildReport(results, { options, tokens, texts, storedVeil, seconds: Math.round((Date.now() - started) / 1000) });
  mkdirSync(dirname(options.out), { recursive: true });
  writeFileSync(options.out, report);
  console.log(`wrote ${options.out}`);
}

/** The worst of `values` (the veils of the six width and mode cases): the highest, or `null` when one case never passes. */
const worst = (values) => (values.includes(null) ? null : Math.max(...values));

/** The figures of one photo and strength at `veil`, worst case over every width and mode. */
function atVeil(result, veil, tokens) {
  const minimum = {};
  let deviation = 0;
  let spread = 0;
  let mean = 0;
  for (const entry of Object.values(result.byWidth)) {
    for (const [id, value] of Object.entries(entry.perVeil(veil))) minimum[id] = Math.min(minimum[id] ?? Infinity, value);
    const bright = brightness(entry.textCells, entry.grid, veil, tokens, "light");
    deviation = Math.max(deviation, bright.deviation);
    spread = Math.max(spread, bright.spread);
    mean += bright.mean / Object.keys(result.byWidth).length;
  }
  return { minimum, deviation, spread, mean };
}

function buildReport(results, { options, tokens, texts, seconds }) {
  const filledContrast = contrastRatio(hexToken(tokens["--primary-foreground"].light), hexToken(tokens["--primary"].light));
  const rows = results.map((result) => {
    const entries = Object.values(result.byWidth);
    const house = worst(entries.map((entry) => entry.house));
    const strict = worst(entries.map((entry) => entry.strict));
    const extras = worst(entries.map((entry) => entry.extras));
    const reference = atVeil(result, SPREAD_VEIL, tokens);
    return { ...result, house, strict, extras, reference, at75: atVeil(result, 75, tokens), atStrict: atVeil(result, strict ?? HERO_VEIL_MAX, tokens) };
  });
  // The pick: the pairs whose 4.5:1 veil is within `VEIL_TIE` points of the lowest, then the calmest of them (lowest spread at one veil).
  const passing = rows.filter((row) => row.strict !== null);
  const lowest = Math.min(...passing.map((row) => row.strict));
  const ranked = passing
    .filter((row) => row.strict <= lowest + VEIL_TIE)
    .sort((a, b) => a.reference.deviation - b.reference.deviation || a.strict - b.strict);
  const best = ranked[0];
  const bestSoft = passing.filter((row) => row.level === "soft" && row.strict <= Math.min(...passing.filter((other) => other.level === "soft").map((other) => other.strict)) + VEIL_TIE).sort((a, b) => a.reference.deviation - b.reference.deviation)[0];
  const runnerUp = ranked.find((row) => row.photo !== best?.photo);
  const lines = [];
  lines.push("# Hero contrast over a blurred office photo (dr-deigmatias)", "");
  lines.push(
    `Measured by \`scripts/measure-hero-contrast.mjs\` in ${seconds} s. Every gallery photo, blurred at both strengths the editor offers (\`soft\` sigma ${HERO_BLUR_SIGMA.soft}, \`strong\` sigma ${HERO_BLUR_SIGMA.strong}, on the 1920 px wide copy the editor writes), cropped as the centred hero crops it (\`object-cover\`, position ${options.position}), under the hero's veil and the header scrim, at 390, 768 and 1280 px, in light and dark. His palette has the same colours in both modes, so the two modes agree.`,
    "",
  );
  lines.push("## How to read it", "");
  lines.push(`- **Targets** (house rule): ${NORMAL}:1 normal text, ${LARGE}:1 large text, ${LIGHT}:1 Light (weight 300) text. His name (bold heading, 36-60 px) and specialty (display font, 24-30 px) are large text.`);
  lines.push("- **Veil, house targets** = the least veil (whole points, 50-95 %) at which his name and specialty reach 3:1 at all three widths and both modes.");
  lines.push(`- **Veil, ${NORMAL}:1 on his texts** = the same with ${NORMAL}:1 asked of both. This is the recommended basis: the specialty is thin teal over a pale veil, and 3:1 leaves no margin for a different screen.`);
  lines.push(`- **Veil with extras** = ${NORMAL}:1 on his texts, plus what his hero does not have today but a later edit may add: a trust line (Light text, ${LIGHT}:1) and an outline button (text ${NORMAL}:1).`);
  lines.push(`- **Buttons.** His one button (DoctorAnytime, white on \`--primary\`) sits on its own fill, not on the photo: ${fmt(filledContrast)}:1, whatever the photo. ${texts.desktopButtons ? "It shows at every width." : "It shows below 640 px only (his hero does not set `desktopButtons`; the header's booking button takes over from `sm`)."} An outline button's fill is \`--background\` in light (${fmt(contrastRatio(hexToken(tokens["--foreground"].light), hexToken(tokens["--background"].light)))}:1) and \`--input\` at 30 % over the veiled photo in dark.`);
  lines.push(`- **Spread** = standard deviation of the relative luminance (0-1) of the 8 px cells under his name and specialty, at a veil of ${SPREAD_VEIL} % for every photo (so they are compared alike), worst of the six cases; lower = calmer. Max-min is in the verdict.`);
  lines.push(`- **The pick**: the photo and blur pairs whose ${NORMAL}:1 veil is within ${VEIL_TIE} points of the lowest count as equal (the boxes are approximated; a finer difference is noise), and the calmest of them (lowest spread) wins. The recommended veil is that pair's ${NORMAL}:1 veil plus ${VEIL_MARGIN} points.`, "");
  lines.push("## Approximation", "");
  lines.push(
    `The hero is not rendered by a browser (no site build). Its boxes are computed from the layout classes (\`heroCenteredClass\`, \`HERO_CENTERED_*\`, \`HERO_LOGO_CLASS\` in \`src/lib/parts/recipes.ts\`): section height = \`min-h\` (26rem, 30rem from 640 px, 36rem from 768 px, 866 px from 1024 px) or the content plus its padding when taller; the column is \`max-w-4xl\` inside \`px-4\`; the logo (a picture, not measured), the name, the specialty and the buttons are stacked with the flex gaps and centred between the paddings. A text's lines come from wrapping its words at an average glyph width (name 0.62 em, specialty 0.56 em, trust line 0.54 em, buttons 0.58 em), balanced like \`text-balance\`; each line box is as wide as its text and as high as its Tailwind line height. The real glyphs cover less than their boxes, so measuring the whole box is the cautious side. The 8 px cells are averages of a blurred photo that has no detail on that scale, so a few pixels of difference in a box's place change no figure noticeably. The header scrim (75 % of \`--background\` over the top 112 px, fading out by 160 px) is included. A browser measurement on a built page would confirm the boxes; this one needs no build. His own words are measured: name «${texts.name}», specialty «${texts.specialty}», button «${texts.filled}».`,
    "",
  );
  lines.push("## All photos", "");
  lines.push(`| photo | blur | veil, house targets | veil, ${NORMAL}:1 on his texts | veil with extras | name / specialty at that veil | spread at ${SPREAD_VEIL} % | name / specialty at veil 75 |`);
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const row of rows) {
    lines.push(`| ${row.photo} | ${row.level} | ${veilText(row.house)} | ${veilText(row.strict)} | ${veilText(row.extras)} | ${fmt(row.atStrict.minimum.name)} / ${fmt(row.atStrict.minimum.specialty)} | ${row.reference.deviation.toFixed(3)} | ${fmt(row.at75.minimum.name)} / ${fmt(row.at75.minimum.specialty)} |`);
  }
  lines.push("");
  if (best) {
    const pick = (row) => Math.min(HERO_VEIL_MAX, row.strict + VEIL_MARGIN);
    const recommended = pick(best);
    const final = atVeil(best, recommended, tokens);
    lines.push("## Verdict", "");
    lines.push(
      `**Best: ${best.photo}, blur ${best.level}, veil ${recommended} %.** Of the ${rows.length} photo and blur pairs, ${ranked.length} need within ${VEIL_TIE} points of the lowest veil for ${NORMAL}:1 on his name and specialty (${lowest} % to ${lowest + VEIL_TIE} %); this is the calmest of them (spread ${best.reference.deviation.toFixed(3)} at ${SPREAD_VEIL} %) and needs ${best.strict} %, plus ${VEIL_MARGIN} points of margin. The house targets alone (3:1 on both) are met from ${veilText(best.house)} %. With a trust line and an outline button added, the veil would have to be ${veilText(best.extras)} %. At ${recommended} %, the worst case over the three widths and both modes:`,
    );
    lines.push("", "| element | min contrast | target |", "|---|---|---|");
    for (const element of elementsOf(tokens, "light")) lines.push(`| ${element.label} | ${fmt(final.minimum[element.id])}:1 | ${element.target}:1 |`);
    lines.push(`| button text (white on \`--primary\`) | ${fmt(filledContrast)}:1 | ${NORMAL}:1 |`);
    lines.push("", `Brightness under his texts at ${recommended} %: mean luminance ${final.mean.toFixed(3)}, st. dev. ${final.deviation.toFixed(3)}, max-min ${final.spread.toFixed(3)}.`);
    if (bestSoft && bestSoft !== best) {
      lines.push("", `Best **soft** blur (if the room should stay recognisable): ${bestSoft.photo}, veil ${pick(bestSoft)} % (needs ${bestSoft.strict} %), spread ${bestSoft.reference.deviation.toFixed(3)}.`);
    }
    if (runnerUp) lines.push("", `Runner-up photo: ${runnerUp.photo}, blur ${runnerUp.level}: needs ${veilText(runnerUp.strict)} % (house targets ${veilText(runnerUp.house)} %, with extras ${veilText(runnerUp.extras)} %), spread ${runnerUp.reference.deviation.toFixed(3)}.`);
    const gains = [...new Set(rows.map((row) => row.photo))].map((photo) => (rows.find((row) => row.photo === photo && row.level === "soft")?.strict ?? 0) - (rows.find((row) => row.photo === photo && row.level === "strong")?.strict ?? 0));
    const gain = `For the same photo, the strong blur needs ${Math.min(...gains)} to ${Math.max(...gains)} points less veil than the soft one.`;
    lines.push("", `The photos differ little: every pair needs between ${lowest} % and ${Math.max(...passing.map((row) => row.strict))} % for ${NORMAL}:1 on the thin teal specialty (his limiting text; the name is far above its target), and ${Math.min(...rows.map((row) => row.house))} % to ${Math.max(...rows.map((row) => row.house))} % for the house targets. ${gain}`);
    lines.push("", "## Detail of the best pick, per width and mode", "");
    lines.push("| width | mode | hero height | name | specialty | trust line | outline text | veil, house | veil, 4.5:1 | veil, extras |", "|---|---|---|---|---|---|---|---|---|---|");
    for (const [key, entry] of Object.entries(best.byWidth)) {
      const [width, mode] = key.split("-");
      const per = entry.perVeil(recommended);
      lines.push(`| ${width} | ${mode} | ${Math.round(entry.height)} px | ${fmt(per.name)} | ${fmt(per.specialty)} | ${fmt(per.trust)} | ${fmt(per.outline)} | ${veilText(entry.house)} | ${veilText(entry.strict)} | ${veilText(entry.extras)} |`);
    }
    const second = ranked.filter((row) => row !== best).slice(0, 2);
    for (const row of second) {
      lines.push("", `### ${row.photo}, blur ${row.level} (veil ${pick(row)} %)`, "", "| width | mode | name | specialty | veil, 4.5:1 |", "|---|---|---|---|---|");
      for (const [key, entry] of Object.entries(row.byWidth)) {
        const [width, mode] = key.split("-");
        const per = entry.perVeil(pick(row));
        lines.push(`| ${width} | ${mode} | ${fmt(per.name)} | ${fmt(per.specialty)} | ${veilText(entry.strict)} |`);
      }
    }
  }
  lines.push("", "## Re-running it", "", "```", "node node_modules/tsx/dist/cli.mjs scripts/measure-hero-contrast.mjs --out <report.md> [--only gallery-01] [--position top|center|bottom]", "```", "");
  return `${lines.join("\n")}\n`;
}

// Run only as a script: a test imports `splitLayout` without drawing anything.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
