/**
 * The one-time prompt to widen the editor's Cloudflare key to «All accounts» (plan 39 task 2b, test handover finding
 * 2): a key limited to chosen accounts must be edited for every new client; one that covers all accounts never again.
 * Cloudflare offers «All accounts» only once the login belongs to two or more accounts, so the prompt says so too.
 * Pure: the settings dialog, «Πρώτη δημοσίευση…» and its first step (P0) show the same words.
 */

/** Cloudflare's resource key of a token policy that covers every account of its user. */

export const ALL_ACCOUNTS_RESOURCE = "com.cloudflare.api.account.*";
const ACCOUNT_RESOURCE_PREFIX = "com.cloudflare.api.account.";
const ZONE_RESOURCE_PREFIX = "com.cloudflare.api.account.zone";

export const KEY_WIDENING_TITLE = "Κλειδί για όλους τους πελάτες";

/** The exact clicks, from the Owner's own Cloudflare login. */
export const KEY_WIDENING_STEPS =
  "Μία φορά για όλους τους πελάτες: στο Cloudflare με τον δικό σας χρήστη → εικονίδιο προσώπου (πάνω δεξιά) → My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → Account Resources → Include → All accounts (και στο Zone Resources: All zones) → Continue to summary → Update token. Η τιμή του κλειδιού δεν αλλάζει· μετά πατήστε «Αποθήκευση» στις «Ρυθμίσεις δημοσίευσης…». Το «All accounts» εμφανίζεται μόνο όταν ο χρήστης σας ανήκει σε δύο ή περισσότερους λογαριασμούς: αν λείπει, δεχτείτε πρώτα την πρόσκληση Super Administrator του πελάτη. Αν το Cloudflare δεν αφήνει την αλλαγή, φτιάξτε νέο κλειδί με τα ίδια δικαιώματα και «All accounts» και επικολλήστε το στις ρυθμίσεις.";

/** The settings dialog's problem for a key that covers only chosen accounts (the banner's sentence; the clicks are its fold). */
export const KEY_LIMITED_PROBLEM = "Το κλειδί Cloudflare φτάνει μόνο σε συγκεκριμένους λογαριασμούς, οπότε για κάθε νέο πελάτη θα έπρεπε να το αλλάζετε.";

/** «Πρώτη δημοσίευση…»'s problem for a client account the key does not reach yet. */
export const ACCOUNT_NOT_REACHED_PROBLEM = "Το κλειδί Cloudflare δεν φτάνει ακόμη στον λογαριασμό αυτού του πελάτη.";

/** One policy of a token as `GET /user/tokens/{id}` answers it. */
interface TokenPolicy {
  readonly effect?: unknown;
  readonly resources?: unknown;
}

/**
 * Whether a token's policies cover every account (`true`), only chosen ones (`false`), or say nothing about accounts
 * (`null`): an allowing policy on `com.cloudflare.api.account.*` is «All accounts».
 */
export function coversAllAccounts(policies: readonly TokenPolicy[]): boolean | null {
  const accountKeys = policies
    .filter((policy) => policy.effect === "allow" && typeof policy.resources === "object" && policy.resources !== null)
    .flatMap((policy) => Object.keys(policy.resources as Record<string, unknown>))
    // «All zones» (`…account.zone.*`) is about zones, not accounts.
    .filter((key) => key.startsWith(ACCOUNT_RESOURCE_PREFIX) && !key.startsWith(ZONE_RESOURCE_PREFIX));
  if (accountKeys.length === 0) return null;
  return accountKeys.includes(ALL_ACCOUNTS_RESOURCE);
}
