/**
 * What «Αφαίρεση δοκιμαστικού ιστότοπου» (RS-AUTO-17-a, `workflow-test-site-remove-impl.ts`) reads and does. Only a site
 * whose last publish was a test publish (`deploy.test`) is ever touched. The editor deletes only with calls it already
 * had: a custom domain off the Worker (`detachDomain`), the site's own `restoria-deploy-<slug>` user key
 * (`deleteUserToken`; any other key, or one the settings' key cannot see, stays), the Worker with its build triggers
 * (`deleteTestWorker`) and the site's folder, which goes to the editor's trash (`trashSite`), never deleted. The GitHub
 * repository stays the Owner's own click (the editor's GitHub sign-in has no `delete_repo` scope): these helpers only
 * read whether it is gone.
 */
import { SiteError } from "../lib/site-error";
import { readSiteDeploy, trashSite, type TrashEntry } from "../lib/sites";
import { ui } from "@/lib/ui-text";
import { workerScriptsCall } from "./builds";
import type { CloudflareClient } from "./http";
import { withSiteLockAfterBackup } from "./lock";
import { deleteWorkerWithTriggers } from "./provision-builds";
import { detachDomain, listDomains, type WorkerDomain } from "./workers-api";
import { deleteUserToken, readUserToken } from "./user-tokens";
import { workflowGithub } from "./workflow-clients";
import type { WorkflowStepContext } from "./workflow-runner";

const NOT_TEST_SENTENCE = "Ο ιστότοπος δεν είναι δοκιμαστικός (η τελευταία του δημοσίευση δεν ήταν «Δοκιμαστική δημοσίευση»), οπότε δεν αφαιρείται από εδώ. Δεν διαγράφηκε τίποτα.";

/** What a test site has outside the editor, as its `site.json` records it. */
export interface TestSiteFacts {
  readonly slug: string;
  readonly accountId: string | null;
  readonly workerName: string | null;
  /** The id of the deploy key `site.json` names. */
  readonly deployTokenId: string | null;
  /** `<org>/<name>` of the GitHub repository. */
  readonly repo: string | null;
}

/** The name the editor gave a site's own deploy key (`provision-steps.ts`); any other name is not the editor's to delete. */
export function deployKeyName(slug: string): string {
  return `restoria-deploy-${slug}`;
}

/** The test site's facts; a site that is not a test site is refused with a sentence, before anything is read from a service. */
export function readTestSite(slug: string): TestSiteFacts {
  const deploy = readSiteDeploy(slug);
  if (deploy?.test !== true) throw new SiteError("invalid_request", 409, ui(NOT_TEST_SENTENCE), { reason: "not_a_test_site" });
  return {
    slug,
    accountId: deploy.cloudflare?.accountId ?? null,
    workerName: deploy.cloudflare?.workerName ?? null,
    deployTokenId: deploy.cloudflare?.deployTokenId ?? null,
    repo: deploy.github?.repo ?? null,
  };
}

/** `<org>` and `<name>` of the site's repository, for the deep link. */
export function repoParts(facts: TestSiteFacts): { org: string; name: string } | null {
  if (!facts.repo) return null;
  const [org, name] = facts.repo.split("/");
  return org && name ? { org, name } : null;
}

/** The custom domains on the site's Worker. GET only. */
export async function attachedDomains(cf: CloudflareClient, facts: TestSiteFacts): Promise<WorkerDomain[]> {
  if (!facts.accountId || !facts.workerName) return [];
  return listDomains(cf, facts.accountId, facts.workerName);
}

/** Take every custom domain off the Worker; the hostnames. */
export async function detachAll(cf: CloudflareClient, facts: TestSiteFacts): Promise<string[]> {
  const domains = await attachedDomains(cf, facts);
  for (const domain of domains) await detachDomain(cf, facts.accountId ?? "", domain.id);
  return domains.map((domain) => domain.hostname);
}

/** The id of the deploy key that is the site's own and that the settings' key can see, else `null`. GET only. */
export async function ownDeployKeyId(cf: CloudflareClient, facts: TestSiteFacts): Promise<string | null> {
  if (!facts.deployTokenId || !/^[0-9a-f]{32}$/.test(facts.deployTokenId)) return null;
  const token = await readUserToken(cf, facts.deployTokenId);
  return token?.name === deployKeyName(facts.slug) ? token.id : null;
}

export async function deleteOwnDeployKey(cf: CloudflareClient, facts: TestSiteFacts): Promise<boolean> {
  const id = await ownDeployKeyId(cf, facts);
  if (id === null) return false;
  await deleteUserToken(cf, id);
  return true;
}

/** Whether the account still has a Worker of the site's name. GET only. */
export async function workerExists(cf: CloudflareClient, facts: TestSiteFacts): Promise<boolean> {
  if (!facts.accountId || !facts.workerName) return false;
  const scripts = await cf.get<{ id?: unknown }[] | null>(workerScriptsCall(facts.accountId).path);
  return (scripts ?? []).some((script) => script.id === facts.workerName);
}

/** Remove the Worker's build triggers, then the Worker; `false` when the account has no Worker of the site's name. */
export async function deleteTestWorker(cf: CloudflareClient, facts: TestSiteFacts): Promise<boolean> {
  if (!facts.accountId || !facts.workerName || !(await workerExists(cf, facts))) return false;
  await deleteWorkerWithTriggers(cf, facts.accountId, facts.workerName);
  return true;
}

/** Whether GitHub still has the site's repository. GET only. */
export async function repoExists(ctx: WorkflowStepContext, facts: TestSiteFacts): Promise<boolean> {
  if (!facts.repo) return false;
  const { gh } = await workflowGithub(ctx);
  return (await gh.getOrNull(`/repos/${facts.repo}`)) !== null;
}

/** The last step: the site's folder to the editor's trash (waits for a running backup, like the dashboard's delete). */
export function trashTestSite(slug: string): Promise<TrashEntry> {
  return withSiteLockAfterBackup(slug, "trash", () => trashSite(slug));
}
