import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseContent } from "@/lib/schema";
import { applyTestImages } from "./publish-checkout";
import { fillTestImages, TEST_IMAGE_ALT, TEST_IMAGE_REF, TEST_IMAGE_SOURCE, testImagesSentence } from "./test-images";

/** Test images for a test publish: one pure function, and its use on a working copy (a temp folder). */

const ENGINE_ROOT = process.cwd();

function doctorDocument(): Record<string, any> {
  return {
    vertical: "doctor",
    practice: {
      services: [
        { slug: "symvouli", name: { el: "Συμβουλή", en: "Advice" } },
        { slug: "exetasi", name: { el: "Εξέταση", en: "Exam" }, image: "content/media/exetasi.jpg" },
        { slug: "kenh", name: { el: "Κενή", en: "Empty" }, image: " " },
      ],
    },
  };
}

test("every service with no photo gets the test image and its Greek alt text; the input is unchanged", () => {
  const document = doctorDocument();
  const before = JSON.stringify(document);
  const result = fillTestImages(document);
  assert.deepEqual(result.filled, ["υπηρεσία «symvouli»", "υπηρεσία «kenh»"]);
  const services = (result.document as Record<string, any>).practice.services;
  assert.equal(services[0].image, TEST_IMAGE_REF);
  assert.deepEqual(services[0].imageAlt, { el: "Δοκιμαστική εικόνα", en: "Test image" });
  assert.equal(services[1].image, "content/media/exetasi.jpg", "a real photo stays");
  assert.equal(services[1].imageAlt, undefined);
  assert.equal(JSON.stringify(document), before, "the caller's document is never changed");
});

test("nothing missing, or no services at all: the same document comes back and nothing is listed", () => {
  const complete = { practice: { services: [{ slug: "a", image: "content/media/a.jpg" }] } };
  assert.equal(fillTestImages(complete).document, complete);
  assert.deepEqual(fillTestImages(complete).filled, []);
  for (const other of [null, "text", { vertical: "doctor" }, { practice: { services: "none" } }]) {
    assert.deepEqual(fillTestImages(other), { document: other, filled: [] });
  }
});

test("a filled document still parses, and its test image exists in the engine", () => {
  const example: unknown = JSON.parse(readFileSync(join(ENGINE_ROOT, "content", "examples", "doctor.content.json"), "utf8"));
  const filled = fillTestImages(example);
  assert.ok(filled.filled.length > 0, "the example has a service with no photo");
  assert.doesNotThrow(() => parseContent(filled.document));
  assert.ok(existsSync(join(ENGINE_ROOT, ...TEST_IMAGE_SOURCE)));
  assert.equal(TEST_IMAGE_ALT.el, "Δοκιμαστική εικόνα");
});

test("the plan's sentence counts the places", () => {
  assert.equal(testImagesSentence([]), null);
  assert.equal(testImagesSentence(["υπηρεσία «a»"]), "Δοκιμαστικές εικόνες σε 1 θέση: υπηρεσία «a».");
  assert.equal(testImagesSentence(["υπηρεσία «a»", "υπηρεσία «b»"]), "Δοκιμαστικές εικόνες σε 2 θέσεις: υπηρεσία «a», υπηρεσία «b».");
});

test("applyTestImages fills the working copy only: its document and the placeholder file; untouched when nothing is missing", (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-test-images-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, "repo");
  mkdirSync(join(repo, "content"), { recursive: true });
  const contentFile = join(repo, "content", "content.json");
  writeFileSync(contentFile, `${JSON.stringify(doctorDocument(), null, 2)}\n`);

  assert.deepEqual(applyTestImages(repo, ENGINE_ROOT), ["υπηρεσία «symvouli»", "υπηρεσία «kenh»"]);
  const written = JSON.parse(readFileSync(contentFile, "utf8"));
  assert.equal(written.practice.services[0].image, TEST_IMAGE_REF);
  assert.deepEqual(readFileSync(join(repo, TEST_IMAGE_REF)), readFileSync(join(ENGINE_ROOT, ...TEST_IMAGE_SOURCE)));

  const complete = `${JSON.stringify({ practice: { services: [{ slug: "a", image: "content/media/a.jpg" }] } }, null, 2)}\n`;
  writeFileSync(contentFile, complete);
  rmSync(join(repo, "content", "media"), { recursive: true, force: true });
  assert.deepEqual(applyTestImages(repo, ENGINE_ROOT), []);
  assert.equal(readFileSync(contentFile, "utf8"), complete);
  assert.equal(existsSync(join(repo, TEST_IMAGE_REF)), false);
});
