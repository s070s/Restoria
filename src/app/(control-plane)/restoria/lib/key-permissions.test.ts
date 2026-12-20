import assert from "node:assert/strict";
import { test } from "node:test";
import { MANUALS, type ManualId } from "@/lib/docs-map";
import { readManual } from "@/lib/test-fixtures/docs-check";
import { cloudflarePermissionNames } from "../publish/http";
import {
  keyPermissionReport,
  parsePermissionGroupName,
  permissionClickPath,
  REQUIRED_KEY_PERMISSIONS,
  type KeyPermission,
} from "./key-permissions";

/** «Workers Scripts: Edit»: how a permission is named in a sentence. */
const permissionLabel = (permission: Pick<KeyPermission, "name" | "level">): string => `${permission.name}: ${permission.level}`;

/** The key's groups as Cloudflare's API names them, one per needed permission (the API's own words). */
const ALL_GROUPS = [
  "Workers Scripts Write",
  "Account Settings Write",
  "Workers CI Write",
  "Turnstile Sites Write",
  "API Tokens Write",
  "User Details Read",
  "Memberships Write",
  "Zone Write",
  "DNS Write",
  "Workers Routes Write",
  "Dynamic URL Redirects Write",
  "Zone Settings Write",
];

test("parsePermissionGroupName: the API's «Write» is the dashboard's «Edit»; a name keeps its own colon", () => {
  assert.deepEqual(parsePermissionGroupName("Workers Scripts Write"), { name: "Workers Scripts", level: "Edit" });
  assert.deepEqual(parsePermissionGroupName("User Details Read"), { name: "User Details", level: "Read" });
  assert.deepEqual(parsePermissionGroupName("Access: Apps and Policies Revoke"), { name: "Access: Apps and Policies", level: "Revoke" });
  assert.deepEqual(parsePermissionGroupName("Zone Settings: Edit"), { name: "Zone Settings", level: "Edit" });
  assert.equal(parsePermissionGroupName("Zone"), null);
  assert.equal(parsePermissionGroupName("Billing Something"), null);
});

test("keyPermissionReport: a key with every group is all ticks, nothing unused", () => {
  const report = keyPermissionReport(ALL_GROUPS);
  assert.deepEqual(report.ticks.filter((tick) => !tick.granted), []);
  assert.deepEqual(report.unused, []);
  // The dashboard's own words count too («Single Redirect: Edit», «Turnstile Write»).
  const dashboardWords = keyPermissionReport(["Single Redirect Write", "Turnstile Write"]);
  const granted = dashboardWords.ticks.filter((tick) => tick.granted).map((tick) => tick.permission.name);
  assert.deepEqual(granted, ["Turnstile", "Single Redirect"]);
});

test("keyPermissionReport: the practice key without Zone Settings shows it ✗, and its unused groups (KV went with /admin)", () => {
  const groups = ALL_GROUPS.filter((name) => name !== "Zone Settings Write");
  const report = keyPermissionReport([...groups, "Workers KV Storage Write", "Workers R2 Storage Write", "Account Settings Read"]);
  const missing = report.ticks.filter((tick) => !tick.granted).map((tick) => permissionLabel(tick.permission));
  assert.deepEqual(missing, ["Zone Settings: Edit"]);
  assert.deepEqual(report.unused, ["Workers KV Storage Write", "Workers R2 Storage Write", "Account Settings Read"]);
});

test("keyPermissionReport: a key made before plan 62 lists its three Access groups as unused (they may go)", () => {
  const accessGroups = [
    "Access: Apps and Policies Write",
    "Access: Apps and Policies Revoke",
    "Access: Organizations, Identity Providers, and Groups Write",
  ];
  const report = keyPermissionReport([...ALL_GROUPS, ...accessGroups]);
  assert.deepEqual(report.ticks.filter((tick) => !tick.granted), []);
  assert.deepEqual(report.unused, accessGroups);
});

test("keyPermissionReport: Edit gives Read, Read never gives Edit, Revoke is its own", () => {
  const userDetails: KeyPermission = { scope: "User", name: "User Details", level: "Read" };
  const revoke: KeyPermission = { scope: "Account", name: "Access: Apps and Policies", level: "Revoke" };
  assert.equal(keyPermissionReport(["User Details Write"], [userDetails]).ticks[0].granted, true);
  assert.equal(keyPermissionReport(["Access: Apps and Policies Write"], [revoke]).ticks[0].granted, false);
  const settings: KeyPermission = { scope: "Account", name: "Account Settings", level: "Edit" };
  assert.equal(keyPermissionReport(["Account Settings Read"], [settings]).ticks[0].granted, false);
});

test("every permission a refusal names (http.ts) is one the list holds, or the Read of an Edit it holds", () => {
  const labels = new Set(REQUIRED_KEY_PERMISSIONS.map(permissionLabel));
  for (const name of cloudflarePermissionNames()) {
    const asEdit = name.replace(/: Read$/, ": Edit");
    assert.ok(labels.has(name) || labels.has(asEdit), `${name} is not in REQUIRED_KEY_PERMISSIONS`);
  }
});

/** The `- [ ]` lines of a doc's key list (between `start` and `end`), as «Scope → Name → Level». */
function docTickList(id: ManualId, start: string, end: string): string[] {
  const text = readManual(process.cwd(), id);
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${MANUALS[id]}: the key list between «${start}» and «${end}» was not found`);
  return text
    .slice(from, to)
    .split("\n")
    .map((line) => /^\s*- \[ \] (.*)$/.exec(line)?.[1])
    .filter((line): line is string => line !== undefined)
    .map((line) => {
      const bare = line
        .replace(/\*/g, "")
        .replace(/\s+\(.*$/, "")
        .replace(/^(\w+): (.*) · (\w+)$/, "$1 → $2 → $3") // «Account: Workers Scripts · Edit» (human-steps A5)
        .trim();
      const [scope, ...rest] = bare.split(" → ");
      if (rest.length === 2) return `${scope} → ${rest[0]} → ${rest[1]}`;
      const nameAndLevel = rest.join(" → ");
      const colon = nameAndLevel.lastIndexOf(": ");
      return `${scope} → ${nameAndLevel.slice(0, colon)} → ${nameAndLevel.slice(colon + 2)}`;
    });
}

test("the docs' key tick-lists hold exactly REQUIRED_KEY_PERMISSIONS (one source)", () => {
  const expected = REQUIRED_KEY_PERMISSIONS.map(permissionClickPath).sort();
  const humanSteps = docTickList("humanSteps", "**Quick checklist** (12 permission rows", "1. Log in as **you**");
  assert.deepEqual([...humanSteps].sort(), expected, `${MANUALS.humanSteps} A5`);
  const accessModel = docTickList("accessModel", "**The Cloudflare key.**", "Zone Resources:");
  assert.deepEqual([...accessModel].sort(), expected, `${MANUALS.accessModel} §10`);
});
