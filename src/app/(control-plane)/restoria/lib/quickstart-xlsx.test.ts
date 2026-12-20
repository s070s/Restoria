import assert from "node:assert/strict";
import { test } from "node:test";
import { isoDateOfSerial, XLSX_CODEC } from "./quickstart-xlsx";
import { sheetName } from "./quickstart-ooxml";
import { expectedEntries, plainEntries, sampleLayout, samplePhotos } from "./quickstart-office-layout.testkit";
import { QUICKSTART_LIMITS, QuickstartRefusal, type ZipFileInput } from "./quickstart-types";
import { openZip, writeZip } from "./quickstart-zip";
import { parseXmlSafe } from "./quickstart-xml-safe";

/**
 * The Excel codec with the real producer and the real consumer: the full layout written and read back (Greek,
 * multi-line, characters XML escapes, `_x0041_`, text that looks like a formula, choices, repeat items, JPEG and PNG
 * pictures), what Excel itself writes (shared strings, numbers, dates, formulas), a lost key column, and the
 * refusals (macro, wrong format, too many rows).
 */

const FAR = () => ({ fileName: "template.xlsx", deadline: Date.now() + 60_000 });
const encoder = new TextEncoder();
const text = (value: string): Uint8Array => encoder.encode(value);

async function refusalCodeOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

/** A package the way Excel lays it out, from sheet XML strings. */
function excelPackage(options: {
  sheets: { name: string; xml: string; state?: string }[];
  sharedStrings?: string;
  styles?: string;
  contentTypeExtras?: string;
  extraFiles?: ZipFileInput[];
}): Uint8Array {
  const overrides = options.sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  const files: ZipFileInput[] = [
    { name: "[Content_Types].xml", data: text(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}${options.contentTypeExtras ?? ""}</Types>`) },
    { name: "xl/workbook.xml", data: text(`<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${options.sheets.map((sheet, index) => `<sheet name="${sheet.name}" sheetId="${index + 1}"${sheet.state ? ` state="${sheet.state}"` : ""} r:id="rId${index + 1}"/>`).join("")}</sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: text(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${options.sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}</Relationships>`) },
    ...options.sheets.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: text(sheet.xml) })),
  ];
  if (options.sharedStrings) files.push({ name: "xl/sharedStrings.xml", data: text(options.sharedStrings) });
  if (options.styles) files.push({ name: "xl/styles.xml", data: text(options.styles) });
  files.push(...(options.extraFiles ?? []));
  return writeZip(files);
}

const sheetOf = (rows: string): string =>
  `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;

test("the full layout survives write then read: entries, Greek, multi-line, look-alikes and both pictures", async () => {
  const photos = await samplePhotos();
  for (const labels of ["el", "en"] as const) {
    const layout = sampleLayout(photos, labels);
    const bytes = await XLSX_CODEC.write(layout);
    const result = await XLSX_CODEC.read(bytes, FAR());
    assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
    assert.deepEqual(result.problems, []);
    const byKey = new Map(result.photos.map((photo) => [photo.forKey, photo]));
    assert.deepEqual([...byKey.keys()].sort(), ["doctor.portrait", "practice.logo"]);
    assert.deepEqual(byKey.get("doctor.portrait")?.bytes, photos.jpeg.bytes);
    assert.equal(byKey.get("doctor.portrait")?.name, "portrait.jpg");
    assert.deepEqual(byKey.get("practice.logo")?.bytes, photos.png.bytes);
    assert.equal(byKey.get("practice.logo")?.name, "logo.png");
  }
});

test("the written package is what Excel expects: hidden key column, text cells, drop-downs from a hidden sheet", async () => {
  const photos = await samplePhotos();
  const bytes = await XLSX_CODEC.write(sampleLayout(photos));
  const zip = openZip(bytes, Date.now() + 60_000);
  for (const entry of zip.entries) {
    if (entry.name.endsWith(".xml") || entry.name.endsWith(".rels")) {
      assert.doesNotThrow(() => parseXmlSafe(new TextDecoder().decode(zip.read(entry.name)), { format: "xlsx", deadline: Date.now() + 60_000 }), entry.name);
    }
  }
  const workbook = new TextDecoder().decode(zip.read("xl/workbook.xml"));
  assert.match(workbook, /name="Οδηγίες"/);
  assert.match(workbook, /name="_choices"[^>]*state="hidden"/);
  const doctorSheet = new TextDecoder().decode(zip.read("xl/worksheets/sheet2.xml"));
  assert.match(doctorSheet, /<col min="1" max="1" width="26" customWidth="1" hidden="1"\/>/);
  assert.match(doctorSheet, /<dataValidation type="list"[^>]*sqref="C\d+"><formula1>'_choices'!\$A\$1:\$A\$4<\/formula1>/);
  const contactSheet = new TextDecoder().decode(zip.read("xl/worksheets/sheet3.xml"));
  assert.match(contactSheet, /<c r="C\d+" s="3" t="inlineStr"><is><t xml:space="preserve">2310 555 012</);
  assert.doesNotMatch(doctorSheet, /<v>/);
  assert.ok(zip.has("xl/media/image2-1.jpeg"));
  assert.ok(zip.has("xl/media/image2-2.png"));
  assert.equal(zip.has("xl/media/image2-3.webp"), false, "WebP is never embedded");
  assert.match(new TextDecoder().decode(zip.read("[Content_Types].xml")), /drawing\+xml/);
  const duplicates = [...workbook.matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(duplicates).size, duplicates.length);
});

test("sheet names are safe, at most 31 characters and unique", () => {
  const taken = new Set<string>();
  const first = sheetName("Φύλλο: [Ιατρός]/?*\\ με πάρα πολύ μεγάλο όνομα που δεν χωρά", taken);
  assert.ok(first.length <= 31);
  assert.doesNotMatch(first, /[[\]:*?/\\]/);
  taken.add(first);
  const second = sheetName("Φύλλο: [Ιατρός]/?*\\ με πάρα πολύ μεγάλο όνομα που δεν χωρά", taken);
  assert.notEqual(second, first);
  assert.ok(second.length <= 31);
  assert.equal(sheetName("'", new Set()), "Sheet");
  assert.equal(sheetName("ΙΑΤΡΟΣ", new Set(["ΙΑΤΡΟΣ"])), "ΙΑΤΡΟΣ (2)");
});

test("reads what Excel writes: shared strings, numbers, dates, booleans, formulas, escapes, hidden sheets", async () => {
  const bytes = excelPackage({
    sheets: [
      {
        name: "Ιατρός",
        xml: sheetOf(
          `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row>` +
            `<row r="2"><c r="A2" t="s"><v>4</v></c><c r="C2" t="s"><v>5</v></c></row>` +
            `<row r="3"><c r="A3" t="s"><v>6</v></c><c r="C3"><v>2310555012</v></c><c r="D3" s="1"><v>46023</v></c></row>` +
            `<row r="4"><c r="A4" t="s"><v>7</v></c><c r="C4" t="str"><f>"a"&amp;"b"</f><v>ab</v></c></row>` +
            `<row r="5"><c r="A5" t="s"><v>8</v></c><c r="C5" t="b"><v>1</v></c><c r="D5" t="inlineStr"><is><r><t>Μέρος </t></r><r><t>δύο</t></r></is></c></row>`,
        ),
      },
      { name: "Κρυφό", state: "hidden", xml: sheetOf(`<row r="1"><c r="A1" t="inlineStr"><is><t>doctor.name</t></is></c><c r="C1" t="inlineStr"><is><t>ΔΕΝ ΔΙΑΒΑΖΕΤΑΙ</t></is></c></row>`) },
    ],
    sharedStrings: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Κλειδί [key]</t></si><si><t>Στοιχείο [label]</t></si><si><t>Τιμή (EL) [el]</t></si><si><t>Τιμή (EN) [en]</t></si><si><t>doctor.name</t></si><si><r><t>Δρ. </t></r><r><rPr><b/></rPr><t>Μαυρίδη_x0041_</t></r><rPh sb="0" eb="1"><t>ΦΩΝΗΤΙΚΟ</t></rPh></si><si><t>contact.phone</t></si><si><t>contact.mobile</t></si><si><t>contact.whatsapp</t></si></sst>`,
    styles: `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
  });
  const result = await XLSX_CODEC.read(bytes, FAR());
  const get = (key: string, locale: "el" | "en"): string | undefined => result.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;
  assert.equal(get("doctor.name", "el"), "Δρ. ΜαυρίδηA");
  assert.equal(get("contact.phone", "el"), "2310555012");
  assert.equal(get("contact.phone", "en"), "2026-01-01");
  assert.equal(get("contact.mobile", "el"), "ab");
  assert.equal(get("contact.whatsapp", "el"), "true");
  assert.equal(get("contact.whatsapp", "en"), "Μέρος δύο");
  assert.equal(result.entries.some((entry) => entry.text === "ΔΕΝ ΔΙΑΒΑΖΕΤΑΙ"), false, "hidden sheets are skipped");
  const codes = result.problems.map((problem) => problem.code).sort();
  assert.deepEqual(codes, ["formula_value", "invalid_value"]);
  const formula = result.problems.find((problem) => problem.code === "formula_value");
  assert.deepEqual(formula?.location, { format: "xlsx", sheet: "Ιατρός", row: 4, column: "C" });
  assert.equal(result.entries.find((entry) => entry.key === "doctor.name" && entry.locale === "el")?.location.column, "C");
});

test("an Excel serial date becomes an ISO date; nonsense stays as typed", () => {
  assert.equal(isoDateOfSerial(46023), "2026-01-01");
  assert.equal(isoDateOfSerial(1), "1899-12-31");
  assert.equal(isoDateOfSerial(0), null);
  assert.equal(isoDateOfSerial(Number.NaN), null);
});

test("a deleted key column falls back to the label, with a warning", async () => {
  const bytes = excelPackage({
    sheets: [
      {
        name: "Ιατρός",
        xml: sheetOf(
          `<row r="1"><c r="A1" t="inlineStr"><is><t>Κλειδί [key]</t></is></c><c r="B1" t="inlineStr"><is><t>Στοιχείο [label]</t></is></c><c r="C1" t="inlineStr"><is><t>Τιμή (EL) [el]</t></is></c><c r="D1" t="inlineStr"><is><t>Τιμή (EN) [en]</t></is></c></row>` +
            `<row r="2"><c r="B2" t="inlineStr"><is><t>Ονοματεπώνυμο ιατρού</t></is></c><c r="C2" t="inlineStr"><is><t>Δρ. Μαυρίδη</t></is></c></row>` +
            `<row r="3"><c r="B3" t="inlineStr"><is><t>Μια γραμμή τίτλου χωρίς τιμές</t></is></c></row>`,
        ),
      },
    ],
  });
  const result = await XLSX_CODEC.read(bytes, FAR());
  assert.deepEqual(plainEntries(result.entries), [
    { key: "", locale: "el", text: "Δρ. Μαυρίδη" },
    { key: "", locale: "en", text: "" },
  ]);
  assert.equal(result.entries[0].label, "Ονοματεπώνυμο ιατρού");
  assert.deepEqual(result.problems.map((problem) => problem.code), ["label_match"]);
  assert.equal(result.problems[0].location?.row, 2);
});

test("macros are refused: vbaProject.bin, a macro-enabled content type", async () => {
  const plain = { name: "S", xml: sheetOf("") };
  const withBinary = excelPackage({ sheets: [plain], extraFiles: [{ name: "xl/vbaProject.bin", data: new Uint8Array([1, 2, 3]) }] });
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(withBinary, FAR())), "macro");
  const macroType = excelPackage({ sheets: [plain], contentTypeExtras: '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/>' });
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(macroType, FAR())), "macro");
  const macroTypeAlone = writeZip([
    { name: "[Content_Types].xml", data: text('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/></Types>') },
    { name: "xl/workbook.xml", data: text("<workbook/>") },
  ]);
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(macroTypeAlone, FAR())), "macro");
});

test("an external picture link is ignored with a warning and never fetched", async () => {
  const bytes = excelPackage({
    sheets: [{ name: "S", xml: sheetOf('<row r="1"><c r="A1" t="inlineStr"><is><t>doctor.portrait</t></is></c></row>').replace("</worksheet>", '<drawing r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></worksheet>') }],
    extraFiles: [
      { name: "xl/worksheets/_rels/sheet1.xml.rels", data: text('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>') },
      { name: "xl/drawings/drawing1.xml", data: text('<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:row>0</xdr:row></xdr:from><xdr:pic><xdr:blipFill><a:blip r:link="rId1"/></xdr:blipFill></xdr:pic></xdr:oneCellAnchor></xdr:wsDr>') },
      { name: "xl/drawings/_rels/drawing1.xml.rels", data: text('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="http://127.0.0.1:9/evil.png" TargetMode="External"/></Relationships>') },
    ],
  });
  const result = await XLSX_CODEC.read(bytes, FAR());
  assert.deepEqual(result.photos, []);
  assert.ok(result.problems.some((problem) => problem.code === "external_link"));
  assert.ok(result.problems.some((problem) => problem.code === "photo_unreadable"));
});

test("a file that is not a spreadsheet package is refused as the wrong format", async () => {
  const docx = writeZip([
    { name: "[Content_Types].xml", data: text('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
    { name: "word/document.xml", data: text("<document/>") },
  ]);
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(docx, FAR())), "wrong_format");
});

test("rows past the cap refuse; empty rows far down are ignored; the deadline is honoured", async () => {
  const content = `<row r="${QUICKSTART_LIMITS.maxRows + 1}"><c r="C${QUICKSTART_LIMITS.maxRows + 1}" t="inlineStr"><is><t>x</t></is></c></row>`;
  const tooMany = excelPackage({ sheets: [{ name: "S", xml: sheetOf(content) }] });
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(tooMany, FAR())), "too_many_rows");
  const emptyFarDown = excelPackage({ sheets: [{ name: "S", xml: sheetOf('<row r="1048576"><c r="A1048576"/></row>') }] });
  assert.deepEqual((await XLSX_CODEC.read(emptyFarDown, FAR())).entries, []);
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(tooMany, { fileName: "x.xlsx", deadline: Date.now() - 1 })), "too_slow");
});

test("a DOCTYPE in a sheet is refused", async () => {
  const bytes = excelPackage({ sheets: [{ name: "S", xml: `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]>${sheetOf("")}` }] });
  assert.equal(await refusalCodeOf(XLSX_CODEC.read(bytes, FAR())), "xml_doctype");
});

test("L1: thousands of pictures anchored on one row stop at one past the photo cap, well inside the deadline", async () => {
  const bytes = await XLSX_CODEC.write(sampleLayout(await samplePhotos()));
  const zip = openZip(bytes, Date.now() + 60_000);
  const drawing = zip.entries.map((entry) => entry.name).find((name) => /^xl\/drawings\/drawing\d+\.xml$/.test(name));
  assert.ok(drawing, "the written workbook has a drawing");
  const anchor = /<xdr:oneCellAnchor>[\s\S]*?<\/xdr:oneCellAnchor>/;
  const files: ZipFileInput[] = zip.entries.map((entry) => {
    const data = zip.read(entry.name);
    if (entry.name !== drawing) return { name: entry.name, data };
    const xml = new TextDecoder().decode(data);
    const first = anchor.exec(xml)?.[0] ?? "";
    // A different description in every copy keeps the file from compressing past the zip ratio limit.
    const copies = Array.from({ length: 20_000 }, (_, index) => first.replace(/descr="[^"]*"/, `descr="${Math.imul(index + 1, 2654435761) >>> 0}"`)).join("");
    return { name: entry.name, data: text(xml.replace(first, first + copies)) };
  });
  const started = Date.now();
  const result = await XLSX_CODEC.read(writeZip(files), { fileName: "template.xlsx", deadline: Date.now() + 60_000 });
  assert.ok(Date.now() - started < 20_000, `took ${Date.now() - started} ms`);
  assert.equal(result.photos.filter((photo) => photo.forKey === "doctor.portrait").length, QUICKSTART_LIMITS.maxPhotos + 1);
});
