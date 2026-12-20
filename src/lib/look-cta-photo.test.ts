import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { registry } from "@/components/sections";
import { BLANK_SECTIONS } from "@/components/sections/registry/blank";
import { resolveLocale } from "@/lib/content-resolve";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { ctaPhotoPreset, type CtaBandInput } from "@/lib/parts/presets/cta-band";
import { CTA_PHOTO_CARD_CLASS, CTA_PHOTO_TITLE_CLASS, PHOTO_FADE_CLASS } from "@/lib/parts/recipes";
import type { RowPhoto } from "@/lib/row-photo";
import type { SiteActions } from "@/lib/site-actions";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

/*
 * «Φωτογραφία με φράση» (RS-UI-V04), a look of the call band: a wide rounded photo with the title large over the shared
 * dark fade and one button.
 */

const PHOTO: RowPhoto = { src: "content/media/portrait.svg", url: "/media/portrait.svg", width: 800, height: 1000 };
const BOOK: SiteActions["book"] = { href: "/el/contact", external: false, label: "" };
const CALL: SiteActions["call"] = { href: "tel:+302100000000", external: false };
const MESSAGES = { title: "Επικοινωνήστε μαζί μας", book: "Κάντε κράτηση", call: "Καλέστε μας" };

/** The photo band with these actions, as the site's HTML. */
function drawBand(actions: CtaBandInput["actions"], over: Partial<CtaBandInput> = {}) {
  const input: CtaBandInput = { title: "Κλείστε το ραντεβού σας", text: "Πρόταση", tone: "surface", actions, messages: MESSAGES, ...over };
  const data = { ...NO_SITE_DATA, actions: { ...NO_SITE_DATA.actions, ...actions } };
  const html = siteHtml(drawPreset(ctaPhotoPreset(input, PHOTO), "h2", data) as ReactNode, "el");
  return { html, markup: parseMarkup(html) };
}

/** A call band as the editor stores it, with one of the doctor example's own pictures. */
const STORED = { title: { el: "Κλείστε το ραντεβού σας", en: "Book your appointment" }, photo: "content/media/portrait.svg" };

test("«Φωτογραφία με φράση»: the editor offers it after the band, the preview follows, and switching back is identical", () => {
  // The doctor example has a phone and a booking link.
  const { chosen } = assertLookSwitch({ type: "cta-band", look: "photo", variant: "layout", bag: STORED });
  const markup = parseMarkup(chosen);
  assert.deepEqual(
    markup.querySelectorAll("img").map((image) => image.attrs.alt),
    [""],
  );
  assert.equal(markup.querySelectorAll("a, button").length, 1, chosen);
});

test("«Φωτογραφία με φράση»: chosen with no photo, the band is the present one byte for byte", () => {
  const bag = { title: STORED.title, text: { el: "Πρόταση", en: "Sentence" } };
  const { present } = assertLookSwitch({ type: "cta-band", look: "photo", bag: { ...bag, photo: STORED.photo } });
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const render = (props: Record<string, unknown>) =>
    siteHtml(registry["cta-band"]({ props: resolveLocale(props, "el"), locale: "el", as: "h2", readers }) as ReactNode, "el");
  assert.equal(render({ ...bag, layout: "photo" }), render(bag));
  assert.equal(render(bag), present, "a stored photo alone changes nothing either");
});

test("«Φωτογραφία με φράση»: with its photo the band is never counted as blank, even on a site with nothing else to show", () => {
  const content = loadContent(DOCTOR_EXAMPLE);
  const readers = { ...fixedReaders(content), getSiteActions: () => ({ call: null, book: null, directions: null }) };
  const isBlank = BLANK_SECTIONS["cta-band"];
  assert.ok(isBlank);
  const blank = (props: Record<string, unknown>) => isBlank({ props, locale: "el", as: "h2", readers, pageHasMap: false });
  assert.equal(blank({ layout: "photo", photo: STORED.photo }), false);
  assert.equal(blank({ layout: "photo" }), true);
  assert.equal(blank({ photo: STORED.photo }), true, "the present band draws no photo");
});

test("call photo: a decorative picture under the fade, the title as the section heading, and one button, booking first", () => {
  const { html, markup } = drawBand({ book: BOOK, call: CALL });
  const card = markup.querySelectorAll("div").find((node) => node.attrs.class === CTA_PHOTO_CARD_CLASS);
  assert.ok(card, html);
  assert.deepEqual(
    card.querySelectorAll("img").map((image) => image.attrs.alt),
    [""],
  );
  assert.ok(html.includes(PHOTO_FADE_CLASS), html);
  assert.deepEqual([card.querySelector("h2")?.attrs.class, card.querySelector("h2")?.text], [CTA_PHOTO_TITLE_CLASS, "Κλείστε το ραντεβού σας"]);
  const links = card.querySelectorAll("a");
  assert.equal(links.length, 1, html);
  assert.ok(links[0].attrs.href.includes("/el/contact"), html);
});

test("call photo: the one button is the primary one, and calls when there is no booking link", () => {
  const callOnly = drawBand({ book: null, call: CALL }).markup.querySelectorAll("a");
  const bookOnly = drawBand({ book: BOOK, call: null }).markup.querySelectorAll("a");
  assert.equal(callOnly.length, 1);
  assert.equal(callOnly[0].attrs.href, "tel:+302100000000");
  assert.equal(callOnly[0].attrs.class, bookOnly[0].attrs.class, "the call button is not the outline one here");
});

test("call photo: with neither action the title stands alone, and the band's text is never drawn", () => {
  const { html, markup } = drawBand({ book: null, call: null });
  assert.equal(markup.querySelectorAll("a, button").length, 0, html);
  assert.ok(html.includes("Κλείστε το ραντεβού σας"));
  assert.ok(!drawBand({ book: BOOK, call: CALL }).html.includes("Πρόταση"));
  assert.ok(drawBand({ book: null, call: null }, { title: "" }).html.includes(MESSAGES.title), "an empty title falls back to the messages");
});
