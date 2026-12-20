import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LibraryDialog } from "../components/library-dialog";
import type { BatchUpdatePlanEntry } from "./component-library";
import { planHeading, planLine, planVersion, updatableSlugs, updateAllLabel, updateButtonLabel } from "./library-copy";

/** «Βιβλιοθήκη…» → «Ενημέρωση όλων»: the plan's lines, heading, version and button labels (CP-PUBLISH-08, CP-PUBLISH-09). */

const entry = (slug: string, droppedCount = 0, toVersion = 2): BatchUpdatePlanEntry => ({ slug, displayName: `Ιατρείο ${slug}`, blockId: "karta", fromVersion: 1, toVersion, droppedCount });

test("library copy: an empty plan has no site, and no version", () => {
  assert.deepEqual(updatableSlugs([]), []);
  assert.equal(planVersion([]), null);
});

test("library copy: when every site is left out the heading says none is updated from here", () => {
  const plan = [entry("alpha", 2), entry("beta", 1)];
  assert.deepEqual(updatableSlugs(plan), []);
  assert.equal(planVersion(plan), null, "nothing to send: no update is requested");
  assert.equal(planHeading(plan), "Κανένας ιστότοπος δεν ενημερώνεται από εδώ:");
  assert.match(planLine(plan[0]), /Θα μείνει για τη δική του «Ενημέρωση»/);
});

test("library copy: one site gets the singular button, many sites the count", () => {
  const one = [entry("alpha")];
  assert.deepEqual(updatableSlugs(one), ["alpha"]);
  assert.equal(planHeading(one), "Θα αλλάξουν αυτοί οι ιστότοποι:");
  assert.equal(updateButtonLabel(updatableSlugs(one).length), "Ενημέρωση 1 ιστότοπου");

  const many = [entry("alpha"), entry("beta"), entry("gamma", 1), entry("alpha")];
  assert.deepEqual(updatableSlugs(many), ["alpha", "beta"], "left-out sites and repeated slugs are not counted");
  assert.equal(updateButtonLabel(updatableSlugs(many).length), "Ενημέρωση 2 ιστότοπων");
  assert.equal(planVersion([entry("alpha", 0, 3), entry("beta", 0, 3), entry("gamma", 1, 5)]), 3, "the left-out site does not set the version");
});

test("library copy: a plan line names the site, and the button says what step runs", () => {
  assert.equal(planLine(entry("alpha")), "Ιατρείο alpha: έκδοση 1 → 2.");
  assert.equal(updateAllLabel(null), "Ενημέρωση όλων");
  assert.equal(updateAllLabel("plan"), "Έλεγχος…");
  assert.equal(updateAllLabel("update"), "Ενημέρωση…");
});

test("UXF3-C14-R (C1-18): an empty (or still loading) library offers no «Αντίγραφο ασφαλείας τώρα»; the backup line stays, and a library with items offers it", () => {
  const markup = renderToStaticMarkup(createElement(LibraryDialog, { onClose: () => undefined, onChanged: () => undefined }));
  assert.match(markup, /class="cp-library-meta"/, "the backup line is drawn");
  assert.doesNotMatch(markup, /Αντίγραφο ασφαλείας τώρα/);
  // RS-UI-E12-c: the loading list is placeholder rows in its own shape, with the word for a screen reader only.
  assert.match(markup, /<p role="status" class="kit-visually-hidden">Φόρτωση…<[/]p><ul class="cp-library-list">(?:<style[^>]*>[^<]*<[/]style>)?<li class="kit-placeholder" data-shape="row" aria-hidden="true">/);
  assert.equal(markup.split('<li class="kit-placeholder" data-shape="row"').length - 1, 3);
  assert.doesNotMatch(markup, /<p class="admin-dialog-text">Φόρτωση…/);
  const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "library-dialog.tsx"), "utf8");
  assert.match(source, /\{entries && entries\.length > 0 \? \(\s*<button[^>]*onClick=\{\(\) => whenIdle\(busy, \(\) => void backupNow\(\)\)\}[^>]*>\s*\{ui\("Αντίγραφο ασφαλείας τώρα"\)\}/);
});
