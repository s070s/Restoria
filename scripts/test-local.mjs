/**
 * `npm run test:local` (plan 45, audit finding E10): the same `npm test`, with TEMP and TMP pointed at
 * `%USERPROFILE%\restoria-tmp-tests` instead of the system temp folder. Many tests create git repositories in the
 * temp folder, and an antivirus that scans `%TEMP%` can make the suite several times slower on a Windows PC.
 * The folder is created when missing and kept for the next run (the tests remove their own files).
 * Extra arguments go to the test command: `npm run test:local -- --test-name-pattern secrets`.
 * CI keeps running plain `npm test`; nothing changes there.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Outside `%TEMP%`, in the user's own folder. */
const TEST_TEMP_FOLDER = join(process.env.USERPROFILE || homedir(), "restoria-tmp-tests");

mkdirSync(TEST_TEMP_FOLDER, { recursive: true });
console.log(`TEMP and TMP for this test run: ${TEST_TEMP_FOLDER}`);

const environment = { ...process.env, TEMP: TEST_TEMP_FOLDER, TMP: TEST_TEMP_FOLDER, TMPDIR: TEST_TEMP_FOLDER };
const extraArguments = process.argv.slice(2);
const testArguments = extraArguments.length > 0 ? ["test", "--", ...extraArguments] : ["test"];
// Started through `npm run`, npm names its own script: run that with this Node, so no shell is needed.
const npmScript = process.env.npm_execpath;
const result = npmScript
  ? spawnSync(process.execPath, [npmScript, ...testArguments], { stdio: "inherit", env: environment })
  : spawnSync("npm", testArguments, { stdio: "inherit", env: environment, shell: process.platform === "win32" });

if (result.error) {
  console.error(`The test command could not start: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
