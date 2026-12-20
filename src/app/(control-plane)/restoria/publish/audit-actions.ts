/**
 * Every action line the editor writes into a site's audit log (UXF-23): one builder per kind, and the pattern that
 * recognises a line of that kind again when «Αρχείο ενεργειών…» turns it into a Greek sentence (`auditSentence` in
 * `lib/publish-copy.ts`, one sentence per kind). `appendAudit` takes only an `AuditAction`, so a new kind of line
 * cannot bypass this list. The texts are the ones older logs already hold, so their lines are recognised too.
 *
 * Imported by client components (through `publish-copy.ts`): no server imports here.
 */

/** Lines the log's dialog holds at most (`readAudit`'s default): the dialog says so when a log is that long. */
export const DEFAULT_AUDIT_LINES = 200;

/**
 * The setting that makes git ask `gh auth git-credential` (also how `github-account.ts` knows a git command talks to
 * GitHub). Here, not in `run-command.ts`, because the log's reader must cut the same text out of a command line.
 */
export const GH_CREDENTIAL_HELPER_ARG = "credential.helper=!gh auth git-credential";

declare const AUDIT_ACTION_BRAND: unique symbol;

/** An action line made by one of `auditAction`'s builders (the technical English the log keeps). */
export type AuditAction = string & { readonly [AUDIT_ACTION_BRAND]: true };

/** The provider of a recorded API call. */
export type AuditProvider = "cloudflare" | "github";

/** A commit as the log names it: its first characters. */
const SHORT_SHA_LENGTH = 7;

function line(text: string): AuditAction {
  return text as AuditAction;
}

/** An argument with a space (a folder such as «Doc Sites», the sign-in setting) in double quotes, so the line splits back right. */
function quoteSpaced(arg: string): string {
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

/** A command line's words; a double-quoted run (see `quoteSpaced`) is one word without its quotes. */
function commandWords(action: string): string[] {
  return Array.from(action.matchAll(/"([^"]*)"|(\S+)/g), (match) => match[1] ?? match[2]);
}

function shortSha(sha: string): string {
  return sha.slice(0, SHORT_SHA_LENGTH);
}

/** The builders, one per kind of line; the kind is the builder's name. */
export const auditAction = {
  /** One Cloudflare or GitHub API call (`auditCalls`). */
  call: (provider: AuditProvider, method: string, path: string) => line(`${provider} ${method} ${path}`),
  /** One `git` or `gh` command (`auditedRunner`): the program and its arguments, never stdin or the environment. */
  command: (program: string, args: readonly string[]) => line([program, ...args.map(quoteSpaced)].join(" ")),
  confirmed: () => line("confirmed by the operator"),
  unexpectedError: () => line("stopped by an unexpected error"),
  stepStarted: () => line("step started"),
  stepFailed: () => line("step failed"),
  stepDone: () => line("step done"),
  /** A step waits for a person (a human step, or a service that asked to slow down). */
  stepWaiting: () => line("step waiting"),
  provisionFinished: () => line("provision finished"),
  provisionStopped: () => line("provision stopped: needs the operator"),
  buildStartedAgain: () => line("build started again by the operator"),
  buildStartedByHand: () => line("no build listed after the push: started by hand"),
  buildListed: (sha: string) => line(`build of ${shortSha(sha)} listed`),
  published: (sha: string) => line(`published ${shortSha(sha)}`),
  pushedNotRecorded: (sha: string) => line(`pushed ${shortSha(sha)}, not recorded in site.json`),
  /** The live site's `/build-info.json` read: by the status (no address), or by provisioning (its address, and the commit it waits for). */
  liveVersionRead: (url?: string, sha?: string) =>
    line(url === undefined ? "site GET /build-info.json" : `GET ${url}/build-info.json${sha ? ` (${shortSha(sha)})` : ""}`),
  seoReportRead: () => line("site GET pages for the post-deploy SEO report"),
  // ui-text-keep: the audit log's text, never shown (the Owner reads `auditSentence`)
  handoverPagesRead: () => line("site GET pages for «Έλεγχος παράδοσης»"),
  // ui-text-keep: the audit log's text, never shown
  handoverAdminRead: () => line("site GET /admin for «Έλεγχος παράδοσης»"),
  linkPreviewRead: () => line("site GET home page and share image for the link preview"),
  siteAttached: () => line("linked site attached for editing and publishing"),
  securityAlertsOff: () => line("security alerts not switched on"),
  prospectsCleaned: (deleted: number, skipped: number, withFilesLeft: number) =>
    line(`prospects cleaned up: ${deleted} deleted, ${skipped} skipped, ${withFilesLeft} with files left`),
  workerSecretSaved: (name: string) => line(`Worker secret ${name} saved`),
  turnstileWidget: (created: boolean, siteKey: string) => line(`Turnstile widget ${created ? "created" : "found"} (site key ${siteKey})`),
  turnstileSiteKeySaved: () => line("Turnstile site key saved in the site's document"),
  pagesCompared: (identical: number, views: number) => line(`pages compared: ${identical}/${views} identical`),
  differencesFound: (count: number) => line(`page differences found: ${count}, nothing sent`),
  /** After the push: `pages` of the live site differ from the build the push was checked with. */
  liveDifferencesFound: (pages: number) => line(`pages different on the live site: ${pages}, the upgrade was sent`),
  /** `views`: each as «/el 390 dark». */
  differencesAccepted: (views: readonly string[]) => line(`page differences accepted by the operator: ${views.join(", ")}`),
  /** After the push the new commit is online: the live pages are being compared with the build the push was checked with. */
  liveCompareStarted: () => line("live pages compare started"),
  /** After the push: every view of the live site is the same as the build the push was checked with. */
  livePagesIdentical: (views: number) => line(`live pages compared: ${views}/${views} identical`),
  /** After the push: the live pages were not compared, and why (the engine stays unchecked). */
  liveCompareSkipped: (reason: LiveCompareSkip) => line(`live pages not compared: ${reason}`),
} as const;

/** Why the live pages of a pushed upgrade were not compared (`liveCompareSkipped`). */
const LIVE_COMPARE_SKIPS = ["not_online", "build_failed", "no_kept_build", "no_browser", "no_address", "site_changed", "replaced", "editor_closed", "error"] as const;
export type LiveCompareSkip = (typeof LIVE_COMPARE_SKIPS)[number];

/** The reason a `liveCompareSkipped` line names; `null` for another line or a reason this editor does not know. */
export function liveCompareSkipOf(action: string): LiveCompareSkip | null {
  const reason = /^live pages not compared: (\S+)$/.exec(action)?.[1];
  return LIVE_COMPARE_SKIPS.find((known) => known === reason) ?? null;
}

export type AuditActionKind = keyof typeof auditAction;

/** Every kind, in the order `auditActionKind` tries them. */
export const AUDIT_ACTION_KINDS = Object.keys(auditAction) as AuditActionKind[];

/** How a line of each kind looks (what its builder writes). */
const AUDIT_ACTION_PATTERNS: Readonly<Record<AuditActionKind, RegExp>> = {
  call: /^(cloudflare|github) [A-Z]+ /,
  command: /^(git|gh)( |$)/,
  confirmed: /^confirmed by the operator$/,
  unexpectedError: /^stopped by an unexpected error$/,
  stepStarted: /^step started$/,
  stepFailed: /^step failed$/,
  stepDone: /^step done$/,
  stepWaiting: /^step waiting$/,
  provisionFinished: /^provision finished$/,
  provisionStopped: /^provision stopped: /,
  buildStartedAgain: /^build started again by the operator$/,
  buildStartedByHand: /^no build listed after the push: started by hand$/,
  buildListed: /^build of \S+ listed$/,
  published: /^published \S+$/,
  pushedNotRecorded: /^pushed \S+, not recorded in site\.json$/,
  liveVersionRead: /^(site GET \/build-info\.json|GET \S*\/build-info\.json( \(\S+\))?)$/,
  seoReportRead: /^site GET pages for the post-deploy SEO report$/,
  handoverPagesRead: /^site GET pages for «Έλεγχος παράδοσης»$/,
  handoverAdminRead: /^site GET \/admin for «Έλεγχος παράδοσης»$/,
  linkPreviewRead: /^site GET home page and share image for the link preview$/,
  siteAttached: /^linked site attached for editing and publishing$/,
  securityAlertsOff: /^security alerts not switched on$/,
  prospectsCleaned: /^prospects cleaned up: /,
  workerSecretSaved: /^Worker secret \S+ saved$/,
  turnstileWidget: /^Turnstile widget (created|found) /,
  turnstileSiteKeySaved: /^Turnstile site key saved in the site's document$/,
  pagesCompared: /^pages compared: \d+\/\d+ identical$/,
  differencesFound: /^page differences found: \d+, nothing sent$/,
  liveDifferencesFound: /^pages different on the live site: \d+, the upgrade was sent$/,
  differencesAccepted: /^page differences accepted by the operator: /,
  liveCompareStarted: /^live pages compare started$/,
  livePagesIdentical: /^live pages compared: \d+\/\d+ identical$/,
  liveCompareSkipped: /^live pages not compared: \S+$/,
};

/** The kind of a logged action line, `null` for a line no builder writes (an older or foreign line). */
export function auditActionKind(action: string): AuditActionKind | null {
  return AUDIT_ACTION_KINDS.find((kind) => AUDIT_ACTION_PATTERNS[kind].test(action)) ?? null;
}

/** A `call` line's provider and method; `null` when `action` is not one. */
export function auditCallParts(action: string): { provider: AuditProvider; method: string } | null {
  const match = /^(cloudflare|github) ([A-Z]+) /.exec(action);
  if (!match) return null;
  return { provider: match[1] as AuditProvider, method: match[2] };
}

/** git's options that take the next word as their value. */
const GIT_OPTIONS_WITH_VALUE = new Set(["-c", "-C", "--git-dir", "--work-tree"]);
/** A git subcommand: lower-case letters and dashes (a Windows path, a `name=value` setting or a ref never matches). */
const GIT_SUBCOMMAND = /^[a-z][a-z-]*$/;

/**
 * A `command` line's program and its subcommand: the first lower-case word after git's options. The sign-in setting
 * (its value holds spaces) is cut out first, then each option that takes a value is skipped with that value. New lines
 * quote such values (`quoteSpaced`); the cut also reads lines written before that, where a folder with a space in its
 * name can still mislead the reader.
 */
export function auditCommandParts(action: string): { program: string; subcommand: string | null } {
  const words = commandWords(action.replace(`-c ${GH_CREDENTIAL_HELPER_ARG}`, ""));
  const [program = "", ...args] = words;
  let index = 0;
  while (index < args.length) {
    const word = args[index];
    if (GIT_OPTIONS_WITH_VALUE.has(word)) index += 2;
    else if (word.startsWith("-")) index += 1;
    else if (GIT_SUBCOMMAND.test(word)) break;
    else index += 1;
  }
  return { program, subcommand: args[index] ?? null };
}
