/**
 * «Νέος πελάτης…» keeps what was typed (UXF-01): the sheet saves its fields, the chosen client file's name and the step
 * as a draft in this browser's `localStorage`, and offers «Συνέχεια από το πρόχειρο» the next time it opens. Pure: the
 * storage is passed in, so a node test pins every rule. Photos are kept by name only (a browser cannot keep the files).
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ACCOUNT_KINDS, ACCOUNT_PARTS, EMPTY_ACCOUNTS, type AccountKind, type ClientAccounts } from "./client-accounts";
import { EMPTY_CLIENT_FORM, type ClientFormValues } from "./client-form";
import type { ClientStep } from "./client-wizard-copy";
import { isRecord } from "./is-record";
import { formatOperatorDate } from "@/lib/site-time";

export const CLIENT_SHEET_DRAFT_KEY = "restoria.clientSheetDraft";
/** A draft older than this is no longer offered: the facts it holds have probably changed. */
export const DRAFT_MAX_AGE_DAYS = 14;
/** The sheet saves this long after the last change, not at every key. */
export const DRAFT_SAVE_DELAY_MS = 500;

/** The drafts kept at once, one per start (a new client, each client record): the newest ones. */
const MAX_DRAFTS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_DRAFT_STEP = 1;
const LAST_DRAFT_STEP = 4;
const DAYS_IN_WEEK = 7;

/** The part of `localStorage` the draft uses. */
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ClientSheetDraft {
  /** ISO time of the last save. */
  readonly savedAt: string;
  /** What the sheet opened from (`draftStart`): a draft is offered only to the same start, never to another client's sheet. */
  readonly startedFrom: string;
  readonly step: ClientStep;
  readonly values: ClientFormValues;
  /** The site's name and folder when they were changed by hand, else `null` (they follow the doctor's name). */
  readonly siteName: string | null;
  readonly folder: string | null;
  /** What a loaded client file holds that the form has no field for (`keptFromFile`). */
  readonly kept: Record<string, unknown>;
  readonly loadedFileName: string | null;
  /** The picked photos' file names: only a reminder, the files themselves are picked again. */
  readonly photoNames: readonly string[];
}

/** What the sheet opened from, as one string: the empty form for a new client, the record's values for «Νέος πελάτης» from a record. */
export function draftStart(initialValues: ClientFormValues): string {
  return JSON.stringify(initialValues);
}

export function buildDraft(parts: Omit<ClientSheetDraft, "savedAt"> & { now: Date }): ClientSheetDraft {
  const { now, ...rest } = parts;
  return { savedAt: now.toISOString(), ...rest };
}

/** Whether the person typed, loaded or picked anything beyond what the sheet opened with. */
export function hasTypedValue(values: ClientFormValues, initialValues: ClientFormValues, extra: { loadedFile?: boolean; pickedPhotos?: number } = {}): boolean {
  if (extra.loadedFile || (extra.pickedPhotos ?? 0) > 0) return true;
  return JSON.stringify(values) !== JSON.stringify(initialValues);
}

// ---------------------------------------------------------------------------------------------------------
// Reading

function mergeAccounts(stored: unknown): ClientAccounts {
  if (!isRecord(stored)) return EMPTY_ACCOUNTS;
  const merged = {} as Record<AccountKind, { login: string; recovery: string }>;
  for (const kind of ACCOUNT_KINDS) {
    const entry = stored[kind];
    merged[kind] = { ...EMPTY_ACCOUNTS[kind] };
    if (!isRecord(entry)) continue;
    for (const part of ACCOUNT_PARTS) {
      const text = entry[part];
      if (typeof text === "string") merged[kind][part] = text;
    }
  }
  return merged;
}

function isHoursWeek(value: unknown): value is ClientFormValues["hours"] {
  return Array.isArray(value) && value.length === DAYS_IN_WEEK && value.every((day) => isRecord(day) && typeof day.day === "string");
}

/** A stored `values` laid over the empty form: a missing field stays empty, a field of the wrong type is dropped, an unknown one is ignored. */
export function mergeDraftValues(stored: unknown): ClientFormValues {
  const merged: Record<string, unknown> = { ...EMPTY_CLIENT_FORM };
  if (!isRecord(stored)) return merged as unknown as ClientFormValues;
  for (const field of Object.keys(EMPTY_CLIENT_FORM) as (keyof ClientFormValues)[]) {
    const value = stored[field];
    if (field === "accounts") merged.accounts = mergeAccounts(value);
    else if (field === "hours") merged.hours = isHoursWeek(value) ? value : null;
    else if (typeof value === "string") merged[field] = value;
  }
  return merged as unknown as ClientFormValues;
}

function isStep(value: unknown): value is ClientStep {
  return Number.isInteger(value) && (value as number) >= FIRST_DRAFT_STEP && (value as number) <= LAST_DRAFT_STEP;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** One stored draft, `null` when it is damaged or older than `DRAFT_MAX_AGE_DAYS`. */
export function parseDraftEntry(stored: unknown, now: Date): ClientSheetDraft | null {
  if (!isRecord(stored) || typeof stored.savedAt !== "string" || !isStep(stored.step)) return null;
  const savedTime = Date.parse(stored.savedAt);
  if (Number.isNaN(savedTime) || now.getTime() - savedTime > DRAFT_MAX_AGE_DAYS * DAY_MS) return null;
  return {
    savedAt: stored.savedAt,
    startedFrom: typeof stored.startedFrom === "string" ? stored.startedFrom : "",
    step: stored.step,
    values: mergeDraftValues(stored.values),
    siteName: textOrNull(stored.siteName),
    folder: textOrNull(stored.folder),
    kept: isRecord(stored.kept) ? stored.kept : {},
    loadedFileName: textOrNull(stored.loadedFileName),
    photoNames: Array.isArray(stored.photoNames) ? stored.photoNames.filter((name): name is string => typeof name === "string") : [],
  };
}

/**
 * The drafts in the stored `text` by start: `{ drafts: { [startedFrom]: draft } }`, the damaged and expired ones left
 * out. `dropped` tells that something was left out, so the caller can store the clean set.
 */
function parseDrafts(text: string, now: Date): { drafts: Map<string, ClientSheetDraft>; dropped: boolean } {
  const drafts = new Map<string, ClientSheetDraft>();
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return { drafts, dropped: true };
  }
  const entries = isRecord(stored) && isRecord(stored.drafts) ? Object.entries(stored.drafts) : [];
  for (const [startedFrom, entry] of entries) {
    const draft = parseDraftEntry(entry, now);
    if (draft) drafts.set(startedFrom, { ...draft, startedFrom });
  }
  return { drafts, dropped: drafts.size !== entries.length || entries.length === 0 };
}

/** Stores `drafts` (the newest `MAX_DRAFTS`) under the one key; no drafts removes the key. */
function storeDrafts(storage: DraftStorage, drafts: Map<string, ClientSheetDraft>): void {
  if (drafts.size === 0) {
    storage.removeItem(CLIENT_SHEET_DRAFT_KEY);
    return;
  }
  const newest = [...drafts.entries()].sort(([, first], [, second]) => Date.parse(second.savedAt) - Date.parse(first.savedAt)).slice(0, MAX_DRAFTS);
  storage.setItem(CLIENT_SHEET_DRAFT_KEY, JSON.stringify({ drafts: Object.fromEntries(newest) }));
}

/**
 * The draft to offer a sheet that opened from `startedFrom`. A damaged or expired draft is removed; one of another start
 * stays (it is that sheet's). Storage that refuses (private mode, blocked) is no draft, never an error.
 */
export function readDraft(storage: DraftStorage, now: Date, startedFrom: string): ClientSheetDraft | null {
  try {
    const text = storage.getItem(CLIENT_SHEET_DRAFT_KEY);
    if (text === null) return null;
    const { drafts, dropped } = parseDrafts(text, now);
    if (dropped) storeDrafts(storage, drafts);
    return drafts.get(startedFrom) ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Writing

/** Whether the sheet may write its draft now: something typed, the site not made yet, and no older draft waiting for an answer. */
export function draftMayBeWritten(state: { typedSomething: boolean; created: boolean; offered: boolean }): boolean {
  return state.typedSomething && !state.created && !state.offered;
}

/** Writes `draft` as the draft of its start (the others stay; expired ones go). `false` when the storage refused: nothing is kept. */
export function writeDraft(storage: DraftStorage, draft: ClientSheetDraft): boolean {
  try {
    const text = storage.getItem(CLIENT_SHEET_DRAFT_KEY);
    const { drafts } = text === null ? { drafts: new Map<string, ClientSheetDraft>() } : parseDrafts(text, new Date(draft.savedAt));
    drafts.set(draft.startedFrom, draft);
    storeDrafts(storage, drafts);
    return true;
  } catch {
    // Full or blocked storage: the sheet works without a draft.
    return false;
  }
}

/** Removes the draft of one start; the others stay. */
export function clearDraft(storage: DraftStorage, startedFrom: string, now: Date = new Date()): void {
  try {
    const text = storage.getItem(CLIENT_SHEET_DRAFT_KEY);
    if (text === null) return;
    const { drafts } = parseDrafts(text, now);
    drafts.delete(startedFrom);
    storeDrafts(storage, drafts);
  } catch {
    // Blocked storage holds no draft to remove.
  }
}

// ---------------------------------------------------------------------------------------------------------
// The offer's date

/** The Athens day the draft was saved as «20/11/2026» (the same in both languages); `""` for a time that is no date. */
export function draftDateLabel(savedAt: string): string {
  if (Number.isNaN(Date.parse(savedAt))) return "";
  return formatOperatorDate(savedAt);
}
