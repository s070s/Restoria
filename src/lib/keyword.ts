/**
 * A keyword prop (a section's `layout`, `style`, `tone`, …) read the one way every variant reads it (plan 34,
 * DESIGN §5.1): the value when it is one of `list`, else `fallback` — unset, a typo, another type. The fallback
 * is the variant that renders today's markup, so a document that never stored the prop is unchanged.
 */
export function resolveKeyword<const T extends string>(value: unknown, list: readonly T[], fallback: T): T {
  return typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}
