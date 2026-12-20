/**
 * The permissions the editor's Cloudflare key `restoria-control-plane` needs (plan 62, item 12): one list, the single
 * source for «Ρυθμίσεις δημοσίευσης…»'s tick-list, the refusal sentences of `publish/http.ts` and the docs
 * (`docs/owner/HUMAN-AND-HANDOVER-STEPS/` A5 and `docs/developer/ACCESS-MODEL/` §10, compared with this
 * list by `key-permissions.test.ts`). Pure, so the settings dialog can show it too.
 *
 * Each entry is written as Cloudflare's dashboard shows it when the key is edited (scope → name → level). Cloudflare's
 * API names the same permission groups differently in `GET /user/tokens/{id}` («Workers Scripts Write» for the
 * dashboard's «Workers Scripts: Edit»), so a key's groups are compared by name and level, with the API's own names
 * where they differ (`apiNames`).
 */

export type PermissionScope = "Account" | "User" | "Zone";
type PermissionLevel = "Edit" | "Read" | "Revoke";

export interface KeyPermission {
  readonly scope: PermissionScope;
  /** The permission's name in the dashboard's second dropdown. */
  readonly name: string;
  readonly level: PermissionLevel;
  /** The permission group's other names in Cloudflare's API, without the level («Turnstile Sites»). */
  readonly apiNames?: readonly string[];
}

/**
 * Every permission the key needs, in the dashboard's order of scopes. Plan 62 Phase 2 dropped the three Access rows
 * and Workers KV Storage with `/admin` (the tick-list then offers to remove them from the key).
 */
export const REQUIRED_KEY_PERMISSIONS: readonly KeyPermission[] = [
  { scope: "Account", name: "Workers Scripts", level: "Edit" },
  { scope: "Account", name: "Account Settings", level: "Edit" },
  { scope: "Account", name: "Workers Builds Configuration", level: "Edit", apiNames: ["Workers CI"] },
  { scope: "Account", name: "Turnstile", level: "Edit", apiNames: ["Turnstile Sites"] },
  { scope: "User", name: "API Tokens", level: "Edit" },
  { scope: "User", name: "User Details", level: "Read" },
  // «Λογαριασμός Cloudflare του γιατρού» reads and accepts the Doctor's invitation (`/memberships`; live run 2026-12-10).
  { scope: "User", name: "Memberships", level: "Edit" },
  { scope: "Zone", name: "Zone", level: "Edit" },
  { scope: "Zone", name: "DNS", level: "Edit" },
  { scope: "Zone", name: "Workers Routes", level: "Edit" },
  { scope: "Zone", name: "Single Redirect", level: "Edit", apiNames: ["Dynamic URL Redirects"] },
  { scope: "Zone", name: "Zone Settings", level: "Edit" },
];

/** «Account → Workers Scripts → Edit»: the dashboard's three dropdowns, as the tick-list shows them. */
export function permissionClickPath(permission: KeyPermission): string {
  return `${permission.scope} → ${permission.name} → ${permission.level}`;
}

/** The dashboard's «Edit» is the API's «Write»; the other levels have the same word. */
const API_LEVEL_WORDS: Readonly<Record<string, PermissionLevel>> = { write: "Edit", edit: "Edit", read: "Read", revoke: "Revoke" };

interface ParsedGroup {
  readonly name: string;
  readonly level: PermissionLevel;
}

/** «Workers Scripts Write» (API) or «Workers Scripts: Edit» (dashboard) as name + level; `null` without a level. */
export function parsePermissionGroupName(groupName: string): ParsedGroup | null {
  const match = /^(.*?)[:\s]+(\w+)$/.exec(groupName.trim());
  if (!match) return null;
  const level = API_LEVEL_WORDS[match[2].toLowerCase()];
  if (!level || !match[1]) return null;
  return { name: match[1], level };
}

function sameName(left: string, right: string): boolean {
  return left.localeCompare(right, "en", { sensitivity: "accent" }) === 0;
}

/** Whether a group of the key gives `permission`: the same name (or an API alias), and its level or Edit over Read. */
function groupGives(group: ParsedGroup, permission: KeyPermission): boolean {
  const names = [permission.name, ...(permission.apiNames ?? [])];
  if (!names.some((name) => sameName(name, group.name))) return false;
  if (group.level === permission.level) return true;
  return permission.level === "Read" && group.level === "Edit";
}

/** One line of the tick-list: a needed permission and whether the key has it. */
export interface PermissionTick {
  readonly permission: KeyPermission;
  readonly granted: boolean;
}

/** What the key's permission groups (their names, as Cloudflare's API lists them) mean for the editor. */
interface KeyPermissionReport {
  readonly ticks: readonly PermissionTick[];
  /** Groups of the key the editor does not use (they may be removed from it), as the API names them. */
  readonly unused: readonly string[];
}

/** Every needed permission ticked or not, and the key's groups nothing here needs. */
export function keyPermissionReport(groupNames: readonly string[], required: readonly KeyPermission[] = REQUIRED_KEY_PERMISSIONS): KeyPermissionReport {
  const groups = groupNames.map((groupName) => ({ groupName, parsed: parsePermissionGroupName(groupName) }));
  const ticks = required.map((permission) => ({
    permission,
    granted: groups.some((group) => group.parsed !== null && groupGives(group.parsed, permission)),
  }));
  const unused = groups
    .filter((group) => group.parsed === null || !required.some((permission) => groupGives(group.parsed as ParsedGroup, permission)))
    .map((group) => group.groupName);
  return { ticks, unused: [...new Set(unused)] };
}
