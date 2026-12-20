import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { redact } from "./redact";
import { EXIT_NOT_STARTED, EXIT_TIMED_OUT, runCommand } from "./run-command";

/**
 * The real runner (plan 35 WP1), exercised with this machine's own `node` as the program — a local process, no
 * network, no git or gh.
 */

const NODE = process.execPath;

test("runs the program without a shell: arguments arrive verbatim, cwd is honoured, exit code and output returned", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "restoria-run-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tricky = 'a b & echo injected | "quoted" $HOME %PATH%';
  const result = await runCommand({
    command: NODE,
    args: ["-e", "console.log(JSON.stringify([process.argv[1], process.cwd()])); process.exit(3)", tricky],
    cwd: dir,
    purpose: "test",
  });
  assert.equal(result.exitCode, 3);
  assert.equal(result.timedOut, false);
  const [arg, cwd] = JSON.parse(result.stdout) as [string, string];
  assert.equal(arg, tricky, "no shell interpreted the argument");
  assert.equal(realpathSync(cwd), realpathSync(dir));
});

test("stdinSecret reaches the program on stdin only, and is registered for redaction", async () => {
  const secret = "stdin-secret-value-0123456789";
  const result = await runCommand({
    command: NODE,
    args: ["-e", "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(s.length, process.argv.length, Object.values(process.env).includes(s)))"],
    purpose: "test",
    stdinSecret: secret,
  });
  assert.equal(result.exitCode, 0, result.stderr);
  assert.equal(result.stdout.trim(), `${secret.length} 1 false`, "the secret came on stdin, not in argv or env");
  assert.equal(redact(`value ${secret}`), "value ***");
});

test("no prompt can hang a run: stdin is closed and git/gh prompts are disabled", async () => {
  const result = await runCommand({
    command: NODE,
    args: ["-e", "process.stdin.resume();process.stdin.on('end',()=>console.log(process.env.GIT_TERMINAL_PROMPT, process.env.GH_PROMPT_DISABLED))"],
    purpose: "test",
    timeoutMs: 10_000,
  });
  assert.equal(result.stdout.trim(), "0 1");
});

test("a run past its timeout is killed and reported as timed out", async () => {
  const started = Date.now();
  const result = await runCommand({ command: NODE, args: ["-e", "setTimeout(() => {}, 20000)"], purpose: "test", timeoutMs: 300 });
  assert.equal(result.timedOut, true);
  assert.equal(result.exitCode, EXIT_TIMED_OUT);
  assert.ok(Date.now() - started < 10_000);
});

test("a timed-out run is answered at once even when a process it started still holds the output pipes", async () => {
  // Like git's helpers (git-remote-https, a credential helper): a grandchild that inherits stdout/stderr.
  const grandchild = "setTimeout(() => {}, 8000)";
  const program = `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(grandchild)}], { stdio: ["ignore", "inherit", "inherit"], detached: true }); setTimeout(() => {}, 20000)`;
  const started = Date.now();
  const result = await runCommand({ command: NODE, args: ["-e", program], purpose: "test", timeoutMs: 500 });
  assert.equal(result.timedOut, true);
  assert.equal(result.exitCode, EXIT_TIMED_OUT);
  assert.ok(Date.now() - started < 4_000, `answered after ${Date.now() - started} ms`);
});

test("a missing program is exit code 127, never a throw", async () => {
  const result = await runCommand({ command: "restoria-no-such-program-xyz", args: [], purpose: "test" });
  assert.equal(result.exitCode, EXIT_NOT_STARTED);
  assert.match(result.stderr, /ENOENT/);
});
