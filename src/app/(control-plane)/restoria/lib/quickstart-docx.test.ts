import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import { blankBundle, writeQuickstart } from "./quickstart-convert";
import { DOCX_CODEC } from "./quickstart-docx";
import { fullFixture } from "./quickstart-fixtures";
import { assembleDocument } from "./quickstart-model";
import { BIO_TEXT, expectedEntries, plainEntries, sampleLayout, samplePhotos } from "./quickstart-office-layout.testkit";
import { QUICKSTART_LIMITS, QuickstartRefusal, type QuickstartLayout, type QuickstartPhoto, type ZipFileInput } from "./quickstart-types";
import { parseXmlSafe } from "./quickstart-xml-safe";
import { openZip, writeZip } from "./quickstart-zip";

/**
 * The Word codec with the real producer and consumer: the friendly page (grey fill-in boxes, every value in a tagged
 * content control, the meta values in document properties), the file read back Greek and multi-line, a filled copy,
 * the Google Docs case (controls gone, read by label), the earlier table layout (a committed fixture made by the
 * earlier writer) with its key-cell and label fallbacks, tracked deletions, and the refusals.
 */

const FAR = () => ({ fileName: "template.docx", deadline: Date.now() + 60_000 });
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

/** The same package with one part changed. */
function editPart(bytes: Uint8Array, part: string, change: (xml: string) => string): Uint8Array {
  const zip = openZip(bytes, Date.now() + 60_000);
  const files: ZipFileInput[] = zip.entries.map((entry) => ({
    name: entry.name,
    data: entry.name === part ? encoder.encode(change(decoder.decode(zip.read(entry.name)))) : zip.read(entry.name),
  }));
  return writeZip(files);
}

function withExtraFile(bytes: Uint8Array, file: ZipFileInput, contentTypes?: (xml: string) => string): Uint8Array {
  const zip = openZip(bytes, Date.now() + 60_000);
  const files: ZipFileInput[] = zip.entries.map((entry) => {
    const data = zip.read(entry.name);
    return { name: entry.name, data: contentTypes && entry.name === "[Content_Types].xml" ? encoder.encode(contentTypes(decoder.decode(data))) : data };
  });
  return writeZip([...files, file]);
}

test("the full layout survives write then read: entries, Greek, multi-line, look-alikes and both pictures", async () => {
  const photos = await samplePhotos();
  for (const labels of ["el", "en"] as const) {
    const layout = sampleLayout(photos, labels);
    const result = await DOCX_CODEC.read(await DOCX_CODEC.write(layout), FAR());
    assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
    assert.deepEqual(result.problems, []);
    const byKey = new Map(result.photos.map((photo) => [photo.forKey, photo]));
    assert.deepEqual([...byKey.keys()].sort(), ["doctor.portrait", "practice.logo"]);
    assert.deepEqual(byKey.get("doctor.portrait")?.bytes, photos.jpeg.bytes);
    assert.equal(byKey.get("doctor.portrait")?.name, "portrait.jpg");
    assert.deepEqual(byKey.get("practice.logo")?.bytes, photos.png.bytes);
  }
});

/** The text a person sees in a document: every `w:t`, paragraphs separated; attributes (where the keys live) are not text. */
function visibleText(xml: string): string {
  return [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((match) => match[1]).join("\n");
}

/** A doctor typing into one box: the control's content replaced by the text, its placeholder flag gone. */
function fillBox(xml: string, tag: string, text: string): string {
  const escaped = tag.replace(/\./g, "\\.");
  const lines = text.split("\n").map((line) => `<w:t xml:space="preserve">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</w:t>`);
  const runs = lines.map((line, index) => `<w:r>${index > 0 ? "<w:br/>" : ""}${line}</w:r>`).join("");
  return xml.replace(new RegExp(`(<w:tag w:val="${escaped}"/>[^]*?)<w:showingPlcHdr/>([^]*?<w:sdtContent>)[^]*?(</w:sdtContent>)`), `$1$2${runs}$3`);
}

/** The layout with every value emptied (the blank template). */
function blankOf(layout: QuickstartLayout): QuickstartLayout {
  return {
    ...layout,
    groups: layout.groups.map((group) => ({
      ...group,
      sections: group.sections.map((part) => ({
        ...part,
        rows: part.rows.map((item) => {
          const { photo: _photo, ...rest } = item;
          return { ...rest, values: item.values.map((value) => ({ ...value, text: "" })) };
        }),
      })),
    })),
  };
}

const allRows = (layout: QuickstartLayout) => layout.groups.flatMap((group) => group.sections.flatMap((part) => part.rows));

test("the written document: well-formed parts, A4 portrait, header and footer, tagged content controls, a drop-down list", async () => {
  const photos = await samplePhotos();
  const bytes = await DOCX_CODEC.write(sampleLayout(photos));
  const zip = openZip(bytes, Date.now() + 60_000);
  for (const entry of zip.entries) {
    if (/\.(xml|rels)$/.test(entry.name)) {
      assert.doesNotThrow(() => parseXmlSafe(decoder.decode(zip.read(entry.name)), { format: "docx", deadline: Date.now() + 60_000 }), entry.name);
    }
  }
  const document = decoder.decode(zip.read("word/document.xml"));
  assert.match(document, /<w:tag w:val="doctor\.name@el"\/>/);
  assert.match(document, /<w:tag w:val="doctor\.name@en"\/>/);
  assert.match(document, /<w:dropDownList><w:listItem w:displayText="Δερματολόγος" w:value="Δερματολόγος"\/>/);
  assert.match(document, /<w:text w:multiLine="1"\/>/);
  assert.match(document, /<w:pStyle w:val="Heading1"\/>/);
  assert.match(document, /<w:pgSz w:w="11906" w:h="16838"\/>/);
  assert.doesNotMatch(document, /w:orient="landscape"/);
  assert.match(document, /&lt;σύμβολα&gt; &amp;/);
  assert.ok(zip.has("word/media/image1.jpeg"));
  assert.ok(zip.has("word/media/image2.png"));
  assert.equal([...zip.entries].some((entry) => entry.name.endsWith(".webp")), false, "WebP is never embedded");
  const ids = [...document.matchAll(/<w:id w:val="(\d+)"\/>/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "content control ids are unique");
  const pictureControls = [...document.matchAll(/<w:sdt>[^]*?<\/w:sdt>/g)].map((match) => match[0]).filter((control) => control.includes("<w:drawing>"));
  assert.equal(pictureControls.length, 2);
  for (const control of pictureControls) assert.doesNotMatch(control, /<w:text[ />]/, "Word refuses a drawing inside a plain-text control");
  const header = decoder.decode(zip.read("word/header1.xml"));
  assert.match(header, /Στοιχεία για την ιστοσελίδα σας/);
  const footer = decoder.decode(zip.read("word/footer1.xml"));
  assert.match(footer, /Σελίδα/);
  assert.match(footer, /w:instr=" PAGE "/);
  assert.match(footer, /w:instr=" NUMPAGES "/);
  assert.match(footer, /από/);
  assert.match(document, /<w:headerReference w:type="default"/);
  assert.match(document, /<w:footerReference w:type="default"/);
});

test("the friendly page: no key, meta word or technical word is visible; steps, required marks, hints, examples and English boxes are", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const zip = openZip(await DOCX_CODEC.write(layout), Date.now() + 60_000);
  const document = decoder.decode(zip.read("word/document.xml"));
  const text = visibleText(document);
  // (the sample's invented examples happen to contain the key; they are shown on purpose)
  const withoutExamples = text.replace(/π\.χ\. Παράδειγμα \S+/g, "");
  for (const row of allRows(layout)) assert.ok(!withoutExamples.includes(row.key), `the key ${row.key} is not visible`);
  for (const word of ["_kind", "_templateVersion", "_locales", "_labels", "[key]", "[el]", "JSON", "template", "Κλειδί", "κλειδί"]) assert.ok(!text.includes(word), `${word} is not visible`);
  assert.match(text, /Μη γράφετε ποτέ κωδικούς/);
  assert.match(text, /γκρι κουτιά/);
  assert.match(text, /\(υποχρεωτικό\)/);
  assert.match(text, /email/);
  assert.equal([...text.matchAll(/\(υποχρεωτικό\)/g)].length, allRows(layout).filter((row) => row.required).length + 1, "one mark per required field, plus the one in step 2");
  assert.equal([...text.matchAll(/Στα αγγλικά \(προαιρετικό\)/g)].length, allRows(layout).filter((row) => row.values.some((value) => value.locale === "en")).length, "an English box only for a field with an English value");
  assert.match(text, /π\.χ\. Παράδειγμα doctor\.name/);
  assert.match(text, /Βοήθεια για «Ονοματεπώνυμο ιατρού»/);
  assert.match(text, /Όνομα αρχείου φωτογραφίας/);
  assert.match(text, /Υπηρεσία 1/);
  assert.match(text, /Υπηρεσία 3/);
  // The fill-in boxes are single-cell tables with light grey shading and a taller box for a long text.
  assert.match(document, /<w:tbl>.*?<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"\/>/);
  const heights = [...document.matchAll(/<w:trHeight w:val="(\d+)" w:hRule="atLeast"\/>/g)].map((match) => Number(match[1]));
  assert.ok(Math.max(...heights) >= 2000 && Math.min(...heights) <= 500, `box heights ${[...new Set(heights)].join(",")}`);
  assert.ok(Math.min(...heights) >= 300);
  // The English template is the same in English.
  const english = decoder.decode(openZip(await DOCX_CODEC.write(sampleLayout(photos, "en")), Date.now() + 60_000).read("word/document.xml"));
  assert.match(visibleText(english), /In English \(optional\)/);
  assert.match(visibleText(english), /\(required\)/);
  assert.match(visibleText(english), /Never write passwords/);
});

test("every field key is in the document exactly once as a tag; the meta values are in document properties, not in the body", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const zip = openZip(await DOCX_CODEC.write(layout), Date.now() + 60_000);
  const document = decoder.decode(zip.read("word/document.xml"));
  const tags = [...document.matchAll(/<w:tag w:val="([^"]+)"\/>/g)].map((match) => match[1]);
  for (const row of allRows(layout)) {
    assert.equal(tags.filter((tag) => tag === `${row.key}@el`).length, 1, `${row.key}@el once`);
    const hasEnglish = row.values.some((value) => value.locale === "en");
    assert.equal(tags.filter((tag) => tag === `${row.key}@en`).length, hasEnglish ? 1 : 0, `${row.key}@en`);
  }
  assert.equal(tags.some((tag) => tag.startsWith("_")), false, "no meta control in the body");
  const properties = decoder.decode(zip.read("docProps/custom.xml"));
  assert.match(properties, /name="RestoriaKind"><vt:lpwstr>restoria-quickstart<\/vt:lpwstr>/);
  assert.match(properties, /name="RestoriaTemplateVersion"><vt:lpwstr>1<\/vt:lpwstr>/);
  assert.match(properties, /name="RestoriaLocales"><vt:lpwstr>el,en<\/vt:lpwstr>/);
  assert.match(properties, /name="RestoriaLabels"><vt:lpwstr>el<\/vt:lpwstr>/);
  assert.match(decoder.decode(zip.read("[Content_Types].xml")), /custom-properties\+xml/);
  assert.match(decoder.decode(zip.read("_rels/.rels")), /relationships\/custom-properties/);
});

test("the meta values read back from the document properties, and a newer version or another kind is still seen", async () => {
  const layout = sampleLayout(await samplePhotos(), "en");
  const bytes = await DOCX_CODEC.write(layout);
  const meta = (result: { entries: { key: string; locale: string | null; text: string }[] }) => Object.fromEntries(result.entries.filter((entry) => entry.key.startsWith("_")).map((entry) => [entry.key, entry.text]));
  assert.deepEqual(meta(await DOCX_CODEC.read(bytes, FAR())), { _kind: "restoria-quickstart", _templateVersion: "1", _locales: "el,en", _labels: "en", _design: "" });
  const newer = editPart(bytes, "docProps/custom.xml", (xml) => xml.replace("<vt:lpwstr>1</vt:lpwstr>", "<vt:lpwstr>7</vt:lpwstr>"));
  assert.equal(meta(await DOCX_CODEC.read(newer, FAR()))._templateVersion, "7");
});

test("a blank template reads back as empty boxes (placeholders are never a value), even when a program drops the placeholder flag", async () => {
  const layout = blankOf(sampleLayout(await samplePhotos()));
  const bytes = await DOCX_CODEC.write(layout);
  const document = decoder.decode(openZip(bytes, Date.now() + 60_000).read("word/document.xml"));
  assert.match(document, /<w:showingPlcHdr\/>/);
  const blank = await DOCX_CODEC.read(bytes, FAR());
  assert.deepEqual(plainEntries(blank.entries), expectedEntries(layout));
  assert.deepEqual(blank.problems, []);
  const flagDropped = editPart(bytes, "word/document.xml", (xml) => xml.replace(/<w:showingPlcHdr\/>/g, ""));
  assert.deepEqual(plainEntries((await DOCX_CODEC.read(flagDropped, FAR())).entries), expectedEntries(layout));
});

test("a copy the doctor filled in Word reads back with the doctor's values", async () => {
  const layout = blankOf(sampleLayout(await samplePhotos()));
  let filled = await DOCX_CODEC.write(layout);
  const typed: Record<string, string> = {
    "doctor.name@el": "Δρ. Άννα Παπά",
    "doctor.name@en": "Dr Anna Papa",
    "doctor.specialty@el": "Καρδιολόγος",
    "doctor.bio@el": "Πρώτη γραμμή\nΔεύτερη γραμμή με <σύμβολο> & άλλα",
    "services.2.name@el": "Υπέρηχος",
    "contact.phone@el": "2310 555 012",
  };
  for (const [tag, text] of Object.entries(typed)) filled = editPart(filled, "word/document.xml", (xml) => fillBox(xml, tag, text));
  const result = await DOCX_CODEC.read(filled, FAR());
  const get = (key: string, locale: "el" | "en"): string | undefined => result.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;
  assert.equal(get("doctor.name", "el"), "Δρ. Άννα Παπά");
  assert.equal(get("doctor.name", "en"), "Dr Anna Papa");
  assert.equal(get("doctor.specialty", "el"), "Καρδιολόγος");
  assert.equal(get("doctor.bio", "el"), "Πρώτη γραμμή\nΔεύτερη γραμμή με <σύμβολο> & άλλα");
  assert.equal(get("services.2.name", "el"), "Υπέρηχος");
  assert.equal(get("contact.phone", "el"), "2310 555 012");
  assert.equal(get("services.1.name", "el"), "", "an untouched box stays empty");
  assert.equal(get("doctor.bio", "en"), "");
  assert.deepEqual(result.problems, []);
});

test("the Google Docs case: with every content control and the document properties gone, the boxes read by the label above them", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const stripped = editPart(
    editPart(await DOCX_CODEC.write(layout), "word/document.xml", (xml) => xml.replace(/<w:sdtPr>.*?<\/w:sdtPr>/g, "").replace(/<\/?w:sdt>|<\/?w:sdtContent>/g, "")),
    "docProps/custom.xml",
    () => '<?xml version="1.0"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>',
  );
  const result = await DOCX_CODEC.read(stripped, FAR());
  const byLabel = result.entries.filter((entry) => entry.label === "Ονοματεπώνυμο ιατρού");
  assert.deepEqual(plainEntries(byLabel), [
    { key: "", locale: "el", text: "Δρ. Θεοδώρα Μαυρίδη" },
    { key: "", locale: "en", text: "Dr Theodora Mavridi" },
  ]);
  const bio = result.entries.find((entry) => entry.label === "Βιογραφικό" && entry.locale === "el");
  assert.equal(bio?.text, BIO_TEXT);
  assert.ok(result.problems.some((problem) => problem.code === "label_match"));
  assert.equal(result.entries.some((entry) => entry.key.startsWith("_")), false, "no meta without the properties");
});

test("the Google Docs case with the bold only as direct formatting (the label style dropped) reads the same", async () => {
  const layout = sampleLayout(await samplePhotos());
  const bold = editPart(
    editPart(await DOCX_CODEC.write(layout), "word/document.xml", (xml) =>
      xml
        .replace(/<w:sdtPr>.*?<\/w:sdtPr>/g, "")
        .replace(/<\/?w:sdt>|<\/?w:sdtContent>/g, "")
        .replace(/<w:pPr><w:pStyle w:val="FieldLabel"\/><\/w:pPr><w:r>/g, "<w:pPr></w:pPr><w:r><w:rPr><w:b/></w:rPr>"),
    ),
    "docProps/custom.xml",
    () => '<?xml version="1.0"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>',
  );
  const result = await DOCX_CODEC.read(bold, FAR());
  assert.deepEqual(plainEntries(result.entries.filter((entry) => entry.label === "Ονοματεπώνυμο ιατρού")), [
    { key: "", locale: "el", text: "Δρ. Θεοδώρα Μαυρίδη" },
    { key: "", locale: "en", text: "Dr Theodora Mavridi" },
  ]);
});

test("the Google Docs case through the model: services, nested questions, gallery and expertise survive with no control and no property", async () => {
  const bundle = { ...fullFixture(), photos: new Map<string, QuickstartPhoto>() };
  const file = await writeQuickstart(bundle, { format: "docx", labels: "el" });
  const stripped = editPart(
    editPart(file.bytes, "word/document.xml", (xml) => xml.replace(/<w:sdtPr>.*?<\/w:sdtPr>/g, "").replace(/<\/?w:sdt>|<\/?w:sdtContent>/g, "")),
    "docProps/custom.xml",
    () => '<?xml version="1.0"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>',
  );
  const raw = await DOCX_CODEC.read(stripped, FAR());
  const { document } = assembleDocument(raw, QUICKSTART_CATALOGUE, "create", "el");
  const wanted = [...bundle.document.values].filter(([key, value]) => /^(services|gallery|about\.expertise|about\.insurance|faq)\./.test(key) && JSON.stringify(value) !== '""');
  assert.ok(wanted.some(([key]) => key.startsWith("services.")) && wanted.some(([key]) => key.startsWith("gallery.")) && wanted.some(([key]) => key.startsWith("about.expertise.")), "the fixture has the three kinds of repeats");
  const lost = wanted.filter(([key, value]) => JSON.stringify(document.values.get(key)) !== JSON.stringify(value)).map(([key]) => key);
  assert.deepEqual(lost, []);
});

test("a box without controls is read without the placeholder words glued to what was typed", async () => {
  const layout = blankOf(sampleLayout(await samplePhotos()));
  const typed = editPart(await DOCX_CODEC.write(layout), "word/document.xml", (xml) =>
    xml
      .replace(/<w:sdtPr>.*?<\/w:sdtPr>/g, "")
      .replace(/<\/?w:sdt>|<\/?w:sdtContent>/g, "")
      .replace("<w:t xml:space=\"preserve\">Πατήστε εδώ και γράψτε</w:t></w:r>", '<w:t xml:space="preserve">Πατήστε εδώ και γράψτε</w:t></w:r><w:r><w:t>Δρ. Άννα</w:t></w:r>'),
  );
  const result = await DOCX_CODEC.read(typed, FAR());
  assert.equal(result.entries.find((entry) => entry.label === "Ονοματεπώνυμο ιατρού" && entry.locale === "el")?.text, "Δρ. Άννα");
});

test("two boxes merged into one table (a program joined them) read as two boxes, never a value replaced by its key", async () => {
  const layout = sampleLayout(await samplePhotos());
  const bytes = await DOCX_CODEC.write(layout);
  const merged = editPart(bytes, "word/document.xml", (xml) => {
    const first = xml.indexOf('<w:tag w:val="doctor.name@el"/>');
    const endOfFirst = xml.indexOf("</w:tbl>", first);
    const secondGrid = xml.indexOf("</w:tblGrid>", endOfFirst) + "</w:tblGrid>".length;
    return xml.slice(0, endOfFirst) + xml.slice(secondGrid);
  });
  const result = await DOCX_CODEC.read(merged, FAR());
  assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
});

test("the boxes follow the Word schema: a long box may split across pages, a short one may not; every control is locked; colour comes before size", async () => {
  const layout = sampleLayout(await samplePhotos());
  const zip = openZip(await DOCX_CODEC.write(layout), Date.now() + 60_000);
  const document = decoder.decode(zip.read("word/document.xml"));
  const rowOf = (tag: string): string => document.slice(document.lastIndexOf("<w:tr>", document.indexOf(`<w:tag w:val="${tag}"/>`)), document.indexOf("</w:tr>", document.indexOf(`<w:tag w:val="${tag}"/>`)));
  assert.match(rowOf("doctor.name@el"), /<w:cantSplit\/>/);
  assert.doesNotMatch(rowOf("doctor.bio@el"), /<w:cantSplit\/>/, "a row taller than a page is clipped by Word when it cannot split");
  const tags = document.match(/<w:tag w:val="[^"]+"\/>/g) ?? [];
  assert.equal(document.match(/<w:id w:val="\d+"\/><w:lock w:val="sdtLocked"\/>/g)?.length, tags.length);
  for (const part of ["word/document.xml", "word/styles.xml"]) {
    const xml = decoder.decode(zip.read(part));
    assert.doesNotMatch(xml, /<w:rPr>(?:(?!<\/w:rPr>)[^])*<w:sz [^>]*\/>(?:(?!<\/w:rPr>)[^])*<w:color/, `${part}: colour before size`);
  }
});

test("the real blank templates (Greek and English): they read back empty, the choices are listed in the help too, and the word «practice» is not used for an office", async () => {
  for (const labels of ["el", "en"] as const) {
    const file = await writeQuickstart(blankBundle(labels), { format: "docx", labels, includeDesign: false });
    const zip = openZip(file.bytes, Date.now() + 60_000);
    const text = visibleText(decoder.decode(zip.read("word/document.xml")));
    assert.match(text, labels === "el" ? /Επιλογές: / : /Choices: /, "the choices stay in the help line (Google Docs drops the drop-down)");
    assert.doesNotMatch(text, /practice/i);
    assert.match(text, labels === "el" ? /Στα αγγλικά \(προαιρετικό\)/ : /In English \(optional\)/);
    const result = await DOCX_CODEC.read(file.bytes, FAR());
    assert.deepEqual(result.problems, []);
    const values = result.entries.filter((entry) => !entry.key.startsWith("_") && entry.text !== "");
    assert.deepEqual(values, [], "no placeholder or caption is read as a value");
    assert.equal(result.entries.find((entry) => entry.key === "_labels")?.text, labels);
  }
});

test("old layout: a file of the earlier table design (written by the earlier writer) still imports with every value and both pictures", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos, "el");
  const old = new Uint8Array(readFileSync(new URL("./fixtures/quickstart-old-layout-el.docx", import.meta.url)));
  const result = await DOCX_CODEC.read(old, FAR());
  assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.photos.map((photo) => photo.forKey).sort(), ["doctor.portrait", "practice.logo"]);
  assert.deepEqual(result.photos.map((photo) => photo.name).sort(), ["logo.png", "portrait.jpg"]);
});

test("old layout: with its content controls stripped (Google Docs) the key cells still carry every value", async () => {
  const layout = sampleLayout(await samplePhotos());
  const old = new Uint8Array(readFileSync(new URL("./fixtures/quickstart-old-layout-el.docx", import.meta.url)));
  const stripped = editPart(old, "word/document.xml", (xml) => xml.replace(/<w:sdtPr>.*?<\/w:sdtPr>/g, "").replace(/<\/?w:sdt>|<\/?w:sdtContent>/g, ""));
  const result = await DOCX_CODEC.read(stripped, FAR());
  assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
});

test("old layout: the tag names the row before the key cell does; a missing key and tag fall back to the label", async () => {
  const layout = sampleLayout(await samplePhotos());
  const bytes = new Uint8Array(readFileSync(new URL("./fixtures/quickstart-old-layout-el.docx", import.meta.url)));
  const wrongKeyCell = editPart(bytes, "word/document.xml", (xml) => xml.replace(">doctor.name<", ">doctor.nmae<"));
  const tagged = await DOCX_CODEC.read(wrongKeyCell, FAR());
  assert.deepEqual(plainEntries(tagged.entries), expectedEntries(layout));

  const labelOnly = editPart(bytes, "word/document.xml", (xml) =>
    xml.replace(/<w:sdtPr>.*?<\/w:sdtPr>/g, "").replace(/<\/?w:sdt>|<\/?w:sdtContent>/g, "").replace(">doctor.name<", "><"),
  );
  const result = await DOCX_CODEC.read(labelOnly, FAR());
  const matched = result.entries.filter((entry) => entry.key === "");
  assert.deepEqual(plainEntries(matched), [
    { key: "", locale: "el", text: "Δρ. Θεοδώρα Μαυρίδη" },
    { key: "", locale: "en", text: "Dr Theodora Mavridi" },
  ]);
  assert.equal(matched[0].label, "Ονοματεπώνυμο ιατρού");
  assert.deepEqual(result.problems.map((problem) => problem.code), ["label_match"]);
});

test("text typed in Word reads right: several paragraphs, tabs, tracked deletions", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const edited = editPart(await DOCX_CODEC.write(layout), "word/document.xml", (xml) =>
    xml.replace(
      /(<w:tag w:val="doctor\.name@el"\/>.*?<w:sdtContent>).*?(<\/w:sdtContent>)/,
      '$1<w:del w:id="1"><w:r><w:delText>παλιό</w:delText></w:r></w:del><w:r><w:t>Νέο</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>όνομα</w:t></w:r>$2',
    ),
  );
  const result = await DOCX_CODEC.read(edited, FAR());
  assert.equal(result.entries.find((entry) => entry.key === "doctor.name" && entry.locale === "el")?.text, "Νέο\tόνομα");

  const plainParagraphs = editPart(await DOCX_CODEC.write(layout), "word/document.xml", (xml) =>
    xml.replace(/(<w:tag w:val="doctor\.bio@en"\/>.*?<w:sdtContent>).*?(<\/w:sdtContent><\/w:sdt>)<\/w:p>/, '$1<w:r><w:t>First</w:t></w:r>$2</w:p><w:p><w:r><w:t>Second</w:t></w:r></w:p>'),
  );
  const paragraphs = await DOCX_CODEC.read(plainParagraphs, FAR());
  assert.equal(paragraphs.entries.find((entry) => entry.key === "doctor.bio" && entry.locale === "en")?.text, "First\nSecond");
});

test("macros are refused: vbaProject.bin and a macro-enabled content type", async () => {
  const bytes = await DOCX_CODEC.write(sampleLayout(await samplePhotos()));
  const withBinary = withExtraFile(bytes, { name: "word/vbaProject.bin", data: new Uint8Array([1, 2, 3]) });
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(withBinary, FAR())), "macro");
  const docm = editPart(bytes, "[Content_Types].xml", (xml) => xml.replace("wordprocessingml.document.main+xml", "ms-word.document.macroEnabled.main+xml"));
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(docm, FAR())), "macro");
});

test("an external picture is ignored with a warning and never fetched", async () => {
  const bytes = await DOCX_CODEC.write(sampleLayout(await samplePhotos()));
  const external = editPart(bytes, "word/_rels/document.xml.rels", (xml) =>
    xml.replace(/Target="media\/image1\.jpeg"/, 'Target="http://127.0.0.1:9/evil.jpg" TargetMode="External"'),
  );
  const result = await DOCX_CODEC.read(external, FAR());
  assert.deepEqual(result.photos.map((photo) => photo.forKey), ["practice.logo"]);
  assert.ok(result.problems.some((problem) => problem.code === "external_link"));
  assert.ok(result.problems.some((problem) => problem.code === "photo_unreadable"));
});

test("a spreadsheet given as Word, a DOCTYPE and a passed deadline are refused", async () => {
  const photos = await samplePhotos();
  const { XLSX_CODEC } = await import("./quickstart-xlsx");
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(await XLSX_CODEC.write(sampleLayout(photos)), FAR())), "wrong_format");
  const bytes = await DOCX_CODEC.write(sampleLayout(photos));
  const doctype = editPart(bytes, "word/document.xml", (xml) => xml.replace("<w:document", '<!DOCTYPE d [<!ENTITY e "x">]><w:document'));
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(doctype, FAR())), "xml_doctype");
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(bytes, { fileName: "a.docx", deadline: Date.now() - 1 })), "too_slow");
});

// ---- hostile and edge files (review of Stream B); deadlines are LIVE ----

const LIVE = () => ({ fileName: "template.docx", deadline: Date.now() + 5000 });
const WELL_INSIDE = 20_000;
/** A different number for every index, so a repeated element still does not compress past the zip ratio limit. */
const noise = (index: number): number => Math.imul(index + 1, 2654435761) >>> 0;

test("M3: a content control still showing its placeholder (text or drop-down) reads as empty", async () => {
  const photos = await samplePhotos();
  const layout = sampleLayout(photos);
  const bytes = await DOCX_CODEC.write(layout);
  const document = decoder.decode(openZip(bytes, Date.now() + 60_000).read("word/document.xml"));
  assert.match(document, /<w:tag w:val="doctor\.specialty@el"\/>[^]*?<w:dropDownList>/, "the second control is a drop-down");
  const placeholder = (tag: string) => (xml: string) =>
    xml.replace(new RegExp(`(<w:tag w:val="${tag.replace(".", "\\.")}"/>)([^]*?<w:sdtContent>)[^]*?(</w:sdtContent>)`), '$1<w:showingPlcHdr/>$2<w:r><w:t>Επιλέξτε ένα στοιχείο.</w:t></w:r>$3');
  const edited = editPart(editPart(bytes, "word/document.xml", placeholder("doctor.name@el")), "word/document.xml", placeholder("doctor.specialty@el"));
  const result = await DOCX_CODEC.read(edited, FAR());
  const get = (key: string): string | undefined => result.entries.find((entry) => entry.key === key && entry.locale === "el")?.text;
  assert.equal(get("doctor.name"), "");
  assert.equal(get("doctor.specialty"), "");
  const others = <T extends { key: string; locale: string | null }>(entries: T[]): T[] => entries.filter((entry) => !(entry.locale === "el" && ["doctor.name", "doctor.specialty"].includes(entry.key)));
  assert.deepEqual(others(plainEntries(result.entries)), others(expectedEntries(layout)), "the other controls are untouched");
  // A control that merely has the flag switched off keeps its text.
  const off = editPart(bytes, "word/document.xml", (xml) => xml.replace('<w:tag w:val="doctor.name@el"/>', '<w:tag w:val="doctor.name@el"/><w:showingPlcHdr w:val="0"/>'));
  assert.equal((await DOCX_CODEC.read(off, FAR())).entries.find((entry) => entry.key === "doctor.name" && entry.locale === "el")?.text, "Δρ. Θεοδώρα Μαυρίδη");
});

test("L5: an external relationship in any .rels part that is not a hyperlink is warned about (an attached template)", async () => {
  const bytes = await DOCX_CODEC.write(sampleLayout(await samplePhotos()));
  const rels = (type: string, target: string) =>
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}" TargetMode="External"/></Relationships>`;
  const template = withExtraFile(bytes, { name: "word/_rels/settings.xml.rels", data: encoder.encode(rels("attachedTemplate", "file:///C:/Users/x/evil.dotm")) });
  const result = await DOCX_CODEC.read(template, FAR());
  const warned = result.problems.filter((problem) => problem.code === "external_link");
  assert.equal(warned.length, 1);
  assert.equal(warned[0].location?.path, "word/_rels/settings.xml.rels");
  const link = withExtraFile(bytes, { name: "word/_rels/footer1.xml.rels", data: encoder.encode(rels("hyperlink", "https://example.com/")) });
  assert.deepEqual((await DOCX_CODEC.read(link, FAR())).problems, [], "a hyperlink is not a warning");
});

test("L1: thousands of pictures on one row stop at one past the photo cap, well inside the deadline", async () => {
  const photos = await samplePhotos();
  const bytes = await DOCX_CODEC.write(sampleLayout(photos));
  const extra = Array.from({ length: 20_000 }, (_, index) => `<w:r><w:drawing><a:blip r:embed="rIdImage1" a:n="${noise(index)}"/></w:drawing></w:r>`).join("");
  const many = editPart(bytes, "word/document.xml", (xml) => xml.replace("</w:drawing></w:r>", `</w:drawing></w:r>${extra}`));
  const started = Date.now();
  const result = await DOCX_CODEC.read(many, LIVE());
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
  assert.equal(result.photos.filter((photo) => photo.forKey === "doctor.portrait").length, QUICKSTART_LIMITS.maxPhotos + 1);
});

test("L2: a table of more rows than the row cap is refused as too_many_rows, well inside the deadline", async () => {
  const bytes = await DOCX_CODEC.write(sampleLayout(await samplePhotos()));
  const rows = Array.from({ length: QUICKSTART_LIMITS.maxRows + 1 }, (_, index) => `<w:tr w:rsidR="${noise(index)}"><w:tc><w:p/></w:tc></w:tr>`).join("");
  const huge = editPart(bytes, "word/document.xml", (xml) => xml.replace("<w:sectPr>", `<w:tbl>${rows}</w:tbl><w:sectPr>`));
  const started = Date.now();
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(huge, LIVE())), "too_many_rows");
  assert.ok(Date.now() - started < WELL_INSIDE, `took ${Date.now() - started} ms`);
  // The file-wide cap counts the boxes the layout already holds, so the extra table fills only what is left of it.
  const existingBoxes = (decoder.decode(openZip(bytes, Date.now() + 60_000).read("word/document.xml")).match(/<w:tr[ >]/g) ?? []).length;
  const atTheCap = editPart(bytes, "word/document.xml", (xml) => xml.replace("<w:sectPr>", `<w:tbl>${rows.split("</w:tr>").slice(0, QUICKSTART_LIMITS.maxRows - existingBoxes).join("</w:tr>")}</w:tr></w:tbl><w:sectPr>`));
  await DOCX_CODEC.read(atTheCap, LIVE());
});

test("L2b: boxes split across several tables, each within the row cap, are refused as too_many_rows once the file holds more than the cap", async () => {
  const bytes = await DOCX_CODEC.write(sampleLayout(await samplePhotos()));
  const perTable = Math.floor(QUICKSTART_LIMITS.maxRows / 2);
  const table = (offset: number) => `<w:tbl>${Array.from({ length: perTable }, (_, index) => `<w:tr w:rsidR="${noise(offset + index)}"><w:tc><w:p/></w:tc></w:tr>`).join("")}</w:tbl>`;
  const tables = [table(0), table(perTable), table(2 * perTable)];
  assert.ok(perTable * tables.length > QUICKSTART_LIMITS.maxRows && perTable <= QUICKSTART_LIMITS.maxRows, "every table is within the cap, the file is not");
  const split = editPart(bytes, "word/document.xml", (xml) => xml.replace("<w:sectPr>", `${tables.join("")}<w:sectPr>`));
  assert.equal(await refusalCodeOf(DOCX_CODEC.read(split, LIVE())), "too_many_rows");
});
