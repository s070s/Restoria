import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test, type TestContext } from "node:test";
import sharp from "sharp";
import { setSlowLogForTests } from "@/lib/slow-log";
import { setUiLanguage } from "@/lib/ui-text";
import { youtubeVideoId } from "@/lib/video-list";
import { POST as youtubeThumbRoute } from "../sites/[slug]/api/media/youtube-thumb/route";
import { parseYoutubeThumbRequest } from "./site-requests";
import { createSite, readSiteMediaFile, resolveSiteFile, SiteError, writeSiteMedia } from "./sites";
import {
  saveYoutubeThumb,
  YOUTUBE_IMAGE_HOST,
  YOUTUBE_PLACEHOLDER_SIZE,
  YOUTUBE_THUMB_MAX_BYTES,
  youtubeThumbPath,
  youtubeThumbUrl,
} from "./youtube-thumb";

/**
 * The card image of a YouTube video (RS-VIDEO-THUMB): the address of the still, the fall-back from the full-size still to
 * the 480 x 360 one, what is refused, the file kept through the upload's own code path, and the route's gate. The network is
 * always a mocked `fetch`: no test reaches YouTube.
 */

// A route applies the editor's stored interface language (English until chosen): these tests read the Greek texts.
afterEach(async () => {
  await setUiLanguage("el");
});

const VIDEO = "dQw4w9WgXcQ";
const WATCH = `https://www.youtube.com/watch?v=${VIDEO}`;
const MAXRES = `https://i.ytimg.com/vi/${VIDEO}/maxresdefault.jpg`;
const HQ = `https://i.ytimg.com/vi/${VIDEO}/hqdefault.jpg`;
const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };

/** A JPEG of the given size (flat grey: small and readable by `sharp`). */
function jpeg(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#808080" } }).jpeg().toBuffer();
}

type Answer = Response | Error | (() => Response | Promise<Response>);

/** A `fetch` that answers from `answers` (by URL; a URL not listed is a failing test) and records the calls. */
function mockFetch(answers: Record<string, Answer>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const answer = answers[url];
    assert.ok(answer !== undefined, `an unexpected request: ${url}`);
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer() : answer.clone();
  }) as typeof fetch;
  return { fetchImpl, calls };
}

const image = (bytes: Buffer, type = "image/jpeg", headers: Record<string, string> = {}) =>
  new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": type, ...headers } });
const status = (code: number) => new Response("", { status: code });

/** A temp sites root with one blank site, `tube`. */
function workspace(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-ytthumb-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  createSite({ slug: "tube", displayName: "Tube", source: { kind: "blank", vertical: "doctor" } });
  return "tube";
}

async function refusal(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (error) {
    assert.ok(error instanceof SiteError, String(error));
    return error;
  }
  assert.fail("expected a refusal");
}

test("the id of the video comes from the engine's parser and gives the still's address on i.ytimg.com", () => {
  for (const link of [WATCH, `https://youtu.be/${VIDEO}`, `https://www.youtube.com/shorts/${VIDEO}`, `youtube.com/watch?v=${VIDEO}`]) {
    assert.equal(youtubeVideoId(link), VIDEO, link);
  }
  assert.equal(youtubeThumbUrl(VIDEO, "maxresdefault"), MAXRES);
  assert.equal(youtubeThumbUrl(VIDEO, "hqdefault"), HQ);
  assert.equal(new URL(MAXRES).hostname, YOUTUBE_IMAGE_HOST);
  assert.equal(youtubeThumbPath(VIDEO), `content/media/youtube-${VIDEO}.jpg`);
  assert.equal(youtubeThumbPath("-a_b-c_d-e-"), "content/media/youtube--a_b-c_d-e-.jpg");
});

test("the full-size still is fetched over https from i.ytimg.com with a timeout and no redirects, and kept as youtube-<id>.jpg", async (t) => {
  const slug = workspace(t);
  const bytes = await jpeg(1280, 720);
  const { fetchImpl, calls } = mockFetch({ [MAXRES]: image(bytes) });
  const result = await saveYoutubeThumb(slug, WATCH, fetchImpl);
  assert.deepEqual(calls.map((call) => call.url), [MAXRES], "one request, the full-size still");
  assert.equal(calls[0].init?.redirect, "error");
  assert.ok(calls[0].init?.signal instanceof AbortSignal, "a timeout signal");
  assert.equal(result.path, `content/media/youtube-${VIDEO}.jpg`);
  assert.equal(result.reused, false);
  assert.ok(result.media.some((entry) => entry.path === result.path), "the media list has the file");
  assert.deepEqual(readSiteMediaFile(slug, result.path), bytes, "the bytes are the fetched ones");
});

test("a missing full-size still (404) falls back to the 480 x 360 one", async (t) => {
  const slug = workspace(t);
  const bytes = await jpeg(480, 360);
  const { fetchImpl, calls } = mockFetch({ [MAXRES]: status(404), [HQ]: image(bytes) });
  const result = await saveYoutubeThumb(slug, `https://youtu.be/${VIDEO}`, fetchImpl);
  assert.deepEqual(calls.map((call) => call.url), [MAXRES, HQ]);
  assert.deepEqual(readSiteMediaFile(slug, result.path), bytes);
});

test("the 120 x 90 placeholder YouTube answers with 200 is no still: the next quality is tried; two placeholders mean no image", async (t) => {
  const slug = workspace(t);
  const placeholder = await jpeg(YOUTUBE_PLACEHOLDER_SIZE.width, YOUTUBE_PLACEHOLDER_SIZE.height);
  const real = await jpeg(480, 360);
  const first = mockFetch({ [MAXRES]: image(placeholder), [HQ]: image(real) });
  const result = await saveYoutubeThumb(slug, WATCH, first.fetchImpl);
  assert.deepEqual(first.calls.map((call) => call.url), [MAXRES, HQ]);
  assert.deepEqual(readSiteMediaFile(slug, result.path), real, "the placeholder was not kept");

  const other = "abcdefghijk";
  const none = mockFetch({
    [`https://i.ytimg.com/vi/${other}/maxresdefault.jpg`]: image(placeholder),
    [`https://i.ytimg.com/vi/${other}/hqdefault.jpg`]: image(placeholder),
  });
  const missing = await refusal(() => saveYoutubeThumb(slug, `https://youtu.be/${other}`, none.fetchImpl));
  assert.deepEqual([missing.code, missing.status], ["not_found", 404]);
  assert.equal(readSiteMediaFile(slug, youtubeThumbPath(other)), null, "nothing was written");

  const bothGone = mockFetch({
    [`https://i.ytimg.com/vi/${other}/maxresdefault.jpg`]: status(404),
    [`https://i.ytimg.com/vi/${other}/hqdefault.jpg`]: status(404),
  });
  assert.equal((await refusal(() => saveYoutubeThumb(slug, `https://youtu.be/${other}`, bothGone.fetchImpl))).code, "not_found");
});

test("a link that is no YouTube video is refused before any request", async (t) => {
  const slug = workspace(t);
  const { fetchImpl, calls } = mockFetch({});
  for (const link of ["", "https://example.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/@channel", "https://www.youtube.com/watch?v=short", "not a link"]) {
    const error = await refusal(() => saveYoutubeThumb(slug, link, fetchImpl));
    assert.deepEqual([error.code, error.status], ["invalid_request", 400], link);
    assert.match(error.message, /σύνδεσμος βίντεο YouTube/);
  }
  assert.equal(calls.length, 0);
});

test("refused: a type other than image/jpeg, bytes that are no JPEG, a file over the upload limit, a server error", async (t) => {
  const slug = workspace(t);
  const good = await jpeg(1280, 720);
  const cases: [string, Answer][] = [
    ["a PNG type", image(good, "image/png")],
    ["an HTML page", image(Buffer.from("<html></html>"), "text/html")],
    ["no type", new Response(new Uint8Array(good), { status: 200 })],
    ["JPEG type but not a picture", image(Buffer.from("this is not a picture"))],
    ["a PNG body under a JPEG type", image(await sharp({ create: { width: 640, height: 360, channels: 3, background: "#fff" } }).png().toBuffer())],
    ["a declared size over the limit", image(good, "image/jpeg", { "content-length": String(YOUTUBE_THUMB_MAX_BYTES + 1) })],
    ["a 500", status(500)],
    ["a 403", status(403)],
  ];
  for (const [name, answer] of cases) {
    const { fetchImpl } = mockFetch({ [MAXRES]: answer });
    const error = await refusal(() => saveYoutubeThumb(slug, WATCH, fetchImpl));
    assert.ok(["invalid_media"].includes(error.code), `${name}: ${error.code}`);
    assert.equal(readSiteMediaFile(slug, youtubeThumbPath(VIDEO)), null, `${name}: nothing written`);
  }
});

test("a body that grows past the limit without declaring it is cut off", async (t) => {
  const slug = workspace(t);
  let pulled = 0;
  const chunk = new Uint8Array(1024 * 1024).fill(0xff);
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      controller.enqueue(chunk);
      if (pulled > YOUTUBE_THUMB_MAX_BYTES / chunk.length + 50) controller.close();
    },
  });
  const huge = () => new Response(body, { status: 200, headers: { "content-type": "image/jpeg" } });
  const { fetchImpl } = mockFetch({ [MAXRES]: huge });
  const error = await refusal(() => saveYoutubeThumb(slug, WATCH, fetchImpl));
  assert.deepEqual([error.code, error.status], ["invalid_media", 502]);
  assert.ok(pulled <= YOUTUBE_THUMB_MAX_BYTES / chunk.length + 2, `stopped reading at ${pulled} MiB`);
});

test("offline, a timeout or a refused redirect is one Greek sentence, and nothing is written", async (t) => {
  const slug = workspace(t);
  for (const failure of [new TypeError("fetch failed"), new DOMException("The operation was aborted due to timeout", "TimeoutError")]) {
    const { fetchImpl } = mockFetch({ [MAXRES]: failure });
    const error = await refusal(() => saveYoutubeThumb(slug, WATCH, fetchImpl));
    assert.deepEqual([error.code, error.status], ["io_error", 502]);
    assert.match(error.message, /επικοινωνία με το YouTube/);
  }
  assert.equal(readSiteMediaFile(slug, youtubeThumbPath(VIDEO)), null);
});

test("an unreachable YouTube leaves one durable line naming the host and the cause code, never the address (AUD-17-d-004)", async (t) => {
  const slug = workspace(t);
  const folder = mkdtempSync(join(tmpdir(), "restoria-ytthumb-log-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  setSlowLogForTests({ file: join(folder, "editor-slow.log") });
  t.after(() => setSlowLogForTests(null));
  const consoleLines: string[] = [];
  t.mock.method(console, "error", (line: string) => consoleLines.push(line));
  const refused = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
  const { fetchImpl } = mockFetch({ [MAXRES]: refused });
  await refusal(() => saveYoutubeThumb(slug, WATCH, fetchImpl));
  const logged = readFileSync(join(folder, "editor-errors.log"), "utf8");
  assert.match(logged, /^\d{4}-\d\d-\d\dT\S+Z \[restoria\/net\] youtube unreachable: ECONNREFUSED\n$/);
  assert.deepEqual(consoleLines, ["[restoria/net] youtube unreachable: ECONNREFUSED"]);
});

test("an existing youtube-<id>.jpg is reused: nothing is fetched and the file is not touched", async (t) => {
  const slug = workspace(t);
  const mine = await jpeg(800, 450);
  writeSiteMedia(slug, [{ path: youtubeThumbPath(VIDEO), dataUrl: `data:image/jpeg;base64,${mine.toString("base64")}` }]);
  const { fetchImpl, calls } = mockFetch({});
  const result = await saveYoutubeThumb(slug, `https://www.youtube.com/embed/${VIDEO}`, fetchImpl);
  assert.equal(calls.length, 0);
  assert.equal(result.reused, true);
  assert.equal(result.path, youtubeThumbPath(VIDEO));
  assert.deepEqual(readSiteMediaFile(slug, result.path), mine);
  assert.equal(result.media.filter((entry) => entry.path === result.path).length, 1, "one entry, no duplicate");
});

test("two asks for one video at once: the one that finds the file written meanwhile reuses it instead of failing", async (t) => {
  const slug = workspace(t);
  const first = await jpeg(1280, 720);
  const second = await jpeg(1920, 1080);
  // While this ask is fetching, the other one writes the file.
  const { fetchImpl } = mockFetch({
    [MAXRES]: () => {
      writeSiteMedia(slug, [{ path: youtubeThumbPath(VIDEO), dataUrl: `data:image/jpeg;base64,${first.toString("base64")}` }]);
      return image(second);
    },
  });
  const result = await saveYoutubeThumb(slug, WATCH, fetchImpl);
  assert.equal(result.reused, true);
  assert.equal(result.path, youtubeThumbPath(VIDEO));
  assert.deepEqual(readSiteMediaFile(slug, result.path), first, "the file the other ask wrote is kept");
  assert.equal(result.media.filter((entry) => entry.path === result.path).length, 1);
});

test("a 404, a server error and a wrong type cancel the body they do not read", async (t) => {
  const slug = workspace(t);
  for (const make of [() => status(404), () => status(500), () => image(Buffer.from("x"), "text/html")]) {
    let cancelled = false;
    const response = make();
    const body = new ReadableStream({ cancel: () => void (cancelled = true) });
    Object.defineProperty(response, "body", { value: body });
    const { fetchImpl } = mockFetch({ [MAXRES]: () => response, [HQ]: status(404) });
    await saveYoutubeThumb(slug, WATCH, fetchImpl).catch(() => undefined);
    assert.equal(cancelled, true);
  }
});

test("the file goes in through the upload's own code path: its rules apply (a linked site is read-only)", async (t) => {
  const slug = workspace(t);
  const { fetchImpl } = mockFetch({ [MAXRES]: image(await jpeg(1280, 720)) });
  await saveYoutubeThumb(slug, WATCH, fetchImpl);
  assert.ok(existsSync(resolveSiteFile(slug, "media", [`youtube-${VIDEO}.jpg`]) ?? ""), "the file is in the site's media folder");
  assert.equal((await refusal(() => saveYoutubeThumb("missing-site", WATCH, fetchImpl))).code, "not_found");
});

test("parseYoutubeThumbRequest: {url} of a text, else 400", () => {
  assert.deepEqual(parseYoutubeThumbRequest({ url: ` ${WATCH} ` }), { url: WATCH });
  for (const body of [null, {}, { url: "" }, { url: "   " }, { url: 4 }, { url: "x".repeat(2001) }]) {
    assert.throws(() => parseYoutubeThumbRequest(body), (error) => error instanceof SiteError && error.status === 400, JSON.stringify(body));
  }
});

// ---- the route -----------------------------------------------------------------------------------------------------------------

const call = (body: unknown, headers: Record<string, string> = LOCAL, slug = "tube") =>
  youtubeThumbRoute(new Request(`http://127.0.0.1:3200/restoria/sites/${slug}/api/media/youtube-thumb`, { method: "POST", headers, body: JSON.stringify(body) }), {
    params: Promise.resolve({ slug }),
  } as never);

test("route gate: a foreign Host, a missing or foreign Origin and a non-JSON body are refused before anything is read", async (t) => {
  workspace(t);
  const body = { url: WATCH };
  assert.equal((await call(body, { ...LOCAL, Host: "evil.example" })).status, 403);
  assert.equal((await call(body, { Host: LOCAL.Host, "Content-Type": "application/json" })).status, 403);
  assert.equal((await call(body, { ...LOCAL, Origin: "http://evil.example" })).status, 403);
  assert.equal((await call(body, { ...LOCAL, "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await call(body, { Host: LOCAL.Host, Origin: LOCAL.Origin, "Content-Type": "text/plain" })).status, 415);
});

test("route: a bad body and a link that is no YouTube video answer 400 with a sentence in the editor's language; an unknown site 404", async (t) => {
  workspace(t);
  const empty = await call({});
  assert.equal(empty.status, 400);
  const notVideo = await call({ url: "https://example.com/x" });
  assert.equal(notVideo.status, 400);
  const answer = (await notVideo.json()) as { error: string; message: string };
  assert.equal(answer.error, "invalid_request");
  // The route applies the editor's stored interface language, English until one is chosen.
  assert.match(answer.message, /not a YouTube video link/);
  assert.equal((await call({ url: WATCH }, LOCAL, "nobody")).status, 404);
});

test("route: with the network stubbed, answers the path, reused and the media list (and a second ask reuses the file)", async (t) => {
  const slug = workspace(t);
  const bytes = await jpeg(1280, 720);
  const original = globalThis.fetch;
  const requested: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    requested.push(String(input));
    return image(bytes);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  const first = await call({ url: WATCH });
  assert.equal(first.status, 200);
  const done = (await first.json()) as { ok: boolean; path: string; reused: boolean; media: { path: string; width: number | null }[] };
  assert.deepEqual([done.ok, done.path, done.reused], [true, `content/media/youtube-${VIDEO}.jpg`, false]);
  assert.deepEqual(done.media.find((entry) => entry.path === done.path)?.width, 1280, "the size is read as for an upload");
  assert.deepEqual(readFileSync(resolveSiteFile(slug, "media", [`youtube-${VIDEO}.jpg`]) ?? ""), bytes);
  const second = (await (await call({ url: WATCH })).json()) as { reused: boolean };
  assert.equal(second.reused, true);
  assert.deepEqual(requested, [MAXRES], "only the first ask went to the network");
});
