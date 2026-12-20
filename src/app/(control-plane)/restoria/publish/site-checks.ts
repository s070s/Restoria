/**
 * WP5's pre-publish checks (`checks.ts`, pure) fed from one site's files, in the shape WP4's `publishSite` takes
 * (`PrePublishChecks`, plan 35 DESIGN §3 «Publish»). It reads, and never writes:
 * - the site's `content/content.json` as it is on disk, and the media files its folder holds;
 * - the engine's example documents (their doctor's details must not ship);
 * - `handoff` of `site.json`: a site made from a client file (`fromPreset`), and a plain example site, are also checked
 *   for what they still hold of the doctor example (`example_leftovers`);
 * - `wrangler.jsonc` of the site's publishing working copy (`data/repos/<slug>`), when it exists yet;
 * - `deploy.mode` and `deploy.domain` of `site.json`;
 * - how far the site repository's engine (`deploy.github.engineSha`) is behind the engine's `main` (`git rev-list`),
 *   and which fonts the engine carries that commit lacks (`git ls-tree`, plan 40 F8).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BUNDLED_FONTS } from "@/lib/bundled-fonts";
import { resolveHeroLayout } from "@/lib/doctor-hero";
import { freeFrameUses, plainFrameUses } from "@/lib/image-frame";
import { listMediaLibrary } from "@/lib/media-library";
import { clearableParts } from "../lib/client-leftovers";
import { UNFILLED_LABELS } from "../lib/client-preset";
import { isRecord } from "../lib/is-record";
import type { MissingFinding, MissingReport } from "../lib/missing-copy";
import { turnstileHostsOf } from "../lib/turnstile-hosts";
import { engineRoot, readSite, readSiteDeploy, readSiteHandoff } from "../lib/sites";
import { exampleNames, exampleSeed } from "../lib/site-seeds";
import { runPrePublishChecks, type CheckFinding, type PrePublishInput } from "./checks";
import { usesAnimationKeys, usesPortraitAnimation } from "./animation-checks";
import { engineGitPath } from "./engine-source";
import { pageTitleOf, type FieldLink } from "./field-places";
import { siteRepoDir } from "./publish-checkout";
import { sitePublicOrigin } from "./builds";
import { runCommand, type PublishCommandRunner } from "./run-command";
import type { PrePublishCheckOptions, PrePublishCheckResult } from "./site-publish";
import { commitsBehind } from "./upgrade";
import { ENGINE_BRANCH } from "./working-copy";

const WRANGLER_FILE = "wrangler.jsonc";

/** The file's text, or `null` when it does not exist (a site never published has no working copy yet). */
function textOrNull(path: string): string | null {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

/** Everything `runPrePublishChecks` reads, gathered from the site folder, the engine and `site.json`. */
export function prePublishInput(slug: string): PrePublishInput {
  const site = readSite(slug);
  // The document as stored (not as parsed): the checks also look for keys parsing would drop.
  const raw: unknown = JSON.parse(readFileSync(join(site.mediaDir, "..", "content.json"), "utf8"));
  const root = engineRoot();
  const deploy = readSiteDeploy(slug);
  const names = exampleNames(root);
  const examples = names.map((name) => exampleSeed(name, root).content);
  return {
    content: raw,
    mediaPaths: listMediaLibrary(site.mediaDir).map((entry) => entry.path),
    examples,
    // `provisioning_placeholder` runs only while a working copy exists (RS-SCALE-06): the copy is released only after a
    // publish that finished, and that publish passed this check, so a released site's `wrangler.jsonc` on GitHub holds
    // no placeholder. A prepared copy that is still unpublished is never released, so the check still stops it.
    wranglerConfig: textOrNull(join(siteRepoDir(slug), WRANGLER_FILE)),
    domain: deploy?.domain ?? null,
    turnstileHosts: turnstileHostsOf(deploy),
    // The address the editor's trigger gives a site made here (`siteBuildVariables`); an attached site's trigger was made
    // elsewhere and never gets one, so its «Τομέας» alone decides which address its pages name (`canonical_host_mismatch`).
    publicOrigin: deploy && deploy.mode !== "attached" && deploy.url ? sitePublicOrigin(deploy.domain, deploy.url) : null,
    ...presetSiteOf(slug, site.meta.source, names, examples),
  };
}

/** The doctor example is the base of every site made from a client file (`presetSeed`). */
const PRESET_BASE_EXAMPLE = "doctor";

/**
 * `example_leftovers` looks at a site made from a client file (`handoff.fromPreset`) and at a plain example site
 * (UXF-29): its `presetSite`, else none. A plain example site has had nothing filled in, so every part counts as
 * unfilled while the document still holds the example's value there.
 */
function presetSiteOf(slug: string, source: { kind: string; ref: string | null }, names: readonly string[], examples: readonly unknown[]): Pick<PrePublishInput, "presetSite"> {
  const handoff = readSiteHandoff(slug);
  const example = examples[names.indexOf(PRESET_BASE_EXAMPLE)];
  if (example === undefined) return {};
  if (handoff.fromPreset) return { presetSite: { example, unfilled: handoff.unfilled } };
  if (source.kind === "example" || isCopyOfExampleSite(source)) return { presetSite: { example, unfilled: Object.keys(UNFILLED_LABELS) } };
  return {};
}

/** A copy («Διπλότυπο ιστότοπου») of a plain example site still holds the example doctor; its original must still exist and be one. */
function isCopyOfExampleSite(source: { kind: string; ref: string | null }): boolean {
  if (source.kind !== "duplicate" || source.ref === null) return false;
  try {
    return readSite(source.ref).meta.source.kind === "example";
  } catch {
    return false;
  }
}

/** One finding as one line: its sentence, then where («…: a, b»). */
function findingLine(finding: CheckFinding): string {
  if (finding.items.length === 0) return finding.message;
  return `${finding.message} (${finding.items.join(", ")})`;
}

/**
 * How many commits the engine of the site repository (`deploy.github.engineSha`, moved only by «Αναβάθμιση
 * μηχανής…») is behind the engine's `main`; `null` when unknown. Counted against `main`, not `HEAD`: the first
 * push (`seedAndPush`) and the upgrade both bring `main`, so an editor running on another branch or worktree no
 * longer calls a site it has just made «N αλλαγές πίσω» (plan 39 task 2a).
 */
async function engineCommitsBehind(slug: string, run: PublishCommandRunner): Promise<number | null> {
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  try {
    const path = await engineGitPath(run, engineRoot());
    return await commitsBehind(run, { path, sha: ENGINE_BRANCH }, siteEngine);
  } catch {
    // Not knowing the distance only leaves the warning out; it never stops a publish.
    return null;
  }
}

/**
 * The fonts the engine carries (`bundled-fonts.ts`) whose file the site repository's engine commit does not have: it
 * predates them, so its build would fail on them (plan 40 F8). Only a commit known here counts; an unknown one, or
 * no commit recorded, says nothing.
 */
async function engineFontsMissing(slug: string, run: PublishCommandRunner): Promise<string[]> {
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  if (!siteEngine) return [];
  const missing: string[] = [];
  const engineHistory = await engineGitPath(run, engineRoot());
  for (const font of BUNDLED_FONTS) {
    const listed = await run({
      command: "git",
      args: ["ls-tree", "--name-only", siteEngine, "--", `${font.folder}/${font.file}`],
      cwd: engineHistory,
      purpose: "whether the site's engine carries the font",
    });
    if (listed.exitCode === 0 && listed.stdout.trim() === "") missing.push(font.family);
  }
  return missing;
}

/** `engineFontsMissing`, never stopping a publish by itself: an error only leaves the check out. */
async function engineFontsMissingOrNone(slug: string, run: PublishCommandRunner): Promise<string[]> {
  try {
    return await engineFontsMissing(slug, run);
  } catch {
    return [];
  }
}

/** The file whose strict parts schema knows `srcFrame`: an engine commit understands the image frame exactly when it does. */
const PARTS_SCHEMA_FILE = "src/lib/parts/schema.ts";

/**
 * Whether the site repository's engine commit predates the image frame (IMAGE-FRAME-DESIGN §3.5): `git grep -q -F srcFrame
 * <engineSha> -- src/lib/parts/schema.ts` finds nothing (exit 1). Asked only for a site that sets a free frame; no engine
 * commit recorded, or an answer that is neither found nor not found, says nothing.
 */
async function engineLacksImageFrame(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  const uses = freeFrameUses(content);
  if (!uses.parts && !uses.other) return false;
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  if (!siteEngine) return false;
  const searched = await run({
    command: "git",
    args: ["grep", "-q", "-F", "srcFrame", siteEngine, "--", PARTS_SCHEMA_FILE],
    cwd: await engineGitPath(run, engineRoot()),
    purpose: "whether the site's engine knows the image frame",
  });
  return searched.exitCode === 1;
}

/** `engineLacksImageFrame`, never stopping a publish by itself: an error only leaves the check out. */
async function engineLacksImageFrameOrNone(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  try {
    return await engineLacksImageFrame(slug, content, run);
  } catch {
    return false;
  }
}

/** The file and name that tell an engine commit knows «plain»: `PLAIN_FRAME` is exported by `src/lib/image-frame.ts` (the probe marker there: do not rename it). */
const IMAGE_FRAME_FILE = "src/lib/image-frame.ts";
const PLAIN_FRAME_MARKER = "PLAIN_FRAME";

/**
 * Whether the site repository's engine commit predates «Χωρίς φόντο» (IMAGE-FRAME-DESIGN §13): `git grep -q -F PLAIN_FRAME <engineSha>
 * -- src/lib/image-frame.ts` finds nothing (exit 1). Such an engine may already know «free» (its `srcFrame` probe passes) yet refuse
 * or mis-draw «plain». Asked only for a site that sets a plain frame; no engine commit recorded, or an answer that is neither found
 * nor not found, says nothing.
 */
async function engineLacksPlainFrame(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  const uses = plainFrameUses(content);
  if (!uses.plainParts && !uses.plainTyped && !uses.plainOther) return false;
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  if (!siteEngine) return false;
  const searched = await run({
    command: "git",
    args: ["grep", "-q", "-F", PLAIN_FRAME_MARKER, siteEngine, "--", IMAGE_FRAME_FILE],
    cwd: await engineGitPath(run, engineRoot()),
    purpose: "whether the site's engine knows the plain image frame",
  });
  return searched.exitCode === 1;
}

/** `engineLacksPlainFrame`, never stopping a publish by itself: an error only leaves the check out. */
async function engineLacksPlainFrameOrNone(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  try {
    return await engineLacksPlainFrame(slug, content, run);
  } catch {
    return false;
  }
}

/** The file that draws the doctor hero: an engine commit shows the portrait's entrance exactly when it names `portraitAnimation` there. */
const DOCTOR_HERO_PRESET_FILE = "src/lib/parts/presets/doctor-hero.ts";

/**
 * Whether the site repository's engine commit predates the doctor hero's portrait entrance (RS-ANIM-08): `git grep -q -F portraitAnimation
 * <engineSha> -- src/lib/parts/presets/doctor-hero.ts` finds nothing (exit 1). Asked only for a split hero that stores one; no engine
 * commit recorded, or an answer that is neither found nor not found, says nothing.
 */
async function engineLacksPortraitAnimation(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  if (!usesPortraitAnimation(content)) return false;
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  if (!siteEngine) return false;
  const searched = await run({
    command: "git",
    args: ["grep", "-q", "-F", "portraitAnimation", siteEngine, "--", DOCTOR_HERO_PRESET_FILE],
    cwd: await engineGitPath(run, engineRoot()),
    purpose: "whether the site's engine draws the portrait's entrance",
  });
  return searched.exitCode === 1;
}

/** `engineLacksPortraitAnimation`, never stopping a publish by itself: an error only leaves the check out. */
async function engineLacksPortraitAnimationOrNone(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  try {
    return await engineLacksPortraitAnimation(slug, content, run);
  } catch {
    return false;
  }
}

/** Whether a split doctor hero (a page's section or a shared block) stores a non-empty `background` photo. */
function usesSplitBackground(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  const sections = pages.flatMap((page) => (isRecord(page) && Array.isArray(page.sections) ? page.sections : []));
  const blocks = isRecord(raw.blocks) ? Object.values(raw.blocks) : [];
  return [...sections, ...blocks].some(storesSplitBackground);
}

function storesSplitBackground(section: unknown): boolean {
  if (!isRecord(section) || section.type !== "doctor-hero" || !isRecord(section.props)) return false;
  const background = section.props.background;
  return resolveHeroLayout(section.props.layout) === "split" && typeof background === "string" && background !== "";
}

/**
 * Whether the site repository's engine commit predates the split hero's background (RS-HERO-SPLIT-BG): `git grep -q -F heroBackground
 * <engineSha> -- src/lib/parts/presets/doctor-hero.ts` finds nothing (exit 1). Asked only for a split hero that stores a background; no
 * engine commit recorded, or an answer that is neither found nor not found, says nothing.
 */
async function engineLacksSplitBackground(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  if (!usesSplitBackground(content)) return false;
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  if (!siteEngine) return false;
  const searched = await run({
    command: "git",
    args: ["grep", "-q", "-F", "heroBackground", siteEngine, "--", DOCTOR_HERO_PRESET_FILE],
    cwd: await engineGitPath(run, engineRoot()),
    purpose: "whether the site's engine draws the split hero's background",
  });
  return searched.exitCode === 1;
}

/** `engineLacksSplitBackground`, never stopping a publish by itself: an error only leaves the check out. */
async function engineLacksSplitBackgroundOrNone(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  try {
    return await engineLacksSplitBackground(slug, content, run);
  } catch {
    return false;
  }
}

/** The file that holds the animation vocabulary and schema: an engine commit understands animation keys exactly when it has it. */
const ANIMATION_SCHEMA_FILE = "src/lib/animation/schema.ts";

/**
 * Whether the site repository's engine commit predates the animation setting while the document stores animation keys (ANIMATION-DESIGN
 * 5.4): `git ls-tree --name-only <engineSha> -- src/lib/animation/schema.ts` succeeds and lists nothing (the file-presence pattern of
 * `engineFontsMissing`). Asked only for a document with animation keys; no engine commit recorded, or an answer that is an error (an
 * unknown commit), says nothing.
 */
async function engineLacksAnimation(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  if (!usesAnimationKeys(content)) return false;
  const siteEngine = readSiteDeploy(slug)?.github?.engineSha;
  if (!siteEngine) return false;
  const listed = await run({
    command: "git",
    args: ["ls-tree", "--name-only", siteEngine, "--", ANIMATION_SCHEMA_FILE],
    cwd: await engineGitPath(run, engineRoot()),
    purpose: "whether the site's engine knows the animation setting",
  });
  return listed.exitCode === 0 && listed.stdout.trim() === "";
}

/** `engineLacksAnimation`, never stopping a publish by itself: an error only leaves the check out. */
async function engineLacksAnimationOrNone(slug: string, content: unknown, run: PublishCommandRunner): Promise<boolean> {
  try {
    return await engineLacksAnimation(slug, content, run);
  } catch {
    return false;
  }
}

/**
 * The checks of WP5 for one site: blocking lines stop the publish, warning lines are shown above its plan. A test
 * publish (`options.test`) turns the client-data findings into warnings (`checks.ts`).
 */
export async function sitePrePublishChecks(
  slug: string,
  options: PrePublishCheckOptions = {},
  run: PublishCommandRunner = runCommand,
): Promise<PrePublishCheckResult> {
  // A push that brings the engine's current `main` leaves the site on it: no distance to warn about, no font missing.
  const bringsEngine = options.bringsEngine === true;
  const engineBehind = bringsEngine ? null : await engineCommitsBehind(slug, run);
  const engineMissingFonts = bringsEngine ? [] : await engineFontsMissingOrNone(slug, run);
  const siteInput = prePublishInput(slug);
  const lacksImageFrame = bringsEngine ? false : await engineLacksImageFrameOrNone(slug, siteInput.content, run);
  const lacksPlainFrame = bringsEngine ? false : await engineLacksPlainFrameOrNone(slug, siteInput.content, run);
  const lacksAnimation = bringsEngine ? false : await engineLacksAnimationOrNone(slug, siteInput.content, run);
  const lacksPortraitAnimation = bringsEngine ? false : await engineLacksPortraitAnimationOrNone(slug, siteInput.content, run);
  const lacksSplitBackground = bringsEngine ? false : await engineLacksSplitBackgroundOrNone(slug, siteInput.content, run);
  const input: PrePublishInput = { ...siteInput, engineBehind, engineMissingFonts, engineLacksImageFrame: lacksImageFrame, engineLacksPlainFrame: lacksPlainFrame, engineLacksAnimation: lacksAnimation, engineLacksPortraitAnimation: lacksPortraitAnimation, engineLacksSplitBackground: lacksSplitBackground, test: options.test === true };
  const report = runPrePublishChecks(input);
  return {
    blocking: report.blocking.map(findingLine),
    warnings: report.warnings.map(findingLine),
    fields: findingFields(report.blocking),
    warningFields: findingFields(report.warnings),
  };
}

/** A finding as a row group of «Τι λείπει πριν τη δημοσίευση»: its sentence and every field it names. */
function missingFinding(finding: CheckFinding, content: unknown): MissingFinding {
  // Each field says which page it is on, so the list groups by the real page, whatever words its label has (UXF-12).
  const fields = (finding.links ?? []).map((link): FieldLink => {
    const page = pageTitleOf(content, link.path);
    return page === undefined ? link : { ...link, page };
  });
  return { id: finding.id, message: finding.message, items: finding.items, fields };
}

/**
 * «Τι λείπει πριν τη δημοσίευση» of one site: the checks of a real publish, from the site's files alone — no key, no
 * network, no git (the engine's distance and fonts are about the next push, not about the site's content). It reads
 * and writes nothing else, so it can run after every save.
 */
export function siteMissing(slug: string): MissingReport {
  const input = prePublishInput(slug);
  const filesOnly = { ...input, engineBehind: null, engineMissingFonts: [], engineLacksImageFrame: false, engineLacksPlainFrame: false, engineLacksAnimation: false, engineLacksPortraitAnimation: false, engineLacksSplitBackground: false };
  const report = runPrePublishChecks(filesOnly);
  // The same checks as a test publish runs them: what still blocks there stops even the test publish (UXF2-B5-A).
  const testBlocking = runPrePublishChecks({ ...filesOnly, test: true }).blocking.map((finding) => missingFinding(finding, input.content));
  // The example's leftovers that can be emptied at once: only a site made from a client file has any (`presetSite`).
  const clearable = input.presetSite ? clearableParts(input.presetSite.example, input.content, input.presetSite.unfilled) : [];
  return {
    blocking: report.blocking.map((finding) => missingFinding(finding, input.content)),
    warnings: report.warnings.map((finding) => missingFinding(finding, input.content)),
    clearable,
    test: { ready: testBlocking.length === 0, blocking: testBlocking },
  };
}

/** The most «Μετάβαση» links a refused publish lists: enough for a site made from the example, still readable. */
export const MAX_FIELD_LINKS = 30;

/** The fields these findings (blocking or warning) name, each once, for the dialog's «Μετάβαση» list. */
export function findingFields(findings: readonly CheckFinding[]): FieldLink[] {
  const byLabel = new Map<string, FieldLink>();
  for (const link of findings.flatMap((finding) => finding.links ?? [])) {
    if (!byLabel.has(link.label)) byLabel.set(link.label, link);
  }
  return [...byLabel.values()].slice(0, MAX_FIELD_LINKS);
}
