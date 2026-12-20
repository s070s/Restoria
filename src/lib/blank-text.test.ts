// Pinned BEFORE any import, as the other date-aware tests do (CI runs on UTC, other PCs do not).
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { withBlankTextEmptied } from "@/lib/blank-text";
import { parseContent } from "@/lib/schema";

test("a) every string of only white space becomes empty, whatever is around it stays", () => {
  const input = { a: "   ", b: { el: "  ", en: "x" }, c: [" "], d: " x ", e: 3, f: null };
  const output = withBlankTextEmptied(input);
  assert.deepEqual(output, { a: "", b: { el: "", en: "x" }, c: [""], d: " x ", e: 3, f: null });
  assert.deepEqual(Object.keys(output), ["a", "b", "c", "d", "e", "f"], "key order kept");
  assert.equal(input.a, "   ", "the input is not changed");
  assert.equal(withBlankTextEmptied("\t\n"), "");
});

test("b) parseContent saves a spaces-only text and a spaces-only site name as empty", () => {
  const raw = JSON.parse(readCoverage()) as {
    identity: { seoSiteName: { el: string; en: string } };
    pages: { sections: { props?: { title?: unknown } }[] }[];
  };
  raw.identity.seoSiteName = { el: "   ", en: " " };
  const section = raw.pages.flatMap((page) => page.sections).find((candidate) => candidate.props?.title !== undefined)!;
  section.props!.title = { el: "   ", en: "   " };
  const parsed = parseContent(raw) as unknown as typeof raw;
  assert.deepEqual(parsed.identity.seoSiteName, { el: "", en: "" });
  const stored = parsed.pages.flatMap((page) => page.sections).find((candidate) => candidate.props?.title !== undefined)!;
  assert.deepEqual(stored.props!.title, { el: "", en: "" });
});

function readCoverage(): string {
  return readFileSync(resolve(process.cwd(), "src/lib/test-fixtures/golden/coverage.content.json"), "utf8");
}
