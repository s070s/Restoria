/**
 * The work of «Διευθύνσεις του Turnstile» (RS-AUTO-11-a, definition `lib/workflow-turnstile-hosts.ts`).
 * - The widget is the one the site's document names (`integrations.turnstile.siteKey`); a site without one is refused with
 *   the sentence that says which command makes it. The addresses wanted are `turnstileNeededHosts` (the same list the
 *   handover guide and the publish check use); `ensureWidgetHostnames` adds the missing ones and writes nothing when none is.
 * - The secret is read by name only. The Worker gets it from «Μόνο έλεγχος Turnstile» or «Κλειδί Brevo…» (not from
 *   «Επισκευή δημοσίευσης…»), so a missing secret fails the check with a sentence naming those.
 */
import { SiteError } from "../lib/site-error";
import { readSite } from "../lib/sites";
import { turnstileNeededHosts } from "../lib/turnstile-hosts";
import { TURNSTILE_HOSTS } from "../lib/workflow-turnstile-hosts";
import { ui } from "@/lib/ui-text";
import type { CloudflareClient } from "./http";
import { ensureWidgetHostnames, TURNSTILE_SECRET_NAME, workerHasSecret } from "./turnstile-widget";
import { siteTarget } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NO_WIDGET_SENTENCE =
  "Ο ιστότοπος δεν έχει ακόμη έλεγχο Turnstile. Φτιάξτε τον πρώτα με το «Μόνο έλεγχος Turnstile» ή με το «Κλειδί Brevo…».";
const NO_HOSTS_SENTENCE = "Ο ιστότοπος δεν έχει ακόμη διεύθυνση (workers.dev ή τομέα) για να μπει στον έλεγχο Turnstile. Δημοσιεύστε πρώτα τον ιστότοπο.";
const NO_SECRET_SENTENCE =
  "Το Worker του ιστότοπου δεν έχει το μυστικό κλειδί του Turnstile ({name}). Βάλτε το με το «Μόνο έλεγχος Turnstile» ή με το «Κλειδί Brevo…»· η «Επισκευή δημοσίευσης…» δεν το βάζει.";

function refusal(reason: string, sentence: string): SiteError {
  return new SiteError("invalid_request", 400, ui(sentence), { reason });
}

/** The widget's site key and the addresses it must list, from the site's document and deploy block. */
async function wanted(ctx: WorkflowStepContext) {
  const target = await siteTarget(ctx);
  const { content } = readSite(target.slug);
  const sitekey = content.integrations.turnstile.siteKey?.trim() ?? "";
  if (sitekey === "") throw refusal("no_widget", NO_WIDGET_SENTENCE);
  const { deploy } = target.site;
  const domain = deploy.domain ?? content.identity.domain?.trim() ?? null;
  const hostnames = turnstileNeededHosts({ url: deploy.url, domain, cloudflare: deploy.cloudflare });
  if (hostnames.length === 0) throw refusal("no_hosts", NO_HOSTS_SENTENCE);
  return { ...target, sitekey, hostnames };
}

/** The widget's own hostnames, or `null` when it is not there. GET only, so the plan may use it. */
async function widgetDomains(cf: CloudflareClient, accountId: string, sitekey: string): Promise<string[] | null> {
  const path = `/accounts/${encodeURIComponent(accountId)}/challenges/widgets/${encodeURIComponent(sitekey)}`;
  const widget = await cf.getOrNull<{ domains?: unknown }>(path);
  if (!widget) return null;
  return Array.isArray(widget.domains) ? widget.domains.filter((domain): domain is string => typeof domain === "string") : [];
}

async function addHostnames(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const { cf, accountId, sitekey, hostnames } = await wanted(ctx);
  const result = await ensureWidgetHostnames(cf, accountId, sitekey, hostnames);
  const list = result.domains.join(", ");
  return { detail: result.changed ? ui("Ο έλεγχος Turnstile έχει τώρα τις διευθύνσεις: {list}.", { list }) : ui("Ο έλεγχος Turnstile είχε ήδη όλες τις διευθύνσεις: {list}.", { list }) };
}

async function checkSecret(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { cf, accountId, site } = await siteTarget(ctx);
  if (await workerHasSecret(cf, accountId, site.workerName, TURNSTILE_SECRET_NAME)) return { ok: true, detail: ui("Το Worker έχει το μυστικό κλειδί του Turnstile.") };
  return { ok: false, detail: ui(NO_SECRET_SENTENCE, { name: TURNSTILE_SECRET_NAME }) };
}

export const TURNSTILE_HOSTS_IMPL: WorkflowImplementation = {
  definition: TURNSTILE_HOSTS,
  handlers: {
    "widget-hosts": {
      async plan(ctx) {
        const { cf, accountId, sitekey, hostnames } = await wanted(ctx);
        const listed = await widgetDomains(cf, accountId, sitekey);
        if (listed === null) return { state: "will_create" };
        const known = new Set(listed.map((domain) => domain.toLowerCase()));
        const missing = hostnames.filter((hostname) => !known.has(hostname));
        return missing.length === 0 ? { state: "exists", detail: listed.join(", ") } : { state: "will_create", detail: ui("Θα προστεθούν: {list}.", { list: missing.join(", ") }) };
      },
      run: addHostnames,
    },
    "worker-secret": {
      async plan() {
        return { state: "will_create" };
      },
      check: checkSecret,
    },
  },
};
