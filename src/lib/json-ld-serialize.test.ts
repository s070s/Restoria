import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { serializeJsonLd } from "@/lib/json-ld-serialize";
import { buildBusinessJsonLd } from "@/lib/structured-data";
import type { BusinessFacts } from "@/lib/structured-data";

const BREAKOUT = "</script><script>alert(1)</script>";

test("serializeJsonLd leaves no literal < for the HTML parser to find, and the JSON still parses to the same value", () => {
  const input = { a: BREAKOUT };
  const out = serializeJsonLd(input);
  assert.ok(!out.includes("<"), out);
  assert.ok(!out.includes("</script"), out);
  assert.deepEqual(JSON.parse(out), input);
});

test("serializeJsonLd escapes < in nested values, array items and object keys", () => {
  const input = {
    "</script>": 1,
    nested: { deep: [BREAKOUT, { again: `x${BREAKOUT}y` }] },
    list: ["<", "a<b<c", "<<<"],
  };
  const out = serializeJsonLd(input);
  assert.ok(!out.includes("<"), out);
  assert.deepEqual(JSON.parse(out), input);
});

test("serializeJsonLd neutralises every spelling that can end or re-enter script content: </script in any case, <!--, <script", () => {
  for (const hostile of ["</script>", "</SCRIPT>", "</ScRiPt >", "</script/x>", "<!--", "<!-- <script>", "<script>"]) {
    const out = serializeJsonLd({ text: hostile });
    assert.ok(!out.includes("<"), hostile);
    assert.deepEqual(JSON.parse(out), { text: hostile }, hostile);
  }
});

test("serializeJsonLd escapes U+2028 / U+2029 and they round-trip", () => {
  const input = { a: "line\u2028separator", b: "para\u2029graph", c: "\u2028\u2029" };
  const out = serializeJsonLd(input);
  assert.ok(!out.includes("\u2028") && !out.includes("\u2029"), "no raw line/paragraph separator may survive");
  assert.ok(out.includes("\\u2028") && out.includes("\\u2029"));
  assert.deepEqual(JSON.parse(out), input);
});

test("serializeJsonLd output is otherwise byte-identical to JSON.stringify — it only rewrites <, U+2028 and U+2029", () => {
  // Greek text, & and >, quotes, backslashes, numbers, null, booleans: nothing to escape.
  const data = {
    name: "Ιατρείο & Κλινική > 5€ \"quoted\" back\\slash",
    n: 1.5,
    ok: true,
    nothing: null,
    list: [1, "two", { three: 3 }],
  };
  assert.equal(serializeJsonLd(data), JSON.stringify(data));
});

const FACTS: BusinessFacts = {
  vertical: "doctor",
  url: "https://example.gr",
  locale: "el",
  name: "Test Business",
  telephone: "+30 210 1234567",
  address: { street: "Odos 1", zip: "16345", area: "Ilioupoli", city: "Athens", full: "Odos 1, Ilioupoli" },
  coords: { lat: 37.9, lng: 23.7 },
  hours: [],
  image: "https://example.gr/logo.png",
  sameAs: [],
};

test("the real builders: hostile content strings in a name or an address cannot close the script element", () => {
  const business = buildBusinessJsonLd({
    ...FACTS,
    name: BREAKOUT,
    telephone: BREAKOUT,
    address: { street: BREAKOUT, zip: "16345", area: BREAKOUT, city: BREAKOUT, full: BREAKOUT },
    alternateName: BREAKOUT, // the WebSite node's long name: editor-authored too
    logo: { url: `https://example.gr/${BREAKOUT}.png` },
  });

  const out = serializeJsonLd(business);
  assert.ok(!out.includes("<"), "no literal < in the emitted JSON-LD");
  // What a search engine parses is exactly what the builder produced.
  assert.deepEqual(JSON.parse(out), JSON.parse(JSON.stringify(business)));
});

test("the real builders: a hostile doctor's name or job title (the Person node, plan 36 WP1) cannot close the script element", () => {
  const doctor = buildBusinessJsonLd({ ...FACTS, medicalSpecialty: "Urologic", doctor: { name: BREAKOUT, jobTitle: BREAKOUT } });
  const out = serializeJsonLd(doctor);
  assert.ok(!out.includes("<"), "no literal < in the emitted JSON-LD");
  assert.deepEqual(JSON.parse(out), JSON.parse(JSON.stringify(doctor)));
});

test("every <script type=application/ld+json> in the app renders through serializeJsonLd, never a bare JSON.stringify", () => {
  const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const files = (fs.readdirSync(srcDir, { recursive: true }) as string[])
    .filter((rel) => /\.tsx$/.test(rel) && !/\.test\.tsx$/.test(rel))
    .map((rel) => path.join(srcDir, rel));

  const emitter = /<script[^>]*?application\/ld\+json[\s\S]*?dangerouslySetInnerHTML=\{\{\s*__html:\s*([^}]*)\}\}/g;
  let found = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(emitter)) {
      found += 1;
      assert.ok(
        match[1].trim().startsWith("serializeJsonLd("),
        `${path.relative(srcDir, file)}: a JSON-LD <script> must use serializeJsonLd(...), found __html: ${match[1].trim()}`,
      );
    }
    // A JSON-LD script written some other way (e.g. children, or a spread) would slip past the
    // pattern above — every file that mentions the type must have matched at least once per mention.
    const mentions = source.match(/type=["']application\/ld\+json["']/g)?.length ?? 0;
    const matched = [...source.matchAll(emitter)].length;
    assert.equal(matched, mentions, `${path.relative(srcDir, file)}: unrecognised JSON-LD <script> markup — route it through serializeJsonLd`);
  }
  assert.ok(found >= 1, "expected json-ld.tsx's emitter (JsonLd) to be found");
});
