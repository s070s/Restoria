/**
 * Client-slug validation (`plans/01-branding-access-rename.md` §2): "Client
 * slugs are lowercase, hyphenated, no accents. Person-led businesses take an
 * honorific (`dr-deigmatias`); premises-led ones use the business name
 * (`gonia`)." and "A demo repo IS the client repo — no `demo-` prefix,
 * ever."
 *
 * Deliberately validates only — it does not *derive* a slug from a business
 * name. Choosing between a person's honorific and a premises name is a
 * naming judgment call plan 01 leaves to the operator, not a mechanical
 * transform; see this todo's final report for that deferral.
 */

const SLUG_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const FORBIDDEN_PREFIXES = ["demo-", "template-"];

interface SlugValidation {
  readonly ok: boolean;
  readonly reason?: string;
}

export function validateClientSlug(slug: string): SlugValidation {
  if (!SLUG_PATTERN.test(slug)) {
    return {
      ok: false,
      reason:
        `"${slug}" must be lowercase, hyphenated ASCII (letters/digits, starting with a letter) — ` +
        `no accents, no uppercase, no underscores, no leading/trailing/double hyphens`,
    };
  }
  const prefix = FORBIDDEN_PREFIXES.find((candidate) => slug.startsWith(candidate));
  if (prefix) {
    return {
      ok: false,
      reason:
        `"${slug}" starts with the forbidden prefix "${prefix}" — a demo repo IS the client repo ` +
        `(plans/01-branding-access-rename.md §2), never demo-/template-prefixed`,
    };
  }
  return { ok: true };
}

/** Throws `validateClientSlug`'s own reason on an invalid slug; returns the
 *  slug unchanged otherwise, so a caller can inline it: `const dir =
 *  assertValidClientSlug(slug)`. */
export function assertValidClientSlug(slug: string): string {
  const result = validateClientSlug(slug);
  if (!result.ok) throw new Error(result.reason);
  return slug;
}
