/**
 * What the account workflows' tests (`workflow-*.test.ts`) share (RS-AUTO): a temp workspace with the saved settings,
 * a migrated in-memory database, a fake Cloudflare and GitHub `fetch`, and a reader of the audit log. Nothing here
 * makes a network call; only tests import it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { deps, fakeFetch, fakeGit, GITHUB_LOGIN, operationsWorkspace, provisionedSite, savePlainSecrets, SLUG, TOKEN, type FakeRoute, type RecordedCall } from "./operations-fixture";
import type { WorkflowEnv } from "./workflow-runner";

/** The business login's e-mail the tests save with the key. */
export const BUSINESS_EMAIL = "business@example.com";
/** The domain of the provisioned test site. */
export const SITE_DOMAIN = "dr-dokimi.gr";

interface KitOptions {
  /** A provisioned site (with `SITE_DOMAIN`) and the run's account key `site:<slug>`; else `accountKey`. */
  readonly site?: boolean;
  readonly accountKey?: string;
  readonly inputs?: Readonly<Record<string, string>>;
}

export function workflowSetup(t: TestContext, routes: readonly FakeRoute[], options: KitOptions = {}) {
  const workspace = operationsWorkspace(t);
  savePlainSecrets({ cloudflareApiToken: TOKEN, githubOrg: "Restoria-Sites", expectedGithubLogin: GITHUB_LOGIN, cloudflareEmail: BUSINESS_EMAIL });
  if (options.site) provisionedSite(workspace, { domain: SITE_DOMAIN });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const fake = fakeFetch(routes);
  const accountKey = options.site ? `site:${SLUG}` : (options.accountKey ?? "business");
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey, ...(options.inputs ? { inputs: options.inputs } : {}) };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, calls: fake.calls, auditText };
}

/** The calls that change something (anything but GET). */
export function writesOf(calls: readonly RecordedCall[]): RecordedCall[] {
  return calls.filter((call) => call.method !== "GET");
}
