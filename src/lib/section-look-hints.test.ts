import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { SectionLookEditor } from "@/app/admin/section-look-editor";
import { DEFAULT_SECTION_BACKGROUND, withSectionBackground, withSectionFocus } from "@/lib/section-look";
import { SECTION_LOOK_HINTS } from "@/lib/section-look-hints";
import { hintWordCount, LOOK_HINT_MAX_WORDS } from "./test-fixtures/section-look-hint-words";
import { editorHtml, DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";
import { EN } from "./ui-text/en/site-look";

/** UXF-34 R-140: the «Στυλ» look hints are at most 20 words; the rest sits behind «Περισσότερα». */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
/** Every control of the look on show: a band with a tint and a soft edge, and the scroll focus. */
const EVERYTHING_ON = withSectionFocus(withSectionBackground(DOCTOR.theme, { ...DEFAULT_SECTION_BACKGROUND, colors: ["background", "tint"] }), "fade");

test("every look hint is at most 20 words", () => {
  const entries = Object.entries(SECTION_LOOK_HINTS);
  assert.ok(entries.length >= 9, "the long hints are all listed");
  for (const [name, hint] of entries) {
    assert.ok(hintWordCount(hint.short) <= LOOK_HINT_MAX_WORDS, `${name}: ${hintWordCount(hint.short)} words`);
  }
});

test("L8: a slider and its number box are described by the short hint only, not by the «Περισσότερα» button's name", () => {
  const html = editorHtml(createElement(SectionLookEditor, { value: EVERYTHING_ON, onChange: () => undefined }));
  const shorts = new Set(Object.values(SECTION_LOOK_HINTS).map((hint) => hint.short.replace(/&/g, "&amp;")));
  const described = [...html.matchAll(/<input type="(?:range|number)"[^>]*aria-describedby="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(described.length >= 2, "the look has a slider");
  for (const id of described) {
    const target = new RegExp(`<span id="${id}">([^<]*)</span>`).exec(html);
    assert.ok(target, `the description ${id} is a span of the short text`);
    assert.ok(shorts.has(target[1]), target[1]);
  }
});

test("L5: the English short hints are at most 20 words too", () => {
  for (const [name, hint] of Object.entries(SECTION_LOOK_HINTS)) {
    const english = EN[hint.short];
    assert.ok(english, `${name}: English for the short hint`);
    assert.ok(hintWordCount(english) <= LOOK_HINT_MAX_WORDS, `${name}: ${hintWordCount(english)} English words: ${english}`);
  }
});

test("L4: the focus-strength hint keeps its meaning: soft reaches its floor at the edges of the visible screen, the background never fades", () => {
  const more = SECTION_LOOK_HINTS.focusStrength.more ?? "";
  assert.ok(more.includes("στην ήπια, στα άκρα της ορατής οθόνης (κάτω από το μενού και στο κάτω άκρο)"), more);
  assert.ok(EN[more]?.includes("on soft, at the edges of the visible screen (below the menu and at the bottom edge)"), EN[more]);
  assert.ok(more.endsWith("Το φόντο δεν ξεθωριάζει ποτέ.") && EN[more]?.endsWith("The background never fades."));
});

test("a hint that was cut keeps its rest as «more»; every text has its English entry", () => {
  for (const [name, hint] of Object.entries(SECTION_LOOK_HINTS)) {
    assert.ok(EN[hint.short], `${name}: English for the short hint`);
    if (hint.more !== undefined) assert.ok(EN[hint.more], `${name}: English for the rest`);
  }
  assert.ok(SECTION_LOOK_HINTS.focus.more, "the focus hint (90 words before) has a rest");
});

test("the editor draws the short hint and a «Περισσότερα» button (closed, aria-expanded) for each cut hint, never the rest as visible text", () => {
  const html = editorHtml(createElement(SectionLookEditor, { value: EVERYTHING_ON, onChange: () => undefined }));
  const cut = Object.values(SECTION_LOOK_HINTS).filter((hint) => hint.more !== undefined);
  const buttons = html.match(/<button type="button"[^>]*aria-expanded="false"[^>]*>Περισσότερα<\/button>/g) ?? [];
  assert.equal(buttons.length, cut.length, "one disclosure per cut hint");
  for (const button of buttons) assert.match(button, /aria-controls="[^"]+"/);
  for (const hint of Object.values(SECTION_LOOK_HINTS)) assert.ok(html.includes(hint.short.replace(/&/g, "&amp;")), hint.short);
  for (const hint of cut) assert.ok(html.includes(`hidden=""> ${hint.more}`), "the rest is in a hidden span until the button opens it");
});
