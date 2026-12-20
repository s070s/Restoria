"use client";

import dynamic from "next/dynamic";

/**
 * The analytics beacon in its own chunk (plan 42 audit item 7): it draws nothing and starts only after the visitor's consent
 * (see `analytics-beacon.tsx`), so a site without analytics no longer fetches its code.
 */
export const AnalyticsBeacon = dynamic(() => import("./analytics-beacon").then((module) => module.AnalyticsBeacon));
