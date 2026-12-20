import { isRecord } from "@/lib/is-record";
import type { MediaTarget, TextTarget } from "@/lib/inline-fields";

/*
 * What the editor's preview marks in a «Σύνθεση» section (plan 42 phase 2): each part's own text and picture, found
 * by its value like every section's fields (`inline-fields.ts`), named `part:<id>`. A click on a marked element
 * then chooses that part in the side panel's tree editor. Pure: the preview hands in the props already in the
 * page's language and its own `mediaUrl`.
 */

/** The prefix of a pick that names a part (the tree editor reads it back). */
export const PART_TARGET_PREFIX = "part:";

/** The text a part shows by its own value (a value taken from the data has none here). */
function ownText(props: Record<string, unknown>): string | null {
  const value = props.text ?? props.label;
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** The text and image targets of a «Σύνθεση» section's tree, in document order; never edited in place. */
export function partTargets(props: Record<string, unknown>, mediaUrl: (path: unknown) => string | null): { text: TextTarget[]; media: MediaTarget[] } {
  const text: TextTarget[] = [];
  const media: MediaTarget[] = [];
  const walk = (part: unknown) => {
    if (!isRecord(part) || typeof part.id !== "string") return;
    const name = PART_TARGET_PREFIX + part.id;
    const props = isRecord(part.props) ? part.props : {};
    if (part.kind === "text" || part.kind === "rich" || part.kind === "button") {
      const value = ownText(props);
      if (value) text.push({ name, value, inline: false });
    }
    if (part.kind === "image") {
      const url = mediaUrl(props.src);
      if (url) media.push({ name, url, item: null });
    }
    if (Array.isArray(part.children)) part.children.forEach(walk);
  };
  walk(props.root);
  return { text, media };
}
