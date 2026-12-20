/**
 * Widening the control-plane key by API (RS-AUTO-03-d, API-FACTS CF-T2/T3/T6): every account, every zone, and each
 * needed permission it lacks, in one `PUT /user/tokens/{id}` of the key's own record.
 *
 * The allowing policies are rebuilt from the key's permission groups, one policy per scope:
 * - account groups → `com.cloudflare.api.account.*` (every account of the login, today's and tomorrow's);
 * - zone groups → `com.cloudflare.api.account.zone.*` (every zone);
 * - user groups → `com.cloudflare.api.user.<the login's id>`.
 * Denying policies are kept as they are. A group whose scope Cloudflare does not say is never guessed: the widening
 * is refused with the deep link to the key's page instead.
 */
import { keyPermissionReport, REQUIRED_KEY_PERMISSIONS, type KeyPermission } from "../lib/key-permissions";
import type { CloudflareClient } from "./http";
import { ownTokenId, readUserToken, updateTokenPolicies, type TokenPolicy, type UserToken } from "./user-tokens";

/** A permission group as `GET /user/tokens/permission_groups` lists it. */
export interface PermissionGroupInfo {
  readonly id: string;
  readonly name: string;
  readonly scopes: readonly string[];
}

const ACCOUNT_SCOPE = "com.cloudflare.api.account";
const ZONE_SCOPE = "com.cloudflare.api.account.zone";
const USER_SCOPE = "com.cloudflare.api.user";
const SCOPES_IN_ORDER = [ACCOUNT_SCOPE, ZONE_SCOPE, USER_SCOPE] as const;
type Scope = (typeof SCOPES_IN_ORDER)[number];

/** The dashboard's «Edit» is the API's «Write». */
const API_LEVEL = { Edit: "Write", Read: "Read", Revoke: "Revoke" } as const;

/** The scope a group applies to, or `null` when Cloudflare names none of the three. */
function scopeOf(group: PermissionGroupInfo): Scope | null {
  return SCOPES_IN_ORDER.find((scope) => group.scopes.includes(scope)) ?? null;
}

/** The group that gives `permission`: its exact API name first («DNS Write»), else any group that gives it. */
export function groupFor(permission: KeyPermission, groups: readonly PermissionGroupInfo[]): PermissionGroupInfo | null {
  const exactNames = [permission.name, ...(permission.apiNames ?? [])].map((name) => `${name} ${API_LEVEL[permission.level]}`);
  const exact = groups.find((group) => exactNames.includes(group.name));
  if (exact) return exact;
  return groups.find((group) => keyPermissionReport([group.name], [permission]).ticks[0]?.granted) ?? null;
}

/** The resources of the one policy for `scope`. */
function resourcesFor(scope: Scope, userId: string): Record<string, string> {
  if (scope === ACCOUNT_SCOPE) return { [`${ACCOUNT_SCOPE}.*`]: "*" };
  if (scope === ZONE_SCOPE) return { [`${ZONE_SCOPE}.*`]: "*" };
  return { [`${USER_SCOPE}.${userId}`]: "*" };
}

/** The allowing policies for `groups`, one per scope; `null` when a group's scope is unknown. */
export function widePolicies(groups: readonly PermissionGroupInfo[], userId: string): TokenPolicy[] | null {
  const byScope = new Map<Scope, PermissionGroupInfo[]>();
  for (const group of groups) {
    const scope = scopeOf(group);
    if (!scope) return null;
    byScope.set(scope, [...(byScope.get(scope) ?? []), group]);
  }
  return SCOPES_IN_ORDER.filter((scope) => byScope.has(scope)).map((scope) => ({
    effect: "allow" as const,
    permission_groups: (byScope.get(scope) ?? []).map((group) => ({ id: group.id })),
    resources: resourcesFor(scope, userId),
  }));
}

/** An allowing policy as a comparable line: its groups (sorted) and its resources. */
function policyShape(policy: TokenPolicy): string {
  const ids = policy.permission_groups.map((group) => group.id).sort();
  return JSON.stringify([ids, policy.resources]);
}

function sameAllowPolicies(current: readonly TokenPolicy[], wanted: readonly TokenPolicy[]): boolean {
  const left = current.filter((policy) => policy.effect === "allow").map(policyShape).sort();
  const right = wanted.map(policyShape).sort();
  return JSON.stringify(left) === JSON.stringify(right);
}

/** What the widening would do to the key. */
export interface WideningPlan {
  readonly token: UserToken;
  /** The key's new policies; `null` when nothing changes. */
  readonly policies: TokenPolicy[] | null;
  /** The needed permissions it adds, as the dashboard names them («DNS»). */
  readonly added: readonly string[];
  /** Needed permissions no group of Cloudflare's list gives (added by hand on the key's page). */
  readonly unresolved: readonly string[];
  /** A granted group whose scope Cloudflare does not say: nothing is changed by API. */
  readonly unknownScope: boolean;
}

/** Read the key, the groups Cloudflare offers and the login's id, and work out the widened policies (GET only). */
export async function planWidening(cf: CloudflareClient, required: readonly KeyPermission[] = REQUIRED_KEY_PERMISSIONS): Promise<WideningPlan> {
  const token = await readUserToken(cf, await ownTokenId(cf));
  if (!token) throw new Error("key-policies: the key's own record could not be read");
  const offered = await cf.list<PermissionGroupInfo>("/user/tokens/permission_groups");
  const user = await cf.get<{ id: string }>("/user");
  const grantedIds = new Set(token.policies.filter((policy) => policy.effect === "allow").flatMap((policy) => policy.permission_groups.map((group) => group.id)));
  const granted = offered.filter((group) => grantedIds.has(group.id));
  const report = keyPermissionReport(granted.map((group) => group.name), required);
  const missing = report.ticks.filter((tick) => !tick.granted).map((tick) => tick.permission);
  const toAdd = missing.map((permission) => ({ permission, group: groupFor(permission, offered) }));
  const added = toAdd.filter((entry) => entry.group).map((entry) => entry.permission.name);
  const unresolved = toAdd.filter((entry) => !entry.group).map((entry) => entry.permission.name);
  const allGroups = [...granted, ...toAdd.flatMap((entry) => (entry.group ? [entry.group] : []))];
  // A granted id missing from the offered list has no known scope either.
  const unknownScope = granted.length < grantedIds.size;
  const wanted = unknownScope ? null : widePolicies([...new Map(allGroups.map((group) => [group.id, group])).values()], user.id);
  if (!wanted) return { token, policies: null, added: [], unresolved, unknownScope: true };
  if (sameAllowPolicies(token.policies, wanted)) return { token, policies: null, added: [], unresolved, unknownScope: false };
  const denying = token.policies.filter((policy) => policy.effect === "deny");
  return { token, policies: [...wanted, ...denying], added, unresolved, unknownScope: false };
}

/** Write the widened policies (one `PUT`); nothing when the plan changes nothing. */
export async function applyWidening(cf: CloudflareClient, plan: WideningPlan): Promise<void> {
  if (!plan.policies) return;
  await updateTokenPolicies(cf, plan.token, plan.policies);
}
