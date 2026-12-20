import assert from "node:assert/strict";
import { test } from "node:test";
import { findMissingMediaRefs } from "./media-refs";
import { asElementText, EXTERNAL_LINK, galleryPicture, galleryRows, linkChoice, NEW_GALLERY_ROW, pageLinkOptions } from "./freeform-values";
import { resolveLocale } from "./content-resolve";

test("asElementText: an old plain string is the Greek half, the English half starts empty (FREE-3)", () => {
  assert.deepEqual(asElementText("Γεια σου κόσμε"), { el: "Γεια σου κόσμε", en: "" });
  assert.deepEqual(asElementText({ el: "Κράτηση", en: "Booking" }), { el: "Κράτηση", en: "Booking" });
  assert.deepEqual(asElementText(undefined), { el: "", en: "" });
  assert.deepEqual(asElementText(42), { el: "", en: "" });
});

test("a saved {el, en} text resolves per language; an untranslated one shows the Greek on the English page", () => {
  const props = { text: { el: "Γεια", en: "Hello" }, label: { el: "Κράτηση", en: "" }, alt: "παλιό" };
  assert.deepEqual(resolveLocale(props, "en"), { text: "Hello", label: "Κράτηση", alt: "παλιό" });
  assert.deepEqual(resolveLocale(props, "el"), { text: "Γεια", label: "Κράτηση", alt: "παλιό" });
});

test("galleryRows: an old path becomes a row with that file; a stored row is the same object (FREE-6)", () => {
  const row = { src: "content/media/a.jpg", alt: { el: "Α", en: "A" } };
  const rows = galleryRows(["content/media/b.jpg", row]);
  assert.deepEqual(rows[0], { ...NEW_GALLERY_ROW, src: "content/media/b.jpg" });
  assert.equal(rows[1], row);
  assert.deepEqual(galleryRows("x"), []);
});

test("galleryPicture: what the site draws from a row or an old path", () => {
  assert.deepEqual(galleryPicture("content/media/a.jpg"), { src: "content/media/a.jpg", alt: "" });
  assert.deepEqual(galleryPicture({ src: "content/media/a.jpg", alt: "Α" }), { src: "content/media/a.jpg", alt: "Α" });
  assert.equal(galleryPicture({ src: null, alt: "Α" }), null);
  assert.equal(galleryPicture(""), null);
  assert.equal(galleryPicture(7), null);
});

test("a gallery row's picture counts for the missing-media warning", () => {
  const content = { pages: [{ sections: [{ type: "freeform", props: { elements: [{ type: "gallery", props: { images: [{ src: "content/media/gone.png", alt: { el: "", en: "" } }] } }] } }] }] };
  assert.deepEqual(findMissingMediaRefs(content, []), ["content/media/gone.png"]);
});

test("pageLinkOptions: the enabled pages by name, at their address without the language", () => {
  const pages = [
    { slug: "home", enabled: true },
    { slug: "contact", enabled: true },
    { slug: "draft", enabled: false },
    { slug: "team", enabled: true, nav: { label: { el: "Η ομάδα" } } },
  ];
  assert.deepEqual(pageLinkOptions(pages), [
    { value: "/", label: "Αρχική" },
    { value: "/contact", label: "Επικοινωνία" },
    { value: "/team", label: "Η ομάδα" },
  ]);
});

test("linkChoice: a page's address picks that page, nothing is «—», anything else is «Εξωτερικός σύνδεσμος»", () => {
  const options = [{ value: "/contact", label: "Επικοινωνία" }];
  assert.equal(linkChoice("/contact", options), "/contact");
  assert.equal(linkChoice("", options), "");
  assert.equal(linkChoice("https://x.gr", options), EXTERNAL_LINK);
  assert.equal(linkChoice("/el/contact", options), EXTERNAL_LINK);
});
