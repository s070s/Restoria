import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroHoursToday, heroHoursText } from "@/components/sections/hero-hours-today";
import type { DayHours } from "@/lib/types";

/* RS-UI-HERO-CARD: the card's «Σήμερα» line. The instants are pinned in UTC and read on the Athens clock (winter UTC+2). */

const HOURS: DayHours[] = [
  { day: "monday", open: true, ranges: [{ open: "09:00", close: "14:00" }, { open: "17:00", close: "20:00" }] },
  { day: "sunday", open: false, ranges: [] },
];
/** Monday 23 and Sunday 22 November 2026, noon in Athens. */
const MONDAY_NOON = Date.UTC(2026, 10, 23, 10, 0);
const SUNDAY_NOON = Date.UTC(2026, 10, 22, 10, 0);

test("a split day lists both ranges; a closed day says the closed word", () => {
  assert.equal(heroHoursText(HOURS, [], MONDAY_NOON, "Κλειστά"), "09:00-14:00, 17:00-20:00");
  assert.equal(heroHoursText(HOURS, [], SUNDAY_NOON, "Κλειστά"), "Κλειστά");
  assert.equal(heroHoursText(HOURS, [{ from: "2026-11-23", to: "2026-11-23" }], MONDAY_NOON, "Κλειστά"), "Κλειστά");
});

test("the server HTML holds the today label and an empty span on the same line, never the hours", () => {
  const html = renderToStaticMarkup(
    createElement(HeroHoursToday, { hours: HOURS, closures: [], todayLabel: "Σήμερα", closedLabel: "Κλειστά", className: "leading-6", now: MONDAY_NOON }),
  );
  assert.equal(html, '<p class="leading-6"><span>Σήμερα</span> <span data-hero-hours-text=""></span></p>');
});
