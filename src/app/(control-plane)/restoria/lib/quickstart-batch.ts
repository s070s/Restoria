/**
 * The rules of the import of a folder with several data files (RS-QS-FOLDER-17): what each file's check says about the
 * site it would make, which folder name each site gets, and what a finished batch tells. The screen
 * (`quickstart-batch.tsx`) only draws what is decided here; the words are in `quickstart-copy.ts`.
 *
 * Imported by client components: only the contract (`quickstart-types.ts`) and pure libs.
 */
import { ui } from "@/lib/ui-text";
import { FOLDER_TAKEN, folderProblem, nameProblem, numberedFolderName } from "./dashboard-copy";
import {
  BATCH_CREATE_BUTTON,
  BATCH_DONE,
  BATCH_DONE_ONE,
  BATCH_DONE_SINGLE,
  BATCH_DUPLICATE_SITE,
  BATCH_EMPTY_FILE,
  BATCH_FAILED_SINGLE,
  BATCH_FOUND,
  BATCH_FOUND_ALL,
  BATCH_FOUND_NONE,
  BATCH_FOUND_ONE,
  BATCH_SKIPPED_COUNT,
  BATCH_SKIPPED_ONE,
  BATCH_STOPPED,
  CANNOT_IMPORT,
  folderExistsProblem,
  problemLine,
  refusals,
  warningsOf,
} from "./quickstart-copy";
import type { ImportCheck } from "./quickstart-types";

/** One data file of the folder, after its check: a site it would make, or the reasons it is skipped. */
export interface BatchRow {
  readonly fileName: string;
  readonly doctorName: string;
  readonly listName: string;
  /** The folder name the site will get (`assignBatchFolders`); the file's own proposal until then. */
  readonly folder: string;
  /** The check saw the proposed folder on disk already. */
  readonly folderExists: boolean;
  /** Full sentences; none means the site can be made. */
  readonly problems: readonly string[];
  /** The check's warnings, as the single import lists them: the site is made, these say what is off in the file. */
  readonly warnings: readonly string[];
}

/** One site of the batch after its creation was tried. */
export type BatchOutcome = {
  readonly fileName: string;
  readonly listName: string;
  readonly folder: string;
} & ({ readonly ok: true; readonly slug: string; readonly editorUrl: string } | { readonly ok: false; readonly message: string });

export const isCreatable = (row: BatchRow): boolean => row.problems.length === 0;

/** The rows that will be made: the creatable ones the person did not untick (`unticked` holds file names), in order. */
export function tickedRows(rows: readonly BatchRow[], unticked: ReadonlySet<string>): BatchRow[] {
  return rows.filter((row) => isCreatable(row) && !unticked.has(row.fileName));
}

/** A file that is not checked or whose check failed: named in the list with its reasons, never created. */
export function skippedRow(fileName: string, problems: readonly string[]): BatchRow {
  return { fileName, doctorName: "", listName: "", folder: "", folderExists: false, problems, warnings: [] };
}

/** The row a file's check makes: the site it would create, or the refusals that skip it. */
export function rowFromCheck(fileName: string, check: ImportCheck): BatchRow {
  if (!check.ok) {
    const reasons = refusals(check.problems).map(problemLine);
    return skippedRow(fileName, reasons.length > 0 ? reasons : [ui(CANNOT_IMPORT)]);
  }
  // A site is named after its doctor: a file without one would make a site with no name to list it by.
  if (!check.summary?.doctorName?.trim()) return skippedRow(fileName, [ui(BATCH_EMPTY_FILE)]);
  return {
    fileName,
    doctorName: check.summary.doctorName,
    listName: check.proposed.listName,
    folder: check.proposed.folder,
    folderExists: check.proposed.folderExists,
    problems: [],
    warnings: warningsOf(check.problems).map(problemLine),
  };
}

const NO_FOLDERS: ReadonlySet<string> = new Set();

/**
 * Decides the folder name of every creatable row, in order. The k-th file of the batch that proposes one name gets that
 * name for k = 1 and `-2`, `-3`, … by its position for k > 1 (never "the next free one"), so a folder run again after a
 * partial failure gives every file the name it had. A file whose name (the proposal, or the numbered one) is a site
 * already (`taken`) or, for the proposal, is on disk (`folderExists`) is skipped with the single import's sentence, so
 * the rerun makes only the missing sites. A name or folder name the editor would refuse for a new site skips the row
 * with that sentence, like any other problem. A list name an existing site has (`existingNames`) skips the row too: no
 * second site for the same doctor (the batch has no update). A numbered name on disk is not known here: its creation fails, for that
 * row alone, with the server's sentence.
 */
export function assignBatchFolders(rows: readonly BatchRow[], taken: ReadonlySet<string>, existingNames: ReadonlySet<string> = NO_FOLDERS): BatchRow[] {
  // Every file that asks for a name counts, even one skipped later, so a position never depends on what a rerun finds.
  const askedSoFar = new Map<string, number>();
  // The folders given out so far: a numbered name can be another file's own proposal (b → dr-same-2 while c proposes
  // dr-same-2), and the later file is skipped like a taken name, the same on every run, since only positions decide it.
  const planned = new Set<string>();
  return rows.map((row) => {
    if (!isCreatable(row)) return row;
    const position = (askedSoFar.get(row.folder) ?? 0) + 1;
    askedSoFar.set(row.folder, position);
    const nameError = nameProblem(row.listName);
    if (nameError) return { ...row, problems: [nameError] };
    const listName = row.listName.trim();
    if (existingNames.has(listName)) return { ...row, problems: [ui(BATCH_DUPLICATE_SITE, { name: listName })] };
    const proposalError = folderProblem(row.folder, NO_FOLDERS);
    if (proposalError) return { ...row, problems: [ui(proposalError)] };
    const folder = position === 1 ? row.folder : numberedFolderName(row.folder, position);
    const folderError = folderProblem(folder, taken) ?? (planned.has(folder) ? FOLDER_TAKEN : null) ?? folderExistsProblem(row, folder);
    if (folderError) return { ...row, folder, problems: [ui(folderError)] };
    planned.add(folder);
    return { ...row, folder };
  });
}

/** A run is stopped when «Άκυρο» ended it before every creatable row was tried: the last row finishing is not a stop. */
export const wasStopped = (triedCount: number, creatableCount: number): boolean => triedCount < creatableCount;

/** How many sites were made of those that were to be: one site has its own words, so has one made of several. */
function madeSentence(made: number, total: number): string {
  if (total === 1) return ui(made === 1 ? BATCH_DONE_SINGLE : BATCH_FAILED_SINGLE);
  return ui(made === 1 ? BATCH_DONE_ONE : BATCH_DONE, { made, total });
}

/** The sentence under a finished run's list: what was made of what was to be, after a stop's own line. */
export function finishedStatus(rows: readonly BatchRow[], outcomes: readonly BatchOutcome[], stopped: boolean, unticked: ReadonlySet<string> = NO_FOLDERS): string {
  const made = outcomes.filter((outcome) => outcome.ok).length;
  const ticked = tickedRows(rows, unticked).length;
  const done = madeSentence(made, ticked);
  const skipped = rows.length - ticked;
  const skippedSentence = skipped === 0 ? "" : ` ${ui(skipped === 1 ? BATCH_SKIPPED_ONE : BATCH_SKIPPED_COUNT, { count: skipped })}`;
  return stopped ? `${ui(BATCH_STOPPED)} ${done}${skippedSentence}` : `${done}${skippedSentence}`;
}

/** The sentence under the checked list: how many files become sites (all, one and none have their own words). */
export function foundStatus(ready: number, total: number): string {
  if (ready === total) return ui(BATCH_FOUND_ALL, { total: ready });
  if (ready === 0) return ui(BATCH_FOUND_NONE);
  return ui(ready === 1 ? BATCH_FOUND_ONE : BATCH_FOUND, { ready, total });
}

/** The create button's words: the plural one for several sites, the single import's for one. */
export function batchCreateLabel(count: number): string {
  return count > 1 ? ui(BATCH_CREATE_BUTTON, { count }) : ui("Δημιουργία ιστότοπου");
}
