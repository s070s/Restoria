import { formatDate } from "@/lib/format";

/**
 * The day of a date box written in Greek («14 Μαρτίου 2026»), or `null` while the box holds no valid day. Chromium and Edge draw a date box in the
 * browser's own language whatever its `lang` says, so the Greek form is written under the box instead (UXF-35 review M2).
 * `formatDate` parses the day by hand and formats it in UTC, so the same day shows in every time zone.
 */
export function greekDateText(value: string | null | undefined): string | null {
  return formatDate(value, "el");
}

/** The line under a date box; the box points at it with `aria-describedby`. Nothing is drawn without a text. */
export function GreekDateLine({ id, text, className = "field-desc" }: { id: string; text: string | null; className?: string }) {
  if (text === null) return null;
  return (
    <p id={id} className={className} data-greek-date="">
      {text}
    </p>
  );
}
