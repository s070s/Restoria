import { readStorage, removeStorage } from "@/lib/safe-storage";

/**
 * The visitor's analytics-consent decision, shared by `CookieConsentBanner` (which records it) and
 * `AnalyticsBeacon` (which waits for it). Neutral names on purpose (audit I47): they ship in every page's
 * JavaScript, so they carry no product or vertical name. Renamed from `restoria-consent` /
 * `restoria:consent` on 2026-10-04, while no site had analytics on, so no visitor's saved choice was lost.
 */

/** `localStorage` key holding `"accepted"` or `"declined"`. */
export const CONSENT_STORAGE_KEY = "site-consent";

/** Window event the banner dispatches on Accept/Decline; its `detail` is the decision. */
export const CONSENT_EVENT = "site:consent";

/** The `detail` of `CONSENT_EVENT` when a visitor takes an earlier decision back (GDPR Art. 7(3)): the beacon stops, the banner asks again. */
export const WITHDRAWN = "withdrawn";

/**
 * Takes the visitor's decision back: forgets it, so the banner asks again, and tells the beacon to stop.
 * Returns whether the visitor had accepted: the beacon may then already be running in this page, and only a reload
 * stops it for sure, so the caller reloads.
 */
export function withdrawConsent(): boolean {
  const wasAccepted = readStorage("local", CONSENT_STORAGE_KEY) === "accepted";
  removeStorage("local", CONSENT_STORAGE_KEY);
  // localStorage changes don't fire "storage" in the same tab (as in the banner's own `decide`). After an accepted
  // choice the caller reloads, so the banner is not woken here: it would flash up for the moment before the reload.
  if (!wasAccepted) window.dispatchEvent(new Event("storage"));
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: WITHDRAWN }));
  return wasAccepted;
}

/** What the cookie link does next (RES-ENG-01): `"reload"` after an accepted choice, `"focus"` for the banner otherwise. */
type ReopenAction = "reload" | "focus";

/** The decision of the footer's «Ρυθμίσεις Cookies» link: takes the choice back and says what the page does next. */
export function reopenConsent(): ReopenAction {
  return withdrawConsent() ? "reload" : "focus";
}

/**
 * Whether a beacon that is running must stop because ANOTHER tab withdrew the decision (RES-ENG-02): the browser tells
 * the other tabs with a real "storage" event for the consent key (or for a cleared storage, `key` null), and only a
 * reload stops a beacon that already ran. The choice is read from the storage, not from the event's `newValue`: the
 * banner's own same-tab "storage" event for this key carries none, and the storage says "accepted" then. The plain
 * event `withdrawConsent` dispatches in its own tab has no key and is not a withdrawal of this one.
 */
export function withdrawnInAnotherTab(eventKey: string | null | undefined, storedChoice: string | null, beaconRunning: boolean): boolean {
  if (!beaconRunning) return false;
  const aboutConsent = eventKey === CONSENT_STORAGE_KEY || eventKey === null;
  return aboutConsent && storedChoice !== "accepted";
}

/** Marks the banner's box, so the keyboard can be handed to it (`focusConsentBanner`). */
export const CONSENT_BANNER_ATTRIBUTE = "data-consent-banner";

/**
 * Moves the keyboard to the banner's first button once the banner is drawn: after a declined choice is taken back
 * the banner returns in the same page, and the focus would otherwise stay on the link that has just done its work.
 * The banner draws on the "storage" event `withdrawConsent` dispatched; the next frame is after that.
 */
export function focusConsentBanner(): void {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(`[${CONSENT_BANNER_ATTRIBUTE}] button`)?.focus();
  });
}

/** Cloudflare Web Analytics' script: `AnalyticsBeacon` adds it only after Accept, so a served page never carries it. */
export const ANALYTICS_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
