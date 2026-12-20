"use client";

import { cx } from "@/lib/class-names";
import { focusConsentBanner, reopenConsent } from "@/lib/consent";
import { FOOTER_LEGAL_PAGE_CLASS } from "@/lib/parts/footer-legal-class";

/**
 * «Ρυθμίσεις Cookies»: takes the analytics decision back (GDPR Art. 7(3): withdrawing is as easy as accepting).
 * It forgets the stored choice so the banner asks again. A visitor who had accepted gets the page reloaded: the
 * beacon may already be running, and a page that loads without a stored «accepted» never starts it. Otherwise the
 * banner returns in place and the keyboard goes to it. The text comes from the server parent (`CookieSettings`) as a
 * prop, so no page carries it in the browser's catalogue. Drawn in the footer's legal row (`footer.tsx`), so it
 * sits above the phone's fixed bars like the legal links.
 */
export function CookieSettingsLink({ label }: { label: string }) {
  function reopen() {
    if (reopenConsent() === "reload") window.location.reload();
    else focusConsentBanner();
  }

  return (
    <button
      type="button"
      onClick={reopen}
      className={cx(FOOTER_LEGAL_PAGE_CLASS, "underline underline-offset-2")}
    >
      {label}
    </button>
  );
}
