import { existsSync } from "node:fs";
import { join } from "node:path";
import { RESTORIA_ONLY_PATHS } from "@/lib/site-repo-paths";

/**
 * A site repository (dr-deigmatias, …) is a copy of this engine with the Restoria-only paths stripped
 * (`RESTORIA_ONLY_PATHS`: the CI file, `templates/`, the control plane…) and the site's own `content/content.json`,
 * `wrangler.jsonc` and, when its maintainer keeps them, its own README and docs. Its `npm test` runs the engine's
 * tests, so a test that needs one of those engine-only files skips there with `skipInSiteRepository`.
 *
 * All the stripped paths missing at once is that copy; an engine checkout that lost one file still runs every test.
 */
export const IN_SITE_REPOSITORY = RESTORIA_ONLY_PATHS.every((path) => !existsSync(join(process.cwd(), path)));

/** A test's `skip` option: the reason in a site repository, `false` (the test runs) in the engine. */
export function skipInSiteRepository(reason: string): string | false {
  if (!IN_SITE_REPOSITORY) return false;
  return `site repository: ${reason}`;
}

/** The engine's own Worker name and `FORM_EMAIL` destination placeholder, as its reference file ships them. */
const ENGINE_WORKER_NAME = "restoria";
const ENGINE_DESTINATION_ADDRESS = "info@example-client-domain.gr";
const NAME = /("name"\s*:\s*")[^"]*("\s*,\s*"compatibility_date")/;
const DESTINATION = /("name"\s*:\s*"FORM_EMAIL"\s*,\s*"destination_address"\s*:\s*")[^"]*(")/;
const INBOX_VAR = /("FORM_EMAIL_TO"\s*:\s*")[^"]*(")/;
/** The lines `withWorkersDevOff` adds (a site with its own domain): its comment and the two settings. */
const WORKERS_DEV_LINES = /^[ \t]*(\/\/ The site answers at its own domain only \(plan 62\)[^\r\n]*|"workers_dev"\s*:\s*false,|"preview_urls"\s*:\s*false,)\r?\n/gm;

/**
 * The engine's reference `wrangler.jsonc` shape from the checkout's own file: the per-site values of
 * `patchWranglerConfig` back at the engine's — the Worker name, the `FORM_EMAIL` destination placeholder and no
 * workers.dev lines. The engine's file already is that (nothing changes); a site repository's file holds its own.
 */
export function engineReferenceWrangler(text: string): string {
  return text
    .replace(NAME, `$1${ENGINE_WORKER_NAME}$2`)
    .replace(DESTINATION, `$1${ENGINE_DESTINATION_ADDRESS}$2`)
    .replace(INBOX_VAR, `$1${ENGINE_DESTINATION_ADDRESS}$2`)
    .replace(WORKERS_DEV_LINES, "");
}
