import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countPickable,
  filterPickable,
  pickableMedia,
  pickableVideos,
  pickCaption,
  PICK_LIMIT,
  type PickableMedia,
} from "./media-pick";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaProvider, usePickableVideos } from "@/app/admin/media-context";

const item = (path: string): PickableMedia => ({ path, thumbUrl: `thumb:${path}` });

const LIBRARY: PickableMedia[] = [
  item("content/media/menu/gyros.jpg"),
  item("content/media/logo.png"),
  item("content/media/menu/Souvlaki.jpg"),
  item("content/media/hero.jpg"),
];

test("filterPickable narrows by a case-insensitive substring of the path", () => {
  assert.deepEqual(
    filterPickable(LIBRARY, "MENU").map((m) => m.path),
    ["content/media/menu/Souvlaki.jpg", "content/media/menu/gyros.jpg"],
  );
  assert.deepEqual(
    filterPickable(LIBRARY, "  souv ").map((m) => m.path),
    ["content/media/menu/Souvlaki.jpg"],
  );
  assert.deepEqual(filterPickable(LIBRARY, "no-such-file"), []);
});

test("an empty query offers everything, alphabetically", () => {
  assert.deepEqual(
    filterPickable(LIBRARY, "").map((m) => m.path),
    [
      "content/media/hero.jpg",
      "content/media/logo.png",
      "content/media/menu/Souvlaki.jpg",
      "content/media/menu/gyros.jpg",
    ],
  );
});

test("the limit is respected (default PICK_LIMIT), and a search reaches past it", () => {
  const many = Array.from({ length: PICK_LIMIT + 25 }, (_, i) => item(`content/media/img-${String(i).padStart(3, "0")}.jpg`));
  assert.equal(filterPickable(many, "").length, PICK_LIMIT);
  assert.equal(filterPickable(many, "", 5).length, 5);
  assert.equal(filterPickable(many, "", 0).length, 0);
  assert.equal(countPickable(many, ""), PICK_LIMIT + 25);
  // The last file is past the cap, but a search for it finds it.
  assert.deepEqual(
    filterPickable(many, "img-084").map((m) => m.path),
    ["content/media/img-084.jpg"],
  );
  assert.equal(countPickable(many, "img-08"), 5); // img-080 … img-084
});

test("filterPickable never reorders or mutates the list it was given", () => {
  const items = [item("content/media/b.jpg"), item("content/media/a.jpg")];
  const before = items.map((m) => m.path);
  filterPickable(items, "");
  assert.deepEqual(
    items.map((m) => m.path),
    before,
  );
});

test("pickableMedia takes the site's served URLs, images only", () => {
  const list = pickableMedia([
    { path: "content/media/logo.png", url: "/media/logo.png" },
    { path: "content/media/fonts/x.woff2", url: "/media/fonts/x.woff2" },
    { path: "content/media/brand.SVG", url: "/media/brand.SVG" },
  ]);
  assert.deepEqual(list, [
    { path: "content/media/logo.png", thumbUrl: "/media/logo.png" },
    { path: "content/media/brand.SVG", thumbUrl: "/media/brand.SVG" },
  ]);
});

test("the videos of content/media/video/ are their own list, and no image picker offers them (RS-UI-HERO-VIDEO)", () => {
  const committed = [
    "content/media/video/b.mp4",
    "content/media/video/a.MOV",
    "content/media/video/a.webm",
    "content/media/video/poster.png",
    "content/media/uploads/stray.webm",
    "content/media/video/more/deep.webm",
    "content/media/video/notes.txt",
  ].map((path) => ({ path, url: `/url/${path}` }));
  const expected = ["content/media/video/a.MOV", "content/media/video/a.webm", "content/media/video/b.mp4"].map((path) => ({ path, url: `/url/${path}` }));
  assert.deepEqual(pickableVideos(committed), expected);
  assert.deepEqual(pickableMedia(committed).map((m) => m.path), ["content/media/video/poster.png"]);

  const Listed = () => createElement("p", null, usePickableVideos().map((video) => video.path).join(" "));
  const markup = renderToStaticMarkup(createElement(MediaProvider, { committed } as unknown as ComponentProps<typeof MediaProvider>, createElement(Listed)));
  assert.equal(markup, `<p>${expected.map((video) => video.path).join(" ")}</p>`);
});

test("pickCaption drops the shared content/media/ prefix and leaves other paths alone", () => {
  assert.equal(pickCaption("content/media/menu/gyros.jpg"), "menu/gyros.jpg");
  assert.equal(pickCaption("elsewhere/x.jpg"), "elsewhere/x.jpg");
});
