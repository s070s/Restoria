import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// R-174: no editor text is smaller than `--rs-text-xs` (0.75 rem = 12 px).
const MIN_REM = 0.75;
const MIN_PX = 12;
const ADMIN_FOLDER = fileURLToPath(new URL("../app/admin", import.meta.url));

function sourceFiles(folder: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(path);
  }
  return files;
}

test("no editor style sets a font-size under 0.75 rem (R-174, UXF-15 review)", () => {
  const tooSmall: string[] = [];
  for (const file of sourceFiles(ADMIN_FOLDER)) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      for (const match of line.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
        const size = Number(match[1]);
        const limit = match[2] === "rem" ? MIN_REM : MIN_PX;
        if (size < limit) tooSmall.push(`${file}:${index + 1} ${match[0]}`);
      }
    });
  }
  assert.deepEqual(tooSmall, []);
});
