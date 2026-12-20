/**
 * The live site's `/build-info.json` (plan 35, DESIGN §2 P7 and §3 «Status»): the commit the deployed build was
 * made from (`scripts/emit-build-info.mjs`). The one reader for «Πρώτη δημοσίευση…» (waiting for the first
 * build) and «Κατάσταση δημοσίευσης…». A plain GET of a public file: no key is ever sent, no redirect is followed.
 * A site's state is read at `liveAddresses` (its connected domain, then workers.dev), so it still answers once
 * workers.dev is turned off; the first publish, made before any domain, waits at the workers.dev address alone.
 */
import type { BuildInfo } from "@/lib/publish-status";
import { FULL_SHA, type SiteDeploy } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { appendAudit, type AuditOperation } from "./audit";
import { auditAction } from "./audit-actions";
import type { HttpFetch } from "./http";

/** How long the live site may take to answer. */
const BUILD_INFO_TIMEOUT_MS = 10_000;

/** What the live site answered: its HTTP status (0 when nothing answered), the build when it named one, and whether it said `noindex`. */
interface LiveBuildAnswer {
  readonly status: number;
  readonly info: BuildInfo | null;
  /** The answer carried `X-Robots-Tag: noindex` (`emit-headers.mjs` writes it on every page of a hidden site); `false` without the header. */
  readonly hidden: boolean;
}

/** The answer of `<url>/build-info.json`; never throws. */
async function fetchLiveBuildInfo(fetchFn: HttpFetch, url: string): Promise<LiveBuildAnswer> {
  let status = 0;
  let hidden = false;
  try {
    const response = await fetchFn(`${url.replace(/\/+$/, "")}/build-info.json`, {
      method: "GET",
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(BUILD_INFO_TIMEOUT_MS),
    });
    status = response.status;
    hidden = (response.headers.get("x-robots-tag") ?? "").toLowerCase().includes("noindex");
    if (!response.ok) return { status, info: null, hidden };
    const body: unknown = await response.json();
    // `emit-build-info.mjs` writes the full commit id.
    if (!isRecord(body) || typeof body.commitSha !== "string" || !FULL_SHA.test(body.commitSha)) return { status, info: null, hidden };
    return { status, info: { commitSha: body.commitSha, builtAt: typeof body.builtAt === "string" ? body.builtAt : "" }, hidden };
  } catch {
    return { status, info: null, hidden };
  }
}

/** What the live site at `url` says: the commit it runs (`null` when it does not say) and whether it is hidden; the GET goes to the site's audit log. */
async function auditedLiveCommit(slug: string, operation: AuditOperation, fetchFn: HttpFetch, url: string): Promise<{ sha: string | null; hidden: boolean }> {
  const answer = await fetchLiveBuildInfo(fetchFn, url);
  const sha = answer.info?.commitSha ?? null;
  appendAudit(slug, { operation, action: auditAction.liveVersionRead(), ok: sha !== null, status: answer.status });
  return { sha, hidden: answer.hidden };
}

/** The live build, or `null` (not there yet, not a build, no answer). */
export async function readLiveBuildInfo(fetchFn: HttpFetch, url: string): Promise<BuildInfo | null> {
  return (await fetchLiveBuildInfo(fetchFn, url)).info;
}

/** `url` without its closing slashes: two spellings of one address are one. */
function withoutClosingSlashes(url: string): string {
  return url.replace(/\/+$/, "");
}

/**
 * The addresses the live site may answer at, the one to ask first coming first: its connected domain
 * (`deploy.domain`), then its workers.dev address (`deploy.url`). The domain comes first because the workers.dev
 * address is turned off once the domain works (RUNBOOK, plan 39 A8); the workers.dev one is the only answer before a
 * domain is attached and while a new domain's certificate is still on its way. An attached site's `url` is often its
 * domain already: no address is listed twice. The one rule for every read of the live site's state.
 */
export function liveAddresses(deploy: Pick<SiteDeploy, "url" | "domain">): string[] {
  const addresses: string[] = [];
  const candidates = [deploy.domain ? `https://${deploy.domain}` : null, deploy.url];
  for (const candidate of candidates) {
    if (candidate === null) continue;
    const address = withoutClosingSlashes(candidate);
    if (!addresses.includes(address)) addresses.push(address);
  }
  return addresses;
}

/**
 * The site's address as the operator should see it: its connected domain, else its workers.dev address (the first of
 * `liveAddresses`); `null` when it has neither. Every finished operation and the status name this one (plan 62 H1).
 */
export function primaryAddress(deploy: Pick<SiteDeploy, "url" | "domain">): string | null {
  return liveAddresses(deploy)[0] ?? null;
}

/** The commit the live site runs, and the address that said so. */
interface LiveCommit {
  readonly sha: string | null;
  /** The answering address sent `X-Robots-Tag: noindex`; `null` when no address answered with a commit. */
  readonly hidden: boolean | null;
  /** The one of the asked addresses that answered with a commit; `null` when none did. */
  readonly address: string | null;
}

/**
 * The commit the live site runs: each of `addresses` (`liveAddresses`) is asked in turn until one names a commit, so
 * a domain that does not answer yet (its certificate is on its way) falls back to workers.dev, and a workers.dev
 * address that is off to the domain. Every GET goes to the site's audit log.
 */
export async function auditedLiveCommitFrom(slug: string, operation: AuditOperation, fetchFn: HttpFetch, addresses: readonly string[]): Promise<LiveCommit> {
  for (const address of addresses) {
    const answer = await auditedLiveCommit(slug, operation, fetchFn, address);
    if (answer.sha !== null) return { sha: answer.sha, hidden: answer.hidden, address };
  }
  return { sha: null, hidden: null, address: null };
}
