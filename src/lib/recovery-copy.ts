import { isRecord } from "@/lib/is-record";

/**
 * The editor's local recovery copy (audit 37, B-3): while a save keeps failing — a value the server refuses, no
 * answer, another tab saved first — the unsaved document is kept in this browser's storage, one copy per site,
 * so a crash or a closed window does not take it along. The next time the editor opens that site it offers the
 * copy back («Επαναφορά αλλαγών»); a successful save, or «Απόρριψη», removes it.
 *
 * Storage may be missing or refuse (a private window, a full quota): every access is guarded, and the editor then
 * simply works without a copy. Framework-free, the storage injectable, so a node test walks it.
 */

/** The part of `localStorage` used here. */
export type RecoveryStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What is kept: when, and the document. */
export interface RecoveryCopy {
  savedAt: string;
  doc: unknown;
  /** The site the copy belongs to (a trashed site's folder name can be reused by a new site). Missing in a copy kept before it was stored. */
  siteId?: string;
  /** The saved revision the document was based on; not matched, but the offer warns when the site was saved again since. */
  baseRevision?: number;
}

/** Which saved site a copy is based on (`PersistenceController.savedRevision()`). */
interface RecoveryBase {
  siteId: string;
  revision: number;
}

const KEY_PREFIX = "restoria-admin:recovery:";

/** Kept in the key, as before the client sites' own editor was removed (plan 62), so copies already kept still match. */
const LOCAL_HOST_SEGMENT = "local:";

/** The key of a site's copy: per draft address (a local site's address names its folder). */
export function recoveryKey(draftUrl: string): string {
  return `${KEY_PREFIX}${LOCAL_HOST_SEGMENT}${draftUrl}`;
}

/** `window.localStorage`, or `null` where there is none or reading it throws. */
export function browserRecoveryStorage(): RecoveryStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** A document the editor can open: the shape every site has, without asking the schema (the copy may be one a save refused). */
function looksLikeDocument(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.pages) &&
    isRecord(value.theme) &&
    isRecord(value.blocks) &&
    Array.isArray(value.forms) &&
    Array.isArray(value.unassigned)
  );
}

/** Keeps `doc` as the site's copy. `false` when the storage refused it (full, or none). */
export function writeRecoveryCopy(storage: RecoveryStorage | null, key: string, doc: unknown, now: Date, base?: RecoveryBase | null): boolean {
  if (!storage) return false;
  try {
    const copy: RecoveryCopy = { savedAt: now.toISOString(), doc };
    if (base) {
      copy.siteId = base.siteId;
      copy.baseRevision = base.revision;
    }
    storage.setItem(key, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

/** The site's copy, or `null` when there is none or it is unreadable (an unreadable one is removed). */
export function readRecoveryCopy(storage: RecoveryStorage | null, key: string): RecoveryCopy | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && typeof parsed.savedAt === "string" && looksLikeDocument(parsed.doc)) {
      const copy: RecoveryCopy = { savedAt: parsed.savedAt, doc: parsed.doc };
      if (typeof parsed.siteId === "string") copy.siteId = parsed.siteId;
      if (typeof parsed.baseRevision === "number") copy.baseRevision = parsed.baseRevision;
      return copy;
    }
  } catch {
    // Not JSON: dropped below.
  }
  clearRecoveryCopy(storage, key);
  return null;
}

export function clearRecoveryCopy(storage: RecoveryStorage | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Storage refused: the copy stays until the next successful save tries again.
  }
}

/** The site was saved again after the copy's document was based on it, so restoring the copy replaces newer saves. */
export function savedAgainSince(copy: RecoveryCopy, openedRevision: number): boolean {
  return copy.baseRevision !== undefined && copy.baseRevision !== openedRevision;
}

/**
 * Whether the copy is worth offering: it belongs to the site that is open (a copy for another site id stays in the
 * storage untouched, never offered) and it differs from the document the editor opened with. A copy kept before the
 * site id was stored cannot be told apart, so it is still offered rather than dropped.
 */
export function offersRecovery(copy: RecoveryCopy | null, opened: unknown, openedSiteId: string): copy is RecoveryCopy {
  if (!copy) return false;
  if (copy.siteId !== undefined && copy.siteId !== openedSiteId) return false;
  return JSON.stringify(copy.doc) !== JSON.stringify(opened);
}
