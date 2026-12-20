import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { invalidFieldPlace } from "@/app/admin/invalid-field";
import { WEEKDAY_LABELS_EL } from "@/lib/hours-edit";
import { sectionName } from "@/lib/editor-crumbs";
import { outlineLabel } from "@/app/admin/outline";
import {
  clearRecoveryCopy,
  offersRecovery,
  readRecoveryCopy,
  recoveryKey,
  writeRecoveryCopy,
  type RecoveryStorage,
} from "@/lib/recovery-copy";
import { pageLabel } from "@/lib/page-labels";
import { parseContent } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * A save the server refuses (audit 37, B-3): the save line names the field's place in the editor and goes there;
 * and the unsaved document is kept in this browser until a save goes through, offered back on the next open.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));

class MemoryStorage implements RecoveryStorage {
  readonly items = new Map<string, string>();
  refuse = false;
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.refuse) throw new DOMException("full", "QuotaExceededError");
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

test("a refused section field is placed in its section and page, with the field to focus", () => {
  const home = DOCTOR.pages.findIndex((page) => page.slug === "home");
  const entry = DOCTOR.pages[home].sections[1];
  const place = invalidFieldPlace(DOCTOR, ["pages", home, "sections", 1, "props", "title", "el"], "el");
  assert.ok(place);
  assert.deepEqual(place.target, { kind: "section", slug: "home", key: sectionKey(entry), field: "title" });
  const name = sectionName(1, outlineLabel(entry, "el", DOCTOR.blocks));
  assert.equal(place.where, `στην ενότητα «${name}» της σελίδας «${pageLabel(DOCTOR.pages[home])}»`);
});

test("a refused page, site, theme, form or block field is placed in the part of the editor that edits it", () => {
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["pages", 0, "seo", "title"], "el")?.target, {
    kind: "page",
    slug: DOCTOR.pages[0].slug,
    name: pageLabel(DOCTOR.pages[0]),
    field: "pages.seo.title",
  });
  // A leftover's «Μετάβαση» (plan 41): the page's own «Περιγραφή στο Google» field, by its label path.
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["pages", 2, "seo", "description", "el"], "el")?.target, {
    kind: "page",
    slug: DOCTOR.pages[2].slug,
    name: pageLabel(DOCTOR.pages[2]),
    field: "pages.seo.description.el",
  });
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["presence", "facebook"], "el"), {
    where: "στις «Ρυθμίσεις ιστότοπου», κάρτα «Διαδίκτυο»",
    target: { kind: "site-group", group: "presence", field: "presence.facebook" },
  });
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["practice", "services", 0, "slug"], "el")?.target, {
    kind: "site-group",
    group: "practice",
    field: "practice.services.0.slug",
  });
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["contact", "email"], "el")?.target, { kind: "site-group", group: "contact", field: "contact.email" });
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["site", "footer", "note"], "el")?.target, { kind: "site-group", group: "chrome", field: "site.footer.note" });
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["theme", "tokens", "primary"], "el")?.target, { kind: "tab", tab: "style" });
  assert.deepEqual(invalidFieldPlace(DOCTOR, ["forms", 0, "id"], "el")?.target, { kind: "tab", tab: "forms" });
  assert.equal(invalidFieldPlace(DOCTOR, ["pages", 999, "slug"], "el"), null, "a page that is not there");
  assert.equal(invalidFieldPlace(DOCTOR, ["vertical"], "el"), null, "nothing the editor shows");
});

test("SITE-02: a refused opening time names its day and range, and the input to focus", () => {
  const place = invalidFieldPlace(DOCTOR, ["contact", "hours", 6, "ranges", 1, "open"], "el");
  assert.ok(place);
  const day = WEEKDAY_LABELS_EL[DOCTOR.contact.hours[6].day];
  assert.equal(place.where, `στις «Ρυθμίσεις ιστότοπου», κάρτα «Επικοινωνία & ωράριο», στο ωράριο «${day}», ώρες 2`);
  assert.deepEqual(place.target, { kind: "site-group", group: "contact", field: "contact.hours.6.ranges.1.open" });
});

test("the recovery copy is kept per site, read back, and offered only when it differs from what opened", () => {
  const storage = new MemoryStorage();
  const key = recoveryKey("/restoria/sites/dr-a/api/draft");
  assert.notEqual(key, recoveryKey("/restoria/sites/dr-b/api/draft"), "one copy per site");
  const edited = structuredClone(DOCTOR);
  edited.identity.name = { el: "Νέο όνομα", en: "New name" };
  assert.equal(writeRecoveryCopy(storage, key, edited, new Date("2026-10-05T10:00:00Z")), true);
  const copy = readRecoveryCopy(storage, key);
  assert.ok(copy);
  assert.equal(copy.savedAt, "2026-10-05T10:00:00.000Z");
  assert.deepEqual(copy.doc, edited);
  assert.equal(offersRecovery(copy, DOCTOR, "site-1"), true);
  assert.equal(offersRecovery(copy, edited, "site-1"), false, "the same document opened: nothing to offer");
  assert.equal(offersRecovery(null, DOCTOR, "site-1"), false);
  clearRecoveryCopy(storage, key);
  assert.equal(readRecoveryCopy(storage, key), null);
});

test("no storage, a refusing storage or an unreadable copy never breaks the editor", () => {
  const key = recoveryKey("/restoria/sites/dr-a/api/draft");
  assert.equal(writeRecoveryCopy(null, key, DOCTOR, new Date()), false);
  assert.equal(readRecoveryCopy(null, key), null);
  const storage = new MemoryStorage();
  storage.refuse = true;
  assert.equal(writeRecoveryCopy(storage, key, DOCTOR, new Date()), false);
  storage.refuse = false;
  storage.items.set(key, "{not json");
  assert.equal(readRecoveryCopy(storage, key), null);
  assert.equal(storage.items.has(key), false, "an unreadable copy is dropped");
  storage.items.set(key, JSON.stringify({ savedAt: "x", doc: { pages: "no" } }));
  assert.equal(readRecoveryCopy(storage, key), null, "a copy that is not a document is never offered");
});

test("the frame shows the field's place with «Μετάβαση», and offers or drops the recovery copy", () => {
  const shell = editorShellSource();
  assert.match(shell, /const invalidPlace = alertText && save\.invalidPath \? invalidFieldPlace\(content, save\.invalidPath, locale\) : null;/);
  assert.match(shell, /onClick=\{\(\) => goToInvalidField\(invalidPlace\.target\)\}>\s+\{ui\("Μετάβαση στο πεδίο"\)\}/);
  assert.match(shell, /\{ui\("Επαναφορά αλλαγών"\)\}\s+<\/button>/);
  assert.match(shell, /if \(savedClean\) clearRecoveryCopy\(recoveryStore\.storage, recoveryStore\.key\);/, "a successful save removes the copy");
  assert.match(shell, /const keepCopy = !readOnly && dirtyNow && save\.failure !== null;/, "kept only while saves fail");
});

test("EDITOR-SHELL-04: a copy is offered only to the site it was kept for, by its siteId", () => {
  const storage = new MemoryStorage();
  const key = recoveryKey("/restoria/sites/x/api/draft");
  const edited = structuredClone(DOCTOR);
  edited.identity.name = { el: "Άλλο όνομα", en: "Other name" };
  assert.equal(writeRecoveryCopy(storage, key, edited, new Date("2026-10-05T10:00:00Z"), { siteId: "old-site", revision: 7 }), true);
  const copy = readRecoveryCopy(storage, key);
  assert.ok(copy);
  assert.equal(copy.siteId, "old-site");
  assert.equal(copy.baseRevision, 7);
  assert.equal(offersRecovery(copy, DOCTOR, "old-site"), true, "the same site: offered");
  assert.equal(offersRecovery(copy, DOCTOR, "new-site"), false, "a new site with the trashed one's folder name: not offered");
  assert.ok(storage.items.has(key), "a copy for another site is not thrown away");
});

test("EDITOR-SHELL-04: a copy kept before the siteId was stored is still offered, never dropped", () => {
  const storage = new MemoryStorage();
  const key = recoveryKey("/restoria/sites/x/api/draft");
  const edited = structuredClone(DOCTOR);
  edited.identity.name = { el: "Παλιό", en: "Old" };
  writeRecoveryCopy(storage, key, edited, new Date("2026-10-05T10:00:00Z"));
  const copy = readRecoveryCopy(storage, key);
  assert.ok(copy);
  assert.equal(copy.siteId, undefined);
  assert.equal(offersRecovery(copy, DOCTOR, "any-site"), true);
});

test("EDITOR-SHELL-04: the frame offers a copy by the opened site's id", () => {
  const shell = editorShellSource();
  assert.match(shell, /offersRecovery\(copy, initial\.base, initial\.siteId\)/);
});
