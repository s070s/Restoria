import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDeploy, type SiteDeploy } from "./deploy-settings";
import { isSampleSite, isThrowawaySample, PROSPECT_SLUG_PREFIX, SAMPLE_NAME_PREFIX } from "./sample-site";

/** Which sites are a prospect's throwaway sample (plan 40, F6): the rule the GitHub backup skips them by. */

const SHA = "0123456789abcdef0123456789abcdef01234567";
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";

const SAMPLE = { slug: "prospect-eleni-ioannidou", displayName: "Δείγμα — Δρ. Ελένη Ιωαννίδου" };

/** A deploy block parsed as `site.json` holds it. */
function deployOf(block: Record<string, unknown>): SiteDeploy {
  const parsed = parseDeploy({ mode: "operator", ...block });
  assert.ok(parsed, "a valid block");
  return parsed;
}

const PUBLISHED = deployOf({
  github: { repo: "RestoriaTest03Oct/prospect-eleni", lastPublishedSha: SHA },
  cloudflare: { accountId: ACCOUNT, workerName: "prospect-eleni", buildTriggerId: "trigger-1" },
  url: "https://prospect-eleni.example.workers.dev",
});
const BACKED_UP_ONLY = deployOf({ github: { repo: "RestoriaTest03Oct/prospect-eleni", backupBranch: "restoria-draft" } });

test("the two names that mark a sample are the sample maker's own", () => {
  assert.equal(PROSPECT_SLUG_PREFIX, "prospect-");
  assert.equal(SAMPLE_NAME_PREFIX, "Δείγμα — ");
});

test("a sample is a prospect- folder named «Δείγμα — …»: both together, nothing less", () => {
  assert.equal(isSampleSite(SAMPLE), true);
  assert.equal(isSampleSite({ slug: "prospect-eleni", displayName: "Ελένη Ιωαννίδου" }), false, "a real site that happens to have the folder name");
  assert.equal(isSampleSite({ slug: "dr-eleni", displayName: "Δείγμα — Ελένη" }), false, "named like a sample, but not made by the sample maker");
  assert.equal(isSampleSite({ slug: "prospect-eleni", displayName: "Μετονομάστηκε" }), false, "renamed: an ordinary site from then on");
});

test("a sample is thrown away (and not backed up) until it is published", () => {
  assert.equal(isThrowawaySample(SAMPLE, null), true, "no deploy block at all");
  assert.equal(isThrowawaySample(SAMPLE, BACKED_UP_ONLY), true, "an old backup repository does not make it a published site");
  assert.equal(isThrowawaySample(SAMPLE, PUBLISHED), false, "published: it is the client's real site now");
});

test("an ordinary site is never a throwaway sample, published or not", () => {
  assert.equal(isThrowawaySample({ slug: "dr-eleni", displayName: "Δρ. Ελένη" }, null), false);
  assert.equal(isThrowawaySample({ slug: "prospect-eleni", displayName: "Ελένη" }, null), false);
});
