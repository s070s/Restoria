/**
 * Which sites «Αναβάθμιση όλων…» builds on this computer before their push (RS-SCALE-03). At thousands of sites a local
 * build of each (1 to 3 minutes) would keep the editor open for days; every site gets its own Cloudflare build anyway,
 * and a failed one stops the run (`publish/upgrade-queue.ts`). So the PC builds a sample: the first wave, every site
 * with a feature no earlier sample site has (a build breaks on a feature a site uses, not on its colours or texts), and
 * a random share of the whole fleet. Pure functions: the features of a site's document, and the choice.
 */
import type { Content } from "@/lib/schema";

/** The share of the fleet, chosen at random, that the PC builds on top of the first wave and the distinct layouts. */
export const SAMPLE_SHARE = 0.02;

/** A site waiting for its upgrade: its place in the run and its build features (`buildSignature`). */
export interface SampleCandidate {
  readonly position: number;
  readonly features: readonly string[];
}

/** The section types a document uses: its pages, its reusable blocks and its holding pen. */
function sectionTypesOf(content: Content): string[] {
  const types = new Set<string>();
  const inlineSections = [...content.pages.flatMap((page) => page.sections), ...content.unassigned];
  for (const section of inlineSections) {
    if ("type" in section) types.add(section.type);
  }
  for (const block of Object.values(content.blocks)) types.add(block.type);
  return [...types].sort();
}

/**
 * What decides how a site builds, as a list of features: its section types, its phone layout and menu, its fonts, and
 * the theme switches that change the generated styles (shape, motion, letter case, section look). Colours and texts
 * are left out: every site has its own, so they would make every site distinct.
 */
export function buildSignature(content: Content): string[] {
  const theme = content.theme;
  const features = sectionTypesOf(content).map((type) => `section:${type}`);
  features.push(`mobileLayout:${content.site.header.mobileLayout}`, `mobileMenu:${content.site.header.mobileMenu ?? "drawer"}`);
  for (const font of Object.values(theme.fonts)) features.push(`font:${font.source}:${font.family}`);
  for (const [group, value] of Object.entries(theme.shape ?? {})) features.push(`shape.${group}:${value}`);
  if (theme.motion?.level) features.push(`motion:${theme.motion.level}`);
  for (const [group, value] of Object.entries(theme.letterCase ?? {})) features.push(`letterCase.${group}:${value}`);
  if (theme.sections?.background) features.push(`bands:${theme.sections.background.pattern}`);
  if (theme.sections?.focus) features.push(`focus:${theme.sections.focus}`);
  return [...new Set(features)].sort();
}

/**
 * The positions the PC builds: the first `firstWave` candidates, every candidate (in position order) with a feature
 * no earlier chosen candidate has, and `SAMPLE_SHARE` of all candidates (at least one when there are any) picked at
 * random among the others. `random` returns a number in [0, 1), so a test can fix the choice.
 */
export function chooseBuildSample(candidates: readonly SampleCandidate[], firstWave: number, random: () => number): Set<number> {
  const chosen = new Set<number>();
  const covered = new Set<string>();
  for (const candidate of candidates.slice(0, firstWave)) {
    chosen.add(candidate.position);
    for (const feature of candidate.features) covered.add(feature);
  }
  for (const candidate of candidates) {
    if (chosen.has(candidate.position)) continue;
    if (candidate.features.every((feature) => covered.has(feature))) continue;
    chosen.add(candidate.position);
    for (const feature of candidate.features) covered.add(feature);
  }
  const others = candidates.filter((candidate) => !chosen.has(candidate.position));
  const wanted = Math.min(Math.ceil(candidates.length * SAMPLE_SHARE), others.length);
  // A partial Fisher-Yates shuffle: each pick is swapped to the front, so no site is picked twice.
  for (let picked = 0; picked < wanted; picked++) {
    const swapWith = picked + Math.floor(random() * (others.length - picked));
    [others[picked], others[swapWith]] = [others[swapWith], others[picked]];
    chosen.add(others[picked].position);
  }
  return chosen;
}
