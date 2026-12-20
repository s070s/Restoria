import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { startConsentGatedBeacon } from "@/components/shared/analytics-beacon";
import { ANALYTICS_BEACON_SRC, CONSENT_EVENT, CONSENT_STORAGE_KEY, WITHDRAWN } from "@/lib/consent";
import { writeStorage } from "@/lib/safe-storage";

/**
 * ENGINE2-03, the beacon's side: the effect's work (`startConsentGatedBeacon`) run on a stub page, with no browser.
 * A visitor who withdraws the decision gets the script taken out and can accept again.
 */

interface StubScript {
  src: string;
  attributes: Map<string, string>;
  remove(): void;
}

const scope = globalThis as unknown as Record<string, unknown>;
afterEach(() => {
  delete scope.window;
  delete scope.document;
});

function openStubPage(stored?: string) {
  const scripts: StubScript[] = [];
  const target = new EventTarget();
  const memory = new Map<string, string>();
  let reloads = 0;
  scope.window = Object.assign(target, {
    location: { reload: () => void (reloads += 1) },
    localStorage: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    },
  });
  scope.document = {
    head: { appendChild: (script: StubScript) => void scripts.push(script) },
    createElement: (): StubScript => {
      const script: StubScript = {
        src: "",
        attributes: new Map(),
        remove: () => void scripts.splice(scripts.indexOf(script), 1),
      };
      return Object.assign(script, { setAttribute: (name: string, value: string) => script.attributes.set(name, value) });
    },
    querySelector: (selector: string) => scripts.find((script) => selector === `script[src="${script.src}"]`) ?? null,
  };
  if (stored) writeStorage("local", CONSENT_STORAGE_KEY, stored);
  const say = (detail: string) => target.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail }));
  /** What another tab's change of the stored choice does here: the storage changes, then the browser's "storage" event. */
  const otherTab = (value: string | null) => {
    if (value === null) memory.delete(CONSENT_STORAGE_KEY);
    else memory.set(CONSENT_STORAGE_KEY, value);
    target.dispatchEvent(Object.assign(new Event("storage"), { key: CONSENT_STORAGE_KEY, newValue: value }));
  };
  return { scripts, say, otherTab, reloads: () => reloads };
}

test("nothing is added before a decision", () => {
  const { scripts } = openStubPage();
  const stop = startConsentGatedBeacon("token");
  assert.equal(scripts.length, 0);
  stop();
});

test("accepting adds the beacon once; withdrawing takes the script out; accepting again adds it again", () => {
  const { scripts, say } = openStubPage();
  const stop = startConsentGatedBeacon("token");

  say("accepted");
  say("accepted");
  assert.equal(scripts.length, 1, "once");
  assert.equal(scripts[0].src, ANALYTICS_BEACON_SRC);
  assert.equal(scripts[0].attributes.get("data-cf-beacon"), JSON.stringify({ token: "token" }));

  say(WITHDRAWN);
  assert.equal(scripts.length, 0, "the withdrawn decision removes the script");

  say("accepted");
  assert.equal(scripts.length, 1, "a new acceptance starts it again");
  stop();
  say(WITHDRAWN);
  assert.equal(scripts.length, 1, "stopped: no longer listening");
});

test("a withdrawal with no beacon in the page does nothing and does not throw", () => {
  const { scripts, say } = openStubPage();
  const stop = startConsentGatedBeacon("token");
  assert.doesNotThrow(() => say(WITHDRAWN));
  assert.equal(scripts.length, 0);
  stop();
});

test("a returning visitor who accepted in an earlier visit gets the beacon at once, and a withdrawal still removes it", () => {
  const { scripts, say } = openStubPage("accepted");
  const stop = startConsentGatedBeacon("token");
  assert.equal(scripts.length, 1);
  say(WITHDRAWN);
  assert.equal(scripts.length, 0);
  stop();
});

test("RES-ENG-02: the decision withdrawn in another tab reloads a tab whose beacon is running", () => {
  const { otherTab, reloads } = openStubPage("accepted");
  const stop = startConsentGatedBeacon("token");
  otherTab(null);
  assert.equal(reloads(), 1);
  stop();
});

test("RES3-02: a beacon left in the page by an earlier run (client navigation) still stops when another tab withdraws", () => {
  const { otherTab, reloads, scripts } = openStubPage("accepted");
  const stopEarlier = startConsentGatedBeacon("token");
  stopEarlier();
  assert.equal(scripts.length, 1, "the script stays in the page");
  const stop = startConsentGatedBeacon("token");
  assert.equal(scripts.length, 1, "not added twice");
  otherTab(null);
  assert.equal(reloads(), 1);
  stop();
});

test("RES-ENG-02: nothing reloads without a running beacon, for an unrelated key or when the choice is still accepted", () => {
  const first = openStubPage();
  const stopFirst = startConsentGatedBeacon("token");
  first.otherTab(null);
  assert.equal(first.reloads(), 0, "no beacon was injected here");
  stopFirst();

  const second = openStubPage("accepted");
  const stopSecond = startConsentGatedBeacon("token");
  second.otherTab("accepted");
  assert.equal(second.reloads(), 0, "accepted again elsewhere");
  stopSecond();
  second.otherTab(null);
  assert.equal(second.reloads(), 0, "a stopped beacon no longer listens");
});

test("RES-ENG-02: accepting live in this tab and the banner's own same-tab storage event do not reload", () => {
  const { say, scripts, reloads } = openStubPage();
  const stop = startConsentGatedBeacon("token");
  // As the banner does: it stores the choice, then dispatches both events.
  writeStorage("local", CONSENT_STORAGE_KEY, "accepted");
  say("accepted");
  (globalThis as unknown as { window: EventTarget }).window.dispatchEvent(Object.assign(new Event("storage"), { key: CONSENT_STORAGE_KEY }));
  assert.equal(scripts.length, 1);
  assert.equal(reloads(), 0);
  stop();
});
