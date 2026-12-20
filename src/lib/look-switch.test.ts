import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";

const BAG = {
  kicker: { el: "Γνωρίστε τον ιατρό", en: "Meet the doctor" },
  title: { el: "Ο ιατρός", en: "The doctor" },
  body: { el: "Κείμενο.", en: "Text." },
};

test("assertLookSwitch: an existing look passes the round trip, and its preview is the look's own", () => {
  const result = assertLookSwitch({ type: "about-doctor", look: "text-only", bag: BAG });
  assert.ok(!result.chosen.includes("<img"), "the text-only look draws no picture");
});

test("assertLookSwitch: a look the section does not offer, or a section type that does not exist, fails", () => {
  assert.throws(() => assertLookSwitch({ type: "about-doctor", look: "no-such-look", bag: BAG }), /no such look/);
  assert.throws(() => assertLookSwitch({ type: "no-such-type", look: "text-only", bag: BAG }), /no variant/);
});
