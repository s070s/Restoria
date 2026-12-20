/**
 * Members of a Doctor's Cloudflare account (plan 36 task 6 step A5, shared with plan 39's colleague invitations):
 * who is a member already, a role looked up by its name in the account's own list, and one invitation each.
 * Cloudflare e-mails each invitation and lists the person as *pending* until he accepts.
 *
 * Reading the members and inviting need the key's «Account Settings: Edit», the roles «Account Settings: Read»
 * (`http.ts` names them in its refusal sentence).
 */
import type { CloudflareClient } from "./http";

interface AccountMember {
  readonly id: string;
  readonly email?: string;
  readonly user?: { readonly email?: string };
}

export interface AccountRole {
  readonly id: string;
  readonly name: string;
}

/** Every address that is already a member of the account (accepted or invited), lower-case. GET only. */
async function memberEmails(cf: CloudflareClient, accountId: string): Promise<Set<string>> {
  const members = await cf.list<AccountMember>(`/accounts/${accountId}/members`);
  return new Set(members.map((member) => (member.user?.email ?? member.email ?? "").toLowerCase()).filter(Boolean));
}

/** The addresses of `wanted` that are not members yet (accepted or invited), in their order. GET only. */
export async function notMembersYet(cf: CloudflareClient, accountId: string, wanted: readonly string[]): Promise<string[]> {
  if (wanted.length === 0) return [];
  const members = await memberEmails(cf, accountId);
  return wanted.filter((email) => !members.has(email.toLowerCase()));
}

/** The account's role called exactly `name`, or `null` when the account has none by that name. GET only. */
export async function findRole(cf: CloudflareClient, accountId: string, name: string): Promise<AccountRole | null> {
  const roles = await cf.list<AccountRole>(`/accounts/${accountId}/roles`);
  return roles.find((role) => role.name === name) ?? null;
}

/** One invitation per address, with `roleId`; Cloudflare e-mails it (`status: "pending"`). */
export async function inviteMembers(cf: CloudflareClient, accountId: string, emails: readonly string[], roleId: string): Promise<void> {
  for (const email of emails) {
    await cf.send("POST", `/accounts/${accountId}/members`, { email, roles: [roleId], status: "pending" });
  }
}
