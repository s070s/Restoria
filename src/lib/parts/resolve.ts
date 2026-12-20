import { isRecord } from "@/lib/is-record";
import { SITE_BIND_PREFIX, type ListSource, type SiteField } from "./bindings";
import { MAX_COMPONENT_NESTING, PARTS_LIMITS } from "./limits";
import { withInstanceStyle, withOverridesApplied } from "./overrides";
import { isBind, type BoxPart, type ListPart, type Part, type UsePart } from "./schema";

/*
 * A part tree made ready to draw (plan 42 phase 2, DESIGN-PHASES-2-5 §2.6): every `use` is replaced by its
 * component's tree, every list by one copy of its template per item, and every bind by the value it names. Pure:
 * the data comes from `PartsSources`, which the registry entry builds from the readers, so the part components only
 * draw what they are given (and the preview draws the draft exactly like the site).
 */

/** Where a tree's data comes from; every value already in the page's language. */
export interface PartsSources {
  /** A saved component's tree, by its block id; null for none. */
  component(id: string): Part | null;
  /** The items of a list source (not "own", whose items the list stores), each a record of its fields. */
  listItems(source: Exclude<ListSource, "own">): readonly Record<string, unknown>[];
  /** One of the site's facts. */
  siteValue(field: SiteField): unknown;
}

/** What the resolution of one section counts: the parts drawn so far (≤ `maxDrawnPartsPerPage`). */
interface ResolveState {
  drawn: number;
  sources: PartsSources;
}

/** The value a bind names: a site fact, or a field of the list item (null outside a list). */
function boundValue(field: string, item: Record<string, unknown> | null, state: ResolveState): unknown {
  if (field.startsWith(SITE_BIND_PREFIX)) return state.sources.siteValue(field.slice(SITE_BIND_PREFIX.length) as SiteField);
  return item?.[field];
}

/**
 * A prop value with its binds replaced. A bound link becomes a link target; anything the data lacks becomes
 * `undefined`, which the part draws as nothing.
 */
function resolveValue(value: unknown, item: Record<string, unknown> | null, state: ResolveState, isTarget: boolean): unknown {
  if (!isBind(value)) return value;
  const bound = boundValue(value.bind, item, state);
  if (!isTarget) return bound;
  if (typeof bound === "string" && bound !== "") return { type: "link", href: bound };
  return isRecord(bound) ? bound : undefined;
}

/** The names of the props that lead somewhere (a bind there becomes a link target). */
const TARGET_PROPS = new Set(["target", "link"]);

/** A part's props with every bind replaced (a list's own `items` are data, never binds, and stay as stored). */
function resolveProps(props: Record<string, unknown> | undefined, item: Record<string, unknown> | null, state: ResolveState) {
  if (!props) return props;
  const resolved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    resolved[key] = resolveValue(value, item, state, TARGET_PROPS.has(key));
  }
  // A picture taken from the item brings its description: `<field>Alt`, else the item's `alt`.
  if (isBind(props.src) && props.alt === undefined && item) resolved.alt = item[`${props.src.bind}Alt`] ?? item.alt;
  return resolved;
}

/** The item records of a list: its own stored items, or its source's, at most `limit` (≤ `maxListItems`). */
function listRecords(list: ListPart, state: ResolveState): readonly Record<string, unknown>[] {
  const limit = Math.min(list.props.limit ?? PARTS_LIMITS.maxListItems, PARTS_LIMITS.maxListItems);
  const records = list.props.source === "own" ? (list.props.items ?? []) : state.sources.listItems(list.props.source);
  return records.slice(0, limit);
}

/** A list (its props already resolved) with one copy of its template per item, each id suffixed with the item's
 * number so ids stay unique. */
function resolveList(list: ListPart, state: ResolveState, nesting: number): ListPart {
  const template = list.children?.[0];
  const copies: Part[] = [];
  if (template) {
    listRecords(list, state).forEach((record, index) => {
      const copy = resolvePart(withIdSuffix(template, `-${index + 1}`), record, state, nesting);
      if (copy) copies.push(copy);
    });
  }
  return { ...list, children: copies };
}

/** A part and everything inside it with `suffix` added to each id. */
function withIdSuffix(part: Part, suffix: string): Part {
  if (part.kind !== "box" && part.kind !== "list") return { ...part, id: part.id + suffix };
  return { ...part, id: part.id + suffix, children: part.children?.map((child) => withIdSuffix(child, suffix)) } as Part;
}

/** A `use` part as its component's tree (with its overrides), or null when the component is missing. */
function resolveUse(use: UsePart, item: Record<string, unknown> | null, state: ResolveState, nesting: number): Part | null {
  if (nesting >= MAX_COMPONENT_NESTING) return null;
  const component = state.sources.component(use.props.component);
  if (!component) return null;
  const changed = use.props.overrides ? withOverridesApplied(component, use.props.overrides) : component;
  // Prefixed with the `use` part's id: the same component twice on one page keeps unique ids.
  const placed = withIdSuffix(changed, `-${use.id}`);
  const hidden = { style: { ...placed.style, hidden: use.style?.hidden ?? placed.style?.hidden } };
  return resolvePart(withInstanceStyle({ ...placed, ...hidden, place: use.place } as Part, use), item, state, nesting + 1);
}

/** One part made ready to draw, or null when nothing is left of it (a missing component, the drawn-parts limit). */
function resolvePart(part: Part, item: Record<string, unknown> | null, state: ResolveState, nesting: number): Part | null {
  if (state.drawn >= PARTS_LIMITS.maxDrawnPartsPerPage) return null;
  if (part.kind === "use") return resolveUse(part, item, state, nesting);
  state.drawn += 1;
  if (part.kind === "list") return resolveList({ ...part, props: resolveProps(part.props, item, state) as ListPart["props"] }, state, nesting);
  const resolved = { ...part, props: resolveProps(part.props, item, state) } as Part;
  if (resolved.kind !== "box") return resolved;
  const children = (resolved.children ?? []).map((child) => resolvePart(child, item, state, nesting)).filter((child) => child !== null);
  return { ...resolved, children } as BoxPart;
}

/**
 * The tree ready to draw: components placed, lists expanded (at most `maxListItems` items each, at most
 * `maxDrawnPartsPerPage` parts in all) and binds replaced. A root that resolves to nothing is null.
 */
export function resolvePartTree(root: Part, sources: PartsSources): Part | null {
  return resolvePart(root, null, { drawn: 0, sources }, 0);
}
