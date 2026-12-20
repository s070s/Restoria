import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

/**
 * The editor's dialog sheet: its head stays above the scrolling body. Apart from `header-name-flash.test.ts` (the site's
 * pop-up row) because it reads the editor's source, which a site repository does not carry (`scripts/site-keep-set.mjs`).
 */

const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

test("editor dialog shell: the live region is out of flow everywhere, and the sheet's head is opaque and above its body", () => {
  const source = read("src", "app", "admin", "dialogs.tsx");
  // The dashboard has no `.visually-hidden`: without this rule the region became the sheet's first grid row, so the head
  // sat in the stretching row, the body in an auto row that never scrolled, and the body ran under the title and the ×.
  assert.match(source, /\.admin-dialog > \[\$\{ANNOUNCER_ATTRIBUTE\}\] \{ position: absolute;/);
  const head = source.match(/^\.admin-dialog-head \{.*\}$/m)?.[0] ?? "";
  assert.ok(head.includes("position: relative") && head.includes("z-index: 1") && head.includes("background:"), head);
});
