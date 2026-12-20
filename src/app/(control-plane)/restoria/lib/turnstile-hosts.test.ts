import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { parseDeploy } from "./deploy-settings";
import { setTurnstileConfirmed } from "./handover-facts";
import { handoverCommand, handoverSteps, TURNSTILE_STEP_ID, type HandoverFacts } from "./handover";
import { createSite, readSiteDeploy, SiteError, updateSiteDeploy } from "./sites";
import { turnstileHostsOf, turnstileNeededHosts, unconfirmedTurnstileHosts } from "./turnstile-hosts";

/** RS-TURNSTILE-HANDOVER: the hostnames the Turnstile widget must list, the Owner's tick, and the guide's step. */

const URL_ADDRESS = "https://dr-a.example.workers.dev";

test("needed hostnames: the workers.dev address first, then the domain without www; none before the site has either", () => {
  assert.deepEqual(turnstileNeededHosts(null), []);
  assert.deepEqual(turnstileNeededHosts({ url: null, domain: null }), []);
  assert.deepEqual(turnstileNeededHosts({ url: URL_ADDRESS, domain: null }), ["dr-a.example.workers.dev"]);
  assert.deepEqual(turnstileNeededHosts({ url: URL_ADDRESS, domain: "www.Dr-A.gr" }), ["dr-a.example.workers.dev", "dr-a.gr"]);
});

test("needed hostnames: an attached site whose url is its domain still needs its workers.dev address, once", () => {
  const cloudflare = { workerName: "dr-a", subdomain: "Example" };
  assert.deepEqual(turnstileNeededHosts({ url: "https://dr-a.gr", domain: "dr-a.gr", cloudflare }), ["dr-a.example.workers.dev", "dr-a.gr"]);
  assert.deepEqual(turnstileNeededHosts({ url: "https://dr-a.gr", domain: "dr-a.gr" }), ["dr-a.gr"], "a url that is not workers.dev is not one");
  assert.deepEqual(turnstileNeededHosts({ url: URL_ADDRESS, domain: null, cloudflare }), ["dr-a.example.workers.dev"], "no duplicate");
});

test("unconfirmed hostnames: what the site has now minus what was confirmed", () => {
  const needed = ["dr-a.example.workers.dev", "dr-a.gr"];
  assert.deepEqual(unconfirmedTurnstileHosts({ needed, confirmed: [] }), needed);
  assert.deepEqual(unconfirmedTurnstileHosts({ needed, confirmed: ["dr-a.example.workers.dev"] }), ["dr-a.gr"]);
  assert.deepEqual(unconfirmedTurnstileHosts({ needed, confirmed: ["DR-A.GR", "dr-a.example.workers.dev", "old.gr"] }), []);
  assert.deepEqual(turnstileHostsOf(null), { needed: [], confirmed: [] });
});

test("deploy.turnstileHosts: absent or empty stays absent, a list is kept in ASCII form, a non-list or a bad host is refused", () => {
  const base = { mode: "operator" };
  assert.equal(parseDeploy(base)?.turnstileHosts, undefined);
  assert.equal(parseDeploy({ ...base, turnstileHosts: [] })?.turnstileHosts, undefined);
  assert.deepEqual(parseDeploy({ ...base, turnstileHosts: ["Dr-A.GR", "dr-a.example.workers.dev"] })?.turnstileHosts, ["dr-a.gr", "dr-a.example.workers.dev"]);
  assert.equal(parseDeploy({ ...base, turnstileHosts: "dr-a.gr" }), null);
  assert.equal(parseDeploy({ ...base, turnstileHosts: ["not a host"] }), null);
});

const NEW_SITE: HandoverFacts = {
  provisioned: true,
  accountId: null,
  url: URL_ADDRESS,
  test: false,
  attachedDomain: "dr-a.gr",
  plannedDomain: "dr-a.gr",
  fromPreset: false,
  unfilled: [],
  noindex: true,
  legalDetails: false,
};

const stepOf = (facts: HandoverFacts) => handoverSteps(facts).find((step) => step.id === TURNSTILE_STEP_ID);

test("the guide's Turnstile step: absent without a form or newsletter, required and open until every address is confirmed", () => {
  const needed = ["dr-a.example.workers.dev", "dr-a.gr"];
  assert.equal(stepOf(NEW_SITE), undefined, "facts without the Turnstile block");
  assert.equal(stepOf({ ...NEW_SITE, turnstile: { required: false, needed, confirmed: [] } }), undefined, "no form, no newsletter");

  const open = stepOf({ ...NEW_SITE, turnstile: { required: true, needed, confirmed: [] } });
  assert.equal(open?.state, "needs_you");
  assert.equal(open?.checked, true, "counts toward the guide being complete");
  assert.match(open?.detail ?? "", /dr-a\.example\.workers\.dev, dr-a\.gr/);
  assert.match(open?.detail ?? "", /Application security → Turnstile/);
  assert.match(open?.detail ?? "", /Workers & Pages → ο Worker του ιστότοπου → Settings → Variables and Secrets/);

  assert.equal(stepOf({ ...NEW_SITE, turnstile: { required: true, needed, confirmed: ["dr-a.gr"] } })?.state, "needs_you", "the domain alone is a mismatch");
  assert.equal(stepOf({ ...NEW_SITE, turnstile: { required: true, needed, confirmed: needed } })?.state, "done");
});

test("UXF3-M (C3-02, C3-11): the open Turnstile step is called the spam check and offers the «Κλειδί Brevo…» dialog; the newsletter step offers it too", () => {
  const needed = ["dr-a.example.workers.dev", "dr-a.gr"];
  const open = stepOf({ ...NEW_SITE, turnstile: { required: true, needed, confirmed: [] } });
  assert.match(open?.title ?? "", /spam/);
  assert.equal(open && handoverCommand(open), "brevoKey");
  const done = stepOf({ ...NEW_SITE, turnstile: { required: true, needed, confirmed: needed } });
  assert.equal(done && handoverCommand(done), null, "a confirmed step offers no button");
  const newsletter = handoverSteps(NEW_SITE).find((step) => step.id === "newsletter");
  assert.equal(newsletter && handoverCommand(newsletter), "brevoKey");
  // Before the first publish the dialog could only refuse: no button on either step (UXF3-M review).
  const unpublished: HandoverFacts = { ...NEW_SITE, provisioned: false, turnstile: { required: true, needed, confirmed: [] } };
  const unpublishedOpen = stepOf(unpublished);
  assert.equal(unpublishedOpen && handoverCommand(unpublishedOpen), null);
  const unpublishedNewsletter = handoverSteps(unpublished).find((step) => step.id === "newsletter");
  assert.equal(unpublishedNewsletter && handoverCommand(unpublishedNewsletter), null);
});

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-turnstile-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

test("setTurnstileConfirmed stores the site's addresses, clears them, and refuses a site with no address", (t) => {
  workspace(t);
  createSite({ slug: "dr-a", displayName: "Dr A", source: { kind: "blank", vertical: "doctor" } });
  assert.throws(
    () => setTurnstileConfirmed("dr-a", true),
    (error) => error instanceof SiteError && error.code === "not_provisioned",
  );

  updateSiteDeploy("dr-a", { url: URL_ADDRESS, domain: "dr-a.gr" });
  assert.deepEqual(setTurnstileConfirmed("dr-a", true), ["dr-a.example.workers.dev", "dr-a.gr"]);
  assert.deepEqual(readSiteDeploy("dr-a")?.turnstileHosts, ["dr-a.example.workers.dev", "dr-a.gr"]);

  assert.deepEqual(setTurnstileConfirmed("dr-a", false), []);
  assert.equal(readSiteDeploy("dr-a")?.turnstileHosts, undefined);
});
