import assert from "node:assert/strict";
import { test } from "node:test";
import { pageTurnstileTheme, turnstileThemeFor } from "@/lib/turnstile-theme";

/** RS-TURNSTILE-THEME: the widget's theme follows the page's background, not the device's colour scheme. */

const CASES: Array<[string, string, "light" | "dark"]> = [
  ["white rgb", "rgb(255, 255, 255)", "light"],
  ["near-white rgb", "rgb(250, 249, 246)", "light"],
  ["dark grey rgb", "rgb(40, 40, 40)", "dark"],
  ["black rgba opaque", "rgba(0, 0, 0, 1)", "dark"],
  ["transparent rgba", "rgba(0, 0, 0, 0)", "light"],
  ["transparent keyword", "transparent", "light"],
  ["empty", "", "light"],
  ["garbage", "not a colour", "light"],
  ["rgb light, space syntax", "rgb(250 249 246)", "light"],
  ["rgb dark, space syntax", "rgb(12 11 9 / 1)", "dark"],
  ["rgb dark, slash alpha 0.3", "rgb(12 11 9 / 0.3)", "light"],
  ["color srgb light", "color(srgb 0.98 0.97 0.95)", "light"],
  ["color srgb dark", "color(srgb 0.05 0.05 0.04)", "dark"],
  ["color srgb transparent", "color(srgb 0 0 0 / 0)", "light"],
  ["color srgb-linear is not srgb", "color(srgb-linear 0.01 0.01 0.01)", "light"],
  ["oklab light", "oklab(0.97 0.002 0.01)", "light"],
  ["oklab dark", "oklab(0.2 0.01 0.02 / 1)", "dark"],
  ["oklab percent dark", "oklab(20% 0.01 0.02)", "dark"],
  ["oklab transparent", "oklab(0.2 0 0 / 0)", "light"],
  ["oklch dark", "oklch(0.25 0.03 60)", "dark"],
  ["oklch light", "oklch(0.95 0.01 80)", "light"],
  ["lab dark", "lab(20 5 5)", "dark"],
  ["lab light", "lab(90 0 0)", "light"],
  ["lab percent dark", "lab(20% 5 5)", "dark"],
  ["lab just below mid grey", "lab(53 0 0)", "dark"],
  ["lab just above mid grey", "lab(54 0 0)", "light"],
  ["lab dark but transparent", "lab(20 5 5 / 0.2)", "light"],
  ["lch dark", "lch(15 10 60)", "dark"],
  ["lch light", "lch(95% 4 80)", "light"],
  ["lch dark but transparent", "lch(15 10 60 / 0)", "light"],
  ["lab garbage", "lab(none)", "light"],
];

for (const [label, input, expected] of CASES) {
  test(`${label} → ${expected}`, () => {
    assert.equal(turnstileThemeFor(input), expected);
  });
}

/** The walk from the widget's container up through its parents, with `getComputedStyle` stubbed. */
type FakeElement = { bg: string; parentElement: FakeElement | null };

function themeOfChain(backgrounds: string[]): "light" | "dark" {
  let parent: FakeElement | null = null;
  for (const bg of [...backgrounds].reverse()) parent = { bg, parentElement: parent };
  const original = globalThis.getComputedStyle;
  globalThis.getComputedStyle = ((element: FakeElement) => ({ backgroundColor: element.bg })) as never;
  try {
    return pageTurnstileTheme(parent as never);
  } finally {
    globalThis.getComputedStyle = original;
  }
}

const TRANSPARENT = "rgba(0, 0, 0, 0)";

test("walk: transparent container, dark parent → dark", () => {
  assert.equal(themeOfChain([TRANSPARENT, "rgb(20, 20, 20)"]), "dark");
});

test("walk: light container wins over a dark parent → light", () => {
  assert.equal(themeOfChain(["rgb(255, 255, 255)", "rgb(20, 20, 20)"]), "light");
});

test("walk: all transparent → light", () => {
  assert.equal(themeOfChain([TRANSPARENT, TRANSPARENT, TRANSPARENT]), "light");
});

test("walk: semi-transparent (alpha 0.3) is skipped → next opaque parent decides", () => {
  assert.equal(themeOfChain(["rgba(255, 255, 255, 0.3)", "rgb(20, 20, 20)"]), "dark");
});

test("walk: no container → light", () => {
  assert.equal(pageTurnstileTheme(null), "light");
});
