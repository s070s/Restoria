/**
 * The members of the business GitHub organization (RS-AUTO-14-d, API-FACTS GH-O4): does a user exist, is he a member
 * or invited, invite him as a member, remove him or cancel his invitation. The organization's owner can never be
 * removed: the editor's own account (`expectedLogin`) and any `admin` role are refused before a call is made.
 *
 * Reads: `GET /users/{login}`, `GET /orgs/{org}/memberships/{login}` (`state` active or pending, `role`) and
 * `GET /orgs/{org}/invitations`. Writes: `POST /orgs/{org}/invitations`, `DELETE /orgs/{org}/members/{login}` and
 * `DELETE /orgs/{org}/invitations/{id}`. Every call needs an organization owner's sign-in.
 */
import { ui } from "@/lib/ui-text";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { GITHUB_LOGIN_PATTERN } from "../lib/workflow-github-members";
import type { GithubClient } from "./http";

export type MemberState = "none" | "pending" | "member";

export interface GithubUser {
  readonly login: string;
  readonly id: number;
}

export interface MembershipFacts {
  readonly state: MemberState;
  /** `true` when the user is an owner of the organization (role `admin`). */
  readonly isOwner: boolean;
}

const LOGIN_PATTERN = new RegExp(GITHUB_LOGIN_PATTERN);
const MEMBER_ROLE = "direct_member";
const segment = encodeURIComponent;

const BAD_LOGIN_SENTENCE = "«{name}» δεν είναι σωστό όνομα χρήστη του GitHub.";
const OWN_ACCOUNT_SENTENCE = "Ο «{name}» είναι ο λογαριασμός του ίδιου του επεξεργαστή και ιδιοκτήτης του οργανισμού· δεν αφαιρείται ποτέ.";
const OWNER_SENTENCE = "Ο «{name}» είναι ιδιοκτήτης του οργανισμού· δεν αφαιρείται από τον επεξεργαστή. Αν χρειάζεται, αλλάξτε τον ρόλο του στο GitHub.";

function invalid(reason: string, sentence: string, name: string): SiteError {
  return new SiteError("invalid_request", 400, ui(sentence, { name }), { reason });
}

/** The user name, or `invalid_request` when it is not a GitHub user name (nothing is sent). */
export function checkedLogin(login: string): string {
  if (!LOGIN_PATTERN.test(login)) throw invalid("bad_login", BAD_LOGIN_SENTENCE, login);
  return login;
}

/** The GitHub user called `login`, or `null` when GitHub has none. GET only. */
export async function findGithubUser(gh: GithubClient, login: string): Promise<GithubUser | null> {
  const user = await gh.getOrNull<{ login?: unknown; id?: unknown } | null>(`/users/${segment(checkedLogin(login))}`);
  if (!user || typeof user.login !== "string" || typeof user.id !== "number") return null;
  return { login: user.login, id: user.id };
}

/** Whether `login` is a member of `org`, invited, or neither; and whether he is an owner. GET only. */
export async function membershipOf(gh: GithubClient, org: string, login: string): Promise<MembershipFacts> {
  const answer = await gh.getOrNull<Record<string, unknown> | null>(`/orgs/${segment(org)}/memberships/${segment(checkedLogin(login))}`);
  if (!isRecord(answer)) return { state: "none", isOwner: false };
  const state: MemberState = answer.state === "active" ? "member" : answer.state === "pending" ? "pending" : "none";
  return { state, isOwner: answer.role === "admin" };
}

/** Refuses the editor's own account and any owner of the organization: `invalid_request` with a sentence, no call. */
export function assertRemovable(login: string, facts: MembershipFacts, expectedLogin: string): void {
  if (login.toLowerCase() === expectedLogin.toLowerCase()) throw invalid("own_account", OWN_ACCOUNT_SENTENCE, login);
  if (facts.isOwner) throw invalid("org_owner", OWNER_SENTENCE, login);
}

/** One invitation as a direct member. The caller has checked that the user is neither a member nor invited. */
export async function inviteMember(gh: GithubClient, org: string, user: GithubUser): Promise<void> {
  await gh.send("POST", `/orgs/${segment(org)}/invitations`, { invitee_id: user.id, role: MEMBER_ROLE });
}

/**
 * Take `login` out: a member is removed from the organization, a pending invitation is cancelled. Neither: no call,
 * `"none"`. The caller has already refused the owner (`assertRemovable`).
 */
export async function removeMember(gh: GithubClient, org: string, login: string, facts: MembershipFacts): Promise<"removed" | "cancelled" | "none"> {
  if (facts.state === "member") {
    await gh.send("DELETE", `/orgs/${segment(org)}/members/${segment(checkedLogin(login))}`);
    return "removed";
  }
  if (facts.state !== "pending") return "none";
  const invitations = await gh.list<{ id?: unknown; login?: unknown }>(`/orgs/${segment(org)}/invitations`);
  const invitation = invitations.find((entry) => typeof entry.login === "string" && entry.login.toLowerCase() === login.toLowerCase());
  if (typeof invitation?.id !== "number") return "none";
  await gh.send("DELETE", `/orgs/${segment(org)}/invitations/${invitation.id}`);
  return "cancelled";
}
