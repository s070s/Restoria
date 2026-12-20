/**
 * «Τι λείπει πριν τη δημοσίευση» (RS-UX-FIX-04, UX-021): the pre-publish checks (`publish/checks.ts`) shown as one list
 * the Owner can read at any time, with no publishing key saved — the checks read the site's files only. Each finding is
 * a sentence and its fields, each field with «Μετάβαση»; the findings that stop a publish come first.
 * Pure: the route builds the report (`publish/site-checks.ts` `siteMissing`), the dialog and the task bar's badge read it.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ui } from "@/lib/ui-text";
import type { CheckId } from "../publish/checks";
import type { FieldLink, PathPart } from "../publish/field-places";

/**
 * One finding of the pre-publish checks: what is wrong, the lines it lists (the files that are missing, the font; as
 * the refused publish lists them), and the fields it names (empty when it names none).
 */
export interface MissingFinding {
  readonly id: CheckId;
  readonly message: string;
  readonly items: readonly string[];
  readonly fields: readonly FieldLink[];
}

/** The list: `blocking` stop a real publish, `warnings` are shown above its plan and let it go ahead. */
export interface MissingReport {
  readonly blocking: readonly MissingFinding[];
  readonly warnings: readonly MissingFinding[];
  /** The site's list name now: it is read after every save, which can make it follow the site's name (RS-UX-FIX-02). */
  readonly displayName?: string;
  /** The whole parts of a site made from a client file that are still the example's and can be emptied at once (`clearableParts`). */
  readonly clearable?: readonly ClearablePart[];
  /** What the same checks say when the publish is a test one (UXF2-B5-A): `ready` when no finding would still stop it. */
  readonly test?: MissingTest;
}

/** The findings that stop even a test publish (the site's integrity, `test_indexable`); a test publish is `ready` without any. */
interface MissingTest {
  readonly ready: boolean;
  readonly blocking: readonly MissingFinding[];
}

export const MISSING_TITLE = "Τι λείπει πριν τη δημοσίευση";
/** The menu and Ctrl K entry: it opens the list. */
export const MISSING_LABEL = "Τι λείπει πριν τη δημοσίευση…";

/** The dotted path of a field: what tells two rows of the list apart, whatever their labels or checks say. */
export function pathKey(path: readonly PathPart[]): string {
  return path.join(".");
}

/** Why a field is listed (UXF2-B12-I): still the example's, empty though it is needed, or filled in a way that is not right. */
type MissingState = "example" | "empty" | "invalid";

/** The words after a row's label. */
export const MISSING_STATE_WORDS: Readonly<Record<MissingState, string>> = {
  example: "από το παράδειγμα",
  empty: "κενό",
  invalid: "δεν είναι σωστό",
};

/** The checks whose fields have a reason to show; a check not listed here gives its rows no word. */
const STATE_OF_CHECK: Partial<Record<CheckId, MissingState>> = {
  example_details: "example",
  example_leftovers: "example",
  sample_content: "example",
  placeholder_mobile: "example",
  placeholder_text: "example",
  provisioning_placeholder: "example",
  split_stock_background: "example",
  home_empty: "empty",
  seo_title: "empty",
  seo_description: "empty",
  footer_blurb_empty: "empty",
  contact_missing: "empty",
  not_found_empty: "empty",
  seo_title_long: "invalid",
  canonical_host_mismatch: "invalid",
  content_invalid: "invalid",
};

/** One field of the list: its words, where it is, why it is listed, and the title of the page it is on (none for a field that is not on a page). */
export interface MissingRow {
  readonly label: string;
  readonly path: readonly PathPart[];
  readonly page?: string;
  readonly state?: MissingState;
}

/**
 * The fields the findings name, each once in the order they come: two checks naming the same field («Κινητό» is named by
 * the example's details and by the placeholder mobile) are one row, under the first check's label. A field that holds
 * other listed fields (the address and its street) gives way to them: the specific rows are the ones to fill in.
 */
export function missingRows(findings: readonly MissingFinding[]): MissingRow[] {
  const byKey = new Map<string, MissingRow>();
  for (const finding of findings) {
    const state = STATE_OF_CHECK[finding.id];
    for (const field of finding.fields) {
      if (byKey.has(pathKey(field.path))) continue;
      byKey.set(pathKey(field.path), { label: field.label, path: field.path, ...(field.page === undefined ? {} : { page: field.page }), ...(state === undefined ? {} : { state }) });
    }
  }
  const keys = [...byKey.keys()];
  // By path parts: «contact.phone» does not hold «contact.phone2».
  return [...byKey.values()].filter((row) => !keys.some((other) => other.startsWith(`${pathKey(row.path)}.`)));
}

/** The findings that name no field (a missing file, a placeholder in a settings file): each is one row of the count. */
export function findingsWithoutFields(findings: readonly MissingFinding[]): MissingFinding[] {
  return findings.filter((finding) => finding.fields.length === 0);
}

/** The fields that stop a publish: the number the task bar's badge shows (the warnings are in the list, not counted). */
export function missingCount(report: MissingReport): number {
  return missingRows(report.blocking).length + findingsWithoutFields(report.blocking).length;
}

/** Whether what stops a publish still includes the example's texts or pictures (the editor's first-open line says so, V3-7). */
export function hasExampleRows(report: MissingReport): boolean {
  return report.blocking.some((finding) => STATE_OF_CHECK[finding.id] === "example");
}

/** The rows of the list that have a field to open, in the order the dialog shows them (the docked bar's «Επόμενο»). */
export function blockingRows(report: MissingReport): MissingRow[] {
  return groupMissingRows(missingRows(report.blocking)).flatMap((group) => group.rows);
}

/** A test publish of a site open to Google (`checks.ts`): no row of the list above, the next step has its own sentence for it. */
export const TEST_INDEXABLE_ID = "test_indexable";

/** The findings of the list that stop even a test publish: the site being open to Google is left out (review R7). */
function testBlockingFindings(report: MissingReport): MissingFinding[] {
  return (report.test?.blocking ?? []).filter((finding) => finding.id !== TEST_INDEXABLE_ID);
}

/** The rows that stop even a test publish, in the order the list shows them (empty when the report has no test run). */
export function testBlockingRows(report: MissingReport): MissingRow[] {
  return groupMissingRows(missingRows(testBlockingFindings(report))).flatMap((group) => group.rows);
}

/** How many fields (and field-less findings) of the list stop even a test publish. */
export function testBlockingCount(report: MissingReport): number {
  const blocking = testBlockingFindings(report);
  return missingRows(blocking).length + findingsWithoutFields(blocking).length;
}

/** What the list offers after its rows (UXF2-B5-A): nothing, the settings, a test publish, or the rows that stop even that. */
type NextStepKind = "none" | "settings" | "test" | "fixFirst";

/**
 * The next step of «Τι λείπει» (B5-01). While nothing blocks, the plain «Δημοσίευση» is the next step. Every publish, a
 * test one too, needs the settings first. Then a test publish when no row would still stop it, else those rows.
 * A report without the test run (an older server) offers nothing it cannot back.
 */
export function missingNextStep(report: MissingReport, settingsSaved: boolean): NextStepKind {
  if (missingCount(report) === 0 || report.test === undefined) return "none";
  if (!settingsSaved) return "settings";
  return report.test.ready ? "test" : "fixFirst";
}

/** Whether the «Ρυθμίσεις δημοσίευσης…» step is the next one and so goes above the list (AUD-01-j-001). */
export function settingsStepFirst(report: MissingReport, settingsSaved: boolean | null): boolean {
  return settingsSaved === false && missingNextStep(report, false) === "settings";
}

/** The row after the one at `currentKey`(the first one when none is current or it is the last), `null` when there is none. */
export function nextMissingRow(rows: readonly MissingRow[], currentKey: string | null): MissingRow | null {
  if (rows.length === 0) return null;
  const index = rows.findIndex((row) => pathKey(row.path) === currentKey);
  return rows[(index + 1) % rows.length] ?? null;
}

// ---------------------------------------------------------------------------------------------------------
// Grouped by where the Owner edits

const OFFICE_GROUP = "Στοιχεία ιατρείου";
const CONTACT_GROUP = "Επικοινωνία";
const OTHER_GROUP = "Άλλες ρυθμίσεις";
/** The parts of the document the Owner edits in «Ρυθμίσεις ιστότοπου» as the office's details, and those as the contact's. */
const OFFICE_PARTS: readonly PathPart[] = ["practice", "identity", "rating", "announcement"];
const CONTACT_PARTS: readonly PathPart[] = ["contact", "presence"];
/** The separator of a field's place, «Αρχική → 1. Κεντρική εικόνα → Τίτλος»: the page comes first (`publish/field-places.ts` writes it). */
export const PLACE_SEPARATOR = " → ";

/** A group of rows that are edited in one place. `key` tells groups apart (two pages may have one title). */
export interface MissingGroup {
  readonly key: string;
  readonly heading: string;
  readonly rows: readonly MissingRow[];
}

/** Where a row is edited: its group, and the group's place in the list (the office, the contact, the pages in order, the rest). */
interface RowPlace {
  readonly key: string;
  readonly heading: string;
  readonly order: number;
}

const OFFICE_ORDER = 0;
const CONTACT_ORDER = 1;
/** The pages follow the contact: `PAGES_ORDER + page index`; the rest comes after every page. */
const PAGES_ORDER = 2;
const OTHER_ORDER = Number.MAX_SAFE_INTEGER;

function placeOfRow(row: MissingRow): RowPlace {
  const head = row.path[0] ?? "";
  if (OFFICE_PARTS.includes(head)) return { key: "office", heading: ui(OFFICE_GROUP), order: OFFICE_ORDER };
  if (CONTACT_PARTS.includes(head)) return { key: "contact", heading: ui(CONTACT_GROUP), order: CONTACT_ORDER };
  const pageIndex = row.path[1];
  // A page is its position in the document, not its title or the words of a label: a row with no known page is not a page's.
  if (head === "pages" && typeof pageIndex === "number" && row.page !== undefined) {
    return { key: `page-${pageIndex}`, heading: ui("Σελίδα: {page}", { page: row.page }), order: PAGES_ORDER + pageIndex };
  }
  return { key: "other", heading: ui(OTHER_GROUP), order: OTHER_ORDER };
}

/**
 * Where each named part first appears, keyed by its path up to that part: names under the same parent keep the order
 * the checks gave. Keyed by the whole prefix so that the order is one tree (a consistent sort, review F3).
 */
function nameRanks(rows: readonly MissingRow[]): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const row of rows) {
    row.path.forEach((part, index) => {
      const key = pathKey(row.path.slice(0, index + 1));
      if (typeof part === "string" && !ranks.has(key)) ranks.set(key, ranks.size);
    });
  }
  return ranks;
}

/** Two parts under the same parent: numbers (the page, the section) by value and before names, names by first appearance. */
function comparePart(first: PathPart, second: PathPart, prefix: readonly PathPart[], ranks: Map<string, number>): number {
  if (typeof first === "number" && typeof second === "number") return first - second;
  if (typeof first === "number") return -1;
  if (typeof second === "number") return 1;
  return (ranks.get(pathKey([...prefix, first])) ?? 0) - (ranks.get(pathKey([...prefix, second])) ?? 0);
}

/** Orders two rows by where their fields are in the editor: at the first part where the paths differ; a parent before its fields. */
function compareByEditorOrder(first: MissingRow, second: MissingRow, ranks: Map<string, number>): number {
  const length = Math.min(first.path.length, second.path.length);
  for (let index = 0; index < length; index++) {
    const firstPart = first.path[index]!;
    const secondPart = second.path[index]!;
    if (firstPart === secondPart) continue;
    return comparePart(firstPart, secondPart, first.path.slice(0, index), ranks);
  }
  return first.path.length - second.path.length;
}

function inEditorOrder(rows: readonly MissingRow[]): MissingRow[] {
  const ranks = nameRanks(rows);
  return [...rows].sort((first, second) => compareByEditorOrder(first, second, ranks));
}

/** The rows by the place they are edited — the office's details, the contact, then each page in document order, then the rest. */
export function groupMissingRows(rows: readonly MissingRow[]): MissingGroup[] {
  const byKey = new Map<string, { place: RowPlace; rows: MissingRow[] }>();
  for (const row of rows) {
    const place = placeOfRow(row);
    const group = byKey.get(place.key) ?? { place, rows: [] };
    group.rows.push(row);
    byKey.set(place.key, group);
  }
  return [...byKey.values()]
    .sort((first, second) => first.place.order - second.place.order)
    .map(({ place, rows: groupRows }) => ({ key: place.key, heading: place.heading, rows: inEditorOrder(groupRows) }));
}

// ---------------------------------------------------------------------------------------------------------
// The example's leftovers, emptied at once

/**
 * A whole part of the document that is still the example's (the CV, the credentials, the insurance funds, the listing
 * links) and the value that empties it. `example` is what the part held when the list was read: `applyExampleClear`
 * empties it only while the document still holds exactly that, so a part the Owner changed is never touched.
 */
export interface ClearablePart {
  readonly label: string;
  readonly path: readonly PathPart[];
  readonly example: unknown;
  readonly empty: unknown;
}

/** Whether two parts of a document are the same JSON, whatever the order of their keys. */
function sameJson(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (Array.isArray(first)) return Array.isArray(second) && first.length === second.length && first.every((item, index) => sameJson(item, second[index]));
  if (typeof first !== "object" || first === null || typeof second !== "object" || second === null || Array.isArray(second)) return false;
  const firstKeys = Object.keys(first);
  const secondKeys = Object.keys(second);
  if (firstKeys.length !== secondKeys.length) return false;
  return firstKeys.every((key) => key in second && sameJson((first as Record<string, unknown>)[key], (second as Record<string, unknown>)[key]));
}

function valueAt(doc: unknown, path: readonly PathPart[]): unknown {
  let value: unknown = doc;
  for (const part of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

/** `doc` with `value` at `path`, every container on the way copied: the old document stays as it was (undo needs it). */
function withValueAt(doc: unknown, path: readonly PathPart[], value: unknown): unknown {
  const [head, ...rest] = path;
  if (head === undefined) return value;
  const child = valueAt(doc, [head]);
  if (Array.isArray(doc)) return doc.map((item, index) => (index === head ? withValueAt(item, rest, value) : item));
  return { ...(doc as Record<string, unknown>), [head]: withValueAt(child, rest, value) };
}

/**
 * The document with each part of `parts` emptied that still holds the example's value, and the parts that were. One new
 * document, built without touching the old one: the editor takes it as one step, which «Αναίρεση» takes back whole.
 */
export function applyExampleClear(doc: unknown, parts: readonly ClearablePart[]): { doc: unknown; cleared: ClearablePart[] } {
  const cleared: ClearablePart[] = [];
  let next = doc;
  for (const part of parts) {
    if (!sameJson(valueAt(doc, part.path), part.example)) continue;
    next = withValueAt(next, part.path, part.empty);
    cleared.push(part);
  }
  return { doc: cleared.length > 0 ? next : doc, cleared };
}

/** What the dialog and the docked bar may ask of the editor they sit in (the dashboard has none: it keeps its links). */
export interface MissingEditor {
  /** Opens the field in the editor, without a page load. */
  goTo(path: readonly PathPart[]): void;
  /** Empties the parts as one undoable step and saves it; the number that were still the example's. */
  clear(parts: readonly ClearablePart[]): Promise<number>;
  /** Takes the last step back and saves it (the emptying's «Αναίρεση»). */
  undo(): Promise<void>;
  /** Saves, then opens the publish plan (UXF2-B5-A): with «Δοκιμαστική δημοσίευση» ticked when `test`. */
  publish(test: boolean): Promise<void>;
  /**
   * Why a publish from here may not start now, as the ▾ menu says it: a read-only folder, a hidden site, a problem of the
   * document that holds publishing back (THEME-14); `null` when it may (UXF2-B5-A review R1).
   */
  publishHold(): string | null;
}

/** The badge's accessible name, e.g. «Τι λείπει πριν τη δημοσίευση: 12». */
export function missingBadgeLabel(count: number): string {
  return ui("Τι λείπει πριν τη δημοσίευση: {count}", { count });
}
