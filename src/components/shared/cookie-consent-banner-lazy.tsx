"use client";

import dynamic from "next/dynamic";

/**
 * The cookie banner in its own chunk (plan 42 audit item 7). `SiteShell` mounts it only while analytics is live, and it draws
 * nothing on the server (see `cookie-consent-banner.tsx`), so a site without analytics no longer fetches its code, and one
 * with it fetches the code after the page, as the banner appears only after hydration anyway.
 */
export const CookieConsentBanner = dynamic(() => import("./cookie-consent-banner").then((module) => module.CookieConsentBanner));
