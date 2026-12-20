/**
 * The txt and md codecs (RS-QUICKSTART-FILE, plan §4.1): files written and edited by hand.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fullFixture } from "./quickstart-fixtures";
import { buildLayout } from "./quickstart-layout";
import { mdCodec, txtCodec } from "./quickstart-plain";
import { QUICKSTART_LIMITS, type QuickstartCodec, type RawRead } from "./quickstart-types";

const read = (codec: QuickstartCodec, text: string | Uint8Array): Promise<RawRead> =>
  codec.read(typeof text === "string" ? new TextEncoder().encode(text) : text, { fileName: `x.${codec.format}`, deadline: Date.now() + 60_000 });
const valueOf = (raw: RawRead, key: string, locale: "el" | "en" | null = "el"): string | undefined => raw.entries.find((entry) => entry.key === key && entry.locale === locale)?.text.trim();

const TRICKY = "# not a heading\n> not a quote\n\\ backslash\n_(EN)_\n[Ιατρός]\nΤίτλος [doctor.name]:\n\nτελευταία γραμμή";

for (const codec of [txtCodec, mdCodec]) {
  describe(`${codec.format}: written files`, () => {
    it("keep Greek, English, several lines and text that looks like markup", async () => {
      const bundle = fullFixture();
      bundle.document.values.set("doctor.bio", { el: TRICKY, en: "English\n\nparagraph" });
      const raw = await read(codec, await codec.write(buildLayout(bundle, "el")));
      assert.equal(raw.entries.find((entry) => entry.key === "doctor.bio" && entry.locale === "el")?.text.trim(), TRICKY);
      assert.equal(valueOf(raw, "doctor.bio", "en"), "English\n\nparagraph");
      assert.equal(valueOf(raw, "doctor.name"), "Δρ. Θεοδώρα Μαυρίδη");
      assert.equal(valueOf(raw, "contact.phone", null), "2310 555 012");
    });

    it("carry the header rows, the help as comments or quotes, and the place of each field", async () => {
      const bytes = await codec.write(buildLayout(fullFixture(), "en"));
      const text = new TextDecoder().decode(bytes);
      assert.match(text, /restoria-quickstart/);
      assert.match(text, codec.format === "txt" ? /# As it should appear on the site\./ : /> As it should appear on the site\./);
      const raw = await read(codec, bytes);
      assert.equal(valueOf(raw, "_kind", null), "restoria-quickstart");
      const entry = raw.entries.find((candidate) => candidate.key === "contact.email");
      assert.ok((entry?.location.line ?? 0) > 5);
      assert.equal(entry?.location.heading, codec.format === "txt" ? "Contact" : "Contact");
    });

    it("read an empty value as an empty text, not as a missing one", async () => {
      const raw = await read(codec, await codec.write(buildLayout({ document: { header: fullFixture().document.header, values: new Map() }, photos: new Map() }, "el")));
      assert.equal(valueOf(raw, "doctor.name"), "");
      assert.equal(valueOf(raw, "doctor.name", "en"), "");
    });
  });
}

describe("txt: hand-made files", () => {
  it("takes a value after the colon, a [key@en] suffix, and ignores comments and stray lines", async () => {
    const raw = await read(txtCodec, "# comment\nstray text\n[Ιατρός]\nΌνομα [doctor.name]: Άννα\nΌνομα [doctor.name@en]: Anna\nΤηλέφωνο [contact.phone]:\n    210 555 0100\n");
    assert.equal(valueOf(raw, "doctor.name", null), "Άννα");
    assert.equal(valueOf(raw, "doctor.name", "en"), "Anna");
    assert.equal(valueOf(raw, "contact.phone", null), "210 555 0100");
  });

  it("reads a value whose own line looks like a field because it is indented", async () => {
    const raw = await read(txtCodec, "Τίτλος [doctor.title]:\n  @el:\n    Φωτογραφία [portrait]: x\n");
    assert.equal(valueOf(raw, "doctor.title"), "Φωτογραφία [portrait]: x");
    assert.equal(raw.entries.length, 1);
  });

  it("reads a UTF-16 file and refuses a binary one", async () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Όνομα [doctor.name]: Άννα\n", "utf16le")]);
    assert.equal(valueOf(await read(txtCodec, utf16), "doctor.name", null), "Άννα");
    const binary = await read(txtCodec, new Uint8Array([0x41, 0, 0x42]));
    assert.deepEqual(binary.problems.map((problem) => problem.code), ["binary_text"]);
  });
});

describe("md: hand-made files", () => {
  it("takes a heading with a key, the paragraphs after it, and the English after _(EN)_", async () => {
    const raw = await read(mdCodec, "# Τίτλος\n\n## Ιατρός\n\n#### Όνομα * [doctor.name]\n\n> βοήθεια\n\nΆννα\n\n_(EN)_\n\nAnna\n\n#### Τηλέφωνο [contact.phone]\n\n210 555 0100\n");
    assert.equal(valueOf(raw, "doctor.name"), "Άννα");
    assert.equal(valueOf(raw, "doctor.name", "en"), "Anna");
    assert.equal(valueOf(raw, "contact.phone", null), "210 555 0100");
    assert.equal(raw.entries.find((entry) => entry.key === "contact.phone")?.location.heading, "Ιατρός");
  });

  it("does not take an ordinary heading without a key for a field", async () => {
    const raw = await read(mdCodec, "## Υπηρεσίες\n\n### Υπηρεσία 1\n\n#### Όνομα [services.1.name]\n\nΕξέταση\n");
    assert.deepEqual(raw.entries.map((entry) => entry.key), ["services.1.name"]);
    assert.equal(raw.entries[0].location.heading, "Υπηρεσία 1");
  });
});

describe("txt and md: a hostile size or a slow read stops cleanly (review of Stream A)", () => {
  const txtFields = (count: number): string => Array.from({ length: count }, (_value, index) => `Πεδίο [junk.k${index}]: x`).join("\n");
  const mdFields = (count: number): string => Array.from({ length: count }, (_value, index) => `#### Πεδίο [junk.k${index}]\n\nx`).join("\n");
  const OVER = QUICKSTART_LIMITS.maxRows + 1;
  const LONG_AGO = (): number => Date.now() - 60_000;

  for (const [codec, make] of [[txtCodec, txtFields], [mdCodec, mdFields]] as const) {
    it(`${codec.format}: more entries than the row cap is refused too_many_rows, exactly the cap is read`, async () => {
      const refused = await read(codec, make(OVER));
      assert.deepEqual(refused.problems.map((problem) => problem.code), ["too_many_rows"]);
      assert.equal(refused.entries.length, 0);
      assert.deepEqual((await read(codec, make(QUICKSTART_LIMITS.maxRows))).problems, []);
    });

    it(`${codec.format}: the clock is looked at every 500 lines: a deadline already gone refuses too_slow`, async () => {
      const slow = await codec.read(new TextEncoder().encode(make(600)), { fileName: `x.${codec.format}`, deadline: LONG_AGO() });
      assert.deepEqual(slow.problems.map((problem) => problem.code), ["too_slow"]);
      assert.equal(slow.entries.length, 0);
      const small = await codec.read(new TextEncoder().encode(make(100)), { fileName: `x.${codec.format}`, deadline: LONG_AGO() });
      assert.deepEqual(small.problems, []);
    });
  }
});
