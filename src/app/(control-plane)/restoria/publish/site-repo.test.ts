import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { githubClient, type HttpFetch } from "./http";
import { ensureSiteRepo, findSiteRepo, SECURITY_ALERTS_WARNING } from "./site-repo";

/**
 * The site repository `<org>/<slug>` (plan 35 P4, reused by the WP9 backup) against a scripted fake `fetch`:
 * no real GitHub call is made.
 */

const TOKEN = "gho_FAKEsiteRepoToken0123456789abcdefABCD";
const ORG = "RestoriaTest03Oct";
const SLUG = "dr-dokimi";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function repoBody(isPrivate = true): Record<string, unknown> {
  return { id: 4242, name: SLUG, full_name: `${ORG}/${SLUG}`, private: isPrivate, default_branch: "main", owner: { login: ORG, id: 9001 } };
}

function scripted(answers: Response[]): { fetch: HttpFetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetch: HttpFetch = async (url, init) => {
    calls.push({ method: init.method ?? "GET", url, body: typeof init.body === "string" ? JSON.parse(init.body) : undefined });
    const next = answers.shift();
    if (!next) throw new Error(`unexpected call ${url}`);
    return next;
  };
  return { fetch, calls };
}

test("findSiteRepo: the repository with its ids, or null when GitHub answers 404", async () => {
  const found = scripted([json(repoBody())]);
  assert.deepEqual(await findSiteRepo(githubClient({ token: TOKEN, fetch: found.fetch, readOnly: true }), ORG, SLUG), {
    fullName: `${ORG}/${SLUG}`,
    owner: ORG,
    name: SLUG,
    id: 4242,
    ownerId: 9001,
    defaultBranch: "main",
  });
  assert.equal(found.calls[0].url, `https://api.github.com/repos/${ORG}/${SLUG}`);
  const missing = scripted([json({ message: "Not Found" }, 404)]);
  assert.equal(await findSiteRepo(githubClient({ token: TOKEN, fetch: missing.fetch, readOnly: true }), ORG, SLUG), null);
});

/** GitHub's answer to the two security switches: 204, no body. */
function noContent(): Response {
  return new Response(null, { status: 204 });
}

test("ensureSiteRepo: a new repository gets GitHub's vulnerability alerts and automated security fixes", async () => {
  const { fetch, calls } = scripted([json({ message: "Not Found" }, 404), json(repoBody(), 201), noContent(), noContent()]);
  const result = await ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG);
  assert.equal(result.securityWarning, undefined);
  assert.deepEqual(
    calls.slice(2).map((call) => `${call.method} ${call.url}`),
    [`PUT https://api.github.com/repos/${ORG}/${SLUG}/vulnerability-alerts`],
  );
});

test("ensureSiteRepo: alerts GitHub refuses only warn; the repository is still answered", async () => {
  const { fetch } = scripted([json({ message: "Not Found" }, 404), json(repoBody(), 201), json({ message: "Resource not accessible by integration" }, 403)]);
  const result = await ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG);
  assert.equal(result.created, true);
  assert.equal(result.repo.fullName, `${ORG}/${SLUG}`);
  assert.equal(result.securityWarning, SECURITY_ALERTS_WARNING);
});

test("ensureSiteRepo: creates a private, empty repository under the organisation", async () => {
  const { fetch, calls } = scripted([json({ message: "Not Found" }, 404), json(repoBody(), 201), noContent(), noContent()]);
  const result = await ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG);
  assert.equal(result.created, true);
  assert.equal(result.repo.id, 4242);
  assert.equal(calls[1].method, "POST");
  assert.equal(calls[1].url, `https://api.github.com/orgs/${ORG}/repos`);
  assert.deepEqual(calls[1].body, {
    name: SLUG,
    private: true,
    description: `Restoria site ${SLUG}`,
    has_issues: false,
    has_projects: false,
    has_wiki: false,
    auto_init: false,
  });
});

test("ensureSiteRepo: an existing repository is answered as it is, nothing created", async () => {
  const { fetch, calls } = scripted([json(repoBody())]);
  const result = await ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG);
  assert.equal(result.created, false);
  assert.deepEqual(calls.map((call) => call.method), ["GET"]);
});

test("ensureSiteRepo: created meanwhile (422) is read back instead of failing", async () => {
  const { fetch } = scripted([json({ message: "Not Found" }, 404), json({ message: "name already exists on this account" }, 422), json(repoBody())]);
  const result = await ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG);
  assert.equal(result.created, false);
  assert.equal(result.repo.fullName, `${ORG}/${SLUG}`);
});

test("a public repository by that name is refused, never published to", async () => {
  const { fetch } = scripted([json(repoBody(false))]);
  try {
    await ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG);
    assert.fail("expected a refusal");
  } catch (err) {
    assert.ok(err instanceof SiteError);
    assert.equal(err.code, "provider_error");
    assert.match(err.message, /δημόσιο/);
  }
});

test("ensureSiteRepo: create answered 403 is the GitHub key's refusal, with no token shown and nothing retried", async () => {
  const { fetch, calls } = scripted([json({ message: "Not Found" }, 404), json({ message: `Resource not accessible by personal access token ${TOKEN}` }, 403)]);
  await assert.rejects(
    () => ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG),
    (err: unknown) => {
      assert.ok(err instanceof SiteError);
      assert.equal(err.code, "provider_auth");
      assert.equal(err.details.status, 403);
      assert.ok(!`${err.message} ${JSON.stringify(err.details)}`.includes(TOKEN));
      return true;
    },
  );
  assert.deepEqual(calls.map((call) => call.method), ["GET", "POST"]);
});

test("ensureSiteRepo: create answered 502 is a provider error worth retrying, with no token shown", async () => {
  const { fetch, calls } = scripted([json({ message: "Not Found" }, 404), json({ message: `Bad Gateway ${TOKEN}` }, 502)]);
  await assert.rejects(
    () => ensureSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, SLUG),
    (err: unknown) => {
      assert.ok(err instanceof SiteError);
      assert.equal(err.code, "provider_error");
      assert.equal(err.details.status, 502);
      assert.ok(!`${err.message} ${JSON.stringify(err.details)}`.includes(TOKEN));
      assert.ok(!err.message.includes("δεν θα βοηθήσει"), "a 5xx is not said to be a lasting refusal");
      return true;
    },
  );
  // Neither answer reads as «created meanwhile»: no read-back, no security-alert call.
  assert.deepEqual(calls.map((call) => call.method), ["GET", "POST"]);
});

test("a dry run (readOnly client) never creates: the POST is refused before it is sent", async () => {
  const { fetch, calls } = scripted([json({ message: "Not Found" }, 404)]);
  await assert.rejects(() => ensureSiteRepo(githubClient({ token: TOKEN, fetch, readOnly: true }), ORG, SLUG), /read-only/);
  assert.deepEqual(calls.map((call) => call.method), ["GET"]);
});

test("an invalid slug never reaches GitHub", async () => {
  const { fetch, calls } = scripted([]);
  await assert.rejects(() => findSiteRepo(githubClient({ token: TOKEN, fetch }), ORG, "../etc"), SiteError);
  assert.equal(calls.length, 0);
});
