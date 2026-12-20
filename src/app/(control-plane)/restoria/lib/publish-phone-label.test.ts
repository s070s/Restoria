import assert from "node:assert/strict";
import { test } from "node:test";
import { WIDEST_PHONE_PUBLISH_LETTERS } from "@/lib/test-fixtures/task-bar-sums";
import { editorPublishItems, FIRST_PUBLISH_LABEL, FIRST_PUBLISH_PHONE_LABEL, PUBLISH_LABEL, UNPUBLISHED_INFO } from "./publish-copy";

/**
 * UXF2 E2E gate: the labels' half of src/lib/task-bar-widths.test.ts's phone publish check. It lives with the
 * control plane because a site repository does not keep publish-copy (site-repo-paths.test.ts).
 */

test("UXF2 E2E gate: a phone's first publish shows its short words, and the phone's width sum counts the longest it can show", () => {
  const firstPublish = editorPublishItems(false, UNPUBLISHED_INFO)[0];
  assert.equal(firstPublish?.label, FIRST_PUBLISH_LABEL);
  assert.equal(firstPublish?.phoneLabel, FIRST_PUBLISH_PHONE_LABEL);
  assert.equal(editorPublishItems(false, { ...UNPUBLISHED_INFO, provisioned: true })[0]?.phoneLabel, undefined, "«Δημοσίευση» needs no short form");
  for (const words of [FIRST_PUBLISH_PHONE_LABEL, PUBLISH_LABEL]) {
    assert.ok(words.length <= WIDEST_PHONE_PUBLISH_LETTERS, `«${words}» has more letters than the sum counts`);
  }
});
