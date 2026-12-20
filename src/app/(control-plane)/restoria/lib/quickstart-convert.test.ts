/**
 * The layout, the converter and the fixtures (RS-QUICKSTART-FILE, plan §4.5, Stream A): the words of each labels
 * language, the blank template, file names, the zip that carries photos, and the invented doctor.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { isPlaceholderMobile } from "@/lib/messengers";
import { patternOf, QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import { blankBundle, writeQuickstart } from "./quickstart-convert";
import { fullFixture, minimalFixture } from "./quickstart-fixtures";
import { buildLayout, placedRows, rowText } from "./quickstart-layout";
import { assembleDocument } from "./quickstart-model";
import { OFFICE_CODECS } from "./quickstart-office";
import { readQuickstartUpload } from "./quickstart-read";
import { QuickstartRefusal, TEXT_FORMATS, type RawEntry } from "./quickstart-types";
import { parseXmlSafe } from "./quickstart-xml-safe";
import { openZip, writeZip } from "./quickstart-zip";

const zipReady = ((): boolean => {
  try {
    writeZip([]);
    return true;
  } catch {
    return false;
  }
})();
const ZIP_SKIP = zipReady ? false : "Stream B's quickstart-zip.ts is still a stub here; these tests run once it merges";

describe("fixtures", () => {
  it("the full fixture is valid for a new site, with no problem at all, and holds one value for every kind of key", () => {
    const bundle = fullFixture();
    const entries: RawEntry[] = [{ key: "_kind", locale: null, text: "restoria-quickstart", location: { format: "json" } }];
    for (const [key, value] of bundle.document.values) {
      if (typeof value === "string") entries.push({ key, locale: "el", text: value, location: { format: "json" } });
      else for (const locale of ["el", "en"] as const) entries.push({ key, locale, text: value[locale], location: { format: "json" } });
    }
    const { document, problems } = assembleDocument({ entries, photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(problems, []);
    assert.equal(document.values.size, bundle.document.values.size);
  });

  it("every catalogue field has a value in the full fixture, apart from the other-specialty", () => {
    const patterns = new Set([...fullFixture().document.values.keys()].map((key) => patternOf(key)));
    const missing = [...QUICKSTART_CATALOGUE.fields.keys()].filter((pattern) => !patterns.has(pattern));
    assert.deepEqual(missing, ["doctor.specialtyOther"]);
  });

  it("the doctor is invented, her mobile is not the example's placeholder, and the required keys D's e2e reads are there", () => {
    const { values } = fullFixture().document;
    assert.deepEqual(values.get("doctor.name"), { el: "Δρ. Θεοδώρα Μαυρίδη", en: "Dr. Theodora Mavridi" });
    assert.equal(isPlaceholderMobile(values.get("contact.mobile")), false);
    for (const key of ["doctor.name", "doctor.title", "doctor.bio", "contact.phone", "contact.email", "site.folder", "site.listName"]) assert.ok(values.has(key), key);
  });

  it("the five photos are real images of the stated type and size, and every photo field names one", async () => {
    const bundle = fullFixture();
    const expected: Record<string, string> = { "portrait.jpg": "jpeg", "cover.jpg": "jpeg", "logo.png": "png", "gallery-2.png": "png", "gallery-1.webp": "webp" };
    assert.deepEqual([...bundle.photos.keys()].sort(), Object.keys(expected).sort());
    for (const [name, photo] of bundle.photos) {
      const meta = await sharp(photo.bytes).metadata();
      assert.equal(meta.format, expected[name], name);
      assert.ok((meta.width ?? 0) > 0 && photo.bytes.length < 4000, `${name} is tiny`);
    }
    for (const [key, value] of bundle.document.values) {
      if (patternOf(key) && QUICKSTART_CATALOGUE.fields.get(patternOf(key)!)?.type === "photo") assert.ok(bundle.photos.has(value as string), key);
    }
  });

  it("each call gives a fresh copy, and the minimal fixture is the name and the specialty only", () => {
    const first = fullFixture();
    first.document.values.set("doctor.name", "changed");
    first.photos.get("portrait.jpg")!.bytes[0] = 0;
    assert.notEqual(fullFixture().document.values.get("doctor.name"), "changed");
    assert.equal(fullFixture().photos.get("portrait.jpg")!.bytes[0], 0xff);
    assert.deepEqual([...minimalFixture().document.values.keys()], ["doctor.name", "doctor.specialty"]);
    assert.equal(minimalFixture().photos.size, 0);
  });
});

describe("buildLayout", () => {
  it("renders choices, yes/no and closed as words of the labels language, in both languages", () => {
    for (const [labels, specialty, yes, closed] of [["el", "Δερματολόγος", "Ναι", "Κλειστό"], ["en", "Dermatologist", "Yes", "Closed"]] as const) {
      const rows = new Map(placedRows(buildLayout(fullFixture(), labels)).map(({ row }) => [row.key, row]));
      assert.equal(rowText(rows.get("doctor.specialty")!, "el"), specialty);
      assert.equal(rowText(rows.get("contact.whatsapp")!, "el"), yes);
      assert.equal(rowText(rows.get("hours.sunday")!, "el"), closed);
      assert.equal(rowText(rows.get("hours.monday")!, "el"), "09:00-15:00");
      assert.ok(rows.get("doctor.specialty")!.help.includes(labels === "el" ? "Επιλογές:" : "Choices:"));
      assert.ok(rows.get("doctor.specialty")!.values[0].choices!.includes(specialty));
    }
  });

  it("a translated field has two values, the rest one without a locale; a required field says so", () => {
    const rows = new Map(placedRows(buildLayout(blankBundle("el"), "el")).map(({ row }) => [row.key, row]));
    assert.deepEqual(rows.get("doctor.name")!.values.map((value) => value.locale), ["el", "en"]);
    assert.deepEqual(rows.get("contact.phone")!.values.map((value) => value.locale), [null]);
    assert.equal(rows.get("doctor.name")!.required, true);
    assert.equal(rows.get("contact.phone")!.required, false);
    assert.equal(rows.get("doctor.bio")!.values[0].multiline, true);
  });

  it("the blank template lists every group, the blank item counts and no value", () => {
    const layout = buildLayout(blankBundle("en"), "en");
    assert.deepEqual(layout.groups.map((group) => group.id), QUICKSTART_CATALOGUE.groups.map((group) => group.id));
    const keys = placedRows(layout).map(({ row }) => row.key);
    assert.ok(keys.includes("services.3.name") && !keys.includes("services.4.name"));
    assert.ok(keys.includes("services.1.faq.1.question"));
    assert.ok(keys.includes("about.expertise.3") && keys.includes("gallery.4.photo"));
    assert.ok(placedRows(layout).every(({ row }) => row.values.every((value) => value.text === "")));
    assert.equal(layout.title, "Restoria quickstart file");
    assert.deepEqual(layout.headerRows.map((row) => row.key), ["_kind", "_templateVersion", "_locales", "_labels", "_design"]);
    assert.ok(layout.columns.values.el.endsWith("[el]") && layout.columns.key.endsWith("[key]"));
  });

  it("a filled item beyond the blank count is shown, and a single-value repeat is one section of rows", () => {
    const bundle = fullFixture();
    bundle.document.values.set("services.5.name", { el: "Πέμπτη", en: "" });
    const layout = buildLayout(bundle, "el");
    const keys = placedRows(layout).map(({ row }) => row.key);
    assert.ok(keys.includes("services.4.name") && keys.includes("services.5.name") && !keys.includes("services.6.name"));
    const about = layout.groups.find((group) => group.id === "about")!;
    const expertise = about.sections.find((section) => section.id === "about.expertise")!;
    assert.deepEqual(expertise.rows.map((row) => row.label), ["Ειδίκευση 1", "Ειδίκευση 2", "Ειδίκευση 3"]);
    const nested = layout.groups.find((group) => group.id === "services")!.sections.find((section) => section.id === "services.1.faq.1");
    assert.equal(nested?.title, "Υπηρεσία 1 · Ερώτηση 1");
  });

  it("attaches a photo only to the row that names it, and marks read-only groups", () => {
    const layout = buildLayout(fullFixture(), "el", ["design"]);
    const rows = new Map(placedRows(layout).map(({ row }) => [row.key, row]));
    assert.equal(rows.get("doctor.portrait")!.photo?.name, "portrait.jpg");
    assert.equal(rows.get("contact.phone")!.photo, undefined);
    assert.equal(rows.get("design.style")!.readOnly, true);
    assert.equal(rows.get("doctor.name")!.readOnly, undefined);
  });

  it("the template's words use the formal «εσείς» and never ask for a password", () => {
    const greek = buildLayout(blankBundle("el"), "el").instructions.join(" ");
    assert.match(greek, /Συμπληρώστε/);
    assert.match(greek, /Μη γράφετε ποτέ κωδικούς/);
    assert.doesNotMatch(greek, /Συμπλήρωσε |Γράψε /);
  });
});

/** The full fixture without photos (a text-only run needs no zip). */
function textOnlyFixture() {
  const bundle = fullFixture();
  bundle.photos.clear();
  for (const key of [...bundle.document.values.keys()]) if (patternOf(key) && QUICKSTART_CATALOGUE.fields.get(patternOf(key)!)?.type === "photo") bundle.document.values.delete(key);
  return bundle;
}

const xmlReady = ((): boolean => {
  try {
    parseXmlSafe("<a/>", { format: "xml", deadline: Date.now() + 1000 });
    return true;
  } catch {
    return false;
  }
})();

describe("the design tick, the languages and the design header row (review of Stream A)", () => {
  it("buildLayout keeps the design group and its header row by default and when true, and leaves both out when includeDesign is false", () => {
    for (const options of [undefined, { includeDesign: true }]) {
      const layout = buildLayout(fullFixture(), "el", [], options);
      assert.ok(layout.groups.some((group) => group.id === "design"));
      assert.ok(layout.headerRows.some((row) => row.key === "_design"));
    }
    const without = buildLayout(fullFixture(), "el", [], { includeDesign: false });
    assert.ok(!without.groups.some((group) => group.id === "design"));
    assert.ok(!placedRows(without).some(({ row }) => row.key.startsWith("design.")));
    assert.ok(!without.headerRows.some((row) => row.key === "_design"));
    assert.deepEqual(without.header.design, {});
    assert.deepEqual(without.groups.map((group) => group.id), QUICKSTART_CATALOGUE.groups.map((group) => group.id).filter((id) => id !== "design"));
  });

  it("the design group is the last group of the catalogue and of every layout", () => {
    assert.equal(buildLayout(blankBundle("en"), "en").groups.at(-1)?.id, "design");
  });

  it("writeQuickstart leaves the design out of every text format when includeDesign is false, and keeps it when true or absent", async () => {
    const formats = TEXT_FORMATS.filter((format) => xmlReady || format !== "xml");
    for (const format of formats) {
      for (const [includeDesign, expected] of [[false, false], [true, true], [undefined, true]] as const) {
        const written = await writeQuickstart(textOnlyFixture(), { format, labels: "el", includeDesign });
        const outcome = await readQuickstartUpload({ file: { name: written.fileName, data: Buffer.from(written.bytes).toString("base64") } }, { purpose: "convert", uiLanguage: "el" });
        assert.equal(outcome.refused, false, format);
        const keys = [...outcome.bundle.document.values.keys()];
        assert.equal(keys.some((key) => key.startsWith("design.")), expected, `${format} includeDesign=${String(includeDesign)}`);
        assert.equal(outcome.bundle.document.header.design.style, expected ? "gold" : undefined, `${format} header design`);
        if (["csv", "tsv", "txt", "md"].includes(format)) {
          assert.equal(new TextDecoder().decode(written.bytes).includes("Επιλογές εμφάνισης"), expected, `${format}: the group's name is only in the file when included`);
        }
      }
    }
  });

  it("the blank template without the design has no design words in a csv", async () => {
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    assert.ok(text((await writeQuickstart(blankBundle("el"), { format: "csv", labels: "el" })).bytes).includes("design.style"));
    assert.ok(!text((await writeQuickstart(blankBundle("el"), { format: "csv", labels: "el", includeDesign: false })).bytes).includes("design"));
  });

  it("the header carries the document's languages (falling back to Greek and English) and the _design row is written empty", () => {
    const greekOnly = fullFixture();
    greekOnly.document.header = { ...greekOnly.document.header, locales: ["el"] };
    const layout = buildLayout(greekOnly, "el");
    assert.deepEqual(layout.header.locales, ["el"]);
    assert.equal(layout.headerRows.find((row) => row.key === "_locales")?.text, "el");
    assert.equal(layout.headerRows.find((row) => row.key === "_design")?.text, "");
    const none = fullFixture();
    none.document.header = { ...none.document.header, locales: [] };
    assert.deepEqual(buildLayout(none, "en").header.locales, ["el", "en"]);
  });

  it("a Greek-only site's languages come back from every text format", async () => {
    for (const format of TEXT_FORMATS.filter((candidate) => xmlReady || candidate !== "xml")) {
      const bundle = textOnlyFixture();
      bundle.document.header = { ...bundle.document.header, locales: ["el"] };
      const written = await writeQuickstart(bundle, { format, labels: "en" });
      const outcome = await readQuickstartUpload({ file: { name: written.fileName, data: Buffer.from(written.bytes).toString("base64") } }, { purpose: "convert", uiLanguage: "en" });
      assert.deepEqual(outcome.bundle.document.header.locales, ["el"], format);
      assert.equal(outcome.bundle.document.header.labels, "en", format);
    }
  });
});

describe("writeQuickstart", () => {
  const NOW = new Date("2026-03-04T12:00:00Z");

  it("names the file <slug|quickstart>-<date>.<ext> in ASCII", async () => {
    const withSlug = await writeQuickstart(minimalFixture(), { format: "md", labels: "el", now: NOW });
    assert.equal(withSlug.fileName, "quickstart-2026-03-04.md");
    assert.equal(withSlug.mime, "text/markdown; charset=utf-8");
    const bundle = minimalFixture();
    bundle.document.values.set("site.folder", "Dr-Mavridi-Ä!");
    const yaml = await writeQuickstart(bundle, { format: "yaml", labels: "en", now: NOW });
    assert.equal(yaml.fileName, "dr-mavridi-2026-03-04.yaml", "letters outside a-z, digits and hyphens are dropped from the folder name");
  });

  it("with no photos the answer is the data file itself, in the right type, in the right labels language", async () => {
    const english = await writeQuickstart(blankBundle("en"), { format: "json", labels: "en", now: NOW });
    assert.equal(english.mime, "application/json; charset=utf-8");
    assert.equal(JSON.parse(new TextDecoder().decode(english.bytes)).labels, "en");
    assert.match(new TextDecoder().decode(english.bytes), /Doctor's full name/);
  });

  it("an office format with no codec registered is refused as unavailable", { skip: Object.keys(OFFICE_CODECS).length > 0 }, async () => {
    await assert.rejects(writeQuickstart(minimalFixture(), { format: "docx", labels: "el" }), (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "unknown_format");
  });

  it("a text format with photos answers a zip holding the file and photos/<name>", { skip: ZIP_SKIP }, async () => {
    const written = await writeQuickstart(fullFixture(), { format: "toml", labels: "el", now: NOW });
    assert.equal(written.fileName, "dr-mavridi-2026-03-04.zip");
    assert.equal(written.mime, "application/zip");
    const zip = openZip(written.bytes, Date.now() + 10_000);
    assert.deepEqual(zip.entries.map((entry) => entry.name).sort(), ["dr-mavridi-2026-03-04.toml", "photos/cover.jpg", "photos/gallery-1.webp", "photos/gallery-2.png", "photos/logo.png", "photos/portrait.jpg"]);
    assert.deepEqual(Buffer.from(zip.read("photos/logo.png")), Buffer.from(fullFixture().photos.get("logo.png")!.bytes));
  });
});
