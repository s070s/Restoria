/**
 * HTTP byte ranges (RFC 9110 §14) for the self-hosted intro video (plan 33). Pure: standard `Request` /
 * `Response` / `Blob` only, so it runs in the Cloudflare Worker (`src/worker/video.ts`) and in a plain Node
 * test alike.
 *
 * Why it exists: Workers Static Assets answers EVERY request with the whole file (`200`, no `Accept-Ranges`).
 * Chrome and Firefox tolerate that for a video (no seeking past what is buffered), but Safari and every
 * iPhone refuse to play a video from a server that does not answer `Range` with `206 Partial Content`.
 * Only `/images/video/*` is routed through the Worker (`assets.run_worker_first` in `wrangler.jsonc`).
 *
 * No JavaScript ever touches the bytes: the assets service hands its body over in 4 KB chunks, so cutting a
 * range out of a 20 MB file chunk by chunk would be thousands of JS iterations per request, far beyond the
 * 10 ms CPU budget of the free Workers plan. Instead the file is read once into a `Blob` (a native call) and
 * `Blob.slice()` cuts the range (also native); the runtime streams the slice and sets `Content-Length`.
 *
 * Ported as it is from the `dr-deigmatias` fork (plan 33; its 8100d97 and 7c0cf0f).
 */

/** What a `Range` request header asks for, measured against a resource of `size` bytes. */
type ByteRange =
  /** No usable range (absent, another unit, several ranges, bad syntax): serve the whole resource. */
  | { kind: "none" }
  /** One satisfiable range, both ends inclusive and inside the resource. */
  | { kind: "partial"; start: number; end: number }
  /** A syntactically valid range that starts beyond the end of the resource: answer 416. */
  | { kind: "unsatisfiable" };

const SINGLE_RANGE = /^bytes=(\d*)-(\d*)$/i;

/**
 * Parses a `Range` header. Only ONE `bytes` range is honoured: a multi-range request ("bytes=0-1,5-6"), a
 * different unit and malformed syntax all read as "no range", which RFC 9110 allows (a server may ignore
 * `Range`) and which makes the caller serve the whole file with 200.
 */
export function parseByteRange(header: string | null, size: number): ByteRange {
  if (!header) return { kind: "none" };
  const match = SINGLE_RANGE.exec(header.trim());
  if (!match) return { kind: "none" };
  const [, first, last] = match;
  if (first === "" && last === "") return { kind: "none" };

  // bytes=-N : the last N bytes
  if (first === "") {
    const count = Number(last);
    if (count === 0 || size === 0) return { kind: "unsatisfiable" };
    return { kind: "partial", start: Math.max(size - count, 0), end: size - 1 };
  }

  const start = Number(first);
  if (!Number.isSafeInteger(start)) return { kind: "none" };
  // bytes=N- : from N to the end
  if (last === "") return start >= size ? { kind: "unsatisfiable" } : { kind: "partial", start, end: size - 1 };

  // bytes=N-M : M is clamped to the last byte; M < N is invalid syntax and is ignored
  const end = Number(last);
  if (!Number.isSafeInteger(end) || end < start) return { kind: "none" };
  return start >= size ? { kind: "unsatisfiable" } : { kind: "partial", start, end: Math.min(end, size - 1) };
}

interface RangeOptions {
  /** Replaces the upstream `Cache-Control` on every answer (the assets service sends `max-age=0, must-revalidate`). */
  cacheControl?: string;
}

/** The upstream headers plus `Accept-Ranges: bytes` (and the replacement `Cache-Control`, when there is one). */
function answerHeaders(upstream: Headers, options: RangeOptions): Headers {
  const headers = new Headers(upstream);
  headers.set("Accept-Ranges", "bytes");
  if (options.cacheControl) headers.set("Cache-Control", options.cacheControl);
  return headers;
}

/**
 * A request without a usable `Range`: the whole file, its body streamed straight through (no JavaScript per
 * chunk), with `Accept-Ranges: bytes` added. HEAD gets the headers only. A 304 keeps its validators but gets the
 * replacement `Cache-Control` as well (a browser refreshes the stored headers from a 304, so the assets service's
 * `max-age=0` would otherwise replace the file's freshness); any other non-200 answer (404 ...) is passed
 * through untouched.
 */
export function passThrough(request: Request, upstream: Response, options: RangeOptions = {}): Response {
  if (upstream.status === 304) {
    const headers = new Headers(upstream.headers);
    if (options.cacheControl) headers.set("Cache-Control", options.cacheControl);
    return new Response(null, { status: 304, headers });
  }
  if (upstream.status !== 200) return upstream;
  const isHead = request.method === "HEAD";
  if (isHead) void upstream.body?.cancel();
  return new Response(isHead ? null : upstream.body, { status: 200, headers: answerHeaders(upstream.headers, options) });
}

/**
 * The answer to a `Range` request (GET or HEAD) for `file`, the whole resource, with `upstream` its headers:
 *  - no usable `Range`, or an `If-Range` that no longer matches the ETag: 200 with the whole file;
 *  - one satisfiable range: 206 with `Content-Range` and exactly those bytes;
 *  - a range past the end: 416 whose `Content-Range` names only the size (`bytes`, a star, `/`, the size).
 * Every answer says `Accept-Ranges: bytes`. HEAD gets the same status and headers without a body.
 */
export function rangeResponse(
  request: Request,
  file: Blob,
  upstream: Headers,
  options: RangeOptions = {},
): Response {
  const isHead = request.method === "HEAD";
  const headers = answerHeaders(upstream, options);
  const respond = (status: number, body: Blob | null, length: number | null): Response => {
    if (length === null) headers.delete("Content-Length");
    else headers.set("Content-Length", String(length));
    return new Response(isHead ? null : body, { status, headers });
  };
  const whole = () => respond(200, file, file.size);

  const ifRange = request.headers.get("If-Range");
  // A validator that is not the current strong ETag (a date, a stale tag) means: send the whole, current file.
  if (ifRange !== null && ifRange !== upstream.get("ETag")) return whole();

  const range = parseByteRange(request.headers.get("Range"), file.size);
  if (range.kind === "none") return whole();
  if (range.kind === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${file.size}`);
    return respond(416, null, null);
  }
  headers.set("Content-Range", `bytes ${range.start}-${range.end}/${file.size}`);
  return respond(206, file.slice(range.start, range.end + 1), range.end - range.start + 1);
}
