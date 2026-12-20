/**
 * The site repository carries only what the site needs (RS-SITE-LEAN-FILES): `stripNonSiteFiles` removes from a
 * working copy's index and folder every tracked file `siteKeepSet` drops (the editor's components and tests, the
 * Restoria-only paths), so the engine's publish and «Αναβάθμιση μηχανής…» never put them on GitHub, and a file an
 * older engine put there is removed.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { RESTORIA_ONLY_NPM_SCRIPTS, RESTORIA_ONLY_PATHS } from "@/lib/site-repo-paths";
import { siteKeepSet } from "../../../../../scripts/site-keep-set.mjs";
import { publishError } from "./errors";
import type { PublishCommandRunner } from "./run-command";

/** Paths per `git rm`: the command line stays well under Windows' length limit. */
export const STRIP_BATCH = 150;

const STRIP_FAILED =
  "Δεν ήταν δυνατό να αφαιρεθούν τα αρχεία που δεν χρειάζεται ο ιστότοπος. Δεν στάλθηκε τίποτα.";

export type SiteFileStripper = (run: PublishCommandRunner, dir: string) => Promise<{ readonly removed: number }>;

async function trackedFiles(run: PublishCommandRunner, dir: string): Promise<string[]> {
  const listed = await run({ command: "git", args: ["-c", "core.quotepath=off", "ls-files", "-z"], cwd: dir, purpose: "list the site's files" });
  if (listed.exitCode !== 0) throw publishError("checks_failed", { step: "strip site files", stderr: listed.stderr }, STRIP_FAILED);
  return listed.stdout.split("\0").filter((file) => file !== "");
}

function npmScriptsOf(dir: string): Record<string, string> {
  const packageJsonPath = join(dir, "package.json");
  if (!existsSync(packageJsonPath)) return {};
  return (JSON.parse(readFileSync(packageJsonPath, "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
}

/** `git rm` (paths taken literally: `[locale]` is no pattern) of every tracked file the keep set drops, in batches; how many were removed. */
export const stripNonSiteFiles: SiteFileStripper = async (run, dir) => {
  const files = await trackedFiles(run, dir);
  const decisions = siteKeepSet({
    files,
    // A tracked file deleted in the working copy reads as empty.
    readText: (file: string) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : ""),
    npmScripts: npmScriptsOf(dir),
    restoriaOnlyPaths: RESTORIA_ONLY_PATHS,
    restoriaOnlyNpmScripts: RESTORIA_ONLY_NPM_SCRIPTS,
  });
  const dropped = [...decisions].filter(([, decision]) => !decision.keep).map(([file]) => file);
  for (let start = 0; start < dropped.length; start += STRIP_BATCH) {
    const batch = dropped.slice(start, start + STRIP_BATCH);
    const removal = await run({ command: "git", args: ["--literal-pathspecs", "rm", "-q", "-f", "--ignore-unmatch", "--", ...batch], cwd: dir, purpose: "remove files the site does not need" });
    if (removal.exitCode !== 0) throw publishError("checks_failed", { step: "strip site files", stderr: removal.stderr }, STRIP_FAILED);
  }
  return { removed: dropped.length };
};
