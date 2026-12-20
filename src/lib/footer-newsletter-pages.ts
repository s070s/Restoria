/**
 * Where the footer's newsletter shows (`site.footer.newsletter.pages`, UXF-39): on every page ("all", what a document
 * without the key does) or on the home and contact pages only ("home-contact"), so a privacy or service page draws
 * no sign-up form and loads no Turnstile check. Pure and zod-free: the schema, the editor and the footer share it.
 */
export const NEWSLETTER_PAGES = ["all", "home-contact"] as const;
export type NewsletterPages = (typeof NEWSLETTER_PAGES)[number];

/** The pages that keep the newsletter under "home-contact": the home page and the contact page (slug "contact"). */
const NEWSLETTER_PAGE_PATHS: readonly string[] = ["/", "/contact"];

/** `path` is the locale-stripped path of the page shown ("/" for home); a trailing slash and an empty path are read as the page itself. */
export function showsFooterNewsletter(pages: NewsletterPages | undefined, path: string | null | undefined): boolean {
  if (pages !== "home-contact") return true;
  const withoutTrailingSlash = (path ?? "").replace(/\/+$/, "");
  return NEWSLETTER_PAGE_PATHS.includes(withoutTrailingSlash === "" ? "/" : withoutTrailingSlash);
}
