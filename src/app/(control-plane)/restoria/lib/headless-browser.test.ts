import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { installedBrowser, OTHER_BROWSERS } from "../../../../../scripts/browser-paths.mjs";
import { BROWSER_TIMEOUT_MS, browserLauncher, DESKTOP_VIEWPORT, DevToolsPipe, launchArgs, launchBrowser, pageSession, PHONE_VIEWPORT, readyScript } from "./headless-browser";

/** The headless Chrome or Edge of «Δείγμα ιστότοπου» (plan 39 task 6): never started here; its switches and its pipe. */

const URL = "http://127.0.0.1:3200/restoria/sites/prospect-eleni/view";

test("the browser: CHROME_PATH first, then the usual Chrome and Edge folders; none = null", () => {
  const chrome = "D:/Chrome/chrome.exe";
  assert.equal(installedBrowser({ CHROME_PATH: chrome }, (path: string) => path === chrome), chrome);
  const edge = OTHER_BROWSERS.at(-1) as string;
  assert.equal(installedBrowser({}, (path: string) => path === edge), edge);
  const perUser = "C:/Users/me/AppData/Local/Google/Chrome/Application/chrome.exe";
  assert.equal(installedBrowser({ LOCALAPPDATA: "C:\\Users\\me\\AppData\\Local" }, (path: string) => path === perUser), perUser);
  assert.equal(installedBrowser({}, () => false), null);
});

test("the switches: headless, its own profile, the DevTools pipe; the page waits for its own content", () => {
  const args = launchArgs("C:/profile");
  assert.ok(args.includes("--headless=new"));
  assert.ok(args.includes("--user-data-dir=C:/profile"));
  assert.ok(args.includes("--remote-debugging-pipe"));
  // No window size: the page's size comes from device emulation (Chrome widens a 390 px window on Windows).
  assert.ok(!args.some((arg) => arg.startsWith("--window-size")));
  const script = readyScript('[data-x="1"]', 500);
  assert.ok(script.includes(JSON.stringify('[data-x="1"]')));
  assert.ok(script.includes("document.fonts.ready"));
  assert.deepEqual([PHONE_VIEWPORT.width, PHONE_VIEWPORT.mobile, DESKTOP_VIEWPORT.width], [390, true, 1366]);
});

test("the DevTools pipe: NUL-ended messages, answers by id, events by name, everything fails when it closes", async () => {
  const toBrowser = new PassThrough();
  const fromBrowser = new PassThrough();
  const pipe = new DevToolsPipe(toBrowser, fromBrowser);
  const written: string[] = [];
  toBrowser.setEncoding("utf8");
  toBrowser.on("data", (chunk: string) => written.push(chunk));

  const answer = pipe.send("Page.navigate", { url: URL }, "session-1");
  const loaded = pipe.nextEvent("Page.loadEventFired", "session-1");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(written.join(""), `${JSON.stringify({ id: 1, method: "Page.navigate", params: { url: URL }, sessionId: "session-1" })}\0`);
  // An answer split over two chunks, then an event of another page (ignored) and this page's.
  fromBrowser.write('{"id":1,"result":{"frame');
  fromBrowser.write('Id":"f"}}\0{"method":"Page.loadEventFired","sessionId":"other"}\0{"method":"Page.loadEventFired","sessionId":"session-1"}\0');
  assert.deepEqual(await answer, { frameId: "f" });
  await loaded;

  const refused = pipe.send("Page.captureScreenshot");
  fromBrowser.write('{"id":2,"error":{"message":"no page"}}\0');
  await assert.rejects(refused, /no page/);

  const waiting = pipe.send("Runtime.evaluate");
  fromBrowser.end();
  await assert.rejects(waiting, /closed/);
  await assert.rejects(pipe.send("Browser.close"), /closed/);
});

type Sent = { method: string; params?: Record<string, unknown> };

/** A page behind the pipe that records what it was sent; the size script answers a tall page, any other script `true`. */
function recordedPage(sent: Sent[], heard: Map<string, (params: Record<string, unknown>) => void> = new Map()) {
  return pageSession(
    async (method, params) => {
      sent.push({ method, params });
      if (method === "Page.captureScreenshot") return { data: Buffer.from("PNG").toString("base64") };
      const asksSize = String(params?.expression ?? "").includes("scrollHeight");
      return { result: { value: asksSize ? "[390,20000]" : true } };
    },
    async () => undefined,
    async () => undefined,
    (method, handle) => void heard.set(method, handle),
  );
}

test("the session: a colour scheme and reduced motion are set before the navigation; without options nothing new is sent", async () => {
  const sent: Sent[] = [];
  const session = recordedPage(sent);
  assert.equal(await session.show(URL, PHONE_VIEWPORT, "main", { colorScheme: "dark", reducedMotion: true }), true);
  assert.deepEqual(sent.map((call) => call.method), ["Emulation.setDeviceMetricsOverride", "Emulation.setEmulatedMedia", "Page.navigate", "Runtime.evaluate"]);
  assert.deepEqual(sent[1].params, {
    features: [
      { name: "prefers-color-scheme", value: "dark" },
      { name: "prefers-reduced-motion", value: "reduce" },
    ],
  });
  sent.length = 0;
  await session.show(URL, PHONE_VIEWPORT, "main");
  assert.deepEqual(sent.map((call) => call.method), ["Emulation.setDeviceMetricsOverride", "Page.navigate", "Runtime.evaluate"]);
});

test("the session: a full-page picture clips the page's scroll size (cut at 16000 px); evaluate answers the value", async () => {
  const sent: Sent[] = [];
  const session = recordedPage(sent);
  assert.equal(new TextDecoder().decode(await session.screenshot({ fullPage: true })), "PNG");
  assert.deepEqual(sent.at(-1)?.params, { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: 16000, scale: 1 } });
  await session.screenshot();
  assert.deepEqual(sent.at(-1)?.params, { format: "png" });
  assert.equal(await session.evaluate("document.title"), true);
  assert.deepEqual(sent.at(-1)?.params, { expression: "document.title", awaitPromise: true, returnByValue: true });
});

test("the session: held to its hosts, only a GET to one of them goes out; every other request is failed", async () => {
  const sent: Sent[] = [];
  const heard = new Map<string, (params: Record<string, unknown>) => void>();
  await recordedPage(sent, heard).allowOnly(["dr-a.gr", "127.0.0.1:5555"]);
  assert.deepEqual(sent, [{ method: "Fetch.enable", params: { patterns: [{ urlPattern: "*" }] } }]);
  const paused = heard.get("Fetch.requestPaused");
  assert.ok(paused);
  /** What the browser is told about one held request. */
  const verdict = (method: string, url: string) => {
    sent.length = 0;
    paused({ requestId: "r1", request: { method, url } });
    return sent.map((call) => [call.method, call.params]);
  };
  const goesOn = [["Fetch.continueRequest", { requestId: "r1" }]];
  const fails = [["Fetch.failRequest", { requestId: "r1", errorReason: "BlockedByClient" }]];
  for (const url of ["https://dr-a.gr/el?x=1", "http://dr-a.gr/a.css", "http://127.0.0.1:5555/el", "data:text/plain,a"]) assert.deepEqual(verdict("GET", url), goesOn, url);
  const elsewhere = ["https://static.cloudflareinsights.com/beacon.min.js", "https://dr-a.gr.evil.example/", "https://www.dr-a.gr/", "http://127.0.0.1:3200/restoria", "https://dr-a.gr@evil.example/", "wss://evil.example/", "not an address"];
  for (const url of elsewhere) assert.deepEqual(verdict("GET", url), fails, url);
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS", "HEAD"]) assert.deepEqual(verdict(method, "https://dr-a.gr/api/contact"), fails, method);
});

test("the DevTools pipe: a listener hears every one of its page's events, with what they tell", async () => {
  const fromBrowser = new PassThrough();
  const pipe = new DevToolsPipe(new PassThrough(), fromBrowser);
  const heard: unknown[] = [];
  pipe.onEvent("Fetch.requestPaused", "session-1", (params) => heard.push(params.requestId));
  for (const [sessionId, requestId] of [["session-1", "a"], ["other", "b"], ["session-1", "c"]]) {
    fromBrowser.write(`${JSON.stringify({ method: "Fetch.requestPaused", sessionId, params: { requestId } })}\0`);
  }
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(heard, ["a", "c"]);
});

test("the launchers: one per time limit; the sample's keeps 90 s", () => {
  assert.equal(BROWSER_TIMEOUT_MS, 90_000);
  assert.equal(typeof browserLauncher(BROWSER_TIMEOUT_MS), "function");
  assert.equal(typeof launchBrowser, "function");
});
