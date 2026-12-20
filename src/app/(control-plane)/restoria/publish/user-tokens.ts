/**
 * The Cloudflare user keys of the login the editor's key belongs to (RS-AUTO-03-b): list, read, edit, roll and
 * delete, for «Λογαριασμοί και κλειδιά…» (the control-plane key's roll, widening, a missing permission, unknown
 * keys). Every call needs the key's «API Tokens: Edit» (`http.ts` names it in its refusal sentence); a new value from a
 * roll is registered as a secret by `http.ts` the moment it arrives, so no log, audit line or error can quote it.
 *
 * Paths and bodies: `API-FACTS.md` rows CF-T1 to CF-T5 (plan 74).
 */
import type { CloudflareClient } from "./http";

/** One permission group inside a policy, as Cloudflare lists it. */
export interface TokenPermissionGroup {
  readonly id: string;
  readonly name?: string;
}

export interface TokenPolicy {
  readonly id?: string;
  readonly effect: "allow" | "deny";
  readonly permission_groups: readonly TokenPermissionGroup[];
  readonly resources: Readonly<Record<string, unknown>>;
}

/** A user key as `GET /user/tokens/{id}` answers it (never its value). */
export interface UserToken {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly policies: readonly TokenPolicy[];
  readonly condition?: unknown;
  readonly expires_on?: string;
  readonly not_before?: string;
  readonly issued_on?: string;
  readonly modified_on?: string;
  readonly last_used_on?: string;
}

/** The fields a `PUT /user/tokens/{id}` keeps: the whole key is replaced by the body, so nothing may be left out. */
type TokenUpdate = Pick<UserToken, "name" | "status" | "policies" | "condition" | "expires_on" | "not_before">;

const TOKEN_ID = /^[0-9a-f]{32}$/;

function tokenPath(id: string): string {
  if (!TOKEN_ID.test(id)) throw new Error(`user-tokens: "${id}" is not a Cloudflare token id`);
  return `/user/tokens/${id}`;
}

/** The id of the key the client calls with (`/user/tokens/verify`). GET only. */
export async function ownTokenId(cf: CloudflareClient): Promise<string> {
  const verified = await cf.get<{ id: string }>("/user/tokens/verify");
  return verified.id;
}

/** Every user key of the login, all pages. GET only. */
export function listUserTokens(cf: CloudflareClient): Promise<UserToken[]> {
  return cf.list<UserToken>("/user/tokens");
}

/** One key, or `null` when it no longer exists. GET only. */
export function readUserToken(cf: CloudflareClient, id: string): Promise<UserToken | null> {
  return cf.getOrNull<UserToken>(tokenPath(id));
}

/** The body that keeps everything of `token` and replaces only its policies. */
export function updateBody(token: UserToken, policies: readonly TokenPolicy[]): TokenUpdate {
  return {
    name: token.name,
    status: token.status,
    policies,
    ...(token.condition !== undefined ? { condition: token.condition } : {}),
    ...(token.expires_on !== undefined ? { expires_on: token.expires_on } : {}),
    ...(token.not_before !== undefined ? { not_before: token.not_before } : {}),
  };
}

/** Replace the key's policies, keeping its name, status, condition and dates. */
export async function updateTokenPolicies(cf: CloudflareClient, token: UserToken, policies: readonly TokenPolicy[]): Promise<UserToken> {
  return cf.send<UserToken>("PUT", tokenPath(token.id), updateBody(token, policies));
}

/**
 * A new value for the key: the old one stops working at once (Cloudflare: "Rolling this token will invalidate the
 * current secret"). The caller must save the answer before anything else.
 */
export async function rollTokenValue(cf: CloudflareClient, id: string): Promise<string> {
  const value = await cf.send<unknown>("PUT", `${tokenPath(id)}/value`, {});
  if (typeof value !== "string" || value.length === 0) throw new Error("user-tokens: Cloudflare answered a roll without a new value");
  return value;
}

/** Delete one key. */
export async function deleteUserToken(cf: CloudflareClient, id: string): Promise<void> {
  await cf.send("DELETE", tokenPath(id));
}

/** The ids of the permission groups a key's allow policies grant, once each. */
export function grantedGroupIds(token: UserToken): string[] {
  const ids = token.policies.filter((policy) => policy.effect === "allow").flatMap((policy) => policy.permission_groups.map((group) => group.id));
  return [...new Set(ids)];
}
