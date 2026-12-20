import type { Part, UsePart } from "./schema";

/*
 * Instance overrides (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3, D12 a): a `use` part may change the texts, images
 * and links of its component's parts, keyed by their stable ids, never the structure or the styles. Which field a
 * part kind takes is listed here once, for the document check (`checks.ts`), the editor and the library update.
 */

export type UseOverrides = NonNullable<UsePart["props"]["overrides"]>;
export type OverrideField = keyof UseOverrides[string];

/** The fields an instance may change on each kind of part; a kind not listed takes none. */
export const OVERRIDE_FIELDS: Readonly<Partial<Record<Part["kind"], readonly OverrideField[]>>> = {
  text: ["text"],
  rich: ["text"],
  button: ["label", "target"],
  icon: ["label"],
  image: ["src", "alt"],
  box: ["target"],
};

/** Every part of a tree by its id (the first one, should an id repeat). */
function partsById(root: Part): Map<string, Part> {
  const found = new Map<string, Part>();
  const walk = (part: Part) => {
    if (!found.has(part.id)) found.set(part.id, part);
    if (part.kind === "box" || part.kind === "list") part.children?.forEach(walk);
  };
  walk(root);
  return found;
}

/**
 * A component's tree with an instance's text, image and link changes made (D12), by part id: what a `use` part
 * draws (`resolve.ts`), shows in the editor, and becomes when it is turned into an independent copy.
 */
export function withOverridesApplied(part: Part, overrides: UseOverrides): Part {
  const change = overrides[part.id];
  let next = part;
  if (change) {
    const props: Record<string, unknown> = { ...(part.props ?? {}) };
    if (change.text !== undefined) props.text = change.text;
    if (change.label !== undefined) props.label = change.label;
    if (change.alt !== undefined) props.alt = change.alt;
    if (change.src !== undefined) props.src = change.src;
    if (change.target !== undefined) props[part.kind === "box" ? "link" : "target"] = change.target;
    next = { ...part, props } as Part;
  }
  if (next.kind !== "box" && next.kind !== "list") return next;
  return { ...next, children: next.children?.map((child) => withOverridesApplied(child, overrides)) } as Part;
}

/** The devices besides the desktop whose «Απόκρυψη» a `use` part may set (`tablet`, `phone`). */
const INSTANCE_DEVICES = ["tablet", "phone"] as const;

/** A `use` part's room above and below (plan 62 Phase 5), which its component's root takes; a spacer root takes none. */
const AROUND_KEYS = ["spaceAbove", "spaceBelow"] as const;

/** `values` with each of `keys` that `from` sets copied over; the very object when `from` sets none. */
function withValuesSet(values: Record<string, unknown> | undefined, from: Record<string, unknown> | undefined, keys: readonly string[]): Record<string, unknown> | undefined {
  let next = values;
  for (const key of keys) {
    const value = from?.[key];
    if (value === undefined) continue;
    next = { ...next, [key]: value };
  }
  return next;
}

/**
 * A placed component's root with the `use` part's own tablet and phone «Απόκρυψη» (plan 53 CODE-005) and its room
 * above and below on every device (plan 62 Phase 5), each only where the `use` part sets it; the root keeps its own
 * otherwise. An explicit `false` counts: hidden on the desktop only. (The desktop's «Απόκρυψη» is the callers'.)
 */
export function withInstanceStyle(root: Part, use: UsePart): Part {
  const aroundKeys = root.kind === "spacer" ? [] : AROUND_KEYS;
  let placed: Record<string, unknown> = root;
  const style = withValuesSet(root.style, use.style, aroundKeys);
  if (style !== root.style) placed = { ...placed, style };
  for (const device of INSTANCE_DEVICES) {
    const values = withValuesSet(root[device], use[device], ["hidden", ...aroundKeys]);
    if (values !== root[device]) placed = { ...placed, [device]: values };
  }
  return placed as unknown as Part;
}

/** An override that no longer fits its component: its part is gone, or its part's kind cannot take that field. */
export interface OverrideProblem {
  partId: string;
  /** The field that does not fit; null when the whole part is gone. */
  field: OverrideField | null;
  reason: "missing" | "field";
}

/** The overrides of one `use` part that do not fit the component's tree `root`, in stored order. */
export function overrideProblems(overrides: UseOverrides, root: Part): OverrideProblem[] {
  const parts = partsById(root);
  const problems: OverrideProblem[] = [];
  for (const [partId, change] of Object.entries(overrides)) {
    const part = parts.get(partId);
    if (!part) {
      problems.push({ partId, field: null, reason: "missing" });
      continue;
    }
    const allowed = OVERRIDE_FIELDS[part.kind] ?? [];
    for (const field of Object.keys(change) as OverrideField[]) {
      if (!allowed.includes(field)) problems.push({ partId, field, reason: "field" });
    }
  }
  return problems;
}

/** `overrides` without the ones `problems` names (a gone part loses all of its fields); undefined when none is left. */
export function withoutOverrides(overrides: UseOverrides, problems: readonly OverrideProblem[]): UseOverrides | undefined {
  const kept: UseOverrides = {};
  for (const [partId, change] of Object.entries(overrides)) {
    if (problems.some((problem) => problem.partId === partId && problem.field === null)) continue;
    const fields = { ...change };
    for (const problem of problems) {
      if (problem.partId === partId && problem.field !== null) delete fields[problem.field];
    }
    if (Object.keys(fields).length > 0) kept[partId] = fields;
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}
