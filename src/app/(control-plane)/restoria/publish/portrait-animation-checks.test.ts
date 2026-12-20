import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { updateSiteDeploy } from "../lib/sites";
import { CHECK_IDS, CHECK_SEVERITY, runPrePublishChecks, type PrePublishInput } from "./checks";
import { operationsWorkspace, provisionedSite, SLUG } from "./operations-fixture";
import type { PublishCommandRunner } from "./run-command";
import { prePublishInput, sitePrePublishChecks } from "./site-checks";

/*
 * The publish warning of the doctor hero's portrait entrance (RS-ANIM-08): an engine whose `doctor-hero.ts` preset never names
 * `portraitAnimation` ignores the key and the portrait just appears, so the publish says so and goes ahead.
 */

const SITE_ENGINE = "d".repeat(40);
const ENTRANCE = { enter: { effect: "fade", trigger: "scroll" } };

type Section = Record<string, unknown>;

/** The provisioned site with `section` added to its home page (the document as stored, so the checks see it raw). */
function withSection(workspace: ReturnType<typeof operationsWorkspace>, section: Section, recordsEngine = true): void {
  provisionedSite(workspace);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.pages[0].sections.push(section);
  writeFileSync(file, JSON.stringify(document));
  if (recordsEngine) updateSiteDeploy(SLUG, { github: { engineSha: SITE_ENGINE } });
}

/** `git grep -q -F portraitAnimation <sha> -- src/lib/parts/presets/doctor-hero.ts` answers `grepExit`; every other command answers «not behind». */
function engine(grepExit: number, asked: string[][] = []): PublishCommandRunner {
  return async (command) => {
    asked.push([...command.args]);
    if (command.args[0] === "grep") return { stdout: "", stderr: "", exitCode: grepExit, timedOut: false };
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
}

const hero = (props: Record<string, unknown>): Section => ({ type: "doctor-hero", props: { layout: "split", ...props } });
const notDrawn = (lines: readonly string[]) => lines.filter((line) => line.includes("δεν την εμφανίζει"));

test("the id exists and is a warning", () => {
  assert.ok(CHECK_IDS.includes("portrait_animation_not_drawn"));
  assert.equal(CHECK_SEVERITY.portrait_animation_not_drawn, "warning");
});

test("a split hero with a portrait entrance warns on an engine that does not name it, never blocks, and is silent on a current one", async (t) => {
  withSection(operationsWorkspace(t), hero({ portraitAnimation: ENTRANCE }));
  const asked: string[][] = [];
  const older = await sitePrePublishChecks(SLUG, {}, engine(1, asked));
  assert.equal(notDrawn(older.warnings).length, 1, older.warnings.join("\n"));
  assert.deepEqual(notDrawn(older.blocking), []);
  assert.ok(asked.some((args) => args.join(" ") === `grep -q -F portraitAnimation ${SITE_ENGINE} -- src/lib/parts/presets/doctor-hero.ts`), "the probe is on the hero preset");
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(0))).warnings), []);
});

test("no entrance, another layout or an entrance the site does not draw: nothing is asked", async (t) => {
  for (const section of [hero({}), hero({ layout: "centered", portraitAnimation: ENTRANCE }), hero({ portraitAnimation: { hover: { effect: "lift" } } }), hero({ portraitAnimation: { reducedMotion: "fade" } })]) {
    withSection(operationsWorkspace(t), section);
    const asked: string[][] = [];
    assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(1, asked))).warnings), [], JSON.stringify(section));
    assert.ok(!asked.some((args) => args[0] === "grep"), "no probe");
  }
});

test("nothing is said when the publish brings its own engine, the answer is neither found nor not found, or git fails", async (t) => {
  withSection(operationsWorkspace(t), hero({ portraitAnimation: ENTRANCE }));
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, { bringsEngine: true }, engine(1))).warnings), []);
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(128))).warnings), []);
  const throwing: PublishCommandRunner = async (command) => {
    if (command.args[0] === "grep") throw new Error("git is gone");
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, throwing)).warnings), []);
});

test("without a recorded engine commit nothing is asked", async (t) => {
  withSection(operationsWorkspace(t), hero({ portraitAnimation: ENTRANCE }), false);
  const asked: string[][] = [];
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(1, asked))).warnings), []);
  assert.ok(!asked.some((args) => args[0] === "grep"));
});

test("the pure check reads the flag only: no flag, no finding", (t) => {
  withSection(operationsWorkspace(t), hero({ portraitAnimation: ENTRANCE }));
  const input = prePublishInput(SLUG);
  const ids = (extra: Partial<PrePublishInput>) => runPrePublishChecks({ ...input, ...extra }).warnings.map((finding) => finding.id).filter((id) => id === "portrait_animation_not_drawn");
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ engineLacksPortraitAnimation: false }), []);
  assert.deepEqual(ids({ engineLacksPortraitAnimation: true }), ["portrait_animation_not_drawn"]);
});
