/**
 * The pages of other services a «human» step of an account workflow opens (RS-AUTO-01-g): one table, so no workflow
 * holds a web address of its own and the link check can ask every page whether it still exists.
 *
 * A template holds `{placeholders}`; `deepLink` fills each with `encodeURIComponent`, refuses a missing or extra
 * parameter and an unknown id (a developer error, never shown to the Owner), and only ever returns `https://`.
 * The titles are Greek source texts: a screen shows them through `ui(title)`.
 * Pure (no disk, no network), so client components may import it (`control-plane-gate.test.ts`).
 */

export const DEEP_LINK_SERVICES = ["cloudflare", "github", "brevo", "google", "registrar", "other"] as const;
export type DeepLinkService = (typeof DEEP_LINK_SERVICES)[number];

export interface DeepLinkDefinition {
  readonly service: DeepLinkService;
  /** An `https://` address with `{placeholders}`. */
  readonly template: string;
  /** Greek name of the page. */
  readonly title: string;
}

export type DeepLinkParams = Readonly<Record<string, string>>;

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

// Each address below is a well-known page, not yet confirmed against API-FACTS.md (marked `verify: API-FACTS`).
export const DEEP_LINKS = {
  // verify: API-FACTS
  "cf-tokens": { service: "cloudflare", template: "https://dash.cloudflare.com/profile/api-tokens", title: "Κλειδιά API του Cloudflare" },
  // API-FACTS CF-T9 (doc-verified): a user key's form with permissions and name filled in; all accounts, all zones.
  "cf-token-template": {
    service: "cloudflare",
    template: "https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys={keys}&accountId=*&zoneId=all&name={name}",
    title: "Νέο κλειδί API του Cloudflare, συμπληρωμένο",
  },
  // verify: API-FACTS (Cloudflare's own sign-up page, where the Doctor makes his account)
  "cf-signup": { service: "cloudflare", template: "https://dash.cloudflare.com/sign-up", title: "Εγγραφή στο Cloudflare" },
  // verify: API-FACTS
  "cf-members": { service: "cloudflare", template: "https://dash.cloudflare.com/{accountId}/members", title: "Μέλη του λογαριασμού Cloudflare" },
  // API-FACTS CF-L1 (doc-verified): the members page of an account; the dashboard asks which account when it cannot tell.
  "cf-members-pick": { service: "cloudflare", template: "https://dash.cloudflare.com/?to=/:account/members", title: "Μέλη ενός λογαριασμού Cloudflare" },
  // verify: API-FACTS
  "cf-email-routing": {
    service: "cloudflare",
    template: "https://dash.cloudflare.com/{accountId}/{zone}/email/routing/overview",
    title: "Προώθηση email του Cloudflare",
  },
  // verify: API-FACTS
  "cf-zone-overview": { service: "cloudflare", template: "https://dash.cloudflare.com/{accountId}/{zone}", title: "Επισκόπηση της διεύθυνσης στο Cloudflare" },
  // verify: API-FACTS (no documented Notifications address; the dashboard path of the account's notifications page)
  "cf-notifications": { service: "cloudflare", template: "https://dash.cloudflare.com/{accountId}/notifications", title: "Ειδοποιήσεις του Cloudflare" },
  // verify: API-FACTS
  "cf-turnstile": { service: "cloudflare", template: "https://dash.cloudflare.com/{accountId}/turnstile", title: "Turnstile του Cloudflare" },
  // verify: API-FACTS
  "gh-authorized-apps": { service: "github", template: "https://github.com/settings/applications", title: "Εγκεκριμένες εφαρμογές του GitHub" },
  // verify: API-FACTS
  "gh-tokens": { service: "github", template: "https://github.com/settings/tokens", title: "Κλειδιά πρόσβασης του GitHub" },
  // verify: API-FACTS
  "gh-org-member-privileges": {
    service: "github",
    template: "https://github.com/organizations/{org}/settings/member_privileges",
    title: "Δικαιώματα μελών του οργανισμού GitHub",
  },
  // verify: API-FACTS
  "gh-org-installations": {
    service: "github",
    template: "https://github.com/organizations/{org}/settings/installations",
    title: "Εγκαταστάσεις εφαρμογών του οργανισμού GitHub",
  },
  // verify: API-FACTS GH-O5 (the repository's settings page, with the «Danger Zone» that holds the transfer; unverified address)
  "gh-repo-settings": { service: "github", template: "https://github.com/{owner}/{repo}/settings", title: "Ρυθμίσεις αποθετηρίου στο GitHub" },
  // verify: API-FACTS
  "brevo-api-keys": { service: "brevo", template: "https://app.brevo.com/settings/keys/api", title: "Κλειδιά API του Brevo" },
  // verify: API-FACTS
  "brevo-senders": { service: "brevo", template: "https://app.brevo.com/senders/list", title: "Αποστολείς του Brevo" },
  // verify: API-FACTS BR-4 (only the API keys page is in Brevo's developer docs; these are the app's menu pages)
  "brevo-signup": { service: "brevo", template: "https://onboarding.brevo.com/account/register", title: "Εγγραφή στο Brevo" },
  // verify: API-FACTS BR-4
  "brevo-domains": { service: "brevo", template: "https://app.brevo.com/senders/domain/list", title: "Τομείς του Brevo" },
  // verify: API-FACTS BR-4
  "brevo-lists": { service: "brevo", template: "https://app.brevo.com/contact/list-listing", title: "Λίστες επαφών του Brevo" },
  // verify: API-FACTS BR-4
  "brevo-templates": { service: "brevo", template: "https://app.brevo.com/templates/listing", title: "Πρότυπα email του Brevo" },
  // verify: API-FACTS
  "gsc-home": { service: "google", template: "https://search.google.com/search-console", title: "Αρχική σελίδα Google Search Console" },
  // API-FACTS GO-1 (doc-verified): the page where "+ Add property" starts; it takes no address in the link.
  "gsc-welcome": { service: "google", template: "https://search.google.com/search-console/welcome", title: "Προσθήκη ιδιότητας στο Google Search Console" },
  // API-FACTS GO-1 (base address doc-verified; the `resource_id` parameter is NOT documented, so none is added).
  "gsc-users": { service: "google", template: "https://search.google.com/search-console/users", title: "Χρήστες και δικαιώματα του Google Search Console" },
  // verify: API-FACTS GO-2 (the base address is documented, the `url` parameter is not: needs-trial; the page opens either way)
  "rich-results": { service: "google", template: "https://search.google.com/test/rich-results?url={url}", title: "Δοκιμή εμπλουτισμένων αποτελεσμάτων Google" },
  // verify: API-FACTS RG-1 (Cloudflare Registrar: the domains list; no nameserver page is documented, the domain uses Cloudflare DNS)
  "rg-ns-cloudflare": { service: "registrar", template: "https://dash.cloudflare.com/?to=/:account/domains/overview", title: "Οι τομείς σας στον καταχωρητή Cloudflare" },
  // verify: API-FACTS RG-1 (help page of Papaki)
  "rg-ns-papaki": {
    service: "registrar",
    template: "https://support.papaki.com/help/how-do-i-add-nameservers-to-my-domain/?lang=en",
    title: "Papaki: αλλαγή nameservers",
  },
  // verify: API-FACTS RG-1 (help page of Pointer)
  "rg-ns-pointer": {
    service: "registrar",
    template: "https://pointer.gr/en/kb/allagi-nameservers-mesw-logariasmou-pointer-gr",
    title: "Pointer: αλλαγή nameservers",
  },
  // verify: API-FACTS RG-1 (help page of Top.Host)
  "rg-ns-tophost": {
    service: "registrar",
    template: "https://support.top.host/help/how-can-i-update-the-nameservers-for-my-domain/?lang=en",
    title: "Top.Host: αλλαγή nameservers",
  },
  // verify: API-FACTS RG-1 (help page of GoDaddy)
  "rg-ns-godaddy": { service: "registrar", template: "https://www.godaddy.com/en/help/change-my-domain-nameservers-664", title: "GoDaddy: αλλαγή nameservers" },
  // verify: API-FACTS RG-1 (home pages of the registrars where a domain is bought; the editor never acts on them)
  "rg-buy-cloudflare": { service: "registrar", template: "https://dash.cloudflare.com/?to=/:account/domains/register", title: "Αγορά τομέα στο Cloudflare" },
  // verify: API-FACTS RG-1
  "rg-buy-papaki": { service: "registrar", template: "https://www.papaki.com/", title: "Αγορά τομέα στο Papaki" },
  // verify: API-FACTS RG-1
  "rg-buy-pointer": { service: "registrar", template: "https://www.pointer.gr/", title: "Αγορά τομέα στο Pointer" },
  // verify: API-FACTS RG-1
  "rg-buy-tophost": { service: "registrar", template: "https://top.host/", title: "Αγορά τομέα στο Top.Host" },
  // verify: API-FACTS RG-1
  "rg-buy-godaddy": { service: "registrar", template: "https://www.godaddy.com/", title: "Αγορά τομέα στο GoDaddy" },
  // verify: API-FACTS (no listing page is documented there; these are the services' own home pages, opened plainly, no parameter)
  "listing-google": { service: "google", template: "https://business.google.com/", title: "Google Business Profile" },
  // verify: API-FACTS (as above)
  "listing-bing": { service: "other", template: "https://www.bingplaces.com/", title: "Bing Places" },
  // verify: API-FACTS (as above)
  "listing-apple": { service: "other", template: "https://businessconnect.apple.com/", title: "Apple Business Connect" },
  // API-FACTS CF-L1 (doc-verified): the Workers & Pages list; `:account` is the dashboard's own placeholder, it asks which account.
  "cf-workers-list": { service: "cloudflare", template: "https://dash.cloudflare.com/?to=/:account/workers-and-pages", title: "Workers και Pages του Cloudflare" },
  // verify: API-FACTS GH-O5 (the repository's settings page with the Danger Zone; marked unverified there)
  // verify: API-FACTS GO-3 (the base address is documented, the `q` parameter is not: needs-trial; the page opens either way)
  "fb-debugger": { service: "other", template: "https://developers.facebook.com/tools/debug/?q={url}", title: "Έλεγχος κοινοποίησης στο Facebook" },
  // docs.github.com "Creating an account on GitHub" (doc-verified 2026-12-10): "Navigate to https://github.com/signup."
  "gh-signup": { service: "github", template: "https://github.com/signup", title: "Εγγραφή στο GitHub" },
  // support.google.com/accounts/answer/185833 (doc-verified 2026-12-10): "Create and manage your app passwords."
  "google-app-passwords": { service: "google", template: "https://myaccount.google.com/apppasswords", title: "Κωδικοί εφαρμογών του Google" },
  // support.microsoft.com "How to get and use app passwords" (doc-linked 2026-12-10, «Create password»; redirect not followed)
  "ms-app-passwords": { service: "other", template: "https://go.microsoft.com/fwlink/?linkid=2274139", title: "Κωδικοί εφαρμογών της Microsoft" },
} as const satisfies Readonly<Record<string, DeepLinkDefinition>>;

export type DeepLinkId = keyof typeof DEEP_LINKS;

/** The placeholder names of a template, in order of appearance. */
export function templatePlaceholders(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((match) => match[1]);
}

/** The address for `id` with every placeholder filled (encoded); throws on an unknown id, a missing or an extra parameter. */
export function deepLink(id: string, params: DeepLinkParams = {}): string {
  if (!Object.hasOwn(DEEP_LINKS, id)) throw new Error(`deep link: unknown id "${id}"`);
  const definition: DeepLinkDefinition = DEEP_LINKS[id as DeepLinkId];
  const needed = templatePlaceholders(definition.template);
  const missing = needed.filter((name) => typeof params[name] !== "string" || params[name] === "");
  if (missing.length > 0) throw new Error(`deep link "${id}": missing parameter ${missing.join(", ")}`);
  const extra = Object.keys(params).filter((name) => !needed.includes(name));
  if (extra.length > 0) throw new Error(`deep link "${id}": unexpected parameter ${extra.join(", ")}`);
  const address = definition.template.replace(PLACEHOLDER, (_whole, name: string) => encodeURIComponent(params[name]));
  if (!address.startsWith("https://")) throw new Error(`deep link "${id}": not an https address`);
  return address;
}

/** What a human step's card links to: its fixed `linkParams` first, the rest of the placeholders from the run's inputs. */
interface LinkedCard {
  readonly linkId?: string;
  readonly linkParams?: DeepLinkParams;
}

/** The card's address, or `null` when it has no link or a placeholder has no value yet (the run has not read it). */
export function cardLink(card: LinkedCard, inputs: DeepLinkParams = {}): string | null {
  if (!card.linkId || !Object.hasOwn(DEEP_LINKS, card.linkId)) return null;
  const needed = templatePlaceholders(DEEP_LINKS[card.linkId as DeepLinkId].template);
  const params: Record<string, string> = {};
  for (const name of needed) {
    const value = card.linkParams?.[name] ?? inputs[name];
    if (typeof value !== "string" || value === "") return null;
    params[name] = value;
  }
  return deepLink(card.linkId, params);
}
