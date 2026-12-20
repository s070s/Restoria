import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SiteError, type SiteErrorCode } from "./site-error";
import {
  parseCreateRequest,
  parseIfMatch,
  parseMediaRequest,
  parseRenameRequest,
  parseRestoreRequest,
  parseSaveReason,
  parseTrashEntry,
} from "./site-requests";
import { newSiteFolderProblem } from "./sites";

/**
 * The runtime validators of every body, query and header the local sites routes accept (plan 34, DESIGN §3.2):
 * each returns a checked value or throws a `SiteError` 400 whose message is a Greek sentence.
 */

function refuses(run: () => unknown, code: SiteErrorCode = "invalid_request") {
  assert.throws(run, (err: unknown) => {
    assert.ok(err instanceof SiteError, String(err));
    assert.equal(err.code, code);
    assert.equal(err.status, 400);
    assert.match(err.message, /[α-ωά-ώ]/i, "a Greek sentence");
    assert.match(err.message, /[.·»]$/, "a full sentence");
    return true;
  });
}

test("create: every source kind is accepted in its exact shape, the display name trimmed", () => {
  assert.deepEqual(parseCreateRequest({ slug: "dr-a", displayName: "  Δρ. Α  ", source: { kind: "example", name: "doctor" } }), {
    slug: "dr-a",
    displayName: "Δρ. Α",
    source: { kind: "example", name: "doctor" },
  });
  for (const kind of ["starter", "blank"] as const) {
    assert.deepEqual(parseCreateRequest({ slug: "bb", displayName: "B", source: { kind, vertical: "doctor", extra: 1 } }).source, { kind, vertical: "doctor" });
  }
  assert.deepEqual(parseCreateRequest({ slug: "cc", displayName: "C", source: { kind: "duplicate", from: "dr-a" } }).source, {
    kind: "duplicate",
    from: "dr-a",
  });
  assert.deepEqual(parseCreateRequest({ slug: "dd", displayName: "D", source: { kind: "link", path: " C:\\repos\\site " } }).source, {
    kind: "link",
    path: "C:\\repos\\site",
  });
});

test("create: a malformed body, slug, name or source is refused", () => {
  for (const body of [null, [], "x", 42]) refuses(() => parseCreateRequest(body));
  const source = { kind: "blank", vertical: "doctor" };
  refuses(() => parseCreateRequest({ displayName: "A", source }), "invalid_slug");
  for (const slug of ["", "Dr-A", "dr_a", "../x", "a/b", "con", ".trash", "demo-a", "a".repeat(64), 7]) {
    refuses(() => parseCreateRequest({ slug, displayName: "A", source }), "invalid_slug");
  }
  for (const displayName of [undefined, "", "   ", "a".repeat(81), "two\nlines", 5]) {
    refuses(() => parseCreateRequest({ slug: "aa", displayName, source }));
  }
  for (const bad of [
    undefined,
    "blank",
    {},
    { kind: "preset" },
    // A vertical this engine does not support is refused, as an example name and as a starter or blank site.
    { kind: "example", name: "observatory" },
    { kind: "starter", vertical: "observatory" },
    { kind: "blank", vertical: "observatory" },
    { kind: "example", name: "../doctor" },
    { kind: "starter" },
    { kind: "blank", vertical: "shop" },
    { kind: "link" },
    { kind: "link", path: "   " },
    { kind: "link", path: "x".repeat(1025) },
  ]) {
    refuses(() => parseCreateRequest({ slug: "aa", displayName: "A", source: bad }));
  }
  refuses(() => parseCreateRequest({ slug: "aa", displayName: "A", source: { kind: "duplicate", from: "../b" } }), "invalid_slug");
});

test("create and restore-as refuse a one-letter new folder name; opening an existing one-letter folder stays allowed (CP-SITES-07)", () => {
  const source = { kind: "blank", vertical: "doctor" };
  refuses(() => parseCreateRequest({ slug: "a", displayName: "A", source }), "invalid_slug");
  refuses(() => parseRestoreRequest({ slug: "a" }), "invalid_slug");
  // The same sentence the dialogs show (one rule), not a second wording.
  assert.throws(
    () => parseCreateRequest({ slug: "a", displayName: "A", source }),
    (err) => err instanceof SiteError && err.message === newSiteFolderProblem("a"),
  );
  // A duplicate's `from` names an existing folder: a one-letter one can still be copied.
  assert.equal(parseCreateRequest({ slug: "aa", displayName: "A", source: { kind: "duplicate", from: "a" } }).source.kind, "duplicate");
});

test("rename and restore bodies", () => {
  assert.deepEqual(parseRenameRequest({ displayName: " Νέο όνομα " }), { displayName: "Νέο όνομα" });
  for (const body of [null, {}, { displayName: "" }, { displayName: "a".repeat(81) }]) refuses(() => parseRenameRequest(body));
  assert.deepEqual(parseRestoreRequest({}), {});
  assert.deepEqual(parseRestoreRequest({ slug: "a-2" }), { slug: "a-2" });
  refuses(() => parseRestoreRequest(null));
  refuses(() => parseRestoreRequest({ slug: "../a" }), "invalid_slug");
});

test("media body: a non-empty list of {path, dataUrl} strings", () => {
  const file = { path: "content/media/a.png", dataUrl: "data:image/png;base64,AAAA" };
  assert.deepEqual(parseMediaRequest({ files: [{ ...file, extra: true }] }), { files: [file] });
  for (const body of [null, {}, { files: [] }, { files: "x" }, { files: [{ path: 1, dataUrl: "" }] }, { files: [{ path: "a" }] }]) {
    refuses(() => parseMediaRequest(body));
  }
});

test("save reason: required; only auto, manual and restore are accepted", () => {
  refuses(() => parseSaveReason(null));
  for (const reason of ["auto", "manual", "restore"] as const) assert.equal(parseSaveReason(reason), reason);
  for (const reason of ["", "create", "pre-restore", "AUTO", "manual;rm"]) refuses(() => parseSaveReason(reason));
});

test("If-Match is <siteId>:<revision>", () => {
  const id = "3f0c2a4e-7b1d-4c8e-9a2f-0d5e6b7c8a9b";
  assert.deepEqual(parseIfMatch(`${id}:0`), { siteId: id, revision: 0 });
  assert.deepEqual(parseIfMatch(` ${id}:12 `), { siteId: id, revision: 12 });
  for (const header of [null, "", id, `${id}:`, `:3`, `${id}:-1`, `${id}:01`, `${id}:1.5`, `${id}:x`, `"${id}:1"`, `a b:1`, `${id}:12345678901`]) {
    refuses(() => parseIfMatch(header));
  }
});

test("a trash entry is <slug>--<YYYYMMDDTHHmmssSSSZ> with a valid slug part", () => {
  assert.deepEqual(parseTrashEntry("dr-a--20260929T101112345Z"), { entry: "dr-a--20260929T101112345Z", slug: "dr-a" });
  for (const entry of [
    "",
    "dr-a",
    "dr-a--2026",
    "../dr-a--20260929T101112345Z",
    "dr-a--20260929T101112345Z/..",
    "dr-a--20260929T101112345Z\\x",
    "C:\\dr-a--20260929T101112345Z",
    "Dr-A--20260929T101112345Z",
    "%2e%2e--20260929T101112345Z",
    "dr-a--20260929T101112345Z\u0000",
  ]) {
    refuses(() => parseTrashEntry(entry));
  }
  refuses(() => parseTrashEntry(`${"a".repeat(64)}--20260929T101112345Z`), "invalid_slug");
  refuses(() => parseTrashEntry("con--20260929T101112345Z"), "invalid_slug");
});

test("UXF3-C5-H (C5-14): every \"is not valid\" refusal says what to do next: reload the page and try again", () => {
  const source = readFileSync(new URL("./site-requests.ts", import.meta.url), "utf8");
  const texts = [...source.matchAll(/invalid\(ui\("([^"]*)"/g)].map((match) => match[1]);
  const refusals = texts.filter((text) => /δεν είναι έγκυρ/.test(text));
  assert.ok(refusals.length >= 7, `found ${refusals.length} refusals`);
  for (const text of refusals) assert.ok(text.endsWith(" Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά."), text);
  // The same refusal of a trash entry in sites.ts (its MESSAGES table).
  const sites = readFileSync(new URL("./sites.ts", import.meta.url), "utf8");
  assert.match(sites, /invalidTrashEntry: "Το στοιχείο του κάδου δεν είναι έγκυρο\. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά\.",/);
});
