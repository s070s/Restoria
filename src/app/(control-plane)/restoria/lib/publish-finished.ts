import type { PublishSource } from "@/lib/service-form";
import type { OperationDone } from "../publish/types";

/** The operations that put the saved site's pages online. */
const PUBLISHING_OPERATIONS: ReadonlySet<OperationDone["operation"]> = new Set(["publish", "provision"]);

/**
 * Whether `done` is a finished publish of the site `slug` (REGRESSION2-03): its pages, services' addresses included,
 * are live now. Another site's publish is none of this editor's. «Λήψη αλλαγών» (`imported`) replaces the local
 * document and publishes nothing; the tray's «Νέα κατασκευή» (`rebuilt`) builds the published version again; a first publish
 * that stopped for the Owner (a step `needs_you`) is not finished, though it may have pushed its pages; a status,
 * rollback, offline, upgrade, domain or invite changes no page. An operation still running or refused never reaches here.
 */
export function isFinishedPublish(done: OperationDone | undefined, slug: string): boolean {
  if (done === undefined || done.slug !== slug) return false;
  if (done.imported === true || done.rebuilt === true) return false;
  if (!PUBLISHING_OPERATIONS.has(done.operation)) return false;
  return !(done.operation === "provision" && done.steps.some((step) => step.state === "needs_you"));
}

/**
 * Whether the revision a read sees after `done` is this editor's own publish (RES-CPE-02): a finished publish, and also
 * an operation of this site that writes `publishedRevision` without being one: a first publish that stopped at a
 * `needs_you` step after its pages were pushed, and «Λήψη αλλαγών» (`imported`). A status, rollback, offline, upgrade,
 * domain or invite does not write it, nor does the tray's «Νέα κατασκευή» (`rebuilt`, which builds the published commit again):
 * a change seen after one of those is a publish from elsewhere (RES3-01).
 */
export function ownsPublishedRevision(done: OperationDone | undefined, slug: string): boolean {
  if (done?.rebuilt === true) return false;
  if (isFinishedPublish(done, slug)) return true;
  return done !== undefined && done.slug === slug && PUBLISHING_OPERATIONS.has(done.operation);
}

/** The read after one of this editor's operations (`changed`): it tells, and says whether the revision is its own (RES-CPE-01). */
export function readAfterOperation(done: OperationDone | undefined, slug: string): { tell: true; own: boolean } {
  return { tell: true, own: ownsPublishedRevision(done, slug) };
}

/** Whether this site's publish is running in the tray: the server records its revision before the request answers. */
export function ownRunning(tray: { site: { slug: string }; state: { phase: string } } | null, slug: string): boolean {
  return tray !== null && tray.state.phase === "running" && tray.site.slug === slug;
}

/**
 * The publish item's two steps in their order (RES-CPE-01): read the publishing facts first, so a publish from another
 * tab is told to the editor while its saved document is still the one that publish sent; then record this publish's start.
 */
export async function refreshThenMarkStart<T>(refresh: () => Promise<T>, markStart: () => void): Promise<T> {
  const fresh = await refresh();
  markStart();
  return fresh;
}

/**
 * The editor's listeners for a finished publish (`SiteCommands.onPublished`) and the last published revision this page
 * knows, in one object that lives as long as the page. A published revision that changes without this page's own flow
 * having reported it is a publish from elsewhere (the dashboard in another tab).
 */
export function createPublishTracker(initialRevision: number | null) {
  const listeners = new Set<(source: PublishSource) => void>();
  let knownRevision = initialRevision;
  /** A newer revision was read by a read that did not tell: the next telling read still owes the "elsewhere". */
  let unreported = false;
  return {
    listen(listener: (source: PublishSource) => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    notify(source: PublishSource): void {
      for (const listener of listeners) listener(source);
    },
    /** Records the revision just read; `true` when it is a different, published one than the page knew. */
    sawRevision(revision: number | null): boolean {
      const changed = revision !== null && revision !== knownRevision;
      knownRevision = revision;
      return changed;
    },
    /**
     * Records the revision just read and tells the listeners "elsewhere" when it is due (RES-CPE-01). `tell`: this read
     * may tell. `own`: the revision is this editor's own publish (its running one, or the finished one it reports
     * itself), which is never "elsewhere". A change seen by a read that may not tell is kept for the next one that may.
     */
    observe(revision: number | null, read: { tell: boolean; own: boolean }): boolean {
      const changed = this.sawRevision(revision);
      if (read.own) {
        unreported = false;
        return false;
      }
      if (!changed && !unreported) return false;
      if (!read.tell) {
        unreported = true;
        return false;
      }
      unreported = false;
      this.notify("elsewhere");
      return true;
    },
  };
}
