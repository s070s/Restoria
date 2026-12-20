/**
 * The self-hosted video route of the Worker (plan 33): `GET` / `HEAD` under `/images/video/` (the site's own files)
 * and `/media/video/` (videos of the media library, `content/media/video/`, plan 39 A10) are answered with
 * HTTP byte ranges (`206 Partial Content`), which Workers Static Assets never does and Safari and every iPhone
 * require. `src/worker/index.ts` calls this before anything else and only for this prefix; the byte-range logic
 * itself is pure and lives in `src/lib/http-range.ts` (unit-tested there).
 *
 * `wrangler.jsonc`'s `assets.run_worker_first` lists each `VIDEO_PREFIXES` entry + `*` next to `/api/*`, so only these URLs
 * reach the Worker and every other static request is served by the assets service without a Worker invocation.
 * `video.test.ts` reads `wrangler.jsonc` and fails when code and config drift apart.
 *
 * The route touches nothing of the `/api/*` handling: no same-origin or JSON check, no rate limit, no Access
 * (a public file, read only), and no other path can reach it. It lives in its own module, like the other
 * routes, and the constant is exported from here rather than from the entry module: a Worker's entry module
 * exports what the runtime is handed (the handler), and this repo has never exported anything else from it.
 *
 * Ported from the `dr-deigmatias` fork's `worker/index.ts` (plan 33; its 8100d97 and 7c0cf0f).
 */
import { passThrough, rangeResponse } from "@/lib/http-range";

/**
 * The URL prefixes answered with byte ranges. `wrangler.jsonc` routes each `prefix + "*"` through the Worker.
 * `/media/video/` is where `content/media/video/…` lands (the media mirror of `scripts/optimize-media.mjs`): a video
 * of the media library only plays on an iPhone from there.
 */
export const VIDEO_PREFIXES = ["/images/video/", "/media/video/"] as const;

/** Whether a request path is one of the video files the Worker answers with byte ranges. */
export function isVideoPath(pathname: string): boolean {
  return VIDEO_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** The one binding this route uses: the static assets of the site. */
interface VideoEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** The video files are not content-hashed: a day of browser cache, then a cheap revalidation. */
const OPTIONS = { cacheControl: "public, max-age=86400" };

/**
 * The whole file per ETag, kept for the life of the isolate: the second and later range requests for a file
 * cost one native `Blob.slice()` instead of re-reading 8-20 MB. The ETag changes whenever the file does.
 */
const files = new Map<string, Blob>();

/**
 * The most bytes the kept files may add up to (plan 39 A11). A Worker isolate has 128 MB of memory and one asset
 * may be 25 MiB, so a count cap (4 files) could mean 100 MB; this is a byte cap, and with room for the file being
 * read next it stays far below the limit. A file bigger than the cap is read per request, never kept.
 */
export const MAX_CACHED_BYTES = 48 * 1024 * 1024;

/** Keeps `file` under `etag`, dropping the oldest kept files until all of them fit in `maxBytes`. */
export function rememberFile(kept: Map<string, Blob>, etag: string, file: Blob, maxBytes: number = MAX_CACHED_BYTES): void {
  if (file.size > maxBytes) return;
  kept.delete(etag); // a re-read file becomes the newest
  let total = file.size;
  for (const other of kept.values()) total += other.size;
  for (const oldest of [...kept.keys()]) {
    if (total <= maxBytes) break;
    total -= kept.get(oldest)?.size ?? 0;
    kept.delete(oldest);
  }
  kept.set(etag, file);
}

/**
 * Answers one request for a file under a `VIDEO_PREFIXES` entry: the whole file with `Accept-Ranges`, a `206` slice, a
 * `416`, a `304` or the assets service's own `404`. Any method but `GET` and `HEAD` goes straight to the assets
 * service, untouched.
 */
export async function handleVideoRequest(request: Request, env: VideoEnv): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);

  // Ask the assets service for the WHOLE file (it ignores Range anyway) and keep only the validator.
  const headers = new Headers();
  const noneMatch = request.headers.get("If-None-Match");
  if (noneMatch) headers.set("If-None-Match", noneMatch);
  // This route runs outside `answerEvenOnThrow`, so a failing assets service is answered here: 502, an empty body, and
  // only the error's name in the log.
  let upstream: Response;
  try {
    upstream = await env.ASSETS.fetch(new Request(request.url, { method: "GET", headers }));
  } catch (error) {
    console.error(`[video] the assets service failed: error=${error instanceof Error ? error.name : "unknown"}`);
    return new Response(null, { status: 502 });
  }

  // 304, 404 ...: as is. No Range: stream the body straight through.
  if (upstream.status !== 200 || !upstream.body || !request.headers.has("Range")) {
    return passThrough(request, upstream, OPTIONS);
  }

  const etag = upstream.headers.get("ETag");
  let file = etag ? files.get(etag) : undefined;
  if (file) {
    void upstream.body.cancel(); // already held: do not read it again
  } else {
    file = await upstream.blob(); // one native read of the whole file
    if (etag) rememberFile(files, etag, file);
  }
  return rangeResponse(request, file, upstream.headers, OPTIONS);
}
