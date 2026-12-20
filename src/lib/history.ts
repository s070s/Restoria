/**
 * Pure types + copy for the editor's version list (plan 15 task 18 / §3.9) — the contract a local site's
 * `<base>/api/history` serves and `src/app/admin/history-panel.tsx` renders, kept here so the control plane and
 * the browser bundle share one definition, and so the copy is unit-testable under `src/lib/*.test.ts`.
 */
import type { Content } from "./schema";
import { fieldLabelForPath } from "./field-labels";
import { pageLabel } from "./page-labels";
import { sectionTypeLabel } from "./section-types";
import { formatOperatorDateTime } from "./site-time";
import { ui } from "./ui-text";

/** One saved version of the site. */
export interface HistoryEntry {
  /** The version's id (`?sha=` fetches it). */
  sha: string;
  /** ISO timestamp of the version. */
  date: string;
  /** The version's summary line only. */
  message: string;
  author: string | null;
  /** What differs from the version before this one (UXF-17); absent for the first version and when nothing differs. */
  changed?: ChangeSummary;
}

export interface HistoryFailure {
  error: string;
  message?: string;
}

export type HistoryListResponse = { ok: true; commits: HistoryEntry[] } | HistoryFailure;
export type HistoryVersionResponse = { ok: true; sha: string; content: Content } | HistoryFailure;

/** Date+time for the list: the one operator style (`formatOperatorDateTime`, Athens time); an unparseable value
 *  renders as-is rather than "Invalid Date". */
export function formatHistoryDate(iso: string): string {
  return formatOperatorDateTime(iso);
}

/** The bar while a version from the history is looked at (UXF-17): which one, and that autosave waits on purpose. */
export function previewBarText(iso: string): string {
  return ui("Προβολή έκδοσης της {date}. Η αυτόματη αποθήκευση είναι σε παύση.", { date: formatHistoryDate(iso) });
}

/** The notice after a version was brought back and saved (UXF-17). */
export function restoredNoticeText(iso: string): string {
  return ui("Επανήλθε η έκδοση της {date}.", { date: formatHistoryDate(iso) });
}

/** A version's change summary: which of the site's groups differ from the version before it, and how many fields. */
export interface ChangeSummary {
  /** Top-level keys of the document (`practice`, `theme`, …), in the Owner's card order. */
  groups: string[];
  fields: number;
  /** The names (no list positions) down to the first changed value, e.g. `["contact", "phone"]` (V3-8); absent from older summaries. */
  firstPath?: string[];
  /** For a first change inside `pages`: the page it is in, as much of it as its name needs (`pageLabel`). */
  firstPage?: { slug: string; label?: string };
  /** For a first change inside a page's section: the section's type (`«Κεντρική εικόνα»`). */
  firstSectionType?: string;
}

/**
 * The groups of the document as the Owner knows them (the cards of «Ρυθμίσεις ιστότοπου» and the page list), in the
 * order a summary names them. A key not listed here belongs to «Για προχωρημένους».
 */
const CHANGE_GROUP_LABELS: Readonly<Record<string, string>> = {
  pages: "Σελίδες",
  practice: "Ιατρείο",
  contact: "Επικοινωνία & ωράριο",
  identity: "Ταυτότητα",
  presence: "Διαδίκτυο",
  rating: "Βαθμολογία",
  theme: "Στυλ",
  blocks: "Κοινές ενότητες",
  forms: "Φόρμες",
  site: "Κεφαλίδα & υποσέλιδο",
  announcement: "Ανακοίνωση",
};
const ADVANCED_GROUP_LABEL = "Για προχωρημένους";
const CHANGE_GROUP_ORDER = Object.keys(CHANGE_GROUP_LABELS);
/** A summary names this many groups; the rest is «και N ακόμη». */
const CHANGE_GROUPS_SHOWN = 3;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The key a list item is known by (a page's `slug`, a block's `id`), or `null` for an item that has none. */
function itemKey(item: unknown): string | null {
  if (!isPlainObject(item)) return null;
  const key = item.slug ?? item.id;
  return typeof key === "string" && key !== "" ? key : null;
}

/** Whether every item of both lists has a key and no key repeats within a list (so items can be matched by it). */
function listsHaveKeys(before: unknown[], after: unknown[]): boolean {
  return [before, after].every((list) => {
    const keys = list.map(itemKey);
    return keys.every((key) => key !== null) && new Set(keys).size === keys.length;
  });
}

/** List items matched by their key: an item present on one side only counts for one, a matched pair is compared inside. */
function countChangedKeyedItems(before: unknown[], after: unknown[]): number {
  const afterByKey = new Map(after.map((item) => [itemKey(item), item]));
  const beforeKeys = new Set(before.map(itemKey));
  const removed = before.filter((item) => !afterByKey.has(itemKey(item))).length;
  const added = after.filter((item) => !beforeKeys.has(itemKey(item))).length;
  const edited = before.reduce<number>((sum, item) => (afterByKey.has(itemKey(item)) ? sum + countChangedFields(item, afterByKey.get(itemKey(item))) : sum), 0);
  return removed + added + edited;
}

/** How many leaf values differ between `before` and `after` (an added or removed list item counts for one). */
function countChangedFields(before: unknown, after: unknown): number {
  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    return [...keys].reduce((sum, key) => sum + countChangedFields(before[key], after[key]), 0);
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    // Items with a slug or id are matched by it: removing the first page is one change, not a shift of every page after it.
    if (listsHaveKeys(before, after)) return countChangedKeyedItems(before, after);
    const length = Math.max(before.length, after.length);
    return Array.from({ length }, (_, index) => countChangedFields(before[index], after[index])).reduce((sum, count) => sum + count, 0);
  }
  return JSON.stringify(before) === JSON.stringify(after) ? 0 : 1;
}

/** The names down to the first changed value of `before` → `after` (call it only when `countChangedFields` is above 0). */
function firstChangedPath(before: unknown, after: unknown): string[] {
  if (isPlainObject(before) && isPlainObject(after)) {
    const key = [...new Set([...Object.keys(before), ...Object.keys(after)])].find((name) => countChangedFields(before[name], after[name]) > 0);
    return key === undefined ? [] : [key, ...firstChangedPath(before[key], after[key])];
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    // A list item added or removed ends the path at the list; a changed item is followed inside. Keyed lists are matched by key.
    const keyed = listsHaveKeys(before, after);
    const beforeByKey = new Map(before.map((item) => [itemKey(item), item]));
    const length = Math.max(before.length, after.length);
    for (let index = 0; index < length; index++) {
      const match = keyed ? beforeByKey.get(itemKey(after[index])) : before[index];
      if (keyed && index < after.length && match === undefined) return [];
      if (index < after.length && countChangedFields(match, after[index]) > 0) return firstChangedPath(match, after[index]);
    }
  }
  return [];
}

/** The first section of `afterPage` that differs from `beforePage`'s, as its type; `undefined` when none, or it is a shared block. */
function firstChangedSectionType(beforePage: unknown, afterPage: unknown): string | undefined {
  if (!isPlainObject(beforePage) || !isPlainObject(afterPage)) return undefined;
  const beforeSections = Array.isArray(beforePage.sections) ? beforePage.sections : [];
  const afterSections = Array.isArray(afterPage.sections) ? afterPage.sections : [];
  const length = Math.max(beforeSections.length, afterSections.length);
  for (let index = 0; index < length; index++) {
    if (countChangedFields(beforeSections[index], afterSections[index]) === 0) continue;
    // Sections have no key: one removed from the middle leaves the next one at its place, so the removed one is named.
    const removedHere = afterSections.length < beforeSections.length && countChangedFields(beforeSections[index + 1], afterSections[index]) === 0;
    const section = isPlainObject(afterSections[index]) && !removedHere ? afterSections[index] : beforeSections[index];
    return isPlainObject(section) && typeof section.type === "string" ? section.type : undefined;
  }
  return undefined;
}

/** What names a page in the rows: its slug and its own name, if it has one (`pageLabel`). */
function pageNaming(page: unknown): { slug: string; label?: string } | null {
  if (!isPlainObject(page) || typeof page.slug !== "string") return null;
  const nav = isPlainObject(page.nav) ? page.nav : null;
  const label = isPlainObject(nav?.label) && typeof nav.label.el === "string" ? nav.label.el : undefined;
  return label ? { slug: page.slug, label } : { slug: page.slug };
}

/** The page of the first change inside `pages` (and the section in it), or `null` when pages cannot be matched by slug. */
function firstChangedPage(before: unknown, after: unknown): Pick<ChangeSummary, "firstPage" | "firstSectionType"> | null {
  if (!isPlainObject(before) || !isPlainObject(after) || !Array.isArray(before.pages) || !Array.isArray(after.pages)) return null;
  if (!listsHaveKeys(before.pages, after.pages)) return null;
  const beforeByKey = new Map(before.pages.map((page) => [itemKey(page), page]));
  const afterKeys = new Set(after.pages.map(itemKey));
  const changedPage = after.pages.find((page) => !beforeByKey.has(itemKey(page)) || countChangedFields(beforeByKey.get(itemKey(page)), page) > 0);
  const page = changedPage ?? before.pages.find((removed) => !afterKeys.has(itemKey(removed)));
  const firstPage = pageNaming(page);
  if (!firstPage) return null;
  const firstSectionType = firstChangedSectionType(beforeByKey.get(itemKey(page)), page);
  return firstSectionType === undefined ? { firstPage } : { firstPage, firstSectionType };
}

/**
 * What differs between two versions of the document, by group, for the history rows. `null` when they are the same
 * or either is not a document. Plain JSON in, so the control plane can run it on the snapshot files as they are.
 */
export function summarizeChange(before: unknown, after: unknown): ChangeSummary | null {
  if (!isPlainObject(before) || !isPlainObject(after)) return null;
  const touched = new Set<string>();
  const changedKeys: string[] = [];
  let fields = 0;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const count = countChangedFields(before[key], after[key]);
    if (count === 0) continue;
    fields += count;
    changedKeys.push(key);
    touched.add(key in CHANGE_GROUP_LABELS ? key : "advanced");
  }
  if (fields === 0) return null;
  const groups = [...CHANGE_GROUP_ORDER.filter((key) => touched.has(key)), ...(touched.has("advanced") ? ["advanced"] : [])];
  // The first change is the first group of the sentence (the Owner's card order), the first other key when only those changed.
  const firstKey = CHANGE_GROUP_ORDER.find((key) => changedKeys.includes(key)) ?? changedKeys[0];
  const firstPath = [firstKey, ...firstChangedPath(before[firstKey], after[firstKey])];
  return { groups, fields, firstPath, ...(firstKey === "pages" ? firstChangedPage(before, after) : null) };
}

/** Where the first change is, in the Owner's words: «Αρχική › Κεντρική εικόνα», «Τηλέφωνο»; `null` for a summary with no path. */
function changePlace(summary: ChangeSummary): string | null {
  const { firstPath, firstPage, firstSectionType } = summary;
  if (!firstPath || firstPath.length === 0) return null;
  if (firstPath[0] === "pages" && firstPage) {
    const page = pageLabel({ slug: firstPage.slug, nav: firstPage.label ? { label: { el: firstPage.label } } : null });
    return firstSectionType ? `${page} › ${sectionTypeLabel(firstSectionType)}` : page;
  }
  const fieldLabel = fieldLabelForPath(firstPath);
  if (fieldLabel) return fieldLabel;
  return ui(CHANGE_GROUP_LABELS[firstPath[0]] ?? ADVANCED_GROUP_LABEL); // ui-text-keep
}

/**
 * «Αλλαγή: Αρχική › Κεντρική εικόνα και 2 ακόμη» — the first change by place, then how many more. A summary without
 * a place (from an older server) says «Αλλαγή: Ιατρείο, 3 πεδία»: one group names its field count; several name the groups only.
 */
export function changeSentence(summary: ChangeSummary): string {
  const place = changePlace(summary);
  if (place !== null) {
    const more = summary.fields - 1;
    return more > 0 ? ui("Αλλαγή: {place} και {count} ακόμη", { place, count: more }) : ui("Αλλαγή: {place}", { place });
  }
  const names = summary.groups.map((key) => ui(CHANGE_GROUP_LABELS[key] ?? ADVANCED_GROUP_LABEL)); // ui-text-keep
  if (names.length === 1) {
    const fields = summary.fields === 1 ? ui("1 πεδίο") : ui("{count} πεδία", { count: summary.fields });
    return ui("Αλλαγή: {groups}, {fields}", { groups: names[0], fields });
  }
  if (names.length <= CHANGE_GROUPS_SHOWN) return ui("Αλλαγή: {groups}", { groups: names.join(", ") });
  const more = names.length - CHANGE_GROUPS_SHOWN;
  return ui("Αλλαγή: {groups} και {count} ακόμη", { groups: names.slice(0, CHANGE_GROUPS_SHOWN).join(", "), count: more });
}

/** A commit stamped this far *ahead* of the browser's clock is still "just
 *  now" — GitHub's clock and the operator's machine rarely agree to the second. */
const CLOCK_SKEW_SECONDS = 5 * 60;

/** Past this many days the absolute date alone reads better than "πριν 87
 *  ημέρες", so the relative form stops. */
const RELATIVE_DATE_MAX_DAYS = 30;

/**
 * The phrases for «ago», each one whole text, because the word order differs in English. One wording, «πριν από»,
 * everywhere (UXF2-B8-D B8-21: the restore list, the dashboard's last save, the publish and backup lines).
 */
const ELAPSED_PHRASES: Record<"minutes" | "hours" | "days", (count: number) => string> = {
  minutes: (count) => (count === 1 ? ui("πριν από 1 λεπτό") : ui("πριν από {count} λεπτά", { count })),
  hours: (count) => (count === 1 ? ui("πριν από 1 ώρα") : ui("πριν από {count} ώρες", { count })),
  days: (count) => (count === 1 ? ui("πριν από 1 ημέρα") : ui("πριν από {count} ημέρες", { count })),
};

/**
 * «πριν από N λεπτά / ώρες / ημέρες» for `minutes` (at least 1). The one place the Greek units and their plurals
 * live.
 */
export function elapsedPhrase(minutes: number): string {
  if (minutes < 60) return ELAPSED_PHRASES.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return ELAPSED_PHRASES.hours(hours);
  return ELAPSED_PHRASES.days(Math.floor(hours / 24));
}

/**
 * How long ago `iso` was, in Greek — «μόλις τώρα» under a minute, then «πριν από N
 * λεπτά / ώρες / ημέρες» — for the restore list, shown *next to*
 * `formatHistoryDate` so "which one is this morning's" is answerable at a
 * glance. `now` is passed in rather than read here: the function stays pure
 * (unit-testable) and the caller decides which instant "now" is.
 *
 * Returns `""` when there is nothing useful to add — an unparseable value, a
 * date further ahead than clock skew explains, or one older than
 * `RELATIVE_DATE_MAX_DAYS` — and the caller then shows the absolute date alone.
 */
export function relativeHistoryDate(iso: string, now: number): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const seconds = Math.floor((now - time) / 1000);
  if (seconds < -CLOCK_SKEW_SECONDS) return "";
  if (seconds < 60) return ui("μόλις τώρα");
  const minutes = Math.floor(seconds / 60);
  if (Math.floor(minutes / (60 * 24)) > RELATIVE_DATE_MAX_DAYS) return "";
  return elapsedPhrase(minutes);
}

/** User-facing (Greek) message for a failed history request the general request wording does not cover. */
export function describeHistoryFailure(error: string | undefined, rawMessage: string): string {
  if (error === "incompatible_version") {
    return ui(
      "Αυτή η έκδοση δεν είναι συμβατή με την τρέχουσα δομή περιεχομένου του ιστότοπου και δεν μπορεί να επαναφερθεί αυτόματα. Το τρέχον πρόχειρο δεν άλλαξε.",
    );
  }
  return ui("Η φόρτωση του ιστορικού απέτυχε ({message}).", { message: rawMessage });
}
