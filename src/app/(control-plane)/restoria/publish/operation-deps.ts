/**
 * The real dependencies of the WP4 site operations (plan 35), used by their Route Handlers: the global `fetch`, the
 * `git`/`gh` runner, WP5's pre-publish checks fed from the site's files (`site-checks.ts`), the post-deploy SEO
 * report (`post-deploy-report.ts`) and the store of the site's Google fonts (`store-fonts.ts`). Tests never import
 * this module; they pass fakes to the operations directly.
 */
import { engineRoot } from "../lib/sites";
import { directDeployer } from "./direct-deploy";
import { postDeployReport } from "./post-deploy-report";
import { runCommand } from "./run-command";
import { requireSecrets } from "./secrets";
import { sitePrePublishChecks } from "./site-checks";
import type { PublishDeps } from "./site-publish";
import type { StatusDeps } from "./site-status";
import { fontStore } from "./store-fonts";

export function operationDeps(): PublishDeps & StatusDeps {
  const fetchFn: PublishDeps["fetch"] = (url, init) => fetch(url, init);
  return {
    fetch: fetchFn,
    run: runCommand,
    checks: sitePrePublishChecks,
    postDeployReport: postDeployReport(fetchFn),
    storeFonts: fontStore(fetchFn),
    deployDirect: directDeployer(runCommand, engineRoot(), async () => (await requireSecrets()).cloudflareApiToken),
  };
}
