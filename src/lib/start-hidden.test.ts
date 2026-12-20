import assert from "node:assert/strict";
import { test } from "node:test";
import { startHidden } from "@/lib/start-hidden";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";
import { DOCTOR_EXAMPLE, loadContent, sourceText } from "@/lib/test-fixtures/spec-harness";

/** Plan 40 A21: a new site starts hidden from search engines, written out in its document. */

test("a document comes back with identity.noindex true, whatever it said, and nothing else changed", () => {
  for (const before of [false, true, undefined, "no", null]) {
    const document = { vertical: "doctor", identity: { name: { el: "Α", en: "A" }, ...(before === undefined ? {} : { noindex: before }) }, pages: [{ slug: "home" }] };
    const hidden = startHidden(document);
    assert.equal(hidden.identity.noindex, true, `from ${JSON.stringify(before)}`);
    assert.deepEqual({ ...hidden, identity: { ...hidden.identity, noindex: undefined } }, { ...document, identity: { ...document.identity, noindex: undefined } });
    assert.notEqual(hidden, document, "a copy: the document the caller holds is not touched");
  }
  const launched = { identity: { noindex: false } };
  startHidden(launched);
  assert.equal(launched.identity.noindex, false);
});

test("a parsed document stays a valid document", () => {
  const example = loadContent(DOCTOR_EXAMPLE);
  const launched = { ...example, identity: { ...example.identity, noindex: false } };
  const hidden = startHidden(launched);
  assert.equal(hidden.identity.noindex, true);
  assert.equal(hidden.identity.name, example.identity.name);
  assert.equal(hidden.pages, example.pages);
});

test("anything that is no document is returned as it is", () => {
  for (const value of [null, undefined, "text", 7, [], [{ identity: {} }], {}, { identity: null }, { identity: "x" }, { identity: [] }]) {
    assert.strictEqual(startHidden(value), value);
  }
});

// The local editor's control plane is not in a site repository (plan 45, E7).
const CONTROL_PLANE_SKIP = skipInSiteRepository("src/app/(control-plane) is the Owner's and not shipped (RESTORIA_ONLY_PATHS)");

test("a copy saved from another tab is hidden too: «Αποθήκευση ως αντίγραφο…» writes the tab's work through startHidden", { skip: CONTROL_PLANE_SKIP }, () => {
  const editor = sourceText("src/app/(control-plane)/restoria/sites/[slug]/site-editor.tsx");
  assert.match(editor, /saveCopyDocument\(siteEditorPath\(site\.slug\), site, startHidden\(doc\)\)/);
  assert.match(editor, /import \{ startHidden \} from "@\/lib\/start-hidden";/);
});
