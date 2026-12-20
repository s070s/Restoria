import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import { registerSecret } from "./redact";
import { GH_CREDENTIAL_ARGS, type PublishCommand, type PublishCommandResult, type PublishCommandRunner } from "./run-command";
import { siteRepoDir } from "./publish-checkout";
import { readFormDestination } from "../provisioning/wrangler-config";
import { applyFormDestination } from "./publish-checkout";
import { onlyGitAndGh, patchWorkingCopyWrangler, runGit, seedSiteFiles } from "./working-copy";

/**
 * The site's working copy helpers (plan 35 P6/A3) with a fake command runner and temp folders; the full seed on
 * real git is covered by `provision.test.ts`.
 */

function temp(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-wc-"));
  const previous = process.env.RESTORIA_REPOS_DIR;
  process.env.RESTORIA_REPOS_DIR = join(base, "repos");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return base;
}

function recorder(result: Partial<PublishCommandResult> = {}): { run: PublishCommandRunner; ran: PublishCommand[] } {
  const ran: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    ran.push(command);
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false, ...result };
  };
  return { run, ran };
}

async function refusal(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

test("onlyGitAndGh: npm, npx and wrangler are refused before they start", async () => {
  const { run, ran } = recorder();
  const guarded = onlyGitAndGh(run);
  for (const program of ["npx", "npm", "wrangler", "cmd", "powershell"]) {
    const err = await refusal(() => guarded({ command: program, args: ["wrangler", "deploy"], purpose: "test" }));
    assert.equal(err.code, "invalid_request");
  }
  await guarded({ command: "git", args: ["status"], purpose: "test" });
  await guarded({ command: "gh", args: ["auth", "token"], purpose: "test" });
  assert.deepEqual(ran.map((command) => command.command), ["git", "gh"]);
});

test("runGit: a failed push is `provider_error`, a failed local command `io_error`; error output is redacted", async () => {
  const secret = "ghs_pushSecretToken0123456789abcdefABCD";
  registerSecret(secret);
  const { run } = recorder({ exitCode: 128, stderr: `remote: denied\nfatal: https://x:${secret}@github.com/o/r.git` });
  const push = await refusal(() => runGit(run, { command: "git", args: [...GH_CREDENTIAL_ARGS, "push", "-u", "origin", "main"], purpose: "push" }));
  assert.equal(push.code, "provider_error");
  assert.equal(JSON.stringify(push.details).includes(secret), false);
  const local = await refusal(() => runGit(run, { command: "git", args: ["commit", "-m", "x"], purpose: "commit" }));
  assert.equal(local.code, "io_error");
  assert.equal(local.details.exitCode, 128);
  assert.equal(JSON.stringify(local.details).includes(secret), false);
});

test("runGit: fetching, cloning and pushing get a longer timeout; the answer is the trimmed output", async () => {
  const { run, ran } = recorder({ stdout: "abc123\n" });
  assert.equal(await runGit(run, { command: "git", args: ["rev-parse", "HEAD"], purpose: "x" }), "abc123");
  await runGit(run, { command: "git", args: ["push", "origin", "main"], purpose: "x" });
  assert.equal(ran[0].timeoutMs, undefined);
  assert.equal(ran[1].timeoutMs, 10 * 60 * 1000);
});

test("seedSiteFiles: content/ replaced except the engine's sample sites, public/images merged (an engine image is never deleted)", (t) => {
  const base = temp(t);
  const site = join(base, "site");
  const repo = join(base, "repo");
  const files: Record<string, string> = {
    [join(site, "content", "content.json")]: "site\n",
    [join(site, "content", "media", "photo.jpg")]: "photo",
    [join(site, "public", "images", "new.jpg")]: "new",
    [join(site, "site.json")]: "{}",
    [join(repo, "content", "content.json")]: "engine\n",
    [join(repo, "content", "media", "engine.jpg")]: "engine media",
    [join(repo, "content", "examples", "doctor.content.json")]: "{}\n",
    [join(repo, "public", "images", "engine.jpg")]: "engine image",
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  }
  seedSiteFiles(site, repo);
  assert.equal(readFileSync(join(repo, "content", "content.json"), "utf8"), "site\n");
  assert.equal(existsSync(join(repo, "content", "media", "photo.jpg")), true);
  assert.equal(existsSync(join(repo, "content", "media", "engine.jpg")), false);
  assert.equal(existsSync(join(repo, "content", "examples", "doctor.content.json")), true, "the build type-checks tests that import it");
  assert.equal(existsSync(join(repo, "public", "images", "new.jpg")), true);
  assert.equal(existsSync(join(repo, "public", "images", "engine.jpg")), true);
  assert.equal(existsSync(join(repo, "site.json")), false);
});

test("seedSiteFiles: a temp file of a stopped write is never copied (AUD-17-a-003)", (t) => {
  const base = temp(t);
  const site = join(base, "site");
  const repo = join(base, "repo");
  const files: Record<string, string> = {
    [join(site, "content", "content.json")]: "site\n",
    [join(site, "content", "content.json.tmp-1-abcdef01")]: "half",
    [join(site, "content", "media", "a.png")]: "png",
    [join(site, "content", "media", "a.png.tmp-1-abcdef02")]: "half",
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  }
  seedSiteFiles(site, repo);
  assert.equal(existsSync(join(repo, "content", "media", "a.png")), true);
  assert.equal(existsSync(join(repo, "content", "content.json.tmp-1-abcdef01")), false);
  assert.equal(existsSync(join(repo, "content", "media", "a.png.tmp-1-abcdef02")), false);
});

test("siteRepoDir: an invalid slug never becomes a path", (t) => {
  temp(t);
  assert.throws(() => siteRepoDir("../outside"), SiteError);
  assert.throws(() => siteRepoDir("dr.a"), SiteError);
});

// RS-UX-FIX-06: the contact form's recipient. The engine's file keeps the placeholder `info@example-client-domain.gr`.
const PLACEHOLDER_WRANGLER = readFileSync(join(import.meta.dirname, "test-fixtures", "dr-deigmatias.wrangler.jsonc"), "utf8");
const HAND_SET_WRANGLER = PLACEHOLDER_WRANGLER.replace("info@example-client-domain.gr", "info@set-by-hand.gr");

/** A working copy with `wrangler.jsonc` and a document holding the two addresses a site can give the form. */
function formCopy(t: TestContext, wrangler: string, addresses: { recipient?: string; contactEmail?: string }): string {
  const dir = join(temp(t), "copy");
  mkdirSync(join(dir, "content"), { recursive: true });
  writeFileSync(join(dir, "wrangler.jsonc"), wrangler);
  const document = {
    contact: addresses.contactEmail === undefined ? {} : { email: addresses.contactEmail },
    integrations: { formDelivery: addresses.recipient === undefined ? {} : { recipient: addresses.recipient } },
  };
  writeFileSync(join(dir, "content", "content.json"), JSON.stringify(document));
  return dir;
}

function destinationOf(dir: string): string | null {
  return readFormDestination(readFileSync(join(dir, "wrangler.jsonc"), "utf8"));
}

function formAddressesOfCopy(dir: string) {
  return JSON.parse(readFileSync(join(dir, "content", "content.json"), "utf8")) as { contact: { email?: string }; integrations: { formDelivery: { recipient?: string } } };
}

test("patchWorkingCopyWrangler (a): the site's «Παραλήπτης φόρμας» is written, over a destination set by hand and over the contact e-mail", (t) => {
  const dir = formCopy(t, HAND_SET_WRANGLER, { recipient: "forms@clinic.gr", contactEmail: "info@clinic.gr" });
  patchWorkingCopyWrangler(dir, { slug: "dr-new", formAddresses: { recipient: "forms@clinic.gr", contactEmail: "info@clinic.gr" } });
  assert.equal(destinationOf(dir), "forms@clinic.gr");
});

test("patchWorkingCopyWrangler (b): no recipient and a real destination already in the file: the file's destination stays untouched", (t) => {
  const dir = formCopy(t, HAND_SET_WRANGLER, { contactEmail: "info@clinic.gr" });
  patchWorkingCopyWrangler(dir, { slug: "dr-new", formAddresses: { contactEmail: "info@clinic.gr" } });
  assert.equal(destinationOf(dir), "info@set-by-hand.gr");
});

test("patchWorkingCopyWrangler (c): no recipient, the placeholder in the file and a contact e-mail: the contact e-mail is written", (t) => {
  const dir = formCopy(t, PLACEHOLDER_WRANGLER, { contactEmail: "info@clinic.gr" });
  patchWorkingCopyWrangler(dir, { slug: "dr-new", formAddresses: { contactEmail: "info@clinic.gr" } });
  assert.equal(destinationOf(dir), "info@clinic.gr");
});

test("patchWorkingCopyWrangler (d): no recipient, no contact e-mail: the placeholder stays", (t) => {
  const dir = formCopy(t, PLACEHOLDER_WRANGLER, {});
  patchWorkingCopyWrangler(dir, { slug: "dr-new", formAddresses: {} });
  assert.equal(destinationOf(dir), "info@example-client-domain.gr");
  patchWorkingCopyWrangler(dir, { slug: "dr-new" });
  assert.equal(destinationOf(dir), "info@example-client-domain.gr", "a caller that names no addresses changes nothing");
});

test("patchWorkingCopyWrangler: a recipient that is not a plain address stops the publish with its own sentence; the file is left as it was", (t) => {
  const dir = formCopy(t, PLACEHOLDER_WRANGLER, {});
  for (const recipient of ["not an address", 'a"b@clinic.gr', "two@@clinic.gr"]) {
    assert.throws(
      () => patchWorkingCopyWrangler(dir, { slug: "dr-new", formAddresses: { recipient } }),
      (err) =>
        err instanceof SiteError &&
        err.status === 500 &&
        err.message.includes("Παραλήπτης φόρμας") &&
        // UXF-34 review M2: the field sits in «Φόρμες» → «Φόρμα επικοινωνίας» now, not in the contact card.
        err.message.includes("«Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Φόρμα επικοινωνίας»") &&
        !err.message.includes("Επικοινωνία & ωράριο"),
    );
  }
  assert.equal(destinationOf(dir), "info@example-client-domain.gr");
});

test("patchWorkingCopyWrangler: an unusable contact e-mail is skipped, not an error (it was never asked for)", (t) => {
  const dir = formCopy(t, PLACEHOLDER_WRANGLER, { contactEmail: "not an address" });
  patchWorkingCopyWrangler(dir, { slug: "dr-new", formAddresses: { contactEmail: "not an address" } });
  assert.equal(destinationOf(dir), "info@example-client-domain.gr");
});

test("applyFormDestination: the four cases read the working copy's own document (a later publish)", (t) => {
  const recipient = formCopy(t, HAND_SET_WRANGLER, { recipient: "  forms@clinic.gr ", contactEmail: "info@clinic.gr" });
  assert.notEqual(applyFormDestination(recipient), null);
  assert.equal(destinationOf(recipient), "forms@clinic.gr", "the typed recipient, trimmed, wins over a kept address");
  assert.equal(applyFormDestination(recipient), null, "nothing more to write the second time");

  const kept = formCopy(t, HAND_SET_WRANGLER, { contactEmail: "info@clinic.gr" });
  assert.equal(applyFormDestination(kept), null);
  assert.equal(destinationOf(kept), "info@set-by-hand.gr");

  const contact = formCopy(t, PLACEHOLDER_WRANGLER, { contactEmail: "info@clinic.gr" });
  assert.notEqual(applyFormDestination(contact), null);
  assert.equal(destinationOf(contact), "info@clinic.gr");

  const none = formCopy(t, PLACEHOLDER_WRANGLER, {});
  assert.equal(applyFormDestination(none), null);
  assert.equal(destinationOf(none), "info@example-client-domain.gr");
  assert.equal(formAddressesOfCopy(none).integrations.formDelivery.recipient, undefined, "the document is never touched");
});

test("applyFormDestination: the address written before is replaceable (cleared recipient, changed contact e-mail), a hand-set one is kept; the address written is returned", (t) => {
  const written = formCopy(t, PLACEHOLDER_WRANGLER.replace("info@example-client-domain.gr", "forms@clinic.gr"), { contactEmail: "info@clinic.gr" });
  assert.equal(applyFormDestination(written, "forms@clinic.gr"), "info@clinic.gr", "recipient cleared: the contact e-mail");
  assert.equal(destinationOf(written), "info@clinic.gr");
  assert.equal(applyFormDestination(written, "info@clinic.gr"), null, "nothing more");
  writeFileSync(join(written, "content", "content.json"), JSON.stringify({ contact: { email: "new@clinic.gr" }, integrations: { formDelivery: {} } }));
  assert.equal(applyFormDestination(written, "info@clinic.gr"), "new@clinic.gr", "contact e-mail changed");

  const byHand = formCopy(t, HAND_SET_WRANGLER, { contactEmail: "info@clinic.gr" });
  assert.equal(applyFormDestination(byHand, "forms@clinic.gr"), null, "a destination that is not the recorded one stays");
  assert.equal(destinationOf(byHand), "info@set-by-hand.gr");
});

test("AUD-05-a-002: applyFormDestination copies a destination edited by hand into vars.FORM_EMAIL_TO, returns null, and a second call changes nothing", (t) => {
  // The fixture is the live file from before the variable: the engine's variable is added to its `vars`.
  const withVar = HAND_SET_WRANGLER.replace('"vars": {', '"vars": { "FORM_EMAIL_TO": "info@example-client-domain.gr",');
  assert.match(withVar, /"FORM_EMAIL_TO"\s*:\s*"info@example-client-domain\.gr"/, "the copy has the variable");
  const dir = formCopy(t, withVar, { contactEmail: "info@clinic.gr" });
  assert.equal(applyFormDestination(dir), null, "a hand-set address is not recorded as written by the editor");
  const after = readFileSync(join(dir, "wrangler.jsonc"), "utf8");
  assert.match(after, /"FORM_EMAIL_TO"\s*:\s*"info@set-by-hand\.gr"/);
  assert.equal(destinationOf(dir), "info@set-by-hand.gr");
  assert.equal(applyFormDestination(dir), null);
  assert.equal(readFileSync(join(dir, "wrangler.jsonc"), "utf8"), after);
});

test("applyFormDestination: a copy without wrangler.jsonc or without the FORM_EMAIL binding is left alone unless a recipient asks", (t) => {
  const noFile = formCopy(t, PLACEHOLDER_WRANGLER, { recipient: "forms@clinic.gr" });
  rmSync(join(noFile, "wrangler.jsonc"));
  assert.equal(applyFormDestination(noFile), null);

  const noBinding = PLACEHOLDER_WRANGLER.replace('{ "name": "FORM_EMAIL", "destination_address": "info@example-client-domain.gr" }', "");
  const contactOnly = formCopy(t, noBinding, { contactEmail: "info@clinic.gr" });
  assert.equal(applyFormDestination(contactOnly), null, "the contact e-mail alone never breaks a publish");
  const withRecipient = formCopy(t, noBinding, { recipient: "forms@clinic.gr" });
  assert.throws(
    () => applyFormDestination(withRecipient),
    (err) => err instanceof SiteError && err.message.includes("FORM_EMAIL") && !err.message.includes("δεν είναι έγκυρη διεύθυνση"),
    "a valid recipient on a file without the binding says so, not that the address is invalid",
  );
});
