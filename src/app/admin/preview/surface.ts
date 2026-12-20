import type { EditorSurface } from "@/components/shared/editor-surface";
import { ui } from "@/lib/ui-text";

/**
 * What the editor's preview shows in place of a third-party widget (plan 34, DESIGN §3.5/§4.7): provided by
 * `PreviewApp` through `EditorSurfaceProvider`, so these sentences ship in `/admin/preview` only, never in a
 * public page's bundle.
 */

/** Instead of the Cal.com widget (`CalBooking`). */
export const BOOKING_PLACEHOLDER = "Η κράτηση εμφανίζεται στον δημοσιευμένο ιστότοπο.";
/** Instead of the Cloudflare challenge (`TurnstileWidget`). */
export const TURNSTILE_PLACEHOLDER = "Ο έλεγχος ασφαλείας της φόρμας εμφανίζεται στον δημοσιευμένο ιστότοπο.";

let lastSurface: EditorSurface | null = null;

/**
 * The same placeholders in the interface language now (the constants above stay Greek: they are the keys). The same
 * object comes back while the texts are the same, so the preview's context does not change on every draw.
 */
export function previewSurface(): EditorSurface {
  const booking = ui(BOOKING_PLACEHOLDER);
  const turnstile = ui(TURNSTILE_PLACEHOLDER);
  if (lastSurface && lastSurface.booking === booking && lastSurface.turnstile === turnstile) return lastSurface;
  lastSurface = { booking, turnstile };
  return lastSurface;
}
