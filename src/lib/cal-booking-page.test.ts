import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { CAL_BOOKING_MISSING, calBookingHref, calBookingProblem, isCalcomSetUp } from "@/lib/cal-booking-page";
import { resolvedPages } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import messages from "@/messages/el.json";

const CALCOM = { username: "example-clinic", eventType: "first-visit" };

/** The doctor example, with Cal.com set up and a `cal-booking` section added to the page `calPage` (none when null). */
function documentWith(calPage: string | null, calcom: { username: string | null; eventType: string | null } = CALCOM): Content {
  const draft = structuredClone(doctorExample) as unknown as { integrations: { calcom: unknown }; pages: { slug: string; sections: unknown[] }[] };
  draft.integrations.calcom = calcom;
  if (calPage) draft.pages.find((page) => page.slug === calPage)!.sections.push({ type: "cal-booking", props: {} });
  return parseContent(draft);
}

const hrefOf = (content: Content) => calBookingHref(content.integrations.calcom, resolvedPages(content), SECTION_TYPE_SET);

test("Cal.com is set up only with both its parts", () => {
  assert.equal(isCalcomSetUp(CALCOM), true);
  assert.equal(isCalcomSetUp({ username: "x", eventType: null }), false);
  assert.equal(isCalcomSetUp({ username: null, eventType: "x" }), false);
  assert.equal(isCalcomSetUp({ username: null, eventType: null }), false);
});

test("the booking link names the page that holds the widget (GAPS-01)", () => {
  assert.equal(hrefOf(documentWith("contact")), "/contact#cal-booking-inline");
  assert.equal(hrefOf(documentWith("home")), "/#cal-booking-inline", "the home page is the locale root");
  assert.equal(hrefOf(documentWith("services")), "/services#cal-booking-inline");
});

test("no link without Cal.com, without a widget, or when the page is switched off or the section hidden", () => {
  assert.equal(hrefOf(documentWith(null)), null, "Cal.com set up, no cal-booking section anywhere");
  assert.equal(hrefOf(documentWith("contact", { username: null, eventType: null })), null);
  assert.equal(hrefOf(documentWith("contact", { username: "x", eventType: null })), null, "the widget draws nothing without an event");

  const off = structuredClone(documentWith("contact"));
  off.pages.find((page) => page.slug === "contact")!.enabled = false;
  assert.equal(hrefOf(off), null, "a page the site does not serve cannot be linked to");

  const hidden = structuredClone(documentWith("contact"));
  const section = hidden.pages.find((page) => page.slug === "contact")!.sections.at(-1)!;
  (section as { hidden?: boolean }).hidden = true;
  assert.equal(hrefOf(hidden), null, "a hidden section is not drawn");
});

test("the first page in document order that holds the widget wins", () => {
  const draft = structuredClone(documentWith("services")) as unknown as { pages: { slug: string; sections: unknown[] }[] };
  draft.pages.find((page) => page.slug === "contact")!.sections.push({ type: "cal-booking", props: {} });
  const order = draft.pages.map((page) => page.slug);
  const expected = order.indexOf("contact") < order.indexOf("services") ? "/contact#cal-booking-inline" : "/services#cal-booking-inline";
  assert.equal(hrefOf(parseContent(draft)), expected);
});

test("the editor warns only when Cal.com is set up, a hero exists and no page can take the visitor to the widget", () => {
  assert.equal(calBookingProblem(documentWith(null)), CAL_BOOKING_MISSING);
  assert.equal(calBookingProblem(documentWith("contact")), null);
  assert.equal(calBookingProblem(documentWith(null, { username: null, eventType: null })), null, "no Cal.com, no button, nothing to warn about");

  const noHero = structuredClone(documentWith(null));
  for (const page of noHero.pages) page.sections = page.sections.filter((section) => !("type" in section) || section.type !== "doctor-hero");
  assert.equal(calBookingProblem(noHero), null, "no hero, no button");
});

// The locale-aware Link needs the same providers a page gives it (the pattern of mobile-overflow.test.ts).
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

/** Renders the doctor example's hero through the registry, as the page would. */
function heroMarkup(content: Content, heading: "h1" | "h2" = "h1"): string {
  const readers = createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const hero = readers.getPage("home", "el")!.sections.find((section) => section.type === "doctor-hero")!;
  const node = registry["doctor-hero"]({ props: hero.props, locale: "el", as: heading, readers });
  const inRouter = createElement(AppRouterContext.Provider, { value: router as never }, createElement(PathnameContext.Provider, { value: "/el" }, node));
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, inRouter));
}

test("the hero's online button leads to that page, and is left out when none holds the widget (GAPS-01)", () => {
  const withWidget = heroMarkup(documentWith("contact"));
  assert.match(withWidget, /<a [^>]*href="\/el\/contact#cal-booking-inline"[^>]*>Κλείστε ραντεβού online<\/a>/, "the locale prefix is added");
  assert.ok(!withWidget.includes('href="#cal-booking-inline"'), "no dead same-page anchor");

  const withoutWidget = heroMarkup(documentWith(null));
  assert.ok(!withoutWidget.includes("cal-booking-inline"), "no button to a widget that is not there");
  assert.ok(!withoutWidget.includes("Κλείστε ραντεβού online"));
});

test("a site without Cal.com draws the hero exactly as before", () => {
  const plain = heroMarkup(documentWith(null, { username: null, eventType: null }));
  assert.ok(!plain.includes("cal-booking-inline") && !plain.includes("Κλείστε ραντεβού online"));
});
