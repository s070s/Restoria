import assert from "node:assert/strict";
import { test } from "node:test";
import { inlineText, MAXIMUM_DOCUMENT_TEXT, odfCellText, odfText } from "./quickstart-odf";
import type { ElementNode } from "./quickstart-ooxml";
import { ODS_CODEC } from "./quickstart-ods";
import { ODT_CODEC } from "./quickstart-odt";
import { expectedEntries, plainEntries, sampleLayout, samplePhotos } from "./quickstart-office-layout.testkit";
import { QUICKSTART_LIMITS, QuickstartRefusal, type QuickstartCodec, type ZipFileInput } from "./quickstart-types";
import { parseXmlSafe } from "./quickstart-xml-safe";
import { openZip, writeZip } from "./quickstart-zip";

/**
 * The two OpenDocument codecs with the real producer and consumer: the full layout (Greek, multi-line, escapes,
 * choices, repeat items) written and read back, `mimetype` first and stored, bookmarks, bookmarks stripped, tracked
 * changes, ODS repeat caps with no allocation, formulas, and the refusals (macros, scripts, wrong type, DOCTYPE).
 */

const FAR = () => ({ fileName: "template.odf", deadline: Date.now() + 60_000 });
const decoder = new TextDecoder();
const encoder = new TextEncoder();

async function refusalCodeOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

/** The refusal's first problem, whole (its place included). */
async function refusalOf(action: Promise<unknown>): Promise<QuickstartRefusal["problems"][number]> {
  try {
    await action;
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0];
  }
  assert.fail("expected a refusal");
}

function editPart(bytes: Uint8Array, part: string, change: (text: string) => string): Uint8Array {
  const zip = openZip(bytes, Date.now() + 60_000);
  const files: ZipFileInput[] = zip.entries.map((entry) => ({
    name: entry.name,
    data: entry.name === part ? encoder.encode(change(decoder.decode(zip.read(entry.name)))) : zip.read(entry.name),
    store: entry.method === 0,
  }));
  return writeZip(files);
}

const CODECS: [string, QuickstartCodec][] = [["odt", ODT_CODEC], ["ods", ODS_CODEC]];

for (const [label, codec] of CODECS) {
  test(`${label}: the full layout survives write then read, in both label languages`, async () => {
    const photos = await samplePhotos();
    for (const labels of ["el", "en"] as const) {
      const layout = sampleLayout(photos, labels);
      const result = await codec.read(await codec.write(layout), FAR());
      assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
      assert.deepEqual(result.problems, []);
      assert.deepEqual(result.photos, [], "ODF formats do not embed photos");
    }
  });

  test(`${label}: mimetype is the first entry and stored; every XML part is well formed`, async () => {
    const bytes = await codec.write(sampleLayout(await samplePhotos()));
    const zip = openZip(bytes, Date.now() + 60_000);
    assert.equal(zip.entries[0].name, "mimetype");
    assert.equal(zip.entries[0].method, 0);
    assert.equal(decoder.decode(bytes.subarray(30, 38)), "mimetype");
    assert.equal(decoder.decode(zip.read("mimetype")), label === "odt" ? "application/vnd.oasis.opendocument.text" : "application/vnd.oasis.opendocument.spreadsheet");
    for (const entry of zip.entries) {
      if (/\.xml$/.test(entry.name)) assert.doesNotThrow(() => parseXmlSafe(decoder.decode(zip.read(entry.name)), { format: "odt", deadline: Date.now() + 60_000 }), entry.name);
    }
  });

  test(`${label}: a macro Basic or Scripts folder, a script listener and a DOCTYPE are refused`, async () => {
    const bytes = await codec.write(sampleLayout(await samplePhotos()));
    const zip = openZip(bytes, Date.now() + 60_000);
    const files: ZipFileInput[] = zip.entries.map((entry) => ({ name: entry.name, data: zip.read(entry.name), store: entry.method === 0 }));
    for (const folder of ["Basic/Standard/Module1.xml", "Scripts/python/x.py"]) {
      assert.equal(await refusalCodeOf(codec.read(writeZip([...files, { name: folder, data: encoder.encode("Sub X") }]), FAR())), "macro", folder);
    }
    const listener = editPart(bytes, "content.xml", (xml) => xml.replace("<office:body>", '<office:body><office:scripts><script:event-listener xmlns:script="urn:oasis:names:tc:opendocument:xmlns:script:1.0" script:language="ooo:script"/></office:scripts>'));
    assert.equal(await refusalCodeOf(codec.read(listener, FAR())), "macro");
    const doctype = editPart(bytes, "content.xml", (xml) => xml.replace("<office:document-content", '<!DOCTYPE d [<!ENTITY e "x">]><office:document-content'));
    assert.equal(await refusalCodeOf(codec.read(doctype, FAR())), "xml_doctype");
  });

  test(`${label}: a file of the other kind, or no mimetype, is the wrong format; a passed deadline is too slow`, async () => {
    const other = label === "odt" ? ODS_CODEC : ODT_CODEC;
    const photos = await samplePhotos();
    assert.equal(await refusalCodeOf(codec.read(await other.write(sampleLayout(photos)), FAR())), "wrong_format");
    const noMimetype = writeZip([{ name: "content.xml", data: encoder.encode("<x/>") }]);
    assert.equal(await refusalCodeOf(codec.read(noMimetype, FAR())), "wrong_format");
    assert.equal(await refusalCodeOf(codec.read(await codec.write(sampleLayout(photos)), { fileName: "a", deadline: Date.now() - 1 })), "too_slow");
  });
}

test("odt: bookmarks stripped, the key cell still gives every value; a wrong key cell loses to its bookmark", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const bytes = await ODT_CODEC.write(layout);
  const stripped = editPart(bytes, "content.xml", (xml) => xml.replace(/<text:bookmark-(start|end) [^>]*\/>/g, ""));
  assert.deepEqual(plainEntries((await ODT_CODEC.read(stripped, FAR())).entries), expectedEntries(layout));
  const wrongKey = editPart(bytes, "content.xml", (xml) => xml.replace(">doctor.name<", ">doctor.nmae<"));
  assert.deepEqual(plainEntries((await ODT_CODEC.read(wrongKey, FAR())).entries), expectedEntries(layout));
  const labelOnly = editPart(bytes, "content.xml", (xml) => xml.replace(/<text:bookmark-(start|end) [^>]*\/>/g, "").replace(">doctor.name<", "><"));
  const result = await ODT_CODEC.read(labelOnly, FAR());
  assert.deepEqual(result.entries.filter((entry) => entry.key === "").map((entry) => entry.text), ["Δρ. Θεοδώρα Μαυρίδη", "Dr Theodora Mavridi"]);
  assert.deepEqual(result.problems.map((problem) => problem.code), ["label_match"]);
});

test("odt: tracked changes are not read, spaces and tabs come out as written", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const bytes = await ODT_CODEC.write(layout);
  const edited = editPart(bytes, "content.xml", (xml) =>
    xml
      .replace("<office:text>", '<office:text><text:tracked-changes><text:changed-region><text:deletion><text:p>ΔΙΕΓΡΑΜΜΕΝΟ</text:p></text:deletion></text:changed-region></text:tracked-changes>')
      .replace(/(<text:bookmark-start text:name="qs:doctor\.name@el"\/>).*?(<text:bookmark-end text:name="qs:doctor\.name@el"\/>)/, '$1Δρ.<text:s text:c="3"/>Μαυρίδη<text:tab/>Τέλος$2'),
  );
  const result = await ODT_CODEC.read(edited, FAR());
  assert.equal(result.entries.some((entry) => entry.text.includes("ΔΙΕΓΡΑΜΜΕΝΟ")), false);
  assert.equal(result.entries.find((entry) => entry.key === "doctor.name" && entry.locale === "el")?.text, "Δρ.   Μαυρίδη\tΤέλος");
  assert.equal(odfText("a  b"), 'a<text:s text:c="2"/>b');
  assert.equal(odfText(" x\ty\nz"), '<text:s text:c="1"/>x<text:tab/>y<text:line-break/>z');
});

test("odt: an external image link is warned about and never fetched", async () => {
  const bytes = await ODT_CODEC.write(sampleLayout(await samplePhotos()));
  const linked = editPart(bytes, "content.xml", (xml) => xml.replace("<office:text>", '<office:text><draw:frame xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"><draw:image xlink:href="http://127.0.0.1:9/x.png"/></draw:frame>'));
  const result = await ODT_CODEC.read(linked, FAR());
  assert.ok(result.problems.some((problem) => problem.code === "external_link"));
});

const odsDocument = (rows: string): Uint8Array => {
  const content = `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"><office:body><office:spreadsheet><table:table table:name="Ιατρός">${rows}</table:table></office:spreadsheet></office:body></office:document-content>`;
  return writeZip([
    { name: "mimetype", data: encoder.encode("application/vnd.oasis.opendocument.spreadsheet"), store: true },
    { name: "content.xml", data: encoder.encode(content) },
  ]);
};
const cell = (value: string, extra = ""): string => `<table:table-cell office:value-type="string"${extra}><text:p>${value}</text:p></table:table-cell>`;

test("ods: huge repeated empty rows and columns cost nothing; repeated content rows are counted", async () => {
  const keyRow = `<table:table-row>${cell("doctor.name")}${cell("Όνομα")}${cell("Δρ. Μαυρίδη")}<table:table-cell table:number-columns-repeated="1048576"/></table:table-row>`;
  const emptyRun = '<table:table-row table:number-rows-repeated="1048576"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>';
  const started = Date.now();
  const result = await ODS_CODEC.read(odsDocument(keyRow + keyRow.replace("doctor.name", "doctor.title") + emptyRun), FAR());
  assert.ok(Date.now() - started < 2000, "no allocation for the empty runs");
  assert.deepEqual(plainEntries(result.entries).map((entry) => `${entry.key}/${entry.locale}`), ["doctor.name/el", "doctor.name/en", "doctor.title/el", "doctor.title/en"]);

  const repeatedContent = `<table:table-row table:number-rows-repeated="${QUICKSTART_LIMITS.maxRows + 5}">${cell("doctor.name")}${cell("x")}${cell("y")}</table:table-row>`;
  assert.equal(await refusalCodeOf(ODS_CODEC.read(odsDocument(repeatedContent), FAR())), "too_many_rows");
  const contentAfterTheCap = `${emptyRun}${keyRow}`;
  assert.equal(await refusalCodeOf(ODS_CODEC.read(odsDocument(contentAfterTheCap), FAR())), "too_many_rows");
  const wideContent = `<table:table-row>${cell("doctor.name")}<table:table-cell table:number-columns-repeated="1000" office:value-type="string"><text:p>x</text:p></table:table-cell></table:table-row>`;
  assert.equal(await refusalCodeOf(ODS_CODEC.read(odsDocument(wideContent), FAR())), "too_many_rows");
});

test("ods: typed values by cell type, formula cells with their cached value, hidden tables skipped", async () => {
  const rows =
    `<table:table-row>${cell("contact.phone")}${cell("Τηλέφωνο")}<table:table-cell office:value-type="float" office:value="2310555012"><text:p>2310555012</text:p></table:table-cell><table:table-cell office:value-type="date" office:date-value="2026-03-05T00:00:00"><text:p>x</text:p></table:table-cell></table:table-row>` +
    `<table:table-row>${cell("contact.mobile")}${cell("Κινητό")}<table:table-cell table:formula="of:=CONCATENATE(&quot;a&quot;;&quot;b&quot;)" office:value-type="string" office:string-value="ab"><text:p>ab</text:p></table:table-cell></table:table-row>` +
    `<table:table-row>${cell("contact.whatsapp")}${cell("W")}<table:table-cell office:value-type="boolean" office:boolean-value="true"><text:p>TRUE</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>a</text:p><text:p>b<text:line-break/>c</text:p></table:table-cell></table:table-row>`;
  const content = odsDocument(rows);
  const result = await ODS_CODEC.read(content, FAR());
  const get = (key: string, locale: "el" | "en"): string | undefined => result.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;
  assert.equal(get("contact.phone", "el"), "2310555012");
  assert.equal(get("contact.phone", "en"), "2026-03-05");
  assert.equal(get("contact.mobile", "el"), "ab");
  assert.equal(get("contact.whatsapp", "el"), "true");
  assert.equal(get("contact.whatsapp", "en"), "a\nb\nc");
  assert.deepEqual(result.problems.map((problem) => problem.code), ["formula_value"]);
  assert.deepEqual(result.problems[0].location, { format: "ods", sheet: "Ιατρός", row: 2, column: "C" });

  // L3: the real ODF form of a hidden sheet is an automatic table style with `table:display="false"`.
  const withStyle = (display: string, styleName = "ta1"): Uint8Array =>
    editPart(content, "content.xml", (xml) =>
      xml
        .replace("<office:document-content ", '<office:document-content xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ')
        .replace("<office:body>", `<office:automatic-styles><style:style style:name="ta1" style:family="table"><style:table-properties table:display="${display}"/></style:style></office:automatic-styles><office:body>`)
        .replace('table:name="Ιατρός"', `table:name="Ιατρός" table:style-name="${styleName}"`),
    );
  assert.deepEqual((await ODS_CODEC.read(withStyle("false"), FAR())).entries, []);
  assert.equal((await ODS_CODEC.read(withStyle("true"), FAR())).entries.length, result.entries.length, "a visible table style hides nothing");
  assert.equal((await ODS_CODEC.read(withStyle("false", "ta9"), FAR())).entries.length, result.entries.length, "a style name that matches no style hides nothing");
  assert.equal((await ODS_CODEC.read(content, FAR())).entries.length, result.entries.length, "no style at all hides nothing");
});

test("M2: a cell of 560 000 `x<text:s text:c=\"999\"/>` is cut one character past the value length, not a string overflow", async () => {
  // An "x" first keeps the cut text from ending in spaces (which are trimmed); a running number keeps the file from compressing past the zip ratio limit.
  const spaces = Array.from({ length: 560_000 }, (_, index) => `x<text:s text:c="999" text:n="${Math.imul(index, 2654435761) >>> 0}"/>`).join("");
  const rows = `<table:table-row>${cell("contact.phone")}${cell("Τηλέφωνο")}<table:table-cell office:value-type="string"><text:p>${spaces}</text:p></table:table-cell></table:table-row>`;
  const started = Date.now();
  const result = await ODS_CODEC.read(odsDocument(rows), { fileName: "a.ods", deadline: Date.now() + 20_000 });
  assert.ok(Date.now() - started < 20_000, `took ${Date.now() - started} ms`);
  assert.equal(result.entries.find((entry) => entry.key === "contact.phone" && entry.locale === "el")?.text.length, QUICKSTART_LIMITS.maxValueLength + 1);
});

test("M2: many paragraphs in one cell are cut at the same length", () => {
  const xml = `<table:table-cell xmlns:table="t" xmlns:text="x">${`<text:p>${"x".repeat(1000)}</text:p>`.repeat(50)}</table:table-cell>`;
  const [cellNode] = parseXmlSafe(xml, { format: "ods", deadline: Date.now() + 60_000 });
  assert.equal(cellNode.kind, "element");
  assert.equal(odfCellText(cellNode as ElementNode).length, QUICKSTART_LIMITS.maxValueLength + 1);
});

test("L2: an ODT table of more rows than the row cap is refused as too_many_rows, well inside the deadline", async () => {
  const bytes = await ODT_CODEC.write(sampleLayout(await samplePhotos()));
  const rows = (count: number): string => Array.from({ length: count }, (_, index) => `<table:table-row table:n="${Math.imul(index + 1, 2654435761) >>> 0}"><table:table-cell/></table:table-row>`).join("");
  const table = (count: number): string => `<table:table table:name="Big">${rows(count)}</table:table>`;
  const huge = editPart(bytes, "content.xml", (xml) => xml.replace("</office:text>", `${table(QUICKSTART_LIMITS.maxRows + 1)}</office:text>`));
  const started = Date.now();
  assert.equal(await refusalCodeOf(ODT_CODEC.read(huge, { fileName: "a.odt", deadline: Date.now() + 5000 })), "too_many_rows");
  assert.ok(Date.now() - started < 20_000, `took ${Date.now() - started} ms`);
  const atTheCap = editPart(bytes, "content.xml", (xml) => xml.replace("</office:text>", `${table(QUICKSTART_LIMITS.maxRows)}</office:text>`));
  await ODT_CODEC.read(atTheCap, FAR());
});

test("ods: the written file has a collapsed key column and drop-down validations", async () => {
  const zip = openZip(await ODS_CODEC.write(sampleLayout(await samplePhotos())), Date.now() + 60_000);
  const content = decoder.decode(zip.read("content.xml"));
  assert.match(content, /<table:table-column table:style-name="Col1" table:visibility="collapse"\/>/);
  assert.match(content, /table:condition="of:cell-content-is-in-list\(&quot;Δερματολόγος&quot;;&quot;Καρδιολόγος&quot;/);
  assert.match(content, /table:content-validation-name="val1"/);
  assert.doesNotMatch(content, /office:value-type="float"/);
});

test("N2: the text of a whole document is budgeted: a small budget refuses a cell and a paragraph that pass a larger one", () => {
  const xml = `<table:table-cell xmlns:table="t" xmlns:text="x"><text:p>${"x".repeat(100)}</text:p><text:p>${"y".repeat(100)}</text:p></table:table-cell>`;
  const node = parseXmlSafe(xml, { format: "ods", deadline: Date.now() + 60_000 })[0] as ElementNode;
  const isTooLarge = (error: unknown): boolean => error instanceof QuickstartRefusal && error.problems[0].code === "too_large";
  assert.equal(odfCellText(node, { remaining: 1000 }).length, 201);
  assert.throws(() => odfCellText(node, { remaining: 150 }), isTooLarge);
  assert.throws(() => inlineText(node, undefined, { remaining: 150 }), isTooLarge);
  const spaces = parseXmlSafe('<text:p xmlns:text="x"><text:s text:c="1000"/></text:p>', { format: "odt", deadline: Date.now() + 60_000 })[0] as ElementNode;
  assert.throws(() => inlineText(spaces, undefined, { remaining: 999 }), isTooLarge);
});

/** One cell per row, each 31 000 spaces in 31 elements (cut to the value length); a running number keeps the zip ratio low. */
const spaceRows = (count: number): string =>
  Array.from({ length: count }, (_, row) => {
    const spaces = Array.from({ length: 31 }, (_, index) => `x<text:s text:c="1000" text:n="${Math.imul(row * 31 + index, 2654435761) >>> 0}"/>`).join("");
    return `<table:table-row>${cell(spaces)}</table:table-row>`;
  }).join("");
const CELLS_IN_BUDGET = Math.floor(MAXIMUM_DOCUMENT_TEXT / (QUICKSTART_LIMITS.maxValueLength + 1));

test("N2: an ODS whose cells together hold more text than the document budget is refused as too_large, fast", async () => {
  const started = Date.now();
  const problem = await refusalOf(ODS_CODEC.read(odsDocument(spaceRows(CELLS_IN_BUDGET + 3)), FAR()));
  assert.equal(problem.code, "too_large");
  assert.equal(problem.location?.format, "ods");
  assert.ok(Date.now() - started < 20_000, `took ${Date.now() - started} ms`);
  await ODS_CODEC.read(odsDocument(spaceRows(CELLS_IN_BUDGET - 3)), FAR());
});

test("N2: the same text in an ODT table is refused as too_large", async () => {
  const bytes = await ODT_CODEC.write(sampleLayout(await samplePhotos()));
  const table = `<table:table table:name="T">${spaceRows(CELLS_IN_BUDGET + 3)}</table:table>`;
  const hostile = editPart(bytes, "content.xml", (xml) => xml.replace("</office:text>", `${table}</office:text>`));
  const problem = await refusalOf(ODT_CODEC.read(hostile, FAR()));
  assert.equal(problem.code, "too_large");
  assert.equal(problem.location?.format, "odt");
});
