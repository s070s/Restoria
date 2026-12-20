/**
 * A copy of `value` in which every string of only white space (spaces, tabs, no-break spaces) is `""`. It walks arrays
 * and plain objects, keeps the key order and returns any other value as it is.
 *
 * Why: a value of only spaces must draw what an empty field draws. The sections test the untrimmed string, so
 * `"   "` drew an empty heading, a nameless button and a legal line with no value (AUD-03-b-001).
 */
export function withBlankTextEmptied<T>(value: T): T {
  if (typeof value === "string") return (value.trim() === "" ? "" : value) as T;
  if (Array.isArray(value)) return value.map(withBlankTextEmptied) as T;
  if (isPlainObject(value)) {
    const copy: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) copy[key] = withBlankTextEmptied(inner);
    return copy as T;
  }
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
