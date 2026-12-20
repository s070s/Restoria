/**
 * The values of Cloudflare's pre-filled «create key» form for the control-plane key (RS-AUTO-03-a, API-FACTS CF-T9):
 * a user key's form takes only short permission keys and drops an unknown one silently, so each permission carries
 * every short key it may go by. Tried live 2026-12-10: the form opened with all eleven permissions it then had ticked, so
 * nothing is ticked by hand; «Memberships», added after that run, is not tried in the form yet. Pure.
 */
import { permissionClickPath, REQUIRED_KEY_PERMISSIONS, type KeyPermission } from "./key-permissions";

/** The key's name in Cloudflare's list. */
export const CP_KEY_NAME = "Restoria editor";

/**
 * The short keys of a permission, by its dashboard name: the docs list one for the first group (API-FACTS §1.2); the
 * others have none in the docs, and the names Cloudflare might use all go in, since the form keeps only the one it knows
 * (live 2026-12-10: each of these permissions came out ticked). «Memberships» is not tried live yet.
 */
export const TEMPLATE_KEYS: Readonly<Record<string, readonly string[]>> = {
  "Workers Scripts": ["workers_scripts"],
  "Account Settings": ["account_settings"],
  "Workers KV Storage": ["workers_kv_storage"],
  "Workers R2 Storage": ["workers_r2"],
  Zone: ["zone"],
  DNS: ["dns"],
  "Workers Routes": ["workers_routes"],
  "Zone Settings": ["zone_settings"],
  "Workers Builds Configuration": ["workers_ci", "workers_builds", "workers_builds_configuration", "workers_ci_configuration"],
  Turnstile: ["turnstile", "turnstile_sites", "challenge_widgets"],
  "API Tokens": ["api_tokens", "user_api_tokens", "api_token"],
  "User Details": ["user_details", "user_detail"],
  "Single Redirect": ["single_redirect", "single_redirects", "dynamic_url_redirects", "dynamic_redirect", "redirect_rules"],
  Memberships: ["memberships", "membership", "user_memberships"],
};

/** The form's entries for one permission: each of its short keys with the level (none when it has no short key). */
export function templateEntries(name: string, type: string): { key: string; type: string }[] {
  return (TEMPLATE_KEYS[name] ?? []).map((key) => ({ key, type }));
}

/** The form's word for a level: «Edit» is `edit`, «Read» `read`, «Revoke» `revoke`. */
function templateType(permission: KeyPermission): string {
  return permission.level.toLowerCase();
}

/** The `permissionGroupKeys` JSON of the key's permissions. */
export function templateKeys(required: readonly KeyPermission[] = REQUIRED_KEY_PERMISSIONS): string {
  return JSON.stringify(required.flatMap((permission) => templateEntries(permission.name, templateType(permission))));
}

/** The permissions the form cannot fill in (none today), as the dashboard's three dropdowns name them. */
export function handTickedPermissions(required: readonly KeyPermission[] = REQUIRED_KEY_PERMISSIONS): string[] {
  return required.filter((permission) => !Object.hasOwn(TEMPLATE_KEYS, permission.name)).map(permissionClickPath);
}
