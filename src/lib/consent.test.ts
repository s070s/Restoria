import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { CONSENT_BANNER_ATTRIBUTE, CONSENT_EVENT, CONSENT_STORAGE_KEY, WITHDRAWN } from "@/lib/consent";
import { focusConsentBanner, reopenConsent, withdrawConsent, withdrawnInAnotherTab } from "@/lib/consent";
import { readStorage, writeStorage } from "@/lib/safe-storage";

/** ENGINE2-03: a visitor who accepted analytics can take the decision back. */

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, String(value)),
  };
}

const globals = globalThis as { window?: unknown };
afterEach(() => {
  delete globals.window;
});

function openWindow() {
  const events: Event[] = [];
  const target = new EventTarget();
  target.addEventListener(CONSENT_EVENT, (event) => events.push(event));
  target.addEventListener("storage", (event) => events.push(event));
  globals.window = Object.assign(target, { localStorage: memoryStorage(), sessionStorage: memoryStorage() });
  return events;
}

test("withdrawConsent: clears the stored choice, tells the banner and the beacon, and says an accepted choice was withdrawn", () => {
  const events = openWindow();
  writeStorage("local", CONSENT_STORAGE_KEY, "accepted");
  assert.equal(withdrawConsent(), true, "the beacon may have run: the caller reloads the page");
  assert.equal(readStorage("local", CONSENT_STORAGE_KEY), null, "undecided again, so the banner asks again");
  const consent = events.find((event) => event.type === CONSENT_EVENT) as CustomEvent<string>;
  assert.equal(consent.detail, WITHDRAWN, "the beacon hears it and stops");
  assert.ok(!events.some((event) => event.type === "storage"), "an accepted choice is followed by a reload: the banner is not woken for the moment before it");
});

test("withdrawConsent: a declined choice is cleared too, with no beacon to stop, and the banner is woken to ask again", () => {
  const events = openWindow();
  writeStorage("local", CONSENT_STORAGE_KEY, "declined");
  assert.equal(withdrawConsent(), false);
  assert.equal(readStorage("local", CONSENT_STORAGE_KEY), null);
  assert.ok(events.some((event) => event.type === "storage"), "no reload follows, so the banner re-reads the storage");
});

test("the banner carries the attribute focusConsentBanner looks for", () => {
  // The banner draws nothing on the server, so no render test reaches it.
  const source = readFileSync(new URL("../components/shared/cookie-consent-banner.tsx", import.meta.url), "utf8");
  assert.match(source, /\[CONSENT_BANNER_ATTRIBUTE\]: ""/);
});

test("focusConsentBanner: in the next frame the keyboard goes to the banner's first button, and nothing breaks when there is none", () => {
  const frames: Array<() => void> = [];
  const focused: string[] = [];
  const asked: string[] = [];
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.requestAnimationFrame = (callback: () => void) => void frames.push(callback);
  scope.document = {
    querySelector(selector: string) {
      asked.push(selector);
      return { focus: () => focused.push("first button") };
    },
  };
  try {
    focusConsentBanner();
    assert.deepEqual(focused, [], "not before the banner has drawn");
    frames.shift()?.();
    assert.deepEqual(focused, ["first button"]);
    assert.deepEqual(asked, [`[${CONSENT_BANNER_ATTRIBUTE}] button`]);

    scope.document = { querySelector: () => null };
    focusConsentBanner();
    assert.doesNotThrow(() => frames.shift()?.());
  } finally {
    delete scope.requestAnimationFrame;
    delete scope.document;
  }
});

test("the cookie link after an accepted choice: the page reloads (the beacon may be running), the banner is not woken", () => {
  const events = openWindow();
  writeStorage("local", CONSENT_STORAGE_KEY, "accepted");
  assert.equal(reopenConsent(), "reload");
  assert.equal(readStorage("local", CONSENT_STORAGE_KEY), null);
  assert.ok(!events.some((event) => event.type === "storage"));
});

test("the cookie link after a declined choice or none: no reload, the keyboard goes to the banner that returns in place", () => {
  openWindow();
  writeStorage("local", CONSENT_STORAGE_KEY, "declined");
  assert.equal(reopenConsent(), "focus");
  assert.equal(reopenConsent(), "focus", "nothing stored either");
});

test("withdrawnInAnotherTab: a running beacon stops with a reload when another tab's storage event leaves the choice not accepted", () => {
  assert.equal(withdrawnInAnotherTab(CONSENT_STORAGE_KEY, null, true), true, "removed in the other tab");
  assert.equal(withdrawnInAnotherTab(CONSENT_STORAGE_KEY, "declined", true), true, "changed to declined");
  assert.equal(withdrawnInAnotherTab(null, null, true), true, "the whole storage cleared");
  assert.equal(withdrawnInAnotherTab(CONSENT_STORAGE_KEY, "accepted", true), false, "this tab's own banner event while the storage says accepted");
  assert.equal(withdrawnInAnotherTab(undefined, null, true), false, "the plain event withdrawConsent sends in its own tab has no key");
  assert.equal(withdrawnInAnotherTab("another-key", null, true), false, "another key");
  assert.equal(withdrawnInAnotherTab(CONSENT_STORAGE_KEY, null, false), false, "no beacon was injected: nothing to stop");
});
