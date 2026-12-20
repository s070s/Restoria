import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { specFor } from "@/lib/field-specs";
import { parseContent } from "@/lib/schema";
import { SEEDED_THEME_KITS } from "@/lib/theme-kits";
import { DEFAULT_SITE_CHOICES, randomizeSite } from "@/lib/variation";
import { parseCreateRequest } from "./site-requests";
import { exampleSeed } from "./site-seeds";
import { createSite, engineRoot, SiteError } from "./sites";

/*
 * The New-site dialog's «Τυχαία παραλλαγή» (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): the request
 * carries an optional seed, the new site's document is the seed's variation of its source, and the seed is kept in
 * its site.json. Temp sites roots only.
 */

function sandbox(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-variation-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return join(base, "sites");
}

const body = { slug: "dr-test", displayName: "Δρ. Δοκιμή", source: { kind: "blank", vertical: "doctor" } };

test("a create request may carry a seed from 1 to 9999, and no other", () => {
  assert.equal(parseCreateRequest(body).variationSeed, undefined);
  assert.equal("variationSeed" in parseCreateRequest(body), false);
  assert.equal(parseCreateRequest({ ...body, variationSeed: 1234 }).variationSeed, 1234);
  for (const bad of [0, 10000, 1.5, "12", null]) {
    assert.throws(() => parseCreateRequest({ ...body, variationSeed: bad }), (error: unknown) => error instanceof SiteError && error.status === 400, String(bad));
  }
});

test("a site created with a seed holds that seed's variation of its source, and keeps the seed in site.json", (t) => {
  const root = sandbox(t);
  const seed = 4321;
  const meta = createSite({ slug: "dr-varied", displayName: "Δρ. Παραλλαγή", source: { kind: "example", name: "doctor" }, variationSeed: seed });
  assert.equal(meta.variationSeed, seed);
  const stored = JSON.parse(readFileSync(join(root, "dr-varied", "site.json"), "utf8")) as { variationSeed?: number };
  assert.equal(stored.variationSeed, seed);

  const written = parseContent(JSON.parse(readFileSync(join(root, "dr-varied", "content", "content.json"), "utf8")));
  const expected = randomizeSite(exampleSeed("doctor", engineRoot()).content, seed, DEFAULT_SITE_CHOICES, SEEDED_THEME_KITS, specFor);
  assert.deepEqual(written.theme, expected.theme);
  assert.deepEqual(written.pages, parseContent(JSON.parse(JSON.stringify(expected))).pages);

  const plain = createSite({ slug: "dr-plain", displayName: "Δρ. Χωρίς", source: { kind: "example", name: "doctor" } });
  assert.equal(plain.variationSeed, undefined);
  const plainStored = JSON.parse(readFileSync(join(root, "dr-plain", "site.json"), "utf8")) as Record<string, unknown>;
  assert.equal("variationSeed" in plainStored, false);
});

test("the New-site form offers «Τυχαία παραλλαγή» and sends a fresh seed when it is ticked", () => {
  const form = readFileSync("src/app/(control-plane)/restoria/components/site-dialogs.tsx", "utf8");
  assert.match(form, /<input type="checkbox" checked=\{vary\}/);
  assert.match(form, /<span>\{ui\("Τυχαία παραλλαγή"\)\}<\/span>/);
  assert.match(form, /mode === "new" && vary \? \{ variationSeed: randomSeed\(\) \} : \{\}/);
});
