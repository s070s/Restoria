/**
 * `scripts/preload-404-fonts.mjs` (postbuild): Next emits no font preload for the 404 page (AUD-13-b-003), so the
 * home page's tags are copied into it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { withFontPreloads } from "../../scripts/preload-404-fonts.mjs";

const FONT_ONE = '<link rel="preload" href="/_next/static/media/manrope-latin.woff2" as="font" crossorigin="" type="font/woff2"/>';
const FONT_TWO = '<link rel="preload" href="/_next/static/media/manrope-greek.woff2" as="font" crossorigin="" type="font/woff2"/>';
const STYLESHEET = '<link rel="stylesheet" href="/_next/static/chunks/site.css" data-precedence="next"/>';
const SCRIPT_PRELOAD = '<link rel="preload" href="/_next/static/chunks/app.js" as="script"/>';

const SOURCE = `<!DOCTYPE html><html><head><meta charSet="utf-8"/>${FONT_ONE}${FONT_TWO}${STYLESHEET}${SCRIPT_PRELOAD}</head><body>home</body></html>`;

test("AUD-13-b-003: both font preload tags land, in order, before the 404 page's first link", () => {
  const notFound = `<!DOCTYPE html><html><head><meta charSet="utf-8"/>${STYLESHEET}</head><body>404</body></html>`;
  const result = withFontPreloads(notFound, SOURCE);
  assert.equal(result, `<!DOCTYPE html><html><head><meta charSet="utf-8"/>${FONT_ONE}${FONT_TWO}${STYLESHEET}</head><body>404</body></html>`);
  assert.ok(!result.includes(SCRIPT_PRELOAD), "only font preloads are copied");
});

test("AUD-13-b-003: a second call changes nothing", () => {
  const notFound = `<html><head>${STYLESHEET}</head><body>404</body></html>`;
  const once = withFontPreloads(notFound, SOURCE);
  assert.equal(withFontPreloads(once, SOURCE), once);
});

test("AUD-13-b-003: a source without font preloads leaves the page byte-equal", () => {
  const notFound = `<html><head>${STYLESHEET}</head><body>404</body></html>`;
  const source = `<html><head>${STYLESHEET}${SCRIPT_PRELOAD}</head><body>home</body></html>`;
  assert.equal(withFontPreloads(notFound, source), notFound);
});

test("AUD-13-b-003: a head without links gets the tags before </head>", () => {
  const notFound = '<html><head><meta charSet="utf-8"/><title>404</title></head><body>404</body></html>';
  assert.equal(
    withFontPreloads(notFound, SOURCE),
    `<html><head><meta charSet="utf-8"/><title>404</title>${FONT_ONE}${FONT_TWO}</head><body>404</body></html>`,
  );
});

test("AUD-13-b-003: a tag the 404 page already holds is not added again", () => {
  const notFound = `<html><head>${FONT_ONE}${STYLESHEET}</head><body>404</body></html>`;
  // The missing tag goes before the first link, which is the tag already there.
  assert.equal(withFontPreloads(notFound, SOURCE), `<html><head>${FONT_TWO}${FONT_ONE}${STYLESHEET}</head><body>404</body></html>`);
});
