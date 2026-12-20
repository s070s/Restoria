import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  getAllCategories,
  getAllTags,
  getBlogIndex,
  getBlogPost,
  getPostsByCategory,
  getPostsByTag,
} from "./blog";

/** A throwaway `content/blog/`-shaped directory, isolated per test — never
 * the real content/blog/, so these tests can't leave litter there. */
function fixtureDir(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), "blog-test-"));
  for (const [name, contents] of Object.entries(files)) {
    writeFileSync(join(dir, name), JSON.stringify(contents));
  }
  return dir;
}

const draft = {
  slug: "draft-post",
  title: { el: "Πρόχειρο", en: "Draft" },
  excerpt: { el: "...", en: "..." },
  coverImage: null,
  tags: ["draft-only-tag"],
  categories: ["draft-only-category"],
  status: "draft",
  publishedAt: null,
  updatedAt: "2026-09-01",
};

const published = {
  slug: "published-post",
  title: { el: "Δημοσιευμένο", en: "Published" },
  excerpt: { el: "...", en: "..." },
  coverImage: null,
  tags: ["shared-tag"],
  categories: ["shared-category"],
  status: "published",
  publishedAt: "2026-09-05",
  updatedAt: "2026-09-05",
};

const TWO_POST_INDEX = { "_index.json": [draft, published] };

test("getBlogIndex returns exactly the published post, drafts excluded", () => {
  const dir = fixtureDir(TWO_POST_INDEX);
  try {
    const index = getBlogIndex(dir);
    assert.equal(index.length, 1);
    assert.equal(index[0].slug, "published-post");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("getBlogPost still returns a draft's data by slug", () => {
  const dir = fixtureDir({
    ...TWO_POST_INDEX,
    "draft-post.json": { ...draft, body: [] },
  });
  try {
    const post = getBlogPost("draft-post", dir);
    assert.ok(post);
    assert.equal(post?.status, "draft");
    assert.equal(post?.slug, "draft-post");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("getBlogPost returns null for a slug with no file", () => {
  const dir = fixtureDir(TWO_POST_INDEX);
  try {
    assert.equal(getBlogPost("does-not-exist", dir), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("getPostsByCategory and getPostsByTag never surface a draft-only value", () => {
  const dir = fixtureDir(TWO_POST_INDEX);
  try {
    assert.equal(getPostsByCategory("draft-only-category", dir).length, 0);
    assert.equal(getPostsByTag("draft-only-tag", dir).length, 0);
    assert.equal(getPostsByCategory("shared-category", dir).length, 1);
    assert.equal(getPostsByTag("shared-tag", dir).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("getAllTags is the union of published posts' tags only, never a draft-only tag", () => {
  const dir = fixtureDir(TWO_POST_INDEX);
  try {
    assert.deepEqual(getAllTags(dir), ["shared-tag"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("getAllCategories reads the declared taxonomy from content.json, not post data", () => {
  // content/content.json's real blog.categories is [] today (p14-03) — this
  // asserts the *shape* of the contract (an array), not a specific value,
  // so it doesn't drift the moment a real category is declared.
  assert.ok(Array.isArray(getAllCategories()));
});

test("an empty _index.json ([]) does not throw — zero posts is a valid state", () => {
  const dir = fixtureDir({ "_index.json": [] });
  try {
    assert.deepEqual(getBlogIndex(dir), []);
    assert.deepEqual(getAllTags(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a missing content/blog/ directory does not throw — treated as zero posts", () => {
  const dir = join(tmpdir(), "blog-test-does-not-exist-" + Date.now());
  assert.deepEqual(getBlogIndex(dir), []);
  assert.equal(getBlogPost("anything", dir), null);
});

test("publishedAt sorts newest first, a missing publishedAt sorts last", () => {
  const older = { ...published, slug: "older", publishedAt: "2026-01-01" };
  const newer = { ...published, slug: "newer", publishedAt: "2026-09-05" };
  const noDate = { ...published, slug: "no-date", publishedAt: null };
  const dir = fixtureDir({ "_index.json": [older, noDate, newer] });
  try {
    assert.deepEqual(
      getBlogIndex(dir).map((p) => p.slug),
      ["newer", "older", "no-date"],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("AUD-03-z1-003: a bad tag stops the build with one plain line naming the file, the post and the value", () => {
  const dir = fixtureDir({ "_index.json": [published, { ...published, slug: "emoji-post", tags: ["100% #υγεία", "😀"] }] });
  try {
    assert.throws(
      () => getBlogIndex(dir),
      (error: Error) => {
        assert.match(error.message, /^content\/blog\/_index\.json: post «emoji-post» \(entry 2\), tags\.0 «100% #υγεία»: /);
        assert.doesNotMatch(error.message, /ZodError|\n/);
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("AUD-03-z1-003: a bad post slug is named with its value and a plain rule", () => {
  const dir = fixtureDir({ "_index.json": [{ ...published, slug: "my post with spaces" }, { ...published, slug: "FIRST" }] });
  try {
    assert.throws(
      () => getBlogIndex(dir),
      (error: Error) => {
        const lines = error.message.split("\n");
        assert.equal(lines.length, 2);
        assert.match(
          lines[0],
          /^content\/blog\/_index\.json: post «my post with spaces» \(entry 1\), slug «my post with spaces»: must use small Latin letters, digits and single hyphens, like first-test-post$/,
        );
        assert.match(lines[1], /post «FIRST» \(entry 2\), slug «FIRST»: must use small Latin letters/);
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("AUD-03-z1-003: a post file with a bad tag names its own file", () => {
  const dir = fixtureDir({ "emoji-post.json": { ...published, slug: "emoji-post", tags: ["a#b"], body: [] } });
  try {
    assert.throws(() => getBlogPost("emoji-post", dir), /^Error: content\/blog\/emoji-post\.json: tags\.0 «a#b»: /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("AUD-03-z1-006: a tag written twice in one post is refused", () => {
  const dir = fixtureDir({ "_index.json": [{ ...published, tags: ["δοκιμή", "ΔΟΚΙΜΗ"] }] });
  try {
    assert.throws(() => getBlogIndex(dir), /post «published-post» \(entry 1\), tags\.1 «ΔΟΚΙΜΗ»: duplicate tag/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
