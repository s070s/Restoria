import { resolveKeyword } from "./keyword";

/**
 * Pure decisions behind the `services` section's layouts (plan 34, DESIGN §5.2): which layout a stored value
 * means, and how the cards split into groups. No React, so a plain unit test needs no renderer.
 */

/** "icon-cards" = today's cards with a round pictogram; "photo-cards" = a 4:3 photo over each card;
 * "compact-list" = one short row per service, two columns from `md`; "accordion" = one row per service that unfolds
 * (a native `<details>`, one open at a time) to show its photo card, its page text and a link to its page;
 * "photo-tiles" = a large photo per service with its title written over a dark fade (RS-UI-S02); "ticked" = ticked rows
 * that open to a short text, beside one picture on a desktop (RS-UI-V05); "paired" = each service as a photo card beside a
 * soft-color card, the sides alternating (RS-UI-V09); "alternating" = a row per service, a large rounded picture beside its
 * words, the sides alternating (RS-UI-V11); "mosaic" = square photo, tint and text tiles in a fixed order (RS-UI-V13). */
export const SERVICES_LAYOUTS = ["icon-cards", "photo-cards", "compact-list", "accordion", "photo-tiles", "ticked", "paired", "alternating", "mosaic"] as const;
export type ServicesLayout = (typeof SERVICES_LAYOUTS)[number];

/** A stored `layout`, or the default (today's markup) for anything else. */
export function resolveServicesLayout(value: unknown): ServicesLayout {
  return resolveKeyword(value, SERVICES_LAYOUTS, "icon-cards");
}

/** The grid of each layout. Literal strings so Tailwind's scanner sees them; icon-cards is today's string. */
const LAYOUT_GRID_CLASS: Record<ServicesLayout, string> = {
  "icon-cards": "grid gap-6 sm:grid-cols-2 lg:grid-cols-3",
  "photo-cards": "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3",
  "compact-list": "grid grid-cols-1 gap-3 md:grid-cols-2",
  accordion: "grid grid-cols-1 gap-3",
  "photo-tiles": "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3",
  ticked: "grid grid-cols-1 border-t border-border",
  paired: "grid grid-cols-1 gap-6",
  alternating: "grid grid-cols-1 gap-12 md:gap-20",
  mosaic: "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3",
};
/** Card layouts with only one or two cards: two centred columns, so they do not sit in the left of a 3-column row. */
const FEW_CARDS_GRID_CLASS = "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:mx-auto lg:max-w-4xl";
const FEW_CARDS = 2;
const CARD_LAYOUTS: ReadonlySet<ServicesLayout> = new Set(["icon-cards", "photo-cards"]);
/** Small cards on a phone (plan 42, «Μέγεθος»): two to a row from 360 px up to Tailwind's `sm`, where the grid's
 * own columns take over. Below 360 px a card would be too narrow for its title, so it keeps one column. */
const PHONE_TWO_COLUMNS_CLASS = "min-[360px]:max-sm:grid-cols-2";

/** The phone layout of the card layouts (Owner decision O1, «Διάταξη κινητού»): "same" = the cards as on a tablet
 * (today's look, the default); "rows" = below Tailwind's `sm` (640 px) each card is one low row: a small photo or
 * the icon on the left, the title and one line of the description. Tablet and desktop do not change. */
export const SERVICES_PHONE_LAYOUTS = ["same", "rows"] as const;
export type ServicesPhoneLayout = (typeof SERVICES_PHONE_LAYOUTS)[number];
export const SERVICES_PHONE_LAYOUT_PROP = "layoutPhone";

/** A stored `layoutPhone`, or "same" (today's markup) for anything else. */
export function resolveServicesPhoneLayout(value: unknown): ServicesPhoneLayout {
  return resolveKeyword(value, SERVICES_PHONE_LAYOUTS, "same");
}

/** Whether the cards become rows on a phone: only the card layouts have cards to turn into rows. */
export function hasPhoneRows(layout: ServicesLayout, phoneLayout: ServicesPhoneLayout): boolean {
  return phoneLayout === "rows" && CARD_LAYOUTS.has(layout);
}

/** The rows' grid on a phone: one shrinkable column (a long word never widens the page) and tighter gaps. */
const PHONE_ROWS_CLASS = "max-sm:grid-cols-1 max-sm:gap-2.5";

/** The grid of a layout; `smallOnPhone` (the section's phone size is «Μικρό») puts two cards in a phone's row, and
 * `rowsOnPhone` (`hasPhoneRows`) one row per card, which wins over the two per row. Without either, every layout
 * keeps the string it always had. */
export function servicesGridClass(
  layout: ServicesLayout,
  cardCount = Number.POSITIVE_INFINITY,
  smallOnPhone = false,
  rowsOnPhone = false,
): string {
  const isCards = CARD_LAYOUTS.has(layout);
  const gridClass = isCards && cardCount <= FEW_CARDS ? FEW_CARDS_GRID_CLASS : LAYOUT_GRID_CLASS[layout];
  if (isCards && rowsOnPhone) return `${gridClass} ${PHONE_ROWS_CLASS}`;
  // A single card stays full width: half a row with nothing beside it looks like a missing card.
  if (!isCards || !smallOnPhone || cardCount < 2) return gridClass;
  return `${gridClass} ${PHONE_TWO_COLUMNS_CLASS}`;
}

/** One heading's worth of services. `heading` is null for the services that name no group. */
export interface ServiceGroup<T> {
  heading: string | null;
  items: T[];
}

/**
 * The services split by their `group`, in the order each group first appears. When no service names a group,
 * the result is ONE group with no heading (today's single grid). The services without a group come first,
 * under no heading, so a heading never seems to cover them.
 */
export function groupServices<T extends { group?: string | null }>(services: readonly T[]): ServiceGroup<T>[] {
  const ungrouped: T[] = [];
  const byHeading = new Map<string, T[]>();
  for (const service of services) {
    const heading = service.group?.trim() || "";
    if (!heading) {
      ungrouped.push(service);
      continue;
    }
    const items = byHeading.get(heading) ?? [];
    items.push(service);
    byHeading.set(heading, items);
  }
  const groups: ServiceGroup<T>[] = [...byHeading].map(([heading, items]) => ({ heading, items }));
  if (ungrouped.length > 0 || groups.length === 0) groups.unshift({ heading: null, items: ungrouped });
  return groups;
}
