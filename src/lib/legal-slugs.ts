/**
 * The legal pages. Kept in a module of its own (no imports) so the editor's preview frame can know them without
 * pulling in `page-rules` and the SEO code behind it, which its bundle budget does not have room for.
 */
export const LEGAL_SLUGS: ReadonlySet<string> = new Set(["privacy", "terms", "cookies"]);
