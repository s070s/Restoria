/**
 * The installed Chrome or Edge, run headless for «Δείγμα ιστότοπου» (plan 39 task 6) and driven over its DevTools
 * pipe (`--remote-debugging-pipe`: JSON messages on two extra pipes of the process — no network port, no package).
 * One browser serves a whole sample: it shows a page at the size the page really gets (device emulation, so a phone
 * is 390 CSS px wide — a plain `--window-size=390,…` is widened to 500 px by Chrome on Windows and the picture is
 * then cut), waits until the page is drawn with its web fonts, and answers a screenshot or the page's HTML.
 *
 * The launcher is a parameter, so a test hands in a fake session and no browser starts.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import type { Readable, Writable } from "node:stream";
import { installedBrowser } from "../../../../../scripts/browser-paths.mjs";

/** The size a page is shown at, in CSS pixels; `mobile` turns on the phone's viewport rules. */
export interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly mobile: boolean;
}

export const DESKTOP_VIEWPORT: Viewport = { width: 1366, height: 900, mobile: false };
export const PHONE_VIEWPORT: Viewport = { width: 390, height: 844, mobile: true };

/** A browser that has not finished by then is stopped (the whole sample: two pictures and the HTML). */
export const BROWSER_TIMEOUT_MS = 90_000;
/** A full-page picture is cut at this height. */
const FULL_PAGE_MAX_HEIGHT = 16_000;
/** One request to the browser that takes longer has failed. */
const COMMAND_TIMEOUT_MS = 30_000;
/** How long a page may take to draw its sections, stylesheets, fonts and visible pictures. */
const DRAW_TIMEOUT_MS = 20_000;
/** How long `close` waits for the browser to quit before it is stopped. */
const CLOSE_GRACE_MS = 2_000;

/** How a page is asked to draw itself; without these the browser's own settings stay. */
export interface ShowOptions {
  readonly colorScheme?: "light" | "dark";
  readonly reducedMotion?: boolean;
}

/** One open browser: a page shown at a size, then its picture or its HTML. */
export interface BrowserSession {
  /** Show `url` at `viewport`; `true` once `readySelector` is on the page and its fonts and pictures are in. */
  show(url: string, viewport: Viewport, readySelector: string, options?: ShowOptions): Promise<boolean>;
  /** The visible part of the page (with `fullPage`, the whole of it), as PNG bytes (one pixel per CSS pixel). */
  screenshot(options?: { readonly fullPage?: boolean }): Promise<Uint8Array>;
  /** The value of a read-only script run in the page (a promise is waited for). */
  evaluate(expression: string): Promise<unknown>;
  /** The page's HTML as drawn now (its scripts have run). */
  html(): Promise<string>;
  /**
   * From now on only a GET to one of `hosts` (`host` or `host:port`) leaves the page: every other request fails, so a
   * shown page sends no form, beacon or analytics call and asks no third party for anything.
   */
  allowOnly(hosts: readonly string[]): Promise<void>;
  close(): Promise<void>;
}

/** `timeoutMs`: this run's own time limit, in place of the launcher's. */
type BrowserLauncher = (executable: string, profileDir: string, timeoutMs?: number) => Promise<BrowserSession>;

/** The browser and its profile folder for one sample. */
export interface HeadlessBrowser {
  readonly executable: string;
  readonly profileDir: string;
  readonly launch: BrowserLauncher;
}

/** This computer's Chrome or Edge, or `null`. */
export function findBrowser(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  return installedBrowser(env, existsSync);
}

/** The switches: headless, its own profile folder (never the Owner's), nothing extra loaded, the DevTools pipe. */
export function launchArgs(profileDir: string): string[] {
  return [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-sync",
    `--user-data-dir=${profileDir}`,
    "--remote-debugging-pipe",
  ];
}

/**
 * Runs in the page: waits for `selector` (the page's own content), the stylesheets, the web fonts and the pictures
 * in view, then two frames, so the picture shows the real fonts. Answers `false` when the time ran out.
 */
export function readyScript(selector: string, timeoutMs: number = DRAW_TIMEOUT_MS): string {
  return `(async () => {
  const deadline = Date.now() + ${timeoutMs};
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const until = async (check) => { while (!check()) { if (Date.now() > deadline) return false; await pause(50); } return true; };
  if (!(await until(() => document.querySelector(${JSON.stringify(selector)}) !== null))) return false;
  await until(() => [...document.querySelectorAll('link[rel="stylesheet"]')].every((link) => link.sheet !== null));
  await frame();
  await Promise.race([document.fonts.ready, pause(Math.max(0, deadline - Date.now()))]);
  const inView = [...document.images].filter((image) => !image.complete && image.getBoundingClientRect().top < innerHeight);
  await Promise.race([Promise.all(inView.map((image) => image.decode().catch(() => undefined))), pause(Math.max(0, deadline - Date.now()))]);
  await frame();
  await frame();
  return true;
})()`;
}

/** What an event of the page tells. */
type EventParams = Record<string, unknown>;

interface PipeMessage {
  readonly id?: number;
  readonly method?: string;
  readonly params?: EventParams;
  readonly sessionId?: string;
  readonly result?: Record<string, unknown>;
  readonly error?: { readonly message?: string };
}

interface Pending {
  readonly resolve: (result: Record<string, unknown>) => void;
  readonly reject: (err: Error) => void;
}

interface EventWaiter {
  readonly method: string;
  readonly sessionId: string | undefined;
  readonly resolve: () => void;
  readonly reject: (err: Error) => void;
}

interface EventListener {
  readonly method: string;
  readonly sessionId: string | undefined;
  readonly handle: (params: EventParams) => void;
}

/** A message on the pipe ends with a NUL character (the DevTools pipe's framing). */
const MESSAGE_END = "\0";

/**
 * The DevTools pipe: `send` writes one request and waits for its answer (by `id`), `nextEvent` waits for one event of
 * the page. When the browser goes away, everything waiting fails at once.
 */
export class DevToolsPipe {
  private nextId = 1;
  private buffer = "";
  private closedReason: string | null = null;
  private readonly pending = new Map<number, Pending>();
  private readonly eventWaiters: EventWaiter[] = [];
  private readonly eventListeners: EventListener[] = [];

  constructor(
    private readonly input: Writable,
    output: Readable,
  ) {
    output.setEncoding("utf8");
    output.on("data", (chunk: string) => this.receive(chunk));
    output.on("close", () => this.fail("the browser closed its pipe"));
    input.on("error", (err: Error) => this.fail(err.message));
  }

  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<Record<string, unknown>> {
    if (this.closedReason) return Promise.reject(new Error(this.closedReason));
    const id = this.nextId++;
    const message = sessionId ? { id, method, params, sessionId } : { id, method, params };
    const answer = new Promise<Record<string, unknown>>((resolve, reject) => this.pending.set(id, { resolve, reject }));
    const timer = setTimeout(() => this.settle(id, new Error(`${method}: no answer`)), COMMAND_TIMEOUT_MS);
    this.input.write(JSON.stringify(message) + MESSAGE_END);
    return answer.finally(() => clearTimeout(timer));
  }

  /** The next `method` event (of `sessionId`'s page); call it before the request that causes the event. */
  nextEvent(method: string, sessionId?: string, timeoutMs: number = COMMAND_TIMEOUT_MS): Promise<void> {
    if (this.closedReason) return Promise.reject(new Error(this.closedReason));
    let waiter: EventWaiter | null = null;
    const event = new Promise<void>((resolve, reject) => {
      waiter = { method, sessionId, resolve, reject };
      this.eventWaiters.push(waiter);
    });
    const timer = setTimeout(() => {
      const index = waiter ? this.eventWaiters.indexOf(waiter) : -1;
      if (index !== -1) this.eventWaiters.splice(index, 1)[0].reject(new Error(`${method}: did not come`));
    }, timeoutMs);
    return event.finally(() => clearTimeout(timer));
  }

  /** `handle` is called for every `method` event (of `sessionId`'s page) from now on. */
  onEvent(method: string, sessionId: string | undefined, handle: (params: EventParams) => void): void {
    this.eventListeners.push({ method, sessionId, handle });
  }

  /** Fail everything waiting, and every later request. */
  fail(reason: string): void {
    if (this.closedReason) return;
    this.closedReason = reason;
    for (const id of [...this.pending.keys()]) this.settle(id, new Error(reason));
    for (const waiter of this.eventWaiters.splice(0)) waiter.reject(new Error(reason));
  }

  private receive(chunk: string): void {
    this.buffer += chunk;
    let end = this.buffer.indexOf(MESSAGE_END);
    while (end !== -1) {
      const text = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      this.handle(text);
      end = this.buffer.indexOf(MESSAGE_END);
    }
  }

  private handle(text: string): void {
    let message: PipeMessage;
    try {
      message = JSON.parse(text) as PipeMessage;
    } catch {
      return;
    }
    if (typeof message.id === "number") {
      const error = message.error ? new Error(message.error.message ?? "the browser refused a request") : null;
      this.settle(message.id, error, message.result ?? {});
      return;
    }
    for (const listener of this.eventListeners) {
      if (listener.method === message.method && listener.sessionId === message.sessionId) listener.handle(message.params ?? {});
    }
    const index = this.eventWaiters.findIndex((waiter) => waiter.method === message.method && waiter.sessionId === message.sessionId);
    if (index !== -1) this.eventWaiters.splice(index, 1)[0].resolve();
  }

  private settle(id: number, error: Error | null, result: Record<string, unknown> = {}): void {
    const waiting = this.pending.get(id);
    if (!waiting) return;
    this.pending.delete(id);
    if (error) waiting.reject(error);
    else waiting.resolve(result);
  }
}

/** The size of the whole page as the page itself reads it (for a full-page picture). */
const PAGE_SIZE_SCRIPT = "JSON.stringify([document.documentElement.scrollWidth, document.documentElement.scrollHeight])";

/** Addresses that never reach the network. */
const LOCAL_SCHEMES: ReadonlySet<string> = new Set(["data:", "blob:", "about:"]);

/** Whether a page's request may go out under `allowOnly(hosts)`. */
function isAllowedRequest(method: unknown, url: unknown, hosts: ReadonlySet<string>): boolean {
  if (method !== "GET" || typeof url !== "string" || !URL.canParse(url)) return false;
  const address = new URL(url);
  return LOCAL_SCHEMES.has(address.protocol) || hosts.has(address.host);
}

/**
 * One open page behind the pipe: `page` sends a request to it, `nextLoad` waits for its next load event (asked
 * before the navigation), `onEvent` hears the page's other events. It only shows, reads and photographs: no click,
 * input, form or network request of its own.
 */
export function pageSession(
  page: (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>,
  nextLoad: () => Promise<unknown>,
  close: () => Promise<void>,
  onEvent: (method: string, handle: (params: Record<string, unknown>) => void) => void,
): BrowserSession {
  async function evaluate(expression: string): Promise<unknown> {
    const answer = await page("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    return (answer.result as { value?: unknown } | undefined)?.value;
  }

  /** The clip of the whole page, cut at `FULL_PAGE_MAX_HEIGHT`. */
  async function wholePageClip() {
    const [width, height] = JSON.parse(String(await evaluate(PAGE_SIZE_SCRIPT))) as [number, number];
    return { x: 0, y: 0, width, height: Math.min(height, FULL_PAGE_MAX_HEIGHT), scale: 1 };
  }

  return {
    async show(url, viewport, readySelector, options) {
      await page("Emulation.setDeviceMetricsOverride", { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.mobile });
      if (options) {
        await page("Emulation.setEmulatedMedia", {
          features: [
            { name: "prefers-color-scheme", value: options.colorScheme ?? "light" },
            { name: "prefers-reduced-motion", value: options.reducedMotion ? "reduce" : "no-preference" },
          ],
        });
      }
      const loaded = nextLoad();
      // A navigation that fails leaves the load wait unused; its own time-out must not end up unhandled.
      loaded.catch(() => undefined);
      const navigation = await page("Page.navigate", { url });
      if (typeof navigation.errorText === "string" && navigation.errorText) return false;
      await loaded;
      return (await evaluate(readyScript(readySelector))) === true;
    },
    async screenshot(options) {
      const whole = options?.fullPage ? { captureBeyondViewport: true, clip: await wholePageClip() } : {};
      const shot = await page("Page.captureScreenshot", { format: "png", ...whole });
      return new Uint8Array(Buffer.from(String(shot.data ?? ""), "base64"));
    },
    async html() {
      const read = await page("Runtime.evaluate", { expression: "document.documentElement.outerHTML", returnByValue: true });
      const value = (read.result as { value?: unknown } | undefined)?.value;
      return typeof value === "string" ? `<!DOCTYPE html>\n${value}` : "";
    },
    evaluate,
    async allowOnly(hosts) {
      const allowed: ReadonlySet<string> = new Set(hosts);
      // The browser holds every request here until it is told to go on or to fail.
      onEvent("Fetch.requestPaused", (params) => {
        const request = params.request as { method?: unknown; url?: unknown } | undefined;
        const requestId = params.requestId;
        const answer = isAllowedRequest(request?.method, request?.url, allowed)
          ? page("Fetch.continueRequest", { requestId })
          : page("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
        // A page that moved on has dropped its request; a browser that stopped fails the next command too.
        answer.catch(() => undefined);
      });
      await page("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    },
    close,
  };
}

/** The real launcher: the browser with its DevTools pipe on file descriptors 3 (to it) and 4 (from it), stopped after `timeoutMs`. */
export function browserLauncher(defaultTimeoutMs: number): BrowserLauncher {
  return async (executable, profileDir, timeoutMs = defaultTimeoutMs) => {
    mkdirSync(profileDir, { recursive: true });
    const child = spawn(executable, launchArgs(profileDir), { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true });
    // Listened to at once: an "error" with no listener (a browser that cannot start) would stop the editor.
    let started: DevToolsPipe | null = null;
    child.on("error", (err) => started?.fail(err.message));
    const toBrowser = child.stdio[3];
    const fromBrowser = child.stdio[4];
    if (!toBrowser || !fromBrowser) {
      child.kill();
      throw new Error("the browser did not start");
    }
    const pipe = new DevToolsPipe(toBrowser as Writable, fromBrowser as Readable);
    started = pipe;
    child.on("exit", () => pipe.fail("the browser stopped"));
    // A browser that hangs is stopped, whatever it was doing.
    const deadline = setTimeout(() => child.kill(), timeoutMs);

    async function close(): Promise<void> {
      clearTimeout(deadline);
      if (child.exitCode !== null) return;
      const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
      await pipe.send("Browser.close").catch(() => undefined);
      const quit = await Promise.race([exited.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), CLOSE_GRACE_MS))]);
      if (!quit) child.kill();
    }

    try {
      const target = await pipe.send("Target.createTarget", { url: "about:blank" });
      const attached = await pipe.send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
      const sessionId = String(attached.sessionId);
      const page = (method: string, params: Record<string, unknown> = {}) => pipe.send(method, params, sessionId);
      await page("Page.enable");
      const onEvent = (method: string, handle: (params: Record<string, unknown>) => void) => pipe.onEvent(method, sessionId, handle);
      return pageSession(page, () => pipe.nextEvent("Page.loadEventFired", sessionId), close, onEvent);
    } catch (err) {
      await close();
      throw err;
    }
  };
}

export const launchBrowser: BrowserLauncher = browserLauncher(BROWSER_TIMEOUT_MS);
