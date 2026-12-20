import * as added from "./added";
import * as media from "./media";
import * as mediaLists from "./media-lists";
import * as people from "./people";
import * as practice from "./practice";
import * as text from "./text";

/**
 * `section-editors.test.ts`'s expectations, one file per section group (plan 34, DESIGN §2.3/§7.1) so the
 * packages that give a group its specs never edit the same file. A type belongs to exactly one group.
 */
const GROUPS = { people, practice, media, mediaLists, text, added };

function merge<T>(pick: (group: (typeof GROUPS)[keyof typeof GROUPS]) => Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [name, group] of Object.entries(GROUPS)) {
    for (const [type, value] of Object.entries(pick(group))) {
      if (Object.hasOwn(out, type)) throw new Error(`section-editors fixture: ${type} is listed by two groups (${name})`);
      out[type] = value;
    }
  }
  return out;
}

/**
 * What each typed section's renderer reads, exactly (its registry entry, and the tables in
 * `docs/developer/CONTENT-SCHEMA/`). An editor that writes a prop under another name (`photo` for `portrait`) or one
 * no renderer reads (`hideCta`) saves values the site never shows.
 */
export const SECTION_PROPS: Record<string, string[]> = merge((group) => group.READS);

/**
 * A typed editor whose form depends on a prop shows different widgets for different bags: `doctor-hero`'s
 * follows its `layout` (a centred hero has background controls and no portrait). Each entry is one bag per
 * form the editor can show; the props and labels are checked over all of them. An editor with no entry has
 * one form: the one for `{}`.
 */
export const EDITOR_VARIANTS: Record<string, Array<Record<string, unknown>>> = merge((group) => group.VARIANT_BAGS);

/** Props an editor writes before its renderer reads them (plan 36 WP0 → WP4); only the people group has any. */
export const PENDING_READS: Record<string, string[]> = people.PENDING_READS;

/** Literal widget paths an editor draws for `{}`, in order (e.g. prose: heading, then body). */
export const EXPECTED_WIDGETS: Record<string, string[]> = merge((group) => group.EXPECTED_WIDGETS);
