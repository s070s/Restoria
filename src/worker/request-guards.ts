/**
 * Cheap CSRF guards and size-capped body readers for the Worker's public `POST /api/newsletter` (`./newsletter`) and
 * `POST /api/forms/:formId` (`./forms`), and for the local editor's own routes, which reuse the caps.
 *
 * Each header is enforced only when it is present — `Sec-Fetch-Site` is missing on old browsers and non-browser
 * clients, and `Origin` is absent on same-origin `GET`/`HEAD` — so only a request the browser itself labels
 * cross-site is refused. `application/json` is the second layer: a cross-site page cannot send that content type
 * without a CORS preflight, and this Worker never answers one. (The `/admin` editor's routes these guards were first
 * written for went with `/admin`, plan 62.)
 *
 * The size-capped replacements: `readJsonBodyCapped` for `request.json()` and `readBytesCapped` for
 * `request.formData()`'s unbounded read.
 */

/** `false` when the browser says the request did not come from this same
 *  origin: `Sec-Fetch-Site` of `cross-site` or `same-site` (a sibling
 *  subdomain is not this origin), or an `Origin` header (including the
 *  literal `null` of a sandboxed/opaque origin) that differs from the
 *  request's own origin. */
export function isSameOriginRequest(request: Request): boolean {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return false;
  return true;
}

/** `true` only for a `Content-Type` whose media type is exactly
 *  `application/json` (parameters such as `; charset=utf-8` are fine). A
 *  missing header, `text/plain`, a form type, or a look-alike such as
 *  `application/json-patch+json` is not. */
export function isJsonRequest(request: Request): boolean {
  const mediaType = (request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  return mediaType === "application/json";
}

/** Largest draft body the local editor will read (`sites/[slug]/api/draft`). A real `content.json` is a few hundred
 *  KB, so 8 MiB leaves an order of magnitude of headroom. */
export const MAX_DRAFT_BYTES = 8 * 1024 * 1024;

/** Largest local media upload (`sites/[slug]/api/media`). Images travel as base64 data URLs (4/3 of their decoded
 *  size), so this is about 45 MiB of images (`publish-status.ts`). */
export const MAX_PUBLISH_BYTES = 60 * 1024 * 1024;

/** Largest `POST /api/newsletter` body — that route is open to anyone, and the
 *  only thing a signup carries is `{"email":"…"}`: about 270 bytes for the
 *  longest address, so 4 KiB is generous. */
export const MAX_NEWSLETTER_BYTES = 4 * 1024;

/** `payload_too_large` answers 413, `invalid_json` 400. */
type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; error: "payload_too_large" | "invalid_json" };

/** `true` when the request states, in a plain-number `Content-Length`, a body
 *  bigger than `maxBytes` — anything else (no header, `abc`, `-5`) says nothing. */
function declaresMoreThan(request: Request, maxBytes: number): boolean {
  const declared = (request.headers.get("Content-Length") ?? "").trim();
  return /^\d+$/.test(declared) && Number(declared) > maxBytes;
}

/**
 * The request body parsed as JSON, unless it is over `maxBytes` (counted in
 * bytes, not characters) — replaces a bare `request.json()`, which reads
 * whatever it is sent. A `Content-Length` over the cap is refused without
 * reading a byte; otherwise the stream is read chunk by chunk and dropped the
 * moment it passes the cap, because a chunked upload has no `Content-Length`
 * and a client can state a false one — so the body is never held in memory
 * beyond the cap plus one chunk, and nothing is parsed, decoded or stored
 * from an oversized request. An empty or malformed body is `invalid_json`.
 */
export async function readJsonBodyCapped(request: Request, maxBytes: number): Promise<JsonBodyResult> {
  if (declaresMoreThan(request, maxBytes)) return { ok: false, error: "payload_too_large" };

  const text = await readTextCapped(request, maxBytes);
  if (text === null) return { ok: false, error: "payload_too_large" };
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "invalid_json" };
  }
}

/**
 * The raw request body, or `null` when it is over `maxBytes` — the same two
 * layers as `readJsonBodyCapped` (a `Content-Length` over the cap is refused
 * unread; otherwise the stream is dropped the moment it passes the cap), for a
 * body that is not JSON. `POST /api/forms/:formId` uses it ahead of the
 * platform's `formData()`, which buffers and parses whatever it is handed; the
 * caller hands the bytes back to `new Response(bytes, { headers })` to parse.
 * Held in memory only up to the cap, plus the one copy made to join the chunks.
 * No body is zero bytes.
 */
export async function readBytesCapped(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (declaresMoreThan(request, maxBytes)) return null;
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** The body decoded as UTF-8, or `null` as soon as more than `maxBytes` bytes
 *  have arrived (the rest of the stream is cancelled unread). */
async function readTextCapped(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}
