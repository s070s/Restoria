/**
 * The one-pass first publish's resumed run (plan 39 task 2b): «Πρώτη δημοσίευση…» that stopped after its first push
 * (P6) — a failed build, a test publish, the GitHub connection — and is run again once the site is fixed sends the
 * site's latest files in P6 too, so the same single confirmation ends with the client's current site online. When the
 * engine's `main` moved since that first push (plan 40: e.g. the fix a failed build needed), the push brings it too,
 * as the seed would now.
 *
 * Only while the site was never fully set up (`isProvisioned` is false: «Έλεγχος και επισκευή» never sends content),
 * only on top of this editor's own last push (`main` is still `lastPublishedSha`), and only when there is something
 * newer: a local revision not published yet, a test copy online that a normal run replaces, or a newer engine.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isProvisioned, type SiteDeploy } from "../lib/deploy-settings";
import { readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { publishError } from "./errors";
import type { GithubClient } from "./http";
import {
  applyFormDestination,
  applyTestImages,
  cloneOrFetch,
  commitAndPush,
  commitAuthor,
  CONTENT_PATH,
  contentBlobAt,
  githubRepoUrl,
  mirrorSiteFiles,
  openWorkingCopy,
  PUBLISH_BRANCH,
  resetToRemote,
  stageAll,
  stageMirror,
  type WorkingCopy,
} from "./publish-checkout";
import type { PublishCommandRunner } from "./run-command";
import { OPENS_TO_SEARCH_SENTENCE, publishedIsHidden } from "./site-publish";
import type { SiteFileStripper } from "./site-files";
import type { FontStore } from "./store-fonts";
import { engineMainSha, reseedWorkingCopy, type SeedInput } from "./working-copy";
import { ui } from "@/lib/ui-text";

/** What the resend needs from the provisioning context. */
interface ResendInput {
  readonly slug: string;
  readonly repo: string;
  readonly siteFolder: string;
  readonly enginePath: string;
  readonly revision: number;
  readonly test: boolean;
  readonly githubLogin: string;
  readonly run: PublishCommandRunner;
  /** The engine's `main` moved since the first push: the seed's own input, so the push brings it; else `null`. */
  readonly engine: SeedInput | null;
  /** Stores the site's Google fonts in the working copy before it is staged, as «Δημοσίευση» does; left out, none. */
  readonly storeFonts?: FontStore;
  /** Removes the files a site does not need from the reseeded copy (`site-files.ts`); left out, none are removed. */
  readonly stripSiteFiles?: SiteFileStripper;
}

/** What a resend is decided from: the run's `deploy` block, local revision, kind, and the engine's `main` commit. */
interface ResendFacts {
  readonly deploy: SiteDeploy | null;
  readonly revision: number;
  readonly test: boolean;
  readonly engineMain: string | null;
}

export const RESEND_DETAIL = "Οι τελευταίες αλλαγές του ιστότοπου στέλνονται στο GitHub.";

/**
 * The engine's `main` commit, read only for a first publish that may resume on its own earlier push (it has one and
 * is not set up yet); `null` otherwise, and when it cannot be read (the resend then sends the site's files only).
 */
export async function engineMainForResume(deploy: SiteDeploy | null, run: PublishCommandRunner, enginePath: string): Promise<string | null> {
  if (!deploy?.github?.lastPublishedSha || isProvisioned(deploy)) return null;
  return engineMainSha(run, enginePath);
}

/** The engine's `main` is not the one the site repository was seeded from (unknown counts as the same). */
export function engineMoved(facts: Pick<ResendFacts, "deploy" | "engineMain">): boolean {
  return facts.engineMain !== null && facts.deploy?.github?.engineSha !== facts.engineMain;
}

/** Whether a first publish run again must send the site's files once more (see the module comment). */
export function needsResend(facts: ResendFacts, mainSha: string): boolean {
  const deploy = facts.deploy;
  if (!deploy || isProvisioned(deploy)) return false;
  const github = deploy.github;
  // Someone else pushed on top (or nothing was recorded): never overwrite what this editor did not send.
  if (!github || github.lastPublishedSha !== mainSha) return false;
  const newerRevision = github.publishedRevision !== facts.revision;
  const testCopyOnline = deploy.test === true && !facts.test;
  return newerRevision || testCopyOnline || engineMoved(facts);
}

/** P6's plan line for a resend: the site's files, and the engine's newer `main` (named) when it moved. */
export function resendDetail(facts: ResendFacts, opensToSearch = false): string {
  const sent =
    facts.engineMain === null || !engineMoved(facts)
      ? ui(RESEND_DETAIL)
      : ui("Η τρέχουσα μηχανή Restoria ({sha7}) και οι τελευταίες αλλαγές του ιστότοπου στέλνονται στο GitHub.", { sha7: facts.engineMain.slice(0, 7) });
  return opensToSearch ? `${sent} ${ui(OPENS_TO_SEARCH_SENTENCE)}` : sent;
}

/**
 * Whether the resend turns «Εκτός μηχανών αναζήτησης» off compared with what `main` holds: the site's own document has
 * it off and the published one does not (a document that cannot be read counts as hidden, as in «Δημοσίευση»).
 */
export async function resendOpensToSearch(gh: GithubClient, repo: string, siteFolder: string): Promise<boolean> {
  let local: string | null = null;
  try {
    local = readFileSync(join(siteFolder, CONTENT_PATH), "utf8");
  } catch {
    return false;
  }
  if (publishedIsHidden(local)) return false;
  let published: string | null = null;
  try {
    const file = await gh.getOrNull<{ content?: string }>(`/repos/${repo}/contents/${CONTENT_PATH}?ref=${PUBLISH_BRANCH}`);
    if (file?.content) published = Buffer.from(file.content, "base64").toString("utf8");
  } catch {
    published = null;
  }
  return publishedIsHidden(published);
}

/**
 * The site's files copied over `main`, the form's destination chosen and its fonts stored, as «Δημοσίευση» does; whether
 * anything differs, and the form destination written (RS-UX-FIX-06).
 */
async function stageSiteFiles(copy: WorkingCopy, input: ResendInput): Promise<{ changed: boolean; formDestination: string | null }> {
  mirrorSiteFiles(input.siteFolder, copy.dir);
  const formDestination = applyFormDestination(copy.dir, readSiteDeploy(input.slug)?.github?.formDestination);
  if (input.test) applyTestImages(copy.dir, input.enginePath);
  if (input.storeFonts) await input.storeFonts(copy.dir);
  return { changed: (await stageMirror(copy)).length > 0, formDestination };
}

/**
 * Send the site's files on top of `main` (as «Δημοσίευση» does; with `input.engine`, over the engine's newer `main`
 * as the seed would) and record the push; the new commit, or `main` as it was when nothing differs.
 * `remote_changed` when GitHub's content is not the one this editor sent.
 */
export async function resendSiteFiles(input: ResendInput, known: { sha: string; contentBlob: string | null }): Promise<{ sha: string; contentBlob: string | null }> {
  const copy = openWorkingCopy(input.slug, input.run);
  await cloneOrFetch(copy, githubRepoUrl(input.repo));
  const remoteBlob = await contentBlobAt(copy, `origin/${PUBLISH_BRANCH}`);
  if (known.contentBlob !== null && remoteBlob !== known.contentBlob) {
    throw publishError("remote_changed", { remoteBlob, lastPublishedContentBlob: known.contentBlob, changedOnline: [] });
  }
  await resetToRemote(copy);
  const reseeded = input.engine ? await reseedWorkingCopy(input.run, input.engine, input.storeFonts, input.stripSiteFiles) : null;
  const engineSha = reseeded?.engineSha ?? null;
  const staged = reseeded ? { changed: await stageAll(copy), formDestination: reseeded.formDestination } : await stageSiteFiles(copy, input);
  const changed = staged.changed;
  const message = engineSha ? `chore(site): seed ${input.slug} again from restoria ${engineSha.slice(0, 7)}` : `content: publish revision ${input.revision}`;
  const pushed = changed ? await commitAndPush(copy, message, commitAuthor(input.githubLogin)) : known;
  const github = {
    repo: input.repo,
    lastPublishedSha: pushed.sha,
    lastPublishedAt: new Date().toISOString(),
    lastPublishedContentBlob: pushed.contentBlob,
    publishedRevision: input.revision,
    ...(changed && staged.formDestination ? { formDestination: staged.formDestination } : {}),
    // Recorded even with nothing to push (the engine's change was Restoria-only): the next run must not bring it again.
    ...(engineSha ? { engineSha } : {}),
  };
  updateSiteDeploy(input.slug, { github, test: input.test });
  return pushed;
}
