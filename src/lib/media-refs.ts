/**
 * Every `content/media/…` reference inside a content document (plan 15 task
 * 18 / §3.9's media edge case). Pure and schema-agnostic on purpose: media
 * paths live in many differently-named fields (`photo`, `logo`, `ogImage`,
 * `icon`, `fonts[].url`, freeform `elements[]`, …) across two verticals, and
 * every one of them stores the same `content/media/<rel>` string
 * (`schema.ts`'s convention, `media-library.ts`'s `MediaLibraryEntry.path`).
 * Walking the whole document for that prefix catches all of them — including
 * fields added later — without a per-section-type registry to keep in sync.
 *
 * Shared by three callers that must agree on what "referenced" means:
 * `/admin`'s missing-media warning (`editor-shell.tsx`), the restore confirmation
 * (`history-panel.tsx`), and the build (`scripts/optimize-media.mjs`, which
 * writes a placeholder image for each missing reference so the live site
 * never renders an unhandled broken image).
 */
export const MEDIA_REF_PREFIX = "content/media/";

function walk(value: unknown, refs: Set<string>): void {
  if (typeof value === "string") {
    // Exact-prefix match only — a media path mentioned mid-sentence in a
    // text field is prose, not a reference the site will try to load.
    if (value.startsWith(MEDIA_REF_PREFIX) && value.length > MEDIA_REF_PREFIX.length) refs.add(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) walk(item, refs);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) walk(item, refs);
  }
}

/** Sorted, deduplicated `content/media/…` paths referenced anywhere in `value`. */
export function collectMediaRefs(value: unknown): string[] {
  const refs = new Set<string>();
  walk(value, refs);
  return [...refs].sort();
}

/** One place of the document that holds a file: a page, a shared block, or the site's own settings. */
export type MediaPlace =
  | { kind: "page"; slug: string; navLabel: string | null }
  | { kind: "block"; id: string }
  | { kind: "settings" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Where `path` is used: each page (in order) and each shared block (by id) that holds it, then «settings» once when
 * anything else in the document (identity, theme, contact…) does. Walks the same way `collectMediaRefs` does, so a
 * place is named exactly when the build would count the file as referenced.
 */
export function findMediaUsage(content: unknown, path: string): MediaPlace[] {
  if (!isRecord(content)) return [];
  const places: MediaPlace[] = [];
  const pages = Array.isArray(content.pages) ? content.pages : [];
  for (const page of pages) {
    if (!isRecord(page) || !collectMediaRefs(page).includes(path)) continue;
    const nav = isRecord(page.nav) && isRecord(page.nav.label) ? page.nav.label.el : null;
    places.push({ kind: "page", slug: String(page.slug), navLabel: typeof nav === "string" && nav.trim() !== "" ? nav.trim() : null });
  }
  const blocks = isRecord(content.blocks) ? content.blocks : {};
  for (const [id, block] of Object.entries(blocks)) {
    if (collectMediaRefs(block).includes(path)) places.push({ kind: "block", id });
  }
  const settings = Object.fromEntries(Object.entries(content).filter(([key]) => key !== "pages" && key !== "blocks"));
  if (collectMediaRefs(settings).includes(path)) places.push({ kind: "settings" });
  return places;
}

/**
 * `value` where every string equal to `from` is `to`: a renamed file keeps every reference to it. A part that holds no
 * such string is returned as it is (the same object), so a document that does not use the file comes back unchanged.
 */
export function renameMediaRefs<T>(value: T, from: string, to: string): T {
  if (typeof value === "string") return (value === from ? to : value) as T;
  if (Array.isArray(value)) {
    const items = value.map((item) => renameMediaRefs(item, from, to));
    return (items.some((item, index) => item !== value[index]) ? items : value) as T;
  }
  if (isRecord(value)) {
    const entries = Object.entries(value);
    const renamed = entries.map(([, item]) => renameMediaRefs(item, from, to));
    if (renamed.every((item, index) => item === entries[index][1])) return value;
    return Object.fromEntries(entries.map(([key], index) => [key, renamed[index]])) as T;
  }
  return value;
}

/** The referenced paths not present in `available` — sorted, deduplicated. */
export function findMissingMediaRefs(content: unknown, available: Iterable<string>): string[] {
  const have = new Set(available);
  return collectMediaRefs(content).filter((path) => !have.has(path));
}
