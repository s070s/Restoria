import assert from "node:assert/strict";
import { test } from "node:test";
import { MISSING_MEDIA_FILE, mediaPathProblem, NOT_A_MEDIA_FILE } from "./media-path-check";
import { ui } from "./ui-text";

// UXF2-B4-G: the sentences carry the field's own button name; a photo field names «Αλλαγή φωτογραφίας…».
const PHOTO_BUTTON = { button: "Αλλαγή φωτογραφίας…" };

/** The warning under a typed image path (audit 38 MEDIA-05, SECTA-07). */

const KNOWN = new Set(["content/media/team/anna.jpg", "content/media/logo.svg"]);

test("an empty path and a file of the site pass", () => {
  assert.equal(mediaPathProblem(null, KNOWN), null);
  assert.equal(mediaPathProblem("", KNOWN), null);
  assert.equal(mediaPathProblem("content/media/team/anna.jpg", KNOWN), null);
  assert.equal(mediaPathProblem("content/media/logo.svg", KNOWN), null);
});

test("text that is not a path under content/media is flagged, and saving is not blocked", () => {
  for (const typed of ["javascript:alert(1)", "https://example.com/x.jpg", "../../../etc/passwd", "C:\Users\me\photo.jpg", "content/media/", "content/media/a b.jpg", "/media/team/anna.jpg"]) {
    assert.deepEqual(mediaPathProblem(typed, KNOWN), { text: ui(NOT_A_MEDIA_FILE, PHOTO_BUTTON), blocksSave: false }, typed);
    assert.deepEqual(mediaPathProblem(typed, null), { text: ui(NOT_A_MEDIA_FILE, PHOTO_BUTTON), blocksSave: false }, typed);
  }
});

test("a well-formed path that names no file is flagged only when the site's files are known", () => {
  assert.deepEqual(mediaPathProblem("content/media/nope.jpg", KNOWN), { text: ui(MISSING_MEDIA_FILE, PHOTO_BUTTON), blocksSave: false });
  assert.equal(mediaPathProblem("content/media/nope.jpg", null), null);
});

test("UXF2-B4-G: the sentence names the button of what the field holds", () => {
  assert.match(mediaPathProblem("https://example.com/x.jpg", null, "icon")?.text ?? "", /Πατήστε «Αλλαγή εικονιδίου…»/);
  assert.match(mediaPathProblem("content/media/nope.jpg", KNOWN, "logo")?.text ?? "", /Πατήστε «Αλλαγή λογοτύπου…»/);
  // Review F3: «μία» needs its noun once the button names a neuter (λογότυπο, εικονίδιο) and the sentence's noun is «αρχείο».
  assert.match(mediaPathProblem("content/media/nope.jpg", KNOWN, "logo")?.text ?? "", /ανεβάστε ή διαλέξτε μία εικόνα\.$/);
});
