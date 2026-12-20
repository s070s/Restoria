/**
 * The guard every local sites Route Handler runs first (plan 34, DESIGN §3.3), plus the JSON helpers they share.
 *
 * `guard(request, kind)` is synchronous and pure (the environment is a parameter), so a node test drives it
 * with plain `Request`s:
 * 1. The `Host` header must name a loopback address and no hosted staff map may be configured
 *    (`accessFor`, the same rule as every control-plane page) — else 403 `forbidden`. A missing or foreign
 *    `Host` (DNS rebinding included) never passes.
 * 2. A write must carry `Origin`, equal to `http://<Host>` — the Host that just passed step 1, so
 *    `localhost:3200`, `127.0.0.1:3200` and `[::1]:3200` each work when the page was opened with that same
 *    spelling — and, when sent, `Sec-Fetch-Site: same-origin`; else 403 `forbidden_origin`. `request.url` is
 *    never consulted: a Route Handler builds it from the address the server is bound to, not from `Host`.
 * 3. A read labelled by the browser as `Sec-Fetch-Site: cross-site` or `same-site` is refused too (403
 *    `forbidden_origin`): the Host check alone let any website in the operator's browser load a local site's
 *    media or JSON (an `<img>` of `http://127.0.0.1:3200/restoria/sites/<slug>/media/…` sends a loopback
 *    Host), and so learn the operator's client sites. The editor, its preview and the dashboard read from their
 *    own origin; an address typed or bookmarked is `none`; a client that sends no such header still passes.
 * 4. A body-carrying method must be `application/json` — else 415 `unsupported_media_type`.
 *
 * The dev server itself binds 127.0.0.1 (`npm run dev`), so a LAN client never reaches a handler; step 2 is the
 * second layer for a server someone starts with `-H 0.0.0.0` by hand, and for a hostile page in the operator's
 * own browser (it cannot forge `Origin`).
 */
import { readFileSync } from "node:fs";
import { isJsonRequest, readJsonBodyCapped } from "@/worker/request-guards";
import { json } from "@/worker/response";
import { currentRoute, logEditorError, rememberRoute, timed } from "@/lib/slow-log";
import { ui } from "@/lib/ui-text";
import { redact } from "../publish/redact";
import { accessFor, type ControlPlaneEnv } from "./access-gate";
import { databaseErrorSentence, isDatabaseError } from "./database-errors";
import { applyStoredUiLanguage } from "./editor-settings";
import { SiteError } from "./site-error";

type GuardKind = "read" | "write";

/** The slow-request log's step timer (`@/lib/slow-log`): `timed(route, phase, step)` logs a step of a second or more. */
export { timed };

/** `timed` for a step of the request running now: it is logged under the route `guard` remembered for it. */
export function timedStep<T>(phase: string, step: () => T | Promise<T>): Promise<T> {
  return timed(currentRoute(), phase, step);
}

/** `GET /restoria/api/…` for a request, for the slow log; never throws. */
function routeLabel(request: Request): string {
  try {
    return `${request.method} ${new URL(request.url).pathname}`;
  } catch {
    return `${request.method} (unreadable address)`;
  }
}

/** Largest body of the small JSON requests (create, rename, restore). */
export const MAX_SMALL_BODY_BYTES = 64 * 1024;

const BODY_METHODS = new Set(["POST", "PUT", "PATCH"]);

/** A JSON response that is never cached or sniffed: the Worker's one builder (`src/worker/response.ts`). */
export { json };

/** `null` when the request may go on; otherwise the refusal to return as it is. */
export function guard(request: Request, kind: GuardKind, env: ControlPlaneEnv = process.env): Response | null {
  // Every route runs this first: the steps after it (and their awaits) are logged under this request's route.
  rememberRoute(routeLabel(request));
  const host = request.headers.get("host");
  if (!accessFor(host, env).ok) return json({ error: "forbidden" }, 403);
  const site = request.headers.get("sec-fetch-site");
  if (kind === "write") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== `http://${host}` || (site !== null && site !== "same-origin")) {
      return json({ error: "forbidden_origin" }, 403);
    }
  } else if (site === "cross-site" || site === "same-site") {
    return json({ error: "forbidden_origin" }, 403);
  }
  if (BODY_METHODS.has(request.method.toUpperCase()) && !isJsonRequest(request)) {
    return json({ error: "unsupported_media_type" }, 415);
  }
  return null;
}

/** The request body as JSON, capped at `maxBytes`: 413 `payload_too_large` or 400 `invalid_json` otherwise. */
export async function readJson(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const result = await readJsonBodyCapped(request, maxBytes);
  if (result.ok) return result;
  return { ok: false, response: json({ error: result.error }, result.error === "payload_too_large" ? 413 : 400) };
}

/**
 * What a publishing route answers for an unexpected error (not a `SiteError`): without it the editor would show
 * the disk sentence of `io_error`, and the operator would close programs for a problem the disk never had.
 */
export const PUBLISHING_STOPPED_SENTENCE =
  "Η ενέργεια δημοσίευσης σταμάτησε από ένα απρόσμενο σφάλμα του επεξεργαστή, όχι από πρόβλημα του δίσκου. Ό,τι έγινε ως εκεί φαίνεται στο «Αρχείο ενεργειών…» του ιστότοπου (μενού ⋯ της κάρτας)· δοκιμάστε ξανά, και αν επαναληφθεί, οι λεπτομέρειες είναι στο παράθυρο όπου τρέχει ο επεξεργαστής.";

/**
 * A `SiteError` as its status and `{error, message, …details}`; anything else a logged 500 `io_error`, with
 * `unexpected` as its message when given (the publishing routes), else none (the editor's disk sentence). A database
 * error (`isDatabaseError`) names the client list instead, before either (AUD-17-d-001).
 */
export function siteErrorResponse(err: unknown, unexpected?: string): Response {
  if (err instanceof SiteError) return json({ ...err.details, error: err.code, message: err.message }, err.status);
  // Through the one redaction (plan 35): an unexpected error from a publishing step may quote a provider's answer.
  const text = redact(err instanceof Error ? (err.stack ?? err.message) : String(err));
  console.error("[restoria/sites]", text);
  logEditorError(`[restoria/sites] ${text}`);
  if (isDatabaseError(err)) return json({ error: "io_error", message: ui(databaseErrorSentence(err)) }, 500);
  return json(unexpected ? { error: "io_error", message: unexpected } : { error: "io_error" }, 500);
}

const FILE_TYPES: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
  ico: "image/x-icon",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/**
 * How long the editor's browser may reuse a site's media file before asking again (audit 37 B-2): private (this
 * computer only) and short, since a file can still be replaced on disk by hand; asking again costs a 304 when it
 * did not change (`stamp`).
 */
export const MEDIA_CACHE_CONTROL = "private, max-age=60";

/** What identifies one version of a served file: its `ETag` and `Last-Modified` headers. */
export interface FileStamp {
  etag: string;
  lastModified: string;
}

/**
 * A site file (already contained by `resolveSiteFile`) as a response: read whole with `readFileSync` (no open
 * handle outlives the request, which would block a trash rename on Windows), typed by extension, `nosniff`; an
 * SVG may run nothing (`default-src 'none'`), and a public file answers without ranges. Never cached, unless a
 * `stamp` is given (a media file): then briefly (`MEDIA_CACHE_CONTROL`), with its `ETag` and `Last-Modified`.
 * `body` replaces the file's own bytes (a resized copy of a photo, which keeps the file's type).
 */
export function fileResponse(file: string, area: "media" | "public", options: { body?: Uint8Array<ArrayBuffer>; stamp?: FileStamp } = {}): Response {
  const ext = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  const headers: Record<string, string> = {
    "Content-Type": FILE_TYPES[ext] ?? "application/octet-stream",
    "Cache-Control": options.stamp ? MEDIA_CACHE_CONTROL : "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (options.stamp) {
    headers.ETag = options.stamp.etag;
    headers["Last-Modified"] = options.stamp.lastModified;
  }
  if (ext === "svg") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'";
  if (area === "public") headers["Accept-Ranges"] = "none";
  // The Buffer is a Uint8Array over its own ArrayBuffer: served as it is, not copied a second time.
  return new Response(options.body ?? readFileSync(file), { status: 200, headers });
}

/**
 * Run a handler body, answering any throw through `siteErrorResponse` (`unexpected`: see there). The server's own
 * texts first take the editor's interface language, so a sentence built here is in the language the page shows
 * (`editor-settings.ts`); a store that cannot be read leaves the language as it was and never refuses the request.
 */
export async function handle(run: () => Response | Promise<Response>, unexpected?: string): Promise<Response> {
  // Every route is timed as a whole (phase `handler`), so a slow one is in `editor-slow.log` even without a named step.
  const route = currentRoute();
  try {
    return await timed(route, "handler", async () => {
      await timed(route, "applyStoredUiLanguage", () => applyStoredUiLanguage()).catch(() => undefined);
      return await run();
    });
  } catch (err) {
    return siteErrorResponse(err, unexpected);
  }
}

/** `handle` for a publishing route: an unexpected error says publishing stopped (`PUBLISHING_STOPPED_SENTENCE`). */
export function handlePublishing(run: () => Response | Promise<Response>): Promise<Response> {
  return handle(run, PUBLISHING_STOPPED_SENTENCE);
}
