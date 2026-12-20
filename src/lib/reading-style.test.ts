import assert from "node:assert/strict";
import { test } from "node:test";
import { isComfortableReading, READING_STYLES, readingStyleSheet } from "./reading-style";

const COMFORTABLE_SHEET =
  ":root:root{--reading-body:max(1rem,18px);--text-base:var(--reading-body);--text-base--line-height:1.55;--leading-relaxed:1.55;--text-lg:max(1.125rem,var(--reading-body));--text-xl:calc(var(--reading-body)*1.2);--text-2xl:calc(var(--reading-body)*1.44);--text-3xl:calc(var(--reading-body)*1.728);--text-4xl:calc(var(--reading-body)*2.0736);--text-5xl:calc(var(--reading-body)*2.4883);--text-6xl:calc(var(--reading-body)*2.986);--text-7xl:calc(var(--reading-body)*3.5832)}" +
  "body{font-size:var(--reading-body);line-height:1.55}" +
  "main :where(p,li){max-width:66ch}" +
  "main :where(.text-center) :where(p){margin-inline:auto}";

test("the reading choice has one keyword, 'comfortable'", () => {
  assert.deepEqual([...READING_STYLES], ["comfortable"]);
});

test("isComfortableReading is true only for 'comfortable'", () => {
  assert.equal(isComfortableReading({}), false);
  assert.equal(isComfortableReading({ reading: undefined }), false);
  assert.equal(isComfortableReading({ reading: "comfortable" }), true);
});

test("readingStyleSheet is empty unless the theme sets 'comfortable'", () => {
  assert.equal(readingStyleSheet({}), "");
  assert.equal(readingStyleSheet({ reading: undefined }), "");
});

test("readingStyleSheet('comfortable') is exactly the pinned sheet", () => {
  assert.equal(readingStyleSheet({ reading: "comfortable" }), COMFORTABLE_SHEET);
});

test("the heading steps are the body size times 1.2 to the power n, from --text-xl (1) to --text-7xl (7)", () => {
  const sheet = readingStyleSheet({ reading: "comfortable" });
  const steps = ["xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl"];
  steps.forEach((step, index) => {
    const ratio = Number((1.2 ** (index + 1)).toFixed(4));
    assert.ok(sheet.includes(`--text-${step}:calc(var(--reading-body)*${ratio})`), step);
  });
});

test("the body text is at least 18 px, the line height 1.55 and the measure 66 characters", () => {
  const sheet = readingStyleSheet({ reading: "comfortable" });
  assert.ok(sheet.includes("--reading-body:max(1rem,18px)"));
  assert.ok(sheet.includes("line-height:1.55"));
  assert.ok(sheet.includes("max-width:66ch"));
});
