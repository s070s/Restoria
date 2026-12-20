import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { FONT_SUBSET, fontRequest, fontSubsetText, parseStoredFontsList, storedFontsListText, type StoredFont } from "@/lib/stored-fonts";
import { googleFamilyInfo } from "@/lib/google-fonts";
import { fontStoreSentences, storeSiteFonts, type DownloadCache, type StoreFontsResult } from "./store-fonts";
import { fakeWoff2, FAKE_COPYRIGHT } from "./font-license-test-kit";
import { FAKE_FONT_FILE_URL, fakeGoogleFonts } from "./store-fonts-test-kit";

/*
 * Google fonts stored in the site (plan 39 A4), the editor's half: a working copy with a document, a fake Google
 * Fonts (`store-fonts-test-kit.ts`) and real files in a temp folder. No network.
 */

type Doc = Record<string, any>;

const EXAMPLE: Doc = JSON.parse(readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8"));
const FONT_FILE = fakeWoff2();
const MANROPE_FILE = `manrope-${createHash("sha256").update(FONT_FILE).digest("hex").slice(0, 10)}.woff2`;
const MANROPE_LICENSE = "manrope-ofl.txt";

const googleFont = (family: string, weights: number[]) => ({ family, source: "google", url: null, fallback: "sans-serif", weights });

/** A working copy whose document uses `fonts` (the example doctor's Manrope 300/400/700 for both roles by default). */
function workingCopy(t: TestContext, fonts: Doc = EXAMPLE.theme.fonts): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-store-fonts-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  setFonts(dir, fonts);
  return dir;
}

function setFonts(dir: string, fonts: Doc): void {
  mkdirSync(join(dir, "content"), { recursive: true });
  const document = { ...EXAMPLE, theme: { ...EXAMPLE.theme, fonts } };
  writeFileSync(join(dir, "content", "content.json"), `${JSON.stringify(document, null, 2)}\n`);
}

const fontsFolder = (dir: string) => join(dir, "content", "fonts");

function storedList(dir: string): StoredFont[] {
  return [...(parseStoredFontsList(JSON.parse(readFileSync(join(fontsFolder(dir), "fonts.json"), "utf8")))?.fonts ?? [])];
}

const NOTHING: StoreFontsResult = { changed: false, added: [], failed: [] };

test("the site's Google font is stored once: its one file, the list, and the browser and characters Google is asked with", async (t) => {
  const dir = workingCopy(t);
  const google = fakeGoogleFonts(FONT_FILE);
  const result = await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() });

  assert.deepEqual(result, { changed: true, added: ["Manrope"], failed: [] });
  assert.deepEqual(readdirSync(fontsFolder(dir)).sort(), ["fonts.json", MANROPE_FILE, MANROPE_LICENSE]);
  assert.deepEqual(readFileSync(join(fontsFolder(dir), MANROPE_FILE)), FONT_FILE);
  const license = readFileSync(join(fontsFolder(dir), MANROPE_LICENSE), "utf8");
  assert.ok(license.startsWith(`${FAKE_COPYRIGHT}\n\n`), "the copyright line read from the font file comes first");
  assert.ok(license.includes("SIL OPEN FONT LICENSE Version 1.1"));
  assert.deepEqual(storedList(dir), [
    {
      family: "Manrope",
      weights: [300, 400, 700],
      subset: FONT_SUBSET,
      faces: ["300", "400", "700"].map((weight) => ({ file: MANROPE_FILE, weight })),
    },
  ]);
  // One question for the font and one download of its file: both roles use it, and its three weights share it.
  const asked = fontRequest({ family: "Manrope", weights: [300, 400, 700] }, googleFamilyInfo("Manrope"));
  assert.deepEqual(google.calls, [asked?.url, `${FAKE_FONT_FILE_URL}&family=Manrope`]);
  assert.match(google.headers[0].get("user-agent") ?? "", /Chrome\/\d+/, "a browser that gets woff2");
  assert.equal(new URL(google.calls[0]).searchParams.get("text"), fontSubsetText());
});

test("a font stored already is kept as it is: no question to Google, nothing changes", async (t) => {
  const dir = workingCopy(t);
  await storeSiteFonts(dir, { fetch: fakeGoogleFonts(FONT_FILE).fetch, cache: new Map() });
  const list = readFileSync(join(fontsFolder(dir), "fonts.json"), "utf8");
  // A checkout with core.autocrlf holds the list with CRLF: the same list.
  writeFileSync(join(fontsFolder(dir), "fonts.json"), list.replace(/\n/g, "\r\n"));

  const offline = fakeGoogleFonts();
  offline.online = false;
  assert.deepEqual(await storeSiteFonts(dir, { fetch: offline.fetch, cache: new Map() }), NOTHING);
  assert.deepEqual(offline.calls, []);
});

test("this run's downloads serve a confirmed run and other sites: Google is asked once", async (t) => {
  const cache: DownloadCache = new Map();
  const google = fakeGoogleFonts(FONT_FILE);
  const first = workingCopy(t);
  await storeSiteFonts(first, { fetch: google.fetch, cache });
  const second = workingCopy(t);
  const result = await storeSiteFonts(second, { fetch: google.fetch, cache });

  assert.deepEqual(result, { changed: true, added: ["Manrope"], failed: [] });
  assert.equal(google.calls.length, 2, "the CSS and the file, for the first site only");
  assert.deepEqual(readdirSync(fontsFolder(second)).sort(), ["fonts.json", MANROPE_FILE, MANROPE_LICENSE]);
});

test("Google not answering stops nothing: the font is not stored and the plan says so", async (t) => {
  const dir = workingCopy(t);
  const offline = fakeGoogleFonts();
  offline.online = false;
  const result = await storeSiteFonts(dir, { fetch: offline.fetch, cache: new Map() });

  assert.deepEqual(result, { changed: false, added: [], failed: ["Manrope"] });
  assert.equal(existsSync(fontsFolder(dir)), false);
  assert.deepEqual(fontStoreSentences(result), [
    "Γραμματοσειρές που δεν αποθηκεύτηκαν στον ιστότοπο (δεν κατέβηκαν από το Google): Manrope. Η κατασκευή θα τις κατεβάσει η ίδια, όπως πριν· η επόμενη δημοσίευση ή αναβάθμιση θα δοκιμάσει ξανά.",
  ]);
  assert.deepEqual(fontStoreSentences({ changed: true, added: ["Manrope", "Lora"], failed: [] }), [
    "Γραμματοσειρές που αποθηκεύονται τώρα στον ιστότοπο: Manrope, Lora. Η κατασκευή του δεν θα τις ζητά από το Google.",
  ]);
  assert.deepEqual(fontStoreSentences(null), []);
});

test("a copy stored with an older character set is kept while Google does not answer, and replaced once it does", async (t) => {
  const dir = workingCopy(t);
  const older: StoredFont = { family: "Manrope", weights: [300, 400, 700], subset: "latin-greek-0", faces: [{ file: "manrope-0000000000.woff2", weight: "300" }] };
  mkdirSync(fontsFolder(dir), { recursive: true });
  writeFileSync(join(fontsFolder(dir), "manrope-0000000000.woff2"), fakeWoff2("Copyright 2018 The Manrope Project Authors"));
  writeFileSync(join(fontsFolder(dir), "fonts.json"), storedFontsListText([older]));

  const offline = fakeGoogleFonts();
  offline.online = false;
  // The older copy has no license file yet: it is made from its stored file, with no download.
  assert.deepEqual(await storeSiteFonts(dir, { fetch: offline.fetch, cache: new Map() }), { ...NOTHING, changed: true });
  assert.deepEqual(storedList(dir), [older]);
  assert.ok(readFileSync(join(fontsFolder(dir), MANROPE_LICENSE), "utf8").startsWith("Copyright 2018 The Manrope Project Authors\n\n"));

  const result = await storeSiteFonts(dir, { fetch: fakeGoogleFonts(FONT_FILE).fetch, cache: new Map() });
  assert.deepEqual(result, { changed: true, added: ["Manrope"], failed: [] });
  assert.deepEqual(readdirSync(fontsFolder(dir)).sort(), ["fonts.json", MANROPE_FILE, MANROPE_LICENSE], "the older file is gone");
  assert.ok(readFileSync(join(fontsFolder(dir), MANROPE_LICENSE), "utf8").startsWith(`${FAKE_COPYRIGHT}\n\n`), "the license names the new file's copyright");
});

test("the folder follows the document: a font no longer used is removed, a site with no Google font has none", async (t) => {
  const dir = workingCopy(t);
  const google = fakeGoogleFonts(FONT_FILE);
  await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() });
  writeFileSync(join(fontsFolder(dir), "stray.txt"), "left by hand");

  setFonts(dir, { heading: googleFont("Lora", [400, 700]), body: googleFont("Lora", [400, 700]) });
  const lora = await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() });
  assert.deepEqual(lora, { changed: true, added: ["Lora"], failed: [] });
  assert.deepEqual(storedList(dir).map((font) => font.family), ["Lora"]);
  assert.ok(readdirSync(fontsFolder(dir)).every((file) => file === "fonts.json" || file.startsWith("lora-")), "Manrope's files and the stray file are gone");
  assert.ok(existsSync(join(fontsFolder(dir), "lora-ofl.txt")));

  const system = { family: "Georgia", source: "system", url: null, fallback: "serif", weights: [] };
  setFonts(dir, { heading: system, body: system });
  assert.deepEqual(await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() }), { changed: true, added: [], failed: [] });
  assert.equal(existsSync(fontsFolder(dir)), false);
});

test("a role the document leaves unset stores the engine's typeface, a variable family's whole range", async (t) => {
  const dir = workingCopy(t, { heading: googleFont("Manrope", [300, 400, 700]) });
  const google = fakeGoogleFonts(FONT_FILE);
  const result = await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() });
  assert.deepEqual(result.added, ["Manrope", "Inter"]);
  const inter = storedList(dir).find((font) => font.family === "Inter");
  assert.deepEqual(inter?.weights, []);
  assert.deepEqual(inter?.faces.map((face) => face.weight), ["100 900"]);
  assert.ok(google.calls.some((url) => url.includes("family=Inter:wght@100..900&")));
});

test("an answer of another shape is not stored: other weights, another host, not a woff2 file", async (t) => {
  const wrongWeights = fakeGoogleFonts(FONT_FILE);
  const otherHost = fakeGoogleFonts(FONT_FILE);
  const notWoff2 = fakeGoogleFonts("<html>an error page</html>");
  const reshape = (fake: typeof wrongWeights, change: (css: string) => string) => {
    const real = fake.fetch;
    return async (url: string, init: RequestInit) => {
      const response = await real(url, init);
      return url.startsWith("https://fonts.googleapis.com/") ? new Response(change(await response.text())) : response;
    };
  };
  const cases = [
    reshape(wrongWeights, (css) => css.replace("font-weight: 700", "font-weight: 800")),
    reshape(otherHost, (css) => css.replaceAll("https://fonts.gstatic.com/", "https://evil.example/")),
    notWoff2.fetch,
  ];
  for (const fetch of cases) {
    const dir = workingCopy(t);
    assert.deepEqual(await storeSiteFonts(dir, { fetch, cache: new Map() }), { changed: false, added: [], failed: ["Manrope"] });
    assert.equal(existsSync(fontsFolder(dir)), false);
  }
});

test("a font stored before licenses were kept gets its license file from its stored file: no fetch, and the plan has something to stage", async (t) => {
  const dir = workingCopy(t);
  await storeSiteFonts(dir, { fetch: fakeGoogleFonts(FONT_FILE).fetch, cache: new Map() });
  rmSync(join(fontsFolder(dir), MANROPE_LICENSE));

  const google = fakeGoogleFonts();
  google.online = false;
  const result = await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() });
  assert.deepEqual(result, { changed: true, added: [], failed: [] });
  assert.deepEqual(google.calls, []);
  assert.ok(readFileSync(join(fontsFolder(dir), MANROPE_LICENSE), "utf8").startsWith(`${FAKE_COPYRIGHT}\n\n`));
  // Once it is there, the next run has nothing to do.
  assert.deepEqual(await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() }), NOTHING);
});

test("an extra file in the folder is removed and the license file stays", async (t) => {
  const dir = workingCopy(t);
  await storeSiteFonts(dir, { fetch: fakeGoogleFonts(FONT_FILE).fetch, cache: new Map() });
  writeFileSync(join(fontsFolder(dir), "stray.txt"), "left by hand");

  const result = await storeSiteFonts(dir, { fetch: fakeGoogleFonts().fetch, cache: new Map() });
  assert.deepEqual(result, { changed: true, added: [], failed: [] });
  assert.deepEqual(readdirSync(fontsFolder(dir)).sort(), ["fonts.json", MANROPE_FILE, MANROPE_LICENSE]);
});

test("a font that is not under the OFL is not stored: it counts as not downloaded", async (t) => {
  const dir = workingCopy(t);
  const apache = fakeGoogleFonts(fakeWoff2(FAKE_COPYRIGHT, "https://www.apache.org/licenses/LICENSE-2.0"));
  const result = await storeSiteFonts(dir, { fetch: apache.fetch, cache: new Map() });
  assert.deepEqual(result, { changed: false, added: [], failed: ["Manrope"] });
  assert.equal(existsSync(fontsFolder(dir)), false);
});

test("a document that cannot be read leaves the folder as it is (the publish refuses it anyway)", async (t) => {
  const dir = workingCopy(t);
  await storeSiteFonts(dir, { fetch: fakeGoogleFonts(FONT_FILE).fetch, cache: new Map() });
  writeFileSync(join(dir, "content", "content.json"), "{ not json");
  const google = fakeGoogleFonts();
  assert.deepEqual(await storeSiteFonts(dir, { fetch: google.fetch, cache: new Map() }), NOTHING);
  assert.deepEqual(google.calls, []);
  assert.ok(existsSync(join(fontsFolder(dir), MANROPE_FILE)));
  assert.ok(existsSync(join(fontsFolder(dir), MANROPE_LICENSE)));
});
