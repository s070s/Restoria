/**
 * The values of Cloudflare's pre-filled «create key» form for a site's BUILD key (RS-AUTO-06-b, API-FACTS CF-T8b and
 * CF-T9): the key the Doctor makes in his own account for Workers Builds carries the permissions Cloudflare's own
 * auto-created build key carries. Every permission goes in with its short keys (`cp-key-template.ts`), so nothing is
 * ticked by hand. Pure.
 */
import { templateEntries, TEMPLATE_KEYS } from "./cp-key-template";

/** The key's name in the form; the editor registers it under `restoria-build-<slug>` (`doctor-build-key.ts`). */
export const BUILD_KEY_NAME = "restoria-build";

/** The build key's permissions, as the dashboard's dropdowns name them, with the form's level word. */
const BUILD_PERMISSIONS: readonly { readonly scope: string; readonly name: string; readonly type: "read" | "edit" }[] = [
  { scope: "Account", name: "Account Settings", type: "read" },
  { scope: "Account", name: "Workers Scripts", type: "edit" },
  { scope: "Account", name: "Workers KV Storage", type: "edit" },
  { scope: "Account", name: "Workers R2 Storage", type: "edit" },
  { scope: "Zone", name: "Workers Routes", type: "edit" },
  { scope: "User", name: "User Details", type: "read" },
  { scope: "User", name: "Memberships", type: "read" },
];

/** The `permissionGroupKeys` JSON of the build key's pre-filled permissions. */
export function buildTemplateKeys(): string {
  return JSON.stringify(BUILD_PERMISSIONS.flatMap((permission) => templateEntries(permission.name, permission.type)));
}

/** The build key's permissions to tick by hand (none today): those without a short key. */
export function buildHandTickedPermissions(): string[] {
  return BUILD_PERMISSIONS.filter((permission) => !Object.hasOwn(TEMPLATE_KEYS, permission.name)).map(
    (permission) => `${permission.scope} → ${permission.name} → ${permission.type === "read" ? "Read" : "Edit"}`,
  );
}
