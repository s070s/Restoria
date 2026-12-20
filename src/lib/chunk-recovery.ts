/**
 * One-time recovery from a code file that failed to load (live test 2026-12-01). Right after a publish, a browser can
 * ask for a new `/_next/static/…` file a moment before the edge serves it; the 404 it gets carries the folder's
 * `Cache-Control: immutable` (public/_headers), so the browser keeps that 404 and every later visit shows the error
 * page until a forced reload. A normal reload does not help: an immutable file is never asked for again.
 *
 * The error boundaries call `recoverFromChunkError`: for a failed code file it fetches the page's code files once
 * past the browser's cache (`cache: "reload"` replaces the stored 404 with the real file), then reloads the page.
 * A note in `sessionStorage` allows this once a minute, so a file that is really missing shows the error page
 * instead of reloading for ever; a browser that refuses site data never reloads, for the same reason.
 */

/** The `sessionStorage` key holding the time of the last recovery. */
export const CHUNK_RECOVERY_KEY = "restoria-chunk-recovery";
/** A second failure within this time shows the error page instead of reloading again. */
export const CHUNK_RECOVERY_WINDOW_MS = 60 * 1000;

/** A built code file's address inside an error message (webpack and Turbopack name it differently). */
const STATIC_FILE_PATTERN = /(?:https?:\/\/[^\s"'()]+)?\/_next\/static\/[^\s"'()]+/g;
/** The words webpack and Turbopack use when a code file does not load. */
const CHUNK_ERROR_PATTERN = /ChunkLoadError|Loading (?:CSS )?chunk|Failed to load chunk|_next\/static\//;

/** What the recovery needs from the browser, so tests can give their own. */
export type ChunkRecoveryBrowser = {
  /** Throws when the browser refuses site data. */
  storage: () => Pick<Storage, "getItem" | "setItem">;
  /** The page's own code and style files (`<script src>`, stylesheet links). */
  pageFiles: () => string[];
  refetch: (url: string) => Promise<unknown>;
  reload: () => void;
  now: () => number;
};

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`;
  return typeof error === "string" ? error : "";
}

/** `true` for an error that says a built code file did not load. */
export function isChunkLoadError(error: unknown): boolean {
  return CHUNK_ERROR_PATTERN.test(errorText(error));
}

/** The built code files an error message names. */
export function failedChunkUrls(error: unknown): string[] {
  return errorText(error).match(STATIC_FILE_PATTERN) ?? [];
}

/** Notes this recovery; `false` when one ran within the window or the browser refuses to keep the note. */
function claimRecovery(browser: ChunkRecoveryBrowser): boolean {
  try {
    const storage = browser.storage();
    const last = Number(storage.getItem(CHUNK_RECOVERY_KEY));
    const now = browser.now();
    if (Number.isFinite(last) && now - last < CHUNK_RECOVERY_WINDOW_MS) return false;
    storage.setItem(CHUNK_RECOVERY_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/**
 * For a failed code file: refetch the page's code files past the cache and reload, once a minute at most.
 * Answers `true` when the page is reloading, `false` when the error page should stay.
 */
export async function recoverFromChunkError(
  error: unknown,
  browser: ChunkRecoveryBrowser = windowBrowser(),
): Promise<boolean> {
  if (!isChunkLoadError(error)) return false;
  if (!claimRecovery(browser)) return false;
  const urls = new Set([...failedChunkUrls(error), ...browser.pageFiles()]);
  // A file that still fails is left to the error page after the reload; one failure must not stop the others.
  await Promise.allSettled([...urls].map((url) => browser.refetch(url)));
  browser.reload();
  return true;
}

function pageStaticFiles(): string[] {
  const elements = document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
    'script[src*="/_next/static/"], link[rel="stylesheet"][href*="/_next/static/"]',
  );
  return Array.from(elements, (element) => ("src" in element ? element.src : element.href));
}

function windowBrowser(): ChunkRecoveryBrowser {
  return {
    storage: () => window.sessionStorage,
    pageFiles: pageStaticFiles,
    // Only this site's own files: an address read from an error message never sends a request elsewhere.
    refetch: async (url) => {
      const address = new URL(url, window.location.href);
      if (address.origin === window.location.origin) await fetch(address, { cache: "reload" });
    },
    reload: () => window.location.reload(),
    now: () => Date.now(),
  };
}
