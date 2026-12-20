import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CalBookingSlot } from "@/components/sections/cal-booking-slot";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

/**
 * AUD-15-c-001 (Owner 2026-12-02): the Cal.com calendar loads only after the patient presses the card's button, the same
 * click-to-load card the YouTube and map frames use. A server render never runs effects, so its markup is exactly what a
 * visitor has before any click: the card, and no script or frame of Cal.com.
 */

const CALCOM = { username: "example-clinic", eventType: "first-visit" };

function slotHtml(locale: "el" | "en", later = false): string {
  const messages = locale === "el" ? elMessages : enMessages;
  const intl = { locale, messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(CalBookingSlot, { calcom: CALCOM, later })));
}

test("before the click the slot is the card with its one button, in both languages, and nothing of Cal.com", () => {
  const expectedButton = { el: "Άνοιγμα ημερολογίου ραντεβού", en: "Open the booking calendar" } as const;
  for (const locale of ["el", "en"] as const) {
    const html = slotHtml(locale);
    assert.ok(html.includes(`type="button">${expectedButton[locale]}</button>`), `${locale}: the button`);
    assert.equal(html.split("<button").length - 1, 1, `${locale}: one button`);
    assert.ok(html.startsWith('<div id="cal-booking-inline" style="width:100%;min-height:600px">'), `${locale}: the link target keeps its id and size`);
    assert.ok(!html.includes("<script") && !html.includes("<iframe"), `${locale}: no script or frame`);
    assert.ok(!html.includes("app.cal.com") && !html.includes("embed.js"), `${locale}: no Cal.com address`);
  }
});

test("a later slot is the same card, marked instead of carrying the id", () => {
  const html = slotHtml("el", true);
  assert.ok(html.startsWith('<div data-cal-booking="" style="width:100%;min-height:600px">'));
  assert.ok(!html.includes('id="cal-booking-inline"'));
});

test("the card's wording names Cal.com and the data it receives, in both languages", () => {
  assert.match(elMessages.consent.bookingDescription, /Cal\.com/);
  assert.match(enMessages.consent.bookingDescription, /Cal\.com/);
  assert.equal(elMessages.consent.bookingButton, "Άνοιγμα ημερολογίου ραντεβού");
  assert.equal(enMessages.consent.bookingButton, "Open the booking calendar");
});
