/**
 * The editor's slow-request log (RS-FIX-DRAFT-LOAD-HANG). A reload once hung forever and nothing said why, so every
 * request, and every named step of it, is timed; one that takes `SLOW_THRESHOLD_MS` or more writes one line
 * `<ISO time> <route> <phase> <ms>ms` — first to `<data folder>/logs/editor-slow.log` (it survives a closed console
 * window), then to the console.
 *
 * - `timed` / `timedSync` wrap a step; `rememberRoute` (called by the control plane's `guard`) tells the steps deeper
 *   down which request they belong to (`currentRoute`), so a step needs no route passed through every call.
 * - `startEventLoopWatchdog` (from `src/instrumentation.ts`) reports the moments the whole server stood still: a
 *   timer that fires seconds late means something blocked Node itself, whatever request it was.
 * - Under a test run nothing is written (never into this computer's real data folder) unless a test gives its own
 *   file with `setSlowLogForTests`.
 * - It lives in `src/lib` and imports no control-plane code, because `src/instrumentation.ts` (part of every build)
 *   loads it, and the site build moves `(control-plane)` aside.
 * - `logEditorError` and `logOutboundFailure` leave one durable line for a failure the editor otherwise only shows as a
 *   sentence (a damaged database, an unreachable provider): `<data folder>/logs/editor-errors.log`, beside the slow log.
 * - Logging never throws: a full disk must not turn a slow request into a failed one.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { controlPlaneDataDir } from "./data-dir";

/** A request or step at least this slow is logged. */
export const SLOW_THRESHOLD_MS = 1000;
/** How often the watchdog's timer should fire; it reports when it fires `SLOW_THRESHOLD_MS` or more late. */
const WATCHDOG_INTERVAL_MS = 500;
const SLOW_LOG_FILE_NAME = "editor-slow.log";
const ERROR_LOG_FILE_NAME = "editor-errors.log";
/** The route name of a step that runs outside any request (a timer, a startup). */
export const NO_ROUTE = "-";

/** What a test sets: its own file and console, and a lower threshold so a test need not wait a second. */
interface SlowLogTestOptions {
  readonly file: string;
  readonly thresholdMs?: number;
  readonly writeConsole?: (line: string) => void;
}

let testOptions: SlowLogTestOptions | null = null;
const routeStore = new AsyncLocalStorage<{ route: string }>();

function isUnderTest(): boolean {
  return process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT !== undefined;
}

/** Test seam: a test points the log at its own file and console (never this computer's real data folder); `null` returns to the default. */
export function setSlowLogForTests(options: SlowLogTestOptions | null): void {
  testOptions = options;
}

/** `<data folder>/logs/editor-slow.log`. */
function slowLogFile(): string {
  return join(controlPlaneDataDir(), "logs", SLOW_LOG_FILE_NAME);
}

/** `<data folder>/logs/editor-errors.log`; under a test with its own slow-log file, beside that file. */
function errorLogFile(): string {
  if (testOptions !== null) return join(dirname(testOptions.file), ERROR_LOG_FILE_NAME);
  return join(controlPlaneDataDir(), "logs", ERROR_LOG_FILE_NAME);
}

function thresholdMs(): number {
  return testOptions?.thresholdMs ?? SLOW_THRESHOLD_MS;
}

/** Marks the rest of this request's work (its awaits too) as `route`, e.g. `GET /restoria/api/sites/x/backup`. */
export function rememberRoute(route: string): void {
  routeStore.enterWith({ route });
}

/** The route `rememberRoute` set for the work running now, else `NO_ROUTE`. */
export function currentRoute(): string {
  return routeStore.getStore()?.route ?? NO_ROUTE;
}

/** One log line, no line break. */
export function slowLine(route: string, phase: string, milliseconds: number): string {
  return `${new Date().toISOString()} ${route} ${phase} ${Math.round(milliseconds)}ms`;
}

/** Writes the line when `milliseconds` reaches the threshold: the file first, then the console. */
export function reportIfSlow(route: string, phase: string, milliseconds: number): void {
  if (milliseconds < thresholdMs()) return;
  if (testOptions === null && isUnderTest()) return;
  const line = slowLine(route, phase, milliseconds);
  try {
    const file = testOptions?.file ?? slowLogFile();
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${line}\n`);
  } catch {
    // The console line below still tells.
  }
  try {
    const writeConsole = testOptions?.writeConsole ?? ((text: string) => console.warn(`[restoria/slow] ${text}`));
    writeConsole(line);
  } catch {
    // A closed console must not fail the request.
  }
}

/**
 * Appends `<ISO time> <line>` to `editor-errors.log` (AUD-17-d-004). The caller passes text that is already free of
 * secrets, tokens, URL queries and request bodies. Best effort: never throws.
 */
export function logEditorError(line: string): void {
  if (testOptions === null && isUnderTest()) return;
  try {
    const file = errorLogFile();
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
  } catch {
    // A full disk must not turn a failed call into a second failure.
  }
}

/** A provider that could not be reached: one console line and one durable line, naming the host only. */
export function logOutboundFailure(host: "youtube" | "doctoranytime" | "public-dns", error: unknown): void {
  const cause = error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined;
  const reason = typeof cause?.code === "string" ? cause.code : error instanceof Error ? error.name : "Error";
  const line = `[restoria/net] ${host} unreachable: ${reason}`;
  try {
    console.error(line);
  } catch {
    // A closed console must not fail the request.
  }
  logEditorError(line);
}

/** Runs `step`, logging it when it was slow (also when it threw). */
export async function timed<T>(route: string, phase: string, step: () => T | Promise<T>): Promise<T> {
  const startedAt = performance.now();
  try {
    return await step();
  } finally {
    reportIfSlow(route, phase, performance.now() - startedAt);
  }
}

/** `timed` for a step that is not async (the database open): it cannot be raced, only measured. */
export function timedSync<T>(route: string, phase: string, step: () => T): T {
  const startedAt = performance.now();
  try {
    return step();
  } finally {
    reportIfSlow(route, phase, performance.now() - startedAt);
  }
}

const WATCHDOG_KEY = Symbol.for("restoria.eventLoopWatchdog");

/**
 * Starts the event-loop stall watchdog once per process: a 500 ms interval timer that notes how late each tick
 * came. Its timer does not keep the process alive. Returns a function that stops it (tests).
 */
export function startEventLoopWatchdog(): () => void {
  const holder = globalThis as typeof globalThis & { [WATCHDOG_KEY]?: ReturnType<typeof setInterval> };
  if (holder[WATCHDOG_KEY]) return () => undefined;
  // A monotonic clock: a change of the computer's clock must not read as a stall.
  let expectedAt = performance.now() + WATCHDOG_INTERVAL_MS;
  const timer = setInterval(() => {
    const now = performance.now();
    reportIfSlow(NO_ROUTE, "event-loop-stall", now - expectedAt);
    expectedAt = now + WATCHDOG_INTERVAL_MS;
  }, WATCHDOG_INTERVAL_MS);
  timer.unref();
  holder[WATCHDOG_KEY] = timer;
  return () => {
    clearInterval(timer);
    holder[WATCHDOG_KEY] = undefined;
  };
}
