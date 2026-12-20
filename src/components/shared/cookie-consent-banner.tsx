"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { smallPillButton } from "@/components/ui/button-classes";
import { BANNER_ABOVE_ACTION_BAR_CLASS, BANNER_CLASS } from "@/lib/cookie-banner-position";
import { CONSENT_BANNER_ATTRIBUTE, CONSENT_EVENT, CONSENT_STORAGE_KEY as STORAGE_KEY } from "@/lib/consent";
import { readStorage, writeStorage } from "@/lib/safe-storage";

type Consent = "accepted" | "declined";
/** "pending" only ever comes from the server snapshot — see below. */
type Status = Consent | "undecided" | "pending";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function getSnapshot(): Status {
  // Reading whether consent was already given is the GDPR "strictly
  // necessary" carve-out — it is not itself a tracking write, so this read
  // must stay unconditional, not deferred behind any consent gate.
  // `readStorage` never throws: with site data blocked the visitor is "undecided" (audit E-1).
  const stored = readStorage("local", STORAGE_KEY);
  return stored === "accepted" || stored === "declined" ? stored : "undecided";
}

/**
 * GDPR consent banner (plan 25 §3 task 3). `SiteShell` mounts it only while
 * analytics is live — `enabled` and a `beaconToken`, `analyticsActive()` in
 * `src/lib/analytics-gate.ts` — because with no tracking there is nothing to
 * consent to; it used to ship on every site, provisioned or not.
 *
 * The server snapshot is "pending", so — like `AnnouncementBar` — the banner
 * only ever appears after hydration, once the real `localStorage` value is
 * known; a static export has no per-visitor server state to decide this any
 * other way. Positioned well above the bottom edge (`bottom-20`/`bottom-24`),
 * where the phone-width quick-action bar (`MobileActionBar`) sits; with the tab bar AND the quick-action bar on
 * (`aboveActionBar`) it clears both (`src/lib/cookie-banner-position.ts`).
 */
export function CookieConsentBanner({ aboveActionBar = false }: { aboveActionBar?: boolean }) {
  const t = useTranslations("cookieBanner");
  const status = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => "pending" as const,
  );

  const decide = useCallback((value: Consent) => {
    writeStorage("local", STORAGE_KEY, value);
    // localStorage writes don't fire "storage" in the same tab.
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    window.dispatchEvent(
      new CustomEvent(CONSENT_EVENT, { detail: value }),
    );
  }, []);

  if (status !== "undecided") return null;

  return (
    <div role="region" aria-label={t("label")} {...{ [CONSENT_BANNER_ATTRIBUTE]: "" }} className={aboveActionBar ? BANNER_ABOVE_ACTION_BAR_CLASS : BANNER_CLASS}>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {t("message")}{" "}
        <Link href="/cookies" prefetch={false} className="underline hover:text-gold">
          {t("policyLink")}
        </Link>
      </p>
      <div className="mt-4 flex gap-3">
        {/* Accept and Decline look the same: neither choice is made to look like the expected one. */}
        <button {...smallPillButton("default")} type="button" onClick={() => decide("accepted")}>
          {t("accept")}
        </button>
        <button {...smallPillButton("default")} type="button" onClick={() => decide("declined")}>
          {t("decline")}
        </button>
      </div>
    </div>
  );
}
