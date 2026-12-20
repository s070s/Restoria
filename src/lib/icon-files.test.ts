import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { planIconFiles } from "./icon-files";
import { parseContent } from "./schema";

const icons = (over: { icon?: string | null; appleIcon?: string | null; favicon?: string | null } = {}) => ({
  icon: null,
  appleIcon: null,
  favicon: null,
  ...over,
});

const repoFile = (rel: string): string => readFileSync(resolve(process.cwd(), rel), "utf8");

test("identity.icons: null plans nothing and says it keeps the template's favicon", () => {
  assert.deepEqual(planIconFiles(null), {
    files: [],
    notes: ["identity.icons not set — keeping src/app/favicon.ico"],
    warnings: [],
  });
});

test("a document without identity.icons parses to null and plans no file", () => {
  const raw = JSON.parse(repoFile("content/content.json"));
  delete raw.identity.icons;
  const parsed = parseContent(raw);
  assert.equal(parsed.identity.icons, null);
  assert.deepEqual(planIconFiles(parsed.identity.icons).files, []);
});

test("all three slots become the fixed file names Next's app-dir convention reads", () => {
  const plan = planIconFiles(
    icons({
      icon: "content/media/icons/icon.svg",
      appleIcon: "content/media/icons/apple-touch.png",
      favicon: "content/media/icons/favicon.ico",
    }),
  );
  assert.deepEqual(
    plan.files.map(({ slot, from, to }) => ({ slot, from, to })),
    [
      { slot: "icon", from: "content/media/icons/icon.svg", to: "src/app/icon.svg" },
      { slot: "appleIcon", from: "content/media/icons/apple-touch.png", to: "src/app/apple-icon.png" },
      { slot: "favicon", from: "content/media/icons/favicon.ico", to: "src/app/favicon.ico" },
    ],
  );
  assert.deepEqual(plan.notes, []);
  assert.deepEqual(plan.warnings, []);
});

test("the extension follows the source file, so an icon switching svg -> png names the old icon.svg as stale", () => {
  const svg = planIconFiles(icons({ icon: "content/media/icon.svg" })).files[0];
  const png = planIconFiles(icons({ icon: "content/media/icon.png" })).files[0];
  assert.equal(svg.to, "src/app/icon.svg");
  assert.ok(svg.stale.includes("src/app/icon.png") && !svg.stale.includes("src/app/icon.svg"), String(svg.stale));
  assert.equal(png.to, "src/app/icon.png");
  assert.ok(png.stale.includes("src/app/icon.svg") && !png.stale.includes("src/app/icon.png"), String(png.stale));
});

test("stale files are only same-stem files of another extension: favicon has none, apple-icon never lists icon.*", () => {
  const plan = planIconFiles(icons({ appleIcon: "content/media/a.png", favicon: "content/media/f.ico" }));
  const [apple, favicon] = plan.files;
  assert.deepEqual(apple.stale, ["src/app/apple-icon.jpg", "src/app/apple-icon.jpeg"]);
  assert.deepEqual(favicon.stale, []);
});

test("the extension is matched case-insensitively and written in lower case", () => {
  const [file] = planIconFiles(icons({ icon: "content/media/ICON.PNG" })).files;
  assert.equal(file.to, "src/app/icon.png");
});

test("a null or blank slot plans nothing and is left as it is", () => {
  const plan = planIconFiles(icons({ icon: "content/media/icon.svg", appleIcon: "   " }));
  assert.deepEqual(plan.files.map((file) => file.slot), ["icon"]);
  assert.deepEqual(plan.notes, [
    "identity.icons.appleIcon not set — keeping src/app/apple-icon.*",
    "identity.icons.favicon not set — keeping src/app/favicon.ico",
  ]);

  const none = planIconFiles(icons());
  assert.deepEqual(none.files, []);
  assert.equal(none.notes.length, 3);
});

test("a value that cannot be an icon is a warning that skips the slot, never an error", () => {
  const bad: Array<[Parameters<typeof icons>[0], RegExp]> = [
    [{ icon: "/media/icon.svg" }, /identity\.icons\.icon .* is not a content\/media\/ path/],
    [{ icon: "icons/icon.svg" }, /not a content\/media\/ path/],
    [{ icon: "content/media/../../.env" }, /not a content\/media\/ path/],
    [{ icon: "content/media/./icon.svg" }, /not a content\/media\/ path/],
    [{ icon: "content/media//icon.svg" }, /not a content\/media\/ path/],
    [{ icon: "content/media/dir\\icon.svg" }, /not a content\/media\/ path/],
    [{ icon: "content/media/" }, /not a content\/media\/ path/],
    [{ favicon: "content/media/favicon.png" }, /identity\.icons\.favicon .* must be a \.ico file/],
    [{ appleIcon: "content/media/apple.svg" }, /identity\.icons\.appleIcon .* must be a \.png \/ \.jpg \/ \.jpeg file/],
    [{ icon: "content/media/icon" }, /identity\.icons\.icon .* must be a \./],
    [{ icon: "content/media/icon.gif" }, /must be a \./],
  ];
  for (const [value, message] of bad) {
    const plan = planIconFiles(icons(value));
    assert.deepEqual(plan.files, [], JSON.stringify(value));
    assert.equal(plan.warnings.length, 1, JSON.stringify(value));
    assert.match(plan.warnings[0], message);
  }
});

test("one bad slot does not stop the others", () => {
  const plan = planIconFiles(icons({ icon: "content/media/icon.gif", favicon: "content/media/favicon.ico" }));
  assert.deepEqual(plan.files.map((file) => file.slot), ["favicon"]);
  assert.equal(plan.warnings.length, 1);
});

test("package.json materialises the icons in prebuild, before the fonts and the media pipeline", () => {
  const scripts = (JSON.parse(repoFile("package.json")) as { scripts: Record<string, string> }).scripts;
  const prebuild = scripts.prebuild;
  assert.match(prebuild, /scripts\/materialize-icons\.mjs/);
  assert.ok(prebuild.indexOf("materialize-icons") < prebuild.indexOf("generate-fonts"), prebuild);
  assert.ok(prebuild.indexOf("materialize-icons") < prebuild.indexOf("optimize-media"), prebuild);
});
