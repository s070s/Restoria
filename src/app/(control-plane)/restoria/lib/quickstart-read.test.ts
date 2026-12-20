/**
 * Reading an upload (RS-QUICKSTART-FILE, plan §4.2, §4.4): caps before decoding, extension against signature, photo
 * merging, a zip picked alone, the purposes, the deadline.
 */
import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { randomBytes } from "node:crypto";
import { QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import { writeQuickstart } from "./quickstart-convert";
import { fullFixture, minimalFixture } from "./quickstart-fixtures";
import { assembleDocument, itemRequirementProblems, refusal } from "./quickstart-model";
import { budgetedZip, generatedPhotoName, isSafePhotoName, mergePhotos, readQuickstartUpload, type PhotoCheck } from "./quickstart-read";
import { QUICKSTART_LIMITS, QuickstartRefusal, type QuickstartPhoto, type QuickstartUpload, type SafeZip } from "./quickstart-types";
import { writeZip } from "./quickstart-zip";

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
const base64 = (value: string | Uint8Array): string => Buffer.from(value).toString("base64");
const CSV = "Κλειδί [key];Πεδίο [label];Τιμή (EL) [el]\n_kind;Είδος;restoria-quickstart\ndoctor.name;Όνομα;Άννα\ndoctor.specialty;Ειδικότητα;Δερματολόγος\n";
const upload = (name: string, data: string | Uint8Array, more: Partial<QuickstartUpload> = {}): QuickstartUpload => ({ file: { name, data: base64(data) }, ...more });
const read = (value: QuickstartUpload, purpose: "create" | "update" | "convert" = "create", uiLanguage: "el" | "en" = "el") => readQuickstartUpload(value, { purpose, uiLanguage });
const codes = (outcome: Awaited<ReturnType<typeof read>>) => outcome.problems.map((problem) => problem.code);

const zipReady = ((): boolean => {
  try {
    writeZip([]);
    return true;
  } catch {
    return false;
  }
})();
const ZIP_SKIP = zipReady ? false : "Stream B's quickstart-zip.ts is still a stub here; these tests run once it merges";
const PHOTO = fullFixture().photos.get("portrait.jpg")!.bytes;
const PNG = fullFixture().photos.get("logo.png")!.bytes;

describe("readQuickstartUpload: the file", () => {
  it("reads a csv into a bundle", async () => {
    const outcome = await read(upload("a.csv", CSV));
    assert.equal(outcome.refused, false);
    assert.equal(outcome.format, "csv");
    assert.deepEqual(outcome.bundle.document.values.get("doctor.name"), { el: "Άννα", en: "" });
  });

  it("checks the size of the base64 text before decoding it (invalid base64 over the cap is too large, not bad)", async () => {
    const oversized = "!".repeat(Math.ceil(((QUICKSTART_LIMITS.maxFileBytes + 10) * 4) / 3));
    const outcome = await read({ file: { name: "a.csv", data: oversized } });
    assert.deepEqual(codes(outcome), ["too_large"]);
    assert.equal(outcome.refused, true);
    assert.equal(outcome.problems[0].message, "Το αρχείο είναι μεγαλύτερο από 25 MB.");
  });

  it("refuses a text file over the text cap and a base64 body that is not base64", async () => {
    assert.deepEqual(codes(await read(upload("a.csv", new Uint8Array(QUICKSTART_LIMITS.maxTextBytes + 1).fill(65)))), ["too_large"]);
    assert.deepEqual(codes(await read({ file: { name: "a.csv", data: "not*base64!" } })), ["bad_syntax"]);
  });

  it("accepts a data URL prefix and line breaks in the base64", async () => {
    const data = `data:text/csv;base64,${base64(CSV).replace(/(.{20})/g, "$1\n")}`;
    assert.equal((await read({ file: { name: "a.csv", data } })).refused, false);
  });

  it("refuses an extension that disagrees with the first bytes, naming both", async () => {
    const pdfAsDocx = await read(upload("a.docx", "%PDF-1.7 ..."));
    assert.deepEqual(codes(pdfAsDocx), ["wrong_format"]);
    const zipAsCsv = await read(upload("a.csv", new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])));
    assert.deepEqual(codes(zipAsCsv), ["wrong_format"]);
    assert.match(zipAsCsv.problems[0].message, /\.csv/);
    assert.match(zipAsCsv.problems[0].message, /zip/);
    const textAsXls = await read(upload("a.xls", "just text"));
    assert.deepEqual(codes(textAsXls), ["wrong_format"]);
  });

  it("names what a text file with an office extension is in the editor's language, with no English word inside the Greek sentence", async () => {
    const greek = (await read(upload("a.docx", "just text"))).problems[0].message;
    assert.match(greek, /είναι απλό κείμενο\.$/);
    assert.doesNotMatch(greek, /\btext\b/);
    const english = (await read(upload("a.docx", "just text"), "create", "en")).problems[0].message;
    assert.match(english, /its content is plain text\.$/);
  });

  it("refuses an unknown extension and macro-enabled files", async () => {
    assert.deepEqual(codes(await read(upload("a.exe", "x"))), ["unknown_format"]);
    for (const name of ["a.docm", "a.xlsm", "a.xlsb"]) assert.deepEqual(codes(await read(upload(name, "x"))), ["macro"], name);
  });

  it("refuses file names that are empty or hold control characters, and drops folders from a name", async () => {
    assert.deepEqual(codes(await read(upload("a\u0000b.csv", CSV))), ["unsafe_name"]);
    assert.deepEqual(codes(await read(upload("  ", CSV))), ["unsafe_name"]);
    assert.equal((await read(upload("C:\\Users\\x\\..\\a.csv", CSV))).refused, false);
  });

  it("says in the editor's language what is wrong", async () => {
    const outcome = await read(upload("a.exe", "x"), "create", "en");
    assert.match(outcome.problems[0].message, /not one of the quickstart file formats/);
  });

  it("refuses a format whose codec is not registered, saying so", async () => {
    const { OFFICE_CODECS } = await import("./quickstart-office");
    if (OFFICE_CODECS.docx) return;
    const outcome = await read(upload("a.docx", new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])));
    assert.deepEqual(codes(outcome), ["unknown_format"]);
  });
});

describe("readQuickstartUpload: purposes", () => {
  it("a create refuses a file with no name, a conversion reads it and still lists the problem", async () => {
    const noName = "Κλειδί [key];Πεδίο [label];Τιμή (EL) [el]\ncontact.phone;Τηλέφωνο;210 555 0100\n";
    const create = await read(upload("a.csv", noName), "create");
    assert.equal(create.refused, true);
    assert.ok(codes(create).includes("required_missing"));
    const convert = await read(upload("a.csv", noName), "convert");
    assert.equal(convert.refused, false);
    assert.ok(codes(convert).includes("required_missing"));
  });

  it("a conversion still refuses a file it cannot read", async () => {
    assert.equal((await read(upload("a.csv", new Uint8Array([65, 0, 66])), "convert")).refused, true);
  });

  it("an update does not need the name and specialty", async () => {
    const outcome = await read(upload("a.csv", "Κλειδί [key];Πεδίο [label];Τιμή (EL) [el]\ncontact.phone;Τηλέφωνο;210 555 0100\n"), "update");
    assert.equal(outcome.refused, false);
  });

  it("a conversion drops an unknown key with a warning", async () => {
    const outcome = await read(upload("a.csv", `${CSV}doctor.shoe;Παπούτσι;42\n`), "convert");
    assert.ok(codes(outcome).includes("unknown_key"));
    assert.ok(![...outcome.bundle.document.values.keys()].includes("doctor.shoe"));
  });
});

describe("readQuickstartUpload: the deadline", () => {
  it("refuses with too_slow when the time is up after the codec has read", async () => {
    let calls = 0;
    const clock = mock.method(Date, "now", () => (calls++ === 0 ? 0 : 10 ** 12));
    try {
      const outcome = await read(upload("a.csv", CSV));
      assert.deepEqual(codes(outcome), ["too_slow"]);
      assert.equal(outcome.refused, true);
    } finally {
      clock.mock.restore();
    }
  });
});

describe("readQuickstartUpload: photos", { skip: ZIP_SKIP }, () => {
  const photoCsv = (name: string, extra = "") => `${CSV}doctor.portrait;Πορτρέτο;${name}\n${extra}`;

  it("takes a photo from picked files, matching the name without caring about case or folders", async () => {
    const outcome = await read(upload("a.csv", photoCsv("Portrait.JPG"), { photos: [{ name: "photos/portrait.jpg", data: base64(PHOTO) }] }));
    assert.deepEqual(codes(outcome), []);
    assert.deepEqual([...outcome.bundle.photos.keys()], ["Portrait.JPG"]);
    assert.deepEqual(Buffer.from(outcome.bundle.photos.get("Portrait.JPG")!.bytes), Buffer.from(PHOTO));
    assert.equal(outcome.bundle.photos.get("Portrait.JPG")!.mime, "image/jpeg");
  });

  it("a photo in the zip beats a picked photo with the same name (zip, then picked files)", async () => {
    const zip = writeZip([{ name: "photos/portrait.jpg", data: PHOTO }]);
    const outcome = await read(upload("a.csv", photoCsv("portrait.jpg"), { zip: { name: "p.zip", data: base64(zip) }, photos: [{ name: "portrait.jpg", data: base64(PNG) }] }));
    assert.deepEqual(Buffer.from(outcome.bundle.photos.get("portrait.jpg")!.bytes), Buffer.from(PHOTO));
    assert.deepEqual(codes(outcome), ["photo_unused"], "the shadowed picked file has other bytes: said once (plan R14), not once more as an unused file");
    const same = await read(upload("a.csv", photoCsv("portrait.jpg"), { zip: { name: "p.zip", data: base64(zip) }, photos: [{ name: "portrait.jpg", data: base64(PHOTO) }] }));
    assert.deepEqual(codes(same), [], "the same bytes under one name are one photo");
  });

  it("a named photo that is missing is a warning and the field is emptied; a photo nobody names is a warning too", async () => {
    const outcome = await read(upload("a.csv", photoCsv("gone.jpg"), { photos: [{ name: "spare.png", data: base64(PNG) }] }));
    assert.equal(outcome.refused, false);
    assert.deepEqual(codes(outcome).sort(), ["photo_missing", "photo_unused"]);
    assert.equal(outcome.bundle.document.values.get("doctor.portrait"), "");
    assert.equal(outcome.bundle.photos.size, 0);
    assert.ok(outcome.problems.every((problem) => problem.severity === "warning"));
  });

  it("a file that is not an image, a SVG and a picked file of another type are warnings, never a refusal", async () => {
    const outcome = await read(upload("a.csv", photoCsv("fake.jpg"), { photos: [{ name: "fake.jpg", data: base64("not an image") }, { name: "x.svg", data: base64("<svg onload='x'/>") }] }));
    assert.equal(outcome.refused, false);
    assert.ok(codes(outcome).includes("photo_unreadable"));
    assert.equal(outcome.bundle.photos.size, 0);
  });

  it("a picked photo over the size cap is skipped with a warning, decided before decoding", async () => {
    const huge = "A".repeat(Math.ceil(((QUICKSTART_LIMITS.maxPhotoBytes + 10) * 4) / 3));
    const outcome = await read(upload("a.csv", photoCsv("big.jpg"), { photos: [{ name: "big.jpg", data: huge }] }));
    assert.ok(codes(outcome).includes("photo_too_large"));
    assert.equal(outcome.refused, false);
  });
});

describe("readQuickstartUpload: a zip picked alone", { skip: ZIP_SKIP }, () => {
  it("finds the one data file in it and takes the photos from the same zip", async () => {
    const written = await writeQuickstart(fullFixture(), { format: "csv", labels: "el" });
    assert.match(written.fileName, /\.zip$/);
    const outcome = await read(upload(written.fileName, written.bytes));
    assert.equal(outcome.refused, false);
    assert.equal(outcome.format, "csv");
    assert.equal(outcome.bundle.photos.size, 5);
    assert.deepEqual(codes(outcome), []);
  });

  it("works for any text format, with the photos in a folder of the zip", async () => {
    const zip = writeZip([{ name: "data/dr.json", data: new TextEncoder().encode(JSON.stringify({ values: { "doctor.name": "Άννα", "doctor.specialty": "Δερματολόγος", "doctor.portrait": "me.jpg" } })) }, { name: "images/me.jpg", data: PHOTO }]);
    const outcome = await read(upload("client.zip", zip));
    assert.equal(outcome.format, "json");
    assert.ok(outcome.bundle.photos.has("me.jpg"));
  });

  it("refuses a zip with no data file, and a zip with several", async () => {
    const none = await read(upload("a.zip", writeZip([{ name: "photos/a.jpg", data: PHOTO }, { name: "notes.rtf", data: bytesOf("x") }])));
    assert.deepEqual(codes(none), ["unknown_format"]);
    const several = await read(upload("a.zip", writeZip([{ name: "one.csv", data: bytesOf(CSV) }, { name: "two.json", data: bytesOf("{}") }])));
    assert.deepEqual(codes(several), ["wrong_format"]);
    assert.match(several.problems[0].message, /one\.csv, two\.json/);
    assert.equal(several.refused, true);
  });

  it("refuses a zip that is not a zip", async () => {
    const outcome = await read(upload("a.zip", new Uint8Array([1, 2, 3, 4, 5, 6])));
    assert.equal(outcome.refused, true);
  });

  it("the minimal fixture survives a zip too", async () => {
    const written = await writeQuickstart({ ...minimalFixture(), photos: new Map([["x.png", { name: "x.png", mime: "image/png", bytes: PNG }]]) }, { format: "yaml", labels: "en" });
    const outcome = await read(upload(written.fileName, written.bytes));
    assert.equal(outcome.refused, false);
    assert.ok(codes(outcome).includes("photo_unused"));
  });
});

describe("mergePhotos: pictures embedded in an office file (Stream B's contract)", { skip: ZIP_SKIP }, () => {
  const document = (values: [string, string][]) => ({ header: fullFixture().document.header, values: new Map(values) });
  const embedded = (name: string, forKey: string, bytes: Uint8Array) => ({ name, bytes, forKey, location: { format: "docx" as const } });

  it("an unnamed picture, named <key>.<ext> by the codec, is kept under the name the field holds", async () => {
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const doc = document([["doctor.portrait", "doctor.portrait.jpg"]]);
    const photos = await mergePhotos(doc, [embedded("doctor.portrait.jpg", "doctor.portrait", PHOTO)], new Map(), "el", problems);
    assert.deepEqual([...photos.keys()], ["doctor.portrait.jpg"]);
    assert.deepEqual(problems, []);
  });

  it("a picture for an empty field names the field after itself", async () => {
    const doc = document([["practice.logo", ""]]);
    const photos = await mergePhotos(doc, [embedded("logo.png", "practice.logo", PNG)], new Map(), "el", []);
    assert.equal(doc.values.get("practice.logo"), "logo.png");
    assert.equal(photos.get("logo.png")?.mime, "image/png");
  });

  it("an embedded picture beats a file of the same name in the zip, and a picture for no photo field is only a spare", async () => {
    const doc = document([["doctor.portrait", "me.jpg"]]);
    const pool = new Map([["me.jpg", { name: "me.jpg", load: () => PNG }]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const photos = await mergePhotos(doc, [embedded("me.jpg", "doctor.portrait", PHOTO), embedded("stray.png", "doctor.name", PNG)], pool, "el", problems);
    assert.deepEqual(Buffer.from(photos.get("me.jpg")!.bytes), Buffer.from(PHOTO));
    // The pooled file has other bytes than the embedded picture (plan R14: said once), and the stray picture names no field.
    assert.deepEqual(problems.map((problem) => problem.code), ["photo_unused", "photo_unused"]);
  });
});

// ---- the review of Stream A: these run without Stream B's modules (the photo check is passed in) ----

/** A stand-in for Stream B's photo check: a JPEG (FF D8) is accepted, anything else is refused as unreadable. */
function fakeCheck(calls: string[] = []): PhotoCheck {
  return async (name, bytes): Promise<QuickstartPhoto> => {
    calls.push(name);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return { name, bytes, mime: "image/jpeg" };
    throw new QuickstartRefusal([refusal("el", "photo_unreadable", "not an image")]);
  };
}
const JPEG = (marker: number): Uint8Array => new Uint8Array([0xff, 0xd8, 0xff, marker, 1, 2, 3]);
const NOT_AN_IMAGE = new Uint8Array([1, 2, 3, 4]);
const pooled = (name: string, bytes: Uint8Array) => ({ name, load: () => bytes });
const documentOf = (values: [string, string][]) => ({ header: fullFixture().document.header, values: new Map<string, string>(values) });
const poolOf = (...photos: ReturnType<typeof pooled>[]) => new Map(photos.map((photo) => [photo.name.toLowerCase(), photo]));
const embeddedPhoto = (name: string, forKey: string | undefined, bytes: Uint8Array) => ({ name, bytes, ...(forKey ? { forKey } : {}), location: { format: "docx" as const } });
const codeList = (problems: { code: string }[]) => problems.map((problem) => problem.code);

describe("mergePhotos: a conversion keeps the name of a missing or rejected photo (review of Stream A)", () => {
  it("a missing photo keeps its name in the field with a warning only, an import empties the field", async () => {
    for (const purpose of ["convert", "create"] as const) {
      const document = documentOf([["doctor.portrait", "gone.jpg"]]);
      const problems: Parameters<typeof mergePhotos>[4] = [];
      const photos = await mergePhotos(document, [], new Map(), "el", problems, { purpose, check: fakeCheck() });
      assert.equal(photos.size, 0);
      assert.equal(document.values.get("doctor.portrait"), purpose === "convert" ? "gone.jpg" : "", purpose);
      assert.deepEqual(codeList(problems), ["photo_missing"]);
      assert.equal(problems[0].severity, "warning");
    }
  });

  it("a rejected photo keeps its name in a conversion too, and says why", async () => {
    for (const purpose of ["convert", "update"] as const) {
      const document = documentOf([["doctor.portrait", "fake.jpg"]]);
      const problems: Parameters<typeof mergePhotos>[4] = [];
      const photos = await mergePhotos(document, [], poolOf(pooled("fake.jpg", NOT_AN_IMAGE)), "el", problems, { purpose, check: fakeCheck() });
      assert.equal(photos.size, 0);
      assert.equal(document.values.get("doctor.portrait"), purpose === "convert" ? "fake.jpg" : "", purpose);
      assert.ok(problems.every((problem) => problem.severity === "warning"));
      assert.ok(codeList(problems).includes("photo_unreadable"));
    }
  });

  it("through the reader: a converted file whose photo is not sent keeps the name and is not refused", async () => {
    const csv = `${CSV}doctor.portrait;Πορτρέτο;gone.jpg\n`;
    const converted = await read(upload("a.csv", csv), "convert");
    assert.equal(converted.refused, false);
    assert.equal(converted.bundle.document.values.get("doctor.portrait"), "gone.jpg");
    assert.deepEqual(codes(converted), ["photo_missing"]);
    const imported = await read(upload("a.csv", csv), "create");
    assert.equal(imported.bundle.document.values.get("doctor.portrait"), "");
  });
});

describe("the item requirements run after the photos (review of Stream A)", () => {
  it("a picture embedded in an empty gallery photo field counts for its item", async () => {
    const entries = [{ key: "gallery.1.caption", locale: "el" as const, text: "Λεζάντα", location: { format: "docx" as const, row: 7 } }, { key: "gallery.1.photo", locale: "el" as const, text: "", location: { format: "docx" as const, row: 8 } }];
    const raw = { entries: [{ key: "_kind", locale: null, text: "restoria-quickstart", location: { format: "docx" as const } }, ...entries], photos: [embeddedPhoto("room.jpg", "gallery.1.photo", JPEG(1))], problems: [] };
    const early = assembleDocument(raw, QUICKSTART_CATALOGUE, "create", "el");
    assert.ok(codeList(early.problems).includes("required_missing"), "judged before the photos, the item looks incomplete (and is dropped)");
    const { document, problems } = assembleDocument(raw, QUICKSTART_CATALOGUE, "create", "el", { deferItemChecks: true });
    assert.ok(!problems.some((problem) => problem.code === "required_missing" && problem.key?.startsWith("gallery.")), "assembleDocument leaves the item checks to the reader when asked to");
    const found = await mergePhotos(document, raw.photos, new Map(), "el", problems, { purpose: "create", check: fakeCheck() });
    assert.equal(document.values.get("gallery.1.photo"), "room.jpg");
    assert.deepEqual([...found.keys()], ["room.jpg"]);
    const after = itemRequirementProblems(document.values, QUICKSTART_CATALOGUE, "create", "el", raw.entries);
    assert.deepEqual(after, []);
    assert.ok(document.values.has("gallery.1.caption"));
  });

  it("an item whose picture was rejected is warned and dropped after the photos, with its picture", async () => {
    const entries = [{ key: "gallery.1.caption", locale: "el" as const, text: "Λεζάντα", location: { format: "docx" as const, row: 7 } }];
    const raw = { entries, photos: [embeddedPhoto("room.jpg", "gallery.1.photo", NOT_AN_IMAGE)], problems: [] };
    const { document, problems } = assembleDocument(raw, QUICKSTART_CATALOGUE, "create", "el", { deferItemChecks: true });
    await mergePhotos(document, raw.photos, new Map(), "el", problems, { purpose: "create", check: fakeCheck() });
    const after = itemRequirementProblems(document.values, QUICKSTART_CATALOGUE, "create", "el", raw.entries);
    assert.deepEqual(after.map((problem) => `${problem.code}:${problem.severity}:${problem.key}`), ["required_missing:warning:gallery.1.photo"]);
    assert.ok(![...document.values.keys()].some((key) => key.startsWith("gallery.1.")));
  });
});

describe("photo names are never paths (review of Stream A, M9 and the contract notes of Stream B)", () => {
  it("the safety rule: no :*?\"<>| , separators, .., reserved Windows names, trailing dot or space", () => {
    const unsafe = ["a:b.jpg", "a*.jpg", "a?.jpg", 'a"b.jpg', "a<b.jpg", "a>.jpg", "a|b.jpg", "con.jpg", "NUL", "Com1.png", "lpt9.jpg", "aux.tar.gz", "a.jpg.", "a.jpg ", " a.jpg", "a/b.jpg", "a\\b.jpg", "..", "a..b.jpg", "", "a\u0001.jpg"];
    for (const name of unsafe) assert.equal(isSafePhotoName(name), false, JSON.stringify(name));
    for (const name of ["portrait.jpg", "Φωτογραφία 1.jpg", "console.jpg", "com10.jpg", "a.b.jpg", "gallery-2.png"]) assert.equal(isSafePhotoName(name), true, name);
  });

  it("a generated name is ASCII, safe, from the site's own photo-name rules, and never repeats", () => {
    const taken = new Set<string>();
    const names = ["a?.jpg", "a*.jpg", "con.jpg", "nul", "Φ?.png"].map((name) => generatedPhotoName(name, taken));
    for (const name of names) {
      assert.match(name, /^[a-z0-9.-]+$/);
      assert.equal(isSafePhotoName(name), true, name);
    }
    assert.equal(new Set(names).size, names.length);
    assert.equal(names[0], "a.jpg");
    assert.equal(names[2], "foto-con.jpg");
  });

  it("`a?.jpg` and `con.jpg` named by fields are renamed, the field follows, and each rename is a warning", async () => {
    const document = documentOf([["gallery.1.photo", "a?.jpg"], ["gallery.2.photo", "con.jpg"], ["doctor.portrait", "me.jpg"]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const calls: string[] = [];
    const photos = await mergePhotos(document, [], poolOf(pooled("a?.jpg", JPEG(1)), pooled("con.jpg", JPEG(2)), pooled("me.jpg", JPEG(3))), "el", problems, { purpose: "create", check: fakeCheck(calls) });
    assert.deepEqual([...photos.keys()].sort(), ["a.jpg", "foto-con.jpg", "me.jpg"]);
    assert.equal(document.values.get("gallery.1.photo"), "a.jpg");
    assert.equal(document.values.get("gallery.2.photo"), "foto-con.jpg");
    assert.equal(document.values.get("doctor.portrait"), "me.jpg");
    assert.deepEqual(codeList(problems), ["unsafe_name", "unsafe_name"]);
    assert.ok(problems.every((problem) => problem.severity === "warning"));
    assert.match(problems[0].message, /a\?\.jpg.*a\.jpg/);
    assert.deepEqual(calls.sort(), ["a.jpg", "foto-con.jpg", "me.jpg"], "the check sees the safe name, never the original");
    assert.deepEqual(Buffer.from(photos.get("a.jpg")!.bytes), Buffer.from(JPEG(1)));
  });

  it("two fields naming the same unsafe photo get one rename and one warning", async () => {
    const document = documentOf([["gallery.1.photo", "a?.jpg"], ["gallery.2.photo", "a?.jpg"]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const photos = await mergePhotos(document, [], poolOf(pooled("a?.jpg", JPEG(1))), "el", problems, { check: fakeCheck() });
    assert.deepEqual([...photos.keys()], ["a.jpg"]);
    assert.equal(document.values.get("gallery.2.photo"), "a.jpg");
    assert.deepEqual(codeList(problems), ["unsafe_name"]);
  });

  it("the name of an embedded picture is text from the file: a path in it is cut to a plain name, an unsafe one is renamed", async () => {
    const document = documentOf([["doctor.portrait", ""], ["practice.logo", ""], ["media.audiobook.cover", ""]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const photos = await mergePhotos(document, [
      embeddedPhoto("../../etc/evil.jpg", "doctor.portrait", JPEG(1)),
      embeddedPhoto("C:\\Windows\\con.jpg", "practice.logo", JPEG(2)),
      embeddedPhoto("x\u0000y.jpg", "media.audiobook.cover", JPEG(3)),
    ], new Map(), "el", problems, { check: fakeCheck() });
    assert.equal(document.values.get("doctor.portrait"), "evil.jpg");
    assert.equal(document.values.get("practice.logo"), "foto-con.jpg");
    assert.equal(document.values.get("media.audiobook.cover"), "media.audiobook.cover.jpg", "a name with a control character falls back to <key>.jpg");
    assert.ok([...photos.keys()].every((name) => isSafePhotoName(name)));
  });

  it("every embedded picture goes through the photo check before it is used: a JPEG that is no image is a warning, the field stays empty", async () => {
    const document = documentOf([["doctor.portrait", ""], ["practice.logo", ""]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const calls: string[] = [];
    const photos = await mergePhotos(document, [embeddedPhoto("p.jpg", "doctor.portrait", NOT_AN_IMAGE), embeddedPhoto("l.jpg", "practice.logo", JPEG(1))], new Map(), "el", problems, { check: fakeCheck(calls) });
    assert.deepEqual(calls.sort(), ["l.jpg", "p.jpg"]);
    assert.deepEqual([...photos.keys()], ["l.jpg"]);
    assert.equal(document.values.get("doctor.portrait"), "");
    assert.equal(document.values.get("practice.logo"), "l.jpg");
    assert.deepEqual(codeList(problems), ["photo_unreadable"]);
    assert.equal(problems[0].severity, "warning");
    assert.equal(problems[0].key, "doctor.portrait");
  });

  it("a stray embedded picture is checked when a field names it, and a rejected one is a warning", async () => {
    const document = documentOf([["doctor.portrait", "stray.jpg"]]);
    const calls: string[] = [];
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const photos = await mergePhotos(document, [embeddedPhoto("stray.jpg", undefined, NOT_AN_IMAGE)], new Map(), "el", problems, { check: fakeCheck(calls) });
    assert.deepEqual(calls, ["stray.jpg"]);
    assert.equal(photos.size, 0);
    assert.ok(codeList(problems).includes("photo_unreadable"));
  });
});

describe("the same photo name with different bytes (plan R14, review of Stream A)", () => {
  it("an embedded picture and a pooled file of one name with other bytes: the embedded wins, a warning says so", async () => {
    const document = documentOf([["doctor.portrait", "me.jpg"]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const photos = await mergePhotos(document, [embeddedPhoto("me.jpg", "doctor.portrait", JPEG(1))], poolOf(pooled("me.jpg", JPEG(2))), "el", problems, { check: fakeCheck() });
    assert.deepEqual(Buffer.from(photos.get("me.jpg")!.bytes), Buffer.from(JPEG(1)));
    assert.deepEqual(codeList(problems), ["photo_unused"]);
    assert.match(problems[0].message, /δύο φορές με διαφορετικό περιεχόμενο/);
  });

  it("the same bytes under one name are one photo, no warning", async () => {
    const document = documentOf([["doctor.portrait", "me.jpg"]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    await mergePhotos(document, [embeddedPhoto("me.jpg", "doctor.portrait", JPEG(1))], poolOf(pooled("me.jpg", JPEG(1))), "el", problems, { check: fakeCheck() });
    assert.deepEqual(problems, []);
  });

  it("a stray embedded picture whose name is already in the pool with other bytes is warned too, and the first stays", async () => {
    const document = documentOf([["doctor.portrait", "me.jpg"]]);
    const problems: Parameters<typeof mergePhotos>[4] = [];
    const photos = await mergePhotos(document, [embeddedPhoto("ME.jpg", undefined, JPEG(2))], poolOf(pooled("me.jpg", JPEG(1))), "el", problems, { check: fakeCheck() });
    assert.deepEqual(Buffer.from(photos.get("me.jpg")!.bytes), Buffer.from(JPEG(1)));
    assert.deepEqual(codeList(problems), ["photo_unused"]);
  });
});

describe("time and size across photos and zips (review of Stream A)", () => {
  it("the deadline is looked at between photos: one already gone refuses the read as too slow", async () => {
    const document = documentOf([["gallery.1.photo", "a.jpg"], ["gallery.2.photo", "b.jpg"]]);
    await assert.rejects(
      mergePhotos(document, [], poolOf(pooled("a.jpg", JPEG(1)), pooled("b.jpg", JPEG(2))), "el", [], { check: fakeCheck(), deadline: Date.now() - 1000 }),
      (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "too_slow",
    );
    const live = await mergePhotos(document, [], poolOf(pooled("a.jpg", JPEG(1)), pooled("b.jpg", JPEG(2))), "el", [], { check: fakeCheck(), deadline: Date.now() + 60_000 });
    assert.equal(live.size, 2);
  });

  const MIB = 1024 * 1024;
  const fakeZip = (name: string, size: number): SafeZip => ({
    entries: [{ name, compressedSize: size, size, method: 0, offset: 0, utf8: true }],
    has: (entry) => entry === name,
    read: () => new Uint8Array(size),
  });

  it("a running total across every zip read: the total past the plan's cap is refused too_large, however it is split", () => {
    const budget = { used: 0 };
    const first = budgetedZip(fakeZip("a.bin", 90 * MIB), budget, "el");
    const second = budgetedZip(fakeZip("b.bin", 90 * MIB), budget, "el");
    first.read("a.bin");
    second.read("b.bin");
    assert.equal(budget.used, 180 * MIB);
    assert.throws(() => first.read("a.bin"), (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "too_large" && error.problems[0].severity === "refusal");
  });

  it("a read that would pass the cap by its declared size is refused before anything is inflated", () => {
    let inflated = false;
    const zip: SafeZip = { ...fakeZip("big.bin", 300 * MIB), read: () => { inflated = true; return new Uint8Array(1); } };
    assert.throws(() => budgetedZip(zip, { used: 0 }, "el").read("big.bin"), (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "too_large");
    assert.equal(inflated, false);
  });

  it("the reads of one zip below the cap pass and are counted", () => {
    const budget = { used: 0 };
    budgetedZip(fakeZip("a.bin", MIB), budget, "el").read("a.bin");
    assert.equal(budget.used, MIB);
  });
});

describe("readQuickstartUpload: invalid optional values and hostile sizes (review of Stream A)", () => {
  it("an invalid optional value does not block an import: it is a warning and the key is left out", async () => {
    const outcome = await read(upload("a.csv", `${CSV}contact.phone;Τηλέφωνο;12\ncontact.email;Email;not an email\nhandover.domain;Τομέας;https://x.gr/\n`), "create");
    assert.equal(outcome.refused, false);
    assert.deepEqual(codes(outcome), ["invalid_value", "invalid_value", "invalid_value"]);
    assert.ok(outcome.problems.every((problem) => problem.severity === "warning"));
    assert.ok(!outcome.bundle.document.values.has("contact.phone"));
    assert.equal(outcome.bundle.document.values.get("doctor.specialty"), "Dermatology");
  });

  it("a bad specialty still refuses the import, an empty name in an update too", async () => {
    const badSpecialty = await read(upload("a.csv", CSV.replace("Δερματολόγος", "Αστρονόμος")), "create");
    assert.equal(badSpecialty.refused, true);
    assert.ok(codes(badSpecialty).includes("invalid_choice"));
    const emptyName = await read(upload("a.csv", "Κλειδί [key];Πεδίο [label];Τιμή (EL) [el]\ndoctor.name;Όνομα;\n"), "update");
    assert.equal(emptyName.refused, true);
    assert.ok(emptyName.problems.some((problem) => problem.code === "required_missing" && problem.severity === "refusal" && problem.key === "doctor.name"));
  });

  it("300 000 unknown keys in a json, txt or md are a clean refusal, never a throw", async () => {
    const count = 250_000;
    const json = `{"values":{${Array.from({ length: count }, (_value, index) => `"k${index}":0`).join(",")}}}`;
    const txt = Array.from({ length: count }, (_value, index) => `a [k${index}]:x`).join("\n");
    const md = Array.from({ length: count }, (_value, index) => `# [k${index}]`).join("\n");
    for (const [name, data] of [["a.json", json], ["a.txt", txt], ["a.md", md]] as const) {
      const outcome = await read(upload(name, data), "create");
      assert.equal(outcome.refused, true, name);
      assert.deepEqual(codes(outcome), ["too_many_rows"], name);
      assert.equal(outcome.bundle.document.values.size, 0, name);
    }
  });
});

describe("readQuickstartUpload: zip photos and data size (review of Stream A)", { skip: ZIP_SKIP }, () => {
  it("a data file inside a zip over the file cap is refused too_large", async () => {
    const big = randomBytes(QUICKSTART_LIMITS.maxFileBytes + 1024);
    const outcome = await read(upload("a.zip", writeZip([{ name: "client.csv", data: big, store: true }])));
    assert.deepEqual(codes(outcome), ["too_large"]);
    assert.equal(outcome.refused, true);
  });

  it("a photo in the zip and a picked photo with one name and other bytes: the zip wins and a warning says so", async () => {
    const zip = writeZip([{ name: "photos/portrait.jpg", data: PHOTO }]);
    const outcome = await read(upload("a.csv", `${CSV}doctor.portrait;Πορτρέτο;portrait.jpg\n`, { zip: { name: "p.zip", data: base64(zip) }, photos: [{ name: "portrait.jpg", data: base64(PNG) }] }));
    assert.deepEqual(codes(outcome), ["photo_unused"]);
    assert.deepEqual(Buffer.from(outcome.bundle.photos.get("portrait.jpg")!.bytes), Buffer.from(PHOTO));
  });

  it("an unsafe photo name among the picked files is renamed, the field follows, and the photo is kept", async () => {
    // (A zip cannot hold such a name: the zip module refuses it, in the reader and the writer.)
    const outcome = await read(upload("a.csv", `${CSV}doctor.portrait;Πορτρέτο;con.jpg\n`, { photos: [{ name: "con.jpg", data: base64(PHOTO) }] }));
    assert.equal(outcome.refused, false);
    assert.equal(outcome.bundle.document.values.get("doctor.portrait"), "foto-con.jpg");
    assert.deepEqual([...outcome.bundle.photos.keys()], ["foto-con.jpg"]);
    assert.deepEqual(codes(outcome), ["unsafe_name"]);
  });
});
