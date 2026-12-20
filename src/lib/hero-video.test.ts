import assert from "node:assert/strict";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import {
  HERO_VIDEO_MAX_BYTES,
  HERO_VIDEO_MAX_SECONDS,
  heroVideoFiles,
  heroVideoStyleSheet,
  playsElsewhere,
  playsOnApple,
  usesHeroVideo,
} from "./hero-video";
import { LIMITS } from "./limits";
import { parseContent } from "./schema";

const toUrl = (path: unknown): string | null => (typeof path === "string" && !path.includes("missing") ? `/url/${path}` : null);
const WEBM = "content/media/video/a.webm";
const MOV = "content/media/video/a.mov";
const MP4 = "content/media/video/b.mp4";
const webm = { src: `/url/${WEBM}`, type: "video/webm" };
const hevc = { src: `/url/${MOV}`, type: "video/quicktime" };
const flat = { src: `/url/${MP4}`, type: "video/mp4" };

test("a WebM with its MOV is the transparent form; an MP4 makes the form flat, with the MP4 only", () => {
  assert.deepEqual(heroVideoFiles([WEBM, MOV], toUrl), { form: "transparent", webm, hevc });
  assert.deepEqual(heroVideoFiles([MOV], toUrl), { form: "transparent", hevc });
  assert.deepEqual(heroVideoFiles([MP4], toUrl), { form: "flat", flat });
  assert.deepEqual(heroVideoFiles([WEBM, MP4], toUrl), { form: "flat", flat });
  assert.deepEqual(heroVideoFiles(["content/media/video/B.WEBM"], toUrl)?.form, "transparent", "the extension in any case");
});

test("paths of another folder or type, non-strings, unresolved paths and entries past the second are dropped", () => {
  const junk = ["content/media/uploads/a.webm", "images/video/a.mp4", "content/media/video/a.mkv", "content/media/video/a", 7, null, "content/media/video/missing.webm"];
  assert.equal(heroVideoFiles(junk, toUrl), null);
  assert.deepEqual(heroVideoFiles([...junk, WEBM], toUrl), { form: "transparent", webm });
  assert.deepEqual(heroVideoFiles([WEBM, MOV, MP4], toUrl), { form: "transparent", webm, hevc }, "a third file is not read");
  for (const raw of [undefined, null, WEBM, {}, []]) assert.equal(heroVideoFiles(raw, toUrl), null, JSON.stringify(raw));
});

test("Apple's browsers play a flat video or a MOV; the others a flat video or a WebM", () => {
  const cases = [
    [[MP4], true, true],
    [[WEBM, MOV], true, true],
    [[WEBM], false, true],
    [[MOV], true, false],
  ] as const;
  for (const [paths, apple, others] of cases) {
    const files = heroVideoFiles(paths, toUrl)!;
    assert.deepEqual([playsOnApple(files), playsElsewhere(files)], [apple, others], paths.join(" "));
  }
});

test("only a site whose pages or shared blocks store a video uses the stylesheet", () => {
  const content = parseContent(doctorExample);
  assert.equal(usesHeroVideo(content), false);
  const hero = { type: "doctor-hero", props: { portraitVideo: [WEBM] } };
  const holding = (extra: object) => ({ ...content, ...extra }) as unknown as typeof content;
  assert.equal(usesHeroVideo(holding({ pages: [{ ...content.pages[0], sections: [hero] }] })), true);
  assert.equal(usesHeroVideo(holding({ blocks: [{ id: "shared", sections: [hero] }] })), true);
  assert.equal(usesHeroVideo(holding({ blocks: [{ id: "shared", sections: [{ type: "doctor-hero", props: { portraitVideo: [] } }] }] })), false);
  assert.equal(heroVideoStyleSheet(false), "");
});

test("the stylesheet lays the video over the photo as the photo stands, fades a flat one's edges and keeps the button big enough", () => {
  const sheet = heroVideoStyleSheet(true);
  for (const rule of [
    "[data-hero-video-box]{position:absolute;inset:0;pointer-events:none}",
    // The see-through video stands in the photo's place, never over a photo that still shows.
    "@media screen and (prefers-reduced-motion: no-preference){:has(>[data-hero-video-playing])>:not([data-hero-video-box]){opacity:0}}",
    "[data-hero-video]{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:bottom center}",
    "@media (min-width:768px){[data-hero-video]{object-position:bottom right}}",
    "[data-hero-video-frame] [data-hero-video]{object-fit:cover;object-position:center}",
    "[data-hero-video-toggle]:focus-visible{outline:2px solid var(--ring);outline-offset:2px}",
    "@media (prefers-reduced-motion: reduce){[data-hero-video-box]{display:none}}",
    "@media print{[data-hero-video-box]{display:none}}",
  ]) {
    assert.ok(sheet.includes(rule), rule);
  }
  const mask = "linear-gradient(to right,transparent,#000 4%,#000 96%,transparent),linear-gradient(to bottom,transparent,#000 4%,#000 96%,transparent)";
  const freeRule = `[data-hero-video-flat]{-webkit-mask-image:${mask};-webkit-mask-composite:source-in;mask-image:${mask};mask-composite:intersect}`;
  // A flat video standing free gets a thin fade; the rule right after takes it off a video in a frame (the frame crops it).
  const frameRule = "[data-hero-video-frame] [data-hero-video-flat]{-webkit-mask-image:none;mask-image:none}";
  assert.ok(sheet.includes(freeRule));
  assert.ok(sheet.indexOf(frameRule) > sheet.indexOf(freeRule), "the frame rule comes after the fade and is at least as specific");
  assert.ok(!sheet.includes("12%"));
  assert.match(sheet, /\[data-hero-video-toggle\]\{[^}]*pointer-events:auto;[^}]*min-width:44px;min-height:44px;/);
});

test("a video is at most 3 MB and 10 seconds", () => {
  assert.equal(LIMITS.maxVideoBytes, 3 * 1024 * 1024);
  assert.equal(HERO_VIDEO_MAX_BYTES, LIMITS.maxVideoBytes);
  assert.equal(HERO_VIDEO_MAX_SECONDS, 10);
});
