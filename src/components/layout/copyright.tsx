"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

interface CopyrightProps {
  /** The client's legal name, resolved on the server from `identity.name`. */
  name: string;
  /** The year the site was generated — what the server renders. */
  buildYear: number;
}

/** The calendar does not notify anyone, so there is nothing to subscribe to. */
const noSubscribe = () => () => {};

/**
 * The footer's `© {year} {name}` line, with the year read from the visitor's
 * clock rather than the build machine's.
 *
 * A client component for one number, deliberately. This is a static export
 * that nobody rebuilds after handover, so `new Date().getFullYear()` in the
 * server-rendered footer froze the year at whatever it was on delivery day —
 * wrong from the following 1 January, on every site the template produces,
 * and exactly the staleness a visitor reads as an abandoned business.
 *
 * `useSyncExternalStore` rather than an effect: it is the API for a value
 * that legitimately differs between server and client, so React renders
 * `buildYear` during hydration (markup matches) and swaps in the real year
 * immediately after, with no cascading re-render.
 */
export function Copyright({ name, buildYear }: CopyrightProps) {
  const t = useTranslations("footer");
  const year = useSyncExternalStore(
    noSubscribe,
    () => new Date().getFullYear(),
    () => buildYear,
  );

  return (
    <p className="max-w-full [overflow-wrap:anywhere]">
      {name.trim() ? t("rights", { year, name }) : t("rightsNoName", { year })}
    </p>
  );
}
