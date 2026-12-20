import { siteMotion, type SectionMotion } from "@/lib/animation/components";
import { buildMapEmbedUrl, resolveLocale } from "@/lib/content-resolve";
import type { Readers } from "@/lib/readers";
import type { Locale } from "@/lib/types";
import type { Part } from "./schema";
import { parsedPartTree } from "./checks";
import type { PartsData } from "./parts-data";
import { partOrigins } from "./part-origins";
import { resolvePartTree, type PartsSources } from "./resolve";
import { listSourceItems, siteFieldValue } from "./sources";
import { PARTS_SECTION_TYPE } from "./tokens";

/*
 * What a «Σύνθεση» registry entry derives from the readers (plan 42 phase 2): the tree ready to draw and the data
 * its parts draw from. The part components never read content themselves (the engine rule), so the site and the
 * editor's preview each pass their own readers here.
 */

/** A saved component's tree in the page's language, by its block id; null for no `parts` block of that id. */
function componentTree(readers: Readers, locale: Locale, id: string) {
  const block = Object.hasOwn(readers.content.blocks, id) ? readers.content.blocks[id] : undefined;
  if (!block || block.type !== PARTS_SECTION_TYPE) return null;
  return parsedPartTree(resolveLocale(block.props, locale));
}

/** Where a tree's components, list items and site facts come from: the readers, in the page's language. */
function partsSources(readers: Readers, locale: Locale): PartsSources {
  return {
    component: (id) => componentTree(readers, locale, id),
    listItems: (source) => listSourceItems(source, readers, locale),
    siteValue: (field) => siteFieldValue(field, readers, locale),
  };
}

/**
 * The section's tree ready to draw, from its (already localized) props; null for an empty section or a tree the
 * schema refuses (a broken tree draws nothing, never a crash).
 */
export function partsTree(props: Record<string, unknown>, readers: Readers, locale: Locale) {
  const root = parsedPartTree(props);
  return root ? resolvePartTree(root, partsSources(readers, locale)) : null;
}

/**
 * The editor preview's part marks (plan 42 phase 4): drawn part id → stored part id, for the section's props and the
 * tree `partsTree` drew from them; empty for a section that draws nothing.
 */
export function partsOrigins(props: Record<string, unknown>, tree: Part | null): Map<string, string> {
  const root = parsedPartTree(props);
  return root && tree ? partOrigins(root, tree) : new Map();
}

/**
 * The data the parts draw from besides their props. With the section's context (`section`) and the site's component defaults
 * (`theme.motion.components`) when they are set (RS-ANIM-02, 4.3), each key only then, so an unset site gets today's keys.
 */
export function partsData(readers: Readers, locale: Locale, section?: SectionMotion): PartsData {
  const facts = readers.getContactFacts(locale);
  return {
    locale,
    mediaUrl: readers.mediaUrl,
    mediaDimensions: readers.mediaDimensions,
    actions: readers.getSiteActions(locale),
    formDefinition: (id) => readers.getFormDefinition(id),
    turnstileSiteKey: readers.getTurnstileSiteKey(),
    deliveryEnabled: readers.getIntegrations().formDelivery.enabled,
    contactEmail: readers.getContact().email,
    contactPhone: readers.getContact().phone,
    siteMapUrl: buildMapEmbedUrl(readers.getPresence().googleMaps, readers.getContact().coords, facts.address.full),
    calcom: readers.getIntegrations().calcom,
    ...siteMotion(readers.content.theme, section),
  };
}
