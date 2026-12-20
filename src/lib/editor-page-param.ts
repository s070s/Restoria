/** The address keeps the page the editor stands on: `?page=<slug>`, nothing for the home page (AUD-09-c-003). */
export const PAGE_PARAM = "page";

/** The page named by the address's query string, or `null` when it names none or a page the document lacks. */
export function pageFromSearch(search: string, slugs: readonly string[]): string | null {
  const slug = new URLSearchParams(search).get(PAGE_PARAM);
  return slug !== null && slugs.includes(slug) ? slug : null;
}

/** The query string (with its leading `?`, or empty) that names page `slug`, every other parameter kept. */
export function searchWithPage(search: string, slug: string, homeSlug: string): string {
  const params = new URLSearchParams(search);
  if (slug === homeSlug) params.delete(PAGE_PARAM);
  else params.set(PAGE_PARAM, slug);
  const text = params.toString();
  return text ? `?${text}` : "";
}
