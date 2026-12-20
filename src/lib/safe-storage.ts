/**
 * Browser storage that never throws (audit E-1). A visitor whose browser refuses site data (Chrome «Don't allow
 * sites to save data», some private modes) gets a SecurityError from merely touching `localStorage` or
 * `sessionStorage`; read unguarded inside a render, that error replaced the whole public page with the error page.
 *
 * Reads answer `null` («nothing saved»: not dismissed, not decided) when storage is unavailable. A write that fails
 * is kept in memory for this page only, so a «close» or «accept» click still works until the next page load.
 */

type StorageArea = "local" | "session";

/** Values a failed write keeps for this page, keyed `area:key`. */
const pageMemory = new Map<string, string>();

const memoryKey = (area: StorageArea, key: string) => `${area}:${key}`;

/** The browser's storage object; touching it is what throws when site data is blocked. */
function browserStorage(area: StorageArea): Storage {
  return area === "local" ? window.localStorage : window.sessionStorage;
}

/** The saved value, or `null` when nothing is saved or storage is unavailable. */
export function readStorage(area: StorageArea, key: string): string | null {
  const remembered = pageMemory.get(memoryKey(area, key)) ?? null;
  try {
    return browserStorage(area).getItem(key) ?? remembered;
  } catch {
    return remembered;
  }
}

/** Saves the value; when the browser refuses, keeps it for this page only. Never throws. */
export function writeStorage(area: StorageArea, key: string, value: string): void {
  try {
    browserStorage(area).setItem(key, value);
  } catch {
    pageMemory.set(memoryKey(area, key), value);
  }
}

/** Forgets the saved value, in the browser's storage and in this page's memory. Never throws. */
export function removeStorage(area: StorageArea, key: string): void {
  pageMemory.delete(memoryKey(area, key));
  try {
    browserStorage(area).removeItem(key);
  } catch {
    // Site data is blocked: nothing was saved there, nothing to forget.
  }
}
