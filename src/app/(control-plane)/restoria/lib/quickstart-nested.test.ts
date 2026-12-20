/** The JSON codec's broken-file message names its line, as TOML and YAML do (UXF2-B8-A, B8-35). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { jsonBreakOffset } from "./quickstart-json-syntax";
import { jsonCodec } from "./quickstart-nested";

const readJson = (text: string) => jsonCodec.read(new TextEncoder().encode(text), { fileName: "x.json", deadline: Date.now() + 60_000 });

test("a JSON file broken on line 3 gives a problem with location.line 3", async () => {
  const raw = await readJson('{\n  "kind": "restoria-quickstart",\n  "values": [1,,]\n}\n');
  const problem = raw.problems.find((candidate) => candidate.code === "bad_syntax");
  assert.equal(problem?.location?.format, "json");
  assert.equal(problem?.location?.line, 3);
});

test("a JSON file broken on its first line says line 1", async () => {
  const raw = await readJson("{ broken");
  assert.equal(raw.problems.find((candidate) => candidate.code === "bad_syntax")?.location?.line, 1);
});

// UXF2-B8-A review: the line is where JSON breaks, never where another parser would stop.
const brokenLineOf = async (text: string) => (await readJson(text)).problems.find((candidate) => candidate.code === "bad_syntax")?.location?.line;

test("the broken line is the JSON break, not an earlier key written twice", async () => {
  assert.equal(await brokenLineOf('{\n "a": 1,\n "a": 2,\n "b": 3,\n "c": x\n}'), 5);
});

test("single quotes, a trailing comma and a comment break JSON on their own line", async () => {
  assert.equal(await brokenLineOf("{\n \"a\": 1,\n \"b\": 'x',\n \"c\": [1,,]\n}"), 3);
  assert.equal(await brokenLineOf('{\n "a": [1,\n 2,\n ],\n "b": [1,,]\n}'), 4);
  assert.equal(await brokenLineOf('{\n "a": 1, # note\n "b": [1,,]\n}'), 2);
});

test("an unquoted word, Windows line ends, tabs and a cut-off file name their line", async () => {
  assert.equal(await brokenLineOf('{\n "a": 1,\n "b": hello\n}'), 3);
  assert.equal(await brokenLineOf('{\r\n "a": 1,\r\n "b": [1,,]\r\n}'), 3);
  assert.equal(await brokenLineOf('{\n\t"a": 1,\n\t"b": tru\n}'), 3);
  assert.equal(await brokenLineOf('{\n "a": 1,\n "b": [1, 2'), 3);
  assert.equal(await brokenLineOf('{\n "a": "line\nbreak"\n}'), 2, "a raw line break inside a string");
});

test("the scan names no place for valid JSON or for nesting too deep to scan", () => {
  assert.equal(jsonBreakOffset(' {"a": [1, {"b": "c"}]} \n'), null);
  assert.equal(jsonBreakOffset("[".repeat(200_000)), null);
  assert.equal(jsonBreakOffset("[1] 2"), 4, "text after the value");
  assert.equal(jsonBreakOffset(""), 0);
  // The depth cap (B8-A re-review), not a stack overflow: just over it names nothing, just under it names the break.
  assert.equal(jsonBreakOffset("[".repeat(1_002)), null);
  const deepBroken = `${"[".repeat(900)}x`;
  assert.equal(jsonBreakOffset(deepBroken), 900);
});

test("valid JSON is read with no syntax problem", async () => {
  const raw = await readJson('{"kind": "restoria-quickstart", "n": -1.5e3, "t": [true, false, null], "s": "\\u00e9\\n"}');
  assert.equal(raw.problems.find((candidate) => candidate.code === "bad_syntax"), undefined);
});
