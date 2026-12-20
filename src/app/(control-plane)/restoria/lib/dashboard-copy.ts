/**
 * The dashboard's words and small decisions (plan 34, DESIGN §2.1/§4.7), pure so a node test pins them: Greek
 * labels for a site card (vertical, source, «Τελευταία αποθήκευση: {πριν …}»), the New-site dialog's folder name
 * derived live from the Greek name, and the client-side checks it shows before the server's own.
 *
 * Imported by the control plane's client components, so it imports **types only** from `./sites` and
 * `./site-seeds` (both touch the disk) — `control-plane-gate.test.ts` holds every client file to that.
 */
import type { ConfirmOptions, PromptOptions, TypeToConfirmOptions } from "@/app/admin/dialogs";
import { UNSUPPORTED_SITE_SENTENCE } from "@/app/admin/host";
import { formatHistoryDate, relativeHistoryDate } from "@/lib/history";
import { TOAST_SUCCESS_MS } from "@/lib/toast-rules";
import { greeklishSlug, SLUG_MAX_LENGTH, slugFormatProblem } from "@/lib/slug";
import { validateClientSlug } from "../provisioning/slug";
import { CLIENTS_TITLE } from "./clients-copy";
import { EXPORT_COMMAND_HINT, EXPORT_DATA_LABEL, IMPORT_DATA_COMMAND_HINT, IMPORT_DATA_LABEL } from "./quickstart-copy";
import { parseSiteFilter, parseSiteSort, siteListSearch } from "./site-filter";
import type { SiteVertical } from "./site-seeds";
import type { CreateSource, KeptTrashEntry, SiteMeta, SiteSummary, TrashEntry } from "./sites";
import { quoted, ui } from "@/lib/ui-text";

export const DASHBOARD_TITLE = "Οι ιστότοποί μου";

/** The dashboard footer's ownership line (plan 39 task 1; the terms are in the repository's `LICENSE`). */
export const COPYRIGHT_NOTICE = "© 2026 George Sotiropoulos — Restoria. Με επιφύλαξη παντός δικαιώματος.";

/** The workspace's dashboard as the operator reaches it (`npm run editor`, loopback only). */
export const DASHBOARD_PATH = "/restoria";

/** The id of a site's row on the dashboard, the anchor the editor's back arrow returns to. */
export function siteRowId(slug: string): string {
  return `site-${slug}`;
}

/**
 * Where the editor's «←» goes (AUD-09-f-001): the dashboard as it was left (its filter and sort) with the site's row in view,
 * when the page came from the dashboard of this origin; anywhere else, the plain dashboard.
 */
export function dashboardReturnPath(referrer: string, origin: string, slug: string): string {
  let from: URL;
  try {
    from = new URL(referrer);
  } catch {
    return DASHBOARD_PATH;
  }
  if (from.origin !== origin || from.pathname !== DASHBOARD_PATH) return DASHBOARD_PATH;
  const filter = parseSiteFilter(from.searchParams.get("filter"));
  const sort = parseSiteSort(from.searchParams.get("sort"));
  return `${DASHBOARD_PATH}${siteListSearch("", filter, sort)}#${siteRowId(slug)}`;
}

/** A site's tab title: the site, the screen, the product, so several open sites tell apart in the tab strip (UXF2-B7-C). */
export function siteTabTitle(siteName: string, screen: "edit" | "view"): string {
  const params = { name: siteName };
  return screen === "edit" ? ui("{name} — Επεξεργασία — Restoria", params) : ui("{name} — Προβολή — Restoria", params);
}

/** The screens whose tab title the control plane sets (`tabTitle`). */
export type TabScreen = "dashboard" | "clients" | "edit" | "view" | "notFound";

/** The sentence of the control plane's 404: its heading and, with «— Restoria», its tab title. */
export const NOT_FOUND_TITLE = "Η σελίδα δεν βρέθηκε";

/**
 * The one source of the tab titles, in the interface language as it is now: the pages' metadata (the first paint)
 * and `TabTitle` (a language change while the page is open) both read it. `name` is the site's, for «edit» and «view».
 */
export function tabTitle(screen: TabScreen, name = ""): string {
  if (screen === "edit" || screen === "view") return siteTabTitle(name, screen);
  if (screen === "dashboard") return `${ui(DASHBOARD_TITLE)} — Restoria`;
  if (screen === "clients") return `${ui(CLIENTS_TITLE)} — Restoria`;
  return `${ui(NOT_FOUND_TITLE)} — Restoria`;
}

/** The query parameter that brings a site the editor just deleted to the dashboard, with its «Επαναφορά». */
export const TRASHED_PARAM = "trashed";

/** Where the editor goes after its File → «Μεταφορά ιστότοπου στον κάδο…»: the dashboard, naming the trash entry. */
export function dashboardAfterTrash(entry: string): string {
  return `${DASHBOARD_PATH}?${TRASHED_PARAM}=${encodeURIComponent(entry)}`;
}

/** The query that opens «Νέος πελάτης…» on arrival (`?new=client`), filled from a «Πελάτες» record (`&from=<id>`). */
export const NEW_PARAM = "new";
const NEW_CLIENT_VALUE = "client";
export const FROM_CLIENT_PARAM = "from";
/** `?new=file` opens the same sheet with the focus on its «Επιλογή αρχείου…» (the «Από αρχείο…» door), for the moved-form notice of «Πελάτες» (UXF2-B12-G). */
export const NEW_FILE_VALUE = "file";
export const NEW_FILE_PATH = `${DASHBOARD_PATH}?${NEW_PARAM}=${NEW_FILE_VALUE}`;

/** What `?new=` asks for: the client form, the file door, or (any other or repeated value) nothing. */
export function newParamKind(value: unknown): "client" | "file" | null {
  if (value === NEW_CLIENT_VALUE) return "client";
  if (value === NEW_FILE_VALUE) return "file";
  return null;
}

/** Where «Δημιουργία ιστότοπου» of «Πελάτες» goes: the dashboard, with the client form filled from that record. */
export function newSiteForClientPath(clientId: number): string {
  return `${DASHBOARD_PATH}?${NEW_PARAM}=${NEW_CLIENT_VALUE}&${FROM_CLIENT_PARAM}=${clientId}`;
}

/**
 * The dashboard's one start button and its menu (Owner decision 2026-10-07): each item opens one of the existing
 * dialogs; a client file is loaded inside «Νέος πελάτης…» («Επιλογή αρχείου…»).
 */
export const NEW_SITE_MENU_LABEL = "Νέος ιστότοπος…";
/** «Περισσότερα» → «Κάδος»: opens the trash at the foot of the page. */
export const TRASH_LABEL = "Κάδος";
export const BLANK_OR_EXAMPLE_LABEL = "Ιστότοπος χωρίς πελάτη…";
export const BLANK_OR_EXAMPLE_HINT = "Από το παράδειγμα ιατρείου, έτοιμο πρότυπο, κενός ή αντίγραφο άλλου.";
/** «Νέα καρτέλα πελάτη» of «Πελάτες» makes the contact record only: this one makes the site. */
export const NEW_CLIENT_HINT = "Ιατρός με τα στοιχεία του.";
/** The closed group of «Νέος ιστότοπος» that holds the rare choice, «Τυχαία παραλλαγή» (UXF-29). */
export const MORE_OPTIONS_LABEL = "Περισσότερες επιλογές";
export const LINK_FOLDER_LABEL = "Σύνδεση φακέλου…";
export const LINK_FOLDER_HINT = "Ανοίγει τον φάκελο ενός ιστότοπου μόνο για ανάγνωση: τον βλέπετε, δεν τον αλλάζετε.";

/** The editor of local site `slug`. */
export function siteEditorPath(slug: string): string {
  return `/restoria/sites/${encodeURIComponent(slug)}`;
}

/** A name as the Owner reads it: capitals and spaces at the ends do not make two names different. */
const nameKey = (displayName: string): string => displayName.trim().toLocaleLowerCase("el");

/**
 * Whether a row shows its «Όνομα φακέλου:» line (UXF2-B12-F, B1-28): only when another listed site has the same name,
 * so the folder is what tells them apart. Otherwise the folder is in the name link's tooltip.
 */
export function folderLineShown(site: Pick<SiteSummary, "slug" | "displayName">, sites: readonly Pick<SiteSummary, "slug" | "displayName">[]): boolean {
  const key = nameKey(site.displayName);
  return sites.some((other) => other.slug !== site.slug && nameKey(other.displayName) === key);
}

/** A display name's longest length — `MAX_DISPLAY_NAME_LENGTH` of `./sites` (a test keeps them equal). */
export const MAX_NAME_LENGTH = 80;

export const VERTICAL_LABELS: Readonly<Record<SiteVertical, string>> = { doctor: "Ιατρείο" };

/**
 * The one vertical a new starter or blank site gets: the dialogs offer no choice. (A site of a vertical this engine
 * does not support is listed with the reason it does not open, `unsupported_site` in `./sites.ts`.)
 */
export const NEW_SITE_VERTICAL: SiteVertical = "doctor";

/**
 * A site's line under its name: «Ιατρείο · Από το παράδειγμα ιατρείου». A site that cannot be read (`broken`) has
 * no known origin — its stand-in metadata says «blank» — so it shows the vertical alone. A site of an unsupported
 * vertical shows nothing: its stand-in vertical is not its own, and its reason already says what it is.
 */
export function siteSubtitle(site: Pick<SiteSummary, "vertical" | "source" | "broken">, nameOf: (slug: string) => string | null = () => null): string {
  // Translated on its own: the card shows the joined line, which is no key of its own (one language per mode).
  const vertical = ui(VERTICAL_LABELS[site.vertical]);
  if (!site.broken) return `${vertical} · ${sourceLabel(site.source, nameOf)}`;
  return site.broken === UNSUPPORTED_SITE_SENTENCE ? "" : vertical;
}

/** The origin a demo site made from an intake record keeps in its `site.json` (`source.ref`): its card says «Από φόρμα στοιχείων» (UX-024). */
export const INTAKE_ORIGIN = "intake";

/**
 * The other origins a new preset site keeps in `source.ref` (UXF2-B8-B, B8-02), so its card says which door made it:
 * the client sheet, a quick-start file, the prospect sample, the JSON dialog. Stored values: never renamed.
 */
export const WIZARD_ORIGIN = "wizard";
export const QUICKSTART_ORIGIN = "quickstart";
export const SAMPLE_ORIGIN = "sample";
export const JSON_ORIGIN = "json";

const SITE_ORIGINS = [INTAKE_ORIGIN, WIZARD_ORIGIN, QUICKSTART_ORIGIN, SAMPLE_ORIGIN, JSON_ORIGIN] as const;
export type SiteOrigin = (typeof SITE_ORIGINS)[number];

/** `value` as an origin a create request may name, or `undefined` (any other value is no origin). */
export function siteOriginOf(value: unknown): SiteOrigin | undefined {
  return SITE_ORIGINS.find((origin) => origin === value);
}

/** The card's line for a preset site by its origin; a site made before the origin was kept (`ref` null) says «Από αρχείο πελάτη». */
function presetSourceLabel(ref: string | null): string {
  switch (ref) {
    case INTAKE_ORIGIN:
      return ui("Από φόρμα στοιχείων");
    case WIZARD_ORIGIN:
      return ui("Από τα στοιχεία του πελάτη");
    case QUICKSTART_ORIGIN:
      return ui("Από αρχείο γρήγορης έναρξης");
    case SAMPLE_ORIGIN:
      return ui("Δείγμα ιστότοπου");
    case JSON_ORIGIN:
      return ui("Από αρχείο πελάτη (JSON)");
    default:
      return ui("Από αρχείο πελάτη");
  }
}

/**
 * Where a site came from, as its card says it (DESIGN §4.7). `nameOf` gives the display name of the site a
 * duplicate was copied from, when it is still in the workspace; otherwise its folder name is shown.
 */
export function sourceLabel(source: SiteMeta["source"], nameOf: (slug: string) => string | null = () => null): string {
  switch (source.kind) {
    case "example":
      return ui("Από το παράδειγμα ιατρείου");
    case "starter":
      return ui("Από έτοιμο πρότυπο");
    case "blank":
      return ui("Κενός ιστότοπος");
    case "duplicate":
      return ui("Διπλότυπο του «{name}»", { name: (source.ref && nameOf(source.ref)) || source.ref || "—" });
    case "link":
      return ui("Φάκελος μόνο για ανάγνωση");
    case "preset":
      // A site made before the origin was kept (`ref` null) still says the old line.
      return presetSourceLabel(source.ref);
    case "attached":
      return ui("Υπάρχων ιστότοπος, συνδεδεμένος για επεξεργασία");
  }
}

/** «πριν 3 λεπτά» / «μόλις τώρα» while that reads well (`relativeHistoryDate`), else the date itself. */
export function whenText(iso: string, now: number): string {
  return relativeHistoryDate(iso, now) || ui("στις {date}", { date: formatHistoryDate(iso) });
}

/** «Τελευταία αποθήκευση: πριν 3 λεπτά» — or the date, once it is more than a month old. */
export function lastSavedLabel(iso: string, now: number): string {
  const relative = relativeHistoryDate(iso, now);
  return ui("Τελευταία αποθήκευση: {when}", { when: relative || formatHistoryDate(iso) });
}

/** «Μεταφέρθηκε στον κάδο πριν 3 λεπτά» — or «… στις {date}». */
export function trashedLabel(iso: string, now: number): string {
  return ui("Μεταφέρθηκε στον κάδο {whenText}", { whenText: whenText(iso, now) });
}

/** What a site card offers: a site that cannot open (`broken`) can only go to the trash. */
export type SiteCardAction = "open" | "attach" | "duplicate" | "exportData" | "importData" | "rename" | "delete";

/**
 * A linked read-only folder also offers «Επεξεργασία εδώ…» (plan 36). «Εξαγωγή αρχείου γρήγορης έναρξης…» is for every site that
 * opens; «Ενημέρωση από αρχείο γρήγορης έναρξης…» (an update) only for a site the editor may write, so a linked folder offers export only.
 */
export function siteCardActions(site: Pick<SiteSummary, "broken"> & { readOnly?: boolean }): SiteCardAction[] {
  if (site.broken) return ["delete"];
  return site.readOnly
    ? ["open", "attach", "duplicate", "exportData", "rename", "delete"]
    : ["open", "duplicate", "exportData", "importData", "rename", "delete"];
}

/** The menu labels of those actions (DESIGN §4.7). */
export const SITE_CARD_ACTION_LABELS: Readonly<Record<SiteCardAction, string>> = {
  open: "Άνοιγμα",
  attach: "Επεξεργασία εδώ…",
  duplicate: "Διπλότυπο ιστότοπου…",
  exportData: EXPORT_DATA_LABEL,
  importData: IMPORT_DATA_LABEL,
  rename: "Μετονομασία…",
  // «Μεταφορά στον κάδο…»: it opens the «Μεταφορά στον κάδο» question; only «Άδειασμα κάδου» deletes (UXF2-B8-B, B8-22).
  delete: "Μεταφορά στον κάδο…",
};

/** The row menu's own two hints: the row is one site, and the file has one name, «αρχείο γρήγορης έναρξης» (the Ctrl K hints say «ενός ιστότοπου»). */
const ROW_EXPORT_DATA_HINT = "Τα στοιχεία του ιστότοπου σε αρχείο γρήγορης έναρξης (Word, Excel…).";
const ROW_IMPORT_DATA_HINT = "Ενημερώνει τα στοιχεία του ιστότοπου από αρχείο γρήγορης έναρξης· δείχνει πρώτα τι θα αλλάξει.";

/** The line under a row menu's data-file items: what each does (UXF-28); the other items say it in their names. */
export const SITE_CARD_ACTION_HINTS: Readonly<Partial<Record<SiteCardAction, string>>> = {
  exportData: ROW_EXPORT_DATA_HINT,
  importData: ROW_IMPORT_DATA_HINT,
};

/** Why `name` cannot be a site's display name — the server's own sentence — or `null`. */
export function nameProblem(name: string): string | null {
  const trimmed = name.trim();
  return !trimmed || trimmed.length > MAX_NAME_LENGTH || /[\u0000-\u001f\u007f]/.test(trimmed)
    ? ui("Δώστε ένα όνομα ιστότοπου από 1 έως {maxNameLength} χαρακτήρες, σε μία γραμμή.", { maxNameLength: MAX_NAME_LENGTH })
    : null;
}

export const FOLDER_TAKEN = "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου.";
export const FOLDER_RESERVED_PREFIX = "Το όνομα φακέλου δεν μπορεί να ξεκινά με demo- ή template-.";
export const FOLDER_WINDOWS_NAME = "Αυτό το όνομα φακέλου δεν επιτρέπεται στα Windows· διαλέξτε άλλο.";
export const FOLDER_TOO_SHORT = "Το όνομα φακέλου θέλει τουλάχιστον 2 χαρακτήρες.";
/**
 * A one-letter folder says nothing about the site it holds, and becomes a one-letter repository. Only a new name is
 * refused (the dialogs); the server still opens an existing one-letter folder.
 */
export const MIN_FOLDER_LENGTH = 2;
/** Names Windows keeps for its devices: a folder by one of them cannot be made or opened there. */
export const WINDOWS_DEVICE_NAMES: ReadonlySet<string> = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

/**
 * Why `slug` cannot be a new site's folder name (DESIGN §4.7's sentences), or `null`: its shape, the demo-/
 * template- prefix, a Windows device name, one letter, or a folder `taken` already. The server re-checks all of it
 * for a new name (`newSiteFolderProblem`) except `taken`, which the create itself refuses.
 */
export function folderProblem(slug: string, taken: ReadonlySet<string>): string | null {
  return (
    (WINDOWS_DEVICE_NAMES.has(slug) ? FOLDER_WINDOWS_NAME : null) ??
    slugFormatProblem(slug) ??
    (validateClientSlug(slug).ok ? null : FOLDER_RESERVED_PREFIX) ??
    (slug.length < MIN_FOLDER_LENGTH ? FOLDER_TOO_SHORT : null) ??
    (taken.has(slug) ? FOLDER_TAKEN : null)
  );
}

/**
 * `base`, or — when a site already has that folder — `base-2`, `base-3`, … (cut so the suffix fits the 63
 * characters), so the folder name the New-site dialog derives is free from the start. `""` stays `""`.
 */
export function freeFolderName(base: string, taken: ReadonlySet<string>): string {
  if (!base || !taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = numberedFolderName(base, n);
    if (!taken.has(candidate)) return candidate;
  }
}

/** `base-<n>`, cut so the suffix fits the 63 characters: the names `freeFolderName` tries after `base`. */
export function numberedFolderName(base: string, n: number): string {
  const suffix = `-${n}`;
  return `${base.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/, "")}${suffix}`;
}

/**
 * `folderProblem`'s sentence as the form shows it (UXF-29): a taken folder also gets the next free one, «{folder}-2»,
 * to pick. Translated here, so the form shows it as it is.
 */
export function folderProblemText(slug: string, taken: ReadonlySet<string>): string | null {
  const problem = folderProblem(slug, taken);
  if (problem !== FOLDER_TAKEN) return problem === null ? null : ui(problem);
  return `${ui(problem)} ${ui("Δοκιμάστε «{folder}».", { folder: freeFolderName(slug, taken) })}`;
}

/**
 * The folder error the new-site form shows while it is filled: none while the name is still empty (that field's own
 * error says what is missing, UXF-29) unless the Owner opened the folder field and typed there.
 */
export function shownFolderProblem(state: { name: string; folder: string; folderEdited: boolean; taken: ReadonlySet<string> }): string | null {
  if (!state.name.trim() && !state.folderEdited) return null;
  return folderProblemText(state.folder, state.taken);
}

/** The folder name the dialogs derive, live, from a Greek name: transliterated (`greeklishSlug`) and free. */
export function derivedFolderName(name: string, taken: ReadonlySet<string>): string {
  return freeFolderName(greeklishSlug(name), taken);
}

/** The display name a duplicate starts with: «{name} (διπλότυπο)», cut to fit (the command is «Διπλότυπο ιστότοπου…»). */
export function duplicateName(name: string, existingNames: ReadonlySet<string> = new Set()): string {
  const first = withDuplicateSuffix(name, ui(" (διπλότυπο)"));
  if (!existingNames.has(first)) return first;
  // A second copy of one site must not start with the first copy's name: «… (διπλότυπο 2)», «… 3», …
  for (let n = 2; ; n++) {
    const candidate = withDuplicateSuffix(name, ui(" (διπλότυπο {n})", { n }));
    if (!existingNames.has(candidate)) return candidate;
  }
}

function withDuplicateSuffix(name: string, suffix: string): string {
  return `${name.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
}

/** The soft line under the name field when a site already has this name (not an error: the folder tells them apart). */
export function duplicateNameNotice(name: string, existingNames: readonly string[]): string | null {
  const trimmed = name.trim();
  if (!trimmed || !existingNames.includes(trimmed)) return null;
  return ui("Υπάρχει ήδη ιστότοπος με αυτό το όνομα· θα ξεχωρίζει μόνο από το όνομα φακέλου.");
}

/** A folder name the Owner typed by hand, made into one (capitals, spaces, accents, symbols) as `greeklishSlug` does. */
export function typedFolder(typed: string): string {
  return greeklishSlug(typed.trim());
}

/** «Θα χρησιμοποιηθεί «bad-name».» when typing changed the folder name; `null` when it is already one (or empty). */
export function typedFolderNotice(typed: string): string | null {
  const slug = typedFolder(typed);
  return slug && slug !== typed.trim() ? folderUsedNotice(slug) : null;
}

/** «Θα χρησιμοποιηθεί «{folder}».» */
export function folderUsedNotice(folder: string): string {
  return ui("Θα χρησιμοποιηθεί «{folder}».", { folder });
}

/**
 * The soft line under a folder field typed by hand: what the typed text becomes, or — once leaving the field wrote it
 * back (`changedTo`) — what was made of it. None while the folder is `refused`: «will be used» would contradict its error.
 */
export function typedFolderLine(draft: string, changedTo: string | null, refused: boolean): string | null {
  if (refused) return null;
  return typedFolderNotice(draft) ?? (draft && changedTo === draft ? folderUsedNotice(draft) : null);
}

/** The last segment of a folder path (either slash), for the name a linked folder starts with. */
export function folderBasename(path: string): string {
  return path.trim().replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
}

/** Where a new site starts from, as the New-site dialog offers it (a link has its own dialog). */
export type NewSiteSource = "example" | "starter" | "blank" | "duplicate";

export const NEW_SITE_SOURCES: readonly { value: NewSiteSource; label: string }[] = [
  { value: "example", label: "Παράδειγμα ιατρείου (πλήρες, με δείγματα κειμένων)" },
  { value: "starter", label: "Έτοιμο πρότυπο (βασικές σελίδες, κείμενα προς συμπλήρωση)" },
  { value: "blank", label: "Κενός ιστότοπος (αρχική και νομικές σελίδες)" },
  { value: "duplicate", label: "Διπλότυπο υπάρχοντος ιστότοπου" },
];

/**
 * The submit button of «Νέος ιστότοπος», «Διπλότυπο ιστότοπου» and «Σύνδεση φακέλου» while its request runs: the label stays
 * («Δημιουργία»); the button is `aria-busy` and shows a spinner (the working-button contract, `ui-kit/spinner.tsx`).
 * `busy` stays a parameter so every caller names the state it is in.
 */
export function siteFormSubmitLabel(submitLabel: string, busy: boolean): string {
  void busy;
  return submitLabel;
}

/** After this long without an answer, a create dialog says it is still working (a busy PC, plan 70). */
export const SLOW_REQUEST_MS = 15_000;
/** After this long, it also offers a page reload: the answer may never come, but the server keeps what it made. */
export const STUCK_REQUEST_MS = 60_000;

export type SlowRequestStage = "none" | "slow" | "stuck";

/** How long a create request has run, as the stage its note shows (`SlowRequestNote`). */
export function slowRequestStage(elapsedMs: number): SlowRequestStage {
  if (elapsedMs >= STUCK_REQUEST_MS) return "stuck";
  if (elapsedMs >= SLOW_REQUEST_MS) return "slow";
  return "none";
}

export const SLOW_REQUEST_NOTE = "Ακόμη δουλεύει· ο υπολογιστής φαίνεται απασχολημένος. Δεν χάνεται τίποτα: περιμένετε.";
/**
 * No «Ξανά» on purpose: the first request may still finish, and a second one would then clash with its folder.
 * A reload shows the list as it is, with the new site in it if it was made.
 */
export const STUCK_REQUEST_NOTE =
  "Δεν έχει έρθει ακόμη απάντηση. Περιμένετε ή ανανεώστε τη σελίδα: ό,τι έγινε μένει, και αν ο ιστότοπος φτιάχτηκε, θα είναι στη λίστα «Οι ιστότοποί μου».";
export const RELOAD_PAGE_LABEL = "Ανανέωση σελίδας";

/** The `source` of a create request (`POST /restoria/api/sites`, `parseCreateRequest`) from the dialog's choices. */
export function createSource(
  choice: { source: NewSiteSource; vertical: SiteVertical; from: string } | { source: "link"; path: string },
): CreateSource {
  switch (choice.source) {
    case "example":
      return { kind: "example", name: "doctor" };
    case "starter":
    case "blank":
      return { kind: choice.source, vertical: choice.vertical };
    case "duplicate":
      return { kind: "duplicate", from: choice.from };
    case "link":
      return { kind: "link", path: choice.path.trim() };
  }
}

/** The question of a delete to the trash (UXF-29): it names the trash and the list, and asks no typed name — «Επαναφορά» undoes it. */
export function deleteMessage(name: string): string {
  return ui("Ο ιστότοπος «{name}» θα φύγει από τη λίστα ιστότοπων και θα μεταφερθεί στον κάδο. Μπορείτε να τον επαναφέρετε από τον κάδο.", { name });
}

/** A site's «Μετονομασία…» dialog — the same from its dashboard card and from the editor's File menu. */
export function renameDialog(site: { displayName: string; slug: string }): PromptOptions {
  return {
    title: ui("Μετονομασία του «{name}»", { name: site.displayName }),
    // The public name is never written from here (`lib/sites.ts`, UX-014): the message says where it is.
    message: ui("Αλλάζει μόνο το όνομα στη λίστα. Το όνομα που βλέπουν οι επισκέπτες: Ρυθμίσεις ιστότοπου → Ταυτότητα → Όνομα ιατρείου. Το όνομα φακέλου «{slug}» μένει ίδιο.", { slug: site.slug }),
    label: ui("Όνομα στη λίστα"),
    initialValue: site.displayName,
    confirmLabel: ui("Μετονομασία"),
    validate: nameProblem,
  };
}

/** What the delete dialog of a linked, read-only folder adds: only the link goes to the trash. */
export const LINKED_DELETE_NOTE = "Στον κάδο πηγαίνει μόνο η σύνδεση· ο ίδιος ο φάκελος του αποθετηρίου δεν αγγίζεται ποτέ.";

/**
 * A site's move to the trash — the same from the dashboard's «Μεταφορά στον κάδο…» and the editor's «Μεταφορά ιστότοπου στον κάδο…». It is a plain question, «Μεταφορά στον
 * κάδο» (UXF-29): the trash keeps the site, so nothing is typed; the permanent deletions ask the name instead.
 * Its button is red, like every delete (RS-UI-E05), so «Άκυρο» takes the first focus.
 * A linked read-only folder (`readOnly`) also hears that its repository folder is never touched.
 */
export function deleteDialog(site: { displayName: string; slug: string; readOnly?: boolean }): ConfirmOptions {
  const message = deleteMessage(site.displayName);
  return {
    title: ui("Μεταφορά του «{name}» στον κάδο", { name: site.displayName }),
    message: site.readOnly ? `${ui(LINKED_DELETE_NOTE)} ${message}` : message,
    confirmLabel: ui("Μεταφορά στον κάδο"),
    destructive: true,
  };
}

/** The Open-read-only dialog's description (DESIGN §4.7, verbatim). */
export const LINK_DESCRIPTION =
  "Διαδρομή φακέλου του αποθετηρίου (π.χ. C:\\…\\dr-papadopoulou). Ο φάκελος ανοίγει μόνο για ανάγνωση· δεν γράφεται ποτέ τίποτα σε αυτόν.";

/** The dashboard's first-run sentence (UXF-26): it names «Νέος πελάτης…», the button the box has right under it. */
export const EMPTY_SITES = "Δεν υπάρχει ακόμη ιστότοπος. Ξεκινήστε με «Νέος πελάτης…».";
/** The first-run box's title, over `EMPTY_SITES`. */
export const EMPTY_SITES_TITLE = "Έτοιμοι για τον πρώτο ιστότοπο";
/** The box of a filter that matches no site: its title and the next step. */
export const EMPTY_FILTER_TITLE = "Τίποτα σε αυτό το φίλτρο";
export const EMPTY_FILTER_TEXT = "Δείτε όλους τους ιστοτόπους με «Εμφάνιση όλων».";

/** The dashboard's landmarks (UXF-26): the toolbar's name, the skip link's target and its text. */
export const TOOLBAR_LABEL = "Εντολές";
export const CONTENT_ID = "cp-content";
export const SKIP_LINK_LABEL = "Μετάβαση στο περιεχόμενο";

/** A done action's notice stays this long (UXF-26, RS-UI-E01: the toast's 6 s), then goes; a refusal (an alert) stays until it is closed. */
export const NOTICE_FADE_MS = TOAST_SUCCESS_MS;

/**
 * Milliseconds until a notice goes by itself, or `null` when it stays: a notice with «Επαναφορά» is an offer that
 * must not vanish under the Owner's hand, and the key check's progress line is replaced by the next one.
 */
export function noticeFadeDelay(notice: { readonly undo?: unknown }, checking: boolean): number | null {
  if (notice.undo || checking) return null;
  return NOTICE_FADE_MS;
}

/** The notice after a site went to the trash (its action restores it). */
export function trashedNotice(name: string): string {
  return ui("Ο ιστότοπος «{name}» μεταφέρθηκε στον κάδο.", { name });
}

export function restoredNotice(name: string): string {
  return ui("Ο ιστότοπος «{name}» επανήλθε από τον κάδο.", { name });
}

// Permanent delete from the trash (plan 41): only this computer's copy goes; nothing online is touched.

/** The trash's heading, also its closed line: «Κάδος (3)». */
export function trashHeading(count: number): string {
  return ui("Κάδος ({count})", { count });
}

// The trash's open/close line under its heading is `trashToggleLabel` (the heading is not inside it: a summary is a button).

/** The trash's always-visible line under its heading: a deleted site stays until the Owner deletes it for good (nothing empties it). */
export const TRASH_RETENTION_NOTE = "Οι ιστότοποι μένουν στον κάδο μέχρι να τους διαγράψετε οριστικά.";

/** The trash's toggle says what it does and to what: «Εμφάνιση κάδου (3)» while closed, «Απόκρυψη κάδου» while open. */
export function trashToggleLabel(open: boolean, count: number): string {
  return open ? ui("Απόκρυψη κάδου") : ui("Εμφάνιση κάδου ({count})", { count });
}

/** The two buttons (1–2 words; the rest is in their tooltip and dialog). */
export const DELETE_FOREVER_LABEL = "Οριστική διαγραφή";
export const EMPTY_TRASH_LABEL = "Άδειασμα κάδου";

/** The always-visible line under the trash's heading, also the tooltip of «Άδειασμα κάδου». */
export const TRASH_LOCAL_NOTE =
  "Η οριστική διαγραφή γίνεται μόνο σε αυτόν τον υπολογιστή· το αντίγραφο στο GitHub και ο δημοσιευμένος ιστότοπος στο Cloudflare παραμένουν.";

const NOT_UNDONE = "Αυτό δεν αναιρείται.";
const ONLINE_UNTOUCHED =
  "Ένας δημοσιευμένος ιστότοπος, το αντίγραφό του στο GitHub και το Cloudflare Worker του δεν αγγίζονται· διαγράφεται μόνο από αυτόν τον υπολογιστή.";
/** A linked site's entry is only its link record: the repository folder it names stays as it is. */
const LINKED_FOREVER_NOTE = "Διαγράφεται μόνο η σύνδεση· ο φάκελος του αποθετηρίου δεν αγγίζεται ποτέ.";
const PUBLISHED_STAYS = "Διαγράφεται μόνο από αυτόν τον υπολογιστή. Ο δημοσιευμένος ιστότοπος και το αντίγραφο στο GitHub παραμένουν.";
const LOCAL_ONLY = "Διαγράφεται μόνο από αυτόν τον υπολογιστή.";

/** The «Οριστική διαγραφή» tooltip of one entry: what stays, named when the entry was set up for publishing. */
export function deleteForeverHint(entry: Pick<TrashEntry, "published" | "linked">): string {
  if (entry.linked) return ui(LINKED_FOREVER_NOTE);
  if (entry.published) return ui(PUBLISHED_STAYS);
  return ui(LOCAL_ONLY);
}

/**
 * The question before one entry is removed for good: it asks the site's name (or its folder name), as the unrecoverable
 * step (UXF-29; the move to the trash is the plain one). The confirm button waits for it (`TypeToConfirmDialog`: trimmed,
 * any case, accents and punctuation not asked for).
 */
export function deleteForeverDialog(entry: Pick<TrashEntry, "displayName" | "slug" | "published" | "linked">): TypeToConfirmOptions {
  const parts = [ui("Ο ιστότοπος «{name}» θα διαγραφεί οριστικά από αυτόν τον υπολογιστή.", { name: entry.displayName }), ui(NOT_UNDONE)];
  if (entry.linked) parts.push(ui(LINKED_FOREVER_NOTE));
  parts.push(ui(ONLINE_UNTOUCHED));
  parts.push(ui("Για επιβεβαίωση γράψτε το όνομά του ή το όνομα φακέλου «{slug}»:", { slug: entry.slug }));
  return {
    title: ui("Οριστική διαγραφή του «{name}»", { name: entry.displayName }),
    message: parts.join(" "),
    displayName: entry.displayName,
    folderName: entry.slug,
    confirmLabel: DELETE_FOREVER_LABEL,
  };
}

/** The word that confirms «Άδειασμα κάδου»: an emptied trash has no one name to type. */
export const EMPTY_TRASH_WORD = "ΑΔΕΙΑΣΜΑ";

/** The question before every entry is removed for good: it asks the word `EMPTY_TRASH_WORD`. */
export function emptyTrashDialog(entries: readonly Pick<TrashEntry, "linked">[]): TypeToConfirmOptions {
  const word = ui(EMPTY_TRASH_WORD);
  const parts = [ui("Όλοι οι ιστότοποι του κάδου ({count}) θα διαγραφούν οριστικά από αυτόν τον υπολογιστή.", { count: entries.length }), ui(NOT_UNDONE)];
  if (entries.some((entry) => entry.linked)) parts.push(ui("Για τους συνδεδεμένους φακέλους διαγράφεται μόνο η σύνδεση· οι φάκελοι των αποθετηρίων δεν αγγίζονται ποτέ."));
  parts.push(ui(ONLINE_UNTOUCHED));
  parts.push(ui("Για επιβεβαίωση γράψτε τη λέξη «{word}»:", { word }));
  return { title: EMPTY_TRASH_LABEL, message: parts.join(" "), displayName: word, label: ui("Λέξη επιβεβαίωσης"), confirmLabel: EMPTY_TRASH_LABEL };
}

/** The trash entry of site `slug` (the list is newest first), or `null`: a trashed site's editor address goes to its «Επαναφορά» (UXF-29). */
export function trashEntryForSlug<Entry extends Pick<TrashEntry, "slug">>(trash: readonly Entry[], slug: string): Entry | null {
  return trash.find((entry) => entry.slug === slug) ?? null;
}

/** The notice after one entry was removed for good. */
export function deletedForeverNotice(name: string): string {
  return ui("Διαγράφηκε οριστικά: {name}", { name });
}

/** The notice after «Άδειασμα κάδου» removed everything. */
export const TRASH_EMPTIED = "Ο κάδος άδειασε.";

/** What stayed in the trash because it came in after the question «Άδειασμα κάδου» asked (CP2-01): its names. */
export function newInTrashSentence(entries: readonly Pick<TrashEntry, "displayName">[]): string {
  const names = entries.map((item) => quoted(item.displayName)).join(", ");
  return ui("Μπήκαν στον κάδο μετά την ερώτηση και έμειναν εκεί: {names}.", { names });
}

/** The refusal after «Άδειασμα κάδου» left some entries: their names, and the first one's reason. */
export function keptEntriesProblem(kept: readonly KeptTrashEntry[]): string {
  const names = kept.map((item) => quoted(item.displayName)).join(", ");
  return `${ui("Δεν διαγράφηκαν: {names}.", { names })} ${ui(kept[0]?.message ?? "")}`.trim();
}

/**
 * What the dashboard says after «Άδειασμα κάδου»: an alert when an entry was refused (with the entries that came in
 * after the question, if any), else a notice: the bin is empty, or what stayed because it was never asked about.
 */
export function emptyTrashOutcome(answer: { kept: readonly KeptTrashEntry[]; notListed: readonly Pick<TrashEntry, "displayName">[] }): { problem: string | null; notice: string | null } {
  const stayed = answer.notListed.length > 0 ? newInTrashSentence(answer.notListed) : "";
  if (answer.kept.length > 0) return { problem: `${keptEntriesProblem(answer.kept)} ${stayed}`.trim(), notice: null };
  return { problem: null, notice: stayed === "" ? TRASH_EMPTIED : `${ui(TRASH_EMPTIED)} ${stayed}` };
}

/**
 * Added to «Επαναφορά με άλλο όνομα φακέλου» when the trashed site was set up for publishing (audit 37, E-4): under
 * another folder name it loses its link to its repository and its live site, which keep running.
 */
export function restoreUnlinksNote(slug: string): string {
  return (
    ui("Ο ιστότοπος είχε ρυθμιστεί για δημοσίευση. Με άλλο όνομα φακέλου δεν θα συνδέεται πια με τον δημοσιευμένο ιστότοπο και το αποθετήριό του στο GitHub, που θα συνεχίσουν να λειτουργούν. Για να μείνει συνδεδεμένος, πατήστε «Άκυρο», μεταφέρετε στον κάδο τον ιστότοπο με όνομα φακέλου «{slug}» και επαναφέρετε ξανά αυτόν.", { slug })
  );
}

// One sentence for a rename, the dashboard's and the editor's File menu's (the editor cannot import this file).
export { renamedNotice } from "@/app/admin/host";
