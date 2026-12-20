/**
 * A content value as trimmed text: a string without its outer spaces, "" for anything else (null, a number, an
 * object). The one helper the section readers use to treat a blank or malformed prop as "nothing written".
 */
export function trimmedText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
