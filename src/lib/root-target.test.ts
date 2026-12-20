import assert from "node:assert/strict";
import { test } from "node:test";
import { EDITOR_BUILD_FLAG } from "@/lib/editor-mode";
import { EDITOR_FLAG, EDITOR_HOME, rootTarget } from "@/lib/root-target";

test("under `npm run editor:dev` the bare address opens the dashboard", () => {
  assert.equal(EDITOR_HOME, "/restoria");
  assert.equal(rootTarget({ [EDITOR_FLAG]: "1", NODE_ENV: "development" }, "el"), "/restoria");
});

test("under `npm run editor` (the editor's production build) the bare address opens the dashboard", () => {
  assert.equal(rootTarget({ [EDITOR_FLAG]: "1", [EDITOR_BUILD_FLAG]: "1", NODE_ENV: "production" }, "el"), "/restoria");
  // The build flag alone is not the editor: `/` keeps leading to the site.
  assert.equal(rootTarget({ [EDITOR_BUILD_FLAG]: "1", NODE_ENV: "production" }, "el"), "/el");
});

test("a client repo's `npm run dev` keeps `/` → the default locale", () => {
  assert.equal(rootTarget({ NODE_ENV: "development" }, "el"), "/el");
  assert.equal(rootTarget({ [EDITOR_FLAG]: "0", NODE_ENV: "development" }, "el"), "/el");
  assert.equal(rootTarget({ [EDITOR_FLAG]: "true", NODE_ENV: "development" }, "en"), "/en");
});

test("the static export never points `/` at the dashboard it does not have, even with the flag left set", () => {
  assert.equal(rootTarget({ [EDITOR_FLAG]: "1", NODE_ENV: "production" }, "el"), "/el");
  assert.equal(rootTarget({ [EDITOR_FLAG]: "1" }, "el"), "/el");
  assert.equal(rootTarget({}, "el"), "/el");
});
