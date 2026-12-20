import assert from "node:assert/strict";
import { test } from "node:test";
import { formatListingHours, listingFacts, listingKitMessage, missingListingFacts, type ListingFacts } from "./listing-kit";

/**
 * The listing kit of the guide step «Κατάλογοι» (RS-ONBOARD-06): the office's facts, read from the site's content and
 * written once, ready to paste into Google Business Profile, DoctorAnytime, Χρυσός Οδηγός and vrisko. Nothing here
 * sends anything, and no text of its own stands in for a fact that is not there.
 */

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const MORNING_AND_EVENING = [
  { open: "09:00", close: "13:00" },
  { open: "17:00", close: "20:00" },
];

function week(): Parameters<typeof listingFacts>[0]["contact"]["hours"] {
  return WEEKDAYS.map((day, index) => {
    if (index < 5) return { day, open: true, ranges: MORNING_AND_EVENING };
    if (day === "saturday") return { day, open: true, ranges: [{ open: "10:00", close: "13:00" }] };
    return { day, open: false, ranges: [] };
  });
}

const SOURCE = {
  name: "Ιατρείο Δοκιμής Α",
  domain: "iatreio-a.gr",
  contact: {
    phone: "210 5550123",
    address: { street: "Οδός Τεστ 7", zip: "11111", area: "Κέντρο", city: "Αθήνα", full: "Οδός Τεστ 7, Κέντρο, 11111 Αθήνα" },
    hours: week(),
  },
};

function occurrences(text: string, part: string): number {
  return text.split(part).length - 1;
}

test("the kit holds the name, address, phone, hours and domain, each fact once", () => {
  const facts = listingFacts(SOURCE);
  const { text } = listingKitMessage(facts);
  for (const value of [SOURCE.name, SOURCE.contact.address.full, SOURCE.contact.phone, "https://iatreio-a.gr"]) {
    assert.equal(occurrences(text, value), 1, `${value} stands once`);
  }
  assert.equal(occurrences(text, "Σάββατο 10:00-13:00"), 1);
  assert.equal(text.split("\n").length, 5, "one line per fact");
  assert.deepEqual(missingListingFacts(facts), []);
});

test("the hours of days that share them are written as one range of days", () => {
  assert.equal(formatListingHours(week()), "Δευτέρα–Παρασκευή 09:00-13:00, 17:00-20:00; Σάββατο 10:00-13:00");
  const split = week().map((day) => (day.day === "wednesday" ? { ...day, open: false, ranges: [] } : day));
  assert.equal(formatListingHours(split), "Δευτέρα–Τρίτη 09:00-13:00, 17:00-20:00; Πέμπτη–Παρασκευή 09:00-13:00, 17:00-20:00; Σάββατο 10:00-13:00");
  assert.equal(formatListingHours([{ day: "monday", open: true, ranges: [{ open: "08:00", close: "14:00" }] }]), "Δευτέρα 08:00-14:00");
  assert.equal(formatListingHours([{ day: "monday", open: false, ranges: [] }]), "");
  assert.equal(formatListingHours([]), "");
});

test("a fact the content does not hold is named as missing and never replaced by a sample text", () => {
  const empty = listingFacts({ name: "  ", domain: null, contact: { phone: "", address: { street: "", zip: "", area: "", city: "", full: "" }, hours: [] } });
  assert.deepEqual(empty, { name: "", address: "", phone: "", hours: "", domain: "" } satisfies ListingFacts);
  assert.equal(listingKitMessage(empty).text, "", "no line at all: no example, no placeholder");
  assert.equal(missingListingFacts(empty).length, 5);

  const noPhone = listingFacts({ ...SOURCE, contact: { ...SOURCE.contact, phone: "" } });
  const { text } = listingKitMessage(noPhone);
  assert.equal(text.split("\n").length, 4);
  assert.deepEqual(missingListingFacts(noPhone), ["Τηλέφωνο"]);
});

test("the address is the stored line, or the one its parts make while the line is empty", () => {
  const parts = { street: "Οδός Τεστ 7", zip: "11111", area: "Κέντρο", city: "Αθήνα", full: "" };
  assert.equal(listingFacts({ ...SOURCE, contact: { ...SOURCE.contact, address: parts } }).address, "Οδός Τεστ 7, Κέντρο, 11111 Αθήνα");
  assert.equal(listingFacts({ ...SOURCE, contact: { ...SOURCE.contact, address: { ...parts, full: "Άλλη γραμμή 1" } } }).address, "Άλλη γραμμή 1");
});
