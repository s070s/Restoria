import assert from "node:assert/strict";
import { test } from "node:test";
import { accessFor, isLocalhostHost, REFUSED_PAGE } from "./access-gate";

/**
 * The control-plane gate as a pure function of `Host` and the environment (plan 34, DESIGN §3.3): loopback
 * only, and never once a hosted staff map is configured. Route Handlers call it with the request's own `Host`
 * header, so these cases are what a handler sees.
 */

const LOCAL_ENV = {};

test("loopback Host headers are allowed, with or without a port, in every spelling", () => {
  for (const host of ["localhost", "localhost:3200", "127.0.0.1", "127.0.0.1:3200", "[::1]", "[::1]:3200", "LOCALHOST:3000"]) {
    assert.deepEqual(accessFor(host, LOCAL_ENV), { ok: true, email: null }, host);
  }
});

test("a missing, foreign or spoof-shaped Host is refused (DNS rebinding reaches the server with the attacker's name)", () => {
  for (const host of [
    null,
    "",
    "evil.example",
    "evil.example:3200",
    "localhost.evil.example",
    "127.0.0.1.nip.io:3200",
    "192.168.1.20:3200",
    "0.0.0.0:3200",
    "[::ffff:127.0.0.1]:3200",
    "[fe80::1]:3200",
    "[::1]evil.example",
    "localhost:evil.example",
    "localhost:123456",
    "127.0.0.1:",
  ]) {
    const access = accessFor(host, LOCAL_ENV);
    assert.equal(access.ok, false, String(host));
    if (!access.ok) assert.match(access.reason, /not from localhost/);
  }
});

test("a configured RESTORIA_STAFF map closes the local fallback, even on loopback", () => {
  const access = accessFor("localhost:3200", { RESTORIA_STAFF: "ops@example.com=owner" });
  assert.equal(access.ok, false);
  if (!access.ok) assert.match(access.reason, /RESTORIA_STAFF is configured/);
  assert.deepEqual(accessFor("localhost:3200", { RESTORIA_STAFF: "   " }), { ok: true, email: null }, "a blank map is no map");
});

test("isLocalhostHost reads only the hostname part of a Host header", () => {
  assert.equal(isLocalhostHost("localhost:1"), true);
  assert.equal(isLocalhostHost("[::1]:3200"), true);
  assert.equal(isLocalhostHost("::1"), false, "an unbracketed IPv6 literal is not a valid Host header");
  assert.equal(isLocalhostHost(null), false);
});

test("the refusal page tells a foreign Host where to open the editor, in Greek and English (AUD-01-l-003)", () => {
  assert.ok(REFUSED_PAGE.el.includes("127.0.0.1"), "the Greek sentence names the loopback address");
  assert.ok(REFUSED_PAGE.en.includes("127.0.0.1"), "the English sentence names the loopback address");
  assert.ok(!REFUSED_PAGE.el.includes("RESTORIA_STAFF"), "no environment-variable name in the Greek sentence");
  assert.ok(!REFUSED_PAGE.en.includes("RESTORIA_STAFF"), "no environment-variable name in the English sentence");
});
