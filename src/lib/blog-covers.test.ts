import assert from "node:assert/strict";
import { test } from "node:test";
import { blogCovers, builtReaders } from "./content";

/** A real file of the site's media folder, so the url and size come from the same readers the pages use. */
const COVER = "content/media/hero-bg.jpg";
const OTHER_COVER = "content/media/og-en.png";

test("blogCovers maps each post's slug to its cover's url and size", () => {
  const covers = blogCovers([
    { slug: "first-post", coverImage: COVER },
    { slug: "second-post", coverImage: OTHER_COVER },
  ]);
  assert.deepEqual(Object.keys(covers), ["first-post", "second-post"]);
  for (const [slug, cover] of [["first-post", COVER], ["second-post", OTHER_COVER]] as const) {
    const size = builtReaders.mediaDimensions(cover);
    assert.deepEqual(covers[slug], {
      url: builtReaders.mediaUrl(cover),
      width: size?.width ?? null,
      height: size?.height ?? null,
    });
    assert.ok(covers[slug]?.url, `${slug} has a url`);
  }
  assert.notEqual(covers["first-post"]?.url, covers["second-post"]?.url);
});

test("a post without a cover gets a url, width and height of null", () => {
  assert.deepEqual(blogCovers([{ slug: "no-cover", coverImage: null }]), {
    "no-cover": { url: null, width: null, height: null },
  });
});

test("no posts give an empty map", () => {
  assert.deepEqual(blogCovers([]), {});
});
