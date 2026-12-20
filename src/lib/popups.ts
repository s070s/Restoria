import { resolveLocale, type ResolvedSection } from "@/lib/content-resolve";
import type { Locale } from "@/lib/types";
import { isRecord } from "@/lib/is-record";
import { partsPopupTargets, type StoredBlocks } from "@/lib/parts/checks";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";

/**
 * Which hidden blocks a page opens as pop-ups (audit 38 FREE-1): every block a freeform button or link of the
 * page names in its `modalBlockId`, and every block a button inside one of those pop-ups names in turn, each
 * once, in the order they are first named. Shared by the site's `SectionRenderer` and the editor's preview, so
 * both draw the same `<dialog>`s.
 */

/** One pop-up of a page: the block's id and its section, resolved to the page's language. */
export interface PagePopup {
  id: string;
  section: ResolvedSection;
}

/** The block ids a section's freeform elements or parts open as pop-ups, in order (a section of another type: none);
 * a «Σύνθεση» also those of the components it places from `blocks`. */
export function popupTargets(section: ResolvedSection, blocks: StoredBlocks = {}): string[] {
  if (section.type === PARTS_SECTION_TYPE) return partsPopupTargets(section.props, blocks);
  if (section.type !== "freeform" || !Array.isArray(section.props.elements)) return [];
  return section.props.elements.flatMap((element: unknown) => {
    const id = isRecord(element) ? element.modalBlockId : null;
    return typeof id === "string" && id !== "" ? [id] : [];
  });
}

/**
 * The pop-ups `sections` (a page's drawn sections, already in `locale`) open. A named block that does not exist
 * is skipped: its button keeps its `#modal-…` link, which opens nothing, as before.
 */
export function pagePopups(
  blocks: Readonly<Record<string, ResolvedSection>>,
  sections: readonly ResolvedSection[],
  locale: Locale,
): PagePopup[] {
  const popups: PagePopup[] = [];
  const seen = new Set<string>();
  const waiting = sections.flatMap((section) => popupTargets(section, blocks));
  // A queue, not recursion: a pop-up whose button opens another pop-up (or itself) is drawn once and stops there.
  while (waiting.length > 0) {
    const id = waiting.shift() as string;
    if (seen.has(id) || !Object.hasOwn(blocks, id)) continue;
    seen.add(id);
    const block = blocks[id];
    const section = { type: block.type, props: resolveLocale(block.props, locale) };
    popups.push({ id, section });
    waiting.push(...popupTargets(section, blocks));
  }
  return popups;
}
