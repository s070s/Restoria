/**
 * The json, yaml, toml and xml codecs (RS-QUICKSTART-FILE, plan §4.1, §4.3): round trips, hand-made shapes and the
 * hostile files each library is held to (YAML alias cap, XML DOCTYPE and depth, wrong shapes).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import { fullFixture } from "./quickstart-fixtures";
import { buildLayout } from "./quickstart-layout";
import { assembleDocument } from "./quickstart-model";
import { jsonCodec } from "./quickstart-nested";
import { tomlCodec } from "./quickstart-toml";
import { QUICKSTART_LIMITS, QuickstartRefusal, type QuickstartCodec, type RawRead } from "./quickstart-types";
import { xmlCodec } from "./quickstart-xml";
import { parseXmlSafe } from "./quickstart-xml-safe";
import { yamlCodec } from "./quickstart-yaml";

const read = (codec: QuickstartCodec, text: string | Uint8Array, deadline = Date.now() + 60_000): Promise<RawRead> =>
  codec.read(typeof text === "string" ? new TextEncoder().encode(text) : text, { fileName: `x.${codec.format}`, deadline });
const valueOf = (raw: RawRead, key: string, locale: "el" | "en" | null = "el"): string | undefined => raw.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;
const codesOf = (raw: RawRead): string[] => raw.problems.map((problem) => problem.code);

const xmlReady = ((): boolean => {
  try {
    parseXmlSafe("<a/>", { format: "xml", deadline: Date.now() + 1000 });
    return true;
  } catch {
    return false;
  }
})();
const XML_SKIP = xmlReady ? false : "Stream B's quickstart-xml-safe.ts is still a stub here; these tests run once it merges";

const text = async (codec: QuickstartCodec, labels: "el" | "en" = "el"): Promise<string> => new TextDecoder().decode(await codec.write(buildLayout(fullFixture(), labels)));

describe("json", () => {
  it("is written as kind, version, locales, labels, design, values (pairs for translated fields) and _help", async () => {
    const tree = JSON.parse(await text(jsonCodec));
    assert.equal(tree.kind, "restoria-quickstart");
    assert.deepEqual(tree.locales, ["el", "en"]);
    assert.equal(tree.design.style, "Χρυσό και κρεμ");
    assert.deepEqual(tree.values["doctor.name"], { el: "Δρ. Θεοδώρα Μαυρίδη", en: "Dr. Theodora Mavridi" });
    assert.equal(tree.values["contact.phone"], "2310 555 012");
    assert.match(tree._help["doctor.name"], /Ονοματεπώνυμο ιατρού \*/);
    assert.ok(!("design.style" in tree.values));
  });

  it("reads numbers, booleans, null and a nested hand-made tree, and ignores _help and unknown top-level keys", async () => {
    const raw = await read(jsonCodec, JSON.stringify({ kind: "restoria-quickstart", labels: "en", extra: 1, _help: { a: "b" }, design: { seed: 7 }, values: { doctor: { name: { el: "Άννα", en: "Anna" } }, contact: { whatsapp: true, phone: 2310555012, email: null }, about: { expertise: ["Α", { el: "Β", en: "B" }] } } }));
    assert.equal(valueOf(raw, "doctor.name"), "Άννα");
    assert.equal(valueOf(raw, "doctor.name", "en"), "Anna");
    assert.equal(valueOf(raw, "contact.whatsapp", null), "true");
    assert.equal(valueOf(raw, "contact.phone", null), "2310555012");
    assert.equal(valueOf(raw, "contact.email", null), "");
    assert.equal(valueOf(raw, "about.expertise.1", null), "Α");
    assert.equal(valueOf(raw, "about.expertise.2", "en"), "B");
    assert.equal(valueOf(raw, "design.seed", null), "7");
    assert.equal(valueOf(raw, "_labels", null), "en");
    assert.ok(!raw.entries.some((entry) => entry.key.includes("extra")));
  });

  it("refuses a client file and an intake payload, with the pointer", async () => {
    assert.deepEqual(codesOf(await read(jsonCodec, '{"presetVersion":1,"vertical":"doctor"}')), ["client_file_json"]);
    assert.deepEqual(codesOf(await read(jsonCodec, '{"vertical":"doctor","seed":{},"submittedAt":"x"}')), ["intake_json"]);
  });

  it("refuses broken JSON, a top-level list and a structure deeper than the cap", async () => {
    assert.deepEqual(codesOf(await read(jsonCodec, "{ broken")), ["bad_syntax"]);
    assert.deepEqual(codesOf(await read(jsonCodec, "[1,2]")), ["bad_syntax"]);
    const deep = `{"values":${"[".repeat(80)}"x"${"]".repeat(80)}}`;
    assert.deepEqual(codesOf(await read(jsonCodec, deep)), ["too_deep"]);
  });

  it("reads a file with a byte-order mark", async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('{"values":{"contact.phone":"210"}}')]);
    assert.equal(valueOf(await read(jsonCodec, bytes), "contact.phone", null), "210");
  });
});

describe("yaml", () => {
  it("is written with the label and help of each key as a comment, texts in double quotes", async () => {
    const written = await text(yamlCodec);
    assert.match(written, /# Ονοματεπώνυμο ιατρού \* — Όπως θα εμφανίζεται στον ιστότοπο\./);
    assert.match(written, /contact\.phone: "2310 555 012"/);
    assert.match(written, /^values:/m);
  });

  it("reads multiline text, unquoted numbers and dates as text, and the place of a key", async () => {
    const raw = await read(yamlCodec, 'values:\n  doctor.bio:\n    el: |\n      Α\n      Β\n    en: "x"\n  contact.phone: 2310555012\n  reviews.asOf: 2026-03-15\n');
    assert.equal(valueOf(raw, "doctor.bio")?.trim(), "Α\nΒ");
    assert.equal(valueOf(raw, "contact.phone", null), "2310555012");
    assert.equal(valueOf(raw, "reviews.asOf", null), "2026-03-15");
    assert.equal(raw.entries.find((entry) => entry.key === "contact.phone")?.location.line, 7);
  });

  it("allows a few aliases but refuses more than 50 (a billion-laughs shape)", async () => {
    const few = await read(yamlCodec, `base: &b "v"\nvalues:\n${Array.from({ length: 10 }, (_v, index) => `  contact.f${index}: *b`).join("\n")}\n`);
    assert.deepEqual(codesOf(few), []);
    assert.equal(valueOf(few, "contact.f3", null), "v");
    const many = await read(yamlCodec, `base: &b "v"\nvalues:\n${Array.from({ length: 80 }, (_v, index) => `  contact.f${index}: *b`).join("\n")}\n`);
    assert.deepEqual(codesOf(many), ["bad_syntax"]);
    assert.equal(many.entries.length, 0);
  });

  it("refuses a duplicate key with its line, and several documents", async () => {
    const duplicate = await read(yamlCodec, "values:\n  a.b: 1\n  a.b: 2\n");
    assert.equal(codesOf(duplicate)[0], "duplicate_key");
    assert.equal(duplicate.problems[0].location?.line, 3);
    assert.deepEqual(codesOf(await read(yamlCodec, "values: {}\n---\nvalues: {}\n")), ["bad_syntax"]);
  });

  it("does not apply merge keys or custom tags", async () => {
    const merged = await read(yamlCodec, "base: &b {x: 1}\nvalues:\n  <<: *b\n  contact.phone: '1'\n");
    assert.ok(!merged.entries.some((entry) => entry.key === "x"));
    const tagged = await read(yamlCodec, "values:\n  contact.phone: !!python/object:os.system 'echo hi'\n");
    assert.ok(tagged.entries.every((entry) => typeof entry.text === "string"));
  });

  it("refuses a file that is not YAML", async () => {
    assert.deepEqual(codesOf(await read(yamlCodec, "values: [unclosed")), ["bad_syntax"]);
  });
});

describe("toml", () => {
  it("is written with a table per group, arrays of tables for items, pairs for translated fields and # comments", async () => {
    const written = await text(tomlCodec);
    assert.match(written, /^\[doctor\]$/m);
    assert.match(written, /^\[\[services\]\]$/m);
    assert.match(written, /^\[\[services\.faq\]\]$/m);
    assert.match(written, /^name = \{ el = "Δρ\. Θεοδώρα Μαυρίδη", en = "Dr\. Theodora Mavridi" \}$/m);
    assert.match(written, /^expertise = \[$/m);
    assert.match(written, /^# Ονοματεπώνυμο ιατρού \*/m);
  });

  it("reads items of arrays of tables with the item numbers from 1, and arrays of values", async () => {
    const raw = await read(tomlCodec, 'kind = "restoria-quickstart"\n[[services]]\nname = { el = "Α", en = "A" }\n[[services]]\nname = { el = "Β", en = "B" }\n[[services.faq]]\nquestion = { el = "Ε", en = "Q" }\n[about]\nexpertise = ["Χ", { el = "Ψ", en = "Y" }]\n');
    assert.equal(valueOf(raw, "services.1.name"), "Α");
    assert.equal(valueOf(raw, "services.2.name", "en"), "B");
    assert.equal(valueOf(raw, "services.2.faq.1.question", "en"), "Q");
    assert.equal(valueOf(raw, "about.expertise.1", null), "Χ");
    assert.equal(valueOf(raw, "about.expertise.2", "en"), "Y");
    assert.equal(valueOf(raw, "_kind", null), "restoria-quickstart");
  });

  it("keeps quotes, backslashes, line breaks and control characters of a value", async () => {
    const bundle = fullFixture();
    const tricky = 'Λέει "γεια" \\ και\nνέα γραμμή\t\u0001 τέλος';
    bundle.document.values.set("doctor.bio", { el: tricky, en: "" });
    const raw = await read(tomlCodec, await tomlCodec.write(buildLayout(bundle, "el")));
    assert.equal(valueOf(raw, "doctor.bio"), tricky);
  });

  it("reads an unquoted date and a number as text, and refuses broken TOML with its line", async () => {
    const raw = await read(tomlCodec, "[reviews]\nasOf = 2026-03-15\ncount = 128\n");
    assert.equal(valueOf(raw, "reviews.asOf", null), "2026-03-15");
    assert.equal(valueOf(raw, "reviews.count", null), "128");
    const broken = await read(tomlCodec, "a = 1\nb = \n");
    assert.deepEqual(codesOf(broken), ["bad_syntax"]);
    assert.equal(broken.problems[0].location?.line, 2);
  });
});

describe("xml", () => {
  it("is written with a field per key, translated fields holding <el> and <en>", { skip: XML_SKIP }, async () => {
    const written = await text(xmlCodec);
    assert.match(written, /<quickstart kind="restoria-quickstart" version="1" locales="el,en" labels="el">/);
    assert.match(written, /<field key="contact\.phone"[^>]*>2310 555 012<\/field>/);
    assert.match(written, /<el>Δρ\. Θεοδώρα Μαυρίδη<\/el>/);
  });

  it("keeps markup characters of a value and decodes entities in a hand-made file", { skip: XML_SKIP }, async () => {
    const bundle = fullFixture();
    bundle.document.values.set("doctor.title", { el: "<b>α & β</b> \"γ\" 'δ'", en: "" });
    const raw = await read(xmlCodec, await xmlCodec.write(buildLayout(bundle, "el")));
    assert.equal(valueOf(raw, "doctor.title"), "<b>α & β</b> \"γ\" 'δ'");
    const hand = await read(xmlCodec, '<quickstart kind="restoria-quickstart"><field key="contact.phone">210 &amp; 5&#x3b1;</field></quickstart>');
    assert.equal(valueOf(hand, "contact.phone", null), "210 & 5α");
  });

  it("refuses a DOCTYPE, an ENTITY (a billion-laughs file) and a structure deeper than the cap", { skip: XML_SKIP }, async () => {
    const laughs = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><quickstart><field key="a">&lol2;</field></quickstart>';
    await assert.rejects(read(xmlCodec, laughs), (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "xml_doctype");
    await assert.rejects(read(xmlCodec, '<!DOCTYPE x SYSTEM "http://evil/x.dtd"><quickstart/>'), (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "xml_doctype");
    const deep = `<quickstart>${"<a>".repeat(100)}${"</a>".repeat(100)}</quickstart>`;
    await assert.rejects(read(xmlCodec, deep), (error: unknown) => error instanceof QuickstartRefusal && error.problems[0].code === "too_deep");
  });

  it("refuses a file without the quickstart element", { skip: XML_SKIP }, async () => {
    assert.deepEqual(codesOf(await read(xmlCodec, "<other/>")), ["bad_syntax"]);
  });
});

describe("instructions first, design last (review of Stream A)", () => {
  it("json starts with _instructions, has design after values, and never reads the instructions as values", async () => {
    const tree = JSON.parse(await text(jsonCodec));
    const order = Object.keys(tree);
    assert.equal(order[0], "_instructions");
    assert.match(tree._instructions[0], /Συμπληρώστε/);
    assert.ok(order.indexOf("design") > order.indexOf("values"), order.join(","));
    const raw = await read(jsonCodec, JSON.stringify(tree));
    assert.ok(!raw.entries.some((entry) => entry.key.includes("instruction")));
    const flat = await read(jsonCodec, JSON.stringify({ _instructions: ["x"], "contact.phone": "1" }));
    assert.deepEqual(flat.entries.map((entry) => entry.key), ["contact.phone"]);
  });

  it("yaml starts with the instructions as comments, with no blank line under a section's name and one between fields", async () => {
    const written = await text(yamlCodec);
    assert.match(written, /^# Συμπληρώστε μόνο τις στήλες/);
    assert.equal(written.split("\n").slice(0, 5).every((line) => line.startsWith("#")), true, "the first five lines are the five instructions");
    assert.match(written, /^values:\n {2}# /m, "the first field follows its section's name at once");
    assert.match(written, /^design:\n {2}# /m);
    assert.match(written, /"\n\n {2}# [^\n]+\n {2}doctor\.specialty:/, "a blank line between two fields");
    assert.doesNotMatch(written, /^values:\n\n/m);
    assert.ok(written.indexOf("\ndesign:") > written.indexOf("\nvalues:"));
    const raw = await read(yamlCodec, written);
    assert.equal(valueOf(raw, "doctor.name"), "Δρ. Θεοδώρα Μαυρίδη");
  });

  it("toml starts with the instructions as comments and ends with the design table", async () => {
    const written = await text(tomlCodec);
    assert.match(written, /^# Αρχείο γρήγορης έναρξης Restoria\n# Συμπληρώστε/);
    const design = written.indexOf("\n[design]");
    assert.ok(design > 0);
    assert.equal(written.indexOf("[[", design), -1, "no array of tables after the design table");
    assert.ok(written.indexOf("[[services]]") < design);
    assert.equal(valueOf(await read(tomlCodec, written), "design.style", null), "Χρυσό και κρεμ");
  });

  it("xml starts with the instructions as comments and ends with the design fields", { skip: XML_SKIP }, async () => {
    const written = await text(xmlCodec);
    assert.match(written, /<quickstart [^>]*>\n {2}<!-- Συμπληρώστε/);
    assert.equal((written.match(/<!--/g) ?? []).length, 5);
    const keys = [...written.matchAll(/<field key="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(keys.at(-1)?.startsWith("design."));
    assert.ok(keys.slice(keys.findIndex((key) => key.startsWith("design."))).every((key) => key.startsWith("design.")));
    const raw = await read(xmlCodec, written);
    assert.equal(valueOf(raw, "doctor.name"), "Δρ. Θεοδώρα Μαυρίδη");
  });
});

describe("keys written twice (review of Stream A)", () => {
  it("json refuses the same key twice in one object, with the line, though JSON.parse would keep the last", async () => {
    const raw = await read(jsonCodec, '{\n  "values": {\n    "contact.phone": "1",\n    "contact.phone": "2"\n  }\n}\n');
    assert.deepEqual(codesOf(raw), ["duplicate_key"]);
    assert.equal(raw.problems[0].severity, "refusal");
    assert.equal(raw.problems[0].location?.line, 4);
    assert.equal(raw.entries.length, 0);
    const pair = await read(jsonCodec, '{"values":{"doctor.name":{"el":"Α","el":"Β"}}}');
    assert.deepEqual(codesOf(pair), ["duplicate_key"]);
  });

  it("yaml refuses a key written once plain and once quoted (1 and \"1\", true and \"true\"), which an object would merge", async () => {
    for (const key of ["1", "true"]) {
      const raw = await read(yamlCodec, `values:\n  ${key}: "a"\n  "${key}": "b"\n`);
      assert.deepEqual(codesOf(raw), ["duplicate_key"], key);
    }
  });

  it("json with unique keys, and the same key in two different objects, is read as before", async () => {
    const raw = await read(jsonCodec, '{"values":{"doctor.name":{"el":"Α","en":"A"},"practice.name":{"el":"Β","en":"B"}},"design":{"style":"gold"}}');
    assert.deepEqual(codesOf(raw), []);
    assert.equal(valueOf(raw, "practice.name"), "Β");
  });

  it("xml turns a repeated <el> or <en> into two entries, so the model refuses the duplicate", { skip: XML_SKIP }, async () => {
    const raw = await read(xmlCodec, '<quickstart kind="restoria-quickstart"><field key="doctor.name"><el>Α</el><el>Β</el><en>A</en></field></quickstart>');
    assert.deepEqual(raw.entries.filter((entry) => entry.key === "doctor.name").map((entry) => `${entry.key}@${entry.locale}`), ["doctor.name@el", "doctor.name@el", "doctor.name@en"]);
    const { problems } = assembleDocument(raw, QUICKSTART_CATALOGUE, "update", "el");
    assert.ok(problems.some((problem) => problem.code === "duplicate_key" && problem.severity === "refusal"));
  });
});

describe("yaml numbers stay as written (review of Stream A)", () => {
  it("an unquoted number with a leading zero, a hex number, an exponent and a boolean keep their text", async () => {
    const raw = await read(yamlCodec, "values:\n  contact.phone: 094012345\n  contact.mobile: 0x1F\n  reviews.count: 1e3\n  contact.whatsapp: true\n  doctor.registrationNo: 12345\n  contact.fax:\n");
    assert.equal(valueOf(raw, "contact.phone", null), "094012345");
    assert.equal(valueOf(raw, "contact.mobile", null), "0x1F");
    assert.equal(valueOf(raw, "reviews.count", null), "1e3");
    assert.equal(valueOf(raw, "contact.whatsapp", null), "true");
    assert.equal(valueOf(raw, "doctor.registrationNo", null), "12345");
    assert.equal(valueOf(raw, "contact.fax", null), "", "an empty value is still empty");
  });
});

describe("a __proto__ and a constructor key pollute nothing (review of Stream A)", () => {
  const polluted = (): boolean => ({} as Record<string, unknown>).polluted !== undefined || Object.hasOwn(Object.prototype, "polluted");

  async function checkNothingPolluted(codec: QuickstartCodec, file: string): Promise<void> {
    const raw = await read(codec, file);
    const { problems, document } = assembleDocument(raw, QUICKSTART_CATALOGUE, "update", "el");
    assert.equal(polluted(), false, `${codec.format}: Object.prototype is untouched`);
    const unknown = problems.filter((problem) => problem.code === "unknown_key").map((problem) => problem.key ?? "");
    assert.ok(unknown.some((key) => key.includes("__proto__")), `${codec.format}: __proto__ is an unknown key (${unknown.join(", ")})`);
    assert.ok(unknown.some((key) => key.includes("constructor")), `${codec.format}: constructor is an unknown key (${unknown.join(", ")})`);
    assert.equal([...document.values.keys()].some((key) => key.includes("__proto__") || key.includes("constructor")), false);
    assert.equal(document.values.get("contact.phone"), "210 555 0199");
  }

  it("json", async () => {
    await checkNothingPolluted(jsonCodec, '{"values":{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"contact.phone":"210 555 0199"}}');
  });

  it("yaml", async () => {
    await checkNothingPolluted(yamlCodec, 'values:\n  __proto__:\n    polluted: "yes"\n  constructor:\n    prototype:\n      polluted: "yes"\n  contact.phone: "210 555 0199"\n');
  });

  it("toml", async () => {
    await checkNothingPolluted(tomlCodec, '[__proto__]\npolluted = "yes"\n[constructor.prototype]\npolluted = "yes"\n[contact]\nphone = "210 555 0199"\n');
  });

  it("xml", { skip: XML_SKIP }, async () => {
    await checkNothingPolluted(xmlCodec, '<quickstart><field key="__proto__.polluted">yes</field><field key="constructor.prototype.polluted">yes</field><field key="contact.phone">210 555 0199</field></quickstart>');
  });
});

describe("a hostile size or a slow read stops cleanly (review of Stream A)", () => {
  const manyJson = (count: number): string => JSON.stringify({ values: Object.fromEntries(Array.from({ length: count }, (_value, index) => [`k${index}`, "x"])) });
  const manyYaml = (count: number): string => `values:\n${Array.from({ length: count }, (_value, index) => `  k${index}: x`).join("\n")}\n`;
  const manyToml = (count: number): string => `[contact]\n${Array.from({ length: count }, (_value, index) => `k${index} = "x"`).join("\n")}\n`;
  const OVER = QUICKSTART_LIMITS.maxRows + 1;
  const LONG_AGO = (): number => Date.now() - 60_000;

  for (const [codec, make] of [[jsonCodec, manyJson], [yamlCodec, manyYaml], [tomlCodec, manyToml]] as const) {
    it(`${codec.format} refuses more entries than the row cap`, async () => {
      const raw = await read(codec, make(OVER));
      assert.deepEqual(codesOf(raw), ["too_many_rows"]);
      assert.equal(raw.entries.length, 0);
      assert.deepEqual(codesOf(await read(codec, make(QUICKSTART_LIMITS.maxRows))), [], "exactly the cap is fine");
    });

    it(`${codec.format} looks at the clock every 500 entries: a deadline already gone refuses too_slow, a file under 500 entries is read`, async () => {
      const slow = await read(codec, make(600), LONG_AGO());
      assert.deepEqual(codesOf(slow), ["too_slow"]);
      assert.equal(slow.entries.length, 0);
      assert.deepEqual(codesOf(await read(codec, make(100), LONG_AGO())), []);
    });
  }

  it("xml refuses more entries than the row cap, repeated <el> children included", { skip: XML_SKIP }, async () => {
    const children = "<el>x</el>".repeat(OVER);
    assert.deepEqual(codesOf(await read(xmlCodec, `<quickstart><field key="doctor.name">${children}</field></quickstart>`)), ["too_many_rows"]);
  });
});
