import type { SchematicBox, SectionSpec } from "./field-spec";
import { defaultPropsFor, pickerCards } from "./field-spec-helpers";
import { specFor } from "./field-specs";
import type { Content } from "./schema";
import { editorTypeLabel, type SectionEntry } from "./section-ops";
import { BLOCK_DESCRIPTION, SECTION_CATEGORIES, SECTION_TYPES, sectionTypesFor, type SectionCategory } from "./section-types";
import { foldText } from "./text-fold";
import { ui } from "./ui-text";

/**
 * What «Προσθήκη ενότητας…» offers and how its search narrows it (plan 34, DESIGN §4.5). Pure: the dialog
 * (`src/app/admin/panels/section-catalogue.tsx`) only draws what these functions return.
 *
 * The catalogue is grouped by the picker's categories (`SECTION_CATEGORIES`). A section type the document's
 * vertical can render gets one card per variant option of its field spec (`pickerCards`) — each inserts the
 * spec's default props in that variant (`defaultPropsFor`), so the new section is editable at once — or one
 * card when it has no variants. `cal-booking` is offered only when Cal.com is set up (`pickerRequires`), since
 * nothing else renders it. The last category lists the site's shared blocks that are not pop-ups; choosing
 * one places the block itself (a synced `$ref`), not a copy.
 *
 * The search is accent-, case- and final-sigma-insensitive (`foldText`) and reads a card's category, title,
 * variant and description together: every word typed must appear somewhere in them, so «ιατρου κεντρ» finds the centred
 * doctor hero and «χάρτης» everything in «Εικόνες & χάρτης».
 *
 * Types only from the schema: nothing here pulls zod or the readers into the editor bundle.
 */

/**
 * English words each section type is also found by (audit 38 GAPS-05): the titles are Greek, but a person who
 * knows the section as «hero», «faq» or «map» types that. Every type of `SECTION_TYPES` has an entry; a test says so.
 */
export const SECTION_SEARCH_WORDS: Readonly<Record<string, string>> = {
  "doctor-hero": "hero banner header cover doctor",
  "reviews-strip": "reviews ratings stars testimonials",
  "presence-links": "presence links platforms social profiles",
  "cal-booking": "booking appointment calendar cal",
  prose: "prose text paragraph article",
  newsletter: "newsletter email subscribe signup",
  "intro-video": "video intro film",
  services: "services treatments offer",
  credentials: "credentials certificates qualifications titles",
  insurance: "insurance funds coverage",
  "map-embed": "map google embed location",
  cv: "cv resume biography career",
  expertise: "expertise specialties fields",
  "about-doctor": "about doctor profile bio",
  "contact-details": "contact details address phone hours",
  "contact-form": "contact form message",
  legal: "legal terms privacy policy",
  "photo-gallery": "gallery photos pictures images",
  freeform: "freeform free layout custom elements διάταξη", // ui-text-keep: a search keyword, never shown
  faq: "faq questions answers",
  steps: "steps process first visit",
  "cta-band": "cta band call booking button",
  "logo-strip": "logo logos partners strip",
  numbers: "numbers figures statistics years patients facts band αριθμοί", // ui-text-keep: a search keyword, never shown
  concerns: "concerns symptoms complaints worries problems conditions rows links συμπτώματα ανησυχίες", // ui-text-keep: a search keyword, never shown
  "video-list": "video videos youtube channel clips",
  "episode-list": "podcast episodes spotify apple audio show",
  audiobook: "audiobook audio book listen cover",
  "social-links": "social media facebook instagram linkedin tiktok twitter profile links follow",
  parts: "parts composition builder components boxes custom",
};

/** One card of the picker: a section type in one of its variants, or a shared block. */
export interface PickerItem {
  /** Unique within the picker (a React key). */
  key: string;
  /** The card's title: the type's Greek label, or the block's name. */
  title: string;
  /** Under the title: the variant's label, or a block's type. `null` for a type without variants. Title and detail
   *  together are the card's accessible name, unique within the picker. */
  detail: string | null;
  /** One plain sentence: what the section shows (`SectionTypeInfo.description`), or what a shared block is. Searched
   *  too. `null` for a type the list does not know. */
  description: string | null;
  /** The variant's thumbnail boxes; empty for a type without variants and for a block. */
  schematic: readonly SchematicBox[];
  /** What choosing the card inserts. */
  entry: SectionEntry;
}

export interface PickerGroup {
  id: SectionCategory;
  label: string;
  items: PickerItem[];
}

/** What the catalogue reads of the document. */
type PickerSource = Pick<Content, "vertical" | "blocks" | "integrations">;

/** Whether the document can show a Cal.com booking (both parts of the event address are set). */
export function hasCalcom(content: Pick<Content, "integrations">): boolean {
  const { username, eventType } = content.integrations.calcom;
  return Boolean(username && eventType);
}

/** A section type's catalogue sentence, or `null` for a type `SECTION_TYPES` does not know. */
function typeDescription(type: string): string | null {
  const description = SECTION_TYPES.find((info) => info.type === type)?.description;
  return description ? ui(description) : null;
}

/** A section type's field spec, or `undefined` (the catalogue takes it as a parameter so a test can stand in for `specFor`). */
type SpecLookup = (type: string) => SectionSpec | undefined;

/** The cards of one section type: one per variant option of its spec, or one for a type without variants (or without a spec). */
export function typePickerItems(type: string, label: string, spec: SectionSpec | undefined = specFor(type)): PickerItem[] {
  const description = typeDescription(type);
  const title = ui(label);
  if (!spec) return [{ key: type, title, detail: null, description, schematic: [], entry: { type, props: {} } }];
  return pickerCards(spec).map((card) => ({
    key: card.variant ? `${type}:${card.variant.value}` : type,
    title,
    detail: card.variant ? ui(card.variant.label) : null,
    description,
    schematic: card.schematic,
    entry: { type, props: defaultPropsFor(spec, card.variant?.value) },
  }));
}

/** Everything the picker offers `content`, by category; a category with nothing to offer is left out. */
export function pickerCatalog(content: PickerSource, specOf: SpecLookup = specFor): PickerGroup[] {
  const calcom = hasCalcom(content);
  const types = sectionTypesFor(content.vertical).filter((info) => specOf(info.type)?.pickerRequires !== "calcom" || calcom);
  return SECTION_CATEGORIES.map((category): PickerGroup => {
    if (category.id === "blocks") {
      const items = Object.keys(content.blocks)
        .filter((id) => !content.blocks[id].hidden)
        .map((id): PickerItem => ({
          key: `block:${id}`,
          title: id,
          detail: editorTypeLabel(content.blocks[id].type),
          description: ui(BLOCK_DESCRIPTION),
          schematic: [],
          entry: { $ref: id, mode: "synced", props: null },
        }));
      return { id: category.id, label: ui(category.label), items };
    }
    const items = types.filter((info) => info.category === category.id).flatMap((info) => typePickerItems(info.type, info.label, specOf(info.type)));
    return { id: category.id, label: ui(category.label), items };
  }).filter((group) => group.items.length > 0);
}

/** Whether every word of `query` appears in `texts` taken together, once both sides are folded. A blank query matches. */
export function matchesQuery(query: string, texts: readonly (string | null)[]): boolean {
  const words = foldText(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldText(texts.filter((text): text is string => text !== null).join(" "));
  return words.every((word) => haystack.includes(word));
}

/** The English words a card is also found by: its section type's, or none for a shared block. */
function searchWordsOf(item: PickerItem): string | null {
  return "type" in item.entry ? (SECTION_SEARCH_WORDS[item.entry.type] ?? null) : null;
}

/**
 * `groups` narrowed to the cards `query` matches (by category, title, variant, description or English words) and, when `category` is given,
 * to that category. Groups left empty are dropped; a blank query keeps every card.
 */
export function searchPicker(groups: readonly PickerGroup[], query: string, category: SectionCategory | null = null): PickerGroup[] {
  return groups
    .filter((group) => category === null || group.id === category)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => matchesQuery(query, [group.label, item.title, item.detail, item.description, searchWordsOf(item)])),
    }))
    .filter((group) => group.items.length > 0);
}

/** How many cards `groups` hold. */
export function pickerCount(groups: readonly PickerGroup[]): number {
  return groups.reduce((sum, group) => sum + group.items.length, 0);
}
