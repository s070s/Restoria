import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { main, median, parseArguments } from "../../scripts/build-phases.mjs";

/**
 * The Owner's build-phase measuring command (`scripts/build-phases.mjs`, RS-P62-BUILDSPEED-b): driven here with a fake
 * Cloudflare client and a temp data folder; nothing is sent anywhere and no key file is read.
 */
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const TAG = "script-tag-1";
const FAKE_TOKEN = "fake-token-should-never-appear-0000";

function logFor(startMs: number, installSeconds: number): unknown[] {
  return [
    [startMs, "Initializing build environment..."],
    [startMs + 2000, "Cloning repository..."],
    [startMs + 4000, "Installing project dependencies: npm clean-install"],
    [startMs + 4000 + installSeconds * 1000, "Executing user build command: npm run build"],
    [startMs + 4000 + installSeconds * 1000 + 30000, "Executing user deploy command: npx wrangler deploy"],
    [startMs + 4000 + installSeconds * 1000 + 40000, "Success"],
  ];
}

function fakeClient(requested: string[]) {
  const buildAnswer = (uuid: string, createdOn: string, commit: string) => ({
    build_uuid: uuid,
    status: "stopped",
    build_outcome: "success",
    created_on: createdOn,
    stopped_on: createdOn,
    build_trigger_metadata: { commit_hash: commit, branch: "main" },
  });
  const answers = new Map<string, unknown>([
    [`/accounts/${ACCOUNT}/workers/scripts`, [{ id: "demo-site", tag: TAG }]],
    [
      `/accounts/${ACCOUNT}/builds/workers/${TAG}/builds?page=1&per_page=10`,
      [
        buildAnswer("build-old-1", "2026-11-01T10:00:00Z", "a".repeat(40)),
        buildAnswer("build-new-3", "2026-11-03T10:00:00Z", "c".repeat(40)),
        buildAnswer("build-mid-2", "2026-11-02T10:00:00Z", "b".repeat(40)),
      ],
    ],
    [`/accounts/${ACCOUNT}/builds/builds/build-old-1/logs`, { lines: logFor(0, 10) }],
    [`/accounts/${ACCOUNT}/builds/builds/build-mid-2/logs`, { lines: logFor(0, 20) }],
    [`/accounts/${ACCOUNT}/builds/builds/build-new-3/logs`, { lines: logFor(0, 30) }],
  ]);
  const read = (path: string) => {
    requested.push(path);
    return answers.get(path) ?? null;
  };
  return { get: async (path: string) => read(path), getOrNull: async (path: string) => read(path) };
}

function tempFolders() {
  const root = mkdtempSync(join(tmpdir(), "build-phases-"));
  const sitesDir = join(root, "sites");
  const dataDir = join(root, "data");
  mkdirSync(join(sitesDir, "demo"), { recursive: true });
  const deploy = { cloudflare: { accountId: ACCOUNT, workerName: "demo-site" } };
  writeFileSync(join(sitesDir, "demo", "site.json"), JSON.stringify({ deploy }));
  return { root, sitesDir, dataDir };
}

test("build-phases: saves the newest builds' phases to <data>/build-phases and prints a line per build and the medians", async () => {
  const { root, sitesDir, dataDir } = tempFolders();
  try {
    const requested: string[] = [];
    const printed: string[] = [];
    const options = parseArguments(["demo", "--label", "baseline", "--last", "2"]);
    const result = await main({
      cf: fakeClient(requested),
      options,
      sitesDir,
      dataDir,
      now: new Date("2026-11-28T12:00:00Z"),
      print: (line: string) => printed.push(line),
    });
    assert.equal(result.file, join(dataDir, "build-phases", "demo-baseline-2026-11-28.json"));
    const saved = JSON.parse(readFileSync(result.file, "utf8"));
    assert.deepEqual(
      saved.map((entry: { buildUuid: string }) => entry.buildUuid),
      ["build-new-3", "build-mid-2"],
    );
    assert.equal(saved[0].commitSha, "c".repeat(40));
    assert.equal(saved[0].startedAt, "2026-11-03T10:00:00Z");
    assert.equal(saved[0].phases.installing, 30);
    assert.equal(saved[1].phases.installing, 20);
    assert.equal(saved[0].phases.total, 74);
    assert.equal(result.medians.installing, 25);
    assert.equal(result.medians.deploying, 10);
    assert.equal(printed.length, 4);
    assert.match(printed[2], /^median of 2 /);
    assert.ok(!requested.some((path) => path.includes("build-old-1")), "older builds are not read");
    const everything = `${printed.join("\n")}${readFileSync(result.file, "utf8")}`;
    assert.ok(!everything.includes(FAKE_TOKEN));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("build-phases: a site that was never published and a Worker without builds are refused in a sentence", async () => {
  const { root, sitesDir, dataDir } = tempFolders();
  try {
    writeFileSync(join(sitesDir, "demo", "site.json"), JSON.stringify({ deploy: {} }));
    const options = parseArguments(["demo", "--label", "baseline"]);
    await assert.rejects(main({ cf: fakeClient([]), options, sitesDir, dataDir }), /not published yet/);
    await assert.rejects(main({ cf: fakeClient([]), options: { ...options, slug: "nope" }, sitesDir, dataDir }), /No site "nope"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("build-phases: the command line needs a safe slug and label and --last of 1 to 10", () => {
  assert.deepEqual(parseArguments(["demo", "--label", "no-install"]), { slug: "demo", label: "no-install", last: 5, sites: null, data: null });
  assert.throws(() => parseArguments(["--label", "x"]), /Name the site/);
  assert.throws(() => parseArguments(["demo"]), /--label/);
  assert.throws(() => parseArguments(["../x", "--label", "a"]), /Name the site/);
  assert.throws(() => parseArguments(["demo", "--label", "a/b"]), /--label/);
  assert.throws(() => parseArguments(["demo", "--label", "a", "--last", "11"]), /--last/);
  assert.throws(() => parseArguments(["demo", "--label", "a", "--bogus"]), /Unknown option/);
});

test("build-phases: median of an odd, even and empty list", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), null);
});
