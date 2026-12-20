/**
 * The settings of a site's `wrangler.jsonc` that only the retired `/admin` editor used (plan 62 Phase 2): the
 * Cloudflare Access and GitHub App variables, and the KV namespace that held its drafts. An engine upgrade may
 * leave them out of the file it writes without losing anything the site still needs, so the comparison of the two
 * files (`wrangler-compare.ts`) names them apart from the settings it would really drop, the upgrade plan lists each
 * one as removed (`upgrade.ts`), and the pre-publish checks leave them out of their placeholder scan (`checks.ts`).
 *
 * A setting is named by its path, as `wrangler-compare.ts` names a value: `vars.GITHUB_REPO`, `kv_namespaces[0]`
 * (the whole entry; its values are `kv_namespaces[0].binding` and `kv_namespaces[0].id`). The KV namespace is found
 * by its binding name, never by its place in the list. Nothing here reads a file.
 */
import { isRecord } from "../lib/is-record";

/** The `vars` only `/admin` read: its Cloudflare Access check and its GitHub App. */
export const RETIRED_VARS: readonly string[] = ["CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD", "GITHUB_APP_ID", "GITHUB_REPO"];

/** The KV bindings only `/admin` used: its drafts. */
export const RETIRED_KV_BINDINGS: readonly string[] = ["DRAFT_KV"];

const VARS_KEY = "vars";
const KV_NAMESPACES_KEY = "kv_namespaces";

/** The retired variables `config` has, as paths. */
function retiredVars(config: Record<string, unknown>): string[] {
  const vars = config[VARS_KEY];
  if (!isRecord(vars)) return [];
  return RETIRED_VARS.filter((name) => name in vars).map((name) => `${VARS_KEY}.${name}`);
}

/** Whether one `kv_namespaces` entry binds under a retired name. */
function isRetiredNamespace(namespace: unknown): boolean {
  const binding = isRecord(namespace) ? namespace.binding : undefined;
  return typeof binding === "string" && RETIRED_KV_BINDINGS.includes(binding);
}

/** The KV namespace entries `config` binds under a retired name, as paths. */
function retiredKvNamespaces(config: Record<string, unknown>): string[] {
  const namespaces = config[KV_NAMESPACES_KEY];
  if (!Array.isArray(namespaces)) return [];
  const paths: string[] = [];
  namespaces.forEach((namespace, index) => {
    if (isRetiredNamespace(namespace)) paths.push(`${KV_NAMESPACES_KEY}[${index}]`);
  });
  return paths;
}

/** The retired settings a parsed `wrangler.jsonc` (`parseJsonc`) has, as paths; none for anything else. */
export function retiredSettings(config: unknown): string[] {
  if (!isRecord(config)) return [];
  return [...retiredVars(config), ...retiredKvNamespaces(config)];
}

/**
 * A copy of a parsed `wrangler.jsonc` without the retired settings `retiredSettings` names (the pre-publish checks
 * look at what is left); anything that is not an object comes back as it is.
 */
export function withoutRetiredSettings(config: unknown): unknown {
  if (!isRecord(config)) return config;
  const copy: Record<string, unknown> = { ...config };
  const vars = copy[VARS_KEY];
  if (isRecord(vars)) copy[VARS_KEY] = Object.fromEntries(Object.entries(vars).filter(([name]) => !RETIRED_VARS.includes(name)));
  const namespaces = copy[KV_NAMESPACES_KEY];
  if (Array.isArray(namespaces)) copy[KV_NAMESPACES_KEY] = namespaces.filter((namespace) => !isRetiredNamespace(namespace));
  return copy;
}

/** Whether the value at `path` is `setting` itself or lies inside it (`kv_namespaces[0].id` inside `kv_namespaces[0]`). */
export function isInsideSetting(path: string, setting: string): boolean {
  return path === setting || path.startsWith(`${setting}.`) || path.startsWith(`${setting}[`);
}
