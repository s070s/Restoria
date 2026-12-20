import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DAY_ORDER,
  phoneHref,
} from "@/lib/shop-pure";

test("DAY_ORDER is the site's sunday-first display order", () => {
  assert.deepEqual(DAY_ORDER, [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ]);
});

test("phoneHref strips whitespace into a tel: link", () => {
  assert.equal(phoneHref({ phone: "+30 210 1234567" }), "tel:+302101234567");
});
