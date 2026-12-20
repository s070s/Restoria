import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { ContactDetails } from "@/components/sections/contact-details";
import {
  CONTACT_OPENING_ALONE_CLASS,
  CONTACT_OPENING_CALL_CLASS,
  CONTACT_OPENING_CLASS,
  CONTACT_OPENING_PANEL_CLASS,
  CONTACT_OPENING_PHOTO_BOX_CLASS,
} from "@/components/sections/contact-opening";
import { MESSENGER_ON_DARK_CLASS } from "@/components/shared/messenger-buttons";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import el from "@/messages/el.json";

// The contact page's opening (RS-UI-S17): the strong-color panel with the call and chat buttons beside a photo.

// NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));

const document = structuredClone(doctorExample);
document.contact.mobile = "+30 690 000 0000";
const readers = createReaders(parseContent(document), { assertSample: false });
const contact = readers.getContactFacts("el");
const PHOTO = { src: "content/media/portrait.png", url: "/media/portrait.png", width: 800, height: 600, alt: "Ο χώρος" };
const WORDS = { kicker: "Επικοινωνία", title: "Είμαστε κοντά σας", intro: "Καλέστε ή στείλτε μήνυμα." };
const page = (over: Partial<ComponentProps<typeof ContactDetails>> = {}) =>
  render(createElement(ContactDetails, { ...WORDS, contact, as: "h1", layout: "opening", opening: { photo: PHOTO }, ...over }));

test("contact opening: the photo first, then the panel with kicker, heading, line, call and chat buttons, then the cards", () => {
  const html = page();
  assert.ok(html.includes(`<div data-contact-opening="" class="${CONTACT_OPENING_CLASS}">`), html);
  const order = [CONTACT_OPENING_PHOTO_BOX_CLASS, CONTACT_OPENING_PANEL_CLASS, ">Επικοινωνία</p>", ">Είμαστε κοντά σας</h1>", ">Καλέστε ή στείλτε μήνυμα.</p>", CONTACT_OPENING_CALL_CLASS, MESSENGER_ON_DARK_CLASS, "sm:grid-cols-2"];
  const positions = order.map((needle) => html.indexOf(needle));
  assert.ok(positions.every((at) => at >= 0), JSON.stringify(positions));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.ok(CONTACT_OPENING_PHOTO_BOX_CLASS.includes("md:order-last"));
  assert.ok(html.includes(`href="${phoneHref(contact)}" class="${CONTACT_OPENING_CALL_CLASS}"`));
  assert.ok(html.slice(html.indexOf(CONTACT_OPENING_CALL_CLASS)).includes(phoneDisplay(contact)));
  assert.ok(!html.includes("<header"), "no centered header");
});

test("contact opening: every text on the strong color is solid white; a faded white falls under 4.5:1 there", () => {
  assert.ok(!page().includes("text-white/"));
});

test("contact opening: without a photo the panel spans the width; without words it still holds the buttons; no phone, no call link", () => {
  const alone = page({ opening: { photo: null } });
  assert.ok(alone.includes(`class="${CONTACT_OPENING_ALONE_CLASS}"`) && !alone.includes(CONTACT_OPENING_PHOTO_BOX_CLASS));
  const wordless = page({ kicker: undefined, title: undefined, intro: undefined });
  assert.ok(wordless.includes(CONTACT_OPENING_PANEL_CLASS) && wordless.includes(CONTACT_OPENING_CALL_CLASS) && !wordless.includes("<h1"));
  assert.ok(page({ title: undefined }).includes(">Επικοινωνία</h1>"), "a lone kicker is the heading");
  assert.ok(!page({ contact: { ...contact, phone: "" } }).includes(CONTACT_OPENING_CALL_CLASS));
});

test("contact opening: the cards and split layouts draw no panel, whatever photo they are handed", () => {
  for (const layout of ["cards", "split-with-map"] as const) {
    const html = page({ layout });
    assert.ok(!html.includes("data-contact-opening"), layout);
    assert.equal(html, render(createElement(ContactDetails, { ...WORDS, contact, as: "h1", layout })), layout);
  }
});

test("contact opening registry: the photo goes to the component only for the opening layout", () => {
  const propsFor = (props: Record<string, unknown>) =>
    (registry["contact-details"]({ props, locale: "el", as: "h1", readers }) as ReactElement<Record<string, unknown>>).props;
  const stored = { photo: "content/media/x.jpg", photoAlt: "Ο χώρος" };
  assert.deepEqual(propsFor({ ...stored, layout: "opening" }).opening, {
    photo: {
      src: stored.photo,
      url: readers.mediaUrl(stored.photo),
      width: readers.mediaDimensions(stored.photo)?.width ?? null,
      height: readers.mediaDimensions(stored.photo)?.height ?? null,
      alt: "Ο χώρος",
    },
  });
  assert.deepEqual(propsFor({ layout: "opening" }).opening, { photo: null });
  assert.ok(!("opening" in propsFor({ ...stored, layout: "cards" })));
});

test("contact opening: switching the look off again draws byte for byte the section that never had it (RS-UI-S17)", () => {
  const draw = (props: Record<string, unknown>) => render(registry["contact-details"]({ props, locale: "el", as: "h1", readers }));
  const switched: Record<string, unknown> = { ...WORDS, layout: "opening", photo: "content/media/portrait.png", photoAlt: "Ο χώρος" };
  assert.notEqual(draw(switched), draw(WORDS), "the opening draws something else");
  delete switched.layout;
  assert.equal(draw(switched), draw(WORDS), "a stored photo changes nothing without the opening");
});
