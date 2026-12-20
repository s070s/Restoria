import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHUNK_RECOVERY_KEY,
  CHUNK_RECOVERY_WINDOW_MS,
  failedChunkUrls,
  isChunkLoadError,
  recoverFromChunkError,
  type ChunkRecoveryBrowser,
} from "./chunk-recovery";

/** A browser with its own storage, clock and records of what was fetched and reloaded. */
function fakeBrowser(options: { refuseStorage?: boolean; failingUrl?: string } = {}) {
  const saved = new Map<string, string>();
  const fetched: string[] = [];
  let reloads = 0;
  let clock = 1_000_000;
  const browser: ChunkRecoveryBrowser = {
    storage: () => {
      if (options.refuseStorage) throw new Error("SecurityError");
      return { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) };
    },
    pageFiles: () => ["/_next/static/chunks/main.js", "/_next/static/css/app.css"],
    refetch: async (url) => {
      fetched.push(url);
      if (url === options.failingUrl) throw new Error("network");
    },
    reload: () => void (reloads += 1),
    now: () => clock,
  };
  return {
    browser,
    fetched,
    saved,
    reloads: () => reloads,
    advance: (ms: number) => void (clock += ms),
  };
}

const webpackError = Object.assign(
  new Error("Loading chunk 412 failed.\n(error: https://dokimi.example/_next/static/chunks/412-ab12.js)"),
  { name: "ChunkLoadError" },
);
const turbopackError = new Error("Failed to load chunk /_next/static/chunks/0f3c.js from module 1234");

test("webpack and Turbopack code-file failures are recognised and their files named; other errors are not", () => {
  assert.equal(isChunkLoadError(webpackError), true);
  assert.equal(isChunkLoadError(turbopackError), true);
  assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined")), false);
  assert.equal(isChunkLoadError(undefined), false);
  assert.deepEqual(failedChunkUrls(webpackError), ["https://dokimi.example/_next/static/chunks/412-ab12.js"]);
  assert.deepEqual(failedChunkUrls(turbopackError), ["/_next/static/chunks/0f3c.js"]);
});

test("a failed code file refetches the named file and the page's files past the cache, then reloads once", async () => {
  const fake = fakeBrowser({ failingUrl: "/_next/static/css/app.css" });
  assert.equal(await recoverFromChunkError(turbopackError, fake.browser), true);
  assert.deepEqual(fake.fetched, ["/_next/static/chunks/0f3c.js", "/_next/static/chunks/main.js", "/_next/static/css/app.css"]);
  assert.equal(fake.reloads(), 1, "one failed refetch does not stop the reload");
  assert.ok(fake.saved.has(CHUNK_RECOVERY_KEY));
});

test("a second failure within a minute keeps the error page; after a minute the recovery runs again", async () => {
  const fake = fakeBrowser();
  await recoverFromChunkError(webpackError, fake.browser);
  fake.advance(CHUNK_RECOVERY_WINDOW_MS - 1);
  assert.equal(await recoverFromChunkError(webpackError, fake.browser), false);
  assert.equal(fake.reloads(), 1);
  fake.advance(1);
  assert.equal(await recoverFromChunkError(webpackError, fake.browser), true);
  assert.equal(fake.reloads(), 2);
});

test("other errors, and a browser that refuses site data, never reload", async () => {
  const plain = fakeBrowser();
  assert.equal(await recoverFromChunkError(new Error("bad content field"), plain.browser), false);
  const refusing = fakeBrowser({ refuseStorage: true });
  assert.equal(await recoverFromChunkError(webpackError, refusing.browser), false);
  assert.equal(plain.reloads() + refusing.reloads(), 0);
  assert.deepEqual(refusing.fetched, []);
});

test("the real window adapter refetches this site's own files only, past the cache, then reloads once", async () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const names = ["window", "document", "fetch"];
  const originals = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const saved = new Map<string, string>();
  const requests: { address: string; cache: RequestCache | undefined }[] = [];
  let reloads = 0;
  try {
    globals.window = {
      location: { href: "https://dokimi.example/el/blog", origin: "https://dokimi.example", reload: () => void (reloads += 1) },
      sessionStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) },
    };
    globals.document = {
      querySelectorAll: () => [
        { src: "https://dokimi.example/_next/static/chunks/main.js" },
        { href: "https://dokimi.example/_next/static/css/app.css" },
        { src: "https://cdn.other.example/_next/static/chunks/foreign.js" },
      ],
    };
    globals.fetch = async (address: URL, init?: RequestInit) => {
      requests.push({ address: address.href, cache: init?.cache });
      return new Response("");
    };

    const error = new Error(
      "Loading chunk 9 failed.\n(error: https://dokimi.example/_next/static/chunks/9-ff.js https://evil.example/_next/static/chunks/x.js)",
    );
    assert.equal(await recoverFromChunkError(error), true);

    assert.equal(reloads, 1);
    assert.ok(saved.has(CHUNK_RECOVERY_KEY));
    assert.deepEqual(
      requests.map((request) => request.address).sort(),
      [
        "https://dokimi.example/_next/static/chunks/9-ff.js",
        "https://dokimi.example/_next/static/chunks/main.js",
        "https://dokimi.example/_next/static/css/app.css",
      ],
      "no request leaves the site's own origin",
    );
    assert.ok(requests.every((request) => request.cache === "reload"));

    // The note the first recovery left in sessionStorage keeps a second failure on the error page.
    assert.equal(await recoverFromChunkError(error), false);
    assert.equal(reloads, 1);
  } finally {
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globals[name];
    }
  }
});
