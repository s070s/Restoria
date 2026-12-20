import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_NOT_REACHED_PROBLEM, ALL_ACCOUNTS_RESOURCE, coversAllAccounts, KEY_LIMITED_PROBLEM, KEY_WIDENING_STEPS } from "./key-widening";

const ACCOUNT = "com.cloudflare.api.account.c37183c7ff194115979e93e5b6228d1b";
const ALL_ZONES = "com.cloudflare.api.account.zone.*";

test("coversAllAccounts: «All accounts», chosen accounts, or nothing about accounts", () => {
  assert.equal(coversAllAccounts([{ effect: "allow", resources: { [ALL_ACCOUNTS_RESOURCE]: "*" } }]), true);
  assert.equal(coversAllAccounts([{ effect: "allow", resources: { [ACCOUNT]: "*" } }, { effect: "allow", resources: { [ALL_ZONES]: "*" } }]), false);
  assert.equal(coversAllAccounts([{ effect: "allow", resources: { [ACCOUNT]: "*" } }, { effect: "allow", resources: { [ALL_ACCOUNTS_RESOURCE]: "*" } }]), true);
  // A deny never widens, and «All zones» alone says nothing about accounts.
  assert.equal(coversAllAccounts([{ effect: "deny", resources: { [ALL_ACCOUNTS_RESOURCE]: "*" } }]), null);
  assert.equal(coversAllAccounts([{ effect: "allow", resources: { [ALL_ZONES]: "*" } }]), null);
  assert.equal(coversAllAccounts([{ effect: "allow", resources: { "com.cloudflare.api.user.u1": "*" } }]), null);
  assert.equal(coversAllAccounts([]), null);
});

test("the prompt gives the exact click path, the same in every place it is shown", () => {
  for (const words of ["My Profile", "API Tokens", "restoria-control-plane", "Account Resources", "All accounts", "Update token", "Super Administrator"]) {
    assert.ok(KEY_WIDENING_STEPS.includes(words), words);
  }
  // Each problem is one sentence of its own: the clicks are the banner's fold, never repeated inside the sentence.
  for (const problem of [KEY_LIMITED_PROBLEM, ACCOUNT_NOT_REACHED_PROBLEM]) {
    assert.ok(problem.endsWith("."), problem);
    assert.ok(!problem.includes(KEY_WIDENING_STEPS), problem);
  }
});
