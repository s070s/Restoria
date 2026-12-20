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
 * The two publish checks of the image frame (IMAGE-FRAME-DESIGN §3.5, §7 rule 16): a parts image set to «Ελεύθερη»
 * (`srcFrame`) is refused for an engine that predates it, because the engine's strict parts schema would fail the
 * build; every other free frame is only drawn framed there, which is a warning.
 */

const SITE_ENGINE = "c".repeat(40);

const partsSection = (srcFrame: string) => ({
  type: "parts",
  props: { partsVersion: 1, root: { id: "root", kind: "box", children: [{ id: "pic", kind: "image", props: { src: "content/media/pic.png", decorative: true, srcFrame } }] } },
});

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

/** `git grep -q -F srcFrame <sha> -- src/lib/parts/schema.ts` answers `grepExit`; every other command answers «not behind». */
function engine(grepExit: number, asked: string[][] = []): PublishCommandRunner {
  return async (command) => {
    asked.push([...command.args]);
    if (command.args[0] === "grep") return { stdout: "", stderr: "", exitCode: grepExit, timedOut: false };
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
}

const refusal = (lines: readonly string[]) => lines.filter((line) => line.includes("η κατασκευή θα αποτύχει"));
const notDrawn = (lines: readonly string[]) => lines.filter((line) => line.includes("τις δείχνει με πλαίσιο"));

test("both ids exist: the parts image blocks, every other free frame warns", () => {
  assert.ok(CHECK_IDS.includes("image_frame_engine_too_old") && CHECK_IDS.includes("image_frame_not_drawn"));
  assert.equal(CHECK_SEVERITY.image_frame_engine_too_old, "blocking");
  assert.equal(CHECK_SEVERITY.image_frame_not_drawn, "warning");
});

test("a free parts image is refused on an engine whose parts schema lacks srcFrame, and publishes on a current one", async (t) => {
  withSection(operationsWorkspace(t), partsSection("free"));
  const asked: string[][] = [];
  const older = await sitePrePublishChecks(SLUG, {}, engine(1, asked));
  assert.equal(refusal(older.blocking).length, 1, older.blocking.join("\n"));
  assert.deepEqual(notDrawn(older.warnings), [], "the parts image is refused, not warned about");
  assert.ok(asked.some((args) => args.join(" ") === `grep -q -F srcFrame ${SITE_ENGINE} -- src/lib/parts/schema.ts`), "the probe is on the strict parts schema");

  const current = await sitePrePublishChecks(SLUG, {}, engine(0));
  assert.deepEqual(refusal(current.blocking), [], "an engine that knows srcFrame builds it");
  assert.deepEqual(notDrawn(current.warnings), []);
});

test("a commit that has image-frame.ts but no srcFrame in its parts schema still blocks", async (t) => {
  withSection(operationsWorkspace(t), partsSection("free"));
  const asked: string[][] = [];
  // Only the parts schema decides: a tree listing that holds image-frame.ts (an earlier build of this feature) changes nothing.
  const runner: PublishCommandRunner = async (command) => {
    asked.push([...command.args]);
    if (command.args[0] === "ls-tree") return { stdout: "src/lib/image-frame.ts\n", stderr: "", exitCode: 0, timedOut: false };
    return engine(1)(command);
  };
  assert.equal(refusal((await sitePrePublishChecks(SLUG, {}, runner)).blocking).length, 1);
  assert.ok(!asked.some((args) => args.join(" ").includes("image-frame.ts")), "no probe is made on image-frame.ts");
});

test("every other free frame only warns on an older engine, and says nothing on a current one", async (t) => {
  withSection(operationsWorkspace(t), { type: "doctor-hero", props: { layout: "split", portraitFrame: "free" } });
  const older = await sitePrePublishChecks(SLUG, {}, engine(1));
  assert.equal(notDrawn(older.warnings).length, 1, older.warnings.join("\n"));
  assert.deepEqual(refusal(older.blocking), [], "never a refusal");
  const current = await sitePrePublishChecks(SLUG, {}, engine(0));
  assert.deepEqual(notDrawn(current.warnings), []);
});

test("«Χωρίς φόντο» (\"plain\") is treated like «free» for an older engine: a parts image blocks, every other key warns", async (t) => {
  withSection(operationsWorkspace(t), partsSection("plain"));
  const blocked = await sitePrePublishChecks(SLUG, {}, engine(1));
  assert.equal(refusal(blocked.blocking).length, 1, blocked.blocking.join("\n"));
  assert.deepEqual(notDrawn(blocked.warnings), []);
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, {}, engine(0))).blocking), [], "a current engine builds it");

  withSection(operationsWorkspace(t), { type: "doctor-hero", props: { layout: "split", portraitFrame: "plain" } });
  const older = await sitePrePublishChecks(SLUG, {}, engine(1));
  assert.equal(notDrawn(older.warnings).length, 1, older.warnings.join("\n"));
  assert.deepEqual(refusal(older.blocking), []);
  assert.deepEqual(notDrawn((await sitePrePublishChecks(SLUG, {}, engine(0))).warnings), []);
});

/** An engine that answers the two probes apart: `srcFrame` (the parts schema) and `PLAIN_FRAME` (image-frame.ts). */
function twoProbes(knowsFree: boolean, knowsPlain: boolean, asked: string[][] = []): PublishCommandRunner {
  return async (command) => {
    asked.push([...command.args]);
    if (command.args[0] === "grep") {
      const found = command.args.includes("srcFrame") ? knowsFree : command.args.includes("PLAIN_FRAME") ? knowsPlain : true;
      return { stdout: "", stderr: "", exitCode: found ? 0 : 1, timedOut: false };
    }
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
}

/** The provisioned site with a typed service row that sets `key` (`imageFrame` or `iconFrame`) to «plain». */
function withPlainService(workspace: ReturnType<typeof operationsWorkspace>, key: string): void {
  withSection(workspace, { type: "doctor-hero", props: { layout: "split" } });
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.practice = { ...document.practice, services: [{ slug: "a", name: { el: "Υπηρεσία", en: "Service" }, description: { el: "Περιγραφή", en: "Description" }, [key]: "plain" }] };
  writeFileSync(file, JSON.stringify(document));
}

test("an engine that knows «free» but not «plain»: plain blocks in a parts image and in the typed service keys, warns elsewhere, and free is untouched", async (t) => {
  const cases: [string, (workspace: ReturnType<typeof operationsWorkspace>) => void, "block" | "warn"][] = [
    ["parts srcFrame", (workspace) => withSection(workspace, partsSection("plain")), "block"],
    ["service imageFrame", (workspace) => withPlainService(workspace, "imageFrame"), "block"],
    ["service iconFrame", (workspace) => withPlainService(workspace, "iconFrame"), "block"],
    ["hero portraitFrame", (workspace) => withSection(workspace, { type: "doctor-hero", props: { layout: "split", portraitFrame: "plain" } }), "warn"],
  ];
  for (const [name, setup, outcome] of cases) {
    setup(operationsWorkspace(t));
    const asked: string[][] = [];
    const lacking = await sitePrePublishChecks(SLUG, {}, twoProbes(true, false, asked));
    assert.equal(refusal(lacking.blocking).length, outcome === "block" ? 1 : 0, `${name}: ${lacking.blocking.join("\n")}`);
    assert.equal(notDrawn(lacking.warnings).length, outcome === "warn" ? 1 : 0, `${name}: ${lacking.warnings.join("\n")}`);
    assert.ok(asked.some((args) => args.join(" ") === `grep -q -F PLAIN_FRAME ${SITE_ENGINE} -- src/lib/image-frame.ts`), `${name}: the plain probe is on image-frame.ts`);

    const current = await sitePrePublishChecks(SLUG, {}, twoProbes(true, true));
    assert.deepEqual([...refusal(current.blocking), ...notDrawn(current.warnings)], [], `${name}: an engine with both builds it`);
  }

  for (const free of [partsSection("free"), { type: "doctor-hero", props: { layout: "split", portraitFrame: "free" } }]) {
    withSection(operationsWorkspace(t), free);
    const asked: string[][] = [];
    const report = await sitePrePublishChecks(SLUG, {}, twoProbes(true, false, asked));
    assert.deepEqual([...refusal(report.blocking), ...notDrawn(report.warnings)], [], "free on an engine that knows free");
    assert.ok(!asked.some((args) => args.includes("PLAIN_FRAME")), "a site without plain never asks the plain probe");
  }
});

test("an engine that knows neither: the existing behaviour (a plain parts image blocks, another plain key warns)", async (t) => {
  withSection(operationsWorkspace(t), partsSection("plain"));
  assert.equal(refusal((await sitePrePublishChecks(SLUG, {}, twoProbes(false, false))).blocking).length, 1);
  withSection(operationsWorkspace(t), { type: "doctor-hero", props: { layout: "split", portraitFrame: "plain" } });
  const report = await sitePrePublishChecks(SLUG, {}, twoProbes(false, false));
  assert.equal(notDrawn(report.warnings).length, 1);
  assert.deepEqual(refusal(report.blocking), []);
});

test("the plain probe errors or the engine is brought: nothing is said", async (t) => {
  withSection(operationsWorkspace(t), partsSection("plain"));
  const plainThrows: PublishCommandRunner = async (command) => {
    if (command.args.includes("PLAIN_FRAME")) throw new Error("git is gone");
    return twoProbes(true, true)(command);
  };
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, {}, plainThrows)).blocking), []);
  const plainUnknown: PublishCommandRunner = async (command) =>
    command.args.includes("PLAIN_FRAME") ? { stdout: "", stderr: "", exitCode: 128, timedOut: false } : twoProbes(true, true)(command);
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, {}, plainUnknown)).blocking), []);
  const asked: string[][] = [];
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, { bringsEngine: true }, twoProbes(true, false, asked))).blocking), []);
  assert.ok(!asked.some((args) => args[0] === "grep"));
});

test("a freeform picture's srcFrame is not a parts image: an older engine ignores it, so it only warns", async (t) => {
  withSection(operationsWorkspace(t), { type: "freeform", props: { elements: [{ id: "e", type: "image", props: { src: "content/media/pic.png", srcFrame: "free" } }] } });
  const older = await sitePrePublishChecks(SLUG, {}, engine(1));
  assert.deepEqual(refusal(older.blocking), []);
  assert.equal(notDrawn(older.warnings).length, 1);
});

test("neither check fires without a free key, and without one no engine is asked", async (t) => {
  withSection(operationsWorkspace(t), { type: "doctor-hero", props: { layout: "split", portraitFrame: "framed" } });
  const asked: string[][] = [];
  const report = await sitePrePublishChecks(SLUG, {}, engine(1, asked));
  assert.deepEqual(refusal(report.blocking), []);
  assert.deepEqual(notDrawn(report.warnings), []);
  assert.ok(!asked.some((args) => args[0] === "grep"), "no probe for a site that sets no free frame");
});

test("a parts image with srcFrame «framed» is refused too (an older strict schema rejects the key), and does not warn", async (t) => {
  withSection(operationsWorkspace(t), partsSection("framed"));
  const older = await sitePrePublishChecks(SLUG, {}, engine(1));
  assert.equal(refusal(older.blocking).length, 1, older.blocking.join("\n"));
  assert.deepEqual(notDrawn(older.warnings), [], "«framed» is never drawn wrongly: no not-drawn warning");
  const current = await sitePrePublishChecks(SLUG, {}, engine(0));
  assert.deepEqual(refusal(current.blocking), []);
});

test("neither check fires when the publish brings its own engine, or when the engine cannot be read", async (t) => {
  withSection(operationsWorkspace(t), partsSection("free"));
  const asked: string[][] = [];
  const brought = await sitePrePublishChecks(SLUG, { bringsEngine: true }, engine(1, asked));
  assert.deepEqual(refusal(brought.blocking), []);
  assert.ok(!asked.some((args) => args[0] === "grep"), "the pushed engine is current: nothing is asked");

  // An answer that is neither «found» nor «not found» (an unknown commit) says nothing; a thrown error never blocks either.
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, {}, engine(128))).blocking), []);
  const throwing: PublishCommandRunner = async (command) => {
    if (command.args[0] === "grep") throw new Error("git is gone");
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, {}, throwing)).blocking), []);
});

test("a site with no engine commit recorded is never asked", async (t) => {
  withSection(operationsWorkspace(t), partsSection("free"), false);
  const asked: string[][] = [];
  assert.deepEqual(refusal((await sitePrePublishChecks(SLUG, {}, engine(1, asked))).blocking), []);
  assert.ok(!asked.some((args) => args[0] === "grep"));
});

test("the pure check reads the flag only: no flag, no finding", (t) => {
  withSection(operationsWorkspace(t), partsSection("free"));
  const input = prePublishInput(SLUG);
  const ids = (extra: Partial<PrePublishInput>) => {
    const report = runPrePublishChecks({ ...input, ...extra });
    return [...report.blocking, ...report.warnings].map((finding) => finding.id).filter((id) => id.startsWith("image_frame"));
  };
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ engineLacksImageFrame: false }), []);
  assert.deepEqual(ids({ engineLacksImageFrame: true }), ["image_frame_engine_too_old"]);
  assert.deepEqual(ids({ engineLacksPlainFrame: true }), [], "a free parts image is not a plain use");
});

// ---------------------------------------------------------------------------------------------------------
// The site-wide zoom of the image on a free image (IMAGE-FRAME-DESIGN §8)

/** A theme whose site kind `kind` sets this hover. */
const themeWithHover = (kind: string, hover: Record<string, unknown>) => ({ motion: { components: { [kind]: { hover } } } });
const zoomWarning = (line: string) => line.includes("η μεγέθυνση ξεχειλίζει");
const FREE_PORTRAIT = { type: "doctor-hero", props: { layout: "split", portraitFrame: "free" } };

/** The provisioned site with `theme` merged into its stored theme and `section` on its home page. */
function withZoom(workspace: ReturnType<typeof operationsWorkspace>, theme: Record<string, unknown>, section: Section): void {
  withSection(workspace, section, false);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.theme = { ...document.theme, ...theme };
  writeFileSync(file, JSON.stringify(document));
}

test("animation_free_image_zoom is a warning, and fires once for an image or card zoom of the image with a free photo", async (t) => {
  assert.equal(CHECK_SEVERITY.animation_free_image_zoom, "warning");
  assert.ok(CHECK_IDS.includes("animation_free_image_zoom"));
  // The image kind is the picture itself and takes no target; a card moves the picture inside it.
  const hovers: [string, Record<string, unknown>][] = [["image", { effect: "scaleUp" }], ["card", { effect: "scaleUp", target: "image" }]];
  for (const [kind, hover] of hovers) {
    withZoom(operationsWorkspace(t), themeWithHover(kind, hover), FREE_PORTRAIT);
    const report = await sitePrePublishChecks(SLUG, {}, engine(0));
    assert.equal(report.warnings.filter(zoomWarning).length, 1, `${kind}: ${report.warnings.join("\n")}`);
    assert.deepEqual(report.blocking.filter(zoomWarning), [], `${kind}: never blocks`);
  }
});

test("animation_free_image_zoom says nothing without a free photo, without the zoom of the image, or for another kind", async (t) => {
  const framed = { type: "doctor-hero", props: { layout: "split", portraitFrame: "framed" } };
  const cases: [string, Record<string, unknown>, Section][] = [
    ["no free key", themeWithHover("image", { effect: "scaleUp" }), framed],
    ["«Χωρίς φόντο» keeps the frame that clips the zoom", themeWithHover("image", { effect: "scaleUp" }), { type: "doctor-hero", props: { layout: "split", portraitFrame: "plain" } }],
    ["a parts image with srcFrame «framed»", themeWithHover("image", { effect: "scaleUp" }), partsSection("framed")],
    ["a card zoom of itself", themeWithHover("card", { effect: "scaleUp", target: "self" }), FREE_PORTRAIT],
    ["a card zoom of its icon", themeWithHover("card", { effect: "scaleUp", target: "icon" }), FREE_PORTRAIT],
    ["another effect", themeWithHover("image", { effect: "lift" }), FREE_PORTRAIT],
    ["a button kind", themeWithHover("button", { effect: "scaleUp" }), FREE_PORTRAIT],
    ["no motion at all", {}, FREE_PORTRAIT],
  ];
  for (const [name, theme, section] of cases) {
    withZoom(operationsWorkspace(t), theme, section);
    const report = await sitePrePublishChecks(SLUG, {}, engine(0));
    assert.deepEqual([...report.blocking, ...report.warnings].filter(zoomWarning), [], name);
  }
});
