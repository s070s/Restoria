import { z } from "zod";

// No `consent` checkbox here — deliberately, not an oversight (plan 18 §3
// task 4). Brevo's double opt-in flow (functions/api/newsletter.ts) IS the
// explicit, verifiable consent action: nothing is added to any list until the
// visitor clicks the confirmation link Brevo emails them. A checkbox here
// would duplicate that same affirmative step, not add a missing one.
export const newsletterSchema = z.object({
  email: z.email(),
  /** The page's language, so Brevo's confirmation link lands on the return page in that language (plan 39). */
  locale: z.enum(["el", "en"]).optional(),
});
