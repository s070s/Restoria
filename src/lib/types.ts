import type { TimeRange } from "@/lib/hours";

export type { TimeRange };
export type Locale = "el" | "en";

export type Weekday =
  | "sunday"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";

export interface DayHours {
  day: Weekday;
  open: boolean;
  /**
   * Every stretch the business is open that day, in order — one entry for a
   * normal day, two for a split shift ("09:00-13:00, 17:00-20:00"). Empty
   * whenever `open` is false. `formatRanges` renders it for display; the
   * legacy single `times` string is normalized into this on load
   * (`normalizeDayHours`), so content.json may still carry either shape.
   */
  ranges: TimeRange[];
}
