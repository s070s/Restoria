import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isValidElement, type ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { drawTree, NO_WORDS } from "@/components/parts/draw-part";
import { ALL_PARTS } from "@/components/parts/render-part";
import { fieldProblem } from "@/lib/field-checks";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { partProblem } from "@/lib/parts/editor-checks";
import { freeformPreset } from "@/lib/parts/presets/freeform";
import type { Part } from "@/lib/parts/schema";
import { videoEmbedSrc } from "@/lib/video-embed";

/**
 * Audit ENGINE2-01: a YouTube watch / youtu.be / vimeo.com page refuses to be framed, so a video part and a freeform
 * video frame the player address of the same video, and an address with no player is told apart by the editor.
 */

const WATCH = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const YOUTUBE_PLAYER = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1";

test("a page address becomes the player address of the same video", () => {
  assert.equal(videoEmbedSrc(WATCH), YOUTUBE_PLAYER);
  assert.equal(videoEmbedSrc("https://youtu.be/dQw4w9WgXcQ"), YOUTUBE_PLAYER);
  assert.equal(videoEmbedSrc("https://www.youtube.com/shorts/dQw4w9WgXcQ"), YOUTUBE_PLAYER);
  assert.equal(videoEmbedSrc("https://vimeo.com/76979871"), "https://player.vimeo.com/video/76979871");
  assert.equal(videoEmbedSrc("https://vimeo.com/76979871/abc123def"), "https://player.vimeo.com/video/76979871?h=abc123def");
});

test("a player address stays exactly as it was typed", () => {
  for (const value of ["https://www.youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=5", "https://player.vimeo.com/video/76979871?h=abc"]) {
    assert.equal(videoEmbedSrc(value), value);
  }
});

test("a Vimeo showcase or event player address stays exactly as it was typed (it has a player of its own)", () => {
  for (const value of [
    "https://vimeo.com/showcase/1234567/embed",
    "https://vimeo.com/event/7654321/embed",
    "https://vimeo.com/showcase/1234567/embed?autoplay=1",
  ]) {
    assert.equal(videoEmbedSrc(value), value);
  }
});

test("a YouTube playlist page becomes the playlist player", () => {
  const player = "https://www.youtube-nocookie.com/embed/videoseries?list=PLabc_123-XYZ";
  assert.equal(videoEmbedSrc("https://www.youtube.com/playlist?list=PLabc_123-XYZ"), player);
  assert.equal(videoEmbedSrc("https://youtube.com/playlist?list=PLabc_123-XYZ"), player);
});

test("a watch address's start time (t= or start=) is carried over as start=<seconds>", () => {
  const start = (seconds: number) => `${YOUTUBE_PLAYER}&start=${seconds}`;
  assert.equal(videoEmbedSrc(`${WATCH}&t=90`), start(90));
  assert.equal(videoEmbedSrc(`${WATCH}&t=90s`), start(90));
  assert.equal(videoEmbedSrc(`${WATCH}&t=1m30s`), start(90));
  assert.equal(videoEmbedSrc(`${WATCH}&t=1h2m3s`), start(3723));
  assert.equal(videoEmbedSrc(`${WATCH}&start=45`), start(45));
  assert.equal(videoEmbedSrc("https://youtu.be/dQw4w9WgXcQ?t=12"), start(12));
  for (const value of ["0", "abc", "-5", "1x", ""]) assert.equal(videoEmbedSrc(`${WATCH}&t=${value}`), YOUTUBE_PLAYER, `t=${value} starts at the beginning`);
  assert.equal(videoEmbedSrc("https://www.youtube.com/embed/dQw4w9WgXcQ?t=90"), "https://www.youtube.com/embed/dQw4w9WgXcQ?t=90", "a player address stays as typed");
});

test("an address with no player, or off the allow-list, has none", () => {
  const none = [
    "https://www.youtube.com/@channel",
    "https://www.youtube.com/playlist",
    "https://www.youtube.com/playlist?list=PL1<2",
    "https://www.youtube.com/watch?v=short",
    "https://vimeo.com/channels/staffpicks",
    "https://vimeo.com/someone",
    "https://player.vimeo.com/user/1",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://evil.example/?youtube.com",
    "https://www.youtube.com@evil.example/watch?v=dQw4w9WgXcQ",
    "content/media/clip.mp4",
    "",
    7,
  ];
  for (const value of none) assert.equal(videoEmbedSrc(value), undefined, String(value));
});

/** Every `<iframe>` `src` in a drawn element tree (a consent card keeps its frame as a child until the click). */
function frameSources(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(frameSources);
  if (!isValidElement(node)) return [];
  const props = node.props as { src?: string; children?: ReactNode };
  const own = node.type === "iframe" && typeof props.src === "string" ? [props.src] : [];
  return [...own, ...frameSources(props.children)];
}

function videoPartFrames(url: string): string[] {
  const tree: Part = { id: "root", kind: "box", children: [{ id: "film", kind: "video", props: { url } }] };
  return frameSources(drawTree(tree, "h2", { data: NO_SITE_DATA, recipes: {}, words: NO_WORDS, scope: "test", drawers: ALL_PARTS }));
}

function freeformFrames(url: string): string[] {
  const element = { id: "el-1", type: "video", props: { url }, layout: { desktop: null, tablet: null, mobile: null, animations: {} } };
  return frameSources(drawPreset(freeformPreset([element], { mediaUrl: () => null }, "test"), "h2"));
}

test("a video part frames the player address, never the watch page", () => {
  assert.deepEqual(videoPartFrames(WATCH), [YOUTUBE_PLAYER]);
  assert.deepEqual(videoPartFrames("https://vimeo.com/76979871"), ["https://player.vimeo.com/video/76979871"]);
  assert.deepEqual(videoPartFrames("https://www.youtube.com/embed/dQw4w9WgXcQ"), ["https://www.youtube.com/embed/dQw4w9WgXcQ"]);
  assert.deepEqual(videoPartFrames("https://www.youtube.com/@channel"), []);
});

test("a freeform video frames the player address, never the watch page", () => {
  assert.deepEqual(freeformFrames("https://youtu.be/dQw4w9WgXcQ"), [YOUTUBE_PLAYER]);
  assert.deepEqual(freeformFrames("https://vimeo.com/76979871"), ["https://player.vimeo.com/video/76979871"]);
  assert.deepEqual(freeformFrames("https://www.youtube.com/@channel"), []);
});

test("the editor checks pass a page address and name an address that still cannot be framed", () => {
  const video = (url: string): Part => ({ id: "v", kind: "video", props: { url } });
  assert.equal(partProblem(video(WATCH)), null);
  assert.equal(partProblem(video("https://vimeo.com/76979871")), null);
  assert.equal(partProblem(video("https://www.youtube.com/@channel")), "video-url");
  const path = "elements.props.url";
  assert.equal(fieldProblem(path, "https://youtu.be/dQw4w9WgXcQ"), null);
  assert.equal(fieldProblem(path, "https://www.youtube.com/@channel")?.blocksSave, false);
});

test("dr-deigmatias has no video part and no freeform video, so his pages do not change", () => {
  const file = join(fileURLToPath(new URL(".", import.meta.url)), "test-fixtures", "dr-deigmatias", "content.json");
  const text = readFileSync(file, "utf8");
  assert.ok(!text.includes('"kind": "video"') && !text.includes('"freeform"') && !text.includes('"parts"'));
});
