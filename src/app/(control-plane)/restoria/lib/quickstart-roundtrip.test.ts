/**
 * The N×N round trip of the quickstart file (RS-QUICKSTART-FILE, plan Stream A): for every pair of the 14 formats the
 * full fixture is written in the first, read, written in the second and read again. The first read must hold every
 * value of the fixture (a blank row reads as an empty value, which the fixture does not have, so only values that are
 * set are compared); the second read must equal the first exactly; every photo comes back byte for byte.
 * The office formats (docx, odt, xlsx, ods, xls, pdf) are skipped with a reason while `OFFICE_CODECS` is empty, and
 * must all run once Stream B's codecs are registered.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blankBundle, writeQuickstart } from "./quickstart-convert";
import { fullFixture, minimalFixture } from "./quickstart-fixtures";
import { fieldOf } from "./quickstart-catalogue";
import { OFFICE_CODECS } from "./quickstart-office";
import { parseXmlSafe } from "./quickstart-xml-safe";
import { writeZip } from "./quickstart-zip";
import { readQuickstartUpload } from "./quickstart-read";
import { OFFICE_FORMATS, QUICKSTART_FORMATS, type FieldValue, type QuickstartBundle, type QuickstartFormat } from "./quickstart-types";

const officeCodecsMissing = Object.keys(OFFICE_CODECS).length === 0;
const SKIP_REASON = "OFFICE_CODECS is empty: Stream B's office codecs are not registered yet, so the office formats join this test when they merge";

/** Photos travel in a zip, which is Stream B's module: without it the round trip runs on the text alone. */
const zipReady = ((): boolean => {
  try {
    writeZip([]);
    return true;
  } catch {
    return false;
  }
})();

/** The xml codec reads and escapes through Stream B's quickstart-xml-safe.ts. */
const xmlReady = ((): boolean => {
  try {
    parseXmlSafe("<a/>", { format: "xml", deadline: Date.now() + 1000 });
    return true;
  } catch {
    return false;
  }
})();
const XML_REASON = "Stream B's quickstart-xml-safe.ts is still a stub here, and the xml codec needs it; xml joins this test when it merges";

/** The full fixture; without a working zip module its photos and the fields that name them are left out. */
function fixtureForRun(): QuickstartBundle {
  const bundle = fullFixture();
  if (zipReady) return bundle;
  bundle.photos.clear();
  for (const key of [...bundle.document.values.keys()]) if (fieldOf(key)?.type === "photo") bundle.document.values.delete(key);
  return bundle;
}

const isOffice =(format: QuickstartFormat): boolean => (OFFICE_FORMATS as readonly string[]).includes(format);

/** The values that are not empty, by key, as plain text per language. */
function setValues(bundle: QuickstartBundle): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of bundle.document.values) {
    const parts: [string, string][] = typeof value === "string" ? [["", value]] : [["el", value.el], ["en", value.en]];
    for (const [locale, text] of parts) if (text !== "") result.set(`${key}@${locale}`, text);
  }
  return result;
}

/** Every value with its empty ones, as one sorted list of lines. */
function allValues(bundle: QuickstartBundle): string[] {
  const lines = [...bundle.document.values].map(([key, value]: [string, FieldValue]) => `${key}=${JSON.stringify(value)}`);
  return lines.sort();
}

async function pass(bundle: QuickstartBundle, format: QuickstartFormat, labels: "el" | "en"): Promise<QuickstartBundle> {
  const written = await writeQuickstart(bundle, { format, labels });
  const outcome = await readQuickstartUpload(
    { file: { name: written.fileName, data: Buffer.from(written.bytes).toString("base64") } },
    { purpose: "convert", uiLanguage: labels },
  );
  assert.equal(outcome.refused, false, `${format}: ${JSON.stringify(outcome.problems.filter((problem) => problem.severity === "refusal").map((problem) => problem.message))}`);
  return outcome.bundle;
}

describe("quickstart 14 x 14 round trip", () => {
  QUICKSTART_FORMATS.forEach((first, row) => {
    QUICKSTART_FORMATS.forEach((second, column) => {
      const usesXml = first === "xml" || second === "xml";
      const skip = officeCodecsMissing && (isOffice(first) || isOffice(second)) ? SKIP_REASON : !xmlReady && usesXml ? XML_REASON : false;
      it(`${first} -> ${second}`, { skip }, async () => {
        const original = fixtureForRun();
        const firstLabels = (row + column) % 2 === 0 ? "el" : "en";
        const secondLabels = firstLabels === "el" ? "en" : "el";
        const afterFirst = await pass(original, first, firstLabels);
        const expected = setValues(original);
        const actual = setValues(afterFirst);
        for (const [key, text] of expected) assert.equal(actual.get(key), text, `${first}: ${key}`);
        assert.equal(actual.size, expected.size, `${first}: no value added or lost`);
        // Every key of the original keeps its exact value after the first pass, an emptied one (`""`, `{el: "", en: ""}`) included.
        for (const [key, value] of original.document.values) assert.deepEqual(afterFirst.document.values.get(key), value, `${first}: ${key} exactly`);
        assert.ok([...original.document.values.values()].some((value) => value === "") && [...original.document.values.values()].some((value) => typeof value !== "string" && value.el === "" && value.en === ""), "the fixture has an emptied key of each kind");
        const afterSecond = await pass(afterFirst, second, secondLabels);
        assert.deepEqual(allValues(afterSecond), allValues(afterFirst), `${first} -> ${second}`);
        // The header comes back too: the languages of the site and the language of the labels.
        assert.deepEqual(afterFirst.document.header.locales, original.document.header.locales, `${first}: locales`);
        assert.equal(afterFirst.document.header.labels, firstLabels, `${first}: labels`);
        assert.deepEqual(afterSecond.document.header.locales, original.document.header.locales, `${second}: locales`);
        assert.equal(afterSecond.document.header.labels, secondLabels, `${second}: labels`);
        assert.deepEqual([...afterSecond.photos.keys()].sort(), [...original.photos.keys()].sort());
        for (const [name, photo] of original.photos) {
          assert.deepEqual(Buffer.from(afterSecond.photos.get(name)?.bytes ?? []), Buffer.from(photo.bytes), `${second}: photo ${name} byte for byte`);
        }
      });
    });
  });

  it("the office formats are all registered once any is", { skip: officeCodecsMissing ? SKIP_REASON : false }, () => {
    for (const format of OFFICE_FORMATS) assert.ok(OFFICE_CODECS[format], `${format} codec`);
  });

  it("the blank template and the minimal fixture survive every text format", async () => {
    for (const format of QUICKSTART_FORMATS.filter((candidate) => !isOffice(candidate) && (xmlReady || candidate !== "xml"))) {
      for (const labels of ["el", "en"] as const) {
        const blank = await pass(blankBundle(labels), format, labels);
        assert.equal(setValues(blank).size, 0, `${format} blank has no values`);
        const minimal = await pass(minimalFixture(), format, labels);
        assert.equal(setValues(minimal).size, 2, `${format} minimal: the Greek name and the specialty`);
      }
    }
  });
});
