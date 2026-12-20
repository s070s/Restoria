import assert from "node:assert/strict";
import { test } from "node:test";
import { mediaNounFor, mediaWords } from "./media-noun";
import { setUiLanguage } from "./ui-text";

/** UXF2-B4-G (B4-19): an image field's buttons name what the field holds: an icon, the logo, an image or a photo. */

test("an icon field is an icon, the logo is the logo, the share image is an image, a hero or gallery picture is a photo", () => {
  assert.equal(mediaNounFor("practice.services.icon"), "icon");
  assert.equal(mediaNounFor("identity.icons.icon"), "icon");
  // Review F2: every key that names an icon, the services section's default icon included.
  assert.equal(mediaNounFor("identity.icons.appleIcon"), "icon");
  assert.equal(mediaNounFor("identity.icons.favicon"), "icon");
  assert.equal(mediaNounFor("sections.services.props.defaultIcon"), "icon");
  assert.equal(mediaNounFor("identity.logo"), "logo");
  assert.equal(mediaNounFor("pages.seo.ogImage"), "image");
  assert.equal(mediaNounFor("practice.services.image"), "photo");
  assert.equal(mediaNounFor("sections.hero.props.photo"), "photo");
  assert.equal(mediaNounFor("elements.props.src"), "photo");
});

test("the buttons of each noun are named with it, and a photo keeps the round-1 words", () => {
  assert.equal(mediaWords("photo").change, "Αλλαγή φωτογραφίας…");
  assert.equal(mediaWords("photo").choose, "Επιλογή φωτογραφίας…");
  assert.equal(mediaWords("photo").remove, "Αφαίρεση φωτογραφίας");
  assert.equal(mediaWords("icon").change, "Αλλαγή εικονιδίου…");
  assert.equal(mediaWords("logo").change, "Αλλαγή λογοτύπου…");
  assert.equal(mediaWords("image").change, "Αλλαγή εικόνας…");
  assert.equal(mediaWords("icon").removeNamed("Εικονίδιο"), "Αφαίρεση εικονιδίου: Εικονίδιο");
});

test("every noun's words have an English entry", async () => {
  await setUiLanguage("en");
  try {
    const nouns = ["photo", "icon", "logo", "image"] as const;
    for (const noun of nouns) {
      const words = mediaWords(noun);
      for (const text of [words.change, words.choose, words.remove, words.removeNamed("X"), words.chooseNamed("X")]) {
        assert.doesNotMatch(text, /[Ͱ-Ͽ]/, `${noun}: ${text}`);
      }
    }
    assert.equal(mediaWords("logo").change, "Change logo…");
  } finally {
    await setUiLanguage("el");
  }
});

// UXF3-C14-W (C4-04): WCAG 2.5.3, the picker's spoken name starts with the word its button shows, in both languages.
test("the picker's spoken name starts with the visible word for every noun", async () => {
  const nouns = ["photo", "icon", "logo", "image"] as const;
  for (const language of ["el", "en"] as const) {
    await setUiLanguage(language);
    try {
      for (const noun of nouns) {
        const words = mediaWords(noun);
        const changeNamed = words.changeNamed("x");
        const chooseNamed = words.chooseNamed("x");
        assert.equal(changeNamed.startsWith(words.change.replace("…", "")), true, `${language} ${noun}: ${changeNamed}`);
        assert.equal(chooseNamed.startsWith(words.choose.replace("…", "")), true, `${language} ${noun}: ${chooseNamed}`);
        assert.doesNotMatch(changeNamed, /…/);
        assert.doesNotMatch(chooseNamed, /…/);
      }
    } finally {
      await setUiLanguage("el");
    }
  }
});
