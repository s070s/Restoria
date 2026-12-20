import type { Content } from "@/lib/schema";
import { isRecord } from "@/lib/is-record";

/**
 * What the `/admin/preview` frame keeps from one content message to the next (audit 37, A-2), so a keystroke
 * redraws the one section it changed instead of the whole site.
 *
 * `postMessage` hands the frame a fresh copy of the whole document every time, so nothing in it is the same
 * object as before even where nothing changed. `shareEqual` puts the previous message's objects back wherever the
 * new copy is equal to them (structural sharing), so an unchanged section, block or page is again the very same
 * object, and the frame's memoised parts can tell by identity. `sameSiteContext` then says whether anything
 * besides the props of the active page's sections changed — if not, every other section draws exactly what it
 * drew before and is skipped.
 */

/**
 * `next`, with every part that is deep-equal to the same part of `prev` replaced by `prev`'s own object — `prev`
 * itself when all of it is equal. For JSON-shaped data (plain objects, arrays, strings, numbers, booleans, null).
 */
export function shareEqual<T>(prev: unknown, next: T): T {
  if (Object.is(prev, next)) return next;
  if (Array.isArray(prev) && Array.isArray(next)) return shareArray(prev, next) as T;
  if (isRecord(prev) && isRecord(next)) return shareRecord(prev, next) as T;
  return next;
}

function shareArray(prev: unknown[], next: unknown[]): unknown[] {
  let same = prev.length === next.length;
  const shared = next.map((item, index) => {
    const kept = shareEqual(prev[index], item);
    if (kept !== prev[index]) same = false;
    return kept;
  });
  return same ? prev : shared;
}

function shareRecord(prev: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown> {
  const keys = Object.keys(next);
  let same = keys.length === Object.keys(prev).length;
  const shared: Record<string, unknown> = {};
  for (const key of keys) {
    const kept = shareEqual(prev[key], next[key]);
    shared[key] = kept;
    if (!Object.hasOwn(prev, key) || kept !== prev[key]) same = false;
  }
  return same ? prev : shared;
}

/** Whether `next` holds the same keys as `prev` with the same objects, except for `ignored`. */
function sameExcept(prev: object, next: object, ignored: string): boolean {
  const before = prev as Record<string, unknown>;
  const after = next as Record<string, unknown>;
  const keys = Object.keys(after);
  if (keys.length !== Object.keys(before).length) return false;
  return keys.every((key) => key === ignored || (Object.hasOwn(before, key) && before[key] === after[key]));
}

/**
 * Whether `next` differs from `prev` (both already passed through `shareEqual`) only in the props of sections of
 * page `slug`: every other part of the document is the same object, the page has the same sections in the same
 * order, and each changed section changed nothing but its `props`. Then a section of that page whose entry is
 * the same object draws exactly what it drew before. Anything else — another page, a block, the theme, a
 * section shown, hidden, added or moved — is a new site context, and every section is drawn again.
 */
export function sameSiteContext(prev: Content, next: Content, slug: string | null): boolean {
  if (prev === next) return true;
  if (!sameExcept(prev, next, "pages") || prev.pages.length !== next.pages.length) return false;
  return next.pages.every((page, index) => {
    const before = prev.pages[index];
    if (before === page) return true;
    if (page.slug !== slug || !sameExcept(before, page, "sections")) return false;
    if (before.sections.length !== page.sections.length) return false;
    return page.sections.every((entry, at) => entry === before.sections[at] || sameExcept(before.sections[at], entry, "props"));
  });
}
