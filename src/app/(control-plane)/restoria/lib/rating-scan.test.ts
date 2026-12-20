import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mock, test } from "node:test";
import {
  chromeReader,
  DOCTOR_ANYTIME_TIMEOUT_MS,
  GOOGLE_TIMEOUT_MS,
  inEnglish,
  isGoogleMapsUrl,
  loadPlacePageReader,
  parseCount,
  parseDoctorAnytimeRating,
  parseGoogleMapsRating,
  parseScanRequest,
  readDoctorAnytime,
  ratingScanResponse,
  readGoogle,
  type PlacePageReaderLoad,
  type PlacePageReading,
} from "./rating-scan";
import { guard } from "./route-guards";
import { PLAYWRIGHT_CORE_FETCH } from "./technician-commands";

/**
 * «Ανάγνωση αριθμών» (plan 36): the parsers over hand-made sample pages
 * (`src/lib/test-fixtures/rating-scan/`), the two readers with a stand-in `fetch` and browser, and the route's
 * guard and answer. No test opens the network or a browser.
 */

const FIXTURES = join(process.cwd(), "src", "lib", "test-fixtures", "rating-scan");
const fixture = (name: string) => readFileSync(join(FIXTURES, name), "utf8");
const GOOGLE_PAGE = JSON.parse(fixture("google-maps-place.json")) as PlacePageReading;

const DA_URL = "https://www.doctoranytime.gr/d/Ourologos/papadopoulos-giorgos";
const MAPS_URL = "https://www.google.com/maps/place/Example/@37.97,23.72,17z/data=!3m1";
const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const NO_STAFF = {};

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/html" } });
}

/** The route as `route.ts` runs it: the write guard first, then the read-out. */
async function handleRatingScan(request: Request, deps: Parameters<typeof ratingScanResponse>[1], env: Record<string, string>) {
  return guard(request, "write", env) ?? ratingScanResponse(request, deps);
}

function scanRequest(body: unknown, headers: Record<string, string> = LOCAL): Request {
  return new Request("http://127.0.0.1:3200/restoria/sites/dr-a/api/rating-scan", { method: "POST", headers, body: JSON.stringify(body) });
}

test("DoctorAnytime: the JSON-LD AggregateRating wins, its 0–10 score halved to the 0–5 scale", () => {
  // 9.8 of 10 → 4.9 of 5; `reviewCount` (92) rather than `ratingCount` (95); not the badge's 9.1 / 40.
  assert.deepEqual(parseDoctorAnytimeRating(fixture("doctoranytime-jsonld.html")), { count: 92, average: 4.9 });
  // A plain «+», no `bestRating` (schema.org's default 5), `ratingCount` alone, numbers as numbers.
  const plain =
    '<script type="application/ld+json">{"@type":"Physician","aggregateRating":{"@type":"AggregateRating","ratingValue":4.73,"ratingCount":"1,204"}}</script>';
  assert.deepEqual(parseDoctorAnytimeRating(plain), { count: 1204, average: 4.73 });
});

test("DoctorAnytime: without JSON-LD the header badge is read; a page with neither gives nothing", () => {
  assert.deepEqual(parseDoctorAnytimeRating(fixture("doctoranytime-badge.html")), { count: 1204, average: 4.8 });
  assert.equal(parseDoctorAnytimeRating(fixture("doctoranytime-broken.html")), null);
  assert.equal(parseDoctorAnytimeRating(""), null);
  // An impossible score (above its own best) is no figure.
  assert.equal(
    parseDoctorAnytimeRating('<script type="application/ld+json">{"aggregateRating":{"ratingValue":"11","bestRating":"10","reviewCount":3}}</script>'),
    null,
  );
});

test("Google Maps: the place's own labels, not a single review's or a topic's; Greek labels; the header text as fallback", () => {
  assert.deepEqual(parseGoogleMapsRating(GOOGLE_PAGE), { count: 128, average: 4.6 });
  assert.deepEqual(parseGoogleMapsRating({ labels: ["4,8 αστέρια", "1.532 κριτικές"], text: "" }), { count: 1532, average: 4.8 });
  assert.deepEqual(parseGoogleMapsRating({ labels: [], text: GOOGLE_PAGE.text }), { count: 128, average: 4.6 });
  assert.equal(parseGoogleMapsRating({ labels: ["5 stars", "5 stars, 101 reviews"], text: "Overview" }), null);
  assert.equal(parseGoogleMapsRating({ labels: ["4.6 stars"], text: "" }), null, "an average without a count is not applied");
});

test("counts are read whatever the thousands separator", () => {
  assert.equal(parseCount("85,734"), 85734);
  assert.equal(parseCount("85.734"), 85734);
  assert.equal(parseCount("154"), 154);
  assert.equal(parseCount("—"), null);
});

test("DoctorAnytime reader: one GET with a 10 s limit; each failure is one Greek sentence", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const ok = await readDoctorAnytime(DA_URL, async (url, init) => {
    calls.push({ url: String(url), init });
    return htmlResponse(fixture("doctoranytime-jsonld.html"));
  });
  assert.deepEqual(ok, { ok: true, figures: { count: 92, average: 4.9 } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, DA_URL);
  assert.ok(calls[0].init?.signal instanceof AbortSignal, "the request carries a time limit");
  assert.equal(DOCTOR_ANYTIME_TIMEOUT_MS, 10_000);

  const sentence = /^\p{Lu}[^\n]*\.$/u;
  const cases: [string, typeof fetch, RegExp][] = [
    ["an error status", async () => htmlResponse("", 503), /σφάλμα 503/],
    ["a page without a rating", async () => htmlResponse(fixture("doctoranytime-broken.html")), /δεν έδειξε βαθμολογία/],
    ["a time-out", async () => Promise.reject(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" })), /10 δευτερόλεπτα/],
    ["no network", async () => Promise.reject(new TypeError("fetch failed")), /πρόσβαση στο internet/],
  ];
  for (const [name, fetchImpl, wording] of cases) {
    const scan = await readDoctorAnytime(DA_URL, fetchImpl);
    assert.equal(scan.ok, false, name);
    if (!scan.ok) {
      assert.match(scan.message, wording, name);
      assert.match(scan.message, sentence, name);
    }
  }
  const unset = await readDoctorAnytime(null, async () => assert.fail("no link, no request"));
  assert.deepEqual(unset, { ok: false, message: "Δεν έχει οριστεί σύνδεσμος DoctorAnytime στην ομάδα «Διαδίκτυο»." });
});

test("Google reader: the page read in the browser; no Chrome, a throw or a page without figures leave Google empty", async () => {
  const opened: [string, number][] = [];
  const reader = (reading: PlacePageReading): PlacePageReaderLoad => ({
    ok: true,
    read: async (url, timeoutMs) => {
      opened.push([url, timeoutMs]);
      return reading;
    },
  });
  assert.deepEqual(await readGoogle(MAPS_URL, () => reader(GOOGLE_PAGE)), { ok: true, figures: { count: 128, average: 4.6 } });
  assert.deepEqual(opened, [[MAPS_URL, GOOGLE_TIMEOUT_MS]], "one page, with the 20 s limit");
  assert.equal(GOOGLE_TIMEOUT_MS, 20_000);

  const missing = "Δεν βρέθηκε ο Google Chrome σε αυτόν τον υπολογιστή, οπότε το Google δεν διαβάστηκε.";
  assert.deepEqual(await readGoogle(MAPS_URL, () => ({ ok: false, message: missing })), { ok: false, message: missing });
  const empty = await readGoogle(MAPS_URL, () => reader({ labels: [], text: "" }));
  assert.ok(!empty.ok && /δεν έδειξε αριθμό κριτικών/.test(empty.message));
  const crashed = await readGoogle(MAPS_URL, () => ({ ok: true, read: async () => Promise.reject(new Error("Target closed")) }));
  assert.ok(!crashed.ok && /δεν μπόρεσε να ανοίξει/.test(crashed.message));
  const unset = await readGoogle(null, () => assert.fail("no link, no browser"));
  assert.ok(!unset.ok && /Google Maps/.test(unset.message));
});

test("Google reader: a browser that never answers is given up after 20 s", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const pending = readGoogle(MAPS_URL, () => ({ ok: true, read: () => new Promise<PlacePageReading>(() => {}) }));
    mock.timers.tick(GOOGLE_TIMEOUT_MS);
    const scan = await pending;
    assert.ok(!scan.ok && /20 δευτερόλεπτα/.test(scan.message));
  } finally {
    mock.timers.reset();
  }
});

test("Chrome reader: a page that never answers is closed at the deadline, so no off-screen Chrome stays open", async () => {
  let closed = 0;
  let failPage: (error: Error) => void = () => {};
  const page = {
    goto: async () => undefined,
    url: () => MAPS_URL,
    getByRole: () => assert.fail("no consent page here"),
    // Google's page stops answering: the call hangs until the browser closes under it.
    evaluate: () => new Promise((_resolve, reject) => (failPage = reject)),
  };
  const browser = {
    newContext: async () => ({ newPage: async () => page }),
    close: async () => {
      closed += 1;
      failPage(new Error("Target closed"));
    },
  };
  const playwright = { chromium: { launch: async () => browser } } as unknown as Parameters<typeof chromeReader>[0];
  const read = chromeReader(playwright, "chrome.exe");
  await assert.rejects(read(MAPS_URL, 50), /Target closed/);
  assert.ok(closed >= 1, "the browser was closed");
});

test("the Chrome loader names what is missing in Greek, without starting anything", () => {
  const noChrome = loadPlacePageReader({ CHROME_PATH: join(FIXTURES, "no-chrome.exe") });
  assert.equal(noChrome.ok, false);
  const chromeMessage = noChrome.ok ? "" : noChrome.message;
  // B8-09: the sentence says how to go on: press the button again, or type the figures.
  assert.match(chromeMessage, /«Ανάγνωση αριθμών»/);
  assert.match(chromeMessage, /με το χέρι/);
  // Chrome «exists» (any file), playwright-core does not.
  const noPlaywright = loadPlacePageReader({ CHROME_PATH: join(FIXTURES, "google-maps-place.json"), PLAYWRIGHT_CORE: join(FIXTURES, "no-playwright-core") });
  assert.equal(noPlaywright.ok, false);
  const programMessage = noPlaywright.ok ? "" : noPlaywright.message;
  assert.match(programMessage, /με το χέρι/);
  assert.match(programMessage, /τεχνικό σας/);
  assert.doesNotMatch(programMessage, /playwright/i, "no program name for the Owner");
  // The sentence asks for the technician, so the command travels with it (UXF-18); a missing Chrome is the Owner's to install.
  assert.equal(noPlaywright.ok ? null : noPlaywright.technician, PLAYWRIGHT_CORE_FETCH);
  assert.equal(noChrome.ok ? null : noChrome.technician, undefined);
});

test("UXF2-B8-B (B8-09): the Google answer keeps the technician's command of a missing program", async () => {
  const missing = { ok: false, message: "Λείπει.", technician: PLAYWRIGHT_CORE_FETCH } as const;
  assert.deepEqual(await readGoogle(MAPS_URL, () => missing), missing);
});

test("only DoctorAnytime profiles and Google Maps places may be opened", () => {
  assert.deepEqual(parseScanRequest({ doctorAnytimeUrl: DA_URL, googleMapsUrl: MAPS_URL }), { doctorAnytimeUrl: DA_URL, googleMapsUrl: MAPS_URL });
  assert.deepEqual(parseScanRequest({ doctorAnytimeUrl: null, googleMapsUrl: "" }), { doctorAnytimeUrl: null, googleMapsUrl: null });
  assert.deepEqual(parseScanRequest({}), { doctorAnytimeUrl: null, googleMapsUrl: null });
  for (const body of [
    { doctorAnytimeUrl: "https://evil.example/d/x" },
    { doctorAnytimeUrl: "http://www.doctoranytime.gr/d/x" },
    { doctorAnytimeUrl: "https://doctoranytime.gr.evil.example/" },
    { googleMapsUrl: "https://www.google.com/search?q=x" },
    { googleMapsUrl: "https://127.0.0.1/maps" },
    { googleMapsUrl: 42 },
    null,
    [],
  ]) {
    assert.equal(parseScanRequest(body), null, JSON.stringify(body));
  }
  for (const url of ["https://maps.app.goo.gl/AbC123", "https://maps.google.com/?cid=123", "https://www.google.gr/maps/place/X"]) {
    assert.ok(isGoogleMapsUrl(new URL(url)), url);
  }
  assert.equal(new URL(inEnglish(MAPS_URL)).searchParams.get("hl"), "en");
  assert.equal(new URL(inEnglish("https://www.google.com/maps/place/X?hl=el")).searchParams.get("hl"), "en");
});

test("the route: a write from this computer only; a foreign link is refused before anything is opened", async () => {
  const deps = { fetch: async () => assert.fail("not fetched"), loadReader: () => assert.fail("no browser") };
  const body = { doctorAnytimeUrl: DA_URL, googleMapsUrl: MAPS_URL };
  const noOrigin = await handleRatingScan(scanRequest(body, { Host: "127.0.0.1:3200", "Content-Type": "application/json" }), deps, NO_STAFF);
  assert.equal(noOrigin.status, 403);
  assert.deepEqual(await noOrigin.json(), { error: "forbidden_origin" });
  const foreign = await handleRatingScan(scanRequest(body, { ...LOCAL, Host: "example.com", Origin: "http://example.com" }), deps, NO_STAFF);
  assert.equal(foreign.status, 403);
  const badUrl = await handleRatingScan(scanRequest({ doctorAnytimeUrl: "https://evil.example/" }), deps, NO_STAFF);
  assert.equal(badUrl.status, 400);
  assert.deepEqual(await badUrl.json(), { error: "invalid_request" });
});

test("the route: both platforms read side by side; one failing leaves the other's figures", async () => {
  const fetched: string[] = [];
  const opened: string[] = [];
  const response = await handleRatingScan(
    scanRequest({ doctorAnytimeUrl: DA_URL, googleMapsUrl: MAPS_URL }),
    {
      fetch: async (url) => {
        fetched.push(String(url));
        return htmlResponse(fixture("doctoranytime-badge.html"));
      },
      loadReader: () => ({
        ok: true,
        read: async (url) => {
          opened.push(url);
          throw new Error("Target closed");
        },
      }),
    },
    NO_STAFF,
  );
  assert.equal(response.status, 200);
  const result = (await response.json()) as Record<string, unknown>;
  assert.deepEqual(result.doctorAnytime, { ok: true, figures: { count: 1204, average: 4.8 } });
  assert.deepEqual(result.google, { ok: false, message: "Ο Chrome δεν μπόρεσε να ανοίξει τη σελίδα του Google Maps· δοκιμάστε ξανά." });
  assert.equal(result.ok, true);
  assert.deepEqual(fetched, [DA_URL]);
  assert.deepEqual(opened, [MAPS_URL]);
});
