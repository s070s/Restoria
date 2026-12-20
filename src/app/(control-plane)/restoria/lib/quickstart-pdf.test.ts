import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { test } from "node:test";
import { PDFDict, PDFDocument, PDFName, PDFRef, PDFStream, PDFString } from "pdf-lib";
import sharp from "sharp";
import { expectedEntries, plainEntries, sampleLayout, samplePhotos } from "./quickstart-office-layout.testkit";
import { fieldNameOf, PDF_CODEC, parseFieldName } from "./quickstart-pdf";
import { QUICKSTART_LIMITS, QuickstartRefusal, type LayoutRow, type QuickstartLayout, type QuickstartPhoto } from "./quickstart-types";

/**
 * The PDF codec with the real producer (pdf-lib + fontkit + DejaVu) and consumer, and THE OWNER GATE (plan §4.4):
 * the photo round trip. A JPEG must come back byte for byte, a PNG pixel for pixel (opaque, with alpha, gray), also
 * through a PNG predictor, and also when a viewer put the picture in the button's imported icon.
 */

const FAR = () => ({ fileName: "template.pdf", deadline: Date.now() + 60_000 });

async function refusalCodeOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

/** The decoded RGBA pixels of an image file, for pixel-identical comparisons. */
async function pixelsOf(bytes: Uint8Array): Promise<{ width: number; height: number; data: Uint8Array }> {
  const { data, info } = await sharp(Buffer.from(bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data) };
}

/** A noisy picture: a flat colour would hide errors in the pixel path. */
async function noisy(width: number, height: number, channels: 1 | 3 | 4, format: "png" | "jpeg"): Promise<QuickstartPhoto> {
  const data = new Uint8Array(width * height * channels);
  for (let index = 0; index < data.length; index++) data[index] = (index * 2654435761 + (index >> 5) * 40503) >>> 24;
  const image = sharp(Buffer.from(data), { raw: { width, height, channels } });
  const bytes = format === "png" ? await image.png().toBuffer() : await image.jpeg({ quality: 88 }).toBuffer();
  return { name: `noise.${format === "png" ? "png" : "jpg"}`, bytes: new Uint8Array(bytes), mime: format === "png" ? "image/png" : "image/jpeg" };
}

function photoRow(key: string, photo: QuickstartPhoto): LayoutRow {
  return { key, label: `Φωτογραφία ${key}`, required: false, help: "", example: "", type: "photo", values: [{ locale: null, text: photo.name, multiline: false }], photo };
}

function layoutWithPhotos(photos: Record<string, QuickstartPhoto>): QuickstartLayout {
  const [first] = Object.values(photos);
  const base = sampleLayout({ jpeg: first, png: first, webp: first });
  return {
    ...base,
    groups: [{ id: "gallery", title: "Φωτογραφίες", sections: [{ level: 1, id: "gallery", title: "", rows: Object.entries(photos).map(([key, photo]) => photoRow(`gallery.${key.length}.photo`, photo)) }] }],
  };
}

test("field names: key with underscores, locale suffix, header keys, and the way back", () => {
  assert.equal(fieldNameOf("doctor.name", "el"), "qs_doctor_name@el");
  assert.equal(fieldNameOf("services.12.name", "en"), "qs_services_12_name@en");
  assert.equal(fieldNameOf("_kind", null), "qs__kind");
  assert.deepEqual(parseFieldName("qs_services_12_name@en"), { key: "services.12.name", locale: "en" });
  assert.deepEqual(parseFieldName("qs__templateVersion"), { key: "_templateVersion", locale: null });
  assert.deepEqual(parseFieldName("qs_doctor_name"), { key: "doctor.name", locale: null });
  assert.equal(parseFieldName("other_field"), null);
  assert.equal(parseFieldName("qs_"), null);
  assert.deepEqual(parseFieldName("qsimg_gallery_1_photo", "qsimg_"), { key: "gallery.1.photo", locale: null });
});

test("the full layout survives write then read: Greek, multi-line, choices, header and every repeat", async () => {
  const photos = await samplePhotos();
  for (const labels of ["el", "en"] as const) {
    const layout = sampleLayout(photos, labels);
    const result = await PDF_CODEC.read(await PDF_CODEC.write(layout), FAR());
    // Rows with one value give no English entry in a PDF (no English field exists for them).
    const expected = expectedEntries(layout).filter((entry) => {
      if (entry.locale !== "en") return true;
      const row = layout.groups.flatMap((group) => group.sections).flatMap((section) => section.rows).find((candidate) => candidate.key === entry.key);
      return row?.values.some((value) => value.locale === "en") ?? false;
    });
    const got = plainEntries(result.entries).filter((entry) => !entry.key.startsWith("_") || entry.locale === null);
    assert.deepEqual(
      got.map((entry) => `${entry.key}/${entry.locale}/${entry.text}`).sort(),
      expected.map((entry) => `${entry.key}/${entry.locale}/${entry.text}`).sort(),
    );
    assert.deepEqual(result.problems, []);
  }
});

test("THE GATE: a JPEG comes back byte for byte, PNGs (alpha, opaque, gray) pixel for pixel", async () => {
  const jpeg = await noisy(120, 90, 3, "jpeg");
  const pngAlpha = await noisy(64, 48, 4, "png");
  const pngOpaque = await noisy(50, 50, 3, "png");
  const pngGray = await noisy(40, 30, 1, "png");
  const layout = layoutWithPhotos({ a: jpeg, bb: pngAlpha, ccc: pngOpaque, dddd: pngGray });
  const result = await PDF_CODEC.read(await PDF_CODEC.write(layout), FAR());
  assert.deepEqual(result.problems, []);
  assert.equal(result.photos.length, 4);
  const byKey = new Map(result.photos.map((photo) => [photo.forKey, photo]));
  assert.deepEqual(byKey.get("gallery.1.photo")?.bytes, jpeg.bytes, "JPEG byte-identical");
  for (const [key, original] of [["gallery.2.photo", pngAlpha], ["gallery.3.photo", pngOpaque], ["gallery.4.photo", pngGray]] as const) {
    const back = byKey.get(key);
    assert.ok(back, key);
    assert.equal(back.name, original.name);
    const expectedPixels = await pixelsOf(original.bytes);
    const gotPixels = await pixelsOf(back.bytes);
    assert.equal(gotPixels.width, expectedPixels.width);
    assert.equal(gotPixels.height, expectedPixels.height);
    assert.deepEqual(gotPixels.data, expectedPixels.data, `${key} pixel-identical`);
  }
});

test("the gate with the sample photos, and an empty file-name cell takes the key as the photo name", async () => {
  const photos = await samplePhotos();
  const result = await PDF_CODEC.read(await PDF_CODEC.write(sampleLayout(photos)), FAR());
  const byKey = new Map(result.photos.map((photo) => [photo.forKey, photo]));
  assert.deepEqual([...byKey.keys()].sort(), ["doctor.portrait", "practice.logo"], "WebP is not embedded");
  assert.deepEqual(byKey.get("doctor.portrait")?.bytes, photos.jpeg.bytes);
  assert.deepEqual((await pixelsOf(byKey.get("practice.logo")?.bytes ?? new Uint8Array())).data, (await pixelsOf(photos.png.bytes)).data);

  const nameless: QuickstartPhoto = { ...photos.jpeg, name: "" };
  const layout = layoutWithPhotos({ a: nameless, bb: photos.png });
  const unnamed = await PDF_CODEC.read(await PDF_CODEC.write(layout), FAR());
  const first = unnamed.photos.find((photo) => photo.forKey === "gallery.1.photo");
  assert.equal(first?.name, "gallery.1.photo.jpg");
  assert.equal(unnamed.entries.find((entry) => entry.key === "gallery.1.photo")?.text, "gallery.1.photo.jpg");
});

/** The widget of a photo button and the reference of the image its appearance draws. */
function imageOfButton(document: PDFDocument, fieldName: string): { widget: PDFDict; imageRef: PDFRef } {
  const button = document.getForm().getFields().find((field) => field.getName() === fieldName);
  assert.ok(button, fieldName);
  const widget = button.acroField.getWidgets()[0].dict;
  const normal = widget.lookup(PDFName.of("AP"), PDFDict).lookup(PDFName.of("N"), PDFStream);
  const xobjects = normal.dict.lookup(PDFName.of("Resources"), PDFDict).lookup(PDFName.of("XObject"), PDFDict);
  return { widget, imageRef: xobjects.entries()[0][1] as PDFRef };
}

/** Rewrites a button so its picture sits in an imported icon (`/MK /I`, a form XObject), as Acrobat does. */
async function withImportedIcon(bytes: Uint8Array): Promise<Uint8Array> {
  const document = await PDFDocument.load(bytes);
  const { widget, imageRef } = imageOfButton(document, "qsimg_doctor_portrait");
  const icon = document.context.stream("", {
    Type: "XObject",
    Subtype: "Form",
    BBox: [0, 0, 100, 100],
    Resources: { XObject: { FRM: document.context.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100], Resources: { XObject: { Im0: imageRef } } }) } },
  });
  widget.set(PDFName.of("MK"), document.context.obj({ I: document.context.register(icon) }));
  widget.delete(PDFName.of("AP"));
  return document.save();
}

test("the gate when a viewer imported the picture into the button's icon (nested forms)", async () => {
  const photos = await samplePhotos();
  const moved = await withImportedIcon(await PDF_CODEC.write(sampleLayout(photos)));
  const result = await PDF_CODEC.read(moved, FAR());
  assert.deepEqual(result.photos.find((photo) => photo.forKey === "doctor.portrait")?.bytes, photos.jpeg.bytes);
});

test("PNG predictors (sub, up, average, paeth) are undone exactly", async () => {
  const width = 5;
  const height = 4;
  const samples = Uint8Array.from({ length: width * height * 3 }, (_, index) => (index * 97 + 13) % 256);
  const bytesPerPixel = 3;
  const stride = width * bytesPerPixel;
  const filtered: number[] = [];
  const filterOfRow = [1, 2, 3, 4];
  for (let row = 0; row < height; row++) {
    filtered.push(filterOfRow[row]);
    for (let index = 0; index < stride; index++) {
      const value = samples[row * stride + index];
      const left = index >= bytesPerPixel ? samples[row * stride + index - bytesPerPixel] : 0;
      const up = row > 0 ? samples[(row - 1) * stride + index] : 0;
      const upLeft = row > 0 && index >= bytesPerPixel ? samples[(row - 1) * stride + index - bytesPerPixel] : 0;
      let predicted = 0;
      if (filterOfRow[row] === 1) predicted = left;
      if (filterOfRow[row] === 2) predicted = up;
      if (filterOfRow[row] === 3) predicted = (left + up) >> 1;
      if (filterOfRow[row] === 4) {
        const estimate = left + up - upLeft;
        const dl = Math.abs(estimate - left);
        const du = Math.abs(estimate - up);
        const dul = Math.abs(estimate - upLeft);
        predicted = dl <= du && dl <= dul ? left : du <= dul ? up : upLeft;
      }
      filtered.push((value - predicted) & 0xff);
    }
  }
  const photos = await samplePhotos();
  const document = await PDFDocument.load(await PDF_CODEC.write(sampleLayout({ ...photos, png: { ...photos.png } })));
  const { imageRef } = imageOfButton(document, "qsimg_practice_logo");
  const replacement = document.context.stream(deflateSync(Uint8Array.from(filtered)), {
    Type: "XObject", Subtype: "Image", Width: width, Height: height, ColorSpace: "DeviceRGB", BitsPerComponent: 8, Filter: "FlateDecode",
    DecodeParms: { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: width },
  });
  document.context.assign(imageRef, replacement);
  const result = await PDF_CODEC.read(await document.save(), FAR());
  const back = result.photos.find((photo) => photo.forKey === "practice.logo");
  assert.ok(back);
  const got = await sharp(Buffer.from(back.bytes)).raw().toBuffer({ resolveWithObject: true });
  assert.equal(got.info.channels, 3);
  assert.deepEqual(new Uint8Array(got.data), samples);
});

test("an image the reader cannot decode is a warning, never a refusal", async () => {
  const photos = await samplePhotos();
  const document = await PDFDocument.load(await PDF_CODEC.write(sampleLayout(photos)));
  const { imageRef } = imageOfButton(document, "qsimg_practice_logo");
  document.context.assign(imageRef, document.context.stream(new Uint8Array(32), { Type: "XObject", Subtype: "Image", Width: 4, Height: 2, ColorSpace: "DeviceCMYK", BitsPerComponent: 8, Filter: "LZWDecode" }));
  const result = await PDF_CODEC.read(await document.save(), FAR());
  assert.ok(result.problems.some((problem) => problem.code === "photo_unreadable" && problem.location?.path === "qsimg_practice_logo"));
  assert.deepEqual(result.photos.map((photo) => photo.forKey), ["doctor.portrait"]);
});

test("a pixel bomb image (width x height over the cap) is not decoded", async () => {
  const photos = await samplePhotos();
  const document = await PDFDocument.load(await PDF_CODEC.write(sampleLayout(photos)));
  const { imageRef } = imageOfButton(document, "qsimg_practice_logo");
  document.context.assign(imageRef, document.context.stream(deflateSync(new Uint8Array(1_000_000)), { Type: "XObject", Subtype: "Image", Width: 100_000, Height: 100_000, ColorSpace: "DeviceRGB", BitsPerComponent: 8, Filter: "FlateDecode" }));
  const result = await PDF_CODEC.read(await document.save(), FAR());
  assert.ok(result.problems.some((problem) => problem.code === "photo_unreadable"));
});

test("the file is built as designed: the whole font embedded, hidden header fields, only our script, several pages", async () => {
  const photos = await samplePhotos();
  const base = sampleLayout(photos);
  const many: QuickstartLayout = {
    ...base,
    groups: [
      ...base.groups,
      { id: "faq", title: "Συχνές ερωτήσεις", sections: [{ level: 1, id: "faq", title: "", rows: Array.from({ length: 60 }, (_, index): LayoutRow => ({ key: `faq.${index + 1}.question`, label: `Ερώτηση ${index + 1}`, required: false, help: "Μια πολύ μεγάλη βοηθητική πρόταση ".repeat(8), example: "Παράδειγμα", type: "text", values: [{ locale: "el", text: `Κείμενο ${index}`, multiline: false }, { locale: "en", text: "", multiline: false }] })) }] },
    ],
  };
  const bytes = await PDF_CODEC.write(many);
  assert.ok(bytes.length > 300_000, "a full (not subset) DejaVu is embedded");
  const document = await PDFDocument.load(bytes);
  assert.ok(document.getPageCount() > 2, `pages: ${document.getPageCount()}`);
  const scripts = new Set<string>();
  for (const field of document.getForm().getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const action = widget.dict.lookup(PDFName.of("A"));
      if (action instanceof PDFDict) scripts.add(String(action.lookup(PDFName.of("JS"), PDFString).decodeText()));
      if (field.getName().startsWith("qs__")) assert.equal(widget.hasFlag(2), true, `${field.getName()} hidden`);
    }
  }
  assert.deepEqual([...scripts], ["event.target.buttonImportIcon();"]);
  const result = await PDF_CODEC.read(bytes, FAR());
  assert.equal(result.entries.filter((entry) => entry.key.startsWith("faq.")).length, 120);
  assert.equal(result.entries.find((entry) => entry.key === "faq.60.question" && entry.locale === "el")?.text, "Κείμενο 59");
  assert.equal((result.entries.find((entry) => entry.key === "faq.60.question")?.location.page ?? 0) > 1, true, "locations carry the page");
  const keyOfForeignField = new Set(result.entries.map((entry) => entry.key));
  assert.equal(keyOfForeignField.has("_kind"), true);
});

test("what a person types survives: Greek with accents, a changed choice, an emptied field", async () => {
  const photos = await samplePhotos();
  const document = await PDFDocument.load(await PDF_CODEC.write(sampleLayout(photos)));
  const form = document.getForm();
  form.getTextField("qs_doctor_name@el").setText("Ευαγγελία-Μαρία Παπαδοπούλου ΩΏ ύ ΐ");
  form.getDropdown("qs_doctor_specialty@el").select("Καρδιολόγος");
  form.getTextField("qs_doctor_bio@en").setText("");
  // A viewer redraws the appearance itself; the reader only needs the values.
  const result = await PDF_CODEC.read(await document.save({ updateFieldAppearances: false }), FAR());
  const get = (key: string, locale: "el" | "en" | null): string | undefined => result.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;
  assert.equal(get("doctor.name", "el"), "Ευαγγελία-Μαρία Παπαδοπούλου ΩΏ ύ ΐ");
  assert.equal(get("doctor.specialty", "el"), "Καρδιολόγος");
  assert.equal(get("doctor.bio", "en"), "");
});

test("flattened or printed PDFs (no form, no field of ours) are refused as flattened", async () => {
  const plain = await PDFDocument.create();
  plain.addPage();
  assert.equal(await refusalCodeOf(PDF_CODEC.read(await plain.save(), FAR())), "flattened");

  const foreign = await PDFDocument.create();
  foreign.getForm().createTextField("somebody_elses_field").addToPage(foreign.addPage(), { x: 10, y: 10, width: 50, height: 20 });
  assert.equal(await refusalCodeOf(PDF_CODEC.read(await foreign.save(), FAR())), "flattened");

  const photos = await samplePhotos();
  const flattened = await PDFDocument.load(await PDF_CODEC.write(sampleLayout(photos)));
  flattened.getForm().flatten();
  assert.equal(await refusalCodeOf(PDF_CODEC.read(await flattened.save(), FAR())), "flattened");
});

test("an encrypted PDF is refused as encrypted", async () => {
  const text = [
    "%PDF-1.4",
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>endobj",
    "4 0 obj<</Filter/Standard/V 1/R 2/O(aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)/U(bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb)/P -4>>endobj",
    "xref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \n0000000166 00000 n ",
    "trailer<</Size 5/Root 1 0 R/Encrypt 4 0 R/ID[<00112233445566778899aabbccddeeff><00112233445566778899aabbccddeeff>]>>",
    "startxref\n300\n%%EOF",
  ].join("\n");
  assert.equal(await refusalCodeOf(PDF_CODEC.read(new TextEncoder().encode(text), FAR())), "encrypted");
});

test("garbage is bad syntax; page and field caps and the deadline refuse", async () => {
  assert.equal(await refusalCodeOf(PDF_CODEC.read(new TextEncoder().encode("this is not a pdf at all"), FAR())), "bad_syntax");

  const manyPages = await PDFDocument.create();
  for (let page = 0; page <= QUICKSTART_LIMITS.maxPdfPages; page++) manyPages.addPage([10, 10]);
  assert.equal(await refusalCodeOf(PDF_CODEC.read(await manyPages.save(), FAR())), "too_large");

  // 10 001 fields, written as raw PDF text (pdf-lib's own field creation is quadratic and takes minutes).
  const count = QUICKSTART_LIMITS.maxPdfFields + 1;
  const fieldList = Array.from({ length: count }, (_, index) => `${index + 4} 0 R`).join(" ");
  const objects = [
    `1 0 obj<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[${fieldList}]>>>>endobj`,
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>endobj",
    ...Array.from({ length: count }, (_, index) => `${index + 4} 0 obj<</FT/Tx/T(qs_f${index}@el)/V()>>endobj`),
  ];
  const raw = ["%PDF-1.4", ...objects, `trailer<</Size ${count + 4}/Root 1 0 R>>`, "startxref\n0\n%%EOF"].join("\n");
  assert.equal(await refusalCodeOf(PDF_CODEC.read(new TextEncoder().encode(raw), FAR())), "too_large");

  const photos = await samplePhotos();
  const bytes = await PDF_CODEC.write(sampleLayout(photos));
  assert.equal(await refusalCodeOf(PDF_CODEC.read(bytes, { fileName: "a.pdf", deadline: Date.now() - 1 })), "too_slow");
});

// ---- hostile files: each must be refused (or skipped) cleanly well inside the deadline, with a LIVE deadline ----

const LIVE = () => ({ fileName: "template.pdf", deadline: Date.now() + 60_000 });
const WELL_INSIDE = 20_000;

/** A PDF written as text (no cross-reference table: pdf-lib rebuilds it by scanning), object 1 being the catalogue. */
function rawPdf(objects: string[]): Uint8Array {
  return new TextEncoder().encode(["%PDF-1.4", ...objects, `trailer<</Size ${objects.length + 2}/Root 1 0 R>>`, "startxref\n0\n%%EOF"].join("\n"));
}

/** A chain of `length` nodes where every node lists the next one twice: 2^length paths, `length` distinct nodes. */
function doubledChain(first: number, length: number, node: (number: number, next: string) => string, last: (number: number) => string): string[] {
  return Array.from({ length }, (_, index) => {
    const number = first + index;
    return index === length - 1 ? last(number) : node(number, `${number + 1} 0 R ${number + 1} 0 R`);
  });
}

test("H1: a push-button whose form XObject lists itself 40 times is searched once, not 40^4 times", async () => {
  const photos = await samplePhotos();
  const document = await PDFDocument.load(await PDF_CODEC.write(sampleLayout(photos)));
  const { widget } = imageOfButton(document, "qsimg_doctor_portrait");
  const form = document.context.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100] });
  const formRef = document.context.register(form);
  const listing = Object.fromEntries(Array.from({ length: 40 }, (_, index) => [`X${index}`, formRef]));
  form.dict.set(PDFName.of("Resources"), document.context.obj({ XObject: listing }));
  widget.set(PDFName.of("AP"), document.context.obj({ N: document.context.register(document.context.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100], Resources: { XObject: listing } })) }));
  const bytes = await document.save();
  const started = Date.now();
  const result = await PDF_CODEC.read(bytes, LIVE());
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
  assert.equal(result.photos.some((photo) => photo.forKey === "doctor.portrait"), false, "no image is there");
  assert.ok(result.photos.some((photo) => photo.forKey === "practice.logo"), "the other buttons still give their photos");
});

test("H1: a form tree wider than the node budget stops looking instead of walking on", async () => {
  const photos = await samplePhotos();
  const document = await PDFDocument.load(await PDF_CODEC.write(sampleLayout(photos)));
  const { widget, imageRef } = imageOfButton(document, "qsimg_doctor_portrait");
  // 300 distinct empty forms first, the real picture last: past the budget of 256 the search gives up.
  const empty = Object.fromEntries(Array.from({ length: 300 }, (_, index) => [`F${index}`, document.context.register(document.context.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 1, 1] }))]));
  widget.set(PDFName.of("AP"), document.context.obj({ N: document.context.register(document.context.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 1, 1], Resources: { XObject: { ...empty, Last: imageRef } } })) }));
  const result = await PDF_CODEC.read(await document.save(), LIVE());
  assert.equal(result.photos.some((photo) => photo.forKey === "doctor.portrait"), false);
});

test("H2: a page tree whose nodes each list the next twice is refused as bad syntax", async () => {
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[]>>>>endobj",
    ...doubledChain(2, 40, (number, next) => `${number} 0 obj<</Type/Pages/Kids[${next}]/Count 1>>endobj`, (number) => `${number} 0 obj<</Type/Page/MediaBox[0 0 10 10]>>endobj`),
  ];
  const started = Date.now();
  assert.equal(await refusalCodeOf(PDF_CODEC.read(rawPdf(objects), LIVE())), "bad_syntax");
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
});

test("H2: a field tree whose nodes each list the next twice is refused as bad syntax", async () => {
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[4 0 R]>>>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj",
    ...doubledChain(4, 40, (number, next) => `${number} 0 obj<</FT/Tx/T(qs_a${number})/Kids[${next}]>>endobj`, (number) => `${number} 0 obj<</FT/Tx/T(qs_a${number})/V()>>endobj`),
  ];
  const started = Date.now();
  assert.equal(await refusalCodeOf(PDF_CODEC.read(rawPdf(objects), LIVE())), "bad_syntax");
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
});

test("H2: a /Parent loop between fields is refused as bad syntax, not a stack overflow", async () => {
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[4 0 R]>>>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj",
    "4 0 obj<</FT/Tx/T(qs_a@el)/Parent 5 0 R/V()>>endobj",
    "5 0 obj<</T(b)/Parent 4 0 R>>endobj",
  ];
  assert.equal(await refusalCodeOf(PDF_CODEC.read(rawPdf(objects), LIVE())), "bad_syntax");
});

test("H2: a page count past the cap still refuses as too large through the new walk", async () => {
  const pages = Array.from({ length: QUICKSTART_LIMITS.maxPdfPages + 1 }, (_, index) => `${index + 3} 0 R`).join(" ");
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    `2 0 obj<</Type/Pages/Kids[${pages}]/Count ${QUICKSTART_LIMITS.maxPdfPages + 1}>>endobj`,
    ...Array.from({ length: QUICKSTART_LIMITS.maxPdfPages + 1 }, (_, index) => `${index + 3} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj`),
  ];
  assert.equal(await refusalCodeOf(PDF_CODEC.read(rawPdf(objects), LIVE())), "too_large");
});

/** An object stream whose deflate data is `deflated`; its type name can be changed (`XRef`, or written with an escape). */
function bombStream(number: number, deflated: Buffer, typeName = "ObjStm"): Buffer {
  const head = `${number} 0 obj<</Type/${typeName}/N 1/First 0/Filter/FlateDecode/Length ${deflated.length}>>\nstream\n`;
  return Buffer.concat([Buffer.from(head, "latin1"), deflated, Buffer.from("\nendstream\nendobj\n", "latin1")]);
}

function pdfWithStreams(streams: Buffer[]): Uint8Array {
  const text = (value: string) => Buffer.from(value, "latin1");
  return new Uint8Array(
    Buffer.concat([
      text("%PDF-1.5\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj\n"),
      ...streams,
      text("trailer<</Size 100/Root 1 0 R>>\nstartxref\n0\n%%EOF"),
    ]),
  );
}

test("M1: twenty object streams that inflate to 100 MiB each are refused as too large, fast", async () => {
  const deflated = deflateSync(Buffer.alloc(100 * 1024 * 1024, 0x20), { level: 1 });
  const bytes = pdfWithStreams(Array.from({ length: 20 }, (_, index) => bombStream(10 + index, deflated)));
  const started = Date.now();
  assert.equal(await refusalCodeOf(PDF_CODEC.read(bytes, LIVE())), "too_large");
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
});

test("M1: the same bomb with the type name written with a #xx escape, or as a cross-reference stream, is refused too", async () => {
  const deflated = deflateSync(Buffer.alloc(100 * 1024 * 1024, 0x20), { level: 1 });
  assert.equal(await refusalCodeOf(PDF_CODEC.read(pdfWithStreams([bombStream(10, deflated, "Obj#53tm")]), LIVE())), "too_large");
  assert.equal(await refusalCodeOf(PDF_CODEC.read(pdfWithStreams([bombStream(10, deflated, "XRef")]), LIVE())), "too_large");
});

/** An object stream with a hand-written dictionary (everything between `<<` and `>>`) and raw data. */
function streamObject(number: number, dictionary: string, data: Buffer): Buffer {
  const head = `${number} 0 obj<<${dictionary}/Length ${data.length}>>\nstream\n`;
  return Buffer.concat([Buffer.from(head, "latin1"), data, Buffer.from("\nendstream\nendobj\n", "latin1")]);
}

/** 20 MiB of spaces deflated (about 20 KB): past the cap of one stream, so any decoder that reaches it is refused. */
const OVER_STREAM_CAP = 20 * 1024 * 1024;
const bombData = (): Buffer => deflateSync(Buffer.alloc(OVER_STREAM_CAP, 0x20), { level: 1 });

/** Twenty copies of a bomb, each built by `variant`, in one PDF; the reader must refuse it long before the deadline. */
async function refusalOfBombs(variant: (number: number) => Buffer, extraObjects = ""): Promise<string> {
  const streams = Array.from({ length: 20 }, (_, index) => variant(10 + index));
  const bytes = pdfWithStreams(extraObjects ? [Buffer.from(extraObjects, "latin1"), ...streams] : streams);
  const started = Date.now();
  const code = await refusalCodeOf(PDF_CODEC.read(bytes, LIVE()));
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
  return code;
}

const OBJECT_STREAM = "/Type/ObjStm/N 1/First 0";

test("N1: /Filter[/FlateDecode/FlateDecode] is inflated layer by layer and refused as too large", async () => {
  const twice = deflateSync(bombData(), { level: 1 });
  assert.equal(await refusalOfBombs((number) => streamObject(number, `${OBJECT_STREAM}/Filter[/FlateDecode/FlateDecode]`, twice)), "too_large");
});

test("N1: a zlib header Node refuses (window size) is bad syntax, not a free pass for pdf-lib's inflater", async () => {
  const data = bombData();
  data[0] = 0x88;
  data[1] = 0x1c;
  assert.equal(await refusalOfBombs((number) => streamObject(number, `${OBJECT_STREAM}/Filter/FlateDecode`, data)), "bad_syntax");
});

test("N1: a comment inside the dictionary between /Type and /ObjStm does not hide the stream", async () => {
  assert.equal(await refusalOfBombs((number) => streamObject(number, `/Type%c\n/ObjStm/N 1/First 0/Filter/FlateDecode`, bombData())), "too_large");
});

test("N1: a string holding the word stream inside the dictionary does not hide the stream", async () => {
  assert.equal(await refusalOfBombs((number) => streamObject(number, `/Type/ObjStm/X(stream)/N 1/First 0/Filter/FlateDecode`, bombData())), "too_large");
});

test("N1: a dictionary longer than 64 KiB before the stream keyword does not hide the stream", async () => {
  const padding = `/Pad(${"p".repeat(70_000)})`;
  assert.equal(await refusalOfBombs((number) => streamObject(number, `${OBJECT_STREAM}${padding}/Filter/FlateDecode`, bombData())), "too_large");
});

test("N1: /Type given as a reference to the name /ObjStm is resolved as pdf-lib resolves it", async () => {
  assert.equal(await refusalOfBombs((number) => streamObject(number, `/Type 5 0 R/N 1/First 0/Filter/FlateDecode`, bombData()), "5 0 obj/ObjStm endobj\n"), "too_large");
});

test("N1: /Filter given as a reference to an array is resolved as well", async () => {
  const twice = deflateSync(bombData(), { level: 1 });
  const extra = "6 0 obj[/FlateDecode/FlateDecode]endobj\n";
  assert.equal(await refusalOfBombs((number) => streamObject(number, `${OBJECT_STREAM}/Filter 6 0 R`, twice), extra), "too_large");
});

test("N1: /LZWDecode and /RunLengthDecode object streams are refused as too large without being decoded", async () => {
  const data = Buffer.from([0x80, 0x00, 0x0b, 0x60, 0x50, 0x22, 0x0c, 0x0c, 0x85, 0x01]);
  assert.equal(await refusalOfBombs((number) => streamObject(number, `${OBJECT_STREAM}/Filter/LZWDecode`, data)), "too_large");
  assert.equal(await refusalOfBombs((number) => streamObject(number, `/Type/XRef/Size 1/W[1 1 1]/Filter/RunLengthDecode`, data)), "too_large");
});

test("N1: two reads at once, one hostile and one valid: the valid one succeeds and the hostile one is refused", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const valid = await PDF_CODEC.write(layout);
  const hostile = pdfWithStreams(Array.from({ length: 20 }, (_, index) => streamObject(10 + index, `${OBJECT_STREAM}/Filter/FlateDecode`, bombData())));
  const [validResult, hostileResult] = await Promise.allSettled([PDF_CODEC.read(valid, LIVE()), PDF_CODEC.read(hostile, LIVE())]);
  assert.equal(validResult.status, "fulfilled");
  const validEntries = (validResult as PromiseFulfilledResult<Awaited<ReturnType<typeof PDF_CODEC.read>>>).value.entries;
  assert.ok(validEntries.length > 0 && validEntries.every((entry) => entry.text !== undefined), "the valid file gives its entries");
  assert.equal(plainEntries(validEntries).some((entry) => entry.key === "doctor.name"), true);
  assert.equal(hostileResult.status, "rejected");
  const reason = (hostileResult as PromiseRejectedResult).reason;
  assert.ok(reason instanceof QuickstartRefusal && reason.problems[0].code === "too_large");
});

test("M1: many object streams that are each small but add up past the inflated total are refused as too large", async () => {
  const deflated = deflateSync(Buffer.alloc(15 * 1024 * 1024, 0x20), { level: 1 });
  const count = Math.ceil(QUICKSTART_LIMITS.maxInflatedBytes / (15 * 1024 * 1024)) + 1;
  const bytes = pdfWithStreams(Array.from({ length: count }, (_, index) => bombStream(10 + index, deflated)));
  assert.equal(await refusalCodeOf(PDF_CODEC.read(bytes, LIVE())), "too_large");
});
