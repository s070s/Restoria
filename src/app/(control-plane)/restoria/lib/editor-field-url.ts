/** The site editor opened at one field («Μετάβαση»): the editor reads `?field=` once after the document loads. */
export const FIELD_PARAM = "field";

export function editorFieldUrl(slug: string, path: readonly (string | number)[]): string {
  const query = new URLSearchParams({ [FIELD_PARAM]: path.join(".") });
  return `/restoria/sites/${encodeURIComponent(slug)}?${query.toString()}`;
}
