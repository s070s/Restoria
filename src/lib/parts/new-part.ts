import type { Part } from "./schema";
import { freshId } from "./tree-edit";
import type { PartKind } from "./tokens";

/*
 * The part the «Σύνθεση» editor adds for each kind (plan 42 phase 2): one the schema accepts as it is, with obvious
 * placeholder text, so the section keeps drawing the moment a part is added. Four kinds cannot start valid without
 * one choice of the user's — the picture, the video's address, the form, the saved component — and say so
 * (`PART_NEEDS`); the editor asks for it before adding.
 */

/** What the user must give before a part of the kind can be added. */
type PartNeed = "media" | "video" | "form" | "component";

export const PART_NEEDS: Partial<Record<PartKind, PartNeed>> = {
  image: "media",
  video: "video",
  form: "form",
  use: "component",
};

/** The user's answer to the kind's need (`PART_NEEDS`); the others ignore it. */
export interface PartChoice {
  value?: string;
}

/** A new part of `kind` whose ids are not in `taken` (which it fills, for a part with children). */
export function newPart(kind: PartKind, taken: Set<string>, choice: PartChoice = {}): Part {
  const id = freshId(kind, taken);
  taken.add(id);
  const value = choice.value ?? "";
  switch (kind) {
    case "box":
      return { id, kind, props: { layout: "stack-v" }, style: { gap: "m" }, children: [] };
    case "text":
      return { id, kind, props: { role: "paragraph", text: { el: "Νέο κείμενο", en: "New text" } } };
    case "rich":
      return { id, kind, props: { text: { el: "Γράψτε εδώ το κείμενο.", en: "Write the text here." } } };
    case "image":
      // Decorative until its description is written in both languages (§2.5): it draws at once, never unnamed.
      return { id, kind, props: { src: value, decorative: true } };
    case "button":
      return { id, kind, props: { label: { el: "Κλείστε ραντεβού", en: "Book an appointment" }, target: { type: "action", action: "book" }, look: "primary" } };
    case "icon":
      return { id, kind, props: { icon: "lucide:star" } };
    case "list":
      return newList(id, taken);
    case "video":
      return { id, kind, props: { url: value } };
    case "map":
      return { id, kind };
    case "form":
      return { id, kind, props: { formId: value } };
    case "divider":
      return { id, kind };
    case "spacer":
      return { id, kind, props: { height: "m" } };
    case "use":
      return { id, kind, props: { component: value } };
  }
}

/** A list of its own three items, each drawn as its title: the smallest list that shows what a list does. */
function newList(id: string, taken: Set<string>): Part {
  const textId = freshId("text", taken);
  taken.add(textId);
  const item = (el: string, en: string) => ({ title: { el, en } });
  return {
    id,
    kind: "list",
    props: { source: "own", display: "stack", items: [item("Πρώτο", "First"), item("Δεύτερο", "Second"), item("Τρίτο", "Third")] },
    children: [{ id: textId, kind: "text", props: { role: "paragraph", text: { bind: "title" } } }],
  };
}
