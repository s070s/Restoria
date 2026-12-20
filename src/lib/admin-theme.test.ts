import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  ADMIN_THEME_BOOT_SCRIPT,
  ADMIN_THEME_KEY,
  applyAdminTheme,
  isAdminTheme,
  nextAdminTheme,
  readAdminTheme,
  storeAdminTheme,
} from "./admin-theme";

/** A stand-in browser: an `<html>` with attributes and a `localStorage` that may refuse every call. */
function fakeBrowser(options: { storageThrows?: boolean } = {}) {
  const attributes = new Map<string, string>();
  const stored = new Map<string, string>();
  const refuse = () => {
    throw new Error("SecurityError");
  };
  const localStorage = {
    getItem: (key: string) => (options.storageThrows ? refuse() : (stored.get(key) ?? null)),
    setItem: (key: string, value: string) => (options.storageThrows ? refuse() : stored.set(key, value)),
  };
  const documentElement = {
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name),
    getAttribute: (name: string) => attributes.get(name) ?? null,
  };
  Object.assign(globalThis, { window: { localStorage }, document: { documentElement }, localStorage });
  return { attributes, stored, documentElement };
}

afterEach(() => {
  for (const name of ["window", "document", "localStorage"]) Reflect.deleteProperty(globalThis, name);
});

test("readAdminTheme: «system» by default, the stored choice when it is a known theme", () => {
  const browser = fakeBrowser();
  assert.equal(readAdminTheme(), "system");
  browser.stored.set(ADMIN_THEME_KEY, "dark");
  assert.equal(readAdminTheme(), "dark");
  browser.stored.set(ADMIN_THEME_KEY, "purple");
  assert.equal(readAdminTheme(), "system", "an unknown value is ignored");
});

test("storeAdminTheme and readAdminTheme never throw when storage is blocked", () => {
  fakeBrowser({ storageThrows: true });
  assert.equal(readAdminTheme(), "system");
  assert.doesNotThrow(() => storeAdminTheme("light"));
});

test("storeAdminTheme remembers the choice under ADMIN_THEME_KEY", () => {
  const browser = fakeBrowser();
  storeAdminTheme("light");
  assert.equal(browser.stored.get(ADMIN_THEME_KEY), "light");
});

test("applyAdminTheme sets <html data-theme> for a manual choice and removes it for «system»", () => {
  const browser = fakeBrowser();
  applyAdminTheme("dark");
  assert.equal(browser.attributes.get("data-theme"), "dark");
  applyAdminTheme("light");
  assert.equal(browser.attributes.get("data-theme"), "light");
  applyAdminTheme("system");
  assert.equal(browser.attributes.has("data-theme"), false);
});

test("on the server every function answers «system» and touches nothing", () => {
  assert.equal(readAdminTheme(), "system");
  assert.doesNotThrow(() => storeAdminTheme("dark"));
  assert.doesNotThrow(() => applyAdminTheme("dark"));
});

test("nextAdminTheme flips what is shown, and a choice equal to the system's is stored as «system»", () => {
  assert.equal(nextAdminTheme(false, false), "dark");
  assert.equal(nextAdminTheme(true, false), "system");
  assert.equal(nextAdminTheme(false, true), "system");
  assert.equal(nextAdminTheme(true, true), "light");
});

test("isAdminTheme accepts the three themes only", () => {
  for (const theme of ["system", "light", "dark"]) assert.ok(isAdminTheme(theme));
  for (const other of ["", "Dark", null, undefined, 1]) assert.equal(isAdminTheme(other), false);
});

test("the boot script applies a stored manual choice and survives blocked storage", () => {
  const browser = fakeBrowser();
  browser.stored.set(ADMIN_THEME_KEY, "dark");
  new Function(ADMIN_THEME_BOOT_SCRIPT)();
  assert.equal(browser.attributes.get("data-theme"), "dark");

  const blocked = fakeBrowser({ storageThrows: true });
  assert.doesNotThrow(() => new Function(ADMIN_THEME_BOOT_SCRIPT)());
  assert.equal(blocked.attributes.has("data-theme"), false);
  assert.doesNotMatch(ADMIN_THEME_BOOT_SCRIPT, /\n/, "one line");
});
