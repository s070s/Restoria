/**
 * The terminal commands a technician runs when a message tells the Owner to ask for one (UXF-18, R-097). Each command
 * is written here once: a failure carries it as `details.technician` (the sentence the Owner reads never has it), and
 * the shared `TechnicianFold` shows it closed, in a copyable line. Commands are not translated.
 */

/** Signs the computer in to GitHub as the account named in the publish settings. */
export const GH_LOGIN = "gh auth login";
/** The GitHub program is missing: install it, then `GH_LOGIN`. */
export const GH_INSTALL = "winget install GitHub.cli";
/** The GitHub program is too old for `gh auth token --user`. */
export const GH_UPDATE = "winget upgrade GitHub.cli";
/** The engine's packages are missing (run in the Restoria folder). */
export const ENGINE_PACKAGES = "npm ci";
/** Starts the editor from the Restoria folder when the program the build needs is missing. */
export const EDITOR_START = "npm run editor";
/** Writes a new fleet health report. */
export const FLEET_HEALTH = "npm run fleet-health";
/** Deletes the scraping tool's own copy of the prospects (run in restoria-ingest). */
export const INGEST_PURGE = "npm run purge";
/** Brings a linked site's folder up to date with GitHub. */
export const FOLDER_UPDATE = "git pull";

/**
 * «Ανάγνωση αριθμών» cannot load playwright-core: `npx` puts the copy the rating read-out loads back in the npm cache
 * (`scripts/browser-paths.mjs`).
 */
export const PLAYWRIGHT_CORE_FETCH = "npx --yes playwright --version";

/** Shows what differs in the Restoria folder from GitHub (run in the Restoria folder): the technician tidies it. */
export const ENGINE_STATUS = "git status";

/** What `technician` of a failure body holds, when it holds anything: a non-empty string. */
export function technicianCommandOf(body: Record<string, unknown> | null): string | null {
  const command = body?.technician;
  return typeof command === "string" && command.length > 0 ? command : null;
}
