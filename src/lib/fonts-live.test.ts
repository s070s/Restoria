import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { bundledFontsCss, fontVariables, googleFontsHref } from "@/lib/fonts-live";
import { parseContent, type Content } from "@/lib/schema";

/**
 * The local editor's live fonts (plan 34, DESIGN §3.5): the preview frame of a workspace site loads the
 * draft's Google fonts and points `--font-display` / `--font-inter` at them.
 */

type Fonts = Content["theme"]["fonts"];
const font = (family: string, source: "google" | "custom" | "system", weights: number[] = [], fallback = "sans-serif") => ({
  family,
  source,
  url: null,
  fallback,
  weights,
});

test("the doctor example's fonts: one Manrope request with its weights, both roles pointed at it", () => {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const doctor = parseContent(JSON.parse(readFileSync(join(here, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
  assert.equal(googleFontsHref(doctor.theme.fonts), "https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;700&display=swap");
  assert.deepEqual(fontVariables(doctor.theme.fonts), {
    "--font-display": '"Manrope", sans-serif',
    "--font-inter": '"Manrope", sans-serif',
  });
  assert.equal(bundledFontsCss(doctor.theme.fonts), null, "no font the engine carries");
});

test("Unageo, a font the engine carries, loads from the editor's own copy and is never asked of Google (plan 40 F8)", () => {
  const fonts: Fonts = { heading: font("Unageo", "google", [400]), body: font("Manrope", "google", [300, 400]) };
  assert.equal(googleFontsHref(fonts), "https://fonts.googleapis.com/css2?family=Manrope:wght@300;400&display=swap");
  assert.equal(
    bundledFontsCss(fonts),
    '@font-face { font-family: "Unageo"; src: url("/fonts/unageo/unageo.woff2") format("woff2"); font-weight: 300 900; font-style: normal; font-display: swap; }',
  );
  assert.deepEqual(fontVariables(fonts), { "--font-display": '"Unageo", sans-serif', "--font-inter": '"Manrope", sans-serif' });

  const both: Fonts = { heading: font("Unageo", "google"), body: font(" Unageo ", "google", [700]) };
  assert.equal(googleFontsHref(both), null, "nothing to ask Google for");
  assert.equal(bundledFontsCss(both)?.match(/@font-face/g)?.length, 1, "one rule for the family");
  assert.equal(bundledFontsCss({ heading: font("Unageo", "system") }), null, "a system font of that name is the computer's own");
  assert.equal(bundledFontsCss({ accent: font("Unageo", "google") }), null, "only the heading and body roles");
});

test("two families: one family= each, spaces as +, weights merged and sorted, a variable family without weights", () => {
  const fonts: Fonts = { heading: font("Playfair Display", "google", [700, 400, 700], "serif"), body: font("Inter", "google") };
  assert.equal(googleFontsHref(fonts), "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=Inter&display=swap");
  assert.deepEqual(fontVariables(fonts), { "--font-display": '"Playfair Display", serif', "--font-inter": '"Inter", sans-serif' });
});

test("no fonts, a custom file or an unfinished font: nothing to load, the engine's typefaces stay", () => {
  assert.equal(googleFontsHref({}), null);
  assert.deepEqual(fontVariables({}), {});
  const fonts: Fonts = { heading: font("House", "custom"), body: font("  ", "google") };
  assert.equal(googleFontsHref(fonts), null);
  assert.deepEqual(fontVariables(fonts), {});
});

test("a system font sets its role's variable and loads nothing", () => {
  const fonts: Fonts = { body: font("Georgia", "system", [], "serif") };
  assert.equal(googleFontsHref(fonts), null);
  assert.deepEqual(fontVariables(fonts), { "--font-inter": '"Georgia", serif' });
});

test("roles other than heading and body are ignored, as in the generated module", () => {
  assert.equal(googleFontsHref({ accent: font("Lora", "google", [400]) }), null);
});

test("nothing unsafe reaches the URL or the style: odd families are left out, odd fallbacks become sans-serif", () => {
  const fonts: Fonts = {
    heading: font('Evil"; } body { x', "google", [400]),
    body: font("Inter", "google", [400, 1200, 250.5], "serif; color: red"),
  };
  assert.equal(googleFontsHref(fonts), "https://fonts.googleapis.com/css2?family=Inter:wght@400&display=swap");
  assert.deepEqual(fontVariables(fonts), { "--font-inter": '"Inter", sans-serif' });
});
