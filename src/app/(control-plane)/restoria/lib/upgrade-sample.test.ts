import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseContent, type Content } from "@/lib/schema";
import { buildSignature, chooseBuildSample, SAMPLE_SHARE, type SampleCandidate } from "./upgrade-sample";

/**
 * RS-SCALE-03: which sites the PC builds before their push in «Αναβάθμιση όλων…» (the first wave, one site per distinct
 * theme or layout, a random 2 percent). Pure functions: the signature of a site's document, and the choice.
 */

const FIXTURE = JSON.parse(readFileSync(new URL("../../../../lib/test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8")) as unknown;

function fixtureContent(): Content {
  return parseContent(structuredClone(FIXTURE));
}

/** A tiny seeded generator, so the random share is the same on every run. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function candidates(count: number, featuresOf: (position: number) => string[]): SampleCandidate[] {
  return Array.from({ length: count }, (_, position) => ({ position, features: featuresOf(position) }));
}

test("buildSignature: the same document gives the same features, and a colour change alone does not change them", () => {
  const first = fixtureContent();
  const recoloured = fixtureContent();
  const token = Object.keys(recoloured.theme.tokens)[0];
  recoloured.theme.tokens[token] = { light: "#123456", dark: "#654321" };
  assert.deepEqual(buildSignature(first), buildSignature(fixtureContent()));
  assert.deepEqual(buildSignature(recoloured), buildSignature(first), "colours do not change what the build does");
});

test("buildSignature: another phone layout, menu, shape, motion, font, letter case, section look or section type adds a feature of its own", () => {
  const base = buildSignature(fixtureContent());
  const changes: Record<string, (content: Content) => void> = {
    "mobile layout": (content) => {
      content.site.header.mobileLayout = content.site.header.mobileLayout === "centered" ? "start" : "centered";
    },
    "mobile menu": (content) => {
      content.site.header.mobileMenu = content.site.header.mobileMenu === "tabs" ? "bar" : "tabs";
    },
    shape: (content) => {
      content.theme.shape = { corners: content.theme.shape?.corners === "square" ? "round" : "square" };
    },
    motion: (content) => {
      content.theme.motion = { level: content.theme.motion?.level === "lively" ? "calm" : "lively" };
    },
    font: (content) => {
      content.theme.fonts.heading = { family: "A Font Nobody Else Uses", source: "google", url: null, fallback: "serif", weights: [400] };
    },
    "a section type": (content) => {
      content.pages[0].sections.push({ type: "a-section-type-nobody-else-uses", props: {} });
    },
    "letter case": (content) => {
      content.theme.letterCase = { ...content.theme.letterCase, labels: "normal" };
    },
    "section band pattern": (content) => {
      content.theme.sections = { background: { pattern: "flow", colors: ["tint"], edge: "soft" } };
    },
    "section focus": (content) => {
      content.theme.sections = { focus: "fadeBlur" };
    },
  };
  const baseFeatures = new Set(base);
  for (const [name, change] of Object.entries(changes)) {
    const content = fixtureContent();
    change(content);
    assert.ok(buildSignature(content).some((feature) => !baseFeatures.has(feature)), `${name} adds a feature of its own`);
  }
});

test("chooseBuildSample: the first wave, a site with a feature no earlier sample site has, and a random 2 percent, and nobody else", () => {
  const total = 2000;
  const mixes = [["a"], ["b"], ["c"]];
  // Sites 0 to 2 are the first wave; feature "d" is held by one site only, far down the list.
  const sites = candidates(total, (position) => (position === 1500 ? ["a", "d"] : mixes[position % 3]));
  const sample = chooseBuildSample(sites, 3, seeded(7));

  assert.ok([0, 1, 2].every((position) => sample.has(position)), "the first wave is built");
  assert.ok(sample.has(1500), "the only site with its feature is built");
  const randomShare = Math.ceil(total * SAMPLE_SHARE);
  assert.equal(sample.size, 3 + 1 + randomShare, "first wave, the lone feature, and exactly 2 percent at random (a, b, c are in the first wave already)");
  assert.ok(sample.size < total / 20, "far fewer than every site");
});

test("chooseBuildSample: a new mix of features that are all covered already is not a new look", () => {
  const mixes = [["a", "b"], ["a"], ["b"], ["a", "b"], ["b", "a"]];
  const sites = candidates(1000, (position) => mixes[position % mixes.length]);
  const sample = chooseBuildSample(sites, 0, seeded(5));
  assert.ok(sample.has(0), "the first site covers a and b");
  assert.equal(sample.size, 1 + Math.ceil(1000 * SAMPLE_SHARE), "one site for the features, then only the random share");
});

test("chooseBuildSample: every distinct feature is covered, a random pick never repeats a site, and the choice follows the generator", () => {
  const sites = candidates(300, (position) => [`feature-${position % 7}`]);
  const sample = chooseBuildSample(sites, 0, seeded(1));
  const covered = new Set([...sample].flatMap((position) => sites[position].features));
  assert.equal(covered.size, 7);
  assert.equal(sample.size, 7 + Math.ceil(300 * SAMPLE_SHARE), "7 features, then the random share of the whole fleet on top");
  assert.deepEqual([...chooseBuildSample(sites, 0, seeded(1))].sort((left, right) => left - right), [...sample].sort((left, right) => left - right), "same generator, same sample");
  assert.notDeepEqual([...chooseBuildSample(sites, 0, seeded(2))].sort((left, right) => left - right), [...sample].sort((left, right) => left - right), "another generator, another sample");
});

test("chooseBuildSample: a fleet of a few sites is built whole where it cannot spare one, and no sites gives an empty sample", () => {
  assert.equal(chooseBuildSample([], 0, seeded(3)).size, 0);
  const few = candidates(2, (position) => [`s${position}`]);
  assert.equal(chooseBuildSample(few, 2, seeded(3)).size, 2);
  const ten = candidates(10, () => ["one"]);
  assert.equal(chooseBuildSample(ten, 3, seeded(3)).size, 4, "first wave and at least one random site");
});
