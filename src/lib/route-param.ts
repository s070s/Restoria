/**
 * Next hands a dynamic route its param percent-encoded (`encodeURIComponent` in
 * `next/dist/shared/lib/router/utils/get-dynamic-param.js`, `getParamValue`), while the names in the
 * document (categories, tags, slugs) are raw, so a Greek name never matches until it is decoded.
 * A malformed sequence is returned as it came instead of throwing.
 */
export function routeParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
