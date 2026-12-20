/**
 * The listing kit of the guide step «Κατάλογοι» (RS-ONBOARD-06): the office's name, address, phone, opening hours and
 * web address, read from the site's own content and written once, to paste into Google Business Profile,
 * DoctorAnytime, Χρυσός Οδηγός and vrisko, so every directory carries the same facts. Pure: nothing is sent anywhere,
 * and a fact the content does not hold is left out and named as missing; no sample text stands in for it.
 */
import { shownFullAddress, type StoredAddress } from "@/lib/address";
import { formatRanges } from "@/lib/hours";
import { WEEKDAY_LABELS_EL } from "@/lib/hours-edit";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import type { HandoverMessage } from "./handover";

type DayHours = Content["contact"]["hours"][number];

/** The facts as text; `""` = the content does not hold it. */
export interface ListingFacts {
  readonly name: string;
  readonly address: string;
  readonly phone: string;
  readonly hours: string;
  readonly domain: string;
}

/** What `listingFacts` reads: the office's name (the site's own, or the doctor's), its contact block and its domain. */
interface ListingSource {
  readonly name: string;
  readonly domain: string | null;
  readonly contact: {
    readonly phone: string;
    readonly address: StoredAddress;
    readonly hours: readonly DayHours[];
  };
}

/** The facts in the order the kit lists them, with the names the editor shows. */
const LISTING_FIELDS = [
  { key: "name", label: "Όνομα ιατρείου" },
  { key: "address", label: "Διεύθυνση" },
  { key: "phone", label: "Τηλέφωνο" },
  { key: "hours", label: "Ώρες λειτουργίας" },
  { key: "domain", label: "Ιστότοπος" },
] as const satisfies ReadonlyArray<{ key: keyof ListingFacts; label: string }>;

const WEEK_ORDER = Object.keys(WEEKDAY_LABELS_EL) as DayHours["day"][];
/** Between the first and the last day of a run of days («Δευτέρα–Παρασκευή»). */
const DAY_RANGE_SEPARATOR = "–";

/**
 * «Δευτέρα–Παρασκευή 09:00-13:00, 17:00-20:00; Σάββατο 10:00-13:00»: the open days, consecutive days with the same
 * hours as one run. Greek on purpose: it is pasted into Greek directories. `""` when no day is open.
 */
export function formatListingHours(days: readonly DayHours[]): string {
  const open = days
    .filter((day) => day.open && day.ranges.length > 0)
    .map((day) => ({ index: WEEK_ORDER.indexOf(day.day), text: formatRanges(day.ranges) }))
    .sort((left, right) => left.index - right.index);
  const runs: Array<{ first: number; last: number; text: string }> = [];
  for (const day of open) {
    const run = runs[runs.length - 1];
    if (run && run.text === day.text && run.last + 1 === day.index) run.last = day.index;
    else runs.push({ first: day.index, last: day.index, text: day.text });
  }
  return runs
    .map((run) => {
      const first = WEEKDAY_LABELS_EL[WEEK_ORDER[run.first]];
      const last = WEEKDAY_LABELS_EL[WEEK_ORDER[run.last]];
      return `${run.first === run.last ? first : `${first}${DAY_RANGE_SEPARATOR}${last}`} ${run.text}`;
    })
    .join("; ");
}

/** The kit's facts from the site's content; the address is the stored line, or the one its parts make while it is empty. */
export function listingFacts(source: ListingSource): ListingFacts {
  return {
    name: source.name.trim(),
    address: shownFullAddress(source.contact.address).trim(),
    phone: source.contact.phone.trim(),
    hours: formatListingHours(source.contact.hours),
    domain: source.domain?.trim() ? `https://${source.domain.trim()}` : "",
  };
}

/** The editor's names of the facts the content does not hold yet. */
export function missingListingFacts(facts: ListingFacts): string[] {
  return LISTING_FIELDS.filter((field) => facts[field.key] === "").map((field) => ui(field.label));
}

/** The copy-ready block: one «Name: value» line per fact the content holds, each fact once. */
export function listingKitMessage(facts: ListingFacts): HandoverMessage {
  const lines = LISTING_FIELDS.filter((field) => facts[field.key] !== "").map((field) => `${ui(field.label)}: ${facts[field.key]}`);
  return { label: ui("Στοιχεία ιατρείου για τους καταλόγους"), text: lines.join("\n") };
}
