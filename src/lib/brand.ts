import type { Locale } from "@/lib/types";

/**
 * The client's own identity — resolved once, read everywhere.
 *
 * This module exists because the wordmark, the tagline and the copyright
 * holder used to be *literals* in `navbar.tsx`, `footer.tsx`, `page.tsx` and
 * the message catalogues. That is invisible on the site it was written for and
 * wrong on every other one: the template shipped a second client a footer
 * asserting the first client's copyright over their own content. Brand chrome
 * reads like template furniture, so a content pass that
 * carefully rewrites the hero and the menu walks straight past it.
 *
 * Kept pure and separate from `content.ts` for two reasons: it is unit-testable
 * without a `content.json`, and `navbar.tsx` is a client component, so the
 * resolved strings have to reach it as props rather than by importing the
 * 215 KB content module into the browser bundle.
 */

/** A bilingual value, as `Identity` stores every human-readable name. */
interface LocalizedName {
  el: string;
  en: string;
}

/** Only the `Identity` fields the brand chrome renders. */
interface BrandIdentity {
  name: LocalizedName;
  wordmark?: LocalizedName | null;
  brandLine?: LocalizedName | null;
}

export interface Brand {
  /** Short logotype for the navbar and footer, e.g. «Ο ΜΥΛΟΣ». */
  wordmark: string;
  /** Full display name — this is what the copyright line asserts. */
  name: string;
  /** Tagline: under the wordmark in the header, above it in the footer; `""` when the client has none. */
  brandLine: string;
}

/** `en` falls back to `el`, matching `content.ts`'s `L()`. */
function pick(loc: LocalizedName | null | undefined, locale: Locale): string {
  if (!loc) return "";
  return ((locale === "en" ? loc.en : loc.el) || loc.el || "").trim();
}

export function resolveBrand(identity: BrandIdentity, locale: Locale): Brand {
  const name = pick(identity.name, locale);
  return {
    // A client whose logotype *is* their full name sets no `wordmark` at all,
    // so falling back to `name` keeps that the zero-config case — an omitted
    // field must never render an empty header.
    wordmark: pick(identity.wordmark, locale) || name,
    name,
    brandLine: pick(identity.brandLine, locale),
  };
}
