import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { analyticsActive } from "@/lib/analytics-gate";
import { parseContent } from "@/lib/schema";
import doctorJson from "../../content/examples/doctor.content.json";

test("no analytics config at all (the preview, which passes none) is not active", () => {
  assert.equal(analyticsActive(null), false);
});

test("enabled without a token is not active — the schema's own default, which used to raise the banner", () => {
  assert.equal(analyticsActive({ enabled: true, beaconToken: null }), false);
});

test("a token without enabled is not active — the client switched analytics off", () => {
  assert.equal(analyticsActive({ enabled: false, beaconToken: "abc123" }), false);
});

test("enabled with a token is active", () => {
  assert.equal(analyticsActive({ enabled: true, beaconToken: "abc123" }), true);
});

test("an empty token counts as none (a cleared field)", () => {
  assert.equal(analyticsActive({ enabled: true, beaconToken: "" }), false);
});

test("a document that never mentions analytics parses to the default config, which is not active", () => {
  // The bug in one line: the prefault makes `integrations.analytics` truthy for every site.
  const config = parseContent(doctorJson).integrations.analytics;
  assert.ok(config, "the schema prefaults integrations.analytics, so a truthiness check is always true");
  assert.equal(analyticsActive(config), false);
});

const shell = () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  return fs.readFileSync(path.join(repoRoot, "src", "components", "layout", "site-shell.tsx"), "utf8");
};

test("SiteShell renders the banner and the beacon only inside the analyticsActive() branch — the helper is the only gate", () => {
  const source = shell();
  const gate = source.indexOf("analyticsActive(analyticsConfig)");
  assert.ok(gate > 0, "site-shell.tsx no longer calls analyticsActive");
  assert.ok(source.indexOf("<CookieConsentBanner") > gate, "the banner is rendered outside the analyticsActive() branch");
  assert.ok(source.indexOf("<AnalyticsBeacon") > gate, "the beacon is rendered outside the analyticsActive() branch");
  assert.equal(source.split("<CookieConsentBanner").length, 2, "the banner is rendered in exactly one place");
});
