/**
 * The words and the pure rules of the quick-start file's screens (RS-QUICKSTART-FILE, Stream D): the panel in
 * «Νέος πελάτης…», the dialogs, the command-search entries and the row menu's two actions. The screens
 * (`quickstart-panel.tsx`, `quickstart-dialogs.tsx`, `quickstart-site-dialogs.tsx`) only draw what is decided here.
 *
 * Imported by client components: only the contract (`quickstart-types.ts`) and types of server modules
 * (`control-plane-gate.test.ts`). Every Greek text has its English entry in `src/lib/ui-text/en/quickstart-screens.ts`.
 */
import { fileSizeText } from "@/lib/number-format";
import { ui, uiLanguage } from "@/lib/ui-text";
import type { HeaderCommand } from "./dashboard-command-copy";
import {
  FORMAT_EXTENSIONS,
  QUICKSTART_FORMATS,
  QUICKSTART_KIND,
  QUICKSTART_LIMITS,
  TEXT_FORMATS,
  type DesignChoices,
  type DiffField,
  type GroupId,
  type ImportSummary,
  type QuickstartFormat,
  type QuickstartProblem,
  type UpdateApplied,
  type UpdateNothing,
} from "./quickstart-types";
import type { SiteSummary } from "./sites";

// ---- names ----
/** The one Greek name of the feature (`EDITOR_GLOSSARY`). */
export const QUICKSTART_NAME = "Αρχείο γρήγορης έναρξης";
export const QUICKSTART_PANEL_HINT =
  "Ένα αρχείο με τα στοιχεία του πελάτη φτιάχνει ολόκληρο τον ιστότοπο. Κατεβάστε το κενό αρχείο, συμπληρώστε το και φορτώστε το με «Επιλογή αρχείου…».";
/** One name for the blank file everywhere (UXF3-C14-O): the glossary's «Αρχείο γρήγορης έναρξης», blank. */
export const TEMPLATE_BUTTON_LABEL = "Λήψη κενού αρχείου";
export const CONVERT_BUTTON_LABEL = "Μετατροπή…";
export const FORMAT_LABEL = "Μορφή";
/** The «Επιλογές εμφάνισης» tick of the empty template (spec §3, §9): the design group is in the file only when ticked. */
export const DESIGN_TICK_LABEL = "Επιλογές εμφάνισης";
/** Under the tick (UXF2-B12-C, B2-05): what it adds, and what the Doctor's file should do about it. */
export const DESIGN_TICK_HINT = "Προσθέτει στο αρχείο και επιλογές εμφάνισης (χρώματα, γραμματοσειρές). Για τον ιατρό αφήστε το κενό.";
export const DEFAULT_FORMAT: QuickstartFormat = "docx";
/** Where a downloaded blank file went (UXF2-B12-C, B2-31); the client e-mail's «Λήψη κενού αρχείου (.docx)» says only this, its draft already says to attach it. */
export const TEMPLATE_SAVED_AS = "Το κενό αρχείο αποθηκεύτηκε στις λήψεις ως «{file}».";
/** What to do with it, after a download from the quick-start panel or the template dialog. */
export const TEMPLATE_SEND_HINT = "Στείλτε το στον ιατρό (στους «Πελάτες»: «Email» → «Στοιχεία για τον ιστότοπο»).";
export const templateSavedAsSentence = (fileName: string): string => ui(TEMPLATE_SAVED_AS, { file: fileName });
/** The status after a template download (UXF2-B12-C, B2-31): where the file went and what to do with it. */
export function templateSavedSentence(fileName: string): string {
  return `${templateSavedAsSentence(fileName)} ${ui(TEMPLATE_SEND_HINT)}`;
}

// ---- the row menu and the command search ----
export const EXPORT_DATA_LABEL = "Εξαγωγή αρχείου γρήγορης έναρξης…";
/** The update of one site; «Εισαγωγή αρχείου γρήγορης έναρξης…» (`IMPORT_COMMAND_LABEL`) is the new site, so the verb differs (UXF2-B8-A). */
export const IMPORT_DATA_LABEL = "Ενημέρωση από αρχείο γρήγορης έναρξης…";
/** The blank file the doctor fills in: one name in «Περισσότερα», the empty dashboard and the command search (UXF2-B12-E, B1-04; the glossary's name, UXF3-C14-O). */
export const TEMPLATE_COMMAND_LABEL = "Κενό αρχείο γρήγορης έναρξης…";
export const IMPORT_COMMAND_LABEL = "Εισαγωγή αρχείου γρήγορης έναρξης…";
/** «Νέος ιστότοπος…» → «Εισαγωγή φακέλου…» (RS-QS-FOLDER-UI): opens the folder picker at once, then the folder import dialog. */
export const FOLDER_IMPORT_COMMAND_LABEL = "Εισαγωγή φακέλου…";
export const FOLDER_IMPORT_COMMAND_HINT = "Ένας νέος ιστότοπος για κάθε αρχείο γρήγορης έναρξης ενός φακέλου.";
export const CONVERT_COMMAND_LABEL = "Μετατροπή αρχείου γρήγορης έναρξης…";
export const TEMPLATE_COMMAND_HINT = "Κατεβάστε το κενό αρχείο γρήγορης έναρξης που συμπληρώνει ο ιατρός.";
/**
 * Ctrl K still finds the command by its former names, «Φόρμα για τον ιατρό» and «Κενό πρότυπο», which no label shows any
 * more (Greek and English: the search translates labels only, not these words).
 */
export const TEMPLATE_COMMAND_KEYWORDS: readonly string[] = ["Φόρμα για τον ιατρό", "Κενό πρότυπο", "Κενό πρότυπο γρήγορης έναρξης", "Blank quickstart template"];
const IMPORT_COMMAND_HINT = "Φτιάχνει νέο ιστότοπο από ένα συμπληρωμένο αρχείο γρήγορης έναρξης.";
const CONVERT_COMMAND_HINT = "Αλλάζει τη μορφή ή τη γλώσσα των ετικετών ενός αρχείου γρήγορης έναρξης.";
export const EXPORT_COMMAND_HINT = "Κατεβάζει τα στοιχεία ενός ιστότοπου σε αρχείο γρήγορης έναρξης.";
export const IMPORT_DATA_COMMAND_HINT = "Ενημερώνει έναν ιστότοπο από ένα αρχείο γρήγορης έναρξης· δείχνει πρώτα τι θα αλλάξει.";

/** The dialogs the dashboard opens for the quick-start file (`OpenDialog` of `sites-dashboard.tsx`). */
export type QuickstartDialogKind = "quickstartTemplate" | "quickstartImport" | "quickstartConvert" | "siteExport" | "siteUpdate";

/** The fields of a site the commands need to decide who may be offered. */
export type SiteChoice = Pick<SiteSummary, "slug" | "displayName" | "broken" | "readOnly">;

/** Sites whose data can be exported: every site that opens, a linked read-only one too. */
export function exportableSites<T extends Pick<SiteChoice, "broken">>(sites: readonly T[]): T[] {
  return sites.filter((site) => !site.broken);
}

/** Sites a file can update: every site that opens and is not a linked read-only folder (export only). */
export function updatableSites<T extends Pick<SiteChoice, "broken" | "readOnly">>(sites: readonly T[]): T[] {
  return sites.filter((site) => !site.broken && !site.readOnly);
}

/**
 * The five commands of Ctrl K. The two per-site ones open their dialog with a «Ιστότοπος» choice (the row menu fixes
 * the site); with no site they may serve they stay in the list but cannot be chosen.
 */
export function quickstartCommands(sites: readonly SiteChoice[], open: (kind: QuickstartDialogKind) => void): HeaderCommand[] {
  return [
    { id: "quickstartTemplate", label: TEMPLATE_COMMAND_LABEL, hint: TEMPLATE_COMMAND_HINT, keywords: TEMPLATE_COMMAND_KEYWORDS, onSelect: () => open("quickstartTemplate") },
    { id: "quickstartImport", label: IMPORT_COMMAND_LABEL, hint: IMPORT_COMMAND_HINT, onSelect: () => open("quickstartImport") },
    { id: "quickstartConvert", label: CONVERT_COMMAND_LABEL, hint: CONVERT_COMMAND_HINT, onSelect: () => open("quickstartConvert") },
    {
      id: "siteExport",
      label: EXPORT_DATA_LABEL,
      hint: EXPORT_COMMAND_HINT,
      disabled: exportableSites(sites).length === 0,
      onSelect: () => open("siteExport"),
    },
    {
      id: "siteUpdate",
      label: IMPORT_DATA_LABEL,
      hint: IMPORT_DATA_COMMAND_HINT,
      disabled: updatableSites(sites).length === 0,
      onSelect: () => open("siteUpdate"),
    },
  ];
}

// ---- formats ----
/** A format as the choice shows it. Most names are the same in both languages; only the plain-text one is a word. */
export function formatLabel(format: QuickstartFormat): string {
  switch (format) {
    case "docx":
      return "Word (.docx)";
    case "odt":
      return "OpenDocument Text (.odt)";
    case "xlsx":
      return "Excel (.xlsx)";
    case "ods":
      return "OpenDocument Spreadsheet (.ods)";
    case "xls":
      return "Excel 97–2003 (.xls)";
    case "pdf":
      return "PDF (.pdf)";
    case "txt":
      return ui("Κείμενο (.txt)");
    case "yaml":
      return "YAML (.yaml)";
    default:
      return `${format.toUpperCase()} (.${format})`;
  }
}

export const FORMAT_CHOICES: readonly QuickstartFormat[] = QUICKSTART_FORMATS;

/** The picker's `accept`: every data format, the zip of a file with its photos, and the photos themselves. */
export const DATA_FILE_ACCEPT = [...QUICKSTART_FORMATS.flatMap((format) => FORMAT_EXTENSIONS[format]), ".zip"].join(",");
export const PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp";

// ---- sizes and picked files ----
/** «25 MB», «1,5 MB» (English: «1.5 MB») → the one size format of the editor (`@/lib/number-format`, UXF-11). */
export function formatSize(bytes: number): string {
  return fileSizeText(bytes, uiLanguage());
}

/** A file as the picking rules see it (a browser `File` has these fields). */
export interface PickedItem {
  readonly name: string;
  readonly size: number;
  /** A folder pick: `folder/photos/a.jpg`. */
  readonly webkitRelativePath?: string;
}

export interface ChosenFiles<T extends PickedItem> {
  /** «Επιλογή αρχείου…»: the data file, or a .zip. */
  readonly main: T | null;
  /** «Επιλογή φακέλου…»: every file of the folder. */
  readonly folder: readonly T[];
  /** «Προσθήκη φωτογραφιών…». */
  readonly photos: readonly T[];
}

/** One data file of a folder that holds several: it becomes one new site, with the photos that go with it only. */
export interface BatchEntry<T extends PickedItem> {
  readonly file: T;
  /** The top-level .zip named like the data file: its photos go with this site only. */
  readonly zip: T | null;
  readonly photos: T[];
  /** Full sentences: why this file cannot be sent. The batch skips it and names it; the other files still go. */
  readonly problems: string[];
}

export interface ArrangedUpload<T extends PickedItem> {
  /** The data file; a .zip picked alone goes here too (the zip holds the data file and `photos/`). Empty in a batch. */
  readonly file: T | null;
  /** A .zip picked beside a data file: its photos. In a batch it is only listed: it is never sent. */
  readonly zip: T | null;
  /** Every photo picked (in a batch, listed for the person; each entry holds the ones it sends). */
  readonly photos: T[];
  /** The folder's data files, one entry each, when the import takes a folder as a batch (`allowBatch`); else empty. */
  readonly batch: BatchEntry<T>[];
  /** Full sentences: what cannot be sent, and why. */
  readonly problems: string[];
  /** Full sentences that only inform: what was decided for the person. They never stop the upload. */
  readonly notes: string[];
}

const PHOTO_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const extensionOf = (name: string) => name.slice(name.lastIndexOf(".")).toLowerCase();
const isPhotoName = (name: string) => PHOTO_EXTENSIONS.includes(extensionOf(name));
const isDataName = (name: string) => QUICKSTART_FORMATS.some((format) => FORMAT_EXTENSIONS[format].includes(extensionOf(name)));
const isZipName = (name: string) => extensionOf(name) === ".zip";
/** The plain-text formats: the server reads them with the smaller `maxTextBytes`. */
const isTextName = (name: string) => TEXT_FORMATS.some((format) => FORMAT_EXTENSIONS[format].includes(extensionOf(name)));
const isTopLevel = (item: PickedItem) => (item.webkitRelativePath ?? "").split("/").filter(Boolean).length <= 2;

export const FILE_TOO_LARGE = "Το αρχείο {name} είναι μεγαλύτερο από {size}.";
export const TOO_MANY_PHOTOS = "Οι φωτογραφίες είναι περισσότερες από {count}.";
export const BODY_TOO_LARGE = "Τα αρχεία μαζί είναι μεγαλύτερα από {size}.";
const SECOND_DATA_FILE = "Ο φάκελος έχει περισσότερα από ένα αρχεία γρήγορης έναρξης· χρησιμοποιείται το {name}.";
const SAME_PHOTO_NAME = "Δύο φωτογραφίες λέγονται {name}· στέλνεται η πρώτη.";
/** The browser could not read a picked file (moved, deleted or locked after it was chosen). */
export const FILE_UNREADABLE = "Το αρχείο δεν διαβάζεται· επιλέξτε το ξανά.";
const NO_DATA_FILE = "Δεν επιλέχθηκε αρχείο γρήγορης έναρξης.";

/** Whether a text is a quick-start .json (its `kind` says so), not a client file: parsed only far enough to read that. */
export function isQuickstartJsonText(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && (parsed as { kind?: unknown }).kind === QUICKSTART_KIND;
  } catch {
    return false;
  }
}

/** What the server would refuse by size in one upload: its data file (or zip), the zip beside it and its photos. */
function sizeProblems<T extends PickedItem>(file: T | null, zip: T | null, photos: readonly T[]): string[] {
  const problems: string[] = [];
  const { maxFileBytes, maxTextBytes, maxZipBytes, maxPhotoBytes, maxPhotos, maxBodyBytes } = QUICKSTART_LIMITS;
  const dataLimitOf = (item: T) => (isTextName(item.name) ? maxTextBytes : maxFileBytes);
  const limitOf = (item: T) => (isZipName(item.name) ? maxZipBytes : item === file ? dataLimitOf(item) : maxPhotoBytes);
  for (const item of [file, zip, ...photos]) {
    if (item && item.size > limitOf(item)) problems.push(ui(FILE_TOO_LARGE, { name: item.name, size: formatSize(limitOf(item)) }));
  }
  if (photos.length > maxPhotos) problems.push(ui(TOO_MANY_PHOTOS, { count: maxPhotos }));
  // The body is base64 inside JSON: a third larger than the files.
  const total = [file, zip, ...photos].reduce((sum, item) => sum + (item?.size ?? 0), 0);
  if (Math.ceil((total * 4) / 3) > maxBodyBytes) problems.push(ui(BODY_TOO_LARGE, { size: formatSize(Math.floor((maxBodyBytes * 3) / 4)) }));
  return problems;
}

// ---- a folder of several data files ----
/** A folder with at least this many top-level data files, and no data file picked by hand, imports one site per file (`minBatchFiles` lowers it). */
const MIN_BATCH_FILES = 2;
export const BATCH_FILES_NOTE = "Ο φάκελος έχει {count} αρχεία γρήγορης έναρξης· κάθε αρχείο γίνεται ξεχωριστός νέος ιστότοπος.";
export const BATCH_FILES_NOTE_ONE = "Ο φάκελος έχει 1 αρχείο γρήγορης έναρξης· γίνεται νέος ιστότοπος.";
export const BATCH_PHOTOS_NOTE =
  "Κάθε φωτογραφία στέλνεται μόνο με το αρχείο γρήγορης έναρξης που έχει το όνομά του στην αρχή της (dr-a.json → dr-a-portrait.jpg), στον υποφάκελό του (dr-a/portrait.jpg) ή στο .zip με το ίδιο όνομα (dr-a.zip)· οι υπόλοιπες φωτογραφίες και τα άλλα .zip δεν στέλνονται.";

/** Characters that may follow a data file's name in the name of its photos: `dr-a` owns `dr-a.jpg`, `dr-a-portrait.jpg`, `dr-a_1.png`. */
const NAME_SEPARATORS = ["-", "_", ".", " "];
/** An owner by folder name beats any owner by file name: it is the more deliberate choice. */
const FOLDER_MATCH_BONUS = 1000;
const baseNameOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? name.slice(0, dot) : name).toLowerCase();
};
/** The folders between the picked folder and the file («dr/a/p.jpg» → «a»); none for a photo added by itself. */
const subfoldersOf = (item: PickedItem) =>
  (item.webkitRelativePath ?? "")
    .split("/")
    .filter(Boolean)
    .slice(1, -1)
    .map((part) => part.toLowerCase());

/** How strongly `photo` belongs to the data file named `dataBase` (a base name, lower case): 0 = not at all. */
function ownerScore(photo: PickedItem, dataBase: string): number {
  if (subfoldersOf(photo).includes(dataBase)) return FOLDER_MATCH_BONUS + dataBase.length;
  const photoBase = baseNameOf(photo.name);
  const named = photoBase === dataBase || NAME_SEPARATORS.some((separator) => photoBase.startsWith(`${dataBase}${separator}`));
  return named ? dataBase.length : 0;
}

/**
 * One entry per data file, in name order (so the sites are made in a fixed order). A photo goes with one data file
 * only: the one whose name starts its name or whose name its subfolder has, the longest name winning, the first on a
 * tie. Sending every photo with every file would send the folder's photos once per site and break the body limit
 * (`QUICKSTART_LIMITS.maxBodyBytes`); a photo that no data file claims is not sent. A top-level .zip named like a data
 * file goes with that file only; any other .zip is not sent.
 */
function arrangeBatch<T extends PickedItem>(dataFiles: readonly T[], photoItems: readonly T[], zipItems: readonly T[], notes: string[]): BatchEntry<T>[] {
  const ordered = [...dataFiles].sort((first, second) => first.name.localeCompare(second.name, "en", { numeric: true }));
  const bases = ordered.map((item) => baseNameOf(item.name));
  const photosOf: T[][] = ordered.map(() => []);
  for (const photo of photoItems) {
    const scores = bases.map((base) => ownerScore(photo, base));
    const best = Math.max(...scores);
    if (best > 0) photosOf[scores.indexOf(best)].push(photo);
  }
  return ordered.map((file, index) => {
    const seen = new Set<string>();
    const photos: T[] = [];
    for (const photo of photosOf[index]) {
      if (seen.has(photo.name)) {
        notes.push(ui(SAME_PHOTO_NAME, { name: photo.name }));
        continue;
      }
      seen.add(photo.name);
      photos.push(photo);
    }
    const zip = zipItems.find((candidate) => baseNameOf(candidate.name) === bases[index]) ?? null;
    return { file, zip, photos, problems: sizeProblems(file, zip, photos) };
  });
}

/**
 * Sorts what the person picked into the upload's three slots and finds what the server would refuse by size, so the
 * dialog says it before anything is read. Photos keep file names only (the browser never sends a path).
 *
 * `allowBatch` (the import dialog only): a folder with two or more top-level data files (`minBatchFiles`, when given)
 * and no data file picked by hand is a batch, `batch` holds one entry per data file and `file` stays empty. Without it (convert, update) the first
 * data file is used and a note says so, as ever. Data files deeper in the folder are never counted.
 */
export function arrangeUpload<T extends PickedItem>(chosen: ChosenFiles<T>, options: { allowBatch?: boolean; minBatchFiles?: number } = {}): ArrangedUpload<T> {
  const problems: string[] = [];
  const notes: string[] = [];
  const folderData = chosen.folder.filter((item) => isTopLevel(item) && isDataName(item.name));
  const folderZip = chosen.folder.find((item) => isTopLevel(item) && isZipName(item.name)) ?? null;
  const isBatch = options.allowBatch === true && !chosen.main && folderData.length >= (options.minBatchFiles ?? MIN_BATCH_FILES);
  // A data file picked by hand wins, so the folder's choice is not worth a word.
  if (folderData.length > 1 && !chosen.main && !isBatch) notes.push(ui(SECOND_DATA_FILE, { name: folderData[0].name }));

  let file: T | null = null;
  let zip: T | null = null;
  const main = chosen.main && isZipName(chosen.main.name) ? null : chosen.main;
  const mainZip = chosen.main && isZipName(chosen.main.name) ? chosen.main : null;
  file = isBatch ? null : (main ?? folderData[0] ?? null);
  zip = mainZip ?? folderZip;
  // A zip alone is the whole upload: it holds the data file next to its `photos/`.
  if (!file && zip && !isBatch) {
    file = zip;
    zip = null;
  }

  const photos: T[] = [];
  const seen = new Set<string>();
  for (const item of [...chosen.folder, ...chosen.photos]) {
    if (!isPhotoName(item.name)) continue;
    if (seen.has(item.name)) {
      // A batch says it per data file (`arrangeBatch`): two folders may each hold their own `portrait.jpg`.
      if (!isBatch) notes.push(ui(SAME_PHOTO_NAME, { name: item.name }));
      continue;
    }
    seen.add(item.name);
    photos.push(item);
  }

  if (isBatch) {
    notes.push(folderData.length === 1 ? ui(BATCH_FILES_NOTE_ONE) : ui(BATCH_FILES_NOTE, { count: folderData.length }));
    if (photos.length > 0 || zip) notes.push(ui(BATCH_PHOTOS_NOTE));
    const photoItems = [...chosen.folder, ...chosen.photos].filter((item) => isPhotoName(item.name));
    const zipItems = chosen.folder.filter((item) => isTopLevel(item) && isZipName(item.name));
    return { file, zip, photos, batch: arrangeBatch(folderData, photoItems, zipItems, notes), problems, notes };
  }
  problems.push(...sizeProblems(file, zip, photos));
  return { file, zip, photos, batch: [], problems, notes };
}

/** Whether the picks can be sent: a data file (or a batch of them) and nothing the size rules refuse. */
export function uploadReady<T extends PickedItem>(arranged: ArrangedUpload<T>): boolean {
  return (arranged.file !== null || arranged.batch.length > 0) && arranged.problems.length === 0;
}

/**
 * Whether the import dialog checks the picked file by itself now (UXF-02): once per pick, for a single file that is
 * ready, while nothing else runs. A folder of several files keeps its own «Έλεγχος αρχείων» button.
 */
export function autoCheckDue<Picked>(state: { ready: boolean; isBatch: boolean; busy: boolean; chosen: Picked; lastChecked: Picked | null }): boolean {
  if (!state.ready || state.isBatch || state.busy) return false;
  return state.chosen !== state.lastChecked;
}

/**
 * Runs `check` when `autoCheckDue` says so and remembers the pick it ran for, so one pick starts one check however
 * often the dialog draws again. Returns whether a check was started.
 */
export function startAutoCheck<Picked>(
  state: { ready: boolean; isBatch: boolean; busy: boolean; chosen: Picked },
  lastChecked: { current: Picked | null },
  check: () => void,
): boolean {
  if (!autoCheckDue({ ...state, lastChecked: lastChecked.current })) return false;
  lastChecked.current = state.chosen;
  check();
  return true;
}

/** An answer belongs to the pick it was asked for: when the Owner picked again meanwhile, it is dropped (UXF-02 review). */
export function answerIsCurrent<Picked>(askedFor: Picked, currentPick: Picked): boolean {
  return askedFor === currentPick;
}

/** The sentence under the picker while no data file is chosen yet. */
export const noDataFileSentence = () => ui(NO_DATA_FILE);

/** Under the update dialog's picker while nothing is picked: why there is no button yet (UXF2-B12-C, B2-14). */
export const CHOOSE_FILE_FIRST = "Διαλέξτε πρώτα ένα αρχείο.";

// ---- the import dialog of a folder with several data files (`quickstart-batch.ts`) ----
export const BATCH_CHECK_BUTTON = "Έλεγχος αρχείων";
export const BATCH_CHECKING = "Έλεγχος αρχείου {current} / {total}…";
export const BATCH_CREATING = "Δημιουργία ιστότοπου {current} / {total}…";
export const BATCH_FOUND = "{ready} από {total} αρχεία γίνονται ιστότοποι· τα υπόλοιπα παραλείπονται.";
export const BATCH_FOUND_ONE = "1 από τα {total} αρχεία γίνεται ιστότοπος· τα υπόλοιπα παραλείπονται.";
export const BATCH_FOUND_NONE = "Κανένα αρχείο δεν γίνεται ιστότοπος.";
export const BATCH_FOUND_ALL = "Και τα {total} αρχεία γίνονται ιστότοποι.";
export const BATCH_CREATE_BUTTON = "Δημιουργία {count} ιστοτόπων";
export const BATCH_DONE = "Δημιουργήθηκαν {made} από τους {total} ιστοτόπους.";
export const BATCH_DONE_ONE = "Δημιουργήθηκε 1 από τους {total} ιστοτόπους.";
export const BATCH_DONE_SINGLE = "Δημιουργήθηκε ο ιστότοπος.";
export const BATCH_FAILED_SINGLE = "Ο ιστότοπος δεν δημιουργήθηκε.";
export const BATCH_STOPPING = "Η δημιουργία θα σταματήσει μετά τον ιστότοπο που δημιουργείται τώρα.";
export const BATCH_STOPPED = "Η δημιουργία σταμάτησε.";
export const BATCH_NOT_MADE = "Δεν δημιουργήθηκε· η δημιουργία σταμάτησε πριν φτάσει σε αυτό.";
export const BATCH_COLUMN_FILE = "Αρχείο";
export const BATCH_COLUMN_STATUS = "Κατάσταση";
export const BATCH_COLUMN_TICK = "Δημιουργία";
export const BATCH_WILL_CREATE = "Θα δημιουργηθεί";
export const BATCH_SKIPPED = "Παραλείπεται";
export const BATCH_DUPLICATE_SITE = "Υπάρχει ήδη ιστότοπος «{name}»· δεν φτιάχνεται δεύτερος. Για ενημέρωσή του: «Ενημέρωση από αρχείο γρήγορης έναρξης…» στο ⋯ της γραμμής του.";
export const BATCH_EMPTY_FILE = "Το αρχείο δεν έχει όνομα ιατρού· παραλείπεται.";
export const BATCH_UNTICKED = "Δεν επιλέχθηκε.";
/** The dialog «Νέος ιστότοπος…» → «Εισαγωγή φακέλου…» opens: the same import dialog, on a folder picked at once. */
export const FOLDER_IMPORT_DIALOG_TITLE = "Εισαγωγή φακέλου";
export const FOLDER_IMPORT_DESCRIPTION =
  "Κάθε αρχείο γρήγορης έναρξης του φακέλου γίνεται νέος ιστότοπος, πρόχειρο που δεν δημοσιεύεται. Ελέγξτε τη λίστα, αποεπιλέξτε ό,τι δεν θέλετε και πατήστε «Δημιουργία».";
export const BATCH_SKIPPED_COUNT = "Παραλείφθηκαν {count} αρχεία· ο λόγος για το καθένα είναι στη λίστα.";
export const BATCH_SKIPPED_ONE = "Παραλείφθηκε 1 αρχείο· ο λόγος είναι στη λίστα.";
export const BATCH_CREATED = "Δημιουργήθηκε";
export const BATCH_FAILED = "Απέτυχε";

// ---- problems ----
const SEVERITY_ERROR = "Σφάλμα";
const SEVERITY_WARNING = "Προειδοποίηση";
export const CANNOT_IMPORT = "Το αρχείο δεν μπορεί να εισαχθεί.";

/** «Σφάλμα» or «Προειδοποίηση»: a word besides the colour (never colour alone). */
export function severityWord(problem: Pick<QuickstartProblem, "severity">): string {
  return ui(problem.severity === "refusal" ? SEVERITY_ERROR : SEVERITY_WARNING);
}

/** One problem as a line: its sentence, then where it is («Φύλλο «Υπηρεσίες», γραμμή 4»). The server wrote both in the editor language. */
export function problemLine(problem: Pick<QuickstartProblem, "message" | "where">): string {
  return problem.where ? `${problem.message} (${problem.where})` : problem.message;
}

export const refusals = (problems: readonly QuickstartProblem[]) => problems.filter((problem) => problem.severity === "refusal");

export const REFUSAL_TEMPLATE_HINT = "Αν το αρχείο δεν φτιάχτηκε από το κενό αρχείο γρήγορης έναρξης, κατεβάστε το κενό αρχείο και στείλτε το στον ιατρό.";
export const REFUSAL_TEMPLATE_BUTTON = "Κενό αρχείο γρήγορης έναρξης…";

/**
 * The line under a refusal list that only says required items are missing (UXF2-B12-C, B2-15): the file is probably not
 * the quick-start template at all, so the way forward is the template. `null` when any refusal is another kind.
 */
export function refusalHelp(problems: readonly QuickstartProblem[]): string | null {
  const blocking = refusals(problems);
  if (blocking.length === 0 || blocking.some((problem) => problem.code !== "required_missing" && problem.code !== "no_template_values")) return null;
  return ui(REFUSAL_TEMPLATE_HINT);
}
export const warningsOf = (problems: readonly QuickstartProblem[]) => problems.filter((problem) => problem.severity === "warning");

// ---- the import's summary ----
export const GROUP_LABELS: Readonly<Record<GroupId, string>> = {
  doctor: "Ιατρός",
  practice: "Ιατρείο",
  contact: "Επικοινωνία",
  hours: "Ωράριο",
  services: "Υπηρεσίες",
  about: "Σπουδές και εμπειρία",
  faq: "Συχνές ερωτήσεις",
  reviews: "Κριτικές",
  media: "Πολυμέσα",
  gallery: "Φωτογραφίες",
  links: "Σύνδεσμοι",
  booking: "Ραντεβού",
  newsletter: "Ενημερωτικό δελτίο",
  forms: "Φόρμα επικοινωνίας",
  seo: "Αναζήτηση Google",
  legal: "Νομικά στοιχεία",
  announcement: "Ανακοίνωση",
  site: "Ιστότοπος",
  handover: "Παράδοση",
  design: "Επιλογές εμφάνισης",
};

/**
 * The look choices of a design: every key of `DesignChoices` but the seed (typed so a new key must be listed here).
 * `true` = picked at random when the file leaves it empty; `false` = never random (corners, buttons, menu bar and
 * motion keep the theme kit's value, motion «calm» for a new site), so the summary's «x από y … τυχαία» counts only
 * the random ones.
 */
const LOOK_KEY_SET: Record<Exclude<keyof DesignChoices, "seed">, boolean> = {
  style: true,
  palette: true,
  fonts: true,
  home: true,
  about: true,
  services: true,
  contact: true,
  phoneMenu: true,
  corners: false,
  buttons: false,
  menuBar: false,
  motion: false,
  photoFrame: false,
  sectionBackground: false,
  sectionFocus: false,
  enterExtra: false,
};
export const DESIGN_LOOK_KEYS = (Object.keys(LOOK_KEY_SET) as (keyof typeof LOOK_KEY_SET)[]).filter((key) => LOOK_KEY_SET[key]);

/** The photos row's hint when the file names photos that did not arrive (UXF2-B12-C, B2-06). */
export const PHOTOS_MISSING_HINT = "Προσθέστε τις με «Προσθήκη φωτογραφιών…» ή «Επιλογή φακέλου…» πριν από τη «Δημιουργία ιστότοπου».";

interface SummaryRow {
  readonly label: string;
  readonly value: string;
  /** One short line under the value, for a row whose word needs it. */
  readonly hint?: string;
}

/** How many of the look choices the file fixed (the others are picked at random, as always); the seed is not one. */
function designChosenCount(design: DesignChoices): number {
  return DESIGN_LOOK_KEYS.filter((key) => design[key] !== undefined && design[key] !== "").length;
}

export function designSentence(design: DesignChoices): string {
  const chosen = designChosenCount(design);
  if (chosen === 0) return ui("Όλες θα γίνουν τυχαία.");
  return ui("{chosen} από {total} ορίστηκαν· οι υπόλοιπες γίνονται τυχαία.", { chosen, total: DESIGN_LOOK_KEYS.length });
}

/** The summary the dialog shows before «Δημιουργία ιστότοπου»: who, what was found and how the design is decided. */
export function summaryRows(summary: ImportSummary): SummaryRow[] {
  const languages = summary.locales.length > 1 ? ui("Ελληνικά και Αγγλικά") : ui("Μόνο ελληνικά");
  const counts = (Object.keys(GROUP_LABELS) as GroupId[])
    .filter((group) => (summary.counts[group] ?? 0) > 0 && group !== "design")
    .map((group) => `${ui(GROUP_LABELS[group])}: ${summary.counts[group]}`)
    .join(" · ");
  const photos = ui("{found} βρέθηκαν, {missing} λείπουν", { found: summary.photosFound, missing: summary.photosMissing });
  const seedRow: SummaryRow[] = summary.design.seed === undefined ? [] : [{ label: ui("Παραλλαγή εμφάνισης"), value: String(summary.design.seed), hint: ui("Ίδιος αριθμός, ίδια εμφάνιση.") }];
  return [
    { label: ui("Ιατρός"), value: summary.doctorName },
    { label: ui("Ειδικότητα"), value: summary.specialty },
    { label: ui("Γλώσσες"), value: languages },
    { label: ui("Περιεχόμενο"), value: counts || "—" },
    { label: ui("Φωτογραφίες"), value: photos, ...(summary.photosMissing > 0 ? { hint: ui(PHOTOS_MISSING_HINT) } : {}) },
    { label: ui("Επιλογές εμφάνισης"), value: designSentence(summary.design) },
    ...seedRow,
  ];
}

// ---- the update's review ----
/** A review row's identity: a field's key with its language. */
export function diffRowId(field: Pick<DiffField, "key" | "locale">): string {
  return field.locale ? `${field.key}@${field.locale}` : field.key;
}

/** One row of «Κενά στο αρχείο»: a field with all its languages, ticked (or not) as one. */
interface EmptiedGroup {
  /** The field's key: the tick's identity, and what `clear` sends. */
  readonly key: string;
  readonly title: string;
  /** The value now on the site, one line per language («EL: …»); one plain line when the field has no language. */
  readonly values: string[];
}

/** The emptied fields grouped by key, in the order the keys first appear. */
export function emptiedGroups(emptied: readonly DiffField[]): EmptiedGroup[] {
  const byKey = new Map<string, DiffField[]>();
  for (const field of emptied) byKey.set(field.key, [...(byKey.get(field.key) ?? []), field]);
  return [...byKey].map(([key, fields]) => {
    const locales = fields.flatMap((field) => (field.locale ? [field.locale.toUpperCase()] : []));
    return {
      key,
      title: locales.length > 0 ? `${fields[0].label} (${locales.join(", ")})` : fields[0].label,
      values: fields.map((field) => (field.locale ? `${field.locale.toUpperCase()}: ${field.before}` : field.before)),
    };
  });
}

/** The keys to send as `clear`: the ticked keys that are in the list, once each. */
export function clearKeys(emptied: readonly DiffField[], ticked: ReadonlySet<string>): string[] {
  return emptiedGroups(emptied)
    .map((group) => group.key)
    .filter((key) => ticked.has(key));
}

/** What an apply answer means: a version was saved, or the file changed nothing (an `ok` answer with no revision). */
export function appliedOutcome(answer: UpdateApplied | UpdateNothing): "applied" | "nothing" {
  return "revision" in answer && typeof answer.revision === "number" ? "applied" : "nothing";
}

export const FOLDER_EXISTS = "Ο φάκελος υπάρχει ήδη.";

/** The check found the proposed folder already on disk: said while the folder field still holds that name. */
export function folderExistsProblem(proposed: { folder: string; folderExists: boolean }, folder: string): string | null {
  return proposed.folderExists && folder === proposed.folder ? FOLDER_EXISTS : null;
}

/** Whether a preview has nothing the person could apply. */
export function diffIsEmpty(diff: {
  changed: readonly unknown[];
  added: readonly unknown[];
  emptied: readonly unknown[];
  addedPlaces: readonly unknown[];
  removedPlaces: readonly unknown[];
}): boolean {
  return [diff.changed, diff.added, diff.emptied, diff.addedPlaces, diff.removedPlaces].every((list) => list.length === 0);
}

/** The label of a row in the review: the field's name, and its language when it has one. */
export function fieldTitle(field: Pick<DiffField, "label" | "locale">): string {
  return field.locale ? `${field.label} (${field.locale.toUpperCase()})` : field.label;
}
