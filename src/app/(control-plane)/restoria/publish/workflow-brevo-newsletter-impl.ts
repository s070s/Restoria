/**
 * The work of «Newsletter με Brevo» (RS-AUTO-10, definition `lib/workflow-brevo-newsletter.ts`).
 * - «Στοιχεία του ιστότοπου»: the domain and the site's name into the run's values (they fill the copy boxes).
 * - «Επαλήθευση του τομέα»: Brevo's `brevo-code:` TXT on the domain, read from public DNS.
 * - «Κλειδί API»: `saveBrevoKey` (Brevo accepts it, Turnstile is ready, the Worker gets it) and then the encrypted key
 *   store (`site-keys.ts`), whose date starts the four-month Brevo sign-in reminder (`lib/reminders.ts`). The key is in
 *   memory only for this; it never reaches the run's values, an audit line or an error.
 * - «Κατάσταση» and «Δοκιμαστική εγγραφή»: Brevo's `GET /v3/account` and `GET /v3/contacts/{email}` with the stored key.
 * - «Λίστα και πρότυπο»: the two numbers into the site's `integrations.brevo`; the next publish puts them on the published site.
 */
import { BREVO_NEWSLETTER } from "../lib/workflow-brevo-newsletter";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { readSite, saveSiteContent } from "../lib/sites";
import { ui } from "@/lib/ui-text";
import { saveBrevoKey } from "./brevo-key";
import { publishError } from "./errors";
import type { HttpFetch } from "./http";
import { requireProvisioned } from "./operation-base";
import { readPublicTxt } from "./public-dns";
import { registerSecret } from "./redact";
import { defaultDomain } from "./site-domain";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { siteSlugOf } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const BREVO_API = "https://api.brevo.com/v3";
const BREVO_TIMEOUT_MS = 15_000;
const BREVO_CODE_PREFIX = "brevo-code:";

const NO_KEY_SENTENCE = "Δεν υπάρχει αποθηκευμένο κλειδί Brevo για τον ιστότοπο· ολοκληρώστε πρώτα το βήμα «Κλειδί API του Brevo».";
const KEY_REFUSED_SENTENCE = "Το Brevo δεν δέχεται πια το αποθηκευμένο κλειδί. Φτιάξτε νέο με «Ανανέωση κλειδιού Brevo».";
const BREVO_DOWN_SENTENCE = "Το Brevo δεν απάντησε. Δοκιμάστε ξανά σε λίγο.";

/** One read of Brevo's API with a key: the status and the JSON body (`null` when it has none). */
async function brevoGet(fetch: HttpFetch, key: string, path: string): Promise<{ status: number; body: unknown }> {
  registerSecret(key);
  let response: Response;
  try {
    response = await fetch(`${BREVO_API}${path}`, {
      method: "GET",
      headers: { "api-key": key, accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
    });
  } catch {
    throw publishError("provider_error", { provider: "brevo", reason: "unreachable" }, ui(BREVO_DOWN_SENTENCE));
  }
  const body: unknown = await response.json().catch(() => null);
  return { status: response.status, body };
}

async function storedKey(slug: string): Promise<string> {
  const key = await readSiteKey(slug, "brevo");
  if (!key) throw new SiteError("invalid_request", 409, ui(NO_KEY_SENTENCE), { reason: "no_brevo_key" });
  registerSecret(key);
  return key;
}

function slugOf(ctx: WorkflowStepContext): string {
  return siteSlugOf(ctx.accountKey);
}

/** The site's domain and name (a site without a domain is refused: Brevo's sender and Turnstile need it). */
function siteDetails(slug: string): { domain: string; siteName: string } {
  const site = requireProvisioned(slug);
  const domain = defaultDomain(slug, site);
  if (!domain) throw new SiteError("invalid_request", 409, ui("Ο ιστότοπος δεν έχει τομέα. Γράψτε τον στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Τομέας» και ξεκινήστε τη ροή ξανά."), { field: "domain" });
  return { domain, siteName: readSite(slug).meta.displayName };
}

function numberOf(value: string | undefined): number | null {
  return value !== undefined && /^[0-9]{1,9}$/.test(value) ? Number(value) : null;
}

async function checkDomainCode(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const domain = ctx.inputs.domain ?? siteDetails(slugOf(ctx)).domain;
  const values = await readPublicTxt(ctx.deps.fetch, domain);
  if (values === null) return { ok: false, detail: ui("Δεν διαβάστηκε το DNS του τομέα· δοκιμάστε ξανά σε λίγο.") };
  if (!values.some((value) => value.startsWith(BREVO_CODE_PREFIX))) {
    return { ok: false, detail: ui("Ο κωδικός του Brevo δεν φαίνεται ακόμη στο DNS του {domain}. Αν μόλις τον προσθέσατε, περιμένετε λίγα λεπτά και ξαναδοκιμάστε.", { domain }) };
  }
  return { ok: true, detail: ui("Ο τομέας {domain} έχει τον κωδικό του Brevo.", { domain }) };
}

async function saveKey(ctx: WorkflowStepContext, pasted: string | undefined): Promise<{ ok: boolean; detail: string }> {
  const key = pasted?.trim() ?? "";
  if (key === "") return { ok: false, detail: ui("Επικολλήστε πρώτα το κλειδί.") };
  registerSecret(key);
  const slug = slugOf(ctx);
  try {
    const saved = await saveBrevoKey(slug, key, ctx.deps);
    await writeSiteKey(slug, "brevo", key, new Date());
    return { ok: true, detail: saved.publishNeeded ? ui("Το κλειδί αποθηκεύτηκε· η επόμενη «Δημοσίευση» ενεργοποιεί τον έλεγχο Turnstile της φόρμας.") : ui("Το κλειδί αποθηκεύτηκε.") };
  } catch (err) {
    // A refusal the Owner can act on keeps the step open with its sentence; anything else fails the step.
    if (err instanceof SiteError && (err.code === "invalid_request" || err.code === "provider_auth")) return { ok: false, detail: err.message };
    throw err;
  }
}

async function readAccountState(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { status, body } = await brevoGet(ctx.deps.fetch, await storedKey(slugOf(ctx)), "/account");
  if (status === 401 || status === 403) throw publishError("provider_auth", { provider: "brevo", status }, ui(KEY_REFUSED_SENTENCE));
  if (status !== 200 || !isRecord(body)) throw publishError("provider_error", { provider: "brevo", status }, ui(BREVO_DOWN_SENTENCE));
  const company = typeof body.companyName === "string" ? body.companyName : "";
  const plans = Array.isArray(body.plan) ? body.plan.filter(isRecord).map((plan) => String(plan.type ?? "")).filter(Boolean) : [];
  return { ok: true, detail: ui("Λογαριασμός Brevo: {company} · πλάνο: {plan}.", { company: company || "—", plan: plans.join(", ") || "—" }) };
}

function writeNumbers(ctx: WorkflowStepContext): string {
  const listId = numberOf(ctx.inputs.list);
  const doiTemplateId = numberOf(ctx.inputs.template);
  if (listId === null || doiTemplateId === null) {
    throw new SiteError("invalid_request", 409, ui("Λείπει ο αριθμός της λίστας ή του προτύπου· ξεκινήστε τη ροή ξανά."), { reason: "brevo_numbers" });
  }
  const slug = slugOf(ctx);
  const { meta, content } = readSite(slug);
  const current = content.integrations.brevo;
  if (Number(current.listId) === listId && current.doiTemplateId === doiTemplateId) return ui("Ο ιστότοπος έχει ήδη τη λίστα {list} και το πρότυπο {template}.", { list: listId, template: doiTemplateId });
  const integrations = { ...content.integrations, brevo: { ...current, listId, doiTemplateId } };
  saveSiteContent(slug, { ...content, integrations }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  return ui("Αποθηκεύτηκαν η λίστα {list} και το πρότυπο {template}· η επόμενη «Δημοσίευση» τα βάζει στον δημοσιευμένο ιστότοπο.", { list: listId, template: doiTemplateId });
}

async function checkContact(ctx: WorkflowStepContext, pasted: string | undefined): Promise<{ ok: boolean; detail: string }> {
  const email = pasted?.trim() ?? "";
  const listId = numberOf(ctx.inputs.list) ?? Number(readSite(slugOf(ctx)).content.integrations.brevo.listId);
  const { status, body } = await brevoGet(ctx.deps.fetch, await storedKey(slugOf(ctx)), `/contacts/${encodeURIComponent(email)}?identifierType=email_id`);
  if (status === 404) return { ok: false, detail: ui("Η επαφή δεν έφτασε ακόμη στο Brevo. Ελέγξτε ότι πατήσατε τον σύνδεσμο του μηνύματος επιβεβαίωσης και ξαναδοκιμάστε.") };
  if (status === 401 || status === 403) throw publishError("provider_auth", { provider: "brevo", status }, ui(KEY_REFUSED_SENTENCE));
  if (status !== 200 || !isRecord(body)) throw publishError("provider_error", { provider: "brevo", status }, ui(BREVO_DOWN_SENTENCE));
  const lists = Array.isArray(body.listIds) ? body.listIds.map(Number) : [];
  if (!lists.includes(listId)) return { ok: false, detail: ui("Η επαφή υπάρχει, αλλά όχι ακόμη στη λίστα {list}· πατήστε τον σύνδεσμο του μηνύματος επιβεβαίωσης και ξαναδοκιμάστε.", { list: listId }) };
  return { ok: true, detail: ui("Η δοκιμαστική εγγραφή έφτασε στη λίστα {list}. Το newsletter λειτουργεί.", { list: listId }) };
}

const NEEDS_YOU = { async plan() { return { state: "needs_you" as const }; } };

export const BREVO_NEWSLETTER_IMPL: WorkflowImplementation = {
  definition: BREVO_NEWSLETTER,
  handlers: {
    "site-details": {
      async plan(ctx) {
        const { domain } = siteDetails(slugOf(ctx));
        return { state: "will_create", detail: ui("Τομέας: {domain}", { domain }) };
      },
      async run(ctx) {
        const details = siteDetails(slugOf(ctx));
        return { detail: ui("Τομέας: {domain}", { domain: details.domain }), outputs: details };
      },
    },
    "brevo-account": NEEDS_YOU,
    "domain-auth": { ...NEEDS_YOU, check: checkDomainCode },
    sender: NEEDS_YOU,
    list: NEEDS_YOU,
    template: NEEDS_YOU,
    "api-key": { ...NEEDS_YOU, check: saveKey },
    "account-state": {
      async plan() {
        return { state: "will_create" };
      },
      check: readAccountState,
    },
    "site-settings": {
      async plan() {
        return { state: "will_create" };
      },
      async run(ctx) {
        return { detail: writeNumbers(ctx) };
      },
    },
    "test-signup": { ...NEEDS_YOU, check: checkContact },
  },
};
