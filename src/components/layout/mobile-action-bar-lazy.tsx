"use client";

import dynamic from "next/dynamic";

/**
 * The phone quick-actions bar (`site.mobileBar`) in its own chunk (plan 42 audit item 7): off by default, so a page of a
 * site without it no longer fetches its code. Still server-rendered exactly as before (see `mobile-tab-bar-lazy.tsx`).
 */
export const MobileActionBar = dynamic(() => import("./mobile-action-bar").then((module) => module.MobileActionBar));
