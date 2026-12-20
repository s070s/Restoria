import { FIELD_CONTROL, fieldAreaSelector, itemRowSelector, settingsFocusTarget } from "./settings-focus";

/**
 * Where a canvas pick lands inside a section's data form (plan 34, DESIGN §3.4 — `DataSourceForm`,
 * `src/app/admin/data-source-form.tsx`): a section such as `services` or `cv` draws data the site owns, so a
 * click on its n-th card has no field of the section to focus — it names a row of that data instead.
 *
 * DOM-free: `ItemScope` is the two methods used, so a node test drives it with stand-ins.
 */

/**
 * The `data-field-path` of the data form's root. A focus request for this field is «Επεξεργασία στοιχείων»:
 * it lands on the data form's first control (`sectionFocusTarget` below); a pick that names a row of the data
 * goes through `dataRowTarget`.
 */
export const DATA_SOURCE_FIELD = "$data";

/** What the resolver queries: a DOM `Element`, or a test's stand-in. */
export interface ItemScope {
  querySelector(selectors: string): ItemScope | null;
  querySelectorAll(selectors: string): ArrayLike<ItemScope>;
}

/** A row of the field kit's plain lists (`StringListField`, `LocalizedListField`), which number nothing. */
const PLAIN_LIST_ROW = ".list-row";

/**
 * The element to focus for list row `item` inside the data form `root`: the row that carries that index
 * (`itemRowSelector`; a row of `practice-forms.tsx`'s lists takes focus itself), else the input of the
 * `item`-th plain list row, else `null` (data that is no list, or a row that is not there).
 */
export function dataItemTarget<E extends ItemScope>(root: E, item: number): E | null {
  if (!Number.isInteger(item) || item < 0) return null;
  const marked = root.querySelector(itemRowSelector(item));
  if (marked) return marked as E;
  const plain = root.querySelectorAll(PLAIN_LIST_ROW)[item];
  return (plain?.querySelector(FIELD_CONTROL) ?? null) as E | null;
}

/**
 * The mark of the section's OWN part of its settings (`SectionSettings`, `src/app/admin/tab-pages.tsx`): its
 * note, its fields, a synced placement's «Άνοιγμα στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»» — everything but the data form, which
 * follows it and edits what every page shares.
 */
export const OWN_SETTINGS_ATTRIBUTE = "data-settings-own";

/**
 * The mark of the data form's heading, «Ρυθμίσεις ιστότοπου» (`DataSourceForm`). It takes the keyboard
 * (`tabIndex={-1}`) when a pick names a row the form does not have: the focus is then at the top of the shared
 * data, on no control of it.
 */
export const DATA_HEADING_ATTRIBUTE = "data-source-heading";

/**
 * Where a pick on row `item` of a section's outside data lands, inside that section's settings `fields`: the
 * row of the data form (`dataItemTarget`), else the form's heading (data that is no list — a review card names
 * a slide, and the rating has no rows — or a row that is not there); `null` when the settings hold no data form.
 * Never the form's first control: that is a field of the site's shared data nobody pointed at (the first
 * service's address identifier, the switch that withdraws the rating).
 */
export function dataRowTarget<E extends ItemScope>(fields: E, item: number): E | null {
  const form = fields.querySelector(fieldAreaSelector(DATA_SOURCE_FIELD));
  if (!form) return null;
  return (dataItemTarget(form, item) ?? form.querySelector(`[${DATA_HEADING_ATTRIBUTE}]`)) as E | null;
}

/**
 * The element of a section's settings `fields` that takes the keyboard for a focus request — a pick in the
 * preview, Enter on the selected outline row, an insert, «Επεξεργασία στοιχείων» — or `null` when nothing there
 * does (the caller then focuses the settings' heading). The one resolver of such a request:
 *
 * - a pick on an item of the site's own data (`dataItem`, `dataItemOf`): that row of the data form (`dataRowTarget`);
 * - «Επεξεργασία στοιχείων» (`DATA_SOURCE_FIELD`), the one request that asks for the data form itself: its first control;
 * - anything else: the field it names, else the first field — of the section's OWN part only
 *   (`OWN_SETTINGS_ATTRIBUTE`), else that part's first button («Άνοιγμα στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»» of a synced
 *   placement). A section with nothing of its own to focus (a note alone: `cal-booking`) answers `null`.
 *
 * So a request that names no field of the shared data never lands in it: the data form sits in the same
 * settings, and «the first control» of the whole area used to be one of its fields whenever the section's own
 * part had none.
 */
export function sectionFocusTarget<E extends ItemScope>(fields: E, request: { field?: string; item?: number }, dataItem?: number): E | null {
  if (dataItem !== undefined) return dataRowTarget(fields, dataItem);
  if (request.field === DATA_SOURCE_FIELD) {
    const form = fields.querySelector(fieldAreaSelector(DATA_SOURCE_FIELD));
    return form ? (settingsFocusTarget(form, {}) as E | null) : null;
  }
  const own = fields.querySelector(`[${OWN_SETTINGS_ATTRIBUTE}]`);
  return own ? (settingsFocusTarget(own, request) as E | null) : null;
}
