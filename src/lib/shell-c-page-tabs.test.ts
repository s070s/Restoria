import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { findPageTab, revealPageTab } from "@/app/admin/panels/page-tab-lookup";

/**
 * Batch shell-c of RS-AUDIT-COMPONENTS (EDITOR-SHELL-09, EDITOR-SHELL-10): the page tabs are found without a selector and the active one is scrolled into view. This file sits in `src/lib/` because that is
 * where the `npm test` globs run it.
 */

/** A strip of page buttons: `querySelectorAll("[data-page-slug]")` is the only query it answers, as a quote in a selector would throw. */
function stripOf(slugs: string[], scrolled: string[] = []) {
  const buttons = slugs.map((slug) => ({ dataset: { pageSlug: slug }, scrollIntoView: () => scrolled.push(slug) }));
  const root = {
    querySelectorAll: (selector: string) => {
      if (selector !== "[data-page-slug]") throw new SyntaxError(`'${selector}' is not a valid selector`);
      return buttons;
    },
  };
  return root as unknown as ParentNode;
}

test("EDITOR-SHELL-09: a slug with a quote or a backslash finds its tab and never reaches a selector", () => {
  const slugs = ['a"b', "c\\d", "plain", "x']y"];
  const root = stripOf(slugs);
  for (const slug of slugs) assert.equal((findPageTab(root, slug) as unknown as { dataset: { pageSlug: string } }).dataset.pageSlug, slug);
  assert.equal(findPageTab(root, "missing"), null);
  assert.equal(findPageTab(null, "plain"), null);
  for (const file of ["src/app/admin/panels/page-tabs.tsx", "src/app/admin/shell/use-focus-keeping.ts", "src/app/admin/tab-pages.tsx"]) {
    assert.doesNotMatch(readFileSync(resolve(process.cwd(), file), "utf8"), /\[data-page-slug="\$\{/, `${file} puts a slug into a selector`);
  }
});

test("EDITOR-SHELL-10: the active page's tab is scrolled into view, sideways and as little as needed", () => {
  const scrolled: string[] = [];
  revealPageTab(stripOf(["home", "about", "contact"], scrolled), "contact");
  assert.deepEqual(scrolled, ["contact"]);
  revealPageTab(stripOf(["home"], scrolled), undefined);
  assert.deepEqual(scrolled, ["contact"], "no active page, no scroll");
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/panels/page-tab-lookup.ts"), "utf8");
  assert.match(source, /scrollIntoView\(\{ inline: "nearest", block: "nearest" \}\)/);
  const tabs = readFileSync(resolve(process.cwd(), "src/app/admin/panels/page-tabs.tsx"), "utf8");
  assert.match(tabs, /useEffect\(\(\) => \{\s+revealPageTab\(rootRef\.current, activeSlug\);\s+\}, \[activeSlug\]\);/);
});

test("V3-2 (B3-10): the page menu trigger is a down chevron, not the ⋯ the «Περισσότερα» menu uses", () => {
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/panels/page-tabs.tsx"), "utf8");
  assert.doesNotMatch(source, /Ellipsis/, "no Ellipsis icon in the page tabs");
  assert.match(source, /ChevronDown/);
});

test("V3-2 review (B3-01): the rows of «Περισσότερες σελίδες (n)» are radios from morePagesRows, the open page checked", () => {
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/panels/page-tabs.tsx"), "utf8");
  assert.match(source, /morePagesRows\(split, activeIndex\)\.map\(\(\{ index, checked \}\) => \(\{[^}]*kind: "radio"[^}]*checked,/);
});
