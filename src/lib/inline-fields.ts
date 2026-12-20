/**
 * Which element of a rendered section shows which prop (plan 34, DESIGN §3.5 "Field marks") — the pure half.
 * The preview frame (`preview/PreviewApp.tsx`) walks a section's DOM after each render, turns it into the
 * plain candidate lists below, and marks the matches with `data-field` (and `data-field-inline="false"` /
 * `data-field-item`). A click on a marked element then focuses that field in the editor, or — for an inline
 * text on the selected section — edits it in place.
 *
 * Nothing here knows a component: a prop is found by its value. A text prop marks the first unmarked element
 * whose only child is a text node equal to the value (trimmed); an image prop marks the first unmarked `<img>`
 * whose `src` is the prop's resolved URL (`ResponsiveImage` always writes it there). What cannot be matched —
 * text a component rewrites, a body split into paragraphs — simply stays unmarked, and a click on it selects
 * the section instead.
 */

/** A text prop to look for. `inline` false = a click focuses the field, it is never edited in place. */
export interface TextTarget {
  name: string;
  value: string;
  inline: boolean;
}

/** An image prop to look for: a top-level `media` field, or a list's image sub-field (`photos.src`) with its row. */
export interface MediaTarget {
  name: string;
  url: string;
  item: number | null;
}

type Props = Readonly<Record<string, unknown>>;

/** Text worth matching outside the inline list: prose (a space or a non-ASCII letter), never a keyword,
 *  an id, a path or a URL — `layout: "split"` must not claim a word that happens to be on the page. */
function isProse(value: string): boolean {
  return /\s|[^\x00-\x7f]/.test(value) && !/^(?:[a-z][a-z0-9+.-]*:\S|\/|content\/)/i.test(value);
}

/**
 * The text targets of one section, from its props **resolved for the locale** (plain strings): first the
 * inline fields (`inlineTextFields(spec)`, sent by the editor), in that order, then every other top-level
 * prose string (multiline bodies and intros), which is matched the same way but only focuses its field.
 */
export function textTargets(props: Props, inlineNames: readonly string[], mediaNames: readonly string[]): TextTarget[] {
  const targets: TextTarget[] = [];
  const taken = new Set<string>([...inlineNames, ...mediaNames.map((name) => name.split(".")[0])]);
  for (const name of inlineNames) {
    const value = props[name];
    if (typeof value === "string" && value.trim() !== "") targets.push({ name, value: value.trim(), inline: true });
  }
  for (const [name, raw] of Object.entries(props)) {
    if (taken.has(name) || typeof raw !== "string") continue;
    const value = raw.trim();
    if (value !== "" && isProse(value)) targets.push({ name, value, inline: false });
  }
  return targets;
}

/**
 * The image targets of one section: each name of `mediaFields(spec)` — `portrait` (a top-level path) or
 * `photos.src` (the `src` of every row of the `photos` list, with the row index) — resolved to the URL the
 * page draws with `mediaUrl` (the readers' own, so staged `blob:` files and local media bases match too).
 */
export function mediaTargets(props: Props, mediaNames: readonly string[], mediaUrl: (path: unknown) => string | null): MediaTarget[] {
  const targets: MediaTarget[] = [];
  for (const name of mediaNames) {
    const [list, sub] = name.split(".");
    if (sub === undefined) {
      const url = mediaUrl(props[name]);
      if (url) targets.push({ name, url, item: null });
      continue;
    }
    const rows = props[list];
    if (!Array.isArray(rows)) continue;
    rows.forEach((row, item) => {
      const url = row !== null && typeof row === "object" ? mediaUrl((row as Record<string, unknown>)[sub]) : null;
      if (url) targets.push({ name, url, item });
    });
  }
  return targets;
}

/**
 * For each candidate element (in document order: the text of its single text child, or null when it has
 * another shape), the target it shows — each target claims the first unclaimed candidate with its value.
 */
export function matchTextTargets(targets: readonly TextTarget[], candidates: readonly (string | null)[]): (TextTarget | null)[] {
  const result: (TextTarget | null)[] = candidates.map(() => null);
  const trimmed = candidates.map((text) => (text === null ? null : text.trim()));
  for (const target of targets) {
    const at = trimmed.findIndex((text, i) => text === target.value && result[i] === null);
    if (at !== -1) result[at] = target;
  }
  return result;
}

/** For each `<img>` (in document order, its `src` attribute), the image target it shows — first unclaimed wins. */
export function matchMediaTargets(targets: readonly MediaTarget[], sources: readonly (string | null)[]): (MediaTarget | null)[] {
  const result: (MediaTarget | null)[] = sources.map(() => null);
  for (const target of targets) {
    const at = sources.findIndex((src, i) => src === target.url && result[i] === null);
    if (at !== -1) result[at] = target;
  }
  return result;
}

/** The text an inline edit commits: line breaks (a paste) become spaces, the ends are trimmed. */
export function inlineValue(text: string | null | undefined): string {
  return (text ?? "").replace(/[\r\n]+/g, " ").trim();
}
