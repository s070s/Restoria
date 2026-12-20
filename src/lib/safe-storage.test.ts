import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readStorage, removeStorage, writeStorage } from "@/lib/safe-storage";

/**
 * Audit E-1: a browser that blocks site data throws a SecurityError from merely touching `localStorage` /
 * `sessionStorage`. The helper must answer «nothing saved» instead of throwing, and a refused write must still
 * count for the rest of this page (so «close» and «accept» keep working).
 */

/** A minimal working `Storage`. */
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

/** A window whose storage getters throw, like Chrome with «Don't allow sites to save data». */
function blockedWindow() {
  const refuse = () => {
    throw new Error("SecurityError: The operation is insecure.");
  };
  return {
    get localStorage(): Storage {
      return refuse();
    },
    get sessionStorage(): Storage {
      return refuse();
    },
  };
}

const globals = globalThis as { window?: unknown };
afterEach(() => {
  delete globals.window;
});

test("safe storage: reads and writes go to the browser's storage when it works", () => {
  const local = memoryStorage();
  const session = memoryStorage();
  globals.window = { localStorage: local, sessionStorage: session };
  assert.equal(readStorage("local", "site-consent"), null, "nothing saved yet");
  writeStorage("local", "site-consent", "accepted");
  writeStorage("session", "announcement-dismissed", "1");
  assert.equal(local.getItem("site-consent"), "accepted");
  assert.equal(session.getItem("announcement-dismissed"), "1");
  assert.equal(readStorage("local", "site-consent"), "accepted");
  assert.equal(readStorage("session", "announcement-dismissed"), "1");
});

test("safe storage: blocked storage reads as «nothing saved» and never throws", () => {
  globals.window = blockedWindow();
  assert.equal(readStorage("local", "blocked-read"), null, "undecided");
  assert.equal(readStorage("session", "blocked-read"), null, "not dismissed");
});

test("safe storage: a refused write still counts for this page", () => {
  globals.window = blockedWindow();
  assert.doesNotThrow(() => writeStorage("session", "blocked-write", "1"));
  assert.equal(readStorage("session", "blocked-write"), "1", "the bar stays closed after «close»");
  assert.equal(readStorage("local", "blocked-write"), null, "each storage area keeps its own values");
});

test("safe storage: a write the browser refuses for lack of space is remembered too", () => {
  const full = memoryStorage();
  full.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  globals.window = { localStorage: full, sessionStorage: memoryStorage() };
  writeStorage("local", "quota-write", "declined");
  assert.equal(readStorage("local", "quota-write"), "declined");
});

test("removeStorage forgets a saved value, also one kept in memory after a refused write (ENGINE2-03)", () => {
  const storage = memoryStorage();
  globals.window = { localStorage: storage, sessionStorage: memoryStorage() };
  writeStorage("local", "withdraw", "accepted");
  removeStorage("local", "withdraw");
  assert.equal(readStorage("local", "withdraw"), null);

  const full = memoryStorage();
  full.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  globals.window = { localStorage: full, sessionStorage: memoryStorage() };
  writeStorage("local", "withdraw-memory", "accepted");
  assert.equal(readStorage("local", "withdraw-memory"), "accepted");
  removeStorage("local", "withdraw-memory");
  assert.equal(readStorage("local", "withdraw-memory"), null);

  globals.window = blockedWindow();
  assert.doesNotThrow(() => removeStorage("local", "anything"), "blocked site data: nothing to forget, nothing thrown");
});
