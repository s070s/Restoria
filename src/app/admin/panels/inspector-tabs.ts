import { ANIMATION_FIELD } from "@/lib/animation/edit";
import { resolveSectionEntry } from "@/lib/content-resolve";
import type { FieldSpec, SectionSpec } from "@/lib/field-spec";
import { fieldsForVertical, visibleFields, variantOf } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import type { Content } from "@/lib/schema";
import type { SectionEntry } from "@/lib/section-ops";
import { canVary } from "@/lib/variation";
import type { InspectorTab, InspectorTabId } from "../ui-kit";

export type { InspectorTabId };

/**
 * The inspector's tabs (plan 62 Phase 5, PHASE5 §1.2): «Περιεχόμενο» (texts, pictures, links, the site's data),
 * «Εμφάνιση» (variant, colours, sizes, the dice, the section's animation) and «Διάταξη» (the per-device fields of «Σύνθεση» and «Ελεύθερη
 * διάταξη»). Pure, so `npm test` checks the map against the field specs.
 */
/** The tabs in order, with their Greek names (shown through `ui()`). */
export const INSPECTOR_TABS: readonly InspectorTab[] = [
  { id: "content", label: "Περιεχόμενο" },
  { id: "look", label: "Εμφάνιση" },
  { id: "layout", label: "Διάταξη" },
];

/**
 * Fields a spec files under «Περιεχόμενο» (`group` unset) that set how the section looks, not what it says: they
 * show under «Εμφάνιση» in the inspector. By hand, per section type; a test checks that each names a content field
 * of its spec. The old sidebar keeps the spec's own groups.
 */
export const LOOK_FIELDS_IN_CONTENT: Readonly<Record<string, readonly string[]>> = {
  "doctor-hero": ["portraitSize", "portraitAnimation", "backgroundVeil", "backgroundPosition", "backgroundFocusX", "backdropBehindText", "desktopButtons"],
};

/** The inspector tab of a spec field: «Εμφάνιση» for a style field or one of `LOOK_FIELDS_IN_CONTENT`. */
export function specFieldTab(type: string, field: Pick<FieldSpec, "name" | "group">): "content" | "look" {
  if (field.group === "style") return "look";
  return LOOK_FIELDS_IN_CONTENT[type]?.includes(field.name) ? "look" : "content";
}

/**
 * The tab a focus request's field (a spec field's name, or a «Σύνθεση» part `part:<id>`) is drawn in: the variant
 * and the look fields under «Εμφάνιση», everything else — a part, a list row, the data form — under «Περιεχόμενο».
 */
export function tabOfField(spec: SectionSpec | undefined, field: string | undefined): InspectorTabId {
  // The section's animation is drawn under «Εμφάνιση» (UXF2-B4-J), so «Κίνηση ενότητας…» opens that tab.
  if (field === ANIMATION_FIELD) return "look";
  if (!spec || field === undefined) return "content";
  const top = field.split(".")[0];
  if (spec.variant?.name === top) return "look";
  const found = spec.fields.find((candidate) => candidate.name === top);
  return found ? specFieldTab(spec.type, found) : "content";
}

/** Whether a spec section draws anything under «Εμφάνιση»: a variant, a shown look field, or the dice. */
function specHasLook(spec: SectionSpec, props: Record<string, unknown>, vertical: string | undefined): boolean {
  if (spec.variant) return true;
  const fields = visibleFields(fieldsForVertical(spec.fields, vertical, props), props, variantOf(spec, props));
  return fields.some((field) => specFieldTab(spec.type, field) === "look") || canVary(spec);
}

/**
 * The tabs the inspector shows for section `entry` (a tab with no fields is left out, never greyed): all three
 * for «Σύνθεση» and «Ελεύθερη διάταξη», «Περιεχόμενο» and «Εμφάνιση» for an inline section (its animation is there) or
 * a placed copy whose spec has a look, only «Περιεχόμενο» for a shared block's placement, another copy or a block
 * that is gone (a note and the way to the block).
 */
export function inspectorTabsFor(content: Pick<Content, "blocks" | "vertical">, entry: SectionEntry): InspectorTabId[] {
  if ("$ref" in entry && (entry.mode === "synced" || !content.blocks[entry.$ref])) return ["content"];
  const section = resolveSectionEntry(content, entry);
  if (!section) return ["content"];
  if (section.type === PARTS_SECTION_TYPE || section.type === "freeform") return ["content", "look", "layout"];
  const spec = specFor(section.type);
  // An inline section's animation lives under «Εμφάνιση», so the tab is there even when the spec has no look field.
  const hasAnimation = "type" in entry;
  if (!spec) return hasAnimation ? ["content", "look"] : ["content"];
  return hasAnimation || specHasLook(spec, section.props, content.vertical) ? ["content", "look"] : ["content"];
}
