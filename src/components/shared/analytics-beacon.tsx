"use client";

import { useEffect } from "react";
import { ANALYTICS_BEACON_SRC as BEACON_SRC, CONSENT_EVENT, CONSENT_STORAGE_KEY as STORAGE_KEY, WITHDRAWN, withdrawnInAnotherTab } from "@/lib/consent";
import { readStorage } from "@/lib/safe-storage";

interface AnalyticsBeaconProps {
  enabled: boolean;
  beaconToken: string | null;
}

/**
 * Consent-gated Cloudflare Web Analytics beacon (plan 25 §3 task 4). Takes
 * `{enabled, beaconToken}` from `getAnalyticsConfig()` (p25-01), passed down
 * from the server-rendered layout (wired in p25-05) — this is a client
 * component and can't call that accessor itself.
 *
 * The core thing this component exists to prove: the beacon genuinely does
 * not fire before consent. A static export has no per-visitor request-time
 * compute, so gating can only be a client-side decision made after
 * hydration — this component therefore ALWAYS returns `null` (no SSR branch
 * that could differ; the initial static HTML never contains the beacon
 * script) and does every bit of gating/injection inside effects.
 *
 * Injects via a manually created `<script>` element, not `next/script`:
 * `next/script`'s API is declarative (you render a `<Script>` element to get
 * one), which doesn't fit "this component's render output is always `null`"
 * — an imperative `document.createElement` keeps that invariant literal and
 * trivially true regardless of consent state.
 */
export function AnalyticsBeacon({ enabled, beaconToken }: AnalyticsBeaconProps) {
  useEffect(() => {
    if (!enabled || !beaconToken) return;
    return startConsentGatedBeacon(beaconToken);
  }, [enabled, beaconToken]);

  return null;
}

/**
 * The effect's work, apart from React so it can be tried without a browser: adds the beacon for a visitor who already
 * accepted or accepts now, takes it out of the page when the decision is withdrawn, and returns the stop function.
 */
export function startConsentGatedBeacon(beaconToken: string): () => void {
  let injected = false;
  const inject = () => {
    if (injected || document.querySelector(`script[src="${BEACON_SRC}"]`)) return;
    injected = true;
    const script = document.createElement("script");
    script.defer = true;
    script.src = BEACON_SRC;
    script.setAttribute("data-cf-beacon", JSON.stringify({ token: beaconToken }));
    document.head.appendChild(script);
  };

  // Returning visitor who already decided in a past session.
  // `readStorage` never throws: with site data blocked nothing was accepted (audit E-1).
  if (readStorage("local", STORAGE_KEY) === "accepted") {
    inject();
  }

  // First-time visitor accepting live, this session, no reload — the
  // event CookieConsentBanner.decide() dispatches on Accept/Decline. A visitor who takes the decision back
  // (`withdrawConsent`) removes the script, so nothing more is added to the page; the link reloads the page
  // after an accepted choice, which stops a beacon that already ran.
  const onConsent = (event: Event) => {
    const detail = (event as CustomEvent<string>).detail;
    if (detail === "accepted") inject();
    if (detail === WITHDRAWN) {
      document.querySelector(`script[src="${BEACON_SRC}"]`)?.remove();
      injected = false;
    }
  };
  window.addEventListener(CONSENT_EVENT, onConsent);
  // The decision withdrawn in another tab reaches this one only as the browser's "storage" event: a beacon already
  // running here stops only with a reload, as after the link's own accepted choice.
  const onStorage = (event: Event) => {
    // Running: added by this effect, or already in the page from an earlier run of it (a client navigation remounts the
    // shell while the script stays in `<head>`, and `inject` then leaves `injected` false) (RES3-02).
    const running = injected || document.querySelector(`script[src="${BEACON_SRC}"]`) !== null;
    if (withdrawnInAnotherTab((event as StorageEvent).key, readStorage("local", STORAGE_KEY), running)) window.location.reload();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CONSENT_EVENT, onConsent);
    window.removeEventListener("storage", onStorage);
  };
}
