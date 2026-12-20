import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildHeadersFile, emitHeaders, ROBOTS_HEADER_LINE } from "../../scripts/emit-headers.mjs";
import { robotsPolicy } from "../lib/seo";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const source = fs.readFileSync(path.join(repoRoot, "public", "_headers"), "utf8");

interface HeaderLine {
  name: string;
  value: string;
  detach: boolean;
}
interface Rule {
  path: string;
  headers: HeaderLine[];
}

/** Cloudflare's `_headers` format: an unindented line is a path pattern, the
 *  indented lines under it are `Name: value`, or `! Name` to detach a header a
 *  broader rule set. */
function parseHeadersFile(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      rules.push({ path: line, headers: [] });
      continue;
    }
    const rule = rules[rules.length - 1];
    if (line.startsWith("! ")) {
      rule.headers.push({ name: line.slice(2).trim(), value: "", detach: true });
    } else {
      const colon = line.indexOf(":");
      rule.headers.push({ name: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim(), detach: false });
    }
  }
  return rules;
}

const rules = parseHeadersFile(source);

function rule(pathPattern: string): Rule {
  const found = rules.find((r) => r.path === pathPattern);
  assert.ok(found, `public/_headers has no ${pathPattern} rule`);
  return found;
}

function header(r: Rule, name: string): string | undefined {
  return r.headers.find((h) => !h.detach && h.name.toLowerCase() === name.toLowerCase())?.value;
}

function directives(csp: string | undefined): string[] {
  assert.ok(csp, "expected a Content-Security-Policy header");
  return csp
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean);
}

const SITE_WIDE = [
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' https://app.cal.com https://challenges.cloudflare.com https://static.cloudflareinsights.com",
];

test("the site-wide CSP is object-src / base-uri / form-action plus a script-src of the site and the three known script hosts — no default-src, frame-src or connect-src", () => {
  // Inline scripts stay allowed (Next's hydration scripts); iframes and fetches stay
  // unrestricted so the YouTube / Maps / Spotify embeds cannot break.
  assert.deepEqual(directives(header(rule("/*"), "Content-Security-Policy")), SITE_WIDE);
});

test("Permissions-Policy denies camera, microphone, geolocation, payment and usb", () => {
  const policy = header(rule("/*"), "Permissions-Policy");
  assert.ok(policy, "expected a Permissions-Policy header");
  const features = new Map(policy.split(",").map((f) => f.trim().split("=") as [string, string]));
  for (const feature of ["camera", "microphone", "geolocation", "payment", "usb"]) {
    assert.equal(features.get(feature), "()", feature);
  }
});

test("the framing, sniffing and referrer headers are still set for every path", () => {
  const all = rule("/*");
  assert.equal(header(all, "X-Frame-Options"), "DENY");
  assert.equal(header(all, "X-Content-Type-Options"), "nosniff");
  assert.equal(header(all, "Referrer-Policy"), "strict-origin-when-cross-origin");
});

test("no rule frees any path from X-Frame-Options: DENY — client sites ship no editor, so no page of theirs is framed (plan 62)", () => {
  assert.ok(!rules.some((r) => r.path.startsWith("/admin")), "a rule for /admin");
  assert.ok(!rules.some((r) => r.headers.some((h) => h.detach)), "a rule detaches a header");
});

test("the file stays inside Cloudflare's limits: at most 100 rules, no line over 2000 characters", () => {
  assert.ok(rules.length <= 100);
  for (const line of source.split(/\r?\n/)) assert.ok(line.length <= 2000, line.slice(0, 60));
});

/* ---- plan 36 WP1: HSTS, and the noindex header follows identity.noindex (scripts/emit-headers.mjs) ---- */

test("every path is HTTPS-only for a year, without includeSubDomains or preload (a client domain may have other sub-sites)", () => {
  assert.equal(header(rule("/*"), "Strict-Transport-Security"), "max-age=31536000");
});

test("the template carries no X-Robots-Tag: the build adds it from identity.noindex, so launch is one switch", () => {
  assert.ok(!rules.some((r) => r.headers.some((h) => h.name.toLowerCase() === "x-robots-tag")));
});

const robotsOf = (text: string) => parseHeadersFile(text).find((r) => r.path === "/*")?.headers.filter((h) => h.name === "X-Robots-Tag");

test("buildHeadersFile adds the noindex header to /* only while noindex is true, and changes nothing else", () => {
  assert.deepEqual(robotsOf(buildHeadersFile(source, true)), [{ name: "X-Robots-Tag", value: "noindex, nofollow", detach: false }]);
  assert.deepEqual(robotsOf(buildHeadersFile(source, false)), []);
  assert.equal(buildHeadersFile(source, false), source, "an indexable site publishes the template as it is");
  const added = buildHeadersFile(source, true).split(/\r?\n/);
  assert.deepEqual(added.filter((line) => line !== ROBOTS_HEADER_LINE), source.split(/\r?\n/));
});

test("buildHeadersFile drops a hand-written X-Robots-Tag line, so an old copy of the file cannot outvote the switch", () => {
  const old = "/*\n  X-Frame-Options: DENY\n  X-Robots-Tag: noindex, nofollow\n";
  assert.equal(buildHeadersFile(old, false), "/*\n  X-Frame-Options: DENY\n");
  assert.equal(buildHeadersFile(old, true), "/*\n  X-Robots-Tag: noindex, nofollow\n  X-Frame-Options: DENY\n");
});

test("buildHeadersFile keeps the template's line ending, and refuses a template with no /* rule", () => {
  assert.equal(buildHeadersFile("/*\r\n  A: b\r\n", true), "/*\r\n  X-Robots-Tag: noindex, nofollow\r\n  A: b\r\n");
  assert.throws(() => buildHeadersFile("/media/*\n  A: b\n", true), /no "\/\*" rule/);
});

test("emitHeaders: out/_headers and robots.txt agree with identity.noindex — both noindex signals, or neither", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "emit-headers-"));
  try {
    fs.mkdirSync(path.join(root, "content"));
    fs.mkdirSync(path.join(root, "public"));
    fs.mkdirSync(path.join(root, "out"));
    fs.writeFileSync(path.join(root, "public", "_headers"), source);
    for (const noindex of [true, false]) {
      fs.writeFileSync(path.join(root, "content", "content.json"), JSON.stringify({ identity: { noindex } }));
      assert.deepEqual(emitHeaders(root), { noindex });
      const written = fs.readFileSync(path.join(root, "out", "_headers"), "utf8");
      assert.equal(robotsOf(written)?.length, noindex ? 1 : 0, `X-Robots-Tag with noindex=${noindex}`);
      const sitemap = robotsPolicy({ baseUrl: "https://example.test", noindex }).sitemap;
      assert.equal(sitemap === undefined, noindex, `robots.txt Sitemap line with noindex=${noindex}`);
    }
    // No identity.noindex at all: schema.ts's default (false), an indexable site.
    fs.writeFileSync(path.join(root, "content", "content.json"), "{}");
    assert.deepEqual(emitHeaders(root), { noindex: false });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("emitHeaders refuses to run before the build has written out/", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "emit-headers-"));
  try {
    assert.throws(() => emitHeaders(root), /No out\/ directory/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the build runs emit-headers after next build", () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  assert.match(packageJson.scripts.postbuild, /node scripts\/emit-headers\.mjs/);
});
