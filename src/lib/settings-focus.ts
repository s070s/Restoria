/**
 * Where keyboard focus lands in a section's settings when the editor asks for it (plan 34, DESIGN §3.5/§4.5):
 * a preview pick focuses the picked field — for an image in a list (`gallery.src` + item 2) that row's image
 * field — and an insert focuses the new section's first field.
 *
 * A field's own control comes first: a bilingual text puts its ΕΛ/EN switch before the input, and the first
 * focusable element in document order would be that switch, so typing would go nowhere. The caller passes the
 * settings' fields only (not the panel head, whose «Κλείσιμο» would deselect the section on Enter) and falls
 * back to the settings heading when nothing here takes focus (a section with no fields, or one still loading).
 *
 * DOM-free: `Queryable` is the one method used, so a node test drives it with stand-ins.
 */

/** What the resolver queries: a DOM `Element`, or a test's stand-in. */
export interface Queryable {
  querySelector(selectors: string): Queryable | null;
}

/**
 * An image field's visible button, which is where its keyboard goes (UXF-05): its path box sits in a closed disclosure,
 * where `focus()` does nothing. `MediaPathField` writes both marks (`field-kit.tsx`).
 */
export const FIELD_PRIMARY_ATTRIBUTE = "data-field-primary";
/** The mark of that path box: never a focus target (the field's button is). */
export const PATH_BOX_ATTRIBUTE = "data-path-box";

/** A field's own control — where typing goes (a rich text field's editable area included, plan 42; an image field's button). */
export const FIELD_CONTROL = `input:not([type=hidden]):not([${PATH_BOX_ATTRIBUTE}]), textarea, select, [contenteditable='true'], [${FIELD_PRIMARY_ATTRIBUTE}]`;

/** Anything else that takes the keyboard. */
export const FOCUSABLE = `${FIELD_CONTROL}, button, summary, [tabindex]:not([tabindex='-1'])`;

/**
 * The mark of a list row that carries its item index: the rows of `ObjectListField` (`field-kit-lists.tsx`) and
 * of the practice's lists (`practice-forms.tsx`). A pick in the preview names its item by this index. The one
 * spelling of the attribute: the widgets write it, the resolvers and the focus ring's rule select by it.
 */
export const ITEM_INDEX_ATTRIBUTE = "data-item-index";

/** The row of a list that carries item index `item`. */
export function itemRowSelector(item: number): string {
  return `[${ITEM_INDEX_ATTRIBUTE}="${item}"]`;
}

/** The wrapper `FieldsEditor` puts around the widget of field `name` (`data-field-path`, `spec-editor.tsx`). */
export function fieldAreaSelector(name: string): string {
  return `[data-field-path="${name.replace(/["\\]/g, "\\$&")}"]`;
}

/**
 * The element to focus inside `fields` for a request naming `field` (a spec field, or `list.sub` for a
 * sub-field of a list row) and `item` (the list row), or `null` when nothing there takes focus.
 */
export function settingsFocusTarget<E extends Queryable>(fields: E, request: { field?: string; item?: number }): E | null {
  let area: Queryable = fields;
  if (request.field) {
    const [top, ...rest] = request.field.split(".");
    area = fields.querySelector(fieldAreaSelector(top)) ?? fields;
    if (request.item !== undefined) area = area.querySelector(itemRowSelector(request.item)) ?? area;
    for (const name of rest) area = area.querySelector(fieldAreaSelector(name)) ?? area;
  }
  return (area.querySelector(FIELD_CONTROL) ?? area.querySelector(FOCUSABLE)) as E | null;
}

/**
 * Opens the closed disclosure (`details`) a focus target sits in, if any: `focus()` on an element inside a closed one
 * does nothing, so the keyboard would land nowhere («Άλλα κουμπιά» of the hero buttons). Call it before focusing.
 * Every closed one around it opens, not only the nearest: a service's «Για προχωρημένους» sits inside the service's
 * own collapsible row (UXF2-B4-H).
 */
export function openFoldsAround(target: { closest(selectors: string): unknown } | null): void {
  let fold = target?.closest("details") as Fold | null | undefined;
  while (fold) {
    if (!fold.open) fold.open = true;
    fold = fold.parentElement?.closest("details") as Fold | null | undefined;
  }
}

/** What `openFoldsAround` reads of a `details` element (a DOM node, or a test's stand-in). */
interface Fold {
  open: boolean;
  parentElement?: { closest(selectors: string): unknown } | null;
}

/** A `Queryable` that can also list every match. */
interface QueryableAll extends Queryable {
  querySelectorAll(selectors: string): ArrayLike<Queryable>;
}

/** The mark a field widget's frame carries: its label path (`identity.domain`, `practice.cv.education.url`). */
export const LABEL_PATH_ATTRIBUTE = "data-label-path";

/** The mark of an input that is named by the exact path a refused save reports (an hours time). */
export const SERVER_PATH_ATTRIBUTE = "data-server-path";

const quoted = (value: string) => value.replace(/["\\]/g, "\\$&");

/**
 * The input to focus for a field of the Ιστότοπος tab that the server named by its document path
 * (`contact.hours.6.ranges.0.open`, `practice.cv.education.2.url`, `identity.domain`), or `null`. An input
 * marked with that exact path comes first; else the frame of the widget with the same label path, once the list
 * positions are taken out of the path — the n-th such frame, n being the first position in the path; for a path
 * that names a whole part (`practice.cv`, a «Μετάβαση» of the leftover list), the first field inside it. The input
 * itself is returned, not its group, so the keyboard lands where typing goes (audit 38 SITE-10).
 */
export function siteFieldTarget<E extends QueryableAll>(root: E, serverPath: string): E | null {
  const exact = root.querySelector(`[${SERVER_PATH_ATTRIBUTE}="${quoted(serverPath)}"]`);
  if (exact) return exact as E;
  const parts = serverPath.split(".");
  const isPosition = (part: string) => /^\d+$/.test(part);
  const firstPosition = parts.find(isPosition);
  const position = firstPosition === undefined ? 0 : Number(firstPosition);
  const labelPath = parts.filter((part) => !isPosition(part)).join(".");
  // A bilingual field is labelled by its Greek leaf and shows both languages; some are labelled without the language
  // (`practice.registrationNo.el` is the frame `practice.registrationNo`), and some the other way round.
  const withoutLocale = labelPath.replace(/\.(el|en)$/, "");
  for (const candidate of [labelPath, labelPath.replace(/\.en$/, ".el"), withoutLocale, `${withoutLocale}.el`]) {
    const frame = root.querySelectorAll(`[${LABEL_PATH_ATTRIBUTE}="${quoted(candidate)}"]`)[position];
    const control = frame?.querySelector(FIELD_CONTROL) ?? frame?.querySelector(FOCUSABLE);
    if (control) return control as E;
  }
  // A whole part with no single field (`practice.cv`, `rating`, `identity.name`): its first field. Not for a path with
  // a list position, whose row is the one asked for and must not become another row's field.
  if (firstPosition !== undefined) return null;
  const inside = root.querySelector(`[${LABEL_PATH_ATTRIBUTE}^="${quoted(labelPath)}."]`);
  const control = inside?.querySelector(FIELD_CONTROL) ?? inside?.querySelector(FOCUSABLE);
  if (control) return control as E;
  // A field that is not drawn (the legal fields behind their switch) leads to the nearest widget that is: its parent's.
  const parentPath = parts.slice(0, -1).join(".");
  return parentPath.includes(".") ? siteFieldTarget(root, parentPath) : null;
}
