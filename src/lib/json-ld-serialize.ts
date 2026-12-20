/**
 * Serialises structured data for a `<script type="application/ld+json">`
 * element rendered through `dangerouslySetInnerHTML`
 * (`components/shared/json-ld.tsx`).
 *
 * `JSON.stringify` does not escape `<`, and an HTML parser ends a script
 * element at the first `</script` it meets — inside a JSON string or not.
 * Every string in the JSON-LD is editor-authored `content.json` text (an FAQ
 * answer, a service name, the address, a featured review), so a value
 * such as `</script><script>alert(1)</script>` would otherwise run in the
 * browser of every public visitor.
 *
 * Writing `<` as its JSON escape `\u003c` produces exactly the same JSON —
 * `JSON.parse` returns the identical value, and search engines read
 * structured data through a JSON parser, so what they index is unchanged —
 * but leaves no literal `<` for the HTML tokenizer to find. That covers both
 * `</script` and `<!--`, the other sequence that changes how script content is
 * tokenised. U+2028 / U+2029 are escaped too: legal inside a JSON string but
 * line terminators in JavaScript source, so this output stays safe if it is
 * ever inlined into script code.
 *
 * Use this — never a bare `JSON.stringify` — for anything that ends up inside
 * a `<script>` element.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
