import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorJson from "../../content/examples/doctor.content.json";
import { SectionRenderer } from "@/components/sections";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import elMessages from "@/messages/el.json";

/**
 * Audit ENGINE2-10: the booking links lead to `#cal-booking-inline`, so only the page's own first booking slot may
 * carry that id. The server decides it from the page's section loop, so no markup the server sends repeats the id.
 * Every later slot, and every slot inside a pop-up, is marked `data-cal-booking` instead (the mobile bar covers both).
 */

const CALCOM = { username: "example-clinic", eventType: "first-visit" };
const SLOT_ID = 'id="cal-booking-inline"';
const SLOT_MARK = 'data-cal-booking=""';
const SINGLE_SLOT = '<div id="cal-booking-inline" style="width:100%;min-height:600px"><div class="';

const booking = { type: "cal-booking", props: {} };
const popupButton = {
  type: "freeform",
  props: { elements: [{ id: "el-1", type: "button", props: { label: "Κράτηση", href: "/contact" }, layout: {}, modalBlockId: "popup" }] },
};

/** The doctor example's home page with `sections` and a pop-up block that holds a booking slot, drawn by the page's loop. */
function pageHtml(sections: unknown[], popupBlock: unknown = booking): string {
  const doc = structuredClone(doctorJson) as unknown as {
    pages: { slug: string; sections: unknown[] }[];
    blocks?: Record<string, unknown>;
    integrations: Record<string, unknown>;
  };
  doc.integrations = { ...doc.integrations, calcom: CALCOM };
  doc.blocks = { ...(doc.blocks ?? {}), popup: popupBlock };
  doc.pages.find((page) => page.slug === "home")!.sections = sections;
  const readers = createReaders(parseContent(doc), { assertSample: false });
  const resolved = readers.getPage("home", "el")!.sections;
  const intl = { locale: "el", messages: elMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: resolved, locale: "el", readers })));
}

const countOf = (html: string, text: string) => html.split(text).length - 1;

test("a page with one booking slot keeps its markup exactly as it was: the id, no mark", () => {
  const html = pageHtml([booking]);
  assert.equal(countOf(html, SINGLE_SLOT), 1, html);
  assert.equal(countOf(html, SLOT_MARK), 0);
});

test("a page with two booking slots draws the id once, on the first, and marks the second (server markup)", () => {
  const html = pageHtml([booking, booking]);
  assert.equal(countOf(html, SLOT_ID), 1, "no two elements share the id");
  assert.equal(countOf(html, SLOT_MARK), 1);
  assert.ok(html.indexOf(SLOT_ID) < html.indexOf(SLOT_MARK), "the first slot keeps the id");
  assert.ok(html.includes('<div data-cal-booking="" style="width:100%;min-height:600px"><div class="'));
});

test("a pop-up's booking slot never takes the id: the page's own slot keeps it", () => {
  const withOwnSlot = pageHtml([popupButton, booking]);
  assert.equal(countOf(withOwnSlot, SLOT_ID), 1, "the page's slot");
  assert.equal(countOf(withOwnSlot, SLOT_MARK), 1, "the pop-up's slot");
  assert.ok(withOwnSlot.indexOf("<dialog") < withOwnSlot.indexOf(SLOT_MARK), "the mark is inside the dialog");
  assert.ok(withOwnSlot.indexOf(SLOT_ID) < withOwnSlot.indexOf("<dialog"), "the id is outside it");
  const onlyInPopup = pageHtml([popupButton]);
  assert.equal(countOf(onlyInPopup, SLOT_ID), 0, "a pop-up alone is not the page's booking section");
  assert.equal(countOf(onlyInPopup, SLOT_MARK), 1);
});
