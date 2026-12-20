import type { Content } from "@/lib/schema";
import { newsletterSchema } from "@/lib/schemas";
import { routePath } from "@/lib/seo";
import type { Locale } from "@/lib/types";
import {
  buildDoiRequestBody,
  hasBrevoDoiConfig,
  isDuplicateContactError,
  type BrevoErrorBody,
  type NewsletterError,
} from "@/lib/newsletter";
import { content } from "./forms";
import { isJsonRequest, isSameOriginRequest, MAX_NEWSLETTER_BYTES, readJsonBodyCapped } from "./request-guards";
import { verifyTurnstile } from "./turnstile";

const BREVO_DOI_URL = "https://api.brevo.com/v3/contacts/doubleOptinConfirmation";


/**
 * `{ ok: false }` with no `error` is a bad request (400): not same-origin JSON, too big, or no valid address.
 * `newsletter_unavailable` and `newsletter_failed` are the site's own problem, never the visitor's, so the form
 * says so instead of «thanks»; `turnstile_failed` (403) is a human check that did not pass, `forbidden_origin` (403)
 * a request another site's page sent.
 */
type NewsletterResult = { ok: true } | { ok: false; error?: NewsletterError };

/** What the route reads from the site's document; tests pass their own. */
export interface NewsletterSettings {
  brevo: Content["integrations"]["brevo"];
  domain: string | null;
  /** The site's pages: the return page counts only while the site still serves it. */
  pages: readonly { slug: string; enabled: boolean }[];
  /** `integrations.turnstile.siteKey`: set = the signup form shows the Turnstile check and the route verifies it. */
  turnstileSiteKey?: string | null;
}

/** Read at call time (not at import), so the Worker's tests can switch the bundled document's Brevo set-up. */
function bundledSettings(): NewsletterSettings {
  return {
    brevo: content.integrations.brevo,
    domain: content.identity.domain,
    pages: content.pages,
    turnstileSiteKey: content.integrations.turnstile.siteKey,
  };
}

/**
 * Where Brevo's confirmation link lands: the chosen return page in the visitor's language (`/el/services`), or the
 * site's root (`/`, which forwards to Greek) while none is chosen, or when the chosen one was since deleted or
 * switched off. The home page is the root too.
 */
export function returnPathFor(settings: NewsletterSettings, locale: Locale | undefined): string {
  const slug = settings.brevo.returnPage;
  if (!slug || slug === "home") return "/";
  const page = settings.pages.find((candidate) => candidate.slug === slug);
  if (!page || !page.enabled) return "/";
  return `/${locale ?? "el"}${routePath(slug)}`;
}

/** The HTTP status of a result: the form tells «try later» (503/502) apart from «check the address» (400). */
export function newsletterStatus(result: NewsletterResult): number {
  if (result.ok) return 200;
  if (result.error === "newsletter_unavailable") return 503;
  if (result.error === "newsletter_failed") return 502;
  if (result.error === "turnstile_failed" || result.error === "forbidden_origin") return 403;
  return 400;
}

/**
 * `POST /api/newsletter` (plan 23 §9): adds a visitor to the site's Brevo list through Brevo's double opt-in, so
 * nothing is added until the visitor clicks the link Brevo emails (that click is the consent step;
 * `newsletterSchema` has no consent field, schemas.ts explains why). The pure helpers live in
 * `src/lib/newsletter.ts`; this is the Worker-shaped wrapper. Deliberately not folded into `index.ts`'s generic
 * `/api/forms/:formId` pipeline: that one emails the site owner, this one calls Brevo.
 *
 * In order, each answer before any later work:
 * 1. not same-origin ⇒ `forbidden_origin` (403, the editor routes' code); not `application/json` ⇒ `{ ok: false }`
 *    (`./request-guards`; `src/lib/submit.ts` sends exactly same-origin JSON), so a cross-site form cannot sign an
 *    address up;
 * 2. Brevo not set up — no list, template or domain in the document, or no `BREVO_API_KEY` secret ⇒
 *    `newsletter_unavailable` (503). Like the contact form's `delivery_disabled` it fails closed and comes before
 *    the body is read: the address would otherwise be thanked for and silently lost (plan 39 task 3);
 * 3. a body over `MAX_NEWSLETTER_BYTES` (4 KiB; `readJsonBodyCapped` never reads a declared bigger one and stops a
 *    chunked one at the cap) or malformed JSON ⇒ `{ ok: false }`;
 * 4. Turnstile (plan 39 S6), like `/api/forms/*`: before the address is looked at, so a bot learns nothing from a
 *    validation error. Checked when the site has a Turnstile site key; a site key with no `TURNSTILE_SECRET_KEY` on
 *    the Worker ⇒ `newsletter_unavailable` (503, before the body is read, AUD-15-d-001); a site with no Turnstile set
 *    up keeps working, protected by the per-IP rate limit alone. A missing or wrong token ⇒ `turnstile_failed` (403);
 * 5. an invalid address ⇒ `{ ok: false }`;
 * 6. Brevo's answer: success or «already subscribed» (`isDuplicateContactError`, the visitor is on the list) ⇒
 *    `{ ok: true }`; any other answer, or no answer at all ⇒ `newsletter_failed` (502), logged without the key.
 */
export async function handleNewsletterSignup(
  request: Request,
  brevoApiKey: string | undefined,
  settings: NewsletterSettings = bundledSettings(),
  turnstile: TurnstileCheck = {},
): Promise<NewsletterResult> {
  if (!isSameOriginRequest(request)) return { ok: false, error: "forbidden_origin" };
  if (!isJsonRequest(request)) return { ok: false };

  const { brevo, domain } = settings;
  if (!hasBrevoDoiConfig(brevo, domain) || !brevoApiKey) return { ok: false, error: "newsletter_unavailable" };

  // A site key with no Worker secret is a half-finished set-up: fail closed like the contact form, never skip the check.
  if (settings.turnstileSiteKey && !turnstile.secret) {
    console.error("[newsletter] Turnstile site key is set but the Worker has no TURNSTILE_SECRET_KEY");
    return { ok: false, error: "newsletter_unavailable" };
  }

  const read = await readJsonBodyCapped(request, MAX_NEWSLETTER_BYTES);
  if (!read.ok) return { ok: false };

  if (!(await passesTurnstile(read.body, settings, turnstile))) return { ok: false, error: "turnstile_failed" };

  const parsed = newsletterSchema.safeParse(read.body);
  if (!parsed.success) return { ok: false };

  const body = buildDoiRequestBody({
    email: parsed.data.email,
    // Narrowed by hasBrevoDoiConfig() above, not re-provable to tsc from the document's nullable field types.
    listId: brevo.listId as string | number,
    templateId: brevo.doiTemplateId as number,
    domain: domain as string,
    returnPath: returnPathFor(settings, parsed.data.locale),
  });
  return sendToBrevo(brevoApiKey, body);
}

/** What the route needs to verify Turnstile: the Worker's secret and the visitor's address (both optional in tests). */
interface TurnstileCheck {
  secret?: string;
  remoteIp?: string;
}

/** The token the form sent along with the address: a string, or nothing. */
function turnstileTokenOf(body: unknown): string {
  const token = (body as { turnstileToken?: unknown } | null)?.turnstileToken;
  return typeof token === "string" ? token : "";
}

/**
 * Whether the signup may go on. Enforced for a site that has a Turnstile site key (the caller already refused one
 * whose Worker has no secret); a site with no Turnstile set up has nothing to check and the rate limit is the protection.
 */
async function passesTurnstile(body: unknown, settings: NewsletterSettings, turnstile: TurnstileCheck): Promise<boolean> {
  if (!settings.turnstileSiteKey) return true;
  if (!turnstile.secret) return false;
  const token = turnstileTokenOf(body);
  if (token === "") return false;
  try {
    return await verifyTurnstile(token, turnstile.secret, turnstile.remoteIp);
  } catch {
    return false;
  }
}

/** The one Brevo call: `{ ok: true }` when the visitor is (or already was) on the list, else `newsletter_failed`. */
async function sendToBrevo(brevoApiKey: string, body: ReturnType<typeof buildDoiRequestBody>): Promise<NewsletterResult> {
  let response: Response;
  try {
    response = await fetch(BREVO_DOI_URL, {
      method: "POST",
      headers: { "api-key": brevoApiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    console.error("[newsletter] Brevo did not answer");
    return { ok: false, error: "newsletter_failed" };
  }
  if (response.ok) return { ok: true };

  const errorBody = (await response.json().catch(() => null)) as BrevoErrorBody | null;
  if (isDuplicateContactError(errorBody)) return { ok: true };
  // Only the status and Brevo's short error code (a wrong list or template, a revoked key): never the body, which can echo the address.
  const brevoCode = typeof errorBody?.code === "string" ? errorBody.code : "none";
  console.error(`[newsletter] Brevo refused: status=${response.status} code=${brevoCode}`);
  return { ok: false, error: "newsletter_failed" };
}
