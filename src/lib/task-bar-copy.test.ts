import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  announcementChipText,
  announcementOnWords,
  deviceCycleName,
  deviceCycleTitle,
  deviceNowText,
  firstOpenLineShown,
  firstOpenLineWords,
  firstOpenStorageKey,
  missingBadgeShortWords,
  missingBadgeWords,
  publishClickTarget,
  publishFirstWords,
  undoLifetimeHint,
} from "./task-bar-copy";
import { setUiLanguage } from "./ui-text";

/**
 * The task bar's words (UXF-13): the badge says what it counts, the announcement chip says it is off and where to set
 * it up, undo says how long it lasts, the device button says where it goes.
 */

afterEach(async () => {
  await setUiLanguage("el");
});

test("the missing badge: words with the count, and a shorter phone form that agrees with it", () => {
  assert.equal(missingBadgeWords(1), "Τι λείπει: 1");
  assert.equal(missingBadgeWords(12), "Τι λείπει: 12");
  // A count of 0 never shows a badge, but the words must still read right (the spec asks for it).
  assert.equal(missingBadgeWords(0), "Τι λείπει: 0");
  assert.equal(missingBadgeShortWords(0), "0 λείπουν");
  assert.equal(missingBadgeShortWords(1), "1 λείπει");
  assert.equal(missingBadgeShortWords(3), "3 λείπουν");
});

test("the announcement chip names its state and the way to set it up, never a bare «κλειστή»", () => {
  assert.equal(announcementChipText(false), "Ανακοίνωση: ανενεργή · Ρύθμιση…");
  assert.equal(announcementChipText(true), "Ανακοίνωση: ενεργή · Ρύθμιση…");
});

test("V3-4: the on chip's short words state the announcement in words, not by a dot's colour", async () => {
  assert.equal(announcementOnWords(), "Ανακοίνωση ενεργή");
  await setUiLanguage("en");
  assert.equal(announcementOnWords(), "Announcement on");
});

test("the device button is named for the device a press goes to", () => {
  assert.equal(deviceCycleName("Κινητό"), "Προβολή: Κινητό");
  assert.equal(deviceCycleName("Υπολογιστής"), "Προβολή: Υπολογιστής");
  assert.equal(undoLifetimeHint(), "Η αναίρεση ισχύει μέχρι να κλείσει η καρτέλα.");
});

test("the device button says where a press goes and which device is shown now (UXF-13 review)", () => {
  assert.equal(deviceNowText("Υπολογιστής"), "Τώρα: Υπολογιστής");
  assert.equal(deviceCycleTitle("Tablet", "Υπολογιστής"), "Προβολή: Tablet · Τώρα: Υπολογιστής");
});

test("every text has its English", async () => {
  await setUiLanguage("en");
  assert.equal(missingBadgeWords(2), "Missing: 2");
  assert.equal(missingBadgeShortWords(1), "1 missing");
  assert.equal(missingBadgeShortWords(4), "4 missing");
  assert.equal(announcementChipText(false), "Announcement: off · Set up…");
  assert.equal(announcementChipText(true), "Announcement: on · Set up…");
  assert.equal(deviceCycleName("Κινητό"), "View: Mobile");
  assert.equal(deviceCycleName("Tablet"), "View: Tablet");
  assert.equal(undoLifetimeHint(), "Undo lasts until this tab is closed.");
  assert.equal(deviceNowText("Κινητό"), "Now: Mobile");
  assert.equal(deviceCycleTitle("Tablet", "Κινητό"), "View: Tablet · Now: Mobile");
});

test("V3-7: «Δημοσίευση» goes to «Τι λείπει» first while rows are missing, and publishes once none are or the count is not known", () => {
  assert.equal(publishClickTarget(67), "missing");
  assert.equal(publishClickTarget(1), "missing");
  assert.equal(publishClickTarget(0), "publish");
  assert.equal(publishClickTarget(null), "publish");
});

test("V3-7: the publish button's description says what comes first, in both languages", async () => {
  assert.equal(publishFirstWords(1), "Πρώτα: 1 στοιχείο λείπει.");
  assert.equal(publishFirstWords(12), "Πρώτα: 12 στοιχεία λείπουν.");
  await setUiLanguage("en");
  assert.equal(publishFirstWords(1), "First: 1 item is missing.");
  assert.equal(publishFirstWords(12), "First: 12 items are missing.");
});

test("V3-7: the first-open line shows once per site: only with rows missing, only until it is dismissed", () => {
  const shown = (missingCount: number | null, dismissed: boolean, sampleLeft = true) => firstOpenLineShown({ missingCount, sampleLeft, dismissed });
  assert.equal(shown(23, false), true);
  assert.equal(shown(23, true), false);
  assert.equal(shown(0, false), false);
  assert.equal(shown(null, false), false);
  // V3-7 review: its sentence speaks of the sample, so a site whose rows are only empty or wrong fields does not get it.
  assert.equal(shown(23, false, false), false);
  assert.notEqual(firstOpenStorageKey("site-a"), firstOpenStorageKey("site-b"));
  // scripts/e2e-editor.mjs writes this key (`FIRST_OPEN_LINE_KEY_PREFIX`) to open its layout sites without the line.
  assert.equal(firstOpenStorageKey("site-a"), "restoria-admin:first-open-line:site-a");
});

test("V3-7: the first-open line's words and their English", async () => {
  // UXF2-B8-D review: the full name of the command its button opens, and «παράδειγμα» (a «δείγμα» is a prospect's demo).
  assert.equal(firstOpenLineWords(), "Ο ιστότοπος έχει ακόμη κείμενα και εικόνες του παραδείγματος. Ξεκινήστε από το «Τι λείπει πριν τη δημοσίευση».");
  await setUiLanguage("en");
  assert.equal(firstOpenLineWords(), "The site still has texts and images from the example. Start with “What is missing before publishing”.");
});
