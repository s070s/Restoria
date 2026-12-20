import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { drawTree, NO_WORDS } from "@/components/parts/draw-part";
import { ALL_PARTS } from "@/components/parts/render-part";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { Part } from "@/lib/parts/schema";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

/** Audit ENGINE2-14: a library video's player has a name, and its captions track has the page language's name. */

const mediaUrl = (path: unknown) => (typeof path === "string" && path.startsWith("content/media/") ? `/media/${path.slice("content/media/".length)}` : null);
const data = { ...NO_SITE_DATA, mediaUrl, locale: "el" as const };
const tree: Part = {
  id: "root",
  kind: "box",
  children: [{ id: "film", kind: "video", props: { url: "content/media/video/x.mp4", captions: "content/media/video/x-el.vtt" } }],
};

function draw(consent: typeof NO_WORDS.consent): string {
  const words = { ...NO_WORDS, consent };
  return renderToStaticMarkup(drawTree(tree, "h2", { data, recipes: {}, words, scope: "test", drawers: ALL_PARTS }));
}

test("a library video has an accessible name and its captions a label", () => {
  const html = draw({ ...NO_WORDS.consent, videoFileLabel: elMessages.mediaLabels.videoFileLabel, captionsLabel: elMessages.mediaLabels.captionsLabel });
  assert.match(html, /<video [^>]*aria-label="Βίντεο"/);
  assert.match(html, /<track [^>]*label="Ελληνικά"/);
});

test("the wording is in both languages", () => {
  assert.equal(enMessages.mediaLabels.videoFileLabel, "Video");
  assert.equal(enMessages.mediaLabels.captionsLabel, "English");
});
