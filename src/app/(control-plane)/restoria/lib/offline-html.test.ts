import assert from "node:assert/strict";
import { test } from "node:test";
import { absoluteUrl, decodeEntities, inlineOfflineHtml, MAX_RESOURCE_BYTES, OFFLINE_NAV_STYLES, type FetchedResource } from "./offline-html";

/** The offline file of «Δείγμα ιστότοπου» (plan 39 task 6): scripts out, every file in, nothing fetched later. */

const PAGE = "http://127.0.0.1:3200/restoria/sites/prospect-eleni/view";
const text = (contentType: string, body: string): FetchedResource => ({ contentType, bytes: new TextEncoder().encode(body) });
const base64 = (body: string) => Buffer.from(body).toString("base64");

const FILES: Record<string, FetchedResource> = {
  "http://127.0.0.1:3200/_next/static/css/app.css": text("text/css", '@import url("theme.css"); body { background: url(../media/bg.png); }'),
  "http://127.0.0.1:3200/_next/static/css/theme.css": text("text/css", ".hero { color: red; }"),
  "http://127.0.0.1:3200/_next/static/media/bg.png": text("image/png", "BG"),
  "https://fonts.googleapis.com/css2?family=Inter&display=swap": text("text/css", "@font-face { src: url(https://fonts.gstatic.com/inter.woff2) format('woff2'); }"),
  "https://fonts.gstatic.com/inter.woff2": text("font/woff2", "FONT"),
  "http://127.0.0.1:3200/restoria/sites/prospect-eleni/media/portrait.jpg": text("image/jpeg", "PORTRAIT"),
  "http://127.0.0.1:3200/restoria/sites/prospect-eleni/media/hero.jpg": text("image/jpeg", "HERO"),
  "http://127.0.0.1:3200/restoria/sites/prospect-eleni/media/huge.jpg": { contentType: "image/jpeg", bytes: new Uint8Array(MAX_RESOURCE_BYTES + 1) },
};

async function fetchFake(url: string): Promise<FetchedResource | null> {
  return FILES[url] ?? null;
}

const DOM = `<html lang="el"><head>
<meta charset="utf-8">
<link rel="preload" as="script" href="/_next/static/chunks/main.js">
<link rel="stylesheet" href="/_next/static/css/app.css" data-precedence="next">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter&amp;display=swap">
<script src="/_next/static/chunks/main.js"></script>
<script>self.__next_f.push([1,"payload"])</script>
</head><body>
<div class="[&amp;>svg]:size-4 hero" style="background-image: url(&quot;/restoria/sites/prospect-eleni/media/hero.jpg&quot;)" onclick="alert(1)">
<img src="/restoria/sites/prospect-eleni/media/portrait.jpg" srcset="/restoria/sites/prospect-eleni/media/portrait.jpg 2x" sizes="100vw" alt="Ελένη">
<picture><source srcset="/x.webp" type="image/webp"><img src="/restoria/sites/prospect-eleni/media/huge.jpg" alt=""></picture>
<a href="/el/contact">Επικοινωνία</a> <a href="#top">Πάνω</a> <a href="https://example.gr">Έξω</a>
</div><noscript><img src="/tracker.gif"></noscript>
</body></html>`;

test("addresses: entities decoded, only http(s) addresses read", () => {
  assert.equal(decodeEntities("a&amp;b&quot;c"), 'a&b"c');
  assert.equal(absoluteUrl("../media/x.png", "http://h/_next/static/css/a.css"), "http://h/_next/static/media/x.png");
  assert.equal(absoluteUrl("data:image/png;base64,AA", PAGE), null);
  assert.equal(absoluteUrl("#top", PAGE), null);
  assert.equal(absoluteUrl("javascript:alert(1)", PAGE), null);
});

test("the offline file has no script, and every stylesheet, font and picture inside it", async () => {
  const offline = await inlineOfflineHtml(DOM, PAGE, fetchFake);
  assert.match(offline, /^<!DOCTYPE html>\n<html lang="el">/);
  assert.doesNotMatch(offline, /<script/i);
  assert.doesNotMatch(offline, /<noscript/i);
  assert.doesNotMatch(offline, /rel="preload"/);
  assert.doesNotMatch(offline, /onclick/);
  assert.doesNotMatch(offline, /srcset|sizes=|<source/);
  // The stylesheet, its @import and its picture; Google's font sheet and its font.
  assert.match(offline, /\.hero \{ color: red; \}/);
  assert.ok(offline.includes(`url("data:image/png;base64,${base64("BG")}")`));
  assert.ok(offline.includes(`data:font/woff2;base64,${base64("FONT")}`));
  assert.doesNotMatch(offline, /<link rel="stylesheet"/);
  // A picture, and a background in an inline style (its quotes escaped again).
  assert.ok(offline.includes(`src="data:image/jpeg;base64,${base64("PORTRAIT")}"`));
  assert.ok(offline.includes(`url(&quot;data:image/jpeg;base64,${base64("HERO")}&quot;)`));
  // A class with «>» in it survives whole.
  assert.ok(offline.includes('class="[&amp;>svg]:size-4 hero"'));
  // Another page of the site is not in the file; an anchor and an outside link stay.
  assert.ok(offline.includes('<a href="#">Επικοινωνία</a>'));
  assert.ok(offline.includes('<a href="#top">'));
  assert.ok(offline.includes('<a href="https://example.gr">'));
  // Too large for an email: left as an address.
  assert.ok(offline.includes('src="http://127.0.0.1:3200/restoria/sites/prospect-eleni/media/huge.jpg"'));
});

test("the offline file is titled with the doctor's name, and its menus open without scripts", async () => {
  const titled = await inlineOfflineHtml("<html><head><title>Restoria</title></head><body></body></html>", PAGE, fetchFake, { title: "Δρ. Ελένη <Ιωαννίδου>" });
  assert.match(titled, /<title>Δρ\. Ελένη &lt;Ιωαννίδου&gt;<\/title>/);
  assert.doesNotMatch(titled, /Restoria/);
  assert.ok(titled.includes(`<style>${OFFLINE_NAV_STYLES}</style></head>`));
  const untitled = await inlineOfflineHtml("<html><head></head><body></body></html>", PAGE, fetchFake, { title: "Νίκος" });
  assert.match(untitled, /<head><title>Νίκος<\/title>/);
});

test("a file that cannot be read is left out, never failing the whole file", async () => {
  const offline = await inlineOfflineHtml('<html><head><link rel="stylesheet" href="/gone.css"></head><body><img src="/gone.png"></body></html>', PAGE, async () => null);
  assert.match(offline, /<style><\/style>/);
  assert.ok(offline.includes('src="http://127.0.0.1:3200/gone.png"'));
});
