/*
 * Helpers of the docs index (`scripts/docs-index.mjs`) and of the docs link check (`docs-links.test.ts`): the headings
 * of a markdown file and the anchors GitHub makes of them. Pure text in, text out; nothing here reads a file.
 */

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

/** The anchor GitHub gives a heading: no backticks or link syntax, lower case, only letters, digits, `_` and `-`. */
export function githubSlug(heading: string): string {
  return heading
    .replace(/`/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
}

/**
 * Test seam: `src/lib/test-fixtures/docs-check.ts` reads prose outside code fences with it.
 * The lines of a markdown text with the lines of ``` or ~~~ fences blanked: same count, same length, so offsets still fit.
 */
export function withoutFences(markdown: string): string[] {
  let inFence = false;
  return markdown.split("\n").map((line) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
      return line.replace(/[^\r]/g, " ");
    }
    return inFence ? line.replace(/[^\r]/g, " ") : line;
  });
}

/** A heading outside code fences: its line (counted from 0), level, text and the anchor GitHub gives it. */
export type Heading = { line: number; level: number; text: string; anchor: string };

/** Every heading outside code fences, in order; a heading that repeats an earlier slug gets -1, -2 … in its anchor. */
export function headingsOf(markdown: string): Heading[] {
  const headings: Heading[] = [];
  const seen = new Map<string, number>();
  withoutFences(markdown).forEach((rawLine, line) => {
    const found = HEADING.exec(rawLine.replace(/\r$/, ""));
    if (found === null) return;
    const slug = githubSlug(found[2]);
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    headings.push({ line, level: found[1].length, text: found[2], anchor: count === 0 ? slug : `${slug}-${count}` });
  });
  return headings;
}
