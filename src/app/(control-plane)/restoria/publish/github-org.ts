/**
 * The Restoria GitHub organization's member settings and its private backup repository (RS-AUTO 14-a/b/c, API-FACTS
 * GH-O1, GH-O3): read the settings, tell what differs from the wanted ones, fix what `PATCH /orgs/{org}` can fix
 * (base permission, repository creation, private forking) and report what only a click can (deleting repositories,
 * changing visibility, inviting outside collaborators: GitHub does not let the API write them), and make the backup
 * repository private or leave it be. Plain functions: the workflow steps that call them come later.
 *
 * The wanted values come from the Owner manual `docs/owner/OWNER-ACCOUNTS/03-the-github-organization-restoria-sites.md`
 * («Member settings» table; `docs/owner/HUMAN-AND-HANDOVER-STEPS` points to it): base permission Write, repository
 * creation on and private only, forking of private repositories off, and the three click-only rows off. That manual
 * says `members_can_create_public_repositories=false` may have no effect on a free organization, so
 * `applyOrgSettings` reads GitHub's answer back and lists such a field as `notTaken` instead of calling it done.
 *
 * Reading or changing an organization needs a gh login that is an owner with the `admin:org` scope. When GitHub
 * answers 403 or 404 to those calls, the sentence says so and `details.technician` is the command that adds the
 * scope (as `readGithubToken` carries its command).
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import { publishError } from "./errors";
import type { GithubClient } from "./http";
import { redact } from "./redact";

/** Adds the `admin:org` scope to the gh login (a technician's command, shown closed next to the sentence). */
export const GH_REFRESH_ADMIN_ORG = "gh auth refresh -h github.com -s admin:org";
/** The deep link table's id of the organization's Member privileges page (`lib/deep-links.ts`). */
export const MEMBER_PRIVILEGES_DEEP_LINK_ID = "gh-org-member-privileges";

/** The settings `PATCH /orgs/{org}` can write, with the values the Owner manual wants. */
export const WANTED_ORG_SETTINGS = {
  default_repository_permission: "write",
  members_can_create_repositories: true,
  members_can_create_public_repositories: false,
  members_can_fork_private_repositories: false,
} as const;

/** The settings GitHub shows but does not let the API write: click only, off. */
export const WANTED_CLICK_ONLY_SETTINGS = {
  members_can_delete_repositories: false,
  members_can_change_repo_visibility: false,
  members_can_invite_outside_collaborators: false,
} as const;

type FixableField = keyof typeof WANTED_ORG_SETTINGS;
type ClickOnlyField = keyof typeof WANTED_CLICK_ONLY_SETTINGS;
export type OrgSettings = Readonly<Partial<Record<FixableField | ClickOnlyField, string | boolean>>>;

export interface OrgSettingDifference {
  readonly field: FixableField;
  /** `"unknown"` when GitHub's answer did not carry the field. */
  readonly current: string | boolean;
  readonly wanted: string | boolean;
}

export interface ClickOnlyDifference {
  readonly field: ClickOnlyField;
  readonly current: string | boolean;
  readonly wanted: boolean;
  readonly deepLinkId: typeof MEMBER_PRIVILEGES_DEEP_LINK_ID;
}

export interface OrgDifferences {
  readonly fixable: readonly OrgSettingDifference[];
  readonly clickOnly: readonly ClickOnlyDifference[];
}

export interface AppliedOrgSettings {
  /** The fields sent (none: no call was made). */
  readonly sent: readonly FixableField[];
  /** Sent fields that GitHub's answer still shows as different (a plan that ignores them). */
  readonly notTaken: readonly FixableField[];
}

export interface BackupRepo {
  readonly fullName: string;
  /** `true` when the repository was made now. */
  readonly created: boolean;
}

const UNKNOWN = "unknown";
const ORG_NAME = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const REPO_NAME = /^[A-Za-z0-9._-]+$/;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

const ORG_NO_ACCESS_SENTENCE =
  "Το GitHub δεν επέτρεψε την ανάγνωση ή την αλλαγή των ρυθμίσεων του οργανισμού «{org}». Ή το όνομα δεν είναι σωστό ή η σύνδεση αυτού του υπολογιστή στο GitHub δεν έχει την άδεια διαχειριστή οργανισμού· ζητήστε από τον τεχνικό σας να την προσθέσει.";
const BAD_NAME_SENTENCE = "Το όνομα «{name}» δεν είναι σωστό για οργανισμό ή αποθετήριο GitHub.";
const REPO_PUBLIC_SENTENCE = "Το αποθετήριο «{repo}» είναι δημόσιο. Δεν άλλαξε τίποτα· κάντε το ιδιωτικό στο GitHub (Settings → Danger Zone) και δοκιμάστε ξανά.";
const REPO_NOT_PRIVATE_SENTENCE = "Το GitHub δεν δημιούργησε ιδιωτικό αποθετήριο «{repo}». Ελέγξτε το στο GitHub πριν συνεχίσετε.";

const segment = encodeURIComponent;

function invalid(reason: string, sentence: string, values: Record<string, string>): SiteError {
  return new SiteError("invalid_request", 400, redact(ui(sentence, values)), { reason });
}

function checkNames(org: string, repo?: string): void {
  if (!ORG_NAME.test(org)) throw invalid("bad_name", BAD_NAME_SENTENCE, { name: org });
  if (repo !== undefined && !REPO_NAME.test(repo)) throw invalid("bad_name", BAD_NAME_SENTENCE, { name: repo });
}

/** A 403 or 404 on an organization call: the sign-in lacks `admin:org` (or the name is wrong); the technician adds the scope. */
async function withAdminOrgHint<T>(org: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    const status = err instanceof SiteError ? err.details.status : undefined;
    if (!(err instanceof SiteError) || (status !== HTTP_FORBIDDEN && status !== HTTP_NOT_FOUND)) throw err;
    throw publishError("provider_auth", { ...err.details, reason: "org_admin_scope", technician: GH_REFRESH_ADMIN_ORG }, ui(ORG_NO_ACCESS_SENTENCE, { org }));
  }
}

function pick(answer: Record<string, unknown> | null, fields: readonly string[]): OrgSettings {
  const settings: Record<string, string | boolean> = {};
  for (const field of fields) {
    const value = answer?.[field];
    if (typeof value === "string" || typeof value === "boolean") settings[field] = value;
  }
  return settings;
}

/** The organization's member settings as they are now (a field GitHub does not answer is absent). GET only. */
export async function readOrgSettings(gh: GithubClient, org: string): Promise<OrgSettings> {
  checkNames(org);
  const answer = await withAdminOrgHint(org, () => gh.get<Record<string, unknown> | null>(`/orgs/${segment(org)}`));
  return pick(answer, [...Object.keys(WANTED_ORG_SETTINGS), ...Object.keys(WANTED_CLICK_ONLY_SETTINGS)]);
}

/** What differs from the wanted settings: `fixable` by the API, `clickOnly` only on GitHub's page. An absent answer counts as different. */
export function orgSettingDifferences(current: OrgSettings): OrgDifferences {
  const fixable = (Object.keys(WANTED_ORG_SETTINGS) as FixableField[])
    .filter((field) => current[field] !== WANTED_ORG_SETTINGS[field])
    .map((field) => ({ field, current: current[field] ?? UNKNOWN, wanted: WANTED_ORG_SETTINGS[field] }));
  const clickOnly = (Object.keys(WANTED_CLICK_ONLY_SETTINGS) as ClickOnlyField[])
    .filter((field) => current[field] !== WANTED_CLICK_ONLY_SETTINGS[field])
    .map((field) => ({ field, current: current[field] ?? UNKNOWN, wanted: WANTED_CLICK_ONLY_SETTINGS[field], deepLinkId: MEMBER_PRIVILEGES_DEEP_LINK_ID }) as const);
  return { fixable, clickOnly };
}

/**
 * One `PATCH /orgs/{org}` with the fixable fields only (the click-only ones are never sent). Nothing fixable: no call.
 * GitHub's answer is read back, so a field it ignores is listed as `notTaken`.
 */
export async function applyOrgSettings(gh: GithubClient, org: string, differences: OrgDifferences): Promise<AppliedOrgSettings> {
  checkNames(org);
  if (differences.fixable.length === 0) return { sent: [], notTaken: [] };
  const body = Object.fromEntries(differences.fixable.map((difference) => [difference.field, difference.wanted]));
  const answer = await withAdminOrgHint(org, () => gh.send<Record<string, unknown> | null>("PATCH", `/orgs/${segment(org)}`, body));
  const after = pick(answer, differences.fixable.map((difference) => difference.field));
  return {
    sent: differences.fixable.map((difference) => difference.field),
    notTaken: differences.fixable.filter((difference) => after[difference.field] !== difference.wanted).map((difference) => difference.field),
  };
}

/**
 * Make sure the private repository `name` exists in `org`. It exists and is private (or internal): no write. It
 * exists and is public: refused, never changed. Missing: created with `private: true`.
 */
export async function ensureBackupRepo(gh: GithubClient, org: string, name: string): Promise<BackupRepo> {
  checkNames(org, name);
  const path = `/repos/${segment(org)}/${segment(name)}`;
  const existing = await gh.getOrNull<{ full_name?: unknown; private?: unknown } | null>(path);
  if (existing) {
    if (existing.private !== true) throw invalid("repo_public", REPO_PUBLIC_SENTENCE, { repo: `${org}/${name}` });
    return { fullName: typeof existing.full_name === "string" ? existing.full_name : `${org}/${name}`, created: false };
  }
  const created = await gh.send<{ full_name?: unknown; private?: unknown } | null>("POST", `/orgs/${segment(org)}/repos`, { name, private: true });
  if (created?.private !== true) throw publishError("provider_error", { provider: "github", reason: "repo_not_private" }, ui(REPO_NOT_PRIVATE_SENTENCE, { repo: `${org}/${name}` }));
  return { fullName: typeof created.full_name === "string" ? created.full_name : `${org}/${name}`, created: true };
}
