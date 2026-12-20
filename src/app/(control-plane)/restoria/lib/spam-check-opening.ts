import type { SpamCheckOptions } from "@/app/admin/host";
import type { SitePublishInfo } from "./publish-copy";

/** The two steps a site never published needs before it can have the check (the check is made in its own Cloudflare account and tied to its domain). */
const SPAM_CHECK_NOT_READY_MESSAGE = "Ο έλεγχος κατά των spam χρειάζεται πρώτα: 1) «Πρώτη δημοσίευση…», 2) «Σύνδεση τομέα…».";

/**
 * What the button opens: the «Κλειδί Brevo…» dialog, or a sentence naming both steps with the button of the first
 * (`firstPublish`: the editor's own publish path) when the site cannot have the check yet (UXF2-B5-C, B5-07).
 */
type SpamCheckOpening = { kind: "notReady"; message: string; action: "firstPublish" } | { kind: "dialog"; turnstileFirst: boolean };

/**
 * «Ρύθμιση ελέγχου κατά των spam…» of the Φόρμες tab (UXF2-B4-D review R4, R5). The check is made in the site's Cloudflare
 * account, which a site gets with its first publish: before it the dialog could only refuse (the dashboard does not offer
 * it then), so the Owner is told both steps (publish, connect the domain) and gets the first one as a button. A site without a newsletter needs only «Μόνο έλεγχος Turnstile», which
 * then takes the focus; with one, the Brevo key's save sets up the check too, so the key box keeps it.
 */
export function spamCheckOpening(info: Pick<SitePublishInfo, "provisioned">, options: SpamCheckOptions): SpamCheckOpening {
  if (!info.provisioned) return { kind: "notReady", message: SPAM_CHECK_NOT_READY_MESSAGE, action: "firstPublish" };
  return { kind: "dialog", turnstileFirst: !options.newsletterShown };
}
