import assert from "node:assert/strict";
import { test } from "node:test";
import { photoFadeLayer, type RecipeMap } from "@/lib/parts/presets/shared";
import { CTA_PHOTO_TITLE_CLASS, HERO_PHOTO_LOW_TEXT_CLASS, PHOTO_FADE_CLASS, PHOTO_FADE_TITLE_CLASS, PHOTO_TEXT_SHADE_CLASS } from "@/lib/parts/recipes";

test("the fixed photo fade and the white title over it are the same literal classes everywhere", () => {
  assert.equal(PHOTO_FADE_CLASS, "pointer-events-none absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/35 to-black/0");
  assert.equal(PHOTO_FADE_TITLE_CLASS, "font-display text-xl leading-snug text-white text-balance md:text-2xl");
});

test("large words high on a photo carry their own shade, dark enough that white reads over a white photo", () => {
  for (const className of [CTA_PHOTO_TITLE_CLASS, HERO_PHOTO_LOW_TEXT_CLASS]) {
    assert.ok(className.includes(PHOTO_TEXT_SHADE_CLASS), className);
    assert.ok(className.split(" ").includes("relative"), "the shade is placed against the words' own box");
  }
  // The shade reaches full strength where the words' box starts (it begins that far above them).
  assert.ok(PHOTO_TEXT_SHADE_CLASS.includes("before:-top-24") && PHOTO_TEXT_SHADE_CLASS.includes("before:to-[6rem]"));
  const black = Number(PHOTO_TEXT_SHADE_CLASS.match(/before:to-black\/(\d+)/)?.[1]) / 100;
  // White through that much black, the worst a photo can leave behind the words (the section's fade only adds to it).
  const luminance = ((1 - black + 0.055) / 1.055) ** 2.4;
  assert.ok(1.05 / (luminance + 0.05) >= 4.5, String(black));
});

test("photoFadeLayer: an empty, hidden box with the fade's recipe", () => {
  const recipes: RecipeMap = {};
  assert.deepEqual(photoFadeLayer("x", recipes), { id: "x", kind: "box", children: [] });
  assert.deepEqual(recipes.x, { className: PHOTO_FADE_CLASS, tag: "div", attributes: { "aria-hidden": "true" } });
});
