import assert from "node:assert/strict";
import { test } from "node:test";
import { isHiddenSectionField } from "./section-field-visibility";

/** AUD-06-d-001: a prop the section's current layout hides is not a place the editor can open. */

function siteWithHero(layout: string) {
  return {
    pages: [
      {
        sections: [
          { type: "doctor-hero", props: { layout, kicker: { el: "α", en: "a" }, portrait: "content/media/portrait.svg", portraitAlt: { el: "β", en: "b" }, trustLine: { el: "γ", en: "c" } } },
          { $ref: "hero1", mode: "synced" },
        ],
      },
    ],
  };
}

const HERO = ["pages", 0, "sections", 0, "props"] as const;

test("a centred hero hides its kicker, portrait and portrait text, down to the language of a pair", () => {
  const site = siteWithHero("centered");
  assert.equal(isHiddenSectionField(site, [...HERO, "kicker"]), true);
  assert.equal(isHiddenSectionField(site, [...HERO, "kicker", "el"]), true);
  assert.equal(isHiddenSectionField(site, [...HERO, "portrait"]), true);
  assert.equal(isHiddenSectionField(site, [...HERO, "portraitAlt", "en"]), true);
});

test("a split hero shows them again", () => {
  const site = siteWithHero("split");
  for (const name of ["kicker", "portrait", "portraitAlt"]) assert.equal(isHiddenSectionField(site, [...HERO, name]), false, name);
});

test("a prop every layout shows, an unknown prop, a $ref section and a path outside a section's props are never hidden", () => {
  const site = siteWithHero("centered");
  assert.equal(isHiddenSectionField(site, [...HERO, "trustLine", "el"]), false);
  assert.equal(isHiddenSectionField(site, [...HERO, "noSuchProp"]), false);
  assert.equal(isHiddenSectionField(site, ["pages", 0, "sections", 1, "props", "kicker"]), false);
  assert.equal(isHiddenSectionField(site, ["pages", 0, "sections", 0, "type"]), false);
  assert.equal(isHiddenSectionField(site, [...HERO]), false);
  assert.equal(isHiddenSectionField(site, ["pages", 5, "sections", 0, "props", "kicker"]), false);
  assert.equal(isHiddenSectionField(null, [...HERO, "kicker"]), false);
});
