import { MISSING_LINK_PROBLEM } from "@/lib/episode-list";
import { hostIsOrUnder, safeHref } from "@/lib/safe-urls";
import { visibleSocials, type SocialKey } from "@/lib/socials";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure rules of the `social-links` section (DRK1112): the cards it draws are the site's visible `contact.socials`,
 * then the section's own `links[{label, url}]`. A row without a usable web link is left out, one without a label is
 * named after its site, and the platform behind a link (for its icon) is found by whole host labels, so a look-alike
 * host (`facebook.com.evil.example`) never borrows another platform's icon. React-free: the section, the page rules
 * and the editor's row note all read it.
 */

/** One card as the section draws it. */
export interface SocialLinkEntry {
  /** The platform whose glyph the card shows, or null for a plain link icon. */
  platform: SocialKey | null;
  label: string;
  href: string;
  /** The site's name without `www.`, printed small under the label. */
  host: string;
}

/** The platform each domain belongs to; a subdomain (`m.facebook.com`) counts, a look-alike does not. */
const PLATFORM_DOMAINS: readonly { platform: SocialKey; domains: readonly string[] }[] = [
  { platform: "facebook", domains: ["facebook.com", "fb.com", "fb.me"] },
  { platform: "instagram", domains: ["instagram.com"] },
  { platform: "linkedin", domains: ["linkedin.com"] },
  { platform: "tiktok", domains: ["tiktok.com"] },
  { platform: "youtube", domains: ["youtube.com", "youtu.be"] },
  { platform: "x", domains: ["x.com", "twitter.com"] },
  { platform: "threads", domains: ["threads.net", "threads.com"] },
  { platform: "pinterest", domains: ["pinterest.com"] },
];

const WEB_LINK_PATTERN = /^https?:\/\//i;

/** The platform a web address leads to, or null for any other site. */
export function socialPlatformOf(href: string): SocialKey | null {
  let hostname: string;
  try {
    hostname = new URL(href).hostname;
  } catch {
    return null;
  }
  const found = PLATFORM_DOMAINS.find(({ domains }) => domains.some((domain) => hostIsOrUnder(hostname, domain)));
  return found ? found.platform : null;
}

/** The site's name for a card with no label: the host without `www.`. */
function hostOf(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** A safe http(s) address, or undefined: the section links to the web only (never `mailto:`, `tel:` or a site path). */
function webHref(value: unknown): string | undefined {
  const safe = safeHref(value);
  return safe !== undefined && WEB_LINK_PATTERN.test(safe) ? safe : undefined;
}

/**
 * The cards of the section: the visible profiles of `contact.socials` in the footer's order, then the usable rows of
 * `links` in the order the owner set. A row that repeats an earlier address is left out.
 */
export function socialLinkEntries(socials: Partial<Record<SocialKey, string | null | undefined>>, links: unknown): SocialLinkEntry[] {
  const entries: SocialLinkEntry[] = [];
  const seen = new Set<string>();
  const add = (platform: SocialKey | null, label: string, href: string | undefined) => {
    if (href === undefined || seen.has(href)) return;
    seen.add(href);
    const host = hostOf(href);
    entries.push({ platform, label: label || host, href, host });
  };
  for (const profile of visibleSocials(socials)) add(profile.key, profile.label, webHref(profile.url));
  if (Array.isArray(links)) {
    for (const row of links) {
      const { label, url } = (row ?? {}) as { label?: unknown; url?: unknown };
      const href = webHref(url);
      add(href === undefined ? null : socialPlatformOf(href), trimmedText(label), href);
    }
  }
  return entries;
}

const NOT_WEB_PROBLEM = "Ο σύνδεσμος πρέπει να είναι διεύθυνση ιστοσελίδας (να αρχίζει με https://)";

/** Why the site leaves this row of «Σύνδεσμοι» out, or null when it is drawn (the editor's row warning). */
export function socialLinkProblem(row: unknown): string | null {
  const { url } = (row ?? {}) as { url?: unknown };
  if (trimmedText(url) === "") return MISSING_LINK_PROBLEM;
  return webHref(url) === undefined ? NOT_WEB_PROBLEM : null;
}
