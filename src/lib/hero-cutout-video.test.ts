import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chooseHeroVideoSource, HeroCutoutVideo, HeroVideoPlayer } from "@/components/sections/hero-cutout-video";
import type { HeroVideoFiles } from "@/lib/hero-video";
import { sourceText } from "@/lib/test-fixtures/spec-harness";

const webm = { src: "/media/video/a.webm", type: "video/webm" };
const hevc = { src: "/media/video/a.mov", type: "video/quicktime" };
const flat = { src: "/media/video/b.mp4", type: "video/mp4" };

test("each browser gets its own file: an MP4 everywhere, a MOV on Apple's, a WebM elsewhere", () => {
  const both: HeroVideoFiles = { form: "transparent", webm, hevc };
  assert.equal(chooseHeroVideoSource({ form: "flat", flat }, true), flat);
  assert.equal(chooseHeroVideoSource({ form: "flat", flat }, false), flat);
  assert.equal(chooseHeroVideoSource(both, true), hevc);
  assert.equal(chooseHeroVideoSource(both, false), webm);
  assert.equal(chooseHeroVideoSource({ form: "transparent", webm }, true), null);
  assert.equal(chooseHeroVideoSource({ form: "transparent", hevc }, false), null);
});

test("the server draws the empty box only, so the page waits for the still photo", () => {
  const html = renderToStaticMarkup(createElement(HeroCutoutVideo, { files: { form: "flat", flat }, pauseLabel: "Pause video", playLabel: "Play video" }));
  assert.equal(html, '<div data-hero-video-box=""></div>');
});

test("the player is a silent inline loop with no controls, and a button that says what it does", () => {
  const drawn = (paused: boolean, isFlat: boolean) =>
    renderToStaticMarkup(
      createElement(HeroVideoPlayer, { flat: isFlat, source: flat, paused, toggleLabel: paused ? "Play video" : "Pause video", onToggle: () => undefined, onError: () => undefined }),
    );
  const video = drawn(false, false).match(/<video[^>]*>/)?.[0] ?? "";
  for (const attribute of ['data-hero-video=""', 'src="/media/video/b.mp4"', 'muted=""', 'loop=""', 'playsInline=""', 'autoPlay=""', 'preload="none"', 'aria-hidden="true"']) {
    assert.ok(video.toLowerCase().includes(attribute.toLowerCase()), `${attribute} in ${video}`);
  }
  assert.doesNotMatch(video, /controls|data-hero-video-flat/);
  assert.match(drawn(false, true), /<video[^>]*data-hero-video-flat=""/);
  assert.doesNotMatch(drawn(true, false), /aria-pressed/, "the label alone changes: a pressed state would contradict it");
  assert.match(drawn(false, false), /<button type="button" data-hero-video-toggle="" aria-label="Pause video"><svg[^>]*lucide-pause/);
  assert.match(drawn(true, false), /<button type="button" data-hero-video-toggle="" aria-label="Play video"><svg[^>]*lucide-play/);
});

// What no server render can press: when the file is set and what stops or removes the video.
test("the file is set only once the box is on screen, never under reduced motion or on a saving connection", () => {
  const source = sourceText("src/components/sections/hero-cutout-video.tsx");
  assert.match(source, /if \(!box \|\| window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\) return;/);
  assert.match(source, /if \(prefersStill\(\{ saveData: connection\?\.saveData, effectiveType: connection\?\.effectiveType \}\)\) return;/);
  assert.match(source, /if \(!entry\.isIntersecting\) videoRef\.current\?\.pause\(\);\s+else if \(!started\) \{\s+started = true;\s+setSource\(chosen\);/);
  assert.match(source, /onError=\{\(\) => setSource\(null\)\}/);
  // The photo goes clear only while a video that has started is there: a removed video gives it back.
  assert.match(source, /onPlaying=\{\(\) => setPlaying\(true\)\}/);
  assert.match(source, /source && playing \? \{ "data-hero-video-playing": "" \} : \{\}/);
  assert.match(source, /<CutoutVideoBox key=\{JSON\.stringify\(props\.files\)\} \{\.\.\.props\} \/>/, "the preview's changed files replace the video");
  assert.doesNotMatch(source, /next-intl|useTranslations/);
  assert.match(sourceText("src/components/sections/hero-cutout-video-lazy.tsx"), /dynamic\(\(\) => import\("\.\/hero-cutout-video"\)/);
});
