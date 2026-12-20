import { visibleSectionEntries, type ResolvedSection } from "@/lib/content-resolve";
import { showsForm, type FormUsageSource } from "@/lib/form-usage";
import { popupTargets } from "@/lib/popups";
import type { Content } from "@/lib/schema";

/**
 * Whether any form of the site is shown to a visitor: by a section a page draws (`visibleSectionEntries`, on a page
 * that is on; its own, or a shared block placed there), or by a hidden block such a section opens as a pop-up (`PopupDialogs`; a pop-up opened from a pop-up too). A form
 * only in «Χωρίς θέση», or in a block no page places or opens, is shown nowhere. Apart from `form-usage.ts` because the
 * pop-up rule reads the parts schema, which the editor's bundle keeps out (this one is for the publish check).
 */
export function isFormPlaced(content: FormUsageSource & Pick<Content, "forms">): boolean {
  const shown: ResolvedSection[] = [];
  // Only what the site draws: a page that is off, a hidden section and a placed hidden block show nothing.
  for (const page of content.pages) {
    if (page.enabled === false) continue;
    shown.push(...visibleSectionEntries(content, page.sections).map(({ section }) => section));
  }
  // A queue, not recursion: a pop-up that opens itself is read once, as `pagePopups` draws it once.
  const waiting = shown.flatMap((section) => popupTargets(section, content.blocks));
  const seen = new Set<string>();
  while (waiting.length > 0) {
    const id = waiting.shift() as string;
    if (seen.has(id) || !Object.hasOwn(content.blocks, id)) continue;
    seen.add(id);
    const popup = content.blocks[id];
    shown.push(popup);
    waiting.push(...popupTargets(popup, content.blocks));
  }
  return content.forms.some((form) => shown.some((section) => showsForm(section.type, section.props, form.id, content.blocks)));
}
