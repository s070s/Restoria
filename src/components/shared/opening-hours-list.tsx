"use client";

import { useEffect, useState } from "react";
import { hoursStatusAt, type HoursClosure, type HoursStatus } from "@/lib/open-now";
import type { DayHours, Locale, Weekday } from "@/lib/types";

/** One line of the table, its words already in the page's language (the section reads the messages). */
interface HoursRow {
  day: string;
  label: string;
  text: string;
}

export interface HoursListLabels {
  today: string;
  openNow: string;
  closedNow: string;
  /** The sentences with a placeholder: `{time}`, `{day}`, `{date}`, `{label}` (UXF2-B6-B). */
  openUntil: string;
  opensAt: string;
  opensOn: string;
  closedUntil: string;
  closedUntilLabel: string;
  /** The weekdays' names in the page's language, for «ανοίγει Τρίτη 09:00». */
  days: Record<Weekday, string>;
}

/** A closure's last day as «25 Αυγ» / «25 Aug»: the date has no time of day, so it is read in UTC and cannot shift. */
function formatClosureDate(isoDate: string, locale: Locale): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  // British English puts the day first, as Greek does («25 Aug», not «Aug 25»).
  const dayFirstLocale = locale === "en" ? "en-GB" : locale;
  return new Intl.DateTimeFormat(dayFirstLocale, { day: "numeric", month: "short", timeZone: "UTC" }).format(Date.UTC(year, month - 1, day));
}

const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), template);

/** The line under the heading: open/closed, then the next change («έως 13:00», «ανοίγει Τρίτη 09:00», «Κλειστό έως και 25 Αυγ»). */
function statusLine(status: HoursStatus, labels: HoursListLabels, locale: Locale): string {
  if (status.closedUntil) {
    const date = formatClosureDate(status.closedUntil.date, locale);
    const { label } = status.closedUntil;
    return label ? fill(labels.closedUntilLabel, { date, label }) : fill(labels.closedUntil, { date });
  }
  if (status.open) return status.openUntil ? fill(labels.openUntil, { time: status.openUntil }) : labels.openNow;
  const next = status.opensNext;
  if (!next) return labels.closedNow;
  return next.sameDay ? fill(labels.opensAt, { time: next.time }) : fill(labels.opensOn, { day: labels.days[next.day], time: next.time });
}

/** How often the «open now» line is checked again, so a page left open across opening time stays right. */
const REFRESH_MS = 60_000;

/** One shared empty list: a default `[]` would be a new array on every render and restart the refresh effect each time. */
const NO_CLOSURES: readonly HoursClosure[] = [];

/**
 * The opening-hours table of the contact section, with today's row marked («Σήμερα») and a line «Ανοιχτό τώρα» /
 * «Κλειστό τώρα» (UXF-37). The site is a static export, so the day and the time are read in the visitor's browser,
 * on the site's own Athens clock (`hoursStatusAt`): the static HTML holds the plain table and an empty status line
 * that keeps its height (so nothing shifts), and the browser fills both in after it has loaded. `now` pins the
 * clock for tests and for the editor preview.
 */
export function OpeningHoursList({
  rows,
  hours,
  closures = NO_CLOSURES,
  locale,
  labels,
  listLabel,
  now,
}: {
  rows: readonly HoursRow[];
  hours: readonly DayHours[];
  /** The Owner's closed days (`contact.closures`), labels already in the page's language. */
  closures?: readonly HoursClosure[];
  locale: Locale;
  labels: HoursListLabels;
  /** The table's name for a screen reader (RS-UI-C10): the section's hours title, else «Ώρες λειτουργίας». */
  listLabel?: string;
  now?: number;
}) {
  const [status, setStatus] = useState(() => (now === undefined ? null : hoursStatusAt(hours, now, closures)));

  useEffect(() => {
    if (now !== undefined) return;
    const update = () => setStatus(hoursStatusAt(hours, Date.now(), closures));
    update();
    const timer = window.setInterval(update, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [hours, closures, now]);

  const statusText = status ? statusLine(status, labels, locale) : "";
  return (
    <>
      {/* Polite: a screen reader hears the line when the browser fills it in or it changes (RS-UI-C10). */}
      <p data-hours-status="" aria-live="polite" className="mt-3 min-h-5 text-sm font-medium text-foreground">
        {statusText}
      </p>
      <ul aria-label={listLabel} className="mt-1 space-y-1 text-sm text-muted-foreground">
        {rows.map((row) => {
          const isToday = status?.today === row.day;
          return (
            <li key={row.day} className={isToday ? "flex justify-between gap-6 font-medium text-foreground" : "flex justify-between gap-6"} {...(isToday ? { "aria-current": "date" as const } : {})}>
              <span>{isToday ? `${row.label} · ${labels.today}` : row.label}</span>
              <span>{row.text}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
