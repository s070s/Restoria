"use client";

import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef, useState } from "react";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { ui } from "@/lib/ui-text";
import {
  classifyLoadFailure,
  hostUrls,
  isDraftResponse,
  loadFailureDetail,
  loadFailureLink,
  loadFailureMessage,
  loadFailureRetryable,
  readJsonBody,
  slowLoadLink,
  type EditorHost,
  type LoadFailure,
  type SiteCommands,
} from "./host";
import type { DraftResponse } from "./types";

/**
 * The editor's loader (plan 34, DESIGN §2.2 / §3.1; p30-08), on a local site's page of the control plane. This file
 * is the editor's whole first load: the static shell (one `<h1>` and «Φόρτωση του ιστότοπου …»), the draft request, and
 * the failure screen. The editor itself — frame, menus, forms, field specs, the Greek
 * status sentences, zod-free as it is — is `./editor-shell`, imported once with `import()` (`loadShell`), and
 * its chunk downloads **while** `GET <draft>` is in flight: both start in the same effect, and the editor
 * mounts once both have arrived. It is rendered straight from the imported module, not through `next/dynamic`:
 * a Suspense boundary that showed its fallback for even one render made React hold the reveal for 300 ms
 * (`FALLBACK_THROTTLE_MS`) although everything had arrived.
 *
 * Keep it that way: nothing here may import the editor's modules (anything under `@/lib` beyond types, the
 * panels, `editor-shell`) statically, or they land in the page's first load again. `./host` is plain data
 * and pure functions; `@/lib/ui-text` (and its hook) is the interface-language store, a few hundred bytes whose
 * English entries download only when English is chosen; everything else is a type import.
 *
 * A failed load shows `LoadFailureScreen` — never build-time content, which would silently edit a stale
 * document (plan 34, issue 15). So does an editor chunk that failed to download (a dropped connection).
 */
interface AdminAppProps {
  /** The site's own name, the static shell's one `<h1>`. */
  title: string;
  media: MediaLibraryEntry[];
  /** Where the draft loads and saves: the local site. */
  host: EditorHost;
  /** File-menu site commands, supplied only by the control plane; absent ⇒ those File items are hidden. */
  commands?: SiteCommands;
}

type LoadState =
  | { status: "loading" }
  | { status: "loaded"; data: DraftResponse }
  /** `retrying`: «Δοκιμή ξανά» was pressed and that load has not finished yet. */
  | { status: "failed"; failure: LoadFailure; retrying?: boolean };

/**
 * How long the loading screen waits for the draft (and the editor's script) before it says so and offers «Δοκιμή
 * ξανά». Without a limit a server that never answers left the loading line spinning forever.
 */
export const DRAFT_LOAD_TIMEOUT_MS = 20_000;

/** What `raceDeadline` answers when the deadline came first. */
const DEADLINE_PASSED = Symbol("deadline passed");

/** `promise`'s value, or `DEADLINE_PASSED` once `deadline` aborts (the promise itself is left running). */
function raceDeadline<T>(promise: Promise<T>, deadline: AbortSignal): Promise<T | typeof DEADLINE_PASSED> {
  if (deadline.aborted) return Promise.resolve(DEADLINE_PASSED);
  return new Promise((resolve, reject) => {
    deadline.addEventListener("abort", () => resolve(DEADLINE_PASSED), { once: true });
    promise.then(resolve, reject);
  });
}

/**
 * `GET <draft>`, classified. Never throws: a failure is a state to render. `deadline` (default: the time limit
 * `DRAFT_LOAD_TIMEOUT_MS`) ends the request and the reading of its body; when it ends the load, the failure is
 * `timeout`.
 */
export async function loadDraft(url: string, deadline: AbortSignal = AbortSignal.timeout(DRAFT_LOAD_TIMEOUT_MS)): Promise<LoadState> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: deadline });
  } catch {
    return { status: "failed", failure: deadline.aborted ? { kind: "timeout" } : classifyLoadFailure(null, null) };
  }
  const json = await readJsonBody(res);
  // The deadline can also pass while the body is read: `readJsonBody` then answers `null`, which is not «not found».
  if (deadline.aborted) return { status: "failed", failure: { kind: "timeout" } };
  if (res.ok && isDraftResponse(json)) return { status: "loaded", data: json };
  // A 200 that is not a draft (an HTML page answering instead) reads as "no editor API here".
  return { status: "failed", failure: classifyLoadFailure(res.ok ? 404 : res.status, res.ok ? null : json) };
}

/**
 * The loading screen's whole wait: the draft, then the editor's script (`shell`: whether it downloaded), both inside
 * `deadline`. An editor script that never arrives ends in the `timeout` failure too, not in a spinner.
 */
export async function loadDraftWithShell(url: string, deadline: AbortSignal, shell: Promise<boolean>): Promise<LoadState> {
  const loaded = await loadDraft(url, deadline);
  if (loaded.status !== "loaded") return loaded;
  const shellLoaded = await raceDeadline(shell, deadline);
  if (shellLoaded === DEADLINE_PASSED) return { status: "failed", failure: { kind: "timeout" } };
  if (!shellLoaded) return { status: "failed", failure: { kind: "unavailable" } };
  return loaded;
}

/** The `<h1>` of the failure screen and of the loaded editor (never both at once). Focusable from script only,
 *  so a settled retry can put focus back on the page it left. */
export const ADMIN_TITLE_ID = "admin-title";

/**
 * The static shell and the failure screen share this frame: the editor's stylesheet is not loaded yet. Their colours
 * (light or dark) are the control-plane layout's: it mounts the admin tokens and paints `<body>` with the palette's
 * page and ink, so this frame draws none of its own (V3-11 review).
 */
const SHELL_STYLE = { padding: "2rem 1.5rem", fontFamily: "system-ui, -apple-system, sans-serif" } as const;

/** The closed «Για τον τεχνικό σας» line: 44 px to tap, and its own ▸ marker kept (a flex summary loses it). */
const FOLD_SUMMARY_STYLE = { minHeight: 44, padding: "0.6rem 0", boxSizing: "border-box", cursor: "pointer" } as const;

type ShellModule = typeof import("./editor-shell");

let shellImport: Promise<ShellModule | null> | null = null;

/**
 * The editor's module, imported once per page (the same promise for a retry); `null` when its chunk failed to
 * download, and then the next call tries again.
 */
export function loadShell(): Promise<ShellModule | null> {
  // The server render never shows the editor; the build reads this check and leaves the editor's chunk out of the
  // server bundle (next/dynamic with ssr:false used to do that).
  if (typeof window === "undefined") return Promise.resolve(null);
  shellImport ??= import("./editor-shell").catch(() => {
    shellImport = null;
    return null;
  });
  return shellImport;
}

/**
 * The failure screen (hook-free, so a test renders it). «Δοκιμή ξανά» stays mounted while its load runs —
 * `aria-disabled`, not `disabled` or unmounted, so keyboard focus stays on it — and the status line says
 * the draft is loading. The alert stays mounted and empties while the load runs, so a retry that fails the
 * same way fills it again and is announced again, not a silent repeat of the old sentence.
 */
export function LoadFailureScreen({
  title,
  failure,
  retrying = false,
  port,
  onRetry,
}: {
  title: string;
  failure: LoadFailure;
  retrying?: boolean;
  /** The port the page was served on (the «denied» link names it); the operator's 3200 when absent. */
  port?: string;
  onRetry?: () => void;
}) {
  const link = loadFailureLink(failure, port);
  const detail = loadFailureDetail(failure);
  return (
    <main style={SHELL_STYLE}>
      <h1 id={ADMIN_TITLE_ID} tabIndex={-1}>
        {title}
      </h1>
      <p role="alert">{retrying ? "" : loadFailureMessage(failure, port)}</p>
      {loadFailureRetryable(failure) ? (
        <button
          type="button"
          aria-disabled={retrying || undefined}
          style={{ font: "inherit", minHeight: 44, padding: "0.5rem 1.25rem", cursor: retrying ? "progress" : "pointer" }}
          onClick={retrying ? undefined : onRetry}
        >
          {ui("Δοκιμή ξανά")}
        </button>
      ) : null}
      {/* After the retry: the sentence's first step is «Δοκιμάστε ξανά», the same order as the slow screen (V3-11 review). */}
      {link ? (
        <p>
          <a href={link.href}>{ui(link.label)}</a>
        </p>
      ) : null}
      {detail && !retrying ? (
        <details>
          <summary style={FOLD_SUMMARY_STYLE}>{ui("Για τον τεχνικό σας")}</summary>
          <p>
            <code style={{ overflowWrap: "anywhere" }}>{detail}</code>
          </p>
        </details>
      ) : null}
      <p role="status">{retrying ? ui("Φόρτωση του ιστότοπου {name}…", { name: title }) : ""}</p>
    </main>
  );
}

/** After this long the loading screen says the load is slow (the limit above is the time it gives up). */
export const SLOW_LOAD_MS = 10_000;

/** Calls `onElapsed` once after `delayMs`; the returned function cancels it (a test drives it with `mock.timers`). */
export function startSlowTimer(onElapsed: () => void, delayMs: number): () => void {
  const timer = setTimeout(onElapsed, delayMs);
  return () => clearTimeout(timer);
}

/** Whether `delayMs` have passed since this screen first showed. */
function useElapsed(delayMs: number): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => startSlowTimer(() => setElapsed(true), delayMs), [delayMs]);
  return elapsed;
}

/**
 * The static shell while the draft loads (hook-free, so a test renders it): the site's name as the one `<h1>`, a
 * progress line, what is loading, and — once `slow` — that it is slow, with «Δοκιμή ξανά» (`onRetry`) to start the load
 * again. Nothing lower than the `<h1>` until the editor mounts.
 */
export function LoadingScreen({ title, slow = false, onRetry }: { title: string; slow?: boolean; onRetry?: () => void }) {
  const link = slowLoadLink();
  return (
    <main style={SHELL_STYLE}>
      <h1 id={ADMIN_TITLE_ID} tabIndex={-1}>
        {title}
      </h1>
      <progress aria-hidden="true" style={{ display: "block", width: "min(20rem, 100%)", margin: "0 0 1rem" }} />
      <p role="status">{ui("Φόρτωση του ιστότοπου {name}…", { name: title })}</p>
      {/* In the page from the start and empty, so the slow notice is announced once, when it fills (V3-11 review). */}
      <p role="status">{slow ? ui("Η φόρτωση αργεί περισσότερο από το συνηθισμένο.") : ""}</p>
      {slow ? (
        <>
          <button type="button" style={{ font: "inherit", minHeight: 44, padding: "0.5rem 1.25rem", cursor: "pointer" }} onClick={onRetry}>
            {ui("Δοκιμή ξανά")}
          </button>
          <p>
            <a href={link.href}>{ui(link.label)}</a>
          </p>
        </>
      ) : null}
    </main>
  );
}

function LoadingScreenWithTimer({ title, onRetry }: { title: string; onRetry: () => void }) {
  return <LoadingScreen title={title} slow={useElapsed(SLOW_LOAD_MS)} onRetry={onRetry} />;
}

function useDraftLoad({
  draftUrl,
  attempt,
  retried,
  setState,
  setShell,
  setRetriedToEditor,
}: {
  draftUrl: string;
  attempt: number;
  retried: { current: boolean };
  setState: Dispatch<SetStateAction<LoadState>>;
  setShell: Dispatch<SetStateAction<ShellModule["default"] | null>>;
  setRetriedToEditor: (value: boolean) => unknown;
}) {
  useEffect(() => {
    let cancelled = false;
    // One time limit for the whole load; leaving (a retry, closing the page) ends the old attempt's request too.
    const attemptEnded = new AbortController();
    const deadline = AbortSignal.any([attemptEnded.signal, AbortSignal.timeout(DRAFT_LOAD_TIMEOUT_MS)]);
    // The editor's chunk and the draft download side by side; the editor mounts once both are here.
    const shell = loadShell();
    void loadDraftWithShell(draftUrl, deadline, shell.then((loaded) => loaded !== null)).then(async (next) => {
      const editor = next.status === "loaded" ? await shell : null;
      if (cancelled) return;
      if (next.status === "loaded" && retried.current) setRetriedToEditor(true);
      if (editor) setShell(() => editor.default);
      setState(next);
    });
    return () => {
      cancelled = true;
      attemptEnded.abort();
    };
  }, [draftUrl, attempt, retried, setState, setShell, setRetriedToEditor]);
}

function useFocusAfterRetry(retried: { current: boolean }, state: LoadState, attempt: number) {
  // A retry that fails the same way keeps focus on its still-mounted button. One that ends in another failure
  // unmounts it, and focus would drop to <body>: put it on the new screen's <h1>, whose alert speaks. (A retry
  // that ends in the editor is the editor's to focus — its heading mounts with it: `focusTitle`.)
  useEffect(() => {
    if (!retried.current || state.status !== "failed" || state.retrying) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    document.getElementById(ADMIN_TITLE_ID)?.focus();
  }, [state, retried]);

  // «Δοκιμή ξανά» on the slow screen remounts it (keyed by the attempt), so its button goes away: put focus on the
  // new screen's <h1> instead of letting it drop to <body>.
  useEffect(() => {
    if (attempt === 0 || !retried.current) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    document.getElementById(ADMIN_TITLE_ID)?.focus();
  }, [attempt, retried]);
}

export function AdminApp({ title, media, host, commands }: AdminAppProps) {
  // The page hands over only the title and the media list (p30-08: no document in the page payload). The draft
  // loads here, client-side, on mount.
  // The remembered interface language (plan 39 W3) is restored now, while the draft loads, so the editor mounts in
  // it rather than drawing itself a second time a moment later. Its English entries load only when chosen.
  useUiLanguage();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // The editor's component, set together with the loaded draft (a function in state: wrapped in an updater).
  const [Shell, setShell] = useState<ShellModule["default"] | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Whether «Δοκιμή ξανά» was pressed on this page (see the focus effect below and the editor's own).
  const retried = useRef(false);
  const [retriedToEditor, setRetriedToEditor] = useState(false);
  // Derived once per host (the host never changes for the life of this editor), here and nowhere else.
  const urls = useMemo(() => hostUrls(host), [host]);
  const draftUrl = urls.draft;

  useDraftLoad({ draftUrl, attempt, retried, setState, setShell, setRetriedToEditor });
  useFocusAfterRetry(retried, state, attempt);

  // Gate the whole editor (forms + preview) on this resolving, rather than painting with a stand-in and
  // swapping underneath an operator who started typing in the meantime.
  if (state.status === "loading" || (state.status === "loaded" && Shell === null)) {
    // Keyed by the attempt: a retry starts the slow timer again, and the screen is the plain one until it runs out.
    return (
      <LoadingScreenWithTimer
        key={attempt}
        title={title}
        onRetry={() => {
          retried.current = true;
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  if (state.status === "failed") {
    const failed = state;
    return (
      <LoadFailureScreen
        title={title}
        failure={failed.failure}
        retrying={failed.retrying}
        port={window.location.port}
        onRetry={() => {
          retried.current = true;
          setState({ ...failed, retrying: true });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  if (state.status !== "loaded" || Shell === null) return null;
  return (
    <Shell
      initial={state.data}
      title={title}
      media={media}
      host={host}
      urls={urls}
      commands={commands}
      focusTitle={retriedToEditor}
    />
  );
}
