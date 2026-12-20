import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { KEY_SCOPE_LABELS, KeyPermissionsList } from "../components/key-permissions-list";
import { REQUIRED_KEY_PERMISSIONS } from "./key-permissions";

/** «Άδειες κλειδιού» in Cloudflare's three groups (plan 62 Phase 5, D3): Account, User, Zone, each line ticked. */

const draw = (groups: readonly string[] | undefined) => renderToStaticMarkup(createElement(KeyPermissionsList, { groups }));

test("the tick-list is grouped Account → User → Zone, each group under its Greek and Cloudflare name", () => {
  const markup = draw([]);
  const positions = (["Account", "User", "Zone"] as const).map((scope) => markup.indexOf(KEY_SCOPE_LABELS[scope]));
  assert.ok(positions.every((position) => position >= 0), "every group is drawn");
  assert.deepEqual([...positions].sort((left, right) => left - right), positions, "in the dashboard's order");
  assert.equal((markup.match(/role="group"/g) ?? []).length, 3);
  // Each permission once, under its group, without repeating the scope.
  assert.equal((markup.match(/<li/g) ?? []).length, REQUIRED_KEY_PERMISSIONS.length);
  assert.ok(markup.includes("Workers Scripts → Edit"));
  assert.ok(!markup.includes("Account → Workers Scripts"));
  const zoneStart = markup.indexOf(KEY_SCOPE_LABELS.Zone);
  assert.ok(markup.indexOf("DNS → Edit") > zoneStart, "DNS sits in the Zone group");
});

test("a read key ticks what it has and marks what is missing", () => {
  const granted = REQUIRED_KEY_PERMISSIONS.filter((permission) => permission.name !== "DNS").map((permission) => `${permission.name}: ${permission.level}`);
  const markup = draw(granted);
  assert.equal((markup.match(/class="cp-key-granted"/g) ?? []).length, REQUIRED_KEY_PERMISSIONS.length - 1);
  assert.equal((markup.match(/class="cp-key-missing"/g) ?? []).length, 1);
  assert.ok(markup.includes(`Λείπουν 1 από τις ${REQUIRED_KEY_PERMISSIONS.length} άδειες.`));
  assert.ok(!draw(undefined).includes(`class="cp-key-granted"`), "unread: nothing ticked");
});

test("a key that may edit API tokens is sent to «Κλειδί για όλους τους πελάτες»; one that may not gets the Cloudflare path", () => {
  const grantedExcept = (name: string) => REQUIRED_KEY_PERMISSIONS.filter((permission) => permission.name !== name).map((permission) => `${permission.name}: ${permission.level}`);
  const editsItself = draw(grantedExcept("Memberships"));
  assert.ok(editsItself.includes("«Λογαριασμοί και κλειδιά…» → «Κλειδί για όλους τους πελάτες»"));
  assert.ok(!editsItself.includes("My Profile → API Tokens"));
  const cannot = draw(grantedExcept("API Tokens"));
  assert.ok(cannot.includes("My Profile → API Tokens → restoria-control-plane"));
  assert.ok(!cannot.includes("Κλειδί για όλους τους πελάτες"));
});
