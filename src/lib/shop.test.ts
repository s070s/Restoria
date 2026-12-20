import assert from "node:assert/strict";
import { test } from "node:test";
import { formatRanges, normalizeDayHours, parseRanges } from "@/lib/hours";
import type { ContactFacts } from "@/lib/readers";
import { getContactFacts, phoneDisplay } from "@/lib/shop";
import { isOpenAtTime } from "@/lib/shop-pure";
import type { DayHours } from "@/lib/types";

// dayIndex: 0=Sunday .. 6=Saturday (matches Date.getDay()).
const MON = 1;
const TUE = 2;

/** Build a full 7-day hours array from a sparse {day: "HH:MM-HH:MM"} map. */
function hours(open: Partial<Record<DayHours["day"], string>>): DayHours[] {
  const days: DayHours["day"][] = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  // Built through the same legacy-`times` path content.json takes, so every
  // case below also exercises the migration.
  return days.map((day) =>
    normalizeDayHours({ day, open: Boolean(open[day]), times: open[day] ?? null }),
  );
}

const at = (h: number, m = 0) => h * 60 + m;

test("normal hours: open inside the range, closed outside", () => {
  const h = hours({ monday: "12:00-24:00" });
  assert.equal(isOpenAtTime(h, MON, at(15)), true);
  assert.equal(isOpenAtTime(h, MON, at(11)), false); // before opening
  assert.equal(isOpenAtTime(h, MON, at(0)), false); // midnight, closed
});

test("normal hours: inclusive at open, exclusive at close", () => {
  const h = hours({ monday: "12:00-24:00" });
  assert.equal(isOpenAtTime(h, MON, at(12)), true); // exactly noon → open
  assert.equal(isOpenAtTime(h, MON, at(23, 59)), true); // last minute → open
});

test("overnight hours 18:00-02:00: open in the evening portion", () => {
  const h = hours({ monday: "18:00-02:00" });
  assert.equal(isOpenAtTime(h, MON, at(20)), true); // Mon 20:00
  assert.equal(isOpenAtTime(h, MON, at(18)), true); // exactly 18:00 → open
  assert.equal(isOpenAtTime(h, MON, at(10)), false); // Mon 10:00, before opening
});

test("overnight hours 18:00-02:00: open after midnight via previous day", () => {
  const h = hours({ monday: "18:00-02:00" });
  assert.equal(isOpenAtTime(h, TUE, at(1)), true); // Tue 01:00 — still Monday's window
  assert.equal(isOpenAtTime(h, TUE, at(1, 59)), true); // Tue 01:59 → open
  assert.equal(isOpenAtTime(h, TUE, at(2)), false); // Tue 02:00 → just closed
  assert.equal(isOpenAtTime(h, TUE, at(3)), false); // Tue 03:00 → closed
});

test("closed day is closed all day (no phantom spillover)", () => {
  const h = hours({ monday: "12:00-24:00" }); // Tuesday absent → closed
  assert.equal(isOpenAtTime(h, TUE, at(15)), false);
});

test("a normal (non-overnight) previous day does not spill into today", () => {
  const h = hours({ monday: "12:00-24:00" });
  assert.equal(isOpenAtTime(h, TUE, at(1)), false); // Monday closed at midnight
});

test("phoneDisplay groups a confirmed Greek number", () => {
  const d = (phone: string) => phoneDisplay({ phone });
  assert.equal(d("+302101234567"), "+30 210 1234567"); // as stored today
  assert.equal(d("0030 210 1234567"), "+30 210 1234567"); // 00 country prefix
  assert.equal(d("2101234567"), "+30 210 1234567"); // bare national number
  assert.equal(d("+30 (210) 123-4567"), "+30 210 1234567"); // owner punctuation
  assert.equal(d("+306912345678"), "+30 691 2345678"); // mobile, same rule
});

test("phoneDisplay returns anything it cannot confirm exactly as entered", () => {
  const d = (phone: string) => phoneDisplay({ phone });
  // Regression: the old blind `.replace("+30", "")` turned this into
  // "+30 +44 1234567890" and fed it to schema.org as `telephone`.
  assert.equal(d("+441234567890"), "+441234567890");
  assert.equal(d("+30 210 1234567 εσωτ. 2"), "+30 210 1234567 εσωτ. 2"); // extension
  assert.equal(d("11528"), "11528"); // short code
  assert.equal(d(""), "");
});

test("an en-dashed range is honoured, not read as closed all day", () => {
  // Regression: isOpenAtTime split on ASCII "-" only, so an en-dash gave
  // NaN bounds and every comparison was false — the day read as closed.
  const h = hours({ monday: "12:00–24:00" });
  assert.equal(isOpenAtTime(h, MON, at(15)), true);
  assert.equal(isOpenAtTime(h, MON, at(11)), false);
});

// --- split-shift hours: one "times" range can't express e.g. "12:00-17:00, 19:00-24:00" ---

test("parseRanges: a single range", () => {
  assert.deepEqual(parseRanges("12:00-24:00"), [
    { open: "12:00", close: "24:00" },
  ]);
});

test("parseRanges: a split shift becomes two ranges", () => {
  assert.deepEqual(parseRanges("09:00-13:00, 17:00-20:00"), [
    { open: "09:00", close: "13:00" },
    { open: "17:00", close: "20:00" },
  ]);
});

test("parseRanges: tolerates an en-dash and a Greek 'και' separator", () => {
  assert.deepEqual(parseRanges("09:00\u201313:00 και 17:00\u201320:00"), [
    { open: "09:00", close: "13:00" },
    { open: "17:00", close: "20:00" },
  ]);
});

test("parseRanges: nothing to parse yields no ranges", () => {
  assert.deepEqual(parseRanges(null), []);
  assert.deepEqual(parseRanges(""), []);
  assert.deepEqual(parseRanges("Κλειστά"), []);
});

test("parseRanges: an odd trailing time is dropped, not half-parsed", () => {
  assert.deepEqual(parseRanges("09:00-13:00, 17:00"), [
    { open: "09:00", close: "13:00" },
  ]);
});

test("formatRanges: round-trips a split shift for display", () => {
  assert.equal(
    formatRanges(parseRanges("09:00-13:00, 17:00-20:00")),
    "09:00-13:00, 17:00-20:00",
  );
  assert.equal(formatRanges([]), "");
});

test("split shift: open in the morning, closed in the gap, open in the evening", () => {
  const h = hours({ monday: "09:00-13:00, 17:00-20:00" });
  assert.equal(isOpenAtTime(h, MON, at(10)), true); // morning surgery
  assert.equal(isOpenAtTime(h, MON, at(15)), false); // siesta
  assert.equal(isOpenAtTime(h, MON, at(18)), true); // evening surgery
  assert.equal(isOpenAtTime(h, MON, at(21)), false); // after closing
});

test("split shift: boundaries are inclusive at open, exclusive at close", () => {
  const h = hours({ monday: "09:00-13:00, 17:00-20:00" });
  assert.equal(isOpenAtTime(h, MON, at(13)), false); // closes at 13:00
  assert.equal(isOpenAtTime(h, MON, at(17)), true); // reopens at 17:00
});

test("split shift whose last range runs past midnight", () => {
  const h = hours({ monday: "12:00-15:00, 19:00-01:00" });
  assert.equal(isOpenAtTime(h, MON, at(13)), true);
  assert.equal(isOpenAtTime(h, MON, at(16)), false);
  assert.equal(isOpenAtTime(h, MON, at(23)), true);
  assert.equal(isOpenAtTime(h, TUE, at(0, 30)), true); // tail of Monday night
  assert.equal(isOpenAtTime(h, TUE, at(2)), false); // after it closes
});

test("normalizeDayHours: a legacy `times` string migrates into `ranges`", () => {
  assert.deepEqual(
    normalizeDayHours({ day: "monday", open: true, times: "12:00-24:00" }),
    { day: "monday", open: true, ranges: [{ open: "12:00", close: "24:00" }] },
  );
});

test("normalizeDayHours: an explicit `ranges` wins over a stale `times`", () => {
  assert.deepEqual(
    normalizeDayHours({
      day: "monday",
      open: true,
      times: "12:00-24:00",
      ranges: [{ open: "09:00", close: "13:00" }],
    }),
    { day: "monday", open: true, ranges: [{ open: "09:00", close: "13:00" }] },
  );
});

test("normalizeDayHours: 'open' with nothing parseable reads as closed", () => {
  // Otherwise the hours table renders a blank cell rather than "Κλειστά".
  assert.deepEqual(
    normalizeDayHours({ day: "monday", open: true, times: "Κλειστά" }),
    { day: "monday", open: false, ranges: [] },
  );
});

// --- Regressions found auditing 365cc1d ------------------------------------

test("parseRanges: noise between ranges never invents a range", () => {
  // Positional pairing read the parenthetical 15:45 as an opening time, which
  // both fabricated a 15:45-19:00 window and swallowed the real evening
  // service. The parser this replaced rejected the whole string instead.
  assert.deepEqual(
    parseRanges("12:00-16:00 (τελευταία παραγγελία 15:45), 19:00-23:00"),
    [
      { open: "12:00", close: "16:00" },
      { open: "19:00", close: "23:00" },
    ],
  );
});

test("parseRanges: a lone time with no partner is ignored, not paired across", () => {
  assert.deepEqual(parseRanges("12:00-16:00, 19:00"), [
    { open: "12:00", close: "16:00" },
  ]);
  assert.deepEqual(parseRanges("19:00"), []);
});

test("parseRanges: accepts the dotted form Greek listings use", () => {
  assert.deepEqual(parseRanges("9.00-17.00"), [
    { open: "09:00", close: "17:00" },
  ]);
});

test("parseRanges: pads a single-digit hour to two digits", () => {
  // schema.org opens/closes must be HH:MM; "9:00" is not valid there.
  assert.deepEqual(parseRanges("9:00-17:00"), [
    { open: "09:00", close: "17:00" },
  ]);
});

test("parseRanges: rejects an impossible clock time", () => {
  assert.deepEqual(parseRanges("25:00-30:99"), []);
  assert.deepEqual(parseRanges("12:60-13:00"), []);
});

test("parseRanges: tolerates 'έως' as well as any dash", () => {
  assert.deepEqual(parseRanges("09:00 έως 13:00"), [
    { open: "09:00", close: "13:00" },
  ]);
});

test("normalizeDayHours: pads hand-written ranges too", () => {
  assert.deepEqual(
    normalizeDayHours({
      day: "monday",
      open: true,
      ranges: [{ open: "9:00", close: "17:00" }],
    }),
    { day: "monday", open: true, ranges: [{ open: "09:00", close: "17:00" }] },
  );
});

test("getContactFacts() is a ContactFacts — the footer's `contact` prop type", () => {
  // Checked by `tsc --noEmit` (the assignment) and at runtime (the shape):
  // the footer is a sync component now and takes this slice as a prop, so
  // the accessor and the prop type must never drift apart.
  const facts: ContactFacts = getContactFacts();
  assert.equal(typeof facts.phone, "string");
  assert.equal(facts.hours.length, 7);
  assert.equal(typeof facts.address.city, "string");
});
