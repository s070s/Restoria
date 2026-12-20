import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";
import { RETIRED_VARS } from "../publish/retired-settings";
import {
  chooseFormDestination,
  hasWorkersDevOff,
  isPlaceholderDestination,
  patchWranglerConfig,
  readFormDestination,
  withFormDestination,
  withInboxInStep,
  withWorkersDevOff,
} from "./wrangler-config";

const REAL_WRANGLER_JSONC = readFileSync(resolve(process.cwd(), "wrangler.jsonc"), "utf8");

/** Strips this file's own comment style (every `//` line starts at the
 *  beginning of its trimmed line — verified true of both `wrangler.jsonc`
 *  copies in this workspace) so the result can be checked with a plain
 *  `JSON.parse`, proving the patch kept the file structurally valid. Test
 *  helper only — not how a real deploy would read the file (wrangler parses
 *  JSONC natively). */
function stripLineComments(jsonc: string): string {
  return jsonc
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
}

const PATCH_PARAMS = { slug: "dr-example" };

// The leak check below is about the engine's reference copy; a site's own file names its own account in comments.
const SITE_WRANGLER_SKIP = skipInSiteRepository("wrangler.jsonc is the site's own, not the engine's reference copy");

test("patchWranglerConfig replaces only the name in the real committed wrangler.jsonc", { skip: SITE_WRANGLER_SKIP }, () => {
  const patched = patchWranglerConfig(REAL_WRANGLER_JSONC, PATCH_PARAMS);
  const parsed = JSON.parse(stripLineComments(patched));
  const source = JSON.parse(stripLineComments(REAL_WRANGLER_JSONC));

  assert.equal(parsed.name, "dr-example");
  assert.deepEqual({ ...parsed, name: source.name }, source, "every other value exactly as the engine committed it");
  assert.equal(patched, REAL_WRANGLER_JSONC.replace('"name": "restoria"', '"name": "dr-example"'), "one line changes");

  // Everything else about the file's shape.
  assert.equal(parsed.main, "src/worker/index.ts");
  assert.deepEqual(parsed.assets, {
    directory: "./out",
    binding: "ASSETS",
    not_found_handling: "404-page",
    run_worker_first: ["/api/*", "/images/video/*", "/media/video/*"],
  });
  assert.ok(Array.isArray(parsed.ratelimits) && parsed.ratelimits.length === 1, "ratelimits block untouched");
  assert.ok(Array.isArray(parsed.send_email) && parsed.send_email.length === 1, "send_email block untouched");

  // No personal-account values leak through — the whole point of plan 28.
  assert.equal(patched.includes("gsotiro"), false);
  assert.equal(patched.includes("s070s/Restoria"), false);
});

test("plan 62: the engine's wrangler.jsonc has none of the retired /admin settings", { skip: SITE_WRANGLER_SKIP }, () => {
  const parsed = JSON.parse(stripLineComments(REAL_WRANGLER_JSONC));
  assert.equal("kv_namespaces" in parsed, false, "no DRAFT_KV namespace");
  assert.deepEqual(Object.keys(parsed.vars), ["FORM_EMAIL_TO"], "no Access or GitHub App vars: the one variable is the form inbox");
  for (const retired of RETIRED_VARS) assert.equal(retired in parsed.vars, false, retired);
  assert.doesNotMatch(REAL_WRANGLER_JSONC, /REPLACE-AT-PROVISIONING/, "nothing left for provisioning to fill in");
});

test("AUD-05-a-002: the engine's vars.FORM_EMAIL_TO equals send_email[0].destination_address", { skip: SITE_WRANGLER_SKIP }, () => {
  const parsed = JSON.parse(stripLineComments(REAL_WRANGLER_JSONC));
  assert.equal(parsed.vars.FORM_EMAIL_TO, parsed.send_email[0].destination_address);
});

test("the engine's wrangler.jsonc has one weekly cron for the Brevo keep-alive, and a patch carries it to every site unchanged", { skip: SITE_WRANGLER_SKIP }, () => {
  const source = JSON.parse(stripLineComments(REAL_WRANGLER_JSONC));
  assert.equal(source.triggers.crons.length, 1);
  // Five fields, a fixed minute, hour and weekday (once a week), any day of the month and any month.
  assert.match(source.triggers.crons[0], /^\d+ \d+ \* \* (MON|TUE|WED|THU|FRI|SAT|SUN)$/);

  const everything = patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, sendEmailDestinationAddress: DESTINATION_ADDRESS, workersDevOff: true });
  assert.deepEqual(JSON.parse(stripLineComments(everything)).triggers, source.triggers);
});

test("patchWranglerConfig every comment line in the source survives unchanged", () => {
  const patched = patchWranglerConfig(REAL_WRANGLER_JSONC, PATCH_PARAMS);
  const sourceCommentLines = REAL_WRANGLER_JSONC.split("\n").filter((l) => l.trim().startsWith("//"));
  const patchedCommentLines = patched.split("\n").filter((l) => l.trim().startsWith("//"));
  assert.deepEqual(patchedCommentLines, sourceCommentLines);
});

test("patchWranglerConfig rejects an invalid slug before touching the file", () => {
  assert.throws(() => patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, slug: "Bad Slug" }), /lowercase, hyphenated ASCII/);
});

test("patchWranglerConfig refuses a file that is not engine-made (no Worker script or no ASSETS binding)", () => {
  const noMain = REAL_WRANGLER_JSONC.replace('"main": "src/worker/index.ts"', '"main": "other.ts"');
  assert.throws(() => patchWranglerConfig(noMain, PATCH_PARAMS), /no "main": "src\/worker\/index\.ts"/);
  const noAssets = REAL_WRANGLER_JSONC.replace('"binding": "ASSETS"', '"binding": "FILES"');
  assert.throws(() => patchWranglerConfig(noAssets, PATCH_PARAMS), /no the "ASSETS" binding/);
  assert.throws(() => patchWranglerConfig('{ "name": "x" }', PATCH_PARAMS), /doesn't look like this engine's reference copy/);
});

test("patchWranglerConfig fails loudly (naming the missing value) rather than silently no-op-ing", () => {
  // The name is found by the line after it: without `compatibility_date` there, the anchor is gone.
  const noName = REAL_WRANGLER_JSONC.replace('"compatibility_date"', '"date"');
  assert.throws(() => patchWranglerConfig(noName, PATCH_PARAMS), /could not find "name"/);
});

test("patchWranglerConfig keeps a CRLF file CRLF", () => {
  const crlf = REAL_WRANGLER_JSONC.replace(/\r?\n/g, "\r\n");
  const patched = patchWranglerConfig(crlf, { ...PATCH_PARAMS, workersDevOff: true });
  assert.match(patched, /"name": "dr-example",\r\n/);
  assert.ok(!/[^\r]\n/.test(patched), "every line still ends in CRLF");
});

const DESTINATION_ADDRESS = "real.client@gmail.com";

test("patchWranglerConfig without sendEmailDestinationAddress leaves send_email exactly as the source committed it (the input is optional)", () => {
  const patched = patchWranglerConfig(REAL_WRANGLER_JSONC, PATCH_PARAMS);
  const source = JSON.parse(stripLineComments(REAL_WRANGLER_JSONC));
  const parsed = JSON.parse(stripLineComments(patched));
  assert.deepEqual(parsed.send_email, source.send_email);
  assert.equal(parsed.send_email[0].name, "FORM_EMAIL");
  // An explicit `undefined` means the same as leaving it out.
  assert.equal(patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, sendEmailDestinationAddress: undefined }), patched);
});

test("patchWranglerConfig with sendEmailDestinationAddress sets send_email[0].destination_address — one line changes, nothing else", () => {
  const without = patchWranglerConfig(REAL_WRANGLER_JSONC, PATCH_PARAMS);
  const withAddress = patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, sendEmailDestinationAddress: DESTINATION_ADDRESS });
  const parsed = JSON.parse(stripLineComments(withAddress));

  assert.equal(parsed.send_email.length, 1);
  assert.deepEqual(parsed.send_email[0], { name: "FORM_EMAIL", destination_address: DESTINATION_ADDRESS });
  // The singular form is what unlocks the 25 MiB cap (plan 23 §7) — never the allowlist.
  assert.equal("allowed_destination_addresses" in parsed.send_email[0], false);

  const withoutLines = without.split("\n");
  const withLines = withAddress.split("\n");
  assert.equal(withLines.length, withoutLines.length);
  const changed = withLines.filter((line, i) => line !== withoutLines[i]);
  assert.equal(changed.length, 2, "exactly two lines differ from the patch without the address: the destination and vars.FORM_EMAIL_TO (AUD-05-a-002)");
  assert.match(changed[0], /"FORM_EMAIL"/);
  assert.match(changed[1], /"FORM_EMAIL_TO"/);

  // Every other patched value and every comment is unaffected.
  assert.equal(parsed.name, "dr-example");
  assert.deepEqual(
    withAddress.split("\n").filter((l) => l.trim().startsWith("//")),
    REAL_WRANGLER_JSONC.split("\n").filter((l) => l.trim().startsWith("//")),
  );
});

test("AUD-05-a-002: patchWranglerConfig and withFormDestination set vars.FORM_EMAIL_TO with the destination; a text without the variable is patched as before", () => {
  const patched = JSON.parse(stripLineComments(patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, sendEmailDestinationAddress: "a@b.gr" })));
  assert.equal(patched.send_email[0].destination_address, "a@b.gr");
  assert.equal(patched.vars.FORM_EMAIL_TO, "a@b.gr");
  const unpatched = JSON.parse(stripLineComments(patchWranglerConfig(REAL_WRANGLER_JSONC, PATCH_PARAMS)));
  assert.equal(unpatched.vars.FORM_EMAIL_TO, unpatched.send_email[0].destination_address, "the placeholder stays in both");

  const withDestination = JSON.parse(stripLineComments(withFormDestination(REAL_WRANGLER_JSONC, "c@d.gr")));
  assert.equal(withDestination.send_email[0].destination_address, "c@d.gr");
  assert.equal(withDestination.vars.FORM_EMAIL_TO, "c@d.gr");

  // An older site's file has no variable: it is patched exactly as before and none is added.
  const noVar = REAL_WRANGLER_JSONC.replace(/^[ \t]*"vars":.*\r?\n/m, "");
  assert.doesNotMatch(noVar, /FORM_EMAIL_TO"\s*:/);
  const patchedNoVar = patchWranglerConfig(noVar, { ...PATCH_PARAMS, sendEmailDestinationAddress: "a@b.gr" });
  assert.doesNotMatch(patchedNoVar, /FORM_EMAIL_TO"\s*:/);
  assert.equal(patchedNoVar, patchWranglerConfig(noVar, PATCH_PARAMS).replace("info@example-client-domain.gr", "a@b.gr"));
  assert.equal(withInboxInStep(noVar), noVar);
});

test("AUD-05-a-002: withInboxInStep copies a destination edited by hand into vars.FORM_EMAIL_TO", () => {
  const byHand = REAL_WRANGLER_JSONC.replace(/("destination_address"\s*:\s*")[^"]*(")/, "$1hand@set.gr$2");
  const copied = JSON.parse(stripLineComments(withInboxInStep(byHand)));
  assert.equal(copied.vars.FORM_EMAIL_TO, "hand@set.gr");
  assert.equal(copied.send_email[0].destination_address, "hand@set.gr");
  assert.equal(withInboxInStep(withInboxInStep(byHand)), withInboxInStep(byHand), "a second pass changes nothing");
  assert.equal(withInboxInStep('{ "name": "x" }'), '{ "name": "x" }', "no destination: unchanged");
});

test("patchWranglerConfig escapes a literal $ in the destination address instead of treating it as a replacement pattern", () => {
  const patched = patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, sendEmailDestinationAddress: "cash$&back@example.gr" });
  assert.equal(JSON.parse(stripLineComments(patched)).send_email[0].destination_address, "cash$&back@example.gr");
});

test("patchWranglerConfig refuses a destination address that could not sit inside the JSON string, before touching the file", () => {
  for (const bad of ["", "not-an-address", 'quote"@example.gr', "back\\slash@example.gr", "two@@example.gr", "spa ce@example.gr", "a@b"]) {
    assert.throws(
      () => patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, sendEmailDestinationAddress: bad }),
      /is not a plain e-mail address/,
      `expected ${JSON.stringify(bad)} to be refused`,
    );
  }
});

test("patchWranglerConfig fails loudly on a source with no FORM_EMAIL binding only when the destination address is supplied", () => {
  const noBinding = REAL_WRANGLER_JSONC.replace('"name": "FORM_EMAIL"', '"name": "OTHER_BINDING"');
  assert.throws(
    () => patchWranglerConfig(noBinding, { ...PATCH_PARAMS, sendEmailDestinationAddress: DESTINATION_ADDRESS }),
    /send_email FORM_EMAIL destination_address/,
  );
  // Without the optional input the anchor is not needed — exactly as before this input existed.
  assert.doesNotThrow(() => patchWranglerConfig(noBinding, PATCH_PARAMS));
});

test("plan 62: workersDevOff adds workers_dev and preview_urls false under compatibility_date; nothing else changes", () => {
  const without = patchWranglerConfig(REAL_WRANGLER_JSONC, PATCH_PARAMS);
  assert.equal(hasWorkersDevOff(without), false);
  const off = patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, workersDevOff: true });
  assert.equal(hasWorkersDevOff(off), true);
  const parsed = JSON.parse(stripLineComments(off.replace(/\r\n/g, "\n"))) as Record<string, unknown>;
  assert.equal(parsed.workers_dev, false);
  assert.equal(parsed.preview_urls, false);
  const added = off.split(/\r?\n/).filter((line) => !without.split(/\r?\n/).includes(line));
  assert.equal(added.length, 3, "one comment line and the two settings");
  assert.equal(patchWranglerConfig(REAL_WRANGLER_JSONC, { ...PATCH_PARAMS, workersDevOff: false }), without);
});

test("plan 62: withWorkersDevOff is idempotent, keeps CRLF, and sets an existing true to false in place", () => {
  const crlf = REAL_WRANGLER_JSONC.replace(/\r?\n/g, "\r\n");
  const once = withWorkersDevOff(crlf);
  assert.equal(withWorkersDevOff(once), once);
  assert.ok(!/[^\r]\n/.test(once), "every line still ends in CRLF");
  const explicit = REAL_WRANGLER_JSONC.replace(/("compatibility_date"[^\n]*\n)/, '$1  "workers_dev": true,\n');
  const fixed = withWorkersDevOff(explicit);
  assert.equal((fixed.match(/"workers_dev"/g) ?? []).length, 1, "not added twice");
  assert.equal(hasWorkersDevOff(fixed), true);
  assert.throws(() => withWorkersDevOff('{ "name": "x" }'), /compatibility_date/);
});

// RS-UX-FIX-06: the form destination's precedence.
test("chooseFormDestination: recipient, else a real destination kept, else the contact e-mail, else the placeholder stays", () => {
  const placeholder = "info@example-client-domain.gr";
  assert.equal(chooseFormDestination("info@by-hand.gr", { recipient: "forms@x.gr", contactEmail: "info@x.gr" }), "forms@x.gr", "a: the recipient wins over a kept address");
  assert.equal(chooseFormDestination(placeholder, { recipient: " forms@x.gr ", contactEmail: "info@x.gr" }), "forms@x.gr", "a: trimmed");
  assert.equal(chooseFormDestination("info@by-hand.gr", { contactEmail: "info@x.gr" }), null, "b: a real destination is left untouched");
  assert.equal(chooseFormDestination(placeholder, { contactEmail: "info@x.gr" }), "info@x.gr", "c: the contact e-mail");
  assert.equal(chooseFormDestination("", { contactEmail: "info@x.gr" }), "info@x.gr", "c: an empty destination counts as none");
  assert.equal(chooseFormDestination(placeholder, {}), null, "d: nothing to write");
  assert.equal(chooseFormDestination(placeholder, { contactEmail: "no good" }), null, "d: an unusable contact e-mail is skipped");
  assert.equal(chooseFormDestination(null, { contactEmail: "info@x.gr" }), null, "a file without the binding gets nothing from the contact e-mail");
  assert.equal(chooseFormDestination(null, { recipient: "forms@x.gr" }), "forms@x.gr", "a typed recipient is still asked for (and then refused by the patch)");
});

test("chooseFormDestination: the address this editor wrote before is replaceable, a hand-set one with another record is not", () => {
  const written = "forms@x.gr";
  assert.equal(chooseFormDestination(written, { contactEmail: "info@x.gr" }, written), "info@x.gr", "recipient cleared: the contact e-mail takes over");
  assert.equal(chooseFormDestination("INFO@x.gr", { contactEmail: "new@x.gr" }, "info@x.gr"), "new@x.gr", "contact e-mail changed: the new one (case aside)");
  assert.equal(chooseFormDestination("by-hand@x.gr", { contactEmail: "info@x.gr" }, written), null, "hand-set, the record names another address: kept");
  assert.equal(chooseFormDestination("by-hand@x.gr", { contactEmail: "info@x.gr" }, null), null, "hand-set, no record: kept");
  assert.equal(chooseFormDestination(written, {}, written), null, "nothing to write from: the file stays");
  assert.equal(chooseFormDestination(written, { recipient: "other@x.gr" }, written), "other@x.gr", "a recipient still wins");
});

test("isPlaceholderDestination: the engine's placeholder domain and an empty value, nothing else", () => {
  assert.equal(isPlaceholderDestination("info@example-client-domain.gr"), true);
  assert.equal(isPlaceholderDestination("Other@Example-Client-Domain.gr"), true);
  assert.equal(isPlaceholderDestination(""), true);
  assert.equal(isPlaceholderDestination("info@clinic.gr"), false);
});

test("the engine's own wrangler.jsonc holds the placeholder destination", { skip: SITE_WRANGLER_SKIP }, () => {
  assert.equal(isPlaceholderDestination(readFormDestination(REAL_WRANGLER_JSONC)), true);
});

test("withFormDestination changes the FORM_EMAIL address only and refuses anything that is not a plain address", { skip: SITE_WRANGLER_SKIP }, () => {
  const patched = withFormDestination(REAL_WRANGLER_JSONC, "forms@clinic.gr");
  assert.equal(readFormDestination(patched), "forms@clinic.gr");
  // AUD-05-a-002: the destination and vars.FORM_EMAIL_TO, and nothing else.
  assert.equal(
    patched,
    REAL_WRANGLER_JSONC.replace(/("destination_address"\s*:\s*")[^"]*"/, '$1forms@clinic.gr"').replace(/("FORM_EMAIL_TO"\s*:\s*")[^"]*"/, '$1forms@clinic.gr"'),
  );
  for (const bad of ["", "a b@x.gr", 'a"b@x.gr', "x@@y.gr", "x@y", "x\\@y.gr"]) {
    assert.throws(() => withFormDestination(REAL_WRANGLER_JSONC, bad), /not a plain e-mail address/);
  }
});
