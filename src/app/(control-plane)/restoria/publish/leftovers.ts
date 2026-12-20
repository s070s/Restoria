/**
 * What «Υπολείμματα δοκιμαστικού λογαριασμού» (RS-AUTO-13-b, `workflow-leftovers-impl.ts`) finds and deletes in a client's
 * Cloudflare account. An item is offered only when NO site of the editor uses it, and the editor deletes every item chosen:
 * - a user key of the editor's login: a `restoria-deploy-<slug>` key whose slug is not a site of the editor, or a
 *   `restoria-build-<slug>[-…]` build key (in a test account the editor's login is the test Doctor's) whose name starts
 *   with no site's slug and that no Builds token of a site's trigger stands for; never a key a site names as its deploy
 *   key (`deployTokenId`) (`deleteUserToken`, API facts CF-T);
 * - a Worker of the account that no site of the editor in that account names (`workerName`), with its build triggers
 *   (`deleteWorkerWithTriggers`, live run 2026-12-10);
 * - a Workers Builds token that no site's deploy key and no build trigger of a site's Worker uses (`deleteBuildTokenCall`,
 *   trial T-c).
 * The editor's own key is never offered. Everything here but `deleteLeftovers` only reads.
 */
import { SiteError } from "../lib/site-error";
import { listSites, readSiteDeploy } from "../lib/sites";
import { ui } from "@/lib/ui-text";
import { buildTokensCall, deleteBuildTokenCall, workerScriptsCall } from "./builds";
import type { CloudflareClient } from "./http";
import { deleteWorkerWithTriggers, listWorkerTriggers } from "./provision-builds";
import { deleteUserToken, listUserTokens, ownTokenId, readUserToken } from "./user-tokens";

export const LEFTOVER_KINDS = ["build-key", "worker", "build-token"] as const;
export type LeftoverKind = (typeof LEFTOVER_KINDS)[number];

export interface Leftover {
  readonly number: number;
  readonly kind: LeftoverKind;
  /** A key's id, a Worker's name or a Builds token's uuid. */
  readonly id: string;
  readonly name: string;
}

export const DEPLOY_KEY_PREFIX = "restoria-deploy-";
/** A site's build key: `restoria-build-<slug>`, and after «Ανανέωση κλειδιών κατασκευής» `restoria-build-<slug>-<suffix>`. */
export const BUILD_KEY_PREFIX = "restoria-build-";

export interface InUse {
  readonly slugs: ReadonlySet<string>;
  readonly keyIds: ReadonlySet<string>;
  readonly workerNames: ReadonlySet<string>;
}

/** What the editor's sites name in `site.json`: their slugs, deploy keys, and the Workers they have in `accountId`. */
export function sitesInUse(accountId: string): InUse {
  const slugs = new Set<string>();
  const keyIds = new Set<string>();
  const workerNames = new Set<string>();
  for (const site of listSites()) {
    slugs.add(site.slug);
    const cloudflare = readSiteDeploy(site.slug)?.cloudflare;
    if (cloudflare?.deployTokenId) keyIds.add(cloudflare.deployTokenId);
    if (cloudflare?.workerName && cloudflare.accountId === accountId) workerNames.add(cloudflare.workerName);
  }
  return { slugs, keyIds, workerNames };
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null) : []);

/** Whether a `restoria-build-…` key's name starts with a site's slug (its own key, before or after a roll). */
function namesASite(keyName: string, slugs: ReadonlySet<string>): boolean {
  const rest = keyName.slice(BUILD_KEY_PREFIX.length);
  return [...slugs].some((slug) => rest === slug || rest.startsWith(`${slug}-`));
}

/** The account's Builds tokens, and the user keys behind those a build trigger of a site's Worker uses. GET only. */
async function readBuildsUse(cf: CloudflareClient, accountId: string, inUse: InUse): Promise<BuildsUse> {
  const usedByTriggers = new Set<string>();
  for (const workerName of inUse.workerNames) {
    for (const trigger of await listWorkerTriggers(cf, accountId, workerName)) {
      if (trigger.buildTokenUuid) usedByTriggers.add(trigger.buildTokenUuid);
    }
  }
  const tokens = records(await cf.get<unknown>(buildTokensCall(accountId).path));
  const keysBehindUsed = new Set(tokens.filter((token) => usedByTriggers.has(text(token.build_token_uuid))).map((token) => text(token.cloudflare_token_id)));
  return { tokens, usedByTriggers, keysBehindUsed };
}

interface BuildsUse {
  readonly tokens: readonly Record<string, unknown>[];
  readonly usedByTriggers: ReadonlySet<string>;
  readonly keysBehindUsed: ReadonlySet<string>;
}

async function unusedUserKeys(cf: CloudflareClient, inUse: InUse, builds: BuildsUse): Promise<Omit<Leftover, "number">[]> {
  const own = await ownTokenId(cf);
  const isLeftoverName = (name: string): boolean =>
    (name.startsWith(DEPLOY_KEY_PREFIX) && !inUse.slugs.has(name.slice(DEPLOY_KEY_PREFIX.length))) ||
    (name.startsWith(BUILD_KEY_PREFIX) && !namesASite(name, inUse.slugs));
  return (await listUserTokens(cf))
    .filter((token) => token.id !== own && isLeftoverName(token.name))
    .filter((token) => !inUse.keyIds.has(token.id) && !builds.keysBehindUsed.has(token.id))
    .map((token) => ({ kind: "build-key" as const, id: token.id, name: token.name }));
}

function unusedWorkers(scripts: readonly Record<string, unknown>[], inUse: InUse): Omit<Leftover, "number">[] {
  return scripts
    .filter((script) => text(script.id) !== "" && !inUse.workerNames.has(text(script.id)))
    .map((script) => ({ kind: "worker" as const, id: text(script.id), name: text(script.id) }));
}

/** The Builds tokens no site's key and no trigger of a site's Worker uses. */
function unusedBuildTokens(builds: BuildsUse, inUse: InUse): Omit<Leftover, "number">[] {
  return builds.tokens
    .filter((token) => text(token.build_token_uuid) !== "" && !builds.usedByTriggers.has(text(token.build_token_uuid)) && !inUse.keyIds.has(text(token.cloudflare_token_id)))
    .map((token) => ({ kind: "build-token" as const, id: text(token.build_token_uuid), name: text(token.build_token_name) || text(token.build_token_uuid) }));
}

/** The account's leftovers, numbered from 1 (keys, then Workers, then Builds tokens). GET only. */
export async function findLeftovers(cf: CloudflareClient, accountId: string): Promise<Leftover[]> {
  const inUse = sitesInUse(accountId);
  const scripts = records(await cf.get<unknown>(workerScriptsCall(accountId).path));
  const builds = await readBuildsUse(cf, accountId, inUse);
  const found = [...(await unusedUserKeys(cf, inUse, builds)), ...unusedWorkers(scripts, inUse), ...unusedBuildTokens(builds, inUse)];
  return found.map((entry, index) => ({ ...entry, number: index + 1 }));
}

/** The account `accountId` must be one of the key's accounts; a refusal sentence otherwise. GET only. */
export async function requireReachableAccount(cf: CloudflareClient, accountId: string): Promise<void> {
  const accounts = await cf.list<{ id?: unknown }>("/accounts");
  if (!accounts.some((account) => account.id === accountId)) {
    throw new SiteError("invalid_request", 409, ui("Το κλειδί του επεξεργαστή δεν φτάνει στον λογαριασμό Cloudflare με αυτό το αναγνωριστικό. Ελέγξτε το αναγνωριστικό."), { reason: "account_unreachable" });
  }
}

/** The numbers the Owner wrote, each one of `list`; `[]` for «0»; `null` when one is not on the list. */
export function chosenLeftovers(typed: string, list: readonly Leftover[]): Leftover[] | null {
  const numbers = [...new Set(typed.split(",").map((part) => Number(part.trim())))].filter((number) => number !== 0);
  const picked = numbers.map((number) => list.find((entry) => entry.number === number));
  return picked.every((entry) => entry !== undefined) ? (picked as Leftover[]) : null;
}

/** The order of the deletes: a Worker's trigger names a Builds token, and a Builds token names a user key. */
const DELETE_ORDER: readonly LeftoverKind[] = ["worker", "build-token", "build-key"];

async function deleteOne(cf: CloudflareClient, accountId: string, entry: Leftover): Promise<void> {
  if (entry.kind === "worker") return deleteWorkerWithTriggers(cf, accountId, entry.id);
  if (entry.kind === "build-token") {
    await cf.send("DELETE", deleteBuildTokenCall(accountId, entry.id).path);
    return;
  }
  await deleteUserToken(cf, entry.id);
}

/**
 * Delete the chosen items: each must still be offered now (unused by every site, same name); one that is already gone is
 * passed over, and one a site now uses, or that changed, stops the step before anything is deleted. The editor's own key
 * is never deleted. Returns the deleted entries, in the order they went.
 */
export async function deleteLeftovers(cf: CloudflareClient, accountId: string, chosen: readonly Leftover[]): Promise<Leftover[]> {
  const own = await ownTokenId(cf);
  if (chosen.some((entry) => entry.kind === "build-key" && entry.id === own)) throw new SiteError("invalid_request", 400, ui("Το κλειδί του επεξεργαστή δεν διαγράφεται."));
  const offered = await findLeftovers(cf, accountId);
  const toDelete: Leftover[] = [];
  for (const entry of chosen) {
    const current = offered.find((item) => item.kind === entry.kind && item.id === entry.id);
    if (current && current.name === entry.name) {
      toDelete.push(entry);
      continue;
    }
    if (await stillExists(cf, accountId, entry)) {
      throw new SiteError("invalid_request", 409, ui("Το «{name}» άλλαξε ή το χρησιμοποιεί πια ιστότοπος· ξεκινήστε τη ροή ξανά.", { name: entry.name }));
    }
  }
  const ordered = DELETE_ORDER.flatMap((kind) => toDelete.filter((entry) => entry.kind === kind));
  for (const entry of ordered) await deleteOne(cf, accountId, entry);
  return ordered;
}

/** Whether the item exists at all, used or not. GET only. */
async function stillExists(cf: CloudflareClient, accountId: string, entry: Leftover): Promise<boolean> {
  if (entry.kind === "build-key") return (await readUserToken(cf, entry.id)) !== null;
  if (entry.kind === "worker") return records(await cf.get<unknown>(workerScriptsCall(accountId).path)).some((script) => text(script.id) === entry.id);
  return records(await cf.get<unknown>(buildTokensCall(accountId).path)).some((token) => text(token.build_token_uuid) === entry.id);
}

/** The chosen entries the account still has. GET only. */
export async function stillThere(cf: CloudflareClient, accountId: string, chosen: readonly Leftover[]): Promise<Leftover[]> {
  const now = await findLeftovers(cf, accountId);
  return chosen.filter((entry) => now.some((current) => current.kind === entry.kind && current.id === entry.id));
}
