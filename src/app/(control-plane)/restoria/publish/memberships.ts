/**
 * The Owner's own Cloudflare memberships (RS-AUTO 05-b, API-FACTS CF-M1, CF-M2, CF-A1, CF-A2): which accounts
 * invited him and wait for an answer, accepting one invitation after he confirmed the account's name, and the facts
 * of an account the workflows show (its name and workers.dev subdomain).
 *
 * Accepting joins another person's account, so the account name the Owner saw is checked again against a fresh read
 * before the one write. Reading and accepting need the user permission «Memberships: Edit» (`http.ts` names it in
 * its refusal sentence). Plain functions: the workflow steps that call them come later.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import type { CloudflareClient } from "./http";
import { redact } from "./redact";
import { readAccountSubdomain } from "./workers-api";

const STATUS_PENDING = "pending";
const STATUS_ACCEPTED = "accepted";
/** Cloudflare's error code for an account that has no workers.dev subdomain (API-FACTS CF-A2). */
const NO_SUBDOMAIN_CODE = "7003";

const INVITATION_GONE_SENTENCE = "Η πρόσκληση δεν υπάρχει πια στο Cloudflare ή δεν περιμένει απάντηση. Ανανεώστε τη λίστα και δοκιμάστε ξανά.";
const ACCOUNT_DIFFERS_SENTENCE =
  "Η πρόσκληση αφορά τον λογαριασμό «{found}» και όχι τον «{expected}» που επιβεβαιώσατε, οπότε δεν έγινε αποδεκτή. Ανανεώστε τη λίστα και επιβεβαιώστε ξανά.";
const NOT_ACCEPTED_SENTENCE = "Το Cloudflare δεν επιβεβαίωσε ότι η πρόσκληση έγινε αποδεκτή. Ελέγξτε τη λίστα των λογαριασμών σας και δοκιμάστε ξανά.";

interface Membership {
  readonly id?: unknown;
  readonly status?: unknown;
  readonly account?: { readonly id?: unknown; readonly name?: unknown } | null;
}

export interface PendingInvitation {
  readonly membershipId: string;
  readonly accountId: string;
  readonly accountName: string;
}

export interface AccountFacts {
  readonly id: string;
  readonly name: string;
  /** `<sub>` of `<worker>.<sub>.workers.dev`, or `null` when the account has none yet. */
  readonly workersSubdomain: string | null;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function toInvitation(membership: Membership): PendingInvitation | null {
  const membershipId = text(membership.id);
  const accountId = text(membership.account?.id);
  if (membershipId === "" || accountId === "") return null;
  return { membershipId, accountId, accountName: text(membership.account?.name) };
}

function refusal(reason: string, sentence: string, values?: Record<string, string>): SiteError {
  return new SiteError("invalid_request", 400, redact(ui(sentence, values)), { reason });
}

/** Every membership of the key's user. GET only. */
async function listMemberships(cf: CloudflareClient): Promise<Membership[]> {
  return cf.list<Membership>("/memberships");
}

/** The invitations that wait for an answer (`status: "pending"`), in Cloudflare's order. GET only. */
export async function pendingInvitations(cf: CloudflareClient): Promise<PendingInvitation[]> {
  const memberships = await listMemberships(cf);
  return memberships.filter((membership) => membership.status === STATUS_PENDING).flatMap((membership) => toInvitation(membership) ?? []);
}

/**
 * Accept one invitation. The membership is read again first: it must still exist and carry exactly the account name
 * the Owner confirmed, else nothing is written (`invalid_request`). An invitation that is already accepted is left
 * alone (no write), so a repeated run changes nothing.
 */
export async function acceptInvitation(cf: CloudflareClient, membershipId: string, expectedAccountName: string): Promise<PendingInvitation> {
  const membership = (await listMemberships(cf)).find((entry) => entry.id === membershipId);
  const invitation = membership ? toInvitation(membership) : null;
  if (!membership || !invitation) throw refusal("invitation_gone", INVITATION_GONE_SENTENCE);
  if (invitation.accountName.trim() !== expectedAccountName.trim()) {
    throw refusal("account_name_differs", ACCOUNT_DIFFERS_SENTENCE, { found: invitation.accountName, expected: expectedAccountName.trim() });
  }
  if (membership.status === STATUS_ACCEPTED) return invitation;
  if (membership.status !== STATUS_PENDING) throw refusal("invitation_gone", INVITATION_GONE_SENTENCE);

  const answer = await cf.send<{ status?: unknown } | null>("PUT", `/memberships/${encodeURIComponent(membershipId)}`, { status: STATUS_ACCEPTED });
  if (answer?.status !== STATUS_ACCEPTED) throw refusal("not_accepted", NOT_ACCEPTED_SENTENCE);
  return invitation;
}

/** The workers.dev subdomain, or `null` when Cloudflare says the account has none (404, or code 7003 on any status). */
async function subdomainOrNull(cf: CloudflareClient, accountId: string): Promise<string | null> {
  try {
    return await readAccountSubdomain(cf, accountId);
  } catch (err) {
    const messages = err instanceof SiteError && Array.isArray(err.details.messages) ? err.details.messages : [];
    if (messages.some((message) => String(message).startsWith(`${NO_SUBDOMAIN_CODE}:`))) return null;
    throw err;
  }
}

/** The account's id, name and workers.dev subdomain (`null` when it has none). GET only. */
export async function readAccountFacts(cf: CloudflareClient, accountId: string): Promise<AccountFacts> {
  const account = await cf.get<{ id?: unknown; name?: unknown }>(`/accounts/${encodeURIComponent(accountId)}`);
  return { id: text(account.id) || accountId, name: text(account.name), workersSubdomain: await subdomainOrNull(cf, accountId) };
}
