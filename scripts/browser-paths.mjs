/**
 * Where this computer's browser tooling lives — the one source for both users of a real Chrome:
 * `scripts/e2e-editor.mjs` (the editor's end-to-end run) and the local editor's rating read-out
 * (`src/app/(control-plane)/restoria/lib/rating-scan.ts`, which reads Google Maps).
 *
 * playwright-core is not a dependency of this project: it is the copy `npx playwright` left in the npm cache,
 * loaded at run time with `createRequire`. Override either path with the environment variables
 * `PLAYWRIGHT_CORE` (the playwright-core folder) and `CHROME_PATH` (chrome.exe).
 */

const DEFAULT_PLAYWRIGHT_CORE = "C:/Users/GS/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core";
const DEFAULT_CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

/**
 * The playwright-core folder and the Chrome executable, from `env` or the defaults above.
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {{ playwrightCore: string, chromePath: string }}
 */
export function browserPaths(env) {
  return {
    playwrightCore: env.PLAYWRIGHT_CORE ?? DEFAULT_PLAYWRIGHT_CORE,
    chromePath: env.CHROME_PATH ?? DEFAULT_CHROME,
  };
}

/** Where else Chrome or Edge is usually installed on Windows, tried in this order after `CHROME_PATH` and the default. */
export const OTHER_BROWSERS = [
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];

/** Where Chrome or Chromium usually is on Linux (GitHub's ubuntu image has `google-chrome`); tried after `OTHER_BROWSERS`. */
const LINUX_BROWSERS = ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

/**
 * The first Chrome or Edge this computer has (used headless by «Δείγμα ιστότοπου», plan 39 task 6): `CHROME_PATH`,
 * the default Chrome, a per-user Chrome under `LOCALAPPDATA`, then `OTHER_BROWSERS` and `LINUX_BROWSERS`; `null` when there is none.
 * @param {Readonly<Record<string, string | undefined>>} env
 * @param {(path: string) => boolean} exists
 * @returns {string | null}
 */
export function installedBrowser(env, exists) {
  const perUser = env.LOCALAPPDATA ? `${env.LOCALAPPDATA.replace(/\\/g, "/")}/Google/Chrome/Application/chrome.exe` : null;
  const candidates = [browserPaths(env).chromePath, perUser, ...OTHER_BROWSERS, ...LINUX_BROWSERS].filter((path) => path !== null);
  return candidates.find((path) => exists(path)) ?? null;
}
