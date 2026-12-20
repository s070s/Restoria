/**
 * The dropped-key check (engine-doctor-parity spec §2.5): what a document
 * loses when it goes through `parseContent`.
 *
 * A zod object silently strips any key it does not declare, so a field a
 * document stores but the schema forgot vanishes on parse — and an `/admin`
 * publish then writes the stripped document back. `contact.socials.linkedin`
 * and `rating.featuredReviews[].source` were exactly that until the chrome
 * fields were added. Comparing the raw JSON with its parsed form turns that
 * silent loss into a failing check: `schema.test.ts` runs it over
 * `content/content.json` and the doctor example, and the copy migration runs
 * it before it writes a document.
 *
 * A path names object keys joined with `.`; descending into an array appends
 * `[]` (indices are collapsed), e.g. `pages[].sections[].props.title.el`. A
 * key that itself contains a dot makes a path ambiguous, which is harmless in
 * a report. The check reads JSON-shaped values only (objects, arrays,
 * primitives, no cycles); the only import is the pure migration chain.
 */
import { migrateContent } from "@/lib/migrations";

/**
 * The losses a stored document may legitimately show on parse: `DayHours` turns `times` into `ranges`, and `blog.basePath`
 * was removed on purpose by ENGINE2-13 (the blog route is fixed at `/blog`); documents saved before it still carry it,
 * because the editor saved them with defaults filled in. `pages[].behaviors` (two page switches nothing read) was removed
 * on purpose by RS-AUD-20: stored values are dropped on parse. `blog.postsPerPage` (a page size the blog page never read)
 * went the same way.
 */
export const DROPPED_KEYS_IGNORE = ["contact.hours[].times", "blog.basePath", "pages[].behaviors", "blog.postsPerPage"];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function join(path: string, key: string): string {
  return path === "" ? key : `${path}.${key}`;
}

/** True when `path` is `entry` or lies beneath it (`entry.…` or `entry[]…`). */
function isIgnored(path: string, ignore: readonly string[]): boolean {
  return ignore.some(
    (entry) => path === entry || path.startsWith(`${entry}.`) || path.startsWith(`${entry}[`),
  );
}

/**
 * The key paths present in `raw` but absent from `parsed` — what the parse
 * dropped. Empty means nothing was lost. Only losses count: keys `parsed`
 * gained (schema defaults) are not reported.
 *
 * - A key is absent when `parsed` has no such key or holds `undefined`.
 * - A dropped subtree is reported once, at its top (`site`, not every key
 *   beneath it), and each path once, in the order `raw` lists them.
 * - Array elements are compared position by position, so a key stripped from
 *   one element is reported even when another element keeps it (a union
 *   branch can strip a key from just one entry). The path still collapses
 *   indices.
 * - A key `raw` holds as `undefined` is not content and is skipped.
 * - `opts.ignore` lists the legitimate losses. A path is ignored when it
 *   equals an entry or lies beneath it. The known ones (`DROPPED_KEYS_IGNORE`):
 *   `contact.hours[].times`, which `DayHours` turns into `ranges`, and
 *   `blog.basePath`, removed by ENGINE2-13.
 * - A document at an older `schemaVersion` is compared in its migrated form,
 *   since `parseContent` migrates it first (src/lib/migrations): a key a
 *   registered migration renames or removes is not a loss, while a key the
 *   parse itself strips still is.
 */
export function findDroppedKeys(
  raw: unknown,
  parsed: unknown,
  opts: { ignore?: string[] } = {},
): string[] {
  const dropped = new Set<string>();

  const walk = (rawNode: unknown, parsedNode: unknown, path: string): void => {
    if (Array.isArray(rawNode)) {
      const parsedItems = Array.isArray(parsedNode) ? parsedNode : [];
      rawNode.forEach((item, index) => walk(item, parsedItems[index], `${path}[]`));
    } else if (isObject(rawNode)) {
      const parsedObject = isObject(parsedNode) ? parsedNode : undefined;
      for (const [key, child] of Object.entries(rawNode)) {
        if (child === undefined) continue;
        const childPath = join(path, key);
        const kept = parsedObject?.[key];
        if (kept === undefined) dropped.add(childPath);
        else walk(child, kept, childPath);
      }
    }
  };

  walk(migrateContent(raw), parsed, "");
  const ignore = opts.ignore ?? [];
  return [...dropped].filter((path) => !isIgnored(path, ignore));
}
