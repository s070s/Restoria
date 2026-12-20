import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorJson from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { IntroVideo } from "@/components/sections/intro-video";
import {
  mapVideoCaptions,
  mapVideoPosters,
  mapVideoSources,
  videoAspectRatio,
  type VideoSource,
} from "@/lib/intro-video";
import { pickVideoSource, prefersStill, posterSrcSet, POSTER_SIZES } from "@/lib/intro-video-playback";
import { readManual, sectionOf } from "@/lib/test-fixtures/docs-check";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

await loadLazyComponents();

const ROOT = process.cwd();
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

// A stand-in for `readers.mediaUrl` (the engine's `/media/<rest>` mirror, plus one path that cannot be
// resolved) that remembers which paths it was asked about.
const asked: unknown[] = [];
const toUrl = (path: unknown): string | null => {
  asked.push(path);
  return typeof path === "string" && path.length > 0 && !path.includes("unresolvable")
    ? path.replace(/^content\/media\//, "/media/")
    : null;
};

const S480: VideoSource = { src: "/images/video/intro-480.mp4", type: "video/mp4", width: 854 };
const S720: VideoSource = { src: "/images/video/intro-720.mp4", type: "video/mp4", width: 1280 };
const S1080: VideoSource = { src: "/images/video/intro-1080.mp4", type: "video/mp4", width: 1920 };

// ---- mapVideoSources / mapVideoPosters -----------------------------------------------------

test("mapVideoSources: both path forms go through the resolver (a site-root path comes back as written), smallest first", () => {
  asked.length = 0;
  const sources = mapVideoSources(
    [
      { src: "/images/video/b.mp4", type: "video/mp4", width: 1920 },
      { src: "content/media/video/a.webm", width: 1280 },
      { src: "/images/video/c.mp4", width: 640 },
      { src: "content/media/video/d.m4v", width: 854 },
    ],
    toUrl,
  );
  assert.deepEqual(sources, [
    { src: "/images/video/c.mp4", type: "video/mp4", width: 640 },
    { src: "/media/video/d.m4v", type: "video/mp4", width: 854 },
    { src: "/media/video/a.webm", type: "video/webm", width: 1280 },
    { src: "/images/video/b.mp4", type: "video/mp4", width: 1920 },
  ]);
  // Plan 34 DESIGN §3.6: a site-root path reaches the resolver too, so the local editor's preview can serve it
  // from the site's own `public/` (`readers.mediaUrl` returns it unchanged on the built site).
  assert.deepEqual(
    asked,
    ["/images/video/b.mp4", "content/media/video/a.webm", "/images/video/c.mp4", "content/media/video/d.m4v"],
    "both path forms reach the resolver, in content order",
  );
});

test("mapVideoSources: a declared video type wins (parameters kept); a declared non-video type gives way to the extension", () => {
  const codecs = 'video/mp4; codecs="avc1.64001f, mp4a.40.2"';
  const sources = mapVideoSources(
    [
      { src: "/images/video/a.mp4", type: codecs, width: 720 },
      { src: "/images/video/b.mp4", type: "video/webm", width: 1280 },
      { src: "/images/video/c.mp4", type: "image/png", width: 1920 },
    ],
    toUrl,
  );
  assert.deepEqual(
    sources.map((s) => s.type),
    [codecs, "video/webm", "video/mp4"],
  );
});

test("mapVideoSources: drops an entry with no path, no URL, no positive width, a foreign path form or an unknown format; never throws", () => {
  const sources = mapVideoSources(
    [
      { src: "", width: 1280 },
      { src: "   ", width: 1280 },
      { src: "content/media/video/unresolvable.mp4", width: 1280 },
      { src: "content/media/", width: 1280 },
      { src: "/images/video/a.mp4" },
      { src: "/images/video/a.mp4", width: 0 },
      { src: "/images/video/a.mp4", width: -5 },
      { src: "/images/video/a.mp4", width: "1280" },
      { src: "/images/video/a.mp4", width: Number.NaN },
      { src: "/images/video/a.txt", width: 1280 },
      { src: "/images/video/no-extension", width: 1280 },
      { src: "//cdn.example.com/a.mp4", width: 1280 },
      { src: "/\\cdn.example.com/a.mp4", width: 1280 },
      { src: "https://cdn.example.com/a.mp4", width: 1280 },
      { src: "video/a.mp4", width: 1280 },
      { src: 5, width: 1280 },
      null,
      "/images/video/a.mp4",
      7,
      [],
      // the declared type is not a video, but the extension is: the extension wins
      { src: "/images/video/a.mp4", type: "image/png", width: 1280 },
      { src: "/images/video/ok.mp4", width: 1280 },
    ],
    toUrl,
  );
  assert.deepEqual(sources, [
    { src: "/images/video/a.mp4", type: "video/mp4", width: 1280 },
    { src: "/images/video/ok.mp4", type: "video/mp4", width: 1280 },
  ]);
  for (const junk of [undefined, null, "x", 3, {}, [[]]]) assert.deepEqual(mapVideoSources(junk, toUrl), []);
});

test("mapVideoSources/mapVideoPosters: a tab, CR, LF or backslash after the leading / is no site-root path (a browser would load another site)", () => {
  const tricks = ["/\t/cdn.example.com/a.mp4", "/\n/cdn.example.com/a.mp4", "/\r/cdn.example.com/a.mp4", "/\r\\cdn.example.com/a.mp4", "/images/\t/a.mp4"];
  asked.length = 0;
  assert.deepEqual(mapVideoSources(tricks.map((src) => ({ src, width: 1280 })), toUrl), []);
  assert.deepEqual(mapVideoPosters(tricks.map((src) => ({ src: src.replace(".mp4", ".webp"), width: 1280 })), toUrl), []);
  assert.deepEqual(asked, [], "none of them even reaches the resolver");
});

test("mapVideoPosters + posterSrcSet: both path forms, smallest first, a srcset with w descriptors, empty when there is none", () => {
  const posters = mapVideoPosters(
    [
      { src: "/images/video/p-1280.webp", width: 1280 },
      { src: "content/media/video/p-640.webp", width: 640 },
      { src: "", width: 320 },
      { src: "/images/video/p.webp" },
      { src: "//cdn.example.com/p.webp", width: 100 },
    ],
    toUrl,
  );
  assert.equal(posterSrcSet(posters), "/media/video/p-640.webp 640w, /images/video/p-1280.webp 1280w");
  assert.equal(posterSrcSet([]), "");
  for (const junk of [undefined, null, "nope", 3, {}]) assert.deepEqual(mapVideoPosters(junk, toUrl), []);
});

// ---- pickVideoSource -----------------------------------------------------------------------

test("prefersStill: Data Saver and 3G or slower, nothing else", () => {
  assert.equal(prefersStill({ saveData: true }), true);
  for (const effectiveType of ["slow-2g", "2g", "3g"]) assert.equal(prefersStill({ effectiveType }), true, effectiveType);
  assert.equal(prefersStill({ effectiveType: "4g" }), false);
  assert.equal(prefersStill({}), false);
});

test("pickVideoSource: the smallest rendition at least as wide as the player's physical width", () => {
  const sources = [S720, S1080];
  const pick = (playerWidth: number, dpr: number) => pickVideoSource(sources, { playerWidth, dpr })?.width;
  assert.equal(pick(340, 3), 1280, "a 340 px phone at 3x needs 1020 px");
  assert.equal(pick(896, 1), 1280, "a 896 px desktop player at 1x");
  assert.equal(pick(896, 1.25), 1280, "1120 px");
  assert.equal(pick(1280, 1), 1280, "a width equal to the rendition's still fits it");
  assert.equal(pick(1281, 1), 1920, "one pixel more needs the next rendition");
  assert.equal(pick(896, 2), 1920, "a retina desktop needs 1792 px");
  assert.equal(pick(1500, 2), 1920, "larger than every rendition: the largest");
  assert.equal(pick(0, 1), 1280, "an unmeasured player takes the smallest that fits 0 px");
});

test("pickVideoSource: Data Saver and 3G-or-slower connections always get the smallest", () => {
  const sources = [S480, S720, S1080];
  assert.equal(pickVideoSource(sources, { playerWidth: 896, dpr: 2, saveData: true })?.width, 854);
  for (const effectiveType of ["slow-2g", "2g", "3g"]) {
    assert.equal(pickVideoSource(sources, { playerWidth: 896, dpr: 2, effectiveType })?.width, 854, effectiveType);
  }
  assert.equal(pickVideoSource(sources, { playerWidth: 896, dpr: 2, effectiveType: "4g" })?.width, 1920);
});

test("pickVideoSource: the order of the list does not matter; one source is always chosen; none is null; a bad size is 0, a bad ratio 1", () => {
  assert.equal(pickVideoSource([S1080, S480, S720], { playerWidth: 900, dpr: 1 }), S720);
  assert.equal(pickVideoSource([S1080, S480, S720], { playerWidth: 900, dpr: 1, saveData: true }), S480);
  assert.equal(pickVideoSource([S720], { playerWidth: 2000, dpr: 3 }), S720);
  assert.equal(pickVideoSource([], { playerWidth: 340, dpr: 3 }), null);
  assert.equal(pickVideoSource([S720, S1080], { playerWidth: 1000, dpr: 0.5 })?.width, 1280, "dpr below 1 counts as 1");
  assert.equal(pickVideoSource([S720, S1080], { playerWidth: Number.NaN, dpr: 2 })?.width, 1280, "an unmeasurable player is not the biggest one");
  assert.equal(pickVideoSource([S720, S1080], { playerWidth: 700, dpr: Number.NaN })?.width, 1280);
});

test("videoAspectRatio: the video's own ratio, 16 / 9 when the size is unusable", () => {
  assert.equal(videoAspectRatio(1920, 1080), "1920 / 1080");
  assert.equal(videoAspectRatio(1080, 1920), "1080 / 1920", "a portrait video keeps its shape");
  for (const [w, h] of [[undefined, undefined], [1920, 0], ["1920", 1080], [Number.NaN, 10], [-1, 5], [1920, undefined]]) {
    assert.equal(videoAspectRatio(w, h), "16 / 9");
  }
});

// ---- the section ---------------------------------------------------------------------------

// NextIntlClientProvider types `children` as required, and `react/no-children-prop` forbids passing it as a
// prop, so the child goes in as createElement's third argument, through a wrapper type that says so.
const IntlProvider = NextIntlClientProvider as unknown as (
  props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode },
) => ReactElement;

const render = (locale: "el" | "en", node: ReactElement) =>
  renderToStaticMarkup(
    createElement(IntlProvider, { locale, messages: locale === "en" ? enMessages : elMessages, timeZone: "UTC" }, node),
  );

const POSTERS = [
  { src: "/images/video/intro-poster-640.webp", width: 640 },
  { src: "/images/video/intro-poster.webp", width: 1280 },
];
const section = { doctorName: "Dr. Example", sources: [S720, S1080], posters: POSTERS, aspectRatio: "1920 / 1080" };

test("IntroVideo: a heading, one lazy decorative poster with a srcset, a labelled play button, an idle video", () => {
  const html = render("en", createElement(IntroVideo, section));
  assert.equal(count(html, /<h2[\s>]/g), 1);
  assert.ok(html.includes("Meet the doctor") && !html.includes("An introduction"), "no title: the kicker becomes the heading");
  // the video is idle: preload none, no src, no controls, no download / picture-in-picture / cast
  const video = html.match(/<video[^>]*>/)?.[0] ?? "";
  assert.ok(/preload="none"/.test(video) && /playsInline|playsinline/i.test(video), video);
  assert.ok(!/\ssrc=/.test(video), "no src before the visitor presses play");
  assert.ok(!/\scontrols(?![A-Za-z])/i.test(video), "the controls attribute appears once playback starts (controlsList is not it)");
  assert.ok(/controlsList="nodownload noremoteplayback noplaybackrate"/i.test(video), video);
  assert.ok(/disablePictureInPicture/i.test(video) && /disableRemotePlayback/i.test(video), video);
  assert.ok(video.includes('aria-label="Introductory video: Dr. Example"'), video);
  // the poster: decorative, lazy, with every width in its srcset
  const img = html.match(/<img[^>]*>/)?.[0] ?? "";
  assert.ok(/loading="lazy"/.test(img) && /decoding="async"/.test(img) && /alt=""/.test(img), img);
  assert.ok(img.includes("/images/video/intro-poster-640.webp 640w, /images/video/intro-poster.webp 1280w"), img);
  assert.ok(img.includes(POSTER_SIZES), img);
  // the play button: a real button, named after the video, with a visible focus indicator on the circle
  const button = html.match(/<button[^>]*>/)?.[0] ?? "";
  assert.ok(/type="button"/.test(button) && button.includes('aria-label="Play video: Introductory video: Dr. Example"'), button);
  assert.ok(/group-focus-visible:outline-black/.test(html) && /group-focus-visible:ring-white/.test(html));
  // the box reserves the video's own shape up front, and the markup names no video file at all
  assert.ok(/aspect-ratio:1920 \/ 1080/.test(html));
  assert.equal(count(html, /\.mp4/g), 0);
});

test("IntroVideo: Greek labels; an own kicker, title and videoTitle win; the first section of a page gets the h1", () => {
  const el = render("el", createElement(IntroVideo, { ...section, doctorName: "Δρ. Παράδειγμα" }));
  assert.ok(el.includes("Γνωρίστε τον ιατρό") && !el.includes("Μια εισαγωγή"), "no title: the kicker becomes the heading");
  assert.ok(el.includes("Αναπαραγωγή βίντεο: Εισαγωγικό βίντεο: Δρ. Παράδειγμα"), el);
  const own = render(
    "en",
    createElement(IntroVideo, { ...section, kicker: "Hello", title: "Meet Dr. Example", videoTitle: "Dr. Example introduces herself", as: "h1" }),
  );
  assert.equal(count(own, /<h1[\s>]/g), 1);
  assert.equal(count(own, /<h2[\s>]/g), 0);
  assert.ok(own.includes("Hello") && own.includes("Meet Dr. Example") && !own.includes("An introduction"));
  assert.ok(own.includes('aria-label="Dr. Example introduces herself"'), own);
  assert.ok(own.includes('aria-label="Play video: Dr. Example introduces herself"'), own);
});

test("IntroVideo: with no doctor to name, the video is named by the section's title", () => {
  const withoutDoctor = { sources: section.sources, posters: section.posters, aspectRatio: section.aspectRatio };
  const titled = render("en", createElement(IntroVideo, { ...withoutDoctor, title: "Our kitchen" }));
  assert.ok(titled.includes('<video') && titled.includes('aria-label="Our kitchen"'), titled);
  assert.ok(!titled.includes("Introductory video"), "no «Introductory video: » with no name after it");
  const untitled = render("en", createElement(IntroVideo, withoutDoctor));
  assert.ok(untitled.includes('aria-label="An introduction"'), untitled);
});

test("IntroVideo: no usable source renders nothing (no orphan heading); no poster still gives a play button; the shape defaults to 16 / 9", () => {
  assert.equal(render("en", createElement(IntroVideo, { ...section, sources: [] })), "");
  const noPoster = render("en", createElement(IntroVideo, { doctorName: "Dr. Example", sources: [S720] }));
  assert.equal(count(noPoster, /<img/g), 0);
  assert.ok(noPoster.includes("Play video"));
  assert.ok(/aspect-ratio:16 \/ 9/.test(noPoster), noPoster);
});

test("messages: introVideo keeps the same keys in el and en, and the label takes the doctor's name", () => {
  assert.deepEqual(Object.keys(elMessages.introVideo).sort(), Object.keys(enMessages.introVideo).sort());
  assert.deepEqual(Object.keys(elMessages.introVideo).sort(), ["kicker", "play", "title", "videoLabel"]);
  for (const messages of [elMessages, enMessages]) {
    assert.ok(messages.introVideo.videoLabel.includes("{name}"));
    for (const value of Object.values(messages.introVideo)) assert.ok(value.trim().length > 0);
  }
});

// ---- the files a document names -------------------------------------------------------------

/** Cloudflare Workers static assets refuse any single file above 25 MiB: stay clearly below it. */
const MAX_ASSET_BYTES = 24 * 1024 * 1024;

/** Every `src` that an `intro-video` section's `sources` and `posters` name, anywhere in a document. */
function namedFiles(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const item of node) namedFiles(item, out);
  } else if (node !== null && typeof node === "object") {
    const record = node as Record<string, unknown>;
    if (record.type === "intro-video" && record.props !== null && typeof record.props === "object") {
      const props = record.props as Record<string, unknown>;
      for (const list of [props.sources, props.posters]) {
        for (const entry of Array.isArray(list) ? list : []) {
          const src = (entry as Record<string, unknown> | null)?.src;
          if (typeof src === "string") out.push(src);
        }
      }
    }
    for (const value of Object.values(record)) namedFiles(value, out);
  }
  return out;
}

/**
 * The named files that exist under `root` and are too big for Cloudflare, as "path (bytes)". A site-root path is a
 * file under `public/`; a `content/media/...` one is the source file and its mirror under `public/media/`. A name
 * with no file (a document that has not been given its video yet) is not a finding.
 */
function oversizedFiles(content: unknown, root: string): string[] {
  const found: string[] = [];
  for (const src of new Set(namedFiles(content))) {
    const candidates = src.startsWith("/")
      ? [join(root, "public", src)]
      : [join(root, src), join(root, "public", "media", src.replace(/^content\/media\//, ""))];
    for (const file of candidates) {
      if (existsSync(file) && statSync(file).size >= MAX_ASSET_BYTES) found.push(`${src} (${statSync(file).size})`);
    }
  }
  return found;
}

test("shipped content: every video or poster file a section names, that exists, is below Cloudflare's 25 MiB asset limit", () => {
  const content = JSON.parse(readFileSync(join(ROOT, "content", "content.json"), "utf8")) as unknown;
  assert.deepEqual(oversizedFiles(content, ROOT), []);
});

test("the size guard finds an oversized file behind either path form, and no file at all is no finding", () => {
  const root = mkdtempSync(join(tmpdir(), "intro-video-guard-"));
  try {
    mkdirSync(join(root, "public", "images", "video"), { recursive: true });
    mkdirSync(join(root, "content", "media", "video"), { recursive: true });
    const big = join(root, "public", "images", "video", "big.mp4");
    writeFileSync(big, "");
    truncateSync(big, 25 * 1024 * 1024);
    writeFileSync(join(root, "public", "images", "video", "small.mp4"), "12345");
    const bigPoster = join(root, "public", "images", "video", "big-poster.webp");
    writeFileSync(bigPoster, "");
    truncateSync(bigPoster, 25 * 1024 * 1024);
    const bigSource = join(root, "content", "media", "video", "big-source.mp4");
    writeFileSync(bigSource, "");
    truncateSync(bigSource, 25 * 1024 * 1024);
    const content = {
      pages: [
        {
          slug: "home",
          sections: [
            {
              type: "intro-video",
              props: {
                sources: [
                  { src: "/images/video/big.mp4", width: 1920 },
                  { src: "/images/video/small.mp4", width: 640 },
                  { src: "/images/video/not-there-yet.mp4", width: 854 },
                  { src: "content/media/video/big-source.mp4", width: 1280 },
                ],
                posters: [
                  { src: "/images/video/small.mp4", width: 640 },
                  { src: "/images/video/big-poster.webp", width: 1280 },
                ],
              },
            },
          ],
        },
      ],
      blocks: { promo: { type: "intro-video", props: { sources: [{ src: "/images/video/big.mp4", width: 1 }] } } },
    };
    assert.deepEqual(oversizedFiles(content, root), [
      `/images/video/big.mp4 (${25 * 1024 * 1024})`,
      `content/media/video/big-source.mp4 (${25 * 1024 * 1024})`,
      `/images/video/big-poster.webp (${25 * 1024 * 1024})`,
    ]);
    assert.deepEqual(oversizedFiles({ pages: [] }, root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ---- the documented snippet -----------------------------------------------------------------

test("docs/developer/CONTENT-SCHEMA/: the copy-paste snippet is valid content — it parses into a document and renders through the registry", () => {
  const section = sectionOf(readManual(ROOT, "contentSchema"), "The intro video");
  const fence = /```json\n([\s\S]*?)\n```/.exec(section);
  assert.ok(fence, "and it carries a json snippet");
  const snippet = JSON.parse(fence[1]) as { type: string; props: Record<string, unknown> };
  assert.equal(snippet.type, "intro-video");

  // Dropped into the doctor example's home page it is a valid document...
  const example = structuredClone(doctorJson) as unknown as { pages: { slug: string; sections: unknown[] }[] };
  example.pages.find((page) => page.slug === "home")!.sections.push(snippet);
  const readers = createReaders(parseContent(example), { assertSample: false });
  const resolved = readers.getPage("home", "en")!.sections.find((s) => s.type === "intro-video")!;
  assert.ok(resolved, "the section survives the document's resolution");

  // ...and the section it describes is a working one: renditions, posters, a shape, and an idle player.
  assert.ok(mapVideoSources(resolved.props.sources, readers.mediaUrl).length >= 2, "at least two renditions to choose from");
  assert.ok(mapVideoPosters(resolved.props.posters, readers.mediaUrl).length >= 1);
  assert.notEqual(videoAspectRatio(resolved.props.width, resolved.props.height), "16 / 9");
  const html = render("en", registry["intro-video"]({ props: resolved.props, locale: "en", as: "h2", readers }) as ReactElement);
  assert.ok(html.includes("<video") && html.includes("Play video: Introductory video: "), html);
  assert.equal(count(html, /\.mp4/g), 0, "nothing names a video file until the visitor presses play");
});

// ---- the button under the intro (plan 36 WP4, audit I32) ------------------------------------------------------------

test("IntroVideo link button: a site path goes through the locale, a full link opens a new tab, both layouts", () => {
  for (const layout of ["stacked", "split"] as const) {
    const internal = render("el", createElement(IntroVideo, { ...section, layout, linkLabel: "Βιογραφικό", linkHref: "/about" }));
    assert.ok(/<a [^>]*data-variant="outline"[^>]*href="\/el\/about"[^>]*>Βιογραφικό<\/a>|<a [^>]*href="\/el\/about"[^>]*data-variant="outline"[^>]*>Βιογραφικό<\/a>/.test(internal), layout);
    assert.ok(!internal.includes('target="_blank"'), `${layout}: a page of the site stays in the tab`);
    const external = render("el", createElement(IntroVideo, { ...section, layout, linkLabel: "PubMed", linkHref: "https://pubmed.ncbi.nlm.nih.gov/" }));
    assert.ok(/<a [^>]*href="https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/"[^>]*target="_blank"[^>]*rel="noopener noreferrer"|<a [^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*href="https:\/\/pubmed/.test(external), layout);
  }
  // A language typed in front of the path is not added a second time (audit 38 BUILD-03).
  for (const locale of ["el", "en"] as const) {
    const typed = render(locale, createElement(IntroVideo, { ...section, linkLabel: "Ραντεβού", linkHref: "/el/contact" }));
    assert.ok(typed.includes(`href="/${locale}/contact"`), `${locale}: ${typed}`);
    assert.ok(!typed.includes("/el/el/") && !typed.includes("/en/el/"), locale);
  }
  // With no intro text the stacked layout still draws the text column, for the button alone.
  const noIntro = render("el", createElement(IntroVideo, { ...section, linkLabel: "Βιογραφικό", linkHref: "/about" }));
  assert.ok(noIntro.includes("Βιογραφικό"));
});

test("IntroVideo link button: needs both a label and a link", () => {
  for (const extra of [{ linkLabel: "Βιογραφικό" }, { linkHref: "/about" }, { linkLabel: "   ", linkHref: "/about" }]) {
    const out = render("el", createElement(IntroVideo, { ...section, ...extra }));
    assert.equal(count(out, /<a[\s>]/g), 0, JSON.stringify(extra));
  }
  const plain = render("el", createElement(IntroVideo, section));
  assert.ok(!plain.includes("max-w-2xl text-center"), "no intro and no button: no empty text column, as before");
});

test("intro-video entry: the link is checked (safeHref) and the label read as text", () => {
  const readers = createReaders(parseContent(structuredClone(doctorJson)), { assertSample: false });
  const entryProps = (props: Record<string, unknown>) =>
    (registry["intro-video"]({ props: { sources: [{ src: "/images/video/intro-720.mp4", width: 1280 }], ...props }, locale: "el", as: "h2", readers }) as ReactElement<{
      linkLabel?: string;
      linkHref?: string;
    }>).props;
  assert.deepEqual(
    (({ linkLabel, linkHref }) => ({ linkLabel, linkHref }))(entryProps({ linkLabel: "Βιογραφικό", linkHref: "/about" })),
    { linkLabel: "Βιογραφικό", linkHref: "/about" },
  );
  assert.equal(entryProps({ linkLabel: "x", linkHref: "javascript:alert(1)" }).linkHref, undefined, "an unsafe link is no link");
  assert.equal(entryProps({ linkLabel: "x", linkHref: "//evil.example" }).linkHref, undefined, "another site's path is no link");
  assert.equal(entryProps({ linkLabel: { el: "x" }, linkHref: "/about" }).linkLabel, undefined, "a non-string label is no label");
});

// ---- captions (plan 36 follow-ups, audit I21) ------------------------------------------------

test("mapVideoCaptions: the video files' path rules, one file per site language, content order; never throws", () => {
  assert.deepEqual(
    mapVideoCaptions(
      [
        { locale: "en", src: "/images/video/intro.en.vtt" },
        { locale: "el", src: "content/media/video/intro.el.vtt" },
        { locale: "el", src: "/images/video/second.el.vtt" },
        { locale: "de", src: "/images/video/intro.de.vtt" },
        { locale: "en", src: "https://elsewhere.example/x.vtt" },
        { locale: "el" },
        null,
        "x",
      ],
      toUrl,
    ),
    [
      { src: "/images/video/intro.en.vtt", locale: "en" },
      { src: "/media/video/intro.el.vtt", locale: "el" },
    ],
  );
  assert.deepEqual(mapVideoCaptions(undefined, toUrl), []);
  assert.deepEqual(mapVideoCaptions({ locale: "el", src: "/a.vtt" }, toUrl), []);
});

test("IntroVideo captions: one <track kind=captions> per file, named in the page's language, the page's language the default", () => {
  const captions = [
    { src: "/images/video/intro.el.vtt", locale: "el" as const },
    { src: "/images/video/intro.en.vtt", locale: "en" as const },
  ];
  const el = render("el", createElement(IntroVideo, { ...section, captions }));
  const elTracks = el.match(/<track[^>]*>/g) ?? [];
  assert.deepEqual(elTracks, [
    '<track kind="captions" src="/images/video/intro.el.vtt" srcLang="el" label="Ελληνικά" default=""/>',
    '<track kind="captions" src="/images/video/intro.en.vtt" srcLang="en" label="Αγγλικά"/>',
  ]);
  const en = render("en", createElement(IntroVideo, { ...section, captions }));
  const enDefault = (en.match(/<track[^>]*default[^>]*>/g) ?? []).join("");
  assert.ok(enDefault.includes('srcLang="en"') && !enDefault.includes('srcLang="el"'), "the English page shows the English file");
  assert.ok(/<video[^>]*>(<track[^>]*>){2}<\/video>/.test(en), "the tracks sit inside the video");
  assert.equal(count(render("el", createElement(IntroVideo, section)), /<track/g), 0, "no captions: no track");
});

test("intro-video registry entry: hands `captions` to the section through mapVideoCaptions", () => {
  const readers = createReaders(parseContent(structuredClone(doctorJson)), { assertSample: false });
  const element = registry["intro-video"]({
    props: { sources: [{ src: "/images/video/intro-720.mp4", width: 1280 }], captions: [{ locale: "el", src: "/images/video/intro.el.vtt" }] },
    locale: "el",
    as: "h2",
    readers,
  }) as ReactElement<{ captions?: unknown }>;
  assert.deepEqual(element.props.captions, [{ src: "/images/video/intro.el.vtt", locale: "el" }]);
});

test("IntroVideo: hideKicker draws no kicker element at all; unset and false are byte-identical", () => {
  const unset = render("en", createElement(IntroVideo, { ...section, title: "Our kitchen" }));
  const off = render("en", createElement(IntroVideo, { ...section, title: "Our kitchen", hideKicker: false }));
  assert.equal(off, unset, "hideKicker: false is today's markup");
  assert.ok(unset.includes("Meet the doctor"), "empty kicker still falls back to the default");
  const hidden = render("en", createElement(IntroVideo, { ...section, title: "Our kitchen", kicker: "Own kicker", hideKicker: true }));
  assert.ok(!hidden.includes("Meet the doctor") && !hidden.includes("Own kicker"), "neither the default nor an own kicker");
  assert.ok(hidden.includes("Our kitchen"), "the title stays");
  assert.equal(count(hidden, /<h2[\s>]/g), 1);
  assert.ok(hidden.length < unset.length, "the kicker element is gone, not emptied");
  const bare = render("en", createElement(IntroVideo, { ...section, hideKicker: true }));
  assert.equal(count(bare, /<h[12][\s>]/g), 0, "no kicker and no title: no heading");
  assert.ok(bare.includes("<video"), "the player is still drawn");
});

test("intro-video entry: hideKicker is read only as the boolean true, and otherwise not passed at all (byte-identical server children)", () => {
  const readers = createReaders(parseContent(structuredClone(doctorJson)), { assertSample: false });
  const hide = (props: Record<string, unknown>) =>
    (registry["intro-video"]({ props: { sources: [{ src: "/images/video/intro-720.mp4", width: 1280 }], ...props }, locale: "el", as: "h2", readers }) as ReactElement<{
      hideKicker?: boolean;
    }>).props.hideKicker;
  assert.equal(hide({}), undefined, "unset");
  assert.equal(hide({ hideKicker: "yes" }), undefined, "a non-boolean is ignored");
  assert.equal(hide({ hideKicker: false }), undefined);
  assert.equal(hide({ hideKicker: true }), true);
});

test("only a page that draws the player fetches it: the video part imports its lazy wrapper", () => {
  const source = (file: string) => readFileSync(join(ROOT, "src", "components", file), "utf8");
  assert.ok(source("parts/media-parts.tsx").includes('from "@/components/sections/intro-video-player-lazy";'));
  assert.ok(source("sections/intro-video-player-lazy.tsx").includes('dynamic(() => import("./intro-video-player")'));
});
