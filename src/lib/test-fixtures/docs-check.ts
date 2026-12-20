import { headingsOf, withoutFences } from "@/lib/docs-links";
import { MANUALS, readDocsAt, type ManualId } from "@/lib/docs-map";

/*
 * Helpers of the docs tests (the link check, the sweeps, the manual readers): read a manual, cut one section out of it,
 * list its heading anchors and its relative links. Pure text in, text out, but `readManual` reads the docs folder.
 */

export type RelativeLink = { target: string; anchor: string | null; line: number };

const EXTERNAL_LINK = /^(?:https?:|mailto:|tel:|<)/i;
const LINK = /\]\(([^)\n]*)\)/g;

/** The text of a manual by its id, line endings normalised. */
export function readManual(root: string, id: ManualId): string {
  return readDocsAt(root, MANUALS[id]);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The section under a heading ("2a.", "10.", "Publishing from the editor"): to the next heading of the same or a higher level. */
export function sectionOf(text: string, heading: string): string {
  const found = new RegExp(`^(#{1,6}) ${escapeRegExp(heading)}(\\s|$)`, "m").exec(text);
  if (!found) throw new Error(`missing heading ${heading}`);
  const level = found[1].length;
  const rest = text.slice(found.index + found[0].length);
  const nextHeading = new RegExp(`^#{1,${level}} `, "m").exec(rest);
  return nextHeading ? text.slice(found.index, found.index + found[0].length + nextHeading.index) : text.slice(found.index);
}

/** The anchors of every heading outside code fences. */
export function headingAnchors(markdown: string): Set<string> {
  return new Set(headingsOf(markdown).map((heading) => heading.anchor));
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Every relative `[text](destination)` outside code fences and inline code that points inside the repository. */
export function relativeLinks(markdown: string): RelativeLink[] {
  const text = withoutFences(markdown)
    .map((line) => line.replace(/`[^`]*`/g, (code) => " ".repeat(code.length)))
    .join("\n");
  const links: RelativeLink[] = [];
  for (const match of text.matchAll(LINK)) {
    const destination = match[1].trim().split(/\s/)[0] ?? "";
    if (destination === "" || EXTERNAL_LINK.test(destination)) continue;
    const hash = destination.indexOf("#");
    const target = decode(hash < 0 ? destination : destination.slice(0, hash));
    const anchor = hash < 0 || hash === destination.length - 1 ? null : decode(destination.slice(hash + 1));
    const line = text.slice(0, match.index).split("\n").length;
    links.push({ target, anchor, line });
  }
  return links;
}
