"use client";

import { useEffect, useState } from "react";
import { formatRanges } from "@/lib/hours";
import { todayHoursAt, type HoursClosure } from "@/lib/open-now";
import type { DayHours } from "@/lib/types";

/** Today's opening ranges as one line, or `closedLabel`, for the office's day at `instant`. */
export function heroHoursText(hours: readonly DayHours[], closures: readonly HoursClosure[], instant: number, closedLabel: string): string {
  const today = todayHoursAt(hours, instant, closures);
  return today.open ? formatRanges(today.ranges) : closedLabel;
}

/** How often the line is worked out again, so a page left open past midnight stays right. */
const REFRESH_MS = 60_000;

/**
 * The first screen's «Σημερινό ωράριο» card line (RS-UI-HERO-CARD): «Σήμερα» and today's hours. The site is a static export,
 * so the day is read in the visitor's browser on the office's own clock (`todayHoursAt`): the static HTML holds the label and
 * an empty span on the same line, so nothing shifts when it is filled. Every word arrives as a prop (this namespace never
 * reaches the browser). `now` pins the clock for tests.
 */
export function HeroHoursToday({
  hours,
  closures,
  todayLabel,
  closedLabel,
  className,
  now,
}: {
  hours: readonly DayHours[];
  closures: readonly HoursClosure[];
  todayLabel: string;
  closedLabel: string;
  className?: string;
  now?: number;
}) {
  const [text, setText] = useState("");

  useEffect(() => {
    const update = () => setText(heroHoursText(hours, closures, now ?? Date.now(), closedLabel));
    update();
    const timer = window.setInterval(update, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [hours, closures, closedLabel, now]);

  return (
    <p className={className}>
      <span>{todayLabel}</span> <span data-hero-hours-text="">{text}</span>
    </p>
  );
}
