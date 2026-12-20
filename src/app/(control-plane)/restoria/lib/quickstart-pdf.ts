/**
 * The PDF codec (plan §4.1, §4.4, D22). An A4 AcroForm written with `pdf-lib` and `@pdf-lib/fontkit` using the whole
 * DejaVu Sans font (not a subset, so Greek can be typed into a field), and read back with `pdf-lib`.
 *
 * Fields: `qs_<key with . → _>@<locale>` (`qs__kind` … for the header, no locale); a text field per value, a drop-down
 * for choices, a multi-line field for long text. A photo row has a text field for the file name and a push-button
 * `qsimg_<key>` whose appearance is the JPEG/PNG; its mouse-up action is `buttonImportIcon` so Acrobat Reader can
 * import a picture into it. Other viewers fill the text fields; photos then travel as files.
 *
 * Read: encrypted → `encrypted`; no AcroForm or no `qs_` field (flattened or printed) → `flattened`; pages and fields
 * are capped; nothing in the PDF is ever executed (JavaScript is left alone). A photo is taken from the button's
 * appearance (or its imported icon): a `DCTDecode` stream is the JPEG as it is, a `FlateDecode` 8-bit Gray/RGB/ICC
 * image (with PNG predictors and an `SMask` as alpha) is rebuilt as a PNG; anything else → `photo_unreadable`.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { constants as zlibConstants, inflateSync } from "node:zlib";
import fontkit from "@pdf-lib/fontkit";
import {
  EncryptedPDFError,
  PDFArray,
  PDFButton,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFObjectStreamParser,
  PDFOptionList,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  PDFTextField,
  PDFXRefStreamParser,
  rgb,
  type PDFField,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { ui } from "@/lib/ui-text";
import { photoMime, pngFromRaw } from "./quickstart-images";
import { wordFor } from "./quickstart-ooxml";
import { checkDeadline, refusal, snippet, warning } from "./quickstart-xml-safe";
import {
  QUICKSTART_LIMITS,
  type LayoutRow,
  type LayoutValue,
  type QuickstartCodec,
  type QuickstartLayout,
  QuickstartRefusal,
  type QuickstartLocation,
  type QuickstartProblem,
  type RawEntry,
  type RawPhoto,
  type ReadContext,
  type SiteLocale,
} from "./quickstart-types";

const FORMAT = "pdf" as const;
const FIELD_PREFIX = "qs_";
const BUTTON_PREFIX = "qsimg_";
const PAGE = { width: 595.28, height: 841.89, margin: 40 };
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;
const CAPTION_WIDTH = 78;
const FIELD_WIDTH = CONTENT_WIDTH - CAPTION_WIDTH;
const SINGLE_LINE_HEIGHT = 20;
const MULTILINE_HEIGHT = 64;
const PHOTO_BOX = 96;
const BODY_SIZE = 9.5;
const SMALL_SIZE = 7.5;
const GRAY = rgb(0.4, 0.4, 0.4);
const IMPORT_ICON_SCRIPT = "event.target.buttonImportIcon();";
const PHOTO_CAPTION = { el: "Επιλογή φωτογραφίας…", en: "Choose a photo…" };
const FONT_FILES = { regular: "dejavu-fonts-ttf/ttf/DejaVuSans.ttf", bold: "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf" };
const MAXIMUM_NESTING = 4;
const IMAGE_SEARCH_BUDGET = 256;
const DEADLINE_STEP = 64;
/** What one object stream may inflate to; real ones are a few kilobytes. */
const MAXIMUM_STREAM_INFLATE = 16 * 1024 * 1024;
const BRACKET_SUFFIX = /\s*\[[a-z]+\]\s*$/;
const NOT_PRINTABLE = /[\u0000-\u0008\u000B-\u001F\u007F]/g;

/** `doctor.name` + `el` → `qs_doctor_name@el`; a header key `_kind` → `qs__kind`. */
export function fieldNameOf(key: string, locale: SiteLocale | null): string {
  const base = `${FIELD_PREFIX}${key.startsWith("_") ? key : key.replace(/\./g, "_")}`;
  return locale ? `${base}@${locale}` : base;
}

/** The inverse of `fieldNameOf`; `null` for a field that is not ours. */
export function parseFieldName(name: string, prefix = FIELD_PREFIX): { key: string; locale: SiteLocale | null } | null {
  if (!name.startsWith(prefix)) return null;
  const rest = name.slice(prefix.length);
  const at = rest.lastIndexOf("@");
  const suffix = at >= 0 ? rest.slice(at + 1) : "";
  const hasLocale = suffix === "el" || suffix === "en";
  const body = hasLocale ? rest.slice(0, at) : rest;
  if (body === "") return null;
  const key = body.startsWith("_") ? body : body.replace(/_/g, ".");
  return { key, locale: hasLocale ? (suffix as SiteLocale) : null };
}

// ---------------------------------------------------------------------------------------------------------
// Writing

type Fonts = { regular: PDFFont; bold: PDFFont };

async function embedFonts(document: PDFDocument): Promise<Fonts> {
  document.registerFontkit(fontkit);
  // Not `import.meta.url`: a bundler would try to resolve a path it cannot know (as `rating-scan.ts` does).
  const load = createRequire(join(process.cwd(), "package.json"));
  const regular = await document.embedFont(readFileSync(load.resolve(FONT_FILES.regular)), { subset: false });
  const bold = await document.embedFont(readFileSync(load.resolve(FONT_FILES.bold)), { subset: false });
  return { regular, bold };
}

function clean(text: string): string {
  return text.replace(/\t/g, "    ").replace(NOT_PRINTABLE, "");
}

/** Words wrapped to `width`; explicit line feeds are kept. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of clean(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const candidate = line === "" ? word : `${line} ${word}`;
      if (line !== "" && font.widthOfTextAtSize(candidate, size) > width) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

class Cursor {
  page!: PDFPage;
  y = 0;
  constructor(private readonly document: PDFDocument) {
    this.newPage();
  }
  newPage(): void {
    this.page = this.document.addPage([PAGE.width, PAGE.height]);
    this.y = PAGE.height - PAGE.margin;
  }
  /** Moves to a new page unless `height` still fits above the bottom margin. */
  ensure(height: number): void {
    if (this.y - height < PAGE.margin) this.newPage();
  }
}

function drawLines(cursor: Cursor, lines: readonly string[], font: PDFFont, size: number, color = rgb(0, 0, 0), x = PAGE.margin): void {
  const leading = size * 1.3;
  for (const line of lines) {
    cursor.ensure(leading);
    cursor.y -= leading;
    cursor.page.drawText(line, { x, y: cursor.y + size * 0.25, size, font, color });
  }
}

function captionOf(header: string): string {
  return header.replace(BRACKET_SUFFIX, "");
}

type WriteContext = {
  document: PDFDocument;
  form: ReturnType<PDFDocument["getForm"]>;
  fonts: Fonts;
  cursor: Cursor;
  layout: QuickstartLayout;
  usedNames: Set<string>;
};

function localeOfValue(row: LayoutRow, value: LayoutValue): SiteLocale | null {
  if (row.key.startsWith("_")) return null;
  return value.locale ?? "el";
}

function addValueField(context: WriteContext, row: LayoutRow, value: LayoutValue, caption: string): void {
  const { form, fonts, cursor } = context;
  const name = fieldNameOf(row.key, localeOfValue(row, value));
  if (context.usedNames.has(name)) return;
  context.usedNames.add(name);
  const text = clean(value.text).replace(/\n/g, value.multiline || value.text.includes("\n") ? "\n" : " ");
  const isMultiline = value.multiline || text.includes("\n");
  const height = isMultiline ? MULTILINE_HEIGHT : SINGLE_LINE_HEIGHT;
  cursor.ensure(height + 4);
  const top = cursor.y;
  if (caption) cursor.page.drawText(caption, { x: PAGE.margin, y: top - height / 2 - 3, size: SMALL_SIZE, font: fonts.regular, color: GRAY });
  const options = { x: PAGE.margin + CAPTION_WIDTH, y: top - height, width: FIELD_WIDTH, height, font: fonts.regular, borderWidth: 1, borderColor: rgb(0.7, 0.7, 0.7), backgroundColor: rgb(1, 0.973, 0.882) };
  if (value.choices && value.choices.length > 0) {
    const dropdown = form.createDropdown(name);
    dropdown.addOptions(value.choices.includes(text) || text === "" ? [...value.choices] : [...value.choices, text]);
    if (text !== "") dropdown.select(text);
    dropdown.addToPage(cursor.page, options);
    if (row.readOnly) dropdown.enableReadOnly();
  } else {
    const field = form.createTextField(name);
    if (isMultiline) field.enableMultiline();
    field.setText(text === "" ? undefined : text);
    field.addToPage(cursor.page, options);
    if (row.readOnly) field.enableReadOnly();
  }
  cursor.y = top - height - 4;
}

async function embedPhoto(document: PDFDocument, row: LayoutRow): Promise<PDFImage | null> {
  const photo = row.photo;
  if (!photo) return null;
  // pdf-lib 1.17.1 reads a JPEG through `new DataView(bytes.buffer)`, from the start of the whole buffer: a view into
  // a larger one (a photo taken out of a zip, a pooled Buffer) fails with "SOI not found". A copy owns its buffer
  // (`new Uint8Array(view)` copies; a Buffer's `slice()` would not).
  const bytes = new Uint8Array(photo.bytes);
  if (photo.mime === "image/jpeg") return document.embedJpg(bytes);
  if (photo.mime === "image/png") return document.embedPng(bytes);
  return null;
}

async function addPhotoButton(context: WriteContext, row: LayoutRow): Promise<void> {
  const { document, form, fonts, cursor, layout } = context;
  const image = await embedPhoto(document, row);
  cursor.ensure(PHOTO_BOX + 4);
  const top = cursor.y;
  const button = form.createButton(`${BUTTON_PREFIX}${fieldNameOf(row.key, null).slice(FIELD_PREFIX.length)}`);
  const caption = image ? "" : wordFor(layout.header.labels, PHOTO_CAPTION);
  button.addToPage(caption, cursor.page, {
    x: PAGE.margin + CAPTION_WIDTH,
    y: top - PHOTO_BOX,
    width: PHOTO_BOX,
    height: PHOTO_BOX,
    font: fonts.regular,
    borderWidth: 1,
    borderColor: rgb(0.7, 0.7, 0.7),
    backgroundColor: rgb(0.97, 0.97, 0.97),
  });
  if (image) button.setImage(image);
  const widget = button.acroField.getWidgets()[0];
  // The only script the file carries: Acrobat's own "choose a picture for this button".
  widget.dict.set(PDFName.of("A"), document.context.obj({ S: "JavaScript", JS: PDFString.of(IMPORT_ICON_SCRIPT) }));
  cursor.y = top - PHOTO_BOX - 4;
}

async function addRow(context: WriteContext, row: LayoutRow): Promise<void> {
  const { fonts, cursor, layout } = context;
  const label = row.required ? `${row.label} *` : row.label;
  cursor.ensure(40);
  cursor.y -= 6;
  drawLines(cursor, wrap(label, fonts.bold, BODY_SIZE, CONTENT_WIDTH), fonts.bold, BODY_SIZE);
  for (const value of row.values) {
    const caption = value.locale === null ? "" : captionOf(layout.columns.values[value.locale]);
    addValueField(context, row, value, caption);
  }
  if (row.type === "photo") await addPhotoButton(context, row);
  if (row.help) drawLines(cursor, wrap(row.help, fonts.regular, SMALL_SIZE, CONTENT_WIDTH), fonts.regular, SMALL_SIZE, GRAY);
  if (row.example) {
    const example = `${captionOf(layout.columns.example)}: ${row.example}`;
    drawLines(cursor, wrap(example, fonts.regular, SMALL_SIZE, CONTENT_WIDTH), fonts.regular, SMALL_SIZE, GRAY);
  }
}

async function write(layout: QuickstartLayout): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.setTitle(layout.title);
  const fonts = await embedFonts(document);
  const context: WriteContext = { document, form: document.getForm(), fonts, cursor: new Cursor(document), layout, usedNames: new Set() };
  const { cursor } = context;

  drawLines(cursor, wrap(layout.title, fonts.bold, 18, CONTENT_WIDTH), fonts.bold, 18);
  for (const line of layout.instructions) drawLines(cursor, wrap(line, fonts.regular, BODY_SIZE, CONTENT_WIDTH), fonts.regular, BODY_SIZE);
  // The header rows are hidden fields: the file says what it is without cluttering the page.
  for (const headerRow of layout.headerRows) {
    const field = context.form.createTextField(fieldNameOf(headerRow.key, null));
    field.setText(headerRow.text === "" ? undefined : headerRow.text);
    field.addToPage(cursor.page, { x: PAGE.margin, y: PAGE.margin, width: 1, height: 1, font: fonts.regular, borderWidth: 0 });
    for (const widget of field.acroField.getWidgets()) widget.setFlagTo(2, true);
  }
  for (const group of layout.groups) {
    cursor.ensure(60);
    cursor.y -= 14;
    drawLines(cursor, wrap(group.title, fonts.bold, 14, CONTENT_WIDTH), fonts.bold, 14, rgb(0.12, 0.22, 0.39));
    if (group.intro) drawLines(cursor, wrap(group.intro, fonts.regular, BODY_SIZE, CONTENT_WIDTH), fonts.regular, BODY_SIZE);
    for (const section of group.sections) {
      if (section.title) {
        cursor.ensure(40);
        cursor.y -= 6;
        drawLines(cursor, wrap(section.title, fonts.bold, 11, CONTENT_WIDTH), fonts.bold, 11, rgb(0.18, 0.33, 0.59));
      }
      if (section.intro) drawLines(cursor, wrap(section.intro, fonts.regular, BODY_SIZE, CONTENT_WIDTH), fonts.regular, BODY_SIZE);
      for (const row of section.rows) await addRow(context, row);
    }
  }
  // Appearances are drawn with the embedded font here; `save()` would otherwise redraw them with Helvetica,
  // which cannot encode Greek.
  context.form.updateFieldAppearances(fonts.regular);
  return document.save({ updateFieldAppearances: false });
}

// ---------------------------------------------------------------------------------------------------------
// Reading

function lookupDict(value: unknown): PDFDict | undefined {
  if (value instanceof PDFStream) return value.dict;
  return value instanceof PDFDict ? value : undefined;
}

function nameOf(value: unknown): string {
  return value instanceof PDFName ? value.decodeText() : "";
}

type ImageResult = { bytes: Uint8Array; problem?: undefined } | { bytes?: undefined; problem: string };

function numberOf(dict: PDFDict, key: string): number {
  const value = dict.lookup(PDFName.of(key));
  return value instanceof PDFNumber ? value.asNumber() : 0;
}

/** What one widget's picture search may spend: each XObject is looked at once, and only so many are looked at. */
type ImageSearch = { visited: Set<PDFRef>; budget: number; deadline: number };

/**
 * The first image XObject below a stream or dictionary (appearance, form XObjects, `/MK /I`), depth capped. A form
 * that lists itself (or a sibling) many times would otherwise be walked once per listing at every depth, so a
 * visited set, a node budget and the deadline bound the search.
 */
function findImage(container: PDFStream | PDFDict, depth: number, search: ImageSearch): PDFRawStream | null {
  if (depth > MAXIMUM_NESTING) return null;
  const dict = lookupDict(container);
  const resources = dict?.lookup(PDFName.of("Resources"));
  const xobjects = resources instanceof PDFDict ? resources.lookup(PDFName.of("XObject")) : undefined;
  if (!(xobjects instanceof PDFDict)) return null;
  for (const [, entry] of xobjects.entries()) {
    checkDeadline(search.deadline, FORMAT);
    if (search.budget <= 0) return null;
    search.budget -= 1;
    if (entry instanceof PDFRef) {
      if (search.visited.has(entry)) continue;
      search.visited.add(entry);
    }
    const resolved = xobjects.context.lookup(entry);
    if (!(resolved instanceof PDFRawStream)) continue;
    const subtype = nameOf(resolved.dict.lookup(PDFName.of("Subtype")));
    if (subtype === "Image") return resolved;
    if (subtype === "Form") {
      const nested = findImage(resolved, depth + 1, search);
      if (nested) return nested;
    }
  }
  return null;
}

/** The image of the normal appearance (`/AP /N`): the stream itself, or the first state of a dictionary of states that has one. */
function imageOfNormalAppearance(normal: unknown, search: ImageSearch): PDFRawStream | null {
  if (normal instanceof PDFStream) return findImage(normal, 0, search);
  if (!(normal instanceof PDFDict)) return null;
  for (const [, state] of normal.entries()) {
    checkDeadline(search.deadline, FORMAT);
    const resolved = normal.context.lookup(state);
    if (!(resolved instanceof PDFStream)) continue;
    const found = findImage(resolved, 0, search);
    if (found) return found;
  }
  return null;
}

/** The appearance of a widget, or its imported icon (`/MK /I`), searched for an image. */
function imageOfWidget(widget: PDFDict, deadline: number): PDFRawStream | null {
  const search: ImageSearch = { visited: new Set(), budget: IMAGE_SEARCH_BUDGET, deadline };
  const appearance = widget.lookup(PDFName.of("AP"));
  const normal = appearance instanceof PDFDict ? appearance.lookup(PDFName.of("N")) : undefined;
  const fromAppearance = imageOfNormalAppearance(normal, search);
  if (fromAppearance) return fromAppearance;
  const characteristics = widget.lookup(PDFName.of("MK"));
  const icon = characteristics instanceof PDFDict ? characteristics.lookup(PDFName.of("I")) : undefined;
  if (icon instanceof PDFStream) {
    if (nameOf(icon.dict.lookup(PDFName.of("Subtype"))) === "Image") return icon as PDFRawStream;
    return findImage(icon, 0, search);
  }
  return null;
}

function filtersOf(dict: PDFDict): string[] {
  const filter = dict.lookup(PDFName.of("Filter"));
  if (filter instanceof PDFName) return [filter.decodeText()];
  if (filter instanceof PDFArray) return filter.asArray().map((item) => nameOf(dict.context.lookup(item)));
  return [];
}

function channelsOf(dict: PDFDict): number | null {
  const space = dict.lookup(PDFName.of("ColorSpace"));
  if (space instanceof PDFName) {
    const name = space.decodeText();
    return name === "DeviceRGB" ? 3 : name === "DeviceGray" ? 1 : null;
  }
  if (space instanceof PDFArray && nameOf(space.lookup(0)) === "ICCBased") {
    const profile = space.lookup(1);
    const count = profile instanceof PDFStream ? numberOf(profile.dict, "N") : 0;
    return count === 1 || count === 3 ? count : null;
  }
  return null;
}

/** Undoes PNG row filters (predictors 10–15); rows are `1 + width * bytesPerPixel` bytes. */
function unfilterPng(data: Uint8Array, width: number, height: number, bytesPerPixel: number): Uint8Array | null {
  const stride = width * bytesPerPixel;
  if (data.length < height * (stride + 1)) return null;
  const out = new Uint8Array(height * stride);
  for (let row = 0; row < height; row++) {
    const filter = data[row * (stride + 1)];
    const source = row * (stride + 1) + 1;
    const target = row * stride;
    for (let index = 0; index < stride; index++) {
      const raw = data[source + index];
      const left = index >= bytesPerPixel ? out[target + index - bytesPerPixel] : 0;
      const up = row > 0 ? out[target - stride + index] : 0;
      const upLeft = row > 0 && index >= bytesPerPixel ? out[target - stride + index - bytesPerPixel] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const distanceLeft = Math.abs(estimate - left);
        const distanceUp = Math.abs(estimate - up);
        const distanceUpLeft = Math.abs(estimate - upLeft);
        predicted = distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft ? left : distanceUp <= distanceUpLeft ? up : upLeft;
      } else if (filter !== 0) return null;
      out[target + index] = (raw + predicted) & 0xff;
    }
  }
  return out;
}

/** The decoded 8-bit samples of a Flate image (predictor undone), or `null` when it is not a plain 8-bit image. */
function flateSamples(stream: PDFRawStream, width: number, height: number, channels: number): Uint8Array | null {
  const dict = stream.dict;
  if (filtersOf(dict).join() !== "FlateDecode" || numberOf(dict, "BitsPerComponent") !== 8) return null;
  const parameters = dict.lookup(PDFName.of("DecodeParms"));
  const predictor = parameters instanceof PDFDict ? numberOf(parameters, "Predictor") : 1;
  const expected = height * (width * channels + (predictor >= 10 ? 1 : 0));
  let inflated: Uint8Array;
  try {
    inflated = inflateSync(stream.getContents(), { maxOutputLength: expected + 1024 });
  } catch {
    return null;
  }
  if (predictor >= 10) return unfilterPng(inflated, width, height, channels);
  if (predictor > 1) return null;
  return inflated.length >= width * height * channels ? inflated.subarray(0, width * height * channels) : null;
}

async function imageBytes(stream: PDFRawStream): Promise<ImageResult> {
  const dict = stream.dict;
  const filters = filtersOf(dict);
  if (filters.join() === "DCTDecode") {
    const bytes = new Uint8Array(stream.getContents());
    return photoMime(bytes) === "image/jpeg" ? { bytes } : { problem: "jpeg" };
  }
  const width = numberOf(dict, "Width");
  const height = numberOf(dict, "Height");
  const channels = channelsOf(dict);
  if (width < 1 || height < 1 || width * height > QUICKSTART_LIMITS.maxImagePixels || channels === null) return { problem: "format" };
  const samples = flateSamples(stream, width, height, channels);
  if (!samples) return { problem: "format" };
  const softMask = dict.lookup(PDFName.of("SMask"));
  let alpha: Uint8Array | null = null;
  if (softMask instanceof PDFRawStream) {
    alpha = flateSamples(softMask, width, height, 1);
    if (!alpha || numberOf(softMask.dict, "Width") !== width) return { problem: "format" };
  }
  if (!alpha) return { bytes: await pngFromRaw(samples, width, height, channels as 1 | 3) };
  // Gray plus alpha is widened to RGBA: the pixels stay the same.
  const rgba = new Uint8Array(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel++) {
    const base = pixel * channels;
    rgba[pixel * 4] = samples[base];
    rgba[pixel * 4 + 1] = samples[channels === 3 ? base + 1 : base];
    rgba[pixel * 4 + 2] = samples[channels === 3 ? base + 2 : base];
    rgba[pixel * 4 + 3] = alpha[pixel];
  }
  return { bytes: await pngFromRaw(rgba, width, height, 4) };
}

function valueOfField(field: PDFField): string | null {
  if (field instanceof PDFTextField) return field.getText() ?? "";
  if (field instanceof PDFDropdown || field instanceof PDFOptionList) return field.getSelected()[0] ?? "";
  return null;
}

function brokenPdf(): never {
  throw refusal("bad_syntax", ui("Το αρχείο PDF είναι κατεστραμμένο ή δεν διαβάζεται."), { format: FORMAT });
}

/**
 * What one `PDFDocument.load` may inflate: its deadline, the decoded bytes so far, and the first refusal. pdf-lib
 * swallows an error thrown while it parses an object (it goes on to the next one), so the refusal is also kept here
 * for `read` to throw once the load is over.
 */
type InflateBudget = { deadline: number; total: number; failure?: QuickstartRefusal };

/** The budget of the read the current async call chain belongs to; reads at once each have their own. */
const readBudget = new AsyncLocalStorage<InflateBudget>();

function tooLargeInflate(): QuickstartRefusal {
  return refusal("too_large", ui("Το PDF περιέχει συμπιεσμένα δεδομένα που ξεπερνούν το όριο μεγέθους."), { format: FORMAT });
}

/**
 * The check on one object stream or cross-reference stream before pdf-lib decodes it (D21: no worker). pdf-lib decodes
 * these with a JavaScript inflater that cannot be interrupted, so a few kilobytes of deflated spaces block it for
 * minutes. The dictionary is read the way pdf-lib reads it (references, arrays), only Flate is accepted, and every
 * layer is inflated here with Node's inflater, a cap each and in total; nothing is kept.
 */
function checkStreamInflate(stream: PDFRawStream, budget: InflateBudget): void {
  checkDeadline(budget.deadline, FORMAT);
  const filters = filtersOf(stream.dict);
  if (filters.some((filter) => filter !== "FlateDecode")) throw tooLargeInflate();
  let data: Uint8Array = stream.contents;
  for (let layer = 0; layer < filters.length; layer++) {
    try {
      // A cut-off stream still inflates as far as it goes: a bomb is not safe because its end is missing.
      data = inflateSync(data, { maxOutputLength: MAXIMUM_STREAM_INFLATE, finishFlush: zlibConstants.Z_SYNC_FLUSH });
    } catch (error) {
      if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw tooLargeInflate();
      return brokenPdf(); // not deflate data Node accepts (an invalid window size, for one)
    }
    budget.total += data.length;
    if (budget.total > QUICKSTART_LIMITS.maxInflatedBytes) throw tooLargeInflate();
    checkDeadline(budget.deadline, FORMAT);
  }
}

function guardedStream(stream: PDFRawStream): void {
  const budget = readBudget.getStore();
  if (!budget) return; // not inside a `read`: pdf-lib is used as it is
  if (budget.failure) throw budget.failure;
  try {
    checkStreamInflate(stream, budget);
  } catch (error) {
    if (error instanceof QuickstartRefusal) budget.failure = error;
    throw error;
  }
}

// Installed once, when the module loads, on the two classes `PDFParser` calls for these streams; a wrapper that reads
// the budget of the current read from `readBudget` is safe for reads at once, and passes every other use through.
const objectStreamParserFor = PDFObjectStreamParser.forStream;
PDFObjectStreamParser.forStream = (stream, shouldWaitForTick) => {
  guardedStream(stream);
  return objectStreamParserFor(stream, shouldWaitForTick);
};
const xrefStreamParserFor = PDFXRefStreamParser.forStream;
PDFXRefStreamParser.forStream = (stream) => {
  guardedStream(stream);
  return xrefStreamParserFor(stream);
};

/**
 * The page tree walked here first, iteratively, with a visited set: pdf-lib's own walk recurses without one, so a
 * tree whose nodes list each other as kids never ends. Returns page number by page reference, in document order.
 */
function walkPages(document: PDFDocument, deadline: number): Map<PDFRef, number> {
  const pageNumbers = new Map<PDFRef, number>();
  const visited = new Set<PDFRef>();
  const pending: (PDFObject | undefined)[] = [document.catalog.get(PDFName.of("Pages"))];
  let nodes = 0;
  while (pending.length > 0) {
    if (nodes++ % DEADLINE_STEP === 0) checkDeadline(deadline, FORMAT);
    const entry = pending.pop();
    if (entry instanceof PDFRef) {
      if (visited.has(entry)) brokenPdf();
      visited.add(entry);
    }
    const node = document.context.lookup(entry);
    if (!(node instanceof PDFDict)) continue;
    const kids = node.lookup(PDFName.of("Kids"));
    if (!(kids instanceof PDFArray)) {
      if (pageNumbers.size >= QUICKSTART_LIMITS.maxPdfPages) {
        throw refusal("too_large", ui("Το PDF έχει περισσότερες από {limit} σελίδες.", { limit: QUICKSTART_LIMITS.maxPdfPages }), { format: FORMAT });
      }
      if (entry instanceof PDFRef) pageNumbers.set(entry, pageNumbers.size + 1);
      continue;
    }
    for (let index = kids.size() - 1; index >= 0; index--) pending.push(kids.get(index));
  }
  return pageNumbers;
}

/** Whether a field dictionary has child fields (a kid with `/T`), as pdf-lib decides it. */
function hasChildFields(kids: PDFArray): boolean {
  for (let index = 0; index < kids.size(); index++) {
    const kid = kids.lookup(index);
    if (kid instanceof PDFDict && kid.has(PDFName.of("T"))) return true;
  }
  return false;
}

/** Records an indirect field in `visited`; a second visit of the same one is a loop, so a broken file. */
function markVisited(entry: unknown, visited: Set<PDFRef>): void {
  if (!(entry instanceof PDFRef)) return;
  if (visited.has(entry)) brokenPdf();
  visited.add(entry);
}

/** The field tree walked here first, like `walkPages`: a revisit is `bad_syntax`, more than the cap is `too_large`. */
function checkFieldTree(document: PDFDocument, deadline: number): void {
  const acroForm = document.catalog.lookup(PDFName.of("AcroForm"));
  const roots = acroForm instanceof PDFDict ? acroForm.lookup(PDFName.of("Fields")) : undefined;
  if (!(roots instanceof PDFArray)) return;
  const visited = new Set<PDFRef>();
  const pending: PDFArray[] = [roots];
  let fields = 0;
  while (pending.length > 0) {
    const list = pending.pop() as PDFArray;
    for (let index = 0; index < list.size(); index++) {
      if (fields % DEADLINE_STEP === 0) checkDeadline(deadline, FORMAT);
      const entry = list.get(index);
      const field = list.lookup(index);
      if (!(field instanceof PDFDict)) continue;
      markVisited(entry, visited);
      fields += 1;
      if (fields > QUICKSTART_LIMITS.maxPdfFields) {
        throw refusal("too_large", ui("Το PDF έχει περισσότερα από {limit} πεδία.", { limit: QUICKSTART_LIMITS.maxPdfFields }), { format: FORMAT });
      }
      const kids = field.lookup(PDFName.of("Kids"));
      if (kids instanceof PDFArray && hasChildFields(kids)) pending.push(kids);
    }
  }
}

/** The qualified name; a `/Parent` loop makes pdf-lib recurse until the stack overflows, which is a broken file. */
function qualifiedName(field: PDFField): string {
  try {
    return field.getName();
  } catch {
    return brokenPdf();
  }
}

async function read(bytes: Uint8Array, context: ReadContext): Promise<{ entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] }> {
  checkDeadline(context.deadline, FORMAT);
  const budget: InflateBudget = { deadline: context.deadline, total: 0 };
  let document: PDFDocument;
  try {
    document = await readBudget.run(budget, () => PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }));
  } catch (error) {
    if (budget.failure) throw budget.failure;
    // pdf-lib's own error class is compiled for ES5, where `instanceof` fails: the message is checked as well.
    const isEncrypted = error instanceof EncryptedPDFError || (error instanceof Error && /is encrypted/i.test(error.message));
    if (isEncrypted) throw refusal("encrypted", ui("Το PDF έχει κλειδωθεί ή τυπωθεί χωρίς πεδία. Συμπληρώστε το αρχικό αρχείο."), { format: FORMAT });
    throw refusal("bad_syntax", ui("Το αρχείο PDF είναι κατεστραμμένο ή δεν διαβάζεται."), { format: FORMAT });
  }
  if (budget.failure) throw budget.failure;
  const pageNumbers = walkPages(document, context.deadline);
  const flattened = (): never => {
    throw refusal("flattened", ui("Το PDF έχει κλειδωθεί ή τυπωθεί χωρίς πεδία. Συμπληρώστε το αρχικό αρχείο."), { format: FORMAT });
  };
  if (!document.catalog.lookup(PDFName.of("AcroForm"))) flattened();
  checkFieldTree(document, context.deadline);
  let fields: PDFField[];
  try {
    fields = document.getForm().getFields();
  } catch {
    return brokenPdf();
  }
  const problems: QuickstartProblem[] = [];
  const entries: RawEntry[] = [];
  const buttons: { name: string; field: PDFField }[] = [];
  const locationOf = (field: PDFField): QuickstartLocation => {
    const pageRef = field.acroField.getWidgets()[0]?.P();
    const page = pageRef instanceof PDFRef ? pageNumbers.get(pageRef) : undefined;
    return { format: FORMAT, path: qualifiedName(field), ...(page ? { page } : {}) };
  };
  for (const [index, field] of fields.entries()) {
    if (index % 64 === 0) checkDeadline(context.deadline, FORMAT);
    const name = qualifiedName(field);
    if (field instanceof PDFButton && name.startsWith(BUTTON_PREFIX)) {
      buttons.push({ name, field });
      continue;
    }
    const parsed = parseFieldName(name);
    if (!parsed) continue;
    const text = valueOfField(field);
    if (text === null) continue;
    entries.push({ key: parsed.key, locale: parsed.locale, text, location: locationOf(field) });
  }
  const ownFields = entries.length + buttons.length;
  if (ownFields === 0) flattened();

  const photos: RawPhoto[] = [];
  for (const { name, field } of buttons) {
    checkDeadline(context.deadline, FORMAT);
    const parsed = parseFieldName(name, BUTTON_PREFIX);
    const widget = field.acroField.getWidgets()[0];
    const location = locationOf(field);
    if (!parsed || !widget) continue;
    const stream = imageOfWidget(widget.dict, context.deadline);
    if (!stream) continue;
    const result = await imageBytes(stream);
    if (!result.bytes) {
      problems.push(warning("photo_unreadable", ui("Η εικόνα του πεδίου {name} δεν μπορεί να διαβαστεί· στείλτε τη φωτογραφία ως αρχείο.", { name: snippet(parsed.key) }), location));
      continue;
    }
    const mime = photoMime(result.bytes);
    const entry = entries.find((candidate) => candidate.key === parsed.key && (candidate.locale === "el" || candidate.locale === null));
    const named = entry?.text.trim() ?? "";
    const photoName = named || `${parsed.key}.${mime === "image/png" ? "png" : "jpg"}`;
    if (entry && entry.text === "") entry.text = photoName;
    photos.push({ name: photoName, bytes: result.bytes, forKey: parsed.key, location });
  }
  return { entries, photos, problems };
}

export const PDF_CODEC: QuickstartCodec = { format: FORMAT, write, read };
