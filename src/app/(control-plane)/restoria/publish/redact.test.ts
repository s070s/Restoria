import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { siteErrorResponse } from "../lib/route-guards";
import { SiteError } from "../lib/site-error";
import { appendAudit, auditCalls, auditedRunner } from "./audit";
import { auditAction } from "./audit-actions";
import { cloudflareClient, githubClient, type HttpFetch } from "./http";
import { makePlan } from "./plan";
import { containsSecret, redact, redactedMessage, REDACTED, registerSecret } from "./redact";
import type { PublishCommandRunner } from "./run-command";
import { readSecrets, writeSecrets } from "./secrets";

/**
 * The one redaction (plan 35, DESIGN §2): unit rules, then the acceptance test the design names — a fake token
 * planted in the secrets file never appears in a log line, an audit line, a plan or an error, whatever the
 * providers answer.
 */

test("redact hides registered secrets and credential shapes, deep in objects, without changing the input", () => {
  registerSecret("registered-secret-123456");
  registerSecret("short");
  const input = {
    text: "value registered-secret-123456 and short",
    header: "Authorization: Bearer abc.def-ghi",
    url: "https://user:pa55word@example.com/repo.git and ?access_token=xyz",
    gh: "ghp_abcdefghijklmnopqrstuvwxyz0123 github_pat_11ABCDEFG0123456789_abcdefghijklmnop",
    key: "-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----",
    nested: [{ cloudflareApiToken: "anything", deployTokenId: "tok-id-1", password: "p" }],
    count: 3,
  };
  const copy = structuredClone(input);
  const out = redact(input);
  assert.deepEqual(input, copy, "the input is not changed");
  assert.equal(out.text, `value ${REDACTED} and short`, "a registered secret is hidden; a short value is never registered");
  assert.equal(out.header, `Authorization: Bearer ${REDACTED}`);
  assert.equal(out.url, `https://${REDACTED}@example.com/repo.git and ?access_token=${REDACTED}`);
  assert.equal(out.gh, `${REDACTED} ${REDACTED}`);
  assert.equal(out.key, REDACTED);
  assert.deepEqual(out.nested, [{ cloudflareApiToken: REDACTED, deployTokenId: "tok-id-1", password: REDACTED }]);
  assert.equal(out.count, 3);
  assert.equal(containsSecret({ deployTokenId: "tok-id-1", repo: "o/r" }), false);
  assert.equal(containsSecret({ note: "registered-secret-123456" }), true);
  assert.equal(containsSecret({ apiToken: "x" }), true);
});

function tempEnv(t: TestContext, name: string, value: string): void {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });
}

test("redact hides a Brevo API key by its xkeysib- prefix, registered or not", () => {
  const key = "xkeysib-0123456789abcdef0123456789abcdef-AbCdEfGh12345678";
  assert.equal(redact(`Brevo said no to ${key}.`), `Brevo said no to ${REDACTED}.`);
  assert.equal(redact("the word xkeysib- alone stays"), "the word xkeysib- alone stays");
});

test("a planted fake token never appears in a log, an audit line, a plan or an error", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-leak-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  tempEnv(t, "RESTORIA_SECRETS_FILE", join(base, "secrets.json"));
  tempEnv(t, "RESTORIA_AUDIT_DIR", join(base, "audit"));
  const planted = "cf-PLANTED-fake-token-7f3a9c1e5b2d8046";
  await writeSecrets({ cloudflareApiToken: "placeholder-token-aaaaaaaaaaaaaaaa", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" });
  writeFileSync(join(base, "secrets.json"), JSON.stringify({ cloudflareApiToken: planted, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" }));

  const logged: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    t.mock.method(console, method, (...args: unknown[]) => logged.push(args.map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : JSON.stringify(arg) ?? String(arg))).join(" ")));
  }

  const token = (await readSecrets())!.cloudflareApiToken;
  assert.equal(token, planted);

  // Providers that echo the token back in every way they could: error messages, a body, a header.
  const echo: HttpFetch = async (url, init) => {
    const auth = (init.headers as Record<string, string>).Authorization;
    if (url.includes("/fail")) {
      return new Response(JSON.stringify({ success: false, errors: [{ code: 1000, message: `bad ${auth} ${planted}` }], messages: [], result: null }), { status: 500 });
    }
    if (url.includes("/gh-fail")) return new Response(JSON.stringify({ message: `Bad credentials ${planted}` }), { status: 401 });
    throw new Error(`connect ECONNREFUSED while sending ${auth}`);
  };
  const errors: unknown[] = [];
  const cf = cloudflareClient({ token, fetch: echo, onCall: auditCalls("dr-leak", "provision", "P0") });
  const gh = githubClient({ token: planted, fetch: async (url, init) => echo(`${url}/gh-fail`, init), onCall: auditCalls("dr-leak", "provision", "P0") });
  for (const run of [() => cf.get("/accounts/x/fail"), () => cf.get("/accounts/x/network"), () => gh.get("/user")]) {
    try {
      await run();
    } catch (err) {
      errors.push(err);
    }
  }
  assert.equal(errors.length, 3);

  // Errors as the routes answer them, and an unexpected error the route logs.
  const bodies: string[] = [];
  for (const err of errors) {
    assert.ok(err instanceof SiteError);
    bodies.push(JSON.stringify({ message: err.message, details: err.details }));
    bodies.push(await siteErrorResponse(err).text());
  }
  await siteErrorResponse(new Error(`unexpected ${planted}`)).text();

  // Audit lines from a command run with the token on stdin, and a free-text detail.
  // The runner acts as the settings' account: gh answers its key (never in the log), the command carries it in GH_TOKEN.
  const ghKey = "gh-ACCOUNT-KEY-planted-5d8e1a7c3b9f2046";
  const seen: Array<Record<string, string> | undefined> = [];
  const fake: PublishCommandRunner = async (command) => {
    seen.push(command.env);
    if (command.args[0] === "auth") return { stdout: `${ghKey}\n`, stderr: "", exitCode: 0, timedOut: false };
    return { stdout: planted, stderr: planted, exitCode: 1, timedOut: false };
  };
  const run = auditedRunner("dr-leak", "provision", fake, "P5");
  await run({ command: "gh", args: ["secret", "set", "CLOUDFLARE_API_TOKEN"], purpose: "set the secret", stdinSecret: planted });
  assert.equal(seen.at(-1)?.GH_TOKEN, ghKey);

  appendAudit("dr-leak", { operation: "provision", action: auditAction.stepStarted(), ok: true, detail: `copied ${planted}` });

  // A plan whose step text came from a provider answer.
  const plan = makePlan("provision", "dr-leak", [{ id: "P3", title: "Κλειδί", state: "exists", detail: `token ${planted}` }], [`warning ${planted}`]);

  const audit = readFileSync(join(base, "audit", "dr-leak.jsonl"), "utf8");
  const everything = [...logged, ...bodies, audit, JSON.stringify(plan)].join("\n");
  assert.ok(audit.split("\n").filter(Boolean).length >= 5, "the audit log was written");
  assert.ok(!everything.includes(planted), "the planted token leaked");
  assert.ok(!everything.includes(ghKey), "the account key leaked");
  assert.ok(!everything.includes(planted.slice(0, 16)), "a prefix of the planted token leaked");
});

test("CP-PUBLISH-14: redactedMessage is what a log line says about a caught error: its message, every secret hidden", () => {
  registerSecret("logged-secret-abcdef123456");
  assert.equal(redactedMessage(new Error("provider said logged-secret-abcdef123456 and ghp_abcdefghijklmnopqrstuvwxyz0123")), `provider said ${REDACTED} and ${REDACTED}`);
  assert.equal(redactedMessage("plain logged-secret-abcdef123456"), `plain ${REDACTED}`);
});
