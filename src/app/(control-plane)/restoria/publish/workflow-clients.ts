/**
 * The provider clients an account workflow's steps use (RS-AUTO): built from the step's context, read-only while the
 * runner plans, and every call written to the workflow's audit log (the site's for `site:<slug>`, else the workspace
 * log), like the publishing operations' `operationCloudflare`.
 */
import type { DatabaseSync } from "node:sqlite";
import { readClient } from "../lib/clients";
import { SiteError } from "../lib/site-error";
import { readSiteDeploy } from "../lib/sites";
import { auditCalls, WORKSPACE_LOG } from "./audit";
import { assertGithubLogin } from "./github-login";
import { cloudflareClient, githubClient, type CloudflareClient, type GithubClient } from "./http";
import { readGithubToken, requireSecrets } from "./secrets";
import type { WorkflowStepContext } from "./workflow-runner";

const SITE_ACCOUNT_PREFIX = "site:";
const CLIENT_ACCOUNT_KEY = /^client:(\d+)$/;

/**
 * The start values a run on `client:<id>` gets from the client's record (live run 2026-12-10: the Owner typed what the
 * editor knew): his site (`clientSite`) and that site's Cloudflare account (`clientAccount`), each only when known.
 * Nothing for another account key, an unknown client or a client with no site.
 */
export function clientStartInputs(db: DatabaseSync, accountKey: string): Record<string, string> {
  const match = CLIENT_ACCOUNT_KEY.exec(accountKey);
  if (!match) return {};
  let slug: string;
  try {
    slug = readClient(Number(match[1]), db).siteSlug;
  } catch (err) {
    if (err instanceof SiteError) return {};
    throw err;
  }
  if (!slug) return {};
  let accountId: string | undefined;
  try {
    accountId = readSiteDeploy(slug)?.cloudflare?.accountId;
  } catch (err) {
    if (!(err instanceof SiteError)) throw err;
  }
  return accountId ? { clientSite: slug, clientAccount: accountId } : { clientSite: slug };
}

/** The audit log a workflow on `accountKey` writes to. */
export function workflowAuditLog(accountKey: string): string {
  return accountKey.startsWith(SITE_ACCOUNT_PREFIX) ? accountKey.slice(SITE_ACCOUNT_PREFIX.length) : WORKSPACE_LOG;
}

/** A Cloudflare client for one step, calling with `token`. */
export function workflowCloudflare(ctx: WorkflowStepContext, token: string): CloudflareClient {
  return cloudflareClient({ token, fetch: ctx.deps.fetch, readOnly: ctx.readOnly, onCall: auditCalls(workflowAuditLog(ctx.accountKey), "workflow") });
}

/** A Cloudflare client with the control-plane key of the saved settings (every account workflow's token). */
export async function workflowControlPlaneCloudflare(ctx: WorkflowStepContext): Promise<CloudflareClient> {
  return workflowCloudflare(ctx, (await requireSecrets()).cloudflareApiToken);
}

/**
 * A GitHub client for one step: the key `gh` holds for the settings' account (`readGithubToken`, memory only), checked
 * to belong to that account like every other GitHub operation, then read-only while the runner plans.
 */
export async function workflowGithub(ctx: WorkflowStepContext): Promise<{ gh: GithubClient; org: string }> {
  const secrets = await requireSecrets();
  const token = await readGithubToken(ctx.deps.run, secrets.expectedGithubLogin);
  const onCall = auditCalls(workflowAuditLog(ctx.accountKey), "workflow");
  await assertGithubLogin(githubClient({ token, fetch: ctx.deps.fetch, readOnly: true, onCall }), secrets.expectedGithubLogin);
  return { gh: githubClient({ token, fetch: ctx.deps.fetch, readOnly: ctx.readOnly, onCall }), org: secrets.githubOrg };
}
