import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { loadFailureMessage } from "@/app/admin/host";
import { MAX_PUBLISH_BYTES } from "@/worker/request-guards";
import { LIMITS } from "./limits";
import { parseContent } from "./schema";
import {
  describeDraftSaveFailure,
  describeInvalidContent,
  describeNetworkFailure,
  describeContrastWarning,
  describeRequestFailure,
  errorSentence,
  formatTimeOfDay,
  LOCAL_ERROR_CODES,
  LOCAL_SENTENCES,
  mediaCountSentence,
} from "./publish-status";

// Wording updated by plan 34 (p33-38 #5, DESIGN §4.6): the contrast gate says «δεν επιτρέπεται».
// UXF3-A (C2-02): contrast is a warning everywhere, so its line says what the publish list says, never «δεν επιτρέπεται».
test("describeContrastWarning is null with no contrast problems, and names the count (Greek plural) when there are some", () => {
  assert.equal(describeContrastWarning(0), null);
  assert.equal(describeContrastWarning(1), "1 ζευγάρι χρωμάτων στο «Στυλ» δεν διαβάζεται εύκολα. Διορθώστε το· η δημοσίευση συνεχίζει.");
  assert.equal(describeContrastWarning(3), "3 ζευγάρια χρωμάτων στο «Στυλ» δεν διαβάζονται εύκολα. Διορθώστε τα· η δημοσίευση συνεχίζει.");
  assert.doesNotMatch(describeContrastWarning(3) ?? "", /δεν επιτρέπεται/);
});

test("a failed provider answer also tells the Owner to check their own internet connection (C3-16)", () => {
  assert.match(LOCAL_SENTENCES.provider_error, /internet/);
});

test("formatTimeOfDay is a 24-hour HH:mm, and null for anything that is not a date", () => {
  assert.match(formatTimeOfDay("2026-09-15T10:30:00Z") ?? "", /^\d{2}:\d{2}$/);
  assert.equal(formatTimeOfDay(null), null);
  assert.equal(formatTimeOfDay(undefined), null);
  assert.equal(formatTimeOfDay("nope"), null);
});

/** What the control plane sends for a document `parseContent` refuses: zod's own message, as it really is. */
function zodMessageFor(mutate: (doc: Record<string, unknown>) => void): string {
  const doc = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  mutate(doc);
  try {
    parseContent(doc);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("the mutated document was accepted, so there is no message to describe");
}

/** Raw developer text that must never reach an owner: zod's JSON dump and its English. */
function assertNoDeveloperText(text: string): void {
  for (const raw of ["invalid", "Invalid", "expected", "received", "path", "[", "]", "{", "}", '"', "fetch"]) {
    assert.ok(!text.includes(raw), `the message shows «${raw}»: ${text}`);
  }
}

test("describeDraftSaveFailure names the field a refused document got wrong, in Greek, with no zod dump and no advice to retry", () => {
  const message = zodMessageFor((doc) => {
    (doc.practice as { services: { slug: unknown }[] }).services[0].slug = 5;
  });
  assert.ok(message.includes('"path"'), "the route really sends the pretty-printed issues (what this reads)");

  const text = describeDraftSaveFailure(400, { error: "invalid_content", message });
  assert.ok(text.includes("«Διεύθυνση σελίδας»"), text);
  assert.match(text, /^Η αποθήκευση δεν έγινε/);
  assert.match(text, /δεν χάθηκαν/);
  assertNoDeveloperText(text);
  assert.doesNotMatch(text, /δοκιμάστε|ξανά/, "retrying the same document can never work");
});

test("a pair the document lacks is named by its label without the language tail, and a prop by the section's props", () => {
  const pair = JSON.stringify([{ code: "invalid_type", path: ["identity", "name"], message: "Invalid input" }], null, 2);
  assert.ok(describeInvalidContent(pair).includes("«Όνομα ιατρείου»"), describeInvalidContent(pair));
  assert.ok(!describeInvalidContent(pair).includes("Ελληνικά"));

  const leaf = JSON.stringify([{ path: ["identity", "name", "el"], message: "Invalid input" }], null, 2);
  assert.ok(describeInvalidContent(leaf).includes("«Όνομα ιατρείου (Ελληνικά)»"));

  const prop = JSON.stringify([{ path: ["pages", 0, "sections", 3, "props", "title"], message: "Invalid input" }]);
  assert.ok(describeInvalidContent(prop).includes("«Ρυθμίσεις ενότητας»"), describeInvalidContent(prop));
});

test("describeInvalidContent still reads as Greek when it cannot name the field", () => {
  const unknown = [
    undefined,
    "",
    "not json at all",
    "{}",
    "[]",
    JSON.stringify([{ path: [], message: "Invalid input" }]),
    JSON.stringify([{ path: ["no", "such", "field"], message: "Invalid input" }]),
    JSON.stringify([{ message: "Invalid input" }]),
    JSON.stringify([{ path: [{}, null], message: "Invalid input" }]),
  ];
  for (const message of unknown) {
    const text = describeInvalidContent(message);
    assert.match(text, /^Η αποθήκευση δεν έγινε: κάποιο πεδίο έχει τιμή που δεν γίνεται δεκτή/, String(message));
    assertNoDeveloperText(text);
  }
});

test("describeDraftSaveFailure explains an unreadable body in Greek instead of printing invalid_json", () => {
  const text = describeDraftSaveFailure(400, { error: "invalid_json" });
  assert.doesNotMatch(text, /invalid_json/);
  assert.match(text, /δεν μπόρεσε να διαβάσει/);
  assert.match(text, /κρατιούνται σε αυτή την καρτέλα/);
});

// ---- Plan 34: every code in Greek (p33-37 #5) ----

/** The `error: "…"` literals of the given source files, plus `method_not_allowed` where `methodNotAllowed()` answers. */
function errorLiterals(files: string[]): Set<string> {
  const codes = new Set<string>();
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\berror: "([a-z_]+)"/g)) codes.add(match[1]);
    if (/\bmethodNotAllowed\(/.test(text)) codes.add("method_not_allowed");
  }
  return codes;
}

/** Every non-test `.ts` file under a control-plane folder, when it exists. */
function controlPlaneSources(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return controlPlaneSources(path);
    return name.endsWith(".ts") && !name.endsWith(".test.ts") ? [path] : [];
  });
}

test("LOCAL_ERROR_CODES covers every code the local control plane answers with (once its routes are in this checkout)", (t) => {
  const root = resolve(process.cwd(), "src/app/(control-plane)/restoria");
  const files = ["lib", "api", "sites", "publish"].flatMap((dir) => controlPlaneSources(join(root, dir)));
  const codes = errorLiterals(files);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\bSiteError\("([a-z_]+)"/g)) codes.add(match[1]);
    const union = /type SiteErrorCode\s*=([^;]+);/.exec(text);
    for (const match of union?.[1].matchAll(/"([a-z_]+)"/g) ?? []) codes.add(match[1]);
    // Plan 35: the publishing codes are a list of their own, included in `SiteErrorCode` by name.
    const publishCodes = /PUBLISH_ERROR_CODES\s*=\s*\[([^\]]+)\]/.exec(text);
    for (const match of publishCodes?.[1].matchAll(/"([a-z_]+)"/g) ?? []) codes.add(match[1]);
  }
  if (codes.size === 0) {
    t.skip("the local sites routes (plan 34 A1) are not in this checkout yet");
    return;
  }
  const missing = [...codes].filter((code) => !(LOCAL_ERROR_CODES as readonly string[]).includes(code));
  assert.deepEqual(missing, [], "a local code without a Greek sentence in publish-status.ts");
});

/** The status the control plane answers each code with (DESIGN §3.3). */
function statusOf(code: string): number {
  const byCode: Record<string, number> = {
    forbidden: 403,
    forbidden_origin: 403,
    read_only: 403,
    not_found: 404,
    stale: 409,
    exists: 409,
    payload_too_large: 413,
    unsupported_media_type: 415,
    incompatible_version: 422,
    io_error: 500,
  };
  return byCode[code] ?? 400;
}

/** Owner-facing text: Greek, and none of the raw code or the developer text `assertNoDeveloperText` lists. */
function assertOwnerSentence(text: string, code: string, where: string): void {
  assert.ok(!text.includes(code), `${where}: the raw code «${code}» reaches the owner: ${text}`);
  assert.match(text, /[α-ωΑ-Ω]/, `${where}: not Greek: ${text}`);
  assert.match(text, /[.»…]$/, `${where}: not a full sentence: ${text}`);
  assertNoDeveloperText(text);
}

test("every local code has its own Greek sentence, and every save and request description of it is Greek with no raw code", () => {
  for (const code of LOCAL_ERROR_CODES) {
    const body = { error: code };
    const sentence = errorSentence(code);
    assert.ok(sentence, `${code}: no sentence`);
    assertOwnerSentence(sentence, code, `${code} sentence`);
    assertOwnerSentence(describeDraftSaveFailure(statusOf(code), body), code, `${code} save`);
    assertOwnerSentence(describeRequestFailure(statusOf(code), body), code, `${code} request`);
  }
  assert.equal(errorSentence("locked_self"), null, "a code the control plane never sends has no sentence");
});

test("the wording speaks of the local editor, never of a sign-in or a browser draft", () => {
  for (const code of LOCAL_ERROR_CODES) {
    const text = describeDraftSaveFailure(statusOf(code), { error: code });
    assert.doesNotMatch(text, /πρόχειρο|συνδεθείτε|browser/, `${code}: ${text}`);
  }
  assert.doesNotMatch(describeNetworkFailure(), /πρόχειρο|συνδεθείτε/);
});

test("the sentences DESIGN fixes are verbatim, and the load-failure ones are reused, not rephrased", () => {
  assert.equal(
    describeNetworkFailure(),
    "Ο επεξεργαστής δεν απαντά — οι αλλαγές δεν αποθηκεύτηκαν ακόμη. Αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria»· μην κλείσετε αυτή τη σελίδα.",
  );
  assert.equal(
    describeDraftSaveFailure(409, { error: "stale" }),
    "Ο ιστότοπος άλλαξε σε άλλη καρτέλα ή παράθυρο. Φορτώστε ξανά τη σελίδα· οι τελευταίες αλλαγές αυτής της καρτέλας δεν αποθηκεύτηκαν.",
  );
  assert.equal(errorSentence("forbidden"), loadFailureMessage({ kind: "denied" }));
  assert.equal(errorSentence("not_found"), loadFailureMessage({ kind: "not-found" }));
  assert.equal(errorSentence("unsafe_link"), "Ο φάκελος προέλευσης περιέχει συντομεύσεις προς άλλους φακέλους· η αντιγραφή σταμάτησε. Αντιγράψτε τα αρχεία σε έναν κανονικό φάκελο και δοκιμάστε ξανά.");
  // A site of an unsupported vertical: the load screen and the control plane say the same.
  assert.equal(errorSentence("unsupported_site"), loadFailureMessage({ kind: "unsupported" }));
  assert.equal(errorSentence("unsupported_site"), "Ο επεξεργαστής δεν υποστηρίζει αυτό το είδος ιστότοπου· μπορείτε να τον μεταφέρετε στον κάδο.");
  assert.match(describeDraftSaveFailure(403, { error: "read_only" }), /μόνο για ανάγνωση — οι αλλαγές δεν αποθηκεύονται\..*φτιάξτε αντίγραφο\./);
  // A bare status with no JSON body still gets the sentence for it.
  assert.ok(describeDraftSaveFailure(403, null).includes(loadFailureMessage({ kind: "denied" })));
  assert.ok(describeRequestFailure(404, null).includes(loadFailureMessage({ kind: "not-found" })));
  // Non-JSON body (an HTML error page): only the status shows, never markup.
  const nonJson = describeDraftSaveFailure(500, null);
  assert.match(nonJson, /\(500\)/);
  assert.doesNotMatch(nonJson, /</);
});

test("the route's own Greek sentence is shown, which says more than the code's; data and non-Greek text never", () => {
  const own: Array<[number, string, string]> = [
    [400, "invalid_slug", "Το όνομα φακέλου δεν μπορεί να ξεκινά με demo- ή template-."],
    [400, "invalid_slug", "Αυτό το όνομα φακέλου δεν επιτρέπεται στα Windows· διαλέξτε άλλο."],
    [404, "not_found", "Ο φάκελος δεν βρέθηκε."],
    [404, "not_found", "Ο ιστότοπος δεν βρέθηκε στον κάδο."],
    [409, "exists", "Υπάρχει ήδη αρχείο με το όνομα photo.jpg. Μετονομάστε το αρχείο και δοκιμάστε ξανά."],
    [409, "exists", "Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «dr-a». Επαναφέρετέ τον με άλλο όνομα φακέλου."],
  ];
  for (const [status, error, message] of own) {
    assert.equal(describeRequestFailure(status, { error, message }), message);
    const save = describeDraftSaveFailure(status, { error, message });
    assert.ok(save.includes(message), save);
    assertOwnerSentence(save, error, `${error} save with a message`);
  }
  // A message that is data or not a Greek sentence keeps the code's own wording.
  const generic = (error: string) => errorSentence(error);
  assert.equal(describeRequestFailure(400, { error: "dropped_keys", message: "Το περιεχόμενο έχει πεδία…: bogus." }), generic("dropped_keys"));
  // A duplicate raises dropped_keys too (a source written by a newer engine), so the sentence speaks of neither
  // a save nor an editor bug; the save's own wording adds «Η αποθήκευση δεν έγινε».
  assert.doesNotMatch(generic("dropped_keys") ?? "", /αποθήκευση|σφάλμα/i);
  assert.match(describeDraftSaveFailure(400, { error: "dropped_keys", message: "x" }), /^Η αποθήκευση δεν έγινε\. Το περιεχόμενο έχει πεδία/);
  assert.equal(describeRequestFailure(422, { error: "incompatible_version", message: "Αυτή η έκδοση…: pages.0.slug." }), generic("incompatible_version"));
  assert.equal(describeRequestFailure(404, { error: "not_found", message: "ENOENT: no such file" }), generic("not_found"));
  assert.equal(describeRequestFailure(400, { error: "invalid_slug", message: '{"x": "Ελληνικά"}' }), generic("invalid_slug"));
  assert.equal(describeRequestFailure(400, { error: "mystery", message: "Κάτι άλλο." }), "Το αίτημα απέτυχε (mystery). Δοκιμάστε ξανά σε λίγο.");
  assert.doesNotMatch(describeDraftSaveFailure(400, { error: "invalid_content", message: "site.json" }), /site\.json/);
  // Without a message, `exists` is DESIGN §4.7's sentence, with what to do next (UXF2-B8-C B8-13).
  assert.equal(generic("exists"), "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου. Γράψτε άλλο όνομα φακέλου.");
});

test("UXF2-B8-C B8-13: the local fallback sentences say what to do and name no developer word", () => {
  for (const [code, sentence] of Object.entries(LOCAL_SENTENCES)) {
    assert.equal(sentence.includes("Πρόκειται για σφάλμα"), false, code);
    assert.equal(/[A-Z]{3,}_[A-Z_]+/.test(sentence), false, `${code}: no variable name`);
  }
  assert.equal(LOCAL_SENTENCES.exists, "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου. Γράψτε άλλο όνομα φακέλου.");
  assert.equal(LOCAL_SENTENCES.site_exists, LOCAL_SENTENCES.exists);
  assert.equal(LOCAL_SENTENCES.unsupported_media_type, "Ο τοπικός επεξεργαστής δεν δέχτηκε τη μορφή του αιτήματος. Φορτώστε ξανά τη σελίδα (F5) και δοκιμάστε ξανά.");
  assert.equal(LOCAL_SENTENCES.invalid_json, "Ο τοπικός επεξεργαστής δεν μπόρεσε να διαβάσει το αίτημα. Φορτώστε ξανά τη σελίδα (F5) και δοκιμάστε ξανά.");
  assert.ok(LOCAL_SENTENCES.payload_too_large.endsWith(" Ανεβάστε λιγότερες ή μικρότερες εικόνες τη φορά."));
  assert.ok(LOCAL_SENTENCES.unsafe_link.endsWith(" Αντιγράψτε τα αρχεία σε έναν κανονικό φάκελο και δοκιμάστε ξανά."));
  assert.equal(LOCAL_SENTENCES.translation_not_configured, "Η αυτόματη μετάφραση δεν έχει ρυθμιστεί σε αυτόν τον υπολογιστή. Γράψτε τα αγγλικά στα πεδία με την τελεία στο EN.");
});

test("a save the schema refuses names the field, from zod's issues or from a short dotted path", () => {
  const zod = JSON.stringify([{ path: ["identity", "name", "el"], message: "Invalid input" }], null, 2);
  for (const message of [zod, "identity.name.el"]) {
    const text = describeDraftSaveFailure(400, { error: "invalid_content", message });
    assert.ok(text.startsWith("Η αποθήκευση δεν έγινε: το πεδίο «Όνομα ιατρείου (Ελληνικά)»"), text);
    assert.match(text, /δεν χάθηκαν\.$/);
    assertNoDeveloperText(text);
  }
  assert.equal(describeInvalidContent("identity.name.el"), describeInvalidContent(zod), "both forms name the same field");
});

test("the size limits the sentences name are the ones the media route enforces", () => {
  const mb = (bytes: number) => `${bytes / 1024 / 1024} MB`;
  // Images travel as base64 inside the capped body: the owner can send three quarters of the cap, never the cap.
  const images = `περίπου ${mb((MAX_PUBLISH_BYTES * 3) / 4)}`;
  const tooLarge = errorSentence("payload_too_large") ?? "";
  assert.ok(tooLarge.includes(images), tooLarge);
  assert.doesNotMatch(tooLarge, new RegExp(mb(MAX_PUBLISH_BYTES)), "the cap is not what the owner's images may weigh");
  assert.ok(errorSentence("invalid_media")?.includes(`${images} όλες μαζί τη φορά`));
  assert.ok(errorSentence("invalid_media")?.includes(`έως ${mb(LIMITS.maxFileBytes)} η καθεμία`));
  // MEDIA-06: one refused file of a batch must not claim that nothing was written, nor blame the file's name.
  assert.doesNotMatch(errorSentence("invalid_media") ?? "", /κανένα αρχείο|όνομα από λατινικά/);
});

test("mediaCountSentence: nothing when none is missing, singular for one, plural from two", () => {
  assert.equal(mediaCountSentence(0), null);
  assert.equal(mediaCountSentence(-1), null);
  assert.equal(mediaCountSentence(1), "Λείπει 1 αρχείο πολυμέσων.");
  assert.equal(mediaCountSentence(2), "Λείπουν 2 αρχεία πολυμέσων.");
  assert.equal(mediaCountSentence(12), "Λείπουν 12 αρχεία πολυμέσων.");
  assert.doesNotMatch(mediaCountSentence(3) ?? "", /\//, "no «αρχείο/α»");
});
