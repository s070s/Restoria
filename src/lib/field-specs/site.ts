import { announcementTone, DEFAULT_ANNOUNCEMENT_TONE } from "../announcement";
import { BRAND_ICON_MODES } from "../brand-colors";
import { asLocalized, localizedOrNull } from "../editor-values";
import type { FieldSpec } from "../field-spec";
import { asBag, carryListRowKey, fieldsForVertical, listRows, stringList } from "../field-spec-helpers";
import { resolveFooterLayout } from "../footer-layout";
import { NEWSLETTER_PAGES } from "../footer-newsletter-pages";
import { resolveKeyword } from "../keyword";
import { DEFAULT_NAME_BESIDE_LOGO, NAME_BESIDE_LOGO_SETTINGS } from "../header-fit";
import { DEFAULT_MOBILE_MENU, MOBILE_LAYOUTS, MOBILE_MENUS } from "../mobile-layout";
import { headerCta } from "../nav";
import { menuLineAfterGroupChange } from "../page-ops";
import { redirectCollisions, redirectLimitWarnings, redirectPath, redirectPatternProblem, redirectTargetRefused, type RedirectSource } from "../redirect-check";
import { platformVerticals, PRESENCE_PLATFORMS } from "../presence-platforms";
import type { Content } from "../schema";
import type { MobileBarItemKind } from "../site-actions";
import { ui } from "../ui-text";

/**
 * The field specs of the site-wide settings the Ιστότοπος tab draws with `FieldsEditor` (plan 34, DESIGN §2.3,
 * §4.1): header, footer, announcement, mobile action bar, presence links, the 404 page, the note under every
 * service page — and the redirects list. Data only, like the section specs, with two differences:
 *
 * - **No `label` here.** Every path is a schema leaf, so its Greek label already lives in `editor-labels.el.ts`
 *   (`lint:editor-labels` enforces it): `<pathPrefix>.<name>` is the label path, and a bilingual field is
 *   labelled by its `.el` leaf. The two lists (`site.header.groups`, `redirects`) are labelled there as well.
 * - **The schema is typed**, unlike a section's props, so each spec reads the bag its fields edit out of the
 *   document (`read`) and writes an edited bag back in the shape the schema accepts (`write`): an emptied
 *   optional value becomes `null`, a nullable object (`site.header.cta`, `site.footer.newsletter`,
 *   `announcement`) exists only once something is set in it, and a key plan 34 added as optional
 *   (`announcement.tone`, `announcement.showFrom`, `site.mobileBar`, plan 36's `site.serviceNote`) is written only when it says something —
 *   an untouched document saves byte for byte as before. A field named `a.b` edits the nested value `a.b` of
 *   such an object, so no container needs a label of its own.
 *
 * Pure and zod-free (type imports of the schema only): safe in the editor bundle, pinned by `node:test`.
 */

type Bag = Record<string, unknown>;
type Vertical = Content["vertical"];
type Header = Content["site"]["header"];
type Footer = Content["site"]["footer"];
type NavGroup = Header["groups"][number];
type Page = Content["pages"][number];
type Presence = Content["presence"];
type Announcement = NonNullable<Content["announcement"]>;
type Redirect = Content["redirects"][number];

export type SiteSpecId = "header" | "footer" | "announcement" | "mobileBar" | "presence" | "links" | "notFound" | "serviceNote" | "easyUse";

export interface SiteFieldSpec {
  id: SiteSpecId;
  /** `<pathPrefix>.<field.name>` is a field's label path in `editor-labels.el.ts`. */
  pathPrefix: string;
  fields: readonly FieldSpec[];
  /** The part of the document the fields edit: the same object until it changes, so a form can be memo'd on it. */
  select(content: Content): unknown;
  /** The bag the fields read, from what `select` returned. */
  read(slice: unknown): Bag;
  /** The document with the edited bag written back, in the shape the schema accepts. */
  write(content: Content, bag: Bag): Content;
  /** The fields drawn for this document, when that is not all of them. */
  fieldsFor?(slice: unknown, vertical: Vertical): readonly FieldSpec[];
  /**
   * What the group says under its fields about values that will not do what they seem to (audit 38 SITE-08, 11,
   * 12, 13): non-blocking lines, never a refusal of the save. `today` is `YYYY-MM-DD`. `content` is the whole
   * document, for a line that depends on a value outside the slice (the header button follows the DoctorAnytime link).
   */
  warnings?(slice: unknown, today: string, content?: Content): string[];
}

/** Declares one spec with its slice typed, then forgets the type: the map below holds specs of different slices. */
function siteSpec<S>(spec: Omit<SiteFieldSpec, "select" | "read" | "fieldsFor" | "warnings"> & {
  select(content: Content): S;
  read(slice: S): Bag;
  fieldsFor?(slice: S, vertical: Vertical): readonly FieldSpec[];
  warnings?(slice: S, today: string, content?: Content): string[];
}): SiteFieldSpec {
  return spec as unknown as SiteFieldSpec;
}

const EMPTY_LOCALIZED = { el: "", en: "" };

const text = (value: unknown): string => (typeof value === "string" ? value : "");
/** An optional single-line value as stored: the text, or `null` once it is empty. */
const textOrNull = (value: unknown): string | null => (text(value).trim() === "" ? null : text(value));
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

// --- header ------------------------------------------------------------------------------------------

/** `site.header.groups[].source` as the radio group shows it: `null` is «pages only». */
const GROUP_SOURCE_NONE = "pages";

const GROUP_SOURCE_FIELD: FieldSpec = {
  name: "source",
  kind: "choice",
  default: GROUP_SOURCE_NONE,
  options: [
    { value: GROUP_SOURCE_NONE, label: "Μόνο σελίδες" },
    { value: "services", label: "Και υπηρεσίες" },
  ],
};

/**
 * What the form asks of a menu group. Not its `key`: that is the name its pages point at
 * (`pages[].nav.group`), never shown on the site, and the editor assigns it (`withGroupKeys`). A key typed by
 * hand was the one field of the site forms that could refuse every save (empty on a new row, a Greek letter, a
 * key another group holds) and, retyped through another group's key, moved that group's pages.
 */
const GROUP_FIELDS: readonly FieldSpec[] = [
  { name: "label", kind: "text", localized: true },
  // No «Σειρά ομάδας» number: the order of the list is the order in the menu (`menuLineAfterGroupChange`).
  GROUP_SOURCE_FIELD,
  // The slug of the page the group's label links to (schema `NavGroupDef.page`); empty = no link.
  { name: "page", kind: "text", localized: false, pageSlug: true },
];

const HEADER_FIELDS: readonly FieldSpec[] = [
  { name: "cta.label", kind: "text", localized: true },
  { name: "cta.href", kind: "text", localized: false, pageLink: true },
  { name: "showBrandLine", kind: "toggle", default: true },
  {
    name: "mobileLayout",
    kind: "choice",
    default: "start",
    options: [
      { value: "start", label: "Όνομα αριστερά" },
      { value: "centered", label: "Λογότυπο κέντρο" },
    ],
  },
  {
    name: "mobileMenu",
    kind: "choice",
    default: DEFAULT_MOBILE_MENU,
    options: [
      { value: "drawer", label: "Πλαϊνό" },
      { value: "bar", label: "Μπάρα" },
      { value: "tabs", label: "Καρτέλες" },
      { value: "top", label: "Πάνω μπάρα" },
    ],
  },
  {
    name: "nameBesideLogo",
    kind: "choice",
    default: DEFAULT_NAME_BESIDE_LOGO,
    options: [
      { value: "auto", label: "Αυτόματα, όπου χωράει" },
      { value: "never", label: "Ποτέ (μόνο το λογότυπο)" },
    ],
  },
  { name: "overHero", kind: "toggle", default: false, subgroup: "details" },
  { name: "logoBacking", kind: "toggle", default: false, subgroup: "details" },
  { name: "homeLink", kind: "toggle", default: false, subgroup: "details" },
  {
    name: "groups",
    kind: "list",
    itemLabel: "ομάδα",
    fields: GROUP_FIELDS,
    newItem: { key: "", label: { el: "", en: "" }, order: 0, source: null },
  },
];

/** One `groups[]` row as the schema holds it; the same object when it already is one (its row key stays). */
function navGroup(row: unknown): NavGroup {
  const bag = asBag(row);
  const next: NavGroup = {
    key: text(bag.key),
    label: asLocalized(bag.label),
    order: typeof bag.order === "number" && Number.isFinite(bag.order) ? Math.trunc(bag.order) : 0,
    source: bag.source === "services" ? "services" : null,
  };
  // Written only when it names a page: a group that never had one keeps exactly the keys it had.
  const page = textOrNull(bag.page)?.trim().replace(/^\/+/, "");
  if (page) next.page = page;
  const same = (Object.keys(next) as (keyof NavGroup)[]).every((key) => bag[key] === next[key]);
  if (same && Object.keys(bag).length === Object.keys(next).length) return row as NavGroup;
  carryListRowKey(row, next);
  return next;
}

/** The key a new menu group gets — «ομάδα» — in the shape the schema takes (`NavGroupKey`, `schema.ts`). */
const NEW_GROUP_KEY = "omada";

/**
 * The rows, each with a key. A row that has one keeps it for good, whatever its title becomes: its pages point
 * at it, and the form has no field that could change it. The only row without one is the new row of «Προσθήκη:
 * ομάδα μενού» (key ""), which gets its key here: `omada`, numbered until no group holds it. Not a slug of its
 * title: the row is keyed in the very write that adds it, before a letter of the title is typed, and the key is
 * never shown (`navGroupName`). So the document the form writes always has unique, well-formed keys (the schema
 * refuses anything else, and a refused document is not saved at all). The same array when no row needed a key.
 */
function withGroupKeys(rows: NavGroup[]): NavGroup[] {
  if (rows.every((row) => row.key !== "")) return rows;
  const taken = new Set(rows.map((row) => row.key));
  return rows.map((row) => {
    if (row.key !== "") return row;
    let key = NEW_GROUP_KEY;
    for (let n = 2; taken.has(key); n += 1) key = `${NEW_GROUP_KEY}-${n}`;
    taken.add(key);
    const keyed: NavGroup = { ...row, key };
    carryListRowKey(row, keyed);
    return keyed;
  });
}

/**
 * What the editor calls a menu group wherever it is chosen: its Greek title or, while it has none, its place in
 * the list of groups — never its key, which is the editor's own. A group without a Greek title is not drawn, and
 * its pages go with it (`buildHeaderNav`, `nav.ts`: a menu button with no text would be an invisible control),
 * so the name says that too.
 */
export function navGroupName(group: Pick<NavGroup, "label">, index: number): string {
  return group.label.el.trim() || ui("Ομάδα μενού {number} (χωρίς τίτλο: δεν εμφανίζεται)", { number: index + 1 });
}

/**
 * Said under a page's «Ομάδα μενού» while the group it names has no Greek title: why the page is missing from the
 * menu, and where the title is set. «Ομάδα» is the menu group here and nothing else: the part of the Ιστότοπος
 * tab that holds it is named as a way («Ρυθμίσεις ιστότοπου → …»), not as a second «ομάδα».
 */
export const UNTITLED_GROUP_NOTE =
  "Η ομάδα αυτή δεν έχει ελληνικό τίτλο, οπότε δεν εμφανίζεται στο μενού, ούτε οι σελίδες της. Γράψτε τον τίτλο της από «Ρυθμίσεις ιστότοπου → Κεφαλίδα & υποσέλιδο».";

/**
 * The pages after the menu groups changed from `before` to `after`. A page names its group by key
 * (`pages[].nav.group`), and the schema refuses a key no group has — so a page of a removed group becomes a
 * top-level menu item. A group's key never changes in the form (`withGroupKeys`), so a reorder, a new row or
 * any other edit leaves the pages alone; they come back as the same array then.
 */
export function pagesAfterGroupChange(pages: Page[], before: readonly NavGroup[], after: readonly NavGroup[]): Page[] {
  const now = new Set(after.map((group) => group.key));
  const removed = new Set(before.map((group) => group.key).filter((key) => !now.has(key)));
  if (removed.size === 0) return pages;
  let touched = false;
  const next = pages.map((page) => {
    const group = page.nav?.group;
    if (!page.nav || group === null || group === undefined || !removed.has(group)) return page;
    touched = true;
    return { ...page, nav: { ...page.nav, group: null } };
  });
  return touched ? next : pages;
}

/**
 * The slugs of the pages a removed menu group held, by the group's row object. «Αναίρεση» puts the very same row
 * back, and `pagesWithRestoredGroups` then gives those pages their group again (audit 38 SITE-04): without this
 * the removal cleared their `nav.group` for good and only the editor's general undo brought it back.
 */
const PAGES_OF_REMOVED_GROUP = new WeakMap<object, string[]>();

/** Remembers, for each group that `after` no longer has, which of `pages` pointed at it. */
function rememberPagesOfRemovedGroups(pages: readonly Page[], before: readonly NavGroup[], after: readonly NavGroup[]): void {
  const keptKeys = new Set(after.map((group) => group.key));
  for (const group of before) {
    if (keptKeys.has(group.key)) continue;
    const slugs = pages.filter((page) => page.nav?.group === group.key).map((page) => page.slug);
    PAGES_OF_REMOVED_GROUP.set(group, slugs);
  }
}

/** The pages after a group that was removed came back (same row object): its pages point at it again. */
function pagesWithRestoredGroups(pages: Page[], before: readonly NavGroup[], after: readonly NavGroup[]): Page[] {
  const oldKeys = new Set(before.map((group) => group.key));
  let next = pages;
  for (const group of after) {
    const slugs = PAGES_OF_REMOVED_GROUP.get(group);
    if (oldKeys.has(group.key) || slugs === undefined) continue;
    // Only a page that is still in no group: one the owner has moved elsewhere in the meantime stays where it is.
    next = next.map((page) => (slugs.includes(page.slug) && page.nav && !page.nav.group ? { ...page, nav: { ...page.nav, group: group.key } } : page));
  }
  return next;
}

/** «Το κουμπί … δεν θα εμφανιστεί χωρίς σύνδεσμο»: a button text with no link is left out of the page (SITE-11). */
export function headerWarnings(header: Header, doctorAnytime?: string | null): string[] {
  const label = header.cta?.label.el.trim() ?? "";
  if (label === "" || (header.cta?.href ?? "").trim() !== "") return [];
  // An empty link follows the DoctorAnytime link: with one, the button is drawn and there is nothing to warn about.
  if (headerCta(header.cta, "el", doctorAnytime) !== null) return [];
  return [ui("Το κουμπί «{label}» δεν θα εμφανιστεί χωρίς σύνδεσμο. Γράψτε τον στο «Σύνδεσμος κουμπιού» ή στο «Σύνδεσμος DoctorAnytime».", { label })];
}

function writeHeader(content: Content, bag: Bag): Content {
  const before = content.site.header;
  const label = asLocalized(bag["cta.label"]);
  const href = text(bag["cta.href"]);
  const homeLink = flag(bag.homeLink, before.homeLink);
  // The order of the list is the order in the menu (UXF2-B4-A): the menu line follows it, and a new group goes last.
  const menuLine = menuLineAfterGroupChange(content.pages, before.groups, listRows(bag.groups).map(navGroup), homeLink);
  const groups = withGroupKeys(menuLine.groups);
  rememberPagesOfRemovedGroups(content.pages, before.groups, groups);
  const header: Header = {
    ...before,
    cta: localizedOrNull(label) === null && href.trim() === "" ? null : { label, href },
    showBrandLine: flag(bag.showBrandLine, before.showBrandLine),
    mobileLayout: resolveKeyword(bag.mobileLayout, MOBILE_LAYOUTS, before.mobileLayout),
    homeLink,
    groups,
  };
  // Written only when it says something other than the side panel, or when the document already had the key.
  const mobileMenu = resolveKeyword(bag.mobileMenu, MOBILE_MENUS, before.mobileMenu ?? DEFAULT_MOBILE_MENU);
  if (mobileMenu !== DEFAULT_MOBILE_MENU || before.mobileMenu !== undefined) header.mobileMenu = mobileMenu;
  // The same for the name beside the logo: the key is written only when it says something other than "auto", or was there.
  const nameBesideLogo = resolveKeyword(bag.nameBesideLogo, NAME_BESIDE_LOGO_SETTINGS, before.nameBesideLogo ?? DEFAULT_NAME_BESIDE_LOGO);
  if (nameBesideLogo !== DEFAULT_NAME_BESIDE_LOGO || before.nameBesideLogo !== undefined) header.nameBesideLogo = nameBesideLogo;
  // The menu bar over the first screen is stored only while it is on.
  if (bag.overHero === true) header.overHero = true;
  else delete header.overHero;
  // The white circle behind the logo likewise.
  if (bag.logoBacking === true) header.logoBacking = true;
  else delete header.logoBacking;
  const restored = pagesWithRestoredGroups(menuLine.pages, before.groups, groups);
  return { ...content, site: { ...content.site, header }, pages: pagesAfterGroupChange(restored, before.groups, groups) };
}

// --- footer ------------------------------------------------------------------------------------------

const FOOTER_FIELDS: readonly FieldSpec[] = [
  {
    name: "layout",
    kind: "choice",
    default: "columns",
    options: [
      { value: "columns", label: "Στήλες" },
      { value: "wordmark", label: "Μεγάλο όνομα" },
    ],
  },
  { name: "blurb", kind: "text", localized: true, multiline: true },
  { name: "showLocation", kind: "toggle", default: true },
  { name: "showRegistry", kind: "toggle", default: false },
  { name: "showUpdated", kind: "toggle", default: false },
  {
    name: "brandIcons",
    kind: "choice",
    default: "off",
    options: [
      { value: "off", label: "Όχι" },
      { value: "hover", label: "Με ποντίκι" },
      { value: "always", label: "Πάντα" },
    ],
  },
  { name: "newsletter.enabled", kind: "toggle", default: false },
  { name: "newsletter.title", kind: "text", localized: true },
  { name: "newsletter.body", kind: "text", localized: true, multiline: true },
  { name: "newsletter.consentText", kind: "text", localized: true },
  // Shown in a message after a sign-up, never in the page itself: nothing to click in the canvas.
  { name: "newsletter.successMessage", kind: "text", localized: true, inline: false },
  {
    name: "newsletter.pages",
    kind: "choice",
    default: "all",
    options: [
      { value: "all", label: "Σε όλες τις σελίδες" },
      { value: "home-contact", label: "Μόνο αρχική και επικοινωνία" },
    ],
  },
];

function writeFooter(content: Content, bag: Bag): Content {
  const before = content.site.footer;
  const enabled = flag(bag["newsletter.enabled"], false);
  const title = asLocalized(bag["newsletter.title"]);
  const body = asLocalized(bag["newsletter.body"]);
  // Plan 39's two optional texts: kept only while they say something, so an older document saves as before.
  const consentText = localizedOrNull(asLocalized(bag["newsletter.consentText"]));
  const successMessage = localizedOrNull(asLocalized(bag["newsletter.successMessage"]));
  // UXF-39's page choice: written once it limits the newsletter, or when the document already stored one (even «all»).
  const pages = resolveKeyword(bag["newsletter.pages"], NEWSLETTER_PAGES, "all");
  const keepPages = pages !== "all" || before.newsletter?.pages !== undefined;
  const optionalTexts = { ...(consentText ? { consentText } : {}), ...(successMessage ? { successMessage } : {}), ...(keepPages ? { pages } : {}) };
  // «Εμφάνιση» (RS-UI-V07): written once it says «Μεγάλο όνομα», or when the document already stored one.
  const layout = resolveFooterLayout(bag.layout ?? before.layout);
  const keepLayout = layout !== "columns" || before.layout !== undefined;
  // `null` = a footer that never had a newsletter column; it stays that until something is set in it.
  const untouched =
    before.newsletter === null && !enabled && localizedOrNull(title) === null && localizedOrNull(body) === null && Object.keys(optionalTexts).length === 0;
  const footer: Footer = {
    ...before,
    blurb: asLocalized(bag.blurb),
    showLocation: flag(bag.showLocation, before.showLocation),
    showRegistry: flag(bag.showRegistry, before.showRegistry),
    showUpdated: flag(bag.showUpdated, before.showUpdated),
    brandIcons: resolveKeyword(bag.brandIcons, BRAND_ICON_MODES, before.brandIcons),
    newsletter: untouched ? null : { enabled, title, body, ...optionalTexts },
    ...(keepLayout ? { layout } : {}),
  };
  return { ...content, site: { ...content.site, footer } };
}

// --- announcement --------------------------------------------------------------------------------------

const ANNOUNCEMENT_FIELDS: readonly FieldSpec[] = [
  { name: "enabled", kind: "toggle", default: false },
  { name: "message", kind: "text", localized: true },
  { name: "link", kind: "text", localized: false, nullable: true, pageLink: true },
  {
    name: "tone",
    kind: "choice",
    default: DEFAULT_ANNOUNCEMENT_TONE,
    options: [
      { value: "info", label: "Πληροφορία" },
      { value: "warning", label: "Προειδοποίηση" },
    ],
  },
  { name: "showFrom", kind: "text", localized: false, input: "date", nullable: true },
  { name: "showUntil", kind: "text", localized: false, input: "date", nullable: true },
];

/** What is wrong with an announcement that is switched on: no text, or dates that keep it from ever showing (SITE-08). */
export function announcementWarnings(announcement: Content["announcement"], today: string): string[] {
  if (!announcement || !announcement.enabled) return [];
  const out: string[] = [];
  if (announcement.message === null || announcement.message.el.trim() === "") {
    out.push(ui("Η ανακοίνωση είναι ενεργή αλλά δεν έχει ελληνικό μήνυμα, οπότε δεν θα εμφανιστεί."));
  }
  const from = announcement.showFrom ?? "";
  const until = announcement.showUntil ?? "";
  if (from !== "" && until !== "" && until < from) {
    out.push(ui("Η λήξη είναι πριν από την έναρξη, οπότε η ανακοίνωση δεν θα εμφανιστεί ποτέ."));
  } else if (until !== "" && until < today) {
    out.push(ui("Η ημερομηνία λήξης έχει περάσει, οπότε η ανακοίνωση δεν εμφανίζεται πια."));
  }
  return out;
}

function writeAnnouncement(content: Content, bag: Bag): Content {
  const before = content.announcement;
  const next: Announcement = {
    enabled: flag(bag.enabled, false),
    message: localizedOrNull(asLocalized(bag.message)),
    link: textOrNull(bag.link),
    showUntil: textOrNull(bag.showUntil),
  };
  // The two optional keys are written only when they say something, or when the document already had them.
  const tone = announcementTone(bag.tone);
  if (tone !== DEFAULT_ANNOUNCEMENT_TONE || before?.tone !== undefined) next.tone = tone;
  const showFrom = textOrNull(bag.showFrom);
  if (showFrom !== null || before?.showFrom !== undefined) next.showFrom = showFrom;
  const blank = !next.enabled && next.message === null && next.link === null && next.showUntil === null && next.tone === undefined && next.showFrom === undefined;
  return { ...content, announcement: before === null && blank ? null : next };
}

// --- mobile action bar -----------------------------------------------------------------------------------

/** The bar's buttons in their order on the bar (`MOBILE_BAR_ITEMS`, `site-actions.ts`; a test holds the two together). */
export const MOBILE_BAR_OPTIONS: readonly { value: MobileBarItemKind; label: string }[] = [
  { value: "call", label: "Κλήση" },
  { value: "book", label: "Ραντεβού" },
  { value: "directions", label: "Χάρτης" },
];

const MOBILE_BAR_FIELDS: readonly FieldSpec[] = [
  { name: "enabled", kind: "toggle", default: false },
  { name: "items", kind: "choice-list", options: MOBILE_BAR_OPTIONS },
  // The booking button's own text (UXF-39); written only while it says something.
  { name: "bookLabel", kind: "text", localized: true },
];

/** A bar that is on with no button chosen would show nothing (SITE-12). */
export function mobileBarWarnings(bar: Content["site"]["mobileBar"]): string[] {
  if (!bar || !bar.enabled || bar.items.length > 0) return [];
  return [ui("Η μπάρα είναι ενεργή αλλά δεν έχει επιλεγμένο κουμπί, οπότε δεν θα φανεί τίποτα.")];
}

function writeMobileBar(content: Content, bag: Bag): Content {
  const enabled = flag(bag.enabled, false);
  // Known buttons, each once, in the order given: the checkboxes write the bar's own order, and an order a
  // document already stores (the bar draws its buttons in it) is not rearranged by an edit of the switch.
  const known = MOBILE_BAR_OPTIONS.map((option) => option.value);
  const items = [...new Set(stringList(bag.items))].filter((value): value is MobileBarItemKind => (known as string[]).includes(value));
  // The booking text is kept only while it says something, so a document that never had one saves as before.
  const bookLabel = localizedOrNull(asLocalized(bag.bookLabel));
  // A document without the key reads «off, all three buttons»: that is not written into it.
  if (content.site.mobileBar === undefined && !enabled && items.length === known.length && !bookLabel) return content;
  return { ...content, site: { ...content.site, mobileBar: { enabled, items, ...(bookLabel ? { bookLabel } : {}) } } };
}

// --- presence --------------------------------------------------------------------------------------------

/** One link per platform, each marked with the verticals whose sites use it (`platformVerticals`). */
const PRESENCE_FIELDS: readonly FieldSpec[] = PRESENCE_PLATFORMS.map((name) => ({
  name,
  kind: "text",
  localized: false,
  input: "url",
  nullable: true,
  ...platformVerticals(name),
}));

function writePresence(content: Content, bag: Bag): Content {
  const presence: Presence = { ...content.presence };
  // A link is stored without the spaces around it (a pasted one often has some, and the schema refuses them).
  for (const key of PRESENCE_PLATFORMS) presence[key] = textOrNull(bag[key])?.trim() ?? null;
  return { ...content, presence };
}

// --- «Εμφάνιση συνδέσμων» (plan 62) ------------------------------------------------------------------------

/** On by default: a site shows its social profiles, listings and review links until the switch is turned off. */
const LINKS_SHOWN_DEFAULT = true;

const LINKS_FIELDS: readonly FieldSpec[] = [{ name: "showLinks", kind: "toggle", default: LINKS_SHOWN_DEFAULT }];

/**
 * Optional with no default (`schema.ts`): the document is written only when the switch changes, so a document that
 * never turned it off keeps no key (and one that did keeps its key when it is turned back on).
 */
function writeLinks(content: Content, bag: Bag): Content {
  const shownBefore = content.site.showLinks ?? LINKS_SHOWN_DEFAULT;
  const showLinks = flag(bag.showLinks, shownBefore);
  if (showLinks === shownBefore) return content;
  return { ...content, site: { ...content.site, showLinks } };
}

// --- 404 -------------------------------------------------------------------------------------------------

const NOT_FOUND_FIELDS: readonly FieldSpec[] = [
  { name: "title", kind: "text", localized: true },
  { name: "body", kind: "text", localized: true, multiline: true },
];

// --- the note under every service page (plan 36) ---------------------------------------------------------

// Drawn in the «Ιατρείο» group of the Ιστότοπος tab, so on a doctor document only (the one with service pages).
const SERVICE_NOTE_FIELDS: readonly FieldSpec[] = [{ name: "serviceNote", kind: "text", localized: true, multiline: true }];

/** Optional with no default: written only once it has a text, and an emptied note leaves no key behind. */
function writeServiceNote(content: Content, bag: Bag): Content {
  const note = localizedOrNull(asLocalized(bag.serviceNote));
  const before = content.site.serviceNote;
  if (note === null && (before === undefined || before === null)) return content;
  const site = { ...content.site };
  if (note === null) delete site.serviceNote;
  else site.serviceNote = note;
  return { ...content, site };
}

// --- «Εύκολη χρήση» (RS-UI-C01) ---------------------------------------------------------------------------

const EASY_USE_FIELDS: readonly FieldSpec[] = [{ name: "easyUse", kind: "toggle", default: false }];

/** Optional with no default: `true` while on, and no key at all while off. */
function writeEasyUse(content: Content, bag: Bag): Content {
  const on = bag.easyUse === true;
  if (on === (content.site.easyUse === true)) return content;
  const site = { ...content.site };
  if (on) site.easyUse = true;
  else delete site.easyUse;
  return { ...content, site };
}

// --- the specs ---------------------------------------------------------------------------------------------

export const SITE_FIELD_SPECS: Readonly<Record<SiteSpecId, SiteFieldSpec>> = {
  header: siteSpec<Header>({
    id: "header",
    pathPrefix: "site.header",
    fields: HEADER_FIELDS,
    select: (content) => content.site.header,
    read: (header) => ({
      "cta.label": header.cta?.label ?? EMPTY_LOCALIZED,
      "cta.href": header.cta?.href ?? "",
      showBrandLine: header.showBrandLine,
      mobileLayout: header.mobileLayout,
      mobileMenu: header.mobileMenu ?? DEFAULT_MOBILE_MENU,
      nameBesideLogo: header.nameBesideLogo ?? DEFAULT_NAME_BESIDE_LOGO,
      overHero: header.overHero === true,
      logoBacking: header.logoBacking === true,
      homeLink: header.homeLink,
      groups: header.groups,
    }),
    write: writeHeader,
    warnings: (header, _today, content) => headerWarnings(header, content?.presence.doctoranytime),
    // «Services as the group's children» exists on a doctor site only; a stored one still shows anywhere.
    fieldsFor: (header, vertical) =>
      vertical === "doctor" || header.groups.some((group) => group.source !== null)
        ? HEADER_FIELDS
        : HEADER_FIELDS.map((field) =>
            field.kind === "list" ? { ...field, fields: field.fields.filter((sub) => sub.name !== GROUP_SOURCE_FIELD.name) } : field,
          ),
  }),
  footer: siteSpec<Footer>({
    id: "footer",
    pathPrefix: "site.footer",
    fields: FOOTER_FIELDS,
    select: (content) => content.site.footer,
    read: (footer) => ({
      layout: resolveFooterLayout(footer.layout),
      blurb: footer.blurb,
      showLocation: footer.showLocation,
      showRegistry: footer.showRegistry,
      showUpdated: footer.showUpdated,
      brandIcons: footer.brandIcons,
      "newsletter.enabled": footer.newsletter?.enabled ?? false,
      "newsletter.title": footer.newsletter?.title ?? EMPTY_LOCALIZED,
      "newsletter.body": footer.newsletter?.body ?? EMPTY_LOCALIZED,
      "newsletter.consentText": footer.newsletter?.consentText ?? EMPTY_LOCALIZED,
      "newsletter.successMessage": footer.newsletter?.successMessage ?? EMPTY_LOCALIZED,
      "newsletter.pages": footer.newsletter?.pages ?? "all",
    }),
    write: writeFooter,
  }),
  announcement: siteSpec<Content["announcement"]>({
    id: "announcement",
    pathPrefix: "announcement",
    fields: ANNOUNCEMENT_FIELDS,
    select: (content) => content.announcement,
    read: (announcement) => ({
      enabled: announcement?.enabled ?? false,
      message: announcement?.message ?? EMPTY_LOCALIZED,
      link: announcement?.link ?? null,
      tone: announcementTone(announcement?.tone),
      showFrom: announcement?.showFrom ?? null,
      showUntil: announcement?.showUntil ?? null,
    }),
    write: writeAnnouncement,
    warnings: announcementWarnings,
  }),
  mobileBar: siteSpec<Content["site"]["mobileBar"]>({
    id: "mobileBar",
    pathPrefix: "site.mobileBar",
    fields: MOBILE_BAR_FIELDS,
    select: (content) => content.site.mobileBar,
    read: (bar) => ({
      enabled: bar?.enabled ?? false,
      items: bar ? bar.items : MOBILE_BAR_OPTIONS.map((option) => option.value),
      bookLabel: bar?.bookLabel ?? EMPTY_LOCALIZED,
    }),
    write: writeMobileBar,
    warnings: mobileBarWarnings,
  }),
  presence: siteSpec<Presence>({
    id: "presence",
    pathPrefix: "presence",
    fields: PRESENCE_FIELDS,
    select: (content) => content.presence,
    read: (presence) => ({ ...presence }),
    write: writePresence,
    // The vertical's own platforms; a link set for another one still shows (the rule every platform list shares).
    fieldsFor: (presence, vertical) => fieldsForVertical(PRESENCE_FIELDS, vertical, presence),
  }),
  links: siteSpec<Content["site"]>({
    id: "links",
    pathPrefix: "site",
    fields: LINKS_FIELDS,
    select: (content) => content.site,
    read: (site) => ({ showLinks: site.showLinks ?? LINKS_SHOWN_DEFAULT }),
    write: writeLinks,
  }),
  notFound: siteSpec<Content["site"]["notFound"]>({
    id: "notFound",
    pathPrefix: "site.notFound",
    fields: NOT_FOUND_FIELDS,
    select: (content) => content.site.notFound,
    read: (notFound) => ({ title: notFound.title, body: notFound.body }),
    write: (content, bag) => ({
      ...content,
      site: { ...content.site, notFound: { title: asLocalized(bag.title), body: asLocalized(bag.body) } },
    }),
  }),
  serviceNote: siteSpec<Content["site"]>({
    id: "serviceNote",
    pathPrefix: "site",
    fields: SERVICE_NOTE_FIELDS,
    select: (content) => content.site,
    read: (site) => ({ serviceNote: site.serviceNote ?? EMPTY_LOCALIZED }),
    write: writeServiceNote,
  }),
  easyUse: siteSpec<Content["site"]>({
    id: "easyUse",
    pathPrefix: "site",
    fields: EASY_USE_FIELDS,
    select: (content) => content.site,
    read: (site) => ({ easyUse: site.easyUse === true }),
    write: writeEasyUse,
  }),
};

/** The fields a spec draws for this document. */
export function siteFields(spec: SiteFieldSpec, slice: unknown, vertical: Vertical): readonly FieldSpec[] {
  return spec.fieldsFor ? spec.fieldsFor(slice, vertical) : spec.fields;
}

// --- redirects -----------------------------------------------------------------------------------------------

/** `redirects` is a list at the document's root, so it is one list widget at this path, not a bag of fields. */
export const REDIRECTS_PATH = "redirects";

export const REDIRECTS_FIELD: Extract<FieldSpec, { kind: "list" }> = {
  name: REDIRECTS_PATH,
  kind: "list",
  itemLabel: "ανακατεύθυνση",
  fields: [
    { name: "from", kind: "text", localized: false },
    { name: "to", kind: "text", localized: false },
    { name: "permanent", kind: "toggle", default: true },
  ],
  newItem: { from: "", to: "", permanent: true },
};

/**
 * The document with the edited redirect rows, each in the schema's shape (the same object when it already is).
 * Both paths are stored without the spaces around them (`redirectPath`), like a pasted presence link: the host
 * drops them anyway, so a padded path is the rule for the path inside it — never a different, harmless one.
 */
export function writeRedirects(content: Content, rows: readonly unknown[]): Content {
  const redirects = rows.map((row): Redirect => {
    const bag = asBag(row);
    const next: Redirect = { from: redirectPath(bag.from), to: redirectPath(bag.to), permanent: flag(bag.permanent, true) };
    if (bag.from === next.from && bag.to === next.to && bag.permanent === next.permanent && Object.keys(bag).length === 3) return row as Redirect;
    carryListRowKey(row, next);
    return next;
  });
  return { ...content, redirects };
}

/** What the redirects list and its warnings are drawn from (`redirectsSlice`). */
export interface RedirectsSlice {
  redirects: Content["redirects"];
  pages: Content["pages"];
  vertical: Vertical;
  /** A doctor's services, each with a page of its own; `undefined` on a document without a practice. */
  services: readonly { slug: string }[] | undefined;
}

/**
 * The parts of the document the redirects list reads — the rows, and what makes an address live (the pages, the
 * services) — each the very object the document holds, so they stay the same objects while anything else is
 * edited and the list, memo'd on them, is neither redrawn nor checked again.
 */
export function redirectsSlice(content: Content): RedirectsSlice {
  return {
    redirects: content.redirects,
    pages: content.pages,
    vertical: content.vertical,
    services: content.vertical === "doctor" ? content.practice.services : undefined,
  };
}

/** A path as the host compares it: without a trailing slash (the root stays «/») and in lower case. */
function addressKey(path: string): string {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return (trimmed === "" ? "/" : trimmed).toLowerCase();
}

/**
 * What is wrong in the redirects list, in row order — shown under it, never a block of the edit or the save (a
 * half-typed row is a normal mid-edit state). `scripts/emit-redirects.mjs` writes one `from to 301` line per
 * rule: a row with an empty end or a space in one is no rule, a new path the host refuses
 * (`redirectTargetRefused`) is a line it skips, and a `from` that is the address of a page that
 * is live — or a pattern that covers one, the editor's own address or the site's files — makes the build refuse (the page would
 * redirect away from itself), so the site stops publishing until it is fixed — that last one also holds
 * «Δημοσίευση» back in the editor frame (`redirectProblem`,
 * `redirect-check.ts`). The rows it is said of are `redirectCollisions`' own, the very list the gate and the
 * build refuse, so the sentence «η δημοσίευση δεν θα πετύχει» is never said of a row they let through, and
 * every row they refuse is named here. Both ends are read as the host reads them (`redirectPath`).
 *
 * It reads only what the check reads (`RedirectSource`: the rows, the pages, the services), so the list under
 * which it is said can be memo'd on those parts (`redirectsSlice`).
 */
export function redirectWarnings(doc: RedirectSource): string[] {
  const refused = new Map(redirectCollisions(doc).map((collision) => [collision.index, collision]));
  const out: string[] = [];
  // The first row of each old path, to say the later ones never apply (audit 38 SITE-07).
  const firstRowOfPath = new Map<string, number>();
  (doc.redirects ?? []).forEach((row, index) => {
    const who = ui("Ανακατεύθυνση {number}", { number: index + 1 });
    const from = redirectPath(row.from);
    const to = redirectPath(row.to);
    if (from === "" || to === "") {
      out.push(ui("{who}: συμπληρώστε και την παλιά και τη νέα διαδρομή — μια γραμμή με κενό πεδίο δεν λειτουργεί.", { who }));
      return;
    }
    if (!from.startsWith("/")) out.push(ui("{who}: η παλιά διαδρομή πρέπει να ξεκινά με «/», π.χ. /el/palia-selida.", { who }));
    if (redirectTargetRefused(to)) {
      out.push(ui("{who}: η νέα διαδρομή πρέπει να ξεκινά με «/», π.χ. /el/nea-selida, ή με «https://» — αλλιώς η ανακατεύθυνση δεν λειτουργεί.", { who }));
    }
    if (/\s/.test(from) || /\s/.test(to)) out.push(ui("{who}: οι διαδρομές δεν πρέπει να έχουν κενά διαστήματα.", { who }));
    if (addressKey(from) === addressKey(to)) {
      out.push(ui("{who}: η παλιά και η νέα διαδρομή είναι η ίδια — η ανακατεύθυνση γυρίζει στον εαυτό της και δεν θα λειτουργήσει.", { who }));
    }
    const earlier = firstRowOfPath.get(addressKey(from));
    if (earlier === undefined) firstRowOfPath.set(addressKey(from), index);
    else out.push(ui("{who}: η παλιά διαδρομή «{from}» υπάρχει ήδη στην ανακατεύθυνση {earlier} — θα ισχύσει μόνο η πρώτη.", { who, from, earlier: earlier + 1 }));
    const pattern = redirectPatternProblem(from);
    if (pattern === "stars") out.push(ui("{who}: η παλιά διαδρομή μπορεί να έχει μόνο ένα «*» — με περισσότερα η ανακατεύθυνση δεν λειτουργεί.", { who }));
    if (pattern === "names") {
      out.push(ui("{who}: κάθε «:όνομα» της παλιάς διαδρομής πρέπει να υπάρχει μία φορά — με το ίδιο όνομα δύο φορές η ανακατεύθυνση δεν λειτουργεί.", { who }));
    }
    const collision = refused.get(index);
    if (!collision) return;
    if (collision.over === "editor") {
      out.push(
        ui("{who}: η παλιά διαδρομή «{from}» καλύπτει τη διεύθυνση του επεξεργαστή («{path}»), που δεν θα άνοιγε πια — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.", {
          who,
          from,
          path: collision.path,
        }),
      );
    } else if (collision.over === "files") {
      out.push(
        ui("{who}: η παλιά διαδρομή «{from}» καλύπτει τα αρχεία του ίδιου του ιστότοπου (φάκελος «{path}»), χωρίς τα οποία οι σελίδες και ο επεξεργαστής δεν λειτουργούν — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.", {
          who,
          from,
          path: collision.path,
        }),
      );
    } else if (collision.path !== from) {
      out.push(
        ui("{who}: η παλιά διαδρομή «{from}» καλύπτει και τη σελίδα «{path}», που λειτουργεί — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.", {
          who,
          from,
          path: collision.path,
        }),
      );
    } else {
      out.push(
        ui("{who}: η παλιά διαδρομή «{from}» είναι σελίδα του ιστότοπου που λειτουργεί — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή ή να απενεργοποιήσετε τη σελίδα.", { who, from }),
      );
    }
  });
  // What the host drops for the list's size (plan 40 A22): after the per-row sentences, never a block.
  out.push(...redirectLimitWarnings(doc));
  return out;
}
