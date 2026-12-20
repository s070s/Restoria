/**
 * Pure logic behind the field specs (plan 34, DESIGN §3.4): which fields a props bag shows, what a freshly
 * inserted section holds, which cards the insert picker offers, which props the canvas can edit in place, and
 * the list operations the list widget runs. The widgets themselves (`src/app/admin/spec-editor.tsx`,
 * `field-kit-lists.tsx`) are client modules; everything they decide lives here so `node:test` can pin it.
 *
 * Content-free and zod-free: nothing here reads the document, the readers or the schema's values.
 */
import { moveItem } from "./editor-values";
import type { ChoiceOption, FieldSpec, SchematicBox, SectionSpec } from "./field-spec";
import { resolveKeyword } from "./keyword";
import { carryKey, sectionKey } from "./section-keys";
import { ui } from "./ui-text";

type Bag = Record<string, unknown>;

/** A plain object read as a props bag; anything else (a string, an array, `null`) is an empty bag. */
export function asBag(value: unknown): Bag {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Bag) : {};
}

/** A spec with nothing to draw: no variant and no field (`cal-booking` reads no props). */
export function isFieldless(spec: SectionSpec): boolean {
  return spec.variant === undefined && spec.fields.length === 0;
}

/**
 * The variant keyword a props bag shows, read the way the renderer reads it (`resolveKeyword`): the stored
 * value when it is one of the options, else the spec's default. `undefined` for a spec without a variant.
 */
export function variantOf(spec: SectionSpec, props: Bag): string | undefined {
  const variant = spec.variant;
  if (!variant) return undefined;
  return resolveKeyword(
    props[variant.name],
    variant.options.map((option) => option.value),
    variant.default,
  );
}

/**
 * Whether `field` is drawn for `bag`. `showIf.variants` shows it only for those variants (`variant` is the
 * section's resolved one; a form without a variant shows it); `showIf.stored` only while the bag stores the
 * key (a legacy prop the renderer still reads as a fallback); `showIf.prop` only while that sibling prop holds one
 * of its values. A hidden field's value stays in the bag.
 */
export function isFieldShown(field: FieldSpec, bag: Bag, variant?: string): boolean {
  const rule = field.showIf;
  if (!rule) return true;
  if ("stored" in rule) return Object.hasOwn(bag, field.name) && bag[field.name] !== undefined;
  if ("prop" in rule) {
    const stored = bag[rule.prop];
    const value = typeof stored === "string" && stored !== "" ? stored : rule.unset;
    return rule.values.includes(value);
  }
  return variant === undefined || rule.variants.includes(variant);
}

/** The fields drawn for `bag`, in spec order. */
export function visibleFields(fields: readonly FieldSpec[], bag: Bag, variant?: string): FieldSpec[] {
  return fields.filter((field) => isFieldShown(field, bag, variant));
}

/** Whether a bag stores something for a field: a non-empty text, either language of a pair, anything else that is set. */
function holdsValue(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.values(value).some(holdsValue);
  return true;
}

/**
 * `fields` as a document of `vertical` draws them for `bag`: without the fields, and the options of a checklist,
 * that are marked for other verticals (`verticals`), such as another vertical's platform names. What the bag
 * already stores still shows (a label written earlier or by hand, a
 * ticked platform), so it can be read and cleared. The fields of an object are filtered the same way against its
 * own bag; a list's rows are left as they are. With no `vertical` (a caller that knows none) every field is
 * drawn. The same array when nothing is left out.
 */
export function fieldsForVertical(fields: readonly FieldSpec[], vertical: string | undefined, bag: Bag): readonly FieldSpec[] {
  if (vertical === undefined) return fields;
  const meant = (verticals: readonly string[] | undefined) => verticals === undefined || verticals.includes(vertical);
  let changed = false;
  const out: FieldSpec[] = [];
  for (const field of fields) {
    if (!meant(field.verticals) && !holdsValue(bag[field.name])) {
      changed = true;
      continue;
    }
    if (field.kind === "object") {
      const inner = fieldsForVertical(field.fields, vertical, asBag(bag[field.name]));
      if (inner !== field.fields) changed = true;
      out.push(inner === field.fields ? field : { ...field, fields: inner });
    } else if (field.kind === "choice-list") {
      const ticked = stringList(bag[field.name]);
      const options = field.options.filter((option) => meant(option.verticals) || ticked.includes(option.value));
      if (options.length !== field.options.length) changed = true;
      out.push(options.length === field.options.length ? field : { ...field, options });
    } else {
      out.push(field);
    }
  }
  return changed ? out : fields;
}

/**
 * The bag after choosing variant `value`: the keyword written, plus the option's own `props` for any key the
 * bag does not hold yet (never over what the owner wrote). Every other key stays, so switching back and forth
 * loses nothing.
 */
export function withVariant(spec: SectionSpec, props: Bag, value: string): Bag {
  const variant = spec.variant;
  if (!variant) return props;
  const option = variant.options.find((candidate) => candidate.value === value);
  return { ...structuredClone(option?.props ?? {}), ...props, [variant.name]: value };
}

/**
 * The props of a freshly inserted section: a copy of the spec's `defaults`, plus — when a non-default variant
 * is asked for — the variant keyword and that option's `props`. The default variant is not written: the
 * renderer draws it for a bag without the key, exactly as for a section stored before variants existed.
 */
export function defaultPropsFor(spec: SectionSpec, variantValue?: string): Bag {
  const props = structuredClone(spec.defaults);
  const variant = spec.variant;
  if (!variant || variantValue === undefined || variantValue === variant.default) return props;
  const option = variant.options.find((candidate) => candidate.value === variantValue);
  if (!option) return props;
  return { ...props, [variant.name]: option.value, ...structuredClone(option.props ?? {}) };
}

/** One card of the insert picker: a section type, optionally in one of its variants. */
interface PickerCard {
  type: string;
  /** The variant this card inserts, or `null` for a type without variants. */
  variant: { name: string; value: string; label: string } | null;
  schematic: readonly SchematicBox[];
}

/** One card per variant option (its label and schematic), or one card for a spec without a variant. */
export function pickerCards(spec: SectionSpec): PickerCard[] {
  const variant = spec.variant;
  if (!variant) return [{ type: spec.type, variant: null, schematic: [] }];
  return variant.options.map((option) => ({
    type: spec.type,
    variant: { name: variant.name, value: option.value, label: option.label },
    schematic: option.schematic,
  }));
}

/** A field met while walking a spec: its dotted path below the section (`items.q`) and how deep it sits. */
interface FieldVisit {
  field: FieldSpec;
  path: string;
  depth: number;
}

/** Every field and sub-field (of lists and objects), depth first, in spec order. */
export function walkFields(fields: readonly FieldSpec[], prefix = "", depth = 0): FieldVisit[] {
  return fields.flatMap((field) => {
    const path = prefix + field.name;
    const self: FieldVisit = { field, path, depth };
    return field.kind === "list" || field.kind === "object"
      ? [self, ...walkFields(field.fields, `${path}.`, depth + 1)]
      : [self];
  });
}

/** The props the canvas may edit in place: top-level, bilingual, single-line texts that do not opt out. */
export function inlineTextFields(spec: SectionSpec): string[] {
  return spec.fields
    .filter((field) => field.kind === "text" && field.localized && !field.multiline && field.inline !== false)
    .map((field) => field.name);
}

/** The image props a canvas pick can land on: top-level media names, and `list.sub` for a list's media sub-fields. */
export function mediaFields(spec: SectionSpec): string[] {
  return spec.fields.flatMap((field) => {
    if (field.kind === "media") return [field.name];
    if (field.kind !== "list") return [];
    return field.fields.filter((sub) => sub.kind === "media").map((sub) => `${field.name}.${sub.name}`);
  });
}

// --- values as the widgets read them ------------------------------------------------------------

/** A number prop as stored: a finite number, else `undefined` (nothing usable stored). */
export function storedNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** The whole number the site uses for a stored number prop: the spec's default when nothing usable is stored, else rounded and moved into `min`–`max`. */
export function resolveNumber(field: { min: number; max: number; default: number }, value: unknown): number {
  const stored = storedNumber(value);
  if (stored === undefined) return field.default;
  return Math.min(field.max, Math.max(field.min, Math.round(stored)));
}

/** A keyword prop as its radio group shows it: the stored option, else the spec's default. */
export function resolveChoice(field: { options: readonly ChoiceOption[]; default: string }, value: unknown): string {
  return resolveKeyword(
    value,
    field.options.map((option) => option.value),
    field.default,
  );
}

/** A `string[]` prop; anything else, or any non-string entry, is dropped. */
export function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

/** A choice list after ticking (`checked`) or unticking `value`: the chosen options, always in options order. */
export function toggleChoice(options: readonly ChoiceOption[], chosen: readonly string[], value: string, checked: boolean): string[] {
  const next = new Set(chosen);
  if (checked) next.add(value);
  else next.delete(value);
  return options.filter((option) => next.has(option.value)).map((option) => option.value);
}

/** A bag without `key` — what clearing an optional number writes (the renderer's default applies again). */
export function withoutKey(bag: Bag, key: string): Bag {
  return Object.fromEntries(Object.entries(bag).filter(([name]) => name !== key));
}

// --- list rows ------------------------------------------------------------------------------------

/** A list prop's rows: the stored array, or `[]` for anything that is not one. */
export function listRows(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** `rows` plus `row` at the end — unchanged (a copy) once `max` rows exist. */
export function listAdd<T>(rows: readonly T[], row: T, max?: number): T[] {
  return max !== undefined && rows.length >= max ? [...rows] : [...rows, row];
}

/** `rows` plus `added` at the end, cut at `max` rows. */
export function listAddMany<T>(rows: readonly T[], added: readonly T[], max?: number): T[] {
  const next = [...rows, ...added];
  return max === undefined ? next : next.slice(0, Math.max(max, rows.length));
}

/** How many more rows fit under `max`, or `undefined` for a list without one. */
export function listRoom(rows: readonly unknown[], max?: number): number | undefined {
  return max === undefined ? undefined : Math.max(0, max - rows.length);
}

/**
 * The multi-picker's choice after a tile for `path` is pressed: taken out when it is chosen, else added at the
 * end — unless `room` images are chosen already (the list holds no more), when the choice stays as it is.
 */
export function togglePick(chosen: readonly string[], path: string, room?: number): string[] {
  const fitting = pickFit(chosen, room);
  if (fitting.includes(path)) return fitting.filter((p) => p !== path);
  return room !== undefined && fitting.length >= room ? fitting : [...fitting, path];
}

/**
 * The part of the multi-picker's choice the list still holds: the first `room` images, in the order picked. The
 * list can fill up while the picker is open (a row added by hand, a redo), so the picker shows, counts and adds
 * only these — never «Προσθήκη 3 εικόνων» for one free row.
 */
export function pickFit(chosen: readonly string[], room?: number): string[] {
  return room === undefined ? [...chosen] : chosen.slice(0, room);
}

/** `rows` without the row at `index`. */
export function listRemove<T>(rows: readonly T[], index: number): T[] {
  return rows.filter((_, i) => i !== index);
}

/** `rows` with the row at `from` moved to `to` (`moveItem`: out of range ⇒ an unchanged copy). */
export function listMove<T>(rows: readonly T[], from: number, to: number): T[] {
  return moveItem(rows, from, to);
}

/**
 * Where the keyboard goes after the row at `from` moved to `to` (of `count` rows) by its ↑ or ↓ button: the same
 * button, while it is still enabled, else — the row reached that end — the row's title. The list always sets
 * focus itself after a move: a move down re-inserts the pressed row's DOM node, which the browser may blur.
 */
export function focusAfterMove(from: number, to: number, count: number): "up" | "down" | "title" {
  if (to < from) return to === 0 ? "title" : "up";
  return to >= count - 1 ? "title" : "down";
}

/** `rows` with the row at `index` replaced; its row key moves to the new object, so the row keeps its identity. */
export function listUpdate<T>(rows: readonly T[], index: number, row: T): T[] {
  carryListRowKey(rows[index], row);
  return rows.map((current, i) => (i === index ? row : current));
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** A row's identity: the same object-keyed registry as the page's sections (`section-keys.ts`). */
function rowKeyOf(row: unknown): string | null {
  return isObject(row) ? sectionKey(row) : null;
}

/** Hands `from`'s row key to `to` (an edited copy of the same row). */
export function carryListRowKey(from: unknown, to: unknown): void {
  if (isObject(from) && isObject(to)) carryKey(from, to);
}

/**
 * Stable React keys for a list's rows. A row object keeps its key while it is moved, while it is edited
 * (`listUpdate` carries the key to the edited copy) and through undo/redo (the old objects come back), so a
 * reorder moves the rows' DOM, and the focus in it, instead of re-rendering every row in place. Something
 * that is not an object falls back to its position; a repeated object gets its position appended.
 */
export function listRowKeys(rows: readonly unknown[]): string[] {
  const seen = new Set<string>();
  return rows.map((row, index) => {
    const base = rowKeyOf(row) ?? `at-${index}`;
    const key = seen.has(base) ? `${base}-${index}` : base;
    seen.add(key);
    return key;
  });
}

/** The Greek text of a bilingual (or plain) value, trimmed; `""` for anything else. */
function greekText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const el = asBag(value).el;
  return typeof el === "string" ? el.trim() : "";
}

/** The warning of a photo row without a description (DESIGN §4.7). */
export const PHOTO_WITHOUT_ALT = "Η φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης.";

/**
 * The rows of a list whose image has no text alternative — an image a screen-reader user cannot tell apart. The
 * text is the list's `imageText.field` (default `alt`). Only for a list with a media sub-field and that text
 * sub-field; a row without an image is not counted.
 */
export function missingAltRows(field: FieldSpec, rows: readonly unknown[]): number[] {
  if (field.kind !== "list") return [];
  const media = field.fields.find((sub) => sub.kind === "media");
  const textField = field.imageText?.field ?? "alt";
  if (!media || !field.fields.some((sub) => sub.name === textField)) return [];
  return rows.flatMap((row, index) => {
    const bag = asBag(row);
    const path = bag[media.name];
    return typeof path === "string" && path !== "" && greekText(bag[textField]) === "" ? [index] : [];
  });
}

/** What a row `missingAltRows` marks says: the list's own `imageText.warning`, else the photo sentence. */
export function missingAltWarning(field: Extract<FieldSpec, { kind: "list" }>): string {
  return ui(field.imageText?.warning ?? PHOTO_WITHOUT_ALT);
}

/**
 * The line over a photo list that has rows without a description (DESIGN §4.7), so the owner sees the count
 * before scrolling through the rows; `null` when every photo has one.
 */
export function missingAltSummary(count: number): string | null {
  if (count < 1) return null;
  if (count === 1) return ui("1 φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης.");
  return ui("{count} φωτογραφίες δεν έχουν περιγραφή για άτομα με προβλήματα όρασης.", { count });
}

/** `Ερώτηση` for `ερώτηση`: a row title starts with a capital. */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
