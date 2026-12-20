import assert from "node:assert/strict";
import { test } from "node:test";
import type { HttpFetch } from "./http";
import { checkLinkPreview, imageSizeOf } from "./link-preview-check";

/** The cap the checker reads an image up to (`MAX_IMAGE_BYTES` in `link-preview-check.ts`). */
const MAX_IMAGE_BYTES = 256 * 1024;

/**
 * The automatic link-preview check of the guide step «Προεπισκόπηση συνδέσμου» (RS-ONBOARD-06): the live home page's
 * Open Graph tags and share image, read with GET calls to the site's own address only. A fake `fetch`: no request
 * leaves the machine.
 */

const DOMAIN = "https://dr-a.gr";
const WORKERS_DEV = "https://dr-a.dr-a.workers.dev";
const IMAGE_PATH = "/media/og-el.png";

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function jpeg(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(2 + 4 + 14 + 19);
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const frame = 20;
  bytes.set([0xff, 0xc0, 0x00, 0x11, 0x08], frame);
  const view = new DataView(bytes.buffer);
  view.setUint16(frame + 5, height);
  view.setUint16(frame + 7, width);
  return bytes;
}

function webp(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0, 0, 0, 0]);
  bytes.set([(width - 1) & 255, ((width - 1) >> 8) & 255, ((width - 1) >> 16) & 255], 24);
  bytes.set([(height - 1) & 255, ((height - 1) >> 8) & 255, ((height - 1) >> 16) & 255], 27);
  return bytes;
}

function page(tags: Readonly<Record<string, string>>): string {
  const metas = Object.entries(tags).map(([property, content]) => `<meta property="${property}" content="${content}"/>`);
  return `<!DOCTYPE html><html><head><title>Δρ</title>${metas.join("")}</head><body></body></html>`;
}

const GOOD_TAGS = { "og:title": "Δρ. Α", "og:description": "Ιατρείο", "og:image": `${DOMAIN}${IMAGE_PATH}` };

interface Call {
  readonly url: string;
  readonly method: string | undefined;
  readonly body: unknown;
}

/** A fake site: `routes` maps a full URL to a response, `failing` lists the URLs whose request throws. */
function fakeSite(routes: Readonly<Record<string, () => Response>>, failing: readonly string[] = []): { fetch: HttpFetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetch: HttpFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body });
    if (failing.includes(url)) throw new TypeError("fetch failed");
    const route = routes[url];
    return route ? route() : new Response("not found", { status: 404 });
  };
  return { fetch, calls };
}

const html = (text: string) => () => new Response(text, { status: 200, headers: { "content-type": "text/html" } });
const image = (bytes: Uint8Array) => () => new Response(bytes as BodyInit, { status: 200, headers: { "content-type": "image/png" } });

test("a good home page with a 1200x630 share image passes", async () => {
  const site = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: image(png(1200, 630)) });
  const result = await checkLinkPreview(site.fetch, [DOMAIN]);
  assert.equal(result.state, "pass");
  assert.match(result.note, /1200×630/);
});

test("only GET is used, only on the site's own addresses, never a form endpoint", async () => {
  const tags = { ...GOOD_TAGS, "og:image": `${WORKERS_DEV}${IMAGE_PATH}?v=2` };
  const site = fakeSite({ [`${WORKERS_DEV}/`]: html(page(tags)), [`${WORKERS_DEV}${IMAGE_PATH}?v=2`]: image(png(1200, 630)) });
  const result = await checkLinkPreview(site.fetch, [WORKERS_DEV]);
  assert.equal(result.state, "pass");
  assert.ok(site.calls.length >= 2);
  for (const call of site.calls) {
    assert.equal(call.method, "GET");
    assert.equal(call.body, undefined);
    assert.ok(call.url.startsWith(WORKERS_DEV), call.url);
    assert.doesNotMatch(call.url, /\/api\/forms/);
  }
});

test("a share image on another host fails and is never asked", async () => {
  const tags = { ...GOOD_TAGS, "og:image": `https://elsewhere.example${IMAGE_PATH}` };
  const site = fakeSite({ [`${WORKERS_DEV}/`]: html(page(tags)), [`https://elsewhere.example${IMAGE_PATH}`]: image(png(1200, 630)), [`${WORKERS_DEV}${IMAGE_PATH}`]: image(png(1200, 630)) });
  const result = await checkLinkPreview(site.fetch, [WORKERS_DEV]);
  assert.equal(result.state, "fail");
  assert.match(result.note, /elsewhere.example/);
  assert.deepEqual(site.calls.map((call) => call.url), [`${WORKERS_DEV}/`], "no request at all for the image");
});

test("no address, no request: the step stays open", async () => {
  const site = fakeSite({});
  assert.equal((await checkLinkPreview(site.fetch, [])).state, "unreadable");
  assert.equal(site.calls.length, 0);
});

test("a page without its tags fails and names them", async () => {
  const site = fakeSite({ [`${DOMAIN}/`]: html(page({ "og:title": "Δρ. Α" })) });
  const result = await checkLinkPreview(site.fetch, [DOMAIN]);
  assert.equal(result.state, "fail");
  assert.match(result.note, /og:description/);
  assert.match(result.note, /og:image/);
  assert.doesNotMatch(result.note, /og:title/);
});

test("a share image that is missing (404) fails", async () => {
  const site = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)) });
  const result = await checkLinkPreview(site.fetch, [DOMAIN]);
  assert.equal(result.state, "fail");
  assert.match(result.note, /404/);
});

test("a share image that is too small, or not an image, fails", async () => {
  const small = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: image(png(600, 315)) });
  const smallResult = await checkLinkPreview(small.fetch, [DOMAIN]);
  assert.equal(smallResult.state, "fail");
  assert.match(smallResult.note, /600×315/);

  const wrongShape = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: image(png(1200, 1200)) });
  assert.equal((await checkLinkPreview(wrongShape.fetch, [DOMAIN])).state, "fail", "a square card is cut in a preview");

  const notAnImage = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: html("<html>soft 404</html>") });
  assert.equal((await checkLinkPreview(notAnImage.fetch, [DOMAIN])).state, "fail");
});

test("a bigger card of the same shape passes", async () => {
  const site = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: image(jpeg(2400, 1260)) });
  assert.equal((await checkLinkPreview(site.fetch, [DOMAIN])).state, "pass");
});

test("a network error leaves the step open, on the page and on the image", async () => {
  const pageDown = fakeSite({}, [`${DOMAIN}/`]);
  assert.equal((await checkLinkPreview(pageDown.fetch, [DOMAIN])).state, "unreadable");

  const notThere = fakeSite({ [`${DOMAIN}/`]: () => new Response("busy", { status: 503 }) });
  assert.equal((await checkLinkPreview(notThere.fetch, [DOMAIN])).state, "unreadable", "a server error is no answer about the tags");

  const imageDown = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)) }, [`${DOMAIN}${IMAGE_PATH}`]);
  assert.equal((await checkLinkPreview(imageDown.fetch, [DOMAIN])).state, "unreadable");
});

test("an address that does not answer falls back to the next one", async () => {
  const site = fakeSite(
    { [`${WORKERS_DEV}/`]: html(page({ ...GOOD_TAGS, "og:image": `${WORKERS_DEV}${IMAGE_PATH}` })), [`${WORKERS_DEV}${IMAGE_PATH}`]: image(png(1200, 630)) },
    [`${DOMAIN}/`],
  );
  assert.equal((await checkLinkPreview(site.fetch, [DOMAIN, WORKERS_DEV])).state, "pass");
  assert.deepEqual(
    site.calls.map((call) => call.url),
    [`${DOMAIN}/`, `${WORKERS_DEV}/`, `${WORKERS_DEV}${IMAGE_PATH}`],
  );
});

test("an image named on the domain while the domain is down leaves the step open", async () => {
  const site = fakeSite({ [`${WORKERS_DEV}/`]: html(page({ ...GOOD_TAGS, "og:image": `${DOMAIN}${IMAGE_PATH}` })) }, [`${DOMAIN}/`, `${DOMAIN}${IMAGE_PATH}`]);
  const result = await checkLinkPreview(site.fetch, [DOMAIN, WORKERS_DEV]);
  assert.equal(result.state, "unreadable");
  assert.ok(site.calls.every((call) => call.url.startsWith(DOMAIN) || call.url.startsWith(WORKERS_DEV)));
});

test("the image is read only as far as its header: a huge body is cut at the cap", async () => {
  let delivered = 0;
  const chunk = new Uint8Array(16 * 1024);
  chunk.set(png(1200, 630));
  const endless = () =>
    new Response(
      new ReadableStream<Uint8Array>({
        pull(controller) {
          delivered += chunk.length;
          controller.enqueue(chunk);
        },
      }),
      { status: 200, headers: { "content-type": "image/png" } },
    );
  const site = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: endless });
  assert.equal((await checkLinkPreview(site.fetch, [DOMAIN])).state, "pass");
  assert.ok(delivered <= MAX_IMAGE_BYTES + 2 * chunk.length, `read ${delivered} bytes`);
});

test("a JPEG whose frame header is not within the cap leaves the step open, it is not called a bad image", async () => {
  const long = new Uint8Array(MAX_IMAGE_BYTES + 4096);
  long.set([0xff, 0xd8]);
  const site = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: image(long) });
  const result = await checkLinkPreview(site.fetch, [DOMAIN]);
  assert.equal(result.state, "unreadable");
  assert.match(result.note, /κεφαλίδα/);
  const short = fakeSite({ [`${DOMAIN}/`]: html(page(GOOD_TAGS)), [`${DOMAIN}${IMAGE_PATH}`]: image(new Uint8Array([0xff, 0xd8, 0, 0])) });
  assert.equal((await checkLinkPreview(short.fetch, [DOMAIN])).state, "fail", "a short broken file is a bad image");
});

test("the size is read from a PNG, a JPEG, a WebP and a GIF header", () => {
  assert.deepEqual(imageSizeOf(png(1200, 630)), { width: 1200, height: 630 });
  assert.deepEqual(imageSizeOf(jpeg(1200, 630)), { width: 1200, height: 630 });
  assert.deepEqual(imageSizeOf(webp(1200, 630)), { width: 1200, height: 630 });
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0xb0, 0x04, 0x76, 0x02]);
  assert.deepEqual(imageSizeOf(gif), { width: 1200, height: 630 });
  assert.equal(imageSizeOf(new Uint8Array([1, 2, 3])), null);
  assert.equal(imageSizeOf(new TextEncoder().encode("<html>")), null);
});
