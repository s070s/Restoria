/**
 * The csv and tsv codecs (RS-QUICKSTART-FILE, plan §4.1, §4.2, §4.3): Greek and awkward text survive, encodings and
 * delimiters are detected, the formula guard works in both directions, and caps stop a hostile file.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { csvCodec, guardFormula, parseDelimited, sniffDelimiter, tsvCodec, unguardFormula } from "./quickstart-delimited";
import { fullFixture } from "./quickstart-fixtures";
import { buildLayout } from "./quickstart-layout";
import { QUICKSTART_LIMITS, type QuickstartCodec, type RawRead } from "./quickstart-types";

const FAR_FUTURE = (): number => Date.now() + 60_000;
const read = (codec: QuickstartCodec, bytes: Uint8Array | string, deadline = FAR_FUTURE()): Promise<RawRead> =>
  codec.read(typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes, { fileName: `x.${codec.format}`, deadline });
const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const valueOf = (raw: RawRead, key: string, locale: "el" | "en" = "el"): string | undefined => raw.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;

const HEADER = "Κλειδί [key];Πεδίο [label];Τιμή (EL) [el];Τιμή (EN) [en]";

describe("the formula guard", () => {
  const dangerous = ["=SUM(A1)", "+30 2310 555 012", "-5", "@cmd", "\tx", "\rx", "'=x", "'+1", "'@y", "'\tz"];
  const safe = ["plain", "'quoted'", "''double", "a=b", "", "x'=y", "'", "'a"];

  it("a value that starts like a formula is written with a leading apostrophe", () => {
    for (const value of dangerous) assert.equal(guardFormula(value), `'${value}`, value);
  });

  it("any other value is left as it is", () => {
    for (const value of safe) assert.equal(guardFormula(value), value, value);
  });

  it("reading takes exactly one apostrophe off a guarded value and nothing off the rest", () => {
    for (const value of [...dangerous, ...safe]) assert.equal(unguardFormula(guardFormula(value)), value, `round trip of ${JSON.stringify(value)}`);
    assert.equal(unguardFormula("'=x"), "=x");
    assert.equal(unguardFormula("''=x"), "'=x");
    assert.equal(unguardFormula("'hello"), "'hello");
  });

  it("a file cell with a formula comes back as the same text, never as a formula, in csv and tsv", async () => {
    for (const codec of [csvCodec, tsvCodec]) {
      const bundle = fullFixture();
      bundle.document.values.set("doctor.title", { el: "=HYPERLINK(\"http://evil\")", en: "@SUM(1)" });
      const bytes = await codec.write(buildLayout(bundle, "el"));
      const written = textOf(bytes);
      assert.match(written, /'=HYPERLINK/);
      assert.ok(!/(^|[;\t"])=HYPERLINK/m.test(written), "no cell starts with =");
      const raw = await read(codec, bytes);
      assert.equal(valueOf(raw, "doctor.title"), "=HYPERLINK(\"http://evil\")");
      assert.equal(valueOf(raw, "doctor.title", "en"), "@SUM(1)");
    }
  });
});

describe("csv", () => {
  it("is written with a byte-order mark, the Greek list separator and CRLF, header row first", async () => {
    const bytes = await csvCodec.write(buildLayout(fullFixture(), "el"));
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const text = textOf(bytes);
    assert.ok(text.startsWith("Κλειδί — μην το αλλάξετε [key];Πεδίο [label];Τιμή (EL) [el];Τιμή (EN) [en];Υποχρεωτικό [required];Οδηγία [help];Παράδειγμα [example]\r\n"));
    assert.match(text, /\r\ndoctor\.name;Ονοματεπώνυμο ιατρού;Δρ\. Θεοδώρα Μαυρίδη;Dr\. Theodora Mavridi;Ναι;/);
  });

  it("keeps Greek, separators, quotes and several lines in one cell", async () => {
    const bundle = fullFixture();
    const tricky = "Γραμμή 1; με ερωτηματικό, κόμμα και «εισαγωγικά» \"διπλά\"\nΓραμμή 2\n\nΓραμμή 4";
    bundle.document.values.set("doctor.bio", { el: tricky, en: "x" });
    const raw = await read(csvCodec, await csvCodec.write(buildLayout(bundle, "el")));
    assert.equal(valueOf(raw, "doctor.bio"), tricky);
  });

  it("reads the delimiter it finds: semicolon, comma or tab", async () => {
    for (const delimiter of [";", ",", "\t"]) {
      const raw = await read(csvCodec, `Κλειδί [key]${delimiter}Πεδίο [label]${delimiter}Τιμή (EL) [el]\ncontact.phone${delimiter}Τηλέφωνο${delimiter}210 555 0100\n`);
      assert.equal(valueOf(raw, "contact.phone"), "210 555 0100", JSON.stringify(delimiter));
    }
    assert.equal(sniffDelimiter('a;"b,c,d,e";f'), ";", "a delimiter inside quotes does not count");
  });

  it("finds the columns by their ids, whatever the order, and by position when there is no header row", async () => {
    const reordered = await read(csvCodec, "Τιμή (EN) [en];Κλειδί [key];Τιμή (EL) [el]\nThe name;doctor.name;Το όνομα\n");
    assert.equal(valueOf(reordered, "doctor.name"), "Το όνομα");
    assert.equal(valueOf(reordered, "doctor.name", "en"), "The name");
    const bare = await read(csvCodec, "doctor.name;Όνομα;Άννα;Anna\n");
    assert.equal(valueOf(bare, "doctor.name"), "Άννα");
    assert.equal(valueOf(bare, "doctor.name", "en"), "Anna");
  });

  it("skips rows without a key and keeps the row number of each entry (a quoted line break counts)", async () => {
    const raw = await read(csvCodec, `${HEADER}\n;Κενό;x;y\ncontact.phone;Τηλέφωνο;"1\n2";\ncontact.email;Email;a@b.gr;\n`);
    assert.ok(!raw.entries.some((entry) => entry.text === "x"));
    assert.equal(raw.entries.find((entry) => entry.key === "contact.phone")?.location.row, 3);
    assert.equal(raw.entries.find((entry) => entry.key === "contact.email")?.location.row, 5);
    assert.equal(raw.entries.find((entry) => entry.key === "contact.email")?.location.column, "C");
  });

  it("decodes a UTF-8 byte-order mark, UTF-16 with a mark, and Windows-1253 with a warning", async () => {
    const line = `${HEADER}\ndoctor.name;Όνομα;Ελένη Παπαδάκη;\n`;
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(line)]);
    assert.equal(valueOf(await read(csvCodec, withBom), "doctor.name"), "Ελένη Παπαδάκη");
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(line, "utf16le")]);
    assert.equal(valueOf(await read(csvCodec, utf16), "doctor.name"), "Ελένη Παπαδάκη");
    const utf16be = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(line, "utf16le").swap16()]);
    assert.equal(valueOf(await read(csvCodec, utf16be), "doctor.name"), "Ελένη Παπαδάκη");
    // Windows-1253: Greek capital Έ is 0xC8, small ε 0xE5, and so on; build the bytes from the code table.
    const cp1253 = Uint8Array.from(Buffer.from("Key [key];Label [label];Value [el]\ndoctor.name;Name;Αβγ\n", "latin1"));
    const greek = new Uint8Array([...cp1253.subarray(0, cp1253.length - 4), 0xc1, 0xe2, 0xe3, 0x0a]);
    const raw = await read(csvCodec, greek);
    assert.equal(valueOf(raw, "doctor.name"), "Αβγ");
    assert.deepEqual(raw.problems.map((problem) => problem.code), ["encoding_guessed"]);
    assert.equal(raw.problems[0].severity, "warning");
  });

  it("refuses a binary file and a file over the text cap, before parsing", async () => {
    const binary = await read(csvCodec, new Uint8Array([0x41, 0x00, 0x42, 0x3b]));
    assert.deepEqual(binary.problems.map((problem) => problem.code), ["binary_text"]);
    assert.equal(binary.entries.length, 0);
    const huge = await read(csvCodec, new Uint8Array(QUICKSTART_LIMITS.maxTextBytes + 1).fill(0x41));
    assert.deepEqual(huge.problems.map((problem) => problem.code), ["too_large"]);
  });

  it("refuses more rows or columns than the caps, and stops when the time is up", async () => {
    const rows = `${HEADER}\n${"doctor.name;Όνομα;x;\n".repeat(QUICKSTART_LIMITS.maxRows + 1)}`;
    assert.deepEqual((await read(csvCodec, rows)).problems.map((problem) => problem.code), ["too_many_rows"]);
    const columns = `${HEADER}\n${"a;".repeat(QUICKSTART_LIMITS.maxColumns + 1)}\n`;
    assert.deepEqual((await read(csvCodec, columns)).problems.map((problem) => problem.code), ["too_many_rows"]);
    const slow = await read(csvCodec, `${HEADER}\n${"doctor.name;Όνομα;x;\n".repeat(1000)}`, Date.now() - 1);
    assert.deepEqual(slow.problems.map((problem) => problem.code), ["too_slow"]);
  });

  it("parses RFC 4180 quoting: doubled quotes, delimiters, CR, LF and CRLF line ends", () => {
    const { rows } = parseDelimited('a,"b ""q"" c","d\r\ne"\r\nf,g\rh,i\n', ",", true, () => null);
    assert.deepEqual(rows.map((row) => row.cells), [["a", 'b "q" c', "d\r\ne"], ["f", "g"], ["h", "i"]]);
    assert.deepEqual(rows.map((row) => row.line), [1, 3, 4]);
  });
});

describe("tsv", () => {
  it("escapes tabs, line breaks and backslashes in a value and gets them back", async () => {
    const bundle = fullFixture();
    const tricky = "a\tb\nc\\d\\n e";
    bundle.document.values.set("doctor.bio", { el: tricky, en: "" });
    const bytes = await tsvCodec.write(buildLayout(bundle, "en"));
    const text = textOf(bytes);
    assert.ok(text.includes("a\\tb\\nc\\\\d\\\\n e"));
    const raw = await read(tsvCodec, bytes);
    assert.equal(valueOf(raw, "doctor.bio"), tricky);
  });

  it("is one record per line with tab-separated cells and no quoting", async () => {
    const text = textOf(await tsvCodec.write(buildLayout(fullFixture(), "el")));
    const lines = text.replace(/\r\n$/, "").split("\r\n");
    assert.ok(lines.every((line) => line.split("\t").length === 7), "seven columns in every record");
    assert.ok(!text.includes('"'));
  });

  it("reads a hand-made file with quotes as they are", async () => {
    const raw = await read(tsvCodec, `Key [key]\tLabel [label]\tValue [el]\ncontact.phone\tΤηλέφωνο\t"210"\n`);
    assert.equal(valueOf(raw, "contact.phone"), '"210"');
  });
});

describe("csv and tsv: the instructions after the column header row (review of Stream A)", () => {
  for (const codec of [csvCodec, tsvCodec]) {
    it(`${codec.format}: five instruction rows with an empty key cell follow the column header, the reader ignores them, the design choices come last`, async () => {
      const layout = buildLayout(fullFixture(), "el");
      const bytes = await codec.write(layout);
      const delimiter = codec === csvCodec ? ";" : "\t";
      const lines = textOf(bytes).replace(/^﻿/, "").split("\r\n");
      assert.match(lines[0], /\[key\]/);
      for (let index = 0; index < layout.instructions.length; index += 1) {
        const cells = lines[1 + index].split(delimiter);
        assert.equal(cells[0], "", `row ${index + 2} has an empty key cell`);
        assert.ok(lines[1 + index].includes(layout.instructions[index].slice(0, 20)), `row ${index + 2} is instruction ${index + 1}`);
      }
      assert.match(lines[1 + layout.instructions.length], /^_kind[;\t]/, "the header rows follow the instructions");
      const raw = await read(codec, bytes);
      assert.ok(raw.entries.every((entry) => entry.key !== "" && !entry.text.includes("Συμπληρώστε")), "an instruction is never read as a value");
      assert.equal(valueOf(raw, "doctor.name"), "Δρ. Θεοδώρα Μαυρίδη");
      const keys = [...new Set(raw.entries.map((entry) => entry.key))];
      assert.ok(keys.slice(keys.findIndex((key) => key.startsWith("design."))).every((key) => key.startsWith("design.")), "design is the last group");
    });
  }
});
