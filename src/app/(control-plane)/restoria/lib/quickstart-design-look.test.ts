/**
 * RS-QS-DESIGN-LOOK: the quickstart «Επιλογές εμφάνισης» gains the doctor's photo frame (incl. «Χωρίς φόντο») and the look of the
 * sections (`photoFrame`, `sectionBackground`, `sectionFocus`, `enterExtra`). They travel like the other design choices in every
 * format and in the blank template, and an empty choice builds exactly what a file without the group builds.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aliasedChoice, parseClientPreset } from "./client-preset";
import { blankBundle, writeQuickstart } from "./quickstart-convert";
import { applyQuickstartDesign, designChoiceLists, invalidDesignChoices, readDesign } from "./quickstart-design";
import { bindBundle } from "./quickstart-bind";
import { fullFixture } from "./quickstart-fixtures";
import { OFFICE_CODECS } from "./quickstart-office";
import { readQuickstartUpload } from "./quickstart-read";
import { fullDocument } from "./quickstart-test-fixture";
import { propsOf, sectionsOfType, type Doc } from "./quickstart-smart";
import { QUICKSTART_FORMATS, type QuickstartBundle, type QuickstartFormat } from "./quickstart-types";
import type { UiLanguage } from "@/lib/ui-text";
import { parseXmlSafe } from "./quickstart-xml-safe";
import { engineRoot } from "./sites";
import { exampleSeed, presetSeed } from "./site-seeds";
import { EN } from "@/lib/ui-text/en/quickstart-formats";
import { parseContent } from "@/lib/schema";

const NEW_KEYS = ["photoFrame", "sectionBackground", "sectionFocus", "enterExtra"] as const;
const CHOSEN = { photoFrame: "plain", sectionBackground: "flow", sectionFocus: "fade", enterExtra: "500" } as const;
const SITE = { folder: "dr-test", listName: "Δοκιμή" };

const officeCodecsMissing = Object.keys(OFFICE_CODECS).length === 0;
const xmlReady = ((): boolean => {
  try {
    parseXmlSafe("<a/>", { format: "xml", deadline: Date.now() + 1000 });
    return true;
  } catch {
    return false;
  }
})();
const skipOf = (format: QuickstartFormat): string | false => {
  if (format === "xml" && !xmlReady) return "the xml codec is not ready";
  return false;
};

async function writeAndRead(bundle: QuickstartBundle, format: QuickstartFormat, labels: UiLanguage): Promise<QuickstartBundle> {
  const written = await writeQuickstart(bundle, { format, labels });
  const outcome = await readQuickstartUpload({ file: { name: written.fileName, data: Buffer.from(written.bytes).toString("base64") } }, { purpose: "convert", uiLanguage: labels });
  assert.equal(outcome.refused, false, format);
  return outcome.bundle;
}

const base = () => exampleSeed("doctor", engineRoot()).content;
const doc = (content: unknown) => content as Doc;
const portraitFrames = (content: unknown): unknown[] =>
  ["doctor-hero", "about-doctor"].flatMap((sectionType) => sectionsOfType(doc(content), sectionType).map(({ section }) => propsOf(section).portraitFrame));

describe("the choice lists are the editor's words, small", () => {
  it("photoFrame: framed, free, plain; the looks add «none»; the entrance times are a small set of the editor's steps", () => {
    const lists = designChoiceLists();
    assert.deepEqual(lists.photoFrame, ["framed", "free", "plain"]);
    assert.deepEqual(lists.sectionBackground, ["none", "alternate", "flow"]);
    assert.deepEqual(lists.sectionFocus, ["none", "fade"], "the blur is no longer offered");
    assert.deepEqual(lists.enterExtra, ["0", "150", "350", "500", "750"]);
    assert.deepEqual(invalidDesignChoices({ photoFrame: "wide", sectionFocus: "blur", enterExtra: "400" }).map(({ key }) => key), ["photoFrame", "sectionFocus", "enterExtra"]);
  });
});

describe("the four choices travel in every format", () => {
  for (const format of QUICKSTART_FORMATS) {
    it(`${format}: a round trip keeps the four choices`, { skip: skipOf(format) }, async () => {
      const original = fullFixture();
      for (const key of NEW_KEYS) assert.equal(original.document.header.design[key], CHOSEN[key], `the fixture holds ${key}`);
      for (const labels of ["el", "en"] as const) {
        const back = await writeAndRead(original, format, labels);
        for (const key of NEW_KEYS) {
          assert.equal(back.document.values.get(`design.${key}`), CHOSEN[key], `${format} ${labels}: design.${key} value`);
          assert.equal(back.document.header.design[key], CHOSEN[key], `${format} ${labels}: header ${key}`);
        }
      }
    });

    it(`${format}: a conversion keeps the group, and the blank template carries the four rows`, { skip: skipOf(format) }, async () => {
      const other = QUICKSTART_FORMATS[(QUICKSTART_FORMATS.indexOf(format) + 1) % QUICKSTART_FORMATS.length];
      if (other === "xml" && !xmlReady) return;
      const converted = await writeAndRead(await writeAndRead(fullFixture(), format, "el"), other, "el");
      for (const key of NEW_KEYS) assert.equal(converted.document.header.design[key], CHOSEN[key], `${format} -> ${other}: ${key}`);
      const blank = await writeAndRead(blankBundle("el"), format, "el");
      for (const key of NEW_KEYS) assert.ok(blank.document.values.has(`design.${key}`), `${format}: the blank template has design.${key}`);
      const without = await writeQuickstart(blankBundle("el"), { format, labels: "el", includeDesign: false });
      const withoutRead = await readQuickstartUpload({ file: { name: without.fileName, data: Buffer.from(without.bytes).toString("base64") } }, { purpose: "convert", uiLanguage: "el" });
      for (const key of NEW_KEYS) assert.ok(!withoutRead.bundle.document.values.has(`design.${key}`), `${format}: unticked, no design.${key}`);
    });
  }

  it("the office formats are registered", { skip: officeCodecsMissing ? "no office codecs" : false }, () => {
    assert.ok(OFFICE_CODECS.docx && OFFICE_CODECS.xlsx && OFFICE_CODECS.pdf);
  });
});

describe("the bind result writes the right keys, or none", () => {
  it("the four choices reach the preset's quickstart block and the checked preset", () => {
    const bundle = fullDocument();
    Object.assign(bundle.document.header.design, CHOSEN);
    const bound = bindBundle(bundle, SITE, null);
    assert.deepEqual(bound.problems.filter((problem) => problem.severity === "refusal"), []);
    const parsed = parseClientPreset(bound.preset);
    assert.ok(parsed.ok);
    if (!parsed.ok) return;
    for (const key of NEW_KEYS) assert.equal(parsed.preset.quickstart?.design?.[key], CHOSEN[key], key);
  });

  it("an unknown value is a warning, never a refusal", () => {
    const bundle = fullDocument();
    bundle.document.header.design.photoFrame = "wide";
    const problems = bindBundle(bundle, SITE, null).problems;
    const found = problems.find((problem) => problem.key === "design.photoFrame" && problem.severity === "warning");
    assert.ok(found, "a warning names the choice");
    assert.match(found.message, /δεν υπάρχει· θα μείνει η προεπιλογή/, "a Greek message that says the default stays");
    assert.ok(Object.hasOwn(EN, "Η επιλογή «{value}» δεν υπάρχει· θα μείνει η προεπιλογή."), "and has its English entry");
    assert.ok(!problems.some((problem) => problem.severity === "refusal"));
  });

  it("«plain» and «free» write portraitFrame on the home hero and the about page; «framed» and empty write none; the look keys follow the choice", () => {
    for (const frame of ["plain", "free"] as const) {
      const content = applyQuickstartDesign(base(), { photoFrame: frame });
      const frames = portraitFrames(content);
      assert.ok(frames.length >= 2, "a hero and an about section");
      assert.ok(frames.every((value) => value === frame), frame);
      assert.doesNotThrow(() => parseContent(JSON.parse(JSON.stringify(content))));
    }
    for (const design of [{}, { photoFrame: "framed" }]) {
      assert.ok(portraitFrames(applyQuickstartDesign(base(), design)).every((value) => value === undefined), JSON.stringify(design));
    }
    const looked = applyQuickstartDesign(base(), CHOSEN);
    assert.deepEqual(looked.theme.sections, { background: { pattern: "flow", colors: ["background", "tint"], edge: "soft", tint: "medium" }, focus: "fade" });
    assert.equal(looked.theme.motion?.enterExtra, 500);
    const off = applyQuickstartDesign(base(), { sectionBackground: "none", sectionFocus: "none", enterExtra: "0" });
    assert.ok(!Object.hasOwn(off.theme, "sections"), "none stores no sections");
    assert.equal(off.theme.motion?.enterExtra, undefined);
    assert.doesNotThrow(() => parseContent(JSON.parse(JSON.stringify(looked))));
  });
});

describe("FR-002: no group, or empty choices, build exactly as before", () => {
  it("empty choices equal a design with none of the four keys: alternate, background and tint (medium), soft, fade, 350 ms", () => {
    const before = applyQuickstartDesign(base(), { style: "gold" });
    assert.deepEqual(applyQuickstartDesign(base(), { style: "gold", photoFrame: "", sectionBackground: "", sectionFocus: "", enterExtra: "" }), before);
    assert.deepEqual(before.theme.sections, { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "medium" }, focus: "fade" });
    assert.equal(before.theme.motion?.enterExtra, 350);
    assert.deepEqual(applyQuickstartDesign(base(), {}), applyQuickstartDesign(base(), { sectionBackground: "alternate", sectionFocus: "fade", enterExtra: "350" }));
  });

  it("an old «fadeBlur» is accepted and stored as «fade»", () => {
    assert.deepEqual(invalidDesignChoices({ sectionFocus: "fadeBlur" }), []);
    assert.equal(applyQuickstartDesign(base(), { sectionFocus: "fadeBlur" }).theme.sections?.focus, "fade");
  });

  it("an alias belongs to its own key and never matches an inherited property", () => {
    assert.equal(aliasedChoice("sectionFocus", "constructor"), "constructor");
    assert.equal(aliasedChoice("photoFrame", "fadeBlur"), "fadeBlur");
    assert.equal(aliasedChoice("sectionFocus", "fadeBlur"), "fade");
    assert.deepEqual(invalidDesignChoices({ sectionFocus: "constructor" }).map(({ key }) => key), ["sectionFocus"]);
    assert.deepEqual(invalidDesignChoices({ photoFrame: "fadeBlur" }).map(({ key }) => key), ["photoFrame"], "fadeBlur is an alias of sectionFocus only");
    assert.equal(applyQuickstartDesign(base(), { sectionFocus: "constructor" }).theme.sections?.focus, "fade", "the default stays");
  });
});

describe("a real file is read through the reader", () => {
  const readCreate = async (format: QuickstartFormat, design: Readonly<Record<string, string>>) => {
    const bundle = fullFixture();
    for (const [key, value] of Object.entries(design)) {
      bundle.document.values.set(`design.${key}`, value);
      (bundle.document.header.design as Record<string, string>)[key] = value;
    }
    const written = await writeQuickstart(bundle, { format, labels: "el" });
    return readQuickstartUpload({ file: { name: written.fileName, data: Buffer.from(written.bytes).toString("base64") } }, { purpose: "create", uiLanguage: "el" });
  };
  const designProblemsOf = (outcome: Awaited<ReturnType<typeof readCreate>>, key: string) =>
    (outcome.problems ?? []).filter((problem) => problem.key === `design.${key}`);

  for (const format of ["json", "xlsx"] as const) {
    it(`${format}: «fadeBlur» is read as «fade», with no problem`, async () => {
      const outcome = await readCreate(format, { sectionFocus: "fadeBlur" });
      assert.equal(outcome.refused, false);
      assert.equal(outcome.bundle?.document.values.get("design.sectionFocus"), "fade");
      assert.equal(outcome.bundle?.document.header.design.sectionFocus, "fade");
      assert.deepEqual(designProblemsOf(outcome, "sectionFocus"), []);
    });

    it(`${format}: an unknown photo frame is a warning that says the default stays, never a refusal`, async () => {
      const outcome = await readCreate(format, { photoFrame: "wide" });
      assert.equal(outcome.refused, false);
      const found = designProblemsOf(outcome, "photoFrame");
      assert.equal(found.length, 1);
      assert.equal(found[0].severity, "warning");
      assert.match(found[0].message, /δεν υπάρχει· θα μείνει η προεπιλογή/);
      assert.equal(outcome.bundle?.document.values.has("design.photoFrame") && outcome.bundle.document.values.get("design.photoFrame") !== "", false, "the unknown value is not kept");
    });
  }

  it("the default-stays wording has its English entry", () => {
    assert.ok(Object.hasOwn(EN, "Η επιλογή «{value}» δεν υπάρχει· θα μείνει η προεπιλογή."));
  });

  it("readDesign exports the first free or plain portrait frame of the hero and the about page", () => {
    const content = applyQuickstartDesign(base(), { photoFrame: "plain" });
    const [hero] = sectionsOfType(doc(content), "doctor-hero");
    hero.section.props = { ...propsOf(hero.section) };
    delete propsOf(hero.section).portraitFrame;
    assert.deepEqual(portraitFrames(content).slice(0, 1), [undefined], "the hero is framed");
    assert.equal(readDesign(content).photoFrame, "plain");
    assert.equal(readDesign(applyQuickstartDesign(base(), {})).photoFrame, "framed");
  });
});

describe("FR-002: the seed writes no frame", () => {
  it("a file without the group builds a site with no frame key: the seed never writes one", () => {
    const bound = bindBundle(fullDocument(), SITE, null);
    const parsed = parseClientPreset(bound.preset);
    assert.ok(parsed.ok);
    if (!parsed.ok) return;
    assert.equal(parsed.preset.quickstart?.design, undefined);
    const seeded = presetSeed(parsed.preset, process.cwd()).content;
    assert.ok(portraitFrames(seeded).every((value) => value === undefined), "the seed writes no portraitFrame");
    assert.ok(portraitFrames(applyQuickstartDesign(seeded, {})).every((value) => value === undefined));
  });
});
