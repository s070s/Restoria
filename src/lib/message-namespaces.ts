import type { AbstractIntlMessages } from "next-intl";

/**
 * Which message namespaces reach the browser (audit I47, plan 36 WP5).
 *
 * `[locale]/layout.tsx` used to hand `NextIntlClientProvider` the whole catalogue, so every page of every site
 * carried every text in its HTML and in each `.txt` payload. Server components translate on the server and need
 * nothing here; only the client components (`"use client"` files that call `useTranslations`) read the
 * provider's messages. So the provider gets those namespaces only.
 *
 * `message-namespaces.test.ts` scans every public `"use client"` file and fails when one reads a namespace this
 * list does not send: a missing namespace would show the raw key to a visitor.
 */

/** Namespaces read by client components (header, footer, forms, consent, error page). */
export const CLIENT_NAMESPACES = [
  "common",
  "nav",
  "footer",
  "validation",
  "consent",
  "cookieBanner",
  "mobileBar",
  "forms",
  "error",
  // Plan 36 WP2: the navbar (a client component) reads the skip link and registry labels.
  "chrome",
  // SITE-007: the carousel (a client component) names its region and slides in the page's language.
  "carousel",
] as const;

/** The part of the catalogue the browser needs. */
export function clientMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const namespace of CLIENT_NAMESPACES) {
    const group = messages[namespace];
    if (group !== undefined) picked[namespace] = group;
  }
  return picked;
}
