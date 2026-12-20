import assert from "node:assert/strict";
import { test } from "node:test";
import { stillAsksFor } from "@/app/admin/youtube-thumb-button";
import { routeSentence } from "@/app/admin/shell/use-site-media";

const WATCH = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const OTHER = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";

test("a still is written only while the row's address is still the video that was asked for", () => {
  assert.equal(stillAsksFor(WATCH, "dQw4w9WgXcQ"), true);
  assert.equal(stillAsksFor(`  ${WATCH} `, "dQw4w9WgXcQ"), true, "spaces around the address do not matter");
  assert.equal(stillAsksFor(OTHER, "dQw4w9WgXcQ"), false, "another video now");
  assert.equal(stillAsksFor("", "dQw4w9WgXcQ"), false, "the address was cleared");
  assert.equal(stillAsksFor(undefined, "dQw4w9WgXcQ"), false, "no address at all");
});

test("the route's own sentence is shown in any language, except for a 403 and for data", () => {
  assert.equal(routeSentence(404, { error: "not_found", message: "YouTube has no image for this video." }), "YouTube has no image for this video.");
  assert.equal(routeSentence(502, { message: "  Το YouTube δεν έστειλε έγκυρη εικόνα.  " }), "  Το YouTube δεν έστειλε έγκυρη εικόνα.  ");
  assert.equal(routeSentence(403, { message: "Not allowed." }), null);
  assert.equal(routeSentence(400, { message: '{"a":1}' }), null);
  assert.equal(routeSentence(400, { message: "   " }), null);
  assert.equal(routeSentence(500, { error: "io_error" }), null);
  assert.equal(routeSentence(500, null), null);
});
