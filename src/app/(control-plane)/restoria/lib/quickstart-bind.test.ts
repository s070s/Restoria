import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClientPreset } from "./client-preset";
import { bindBundle, rangesOf, specialtyChoice, specialtyOf, wantsEnglish } from "./quickstart-bind";
import { fullDocument, makeDocument, minimalDocument } from "./quickstart-test-fixture";
import { freeFrameUses } from "@/lib/image-frame";
import { presetSeed, SITE_VERTICALS, seedSite } from "./site-seeds";

/** The binding of a document to a client preset and the writer's small rules. */

const SITE = { folder: "dr-test", listName: "Δοκιμή" };

test("the full document binds to a preset the existing reader accepts, with the quickstart block and no staging path in the kept file", () => {
  const bound = bindBundle(fullDocument(), SITE, "C:/staging/photos");
  assert.deepEqual(bound.problems.filter((problem) => problem.severity === "refusal"), []);
  const parsed = parseClientPreset(bound.preset);
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.equal(parsed.preset.quickstart?.seed, 1234);
  assert.equal(parsed.preset.quickstart?.formsEmail, "forms@dermatologia-test.gr");
  assert.equal(parsed.preset.photosFolder, "C:/staging/photos");
  assert.equal("photosFolder" in bound.keptFile, false);
  assert.equal(parsed.preset.doctor.specialty?.el, "Δερματολόγος");
  assert.equal(parsed.preset.services?.length, 2);
  assert.equal(parsed.preset.hours?.wednesday.length, 0, "a closed day has no ranges");
  assert.deepEqual(bound.stagedPhotos.map((photo) => photo.name).sort(), ["gallery-1.png", "hero.jpg", "logo.png", "mole.png", "portrait.jpg"]);
});

test("the minimal document binds, with a random seed that the kept file holds", () => {
  const bound = bindBundle(minimalDocument(), SITE, null);
  assert.deepEqual(bound.problems, []);
  const seed = (bound.keptFile.quickstart as { seed: number }).seed;
  assert.ok(Number.isInteger(seed) && seed >= 1 && seed <= 9999);
});

test("an invalid design choice and a portrait-drawing layout without a portrait are warnings, not refusals", () => {
  const bundle = minimalDocument();
  bundle.document.header.design.style = "no-such-kit";
  bundle.document.header.design.home = "split";
  const codes = bindBundle(bundle, SITE, null).problems.map((problem) => `${problem.severity}:${problem.code}`);
  assert.deepEqual(codes.sort(), ["warning:design_conflict", "warning:invalid_choice"]);
});

test("a file that names a removed kit gets a clear warning for the style, not a refusal or a crash", () => {
  for (const removed of ["lavender", "coral", "terracotta"]) {
    const bundle = minimalDocument();
    bundle.document.header.design.style = removed;
    const problems = bindBundle(bundle, SITE, null).problems;
    assert.equal(problems.length, 1, removed);
    assert.equal(problems[0].severity, "warning");
    assert.equal(problems[0].code, "invalid_choice");
    assert.equal(problems[0].key, "design.style");
    assert.equal(problems[0].message, `Η επιλογή «${removed}» δεν υπάρχει· θα επιλεγεί τυχαία.`);
  }
});

test("a value the preset reader refuses comes back as a refusal naming the field", () => {
  const bundle = minimalDocument();
  bundle.document.values.set("contact.email", "not an email");
  const refusal = bindBundle(bundle, SITE, null).problems.find((problem) => problem.severity === "refusal");
  assert.equal(refusal?.code, "invalid_value");
  assert.match(refusal?.key ?? "", /email/);
});

test("a text longer than the preset allows is not put in the preset (the writer adds it in full)", () => {
  const bundle = minimalDocument();
  bundle.document.values.set("doctor.bio", "α".repeat(5000));
  const bound = bindBundle(bundle, SITE, null);
  assert.deepEqual(bound.problems, []);
  assert.equal((bound.preset.doctor as Record<string, unknown>).bio, undefined);
});

test("specialty words, hours and languages read the way the files write them", () => {
  assert.equal(specialtyChoice("δερματολογος")?.id, "Dermatology");
  assert.equal(specialtyChoice("Dermatologist")?.id, "Dermatology");
  assert.equal(specialtyOf(makeDocument({ "doctor.name": "Δρ. Έλενα Κ.", "doctor.specialty": "other", "doctor.specialtyOther": ["Ειδικότητα", "Special"] })).specialty?.en, "Special");
  assert.deepEqual(rangesOf("9:00-14:00, 17.00 – 20:00"), [{ open: "09:00", close: "14:00" }, { open: "17:00", close: "20:00" }]);
  assert.deepEqual(rangesOf("closed"), []);
  assert.equal(wantsEnglish(makeDocument({ "doctor.name": "Δρ. Ά" })), false);
  assert.equal(wantsEnglish(makeDocument({ "doctor.name": ["Δρ. Ά", "Dr. A"] })), true);
  assert.equal(wantsEnglish(makeDocument({ "doctor.name": ["Δρ. Ά", "Dr. A"], "site.languages": "el" })), false);
});

/** Every object key of a document that names a frame (`portraitFrame`, `imageFrame`, …). */
function frameKeysIn(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(frameKeysIn);
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => (key.endsWith("Frame") ? [key] : []).concat(frameKeysIn(value)));
}

test("a quickstart site stores no image frame, and neither does a starter or a blank site", () => {
  const bound = bindBundle(fullDocument(), SITE, null);
  const parsed = parseClientPreset(bound.preset);
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const sites: unknown[] = [presetSeed(parsed.preset, process.cwd()).content];
  for (const vertical of SITE_VERTICALS) {
    sites.push(seedSite("starter", vertical, "Δοκιμή", process.cwd()).content, seedSite("blank", vertical, "Δοκιμή", process.cwd()).content);
  }
  for (const site of sites) {
    assert.deepEqual(frameKeysIn(site), [], "no frame key at all");
    assert.deepEqual(freeFrameUses(site), { parts: false, other: false, free: false });
  }
});
