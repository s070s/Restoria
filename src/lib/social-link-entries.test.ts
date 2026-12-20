import assert from "node:assert/strict";
import { test } from "node:test";
import { socialLinkEntries, socialLinkProblem, socialPlatformOf } from "@/lib/social-links";

/** The `social-links` section's rules (DRK1112): which cards it draws and which glyph each link gets. */

const NONE = { facebook: null, instagram: null, linkedin: null, tiktok: null, youtube: null, x: null, threads: null, pinterest: null };

test("the platform of a link is found by whole host labels, so a look-alike never borrows a glyph", () => {
  assert.equal(socialPlatformOf("https://www.facebook.com/x"), "facebook");
  assert.equal(socialPlatformOf("https://m.facebook.com/x"), "facebook");
  assert.equal(socialPlatformOf("https://fb.me/x"), "facebook");
  assert.equal(socialPlatformOf("https://instagram.com/x"), "instagram");
  assert.equal(socialPlatformOf("https://www.linkedin.com/in/x"), "linkedin");
  assert.equal(socialPlatformOf("https://www.tiktok.com/@x"), "tiktok");
  assert.equal(socialPlatformOf("https://youtu.be/abcdefghijk"), "youtube");
  assert.equal(socialPlatformOf("https://twitter.com/x"), "x");
  assert.equal(socialPlatformOf("https://x.com/x"), "x");
  for (const lookAlike of [
    "https://facebook.com.evil.example/x",
    "https://notfacebook.com/x",
    "https://evil.example/?https://www.facebook.com/x",
    "https://www.facebook.com@evil.example/x",
    "https://www.instagram.com.evil.example/",
    "https://xn--instagrm-9ya.com/",
    "https://example.org/",
    "not a link",
  ]) {
    assert.equal(socialPlatformOf(lookAlike), null, lookAlike);
  }
});

test("the cards are the visible profiles in the footer's order, then the usable links, without repeats", () => {
  const entries = socialLinkEntries(
    { ...NONE, youtube: "https://www.youtube.com/@doc", linkedin: "https://www.linkedin.com/in/doc", facebook: "  " },
    [
      { label: "Η ομάδα μας", url: "https://www.facebook.com/groups/team" },
      { label: "", url: "https://www.example.org/page" },
      { label: "Repeat", url: "https://www.linkedin.com/in/doc" },
      { label: "Bad", url: "javascript:alert(1)" },
      { label: "Mail", url: "mailto:info@example.org" },
      { label: "Site path", url: "/about" },
      { label: "Missing" },
      null,
    ],
  );
  assert.deepEqual(
    entries.map(({ platform, label, host }) => [platform, label, host]),
    [
      ["linkedin", "LinkedIn", "linkedin.com"],
      ["youtube", "YouTube", "youtube.com"],
      ["facebook", "Η ομάδα μας", "facebook.com"],
      [null, "example.org", "example.org"],
    ],
  );
});

test("no profile and no usable link gives no card, and a value that is no list is ignored", () => {
  assert.deepEqual(socialLinkEntries(NONE, []), []);
  assert.deepEqual(socialLinkEntries(NONE, "https://www.facebook.com/x"), []);
  assert.deepEqual(socialLinkEntries(NONE, undefined), []);
});

test("the row warning: a missing link, a link that is not a web address, or none", () => {
  assert.equal(socialLinkProblem({ url: "" }), "Λείπει ο σύνδεσμος");
  assert.equal(socialLinkProblem({}), "Λείπει ο σύνδεσμος");
  assert.equal(socialLinkProblem({ url: "mailto:a@b.gr" }), "Ο σύνδεσμος πρέπει να είναι διεύθυνση ιστοσελίδας (να αρχίζει με https://)");
  assert.equal(socialLinkProblem({ url: "facebook.com/x" }), "Ο σύνδεσμος πρέπει να είναι διεύθυνση ιστοσελίδας (να αρχίζει με https://)");
  assert.equal(socialLinkProblem({ url: "https://www.facebook.com/x" }), null);
  assert.equal(socialLinkProblem({ url: "http://example.org" }), null);
});
