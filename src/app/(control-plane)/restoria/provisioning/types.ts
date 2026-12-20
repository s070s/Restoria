/**
 * Shared types for the provisioning planners (plan 06 §3.3 steps 1-2,
 * todos/p06-07: "create the client repo + install the GitHub App, deploy the
 * Cloudflare Worker").
 *
 * **Scope boundary this whole `provisioning/` folder holds to** (todo's own
 * words): write composable, unit-testable functions that MOCK every
 * `gh`/`git`/`wrangler` shell call and every GitHub/Cloudflare API call —
 * never actually create a repo, deploy a Worker, or call a real external
 * API. Real execution against a live account is `publish/` (plan 35:
 * `provision.ts`, `site-domain.ts`, `upgrade.ts`), which runs these plans
 * only after the operator confirms them in the editor.
 *
 * The mechanism: every external effect is first *planned* as plain data
 * (`CommandInvocation`, or a `ManualStep` for the one thing that can't be
 * planned away at all), by pure functions with no side effects and nothing to
 * mock. Nothing in this folder runs a command: `publish/` runs its own
 * commands through `publish/run-command.ts` (`PublishCommandRunner` is the seam
 * it is injected through).
 */

/** One shell command this module wants run — e.g. `git`, `gh`, or `npx
 *  wrangler …`. Planning functions only ever *describe* one of these; they
 *  never spawn a process themselves. */
export interface CommandInvocation {
  readonly command: string;
  readonly args: readonly string[];
  /** Working directory the command should run in, if not the caller's own cwd. */
  readonly cwd?: string;
  /** Short label for logs/tests/manual review — what this command is *for*,
   *  independent of how it happens to be spelled. */
  readonly purpose: string;
}

export interface CommandResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
}

/**
 * A step that genuinely cannot be scripted — surfaced to the operator,
 * never silently skipped or faked. Plan 06 §3.4 names the honest list for
 * the whole provisioning flow; this folder's own contribution is, from `domain-attach.ts`, the
 * domain purchase itself and DNS/TLS propagation confirmation, and, from
 * `forms-turnstile.ts`, the Turnstile secret's `wrangler secret put` and the
 * Email Service domain onboarding.
 */
export interface ManualStep {
  readonly id: string;
  readonly reason: string;
  readonly instructions: string;
  readonly url?: string;
}

/**
 * Cloudflare's `result_info` pagination block, present on list endpoints
 * (Turnstile widgets, Web Analytics sites). Every field is optional because
 * not every endpoint returns every one of them — `total_count` is the one
 * `assertListComplete` reads.
 */
export interface CloudflareResultInfo {
  readonly page?: number;
  readonly per_page?: number;
  readonly count?: number;
  readonly total_count?: number;
  readonly total_pages?: number;
}

/**
 * Cloudflare's own standard API v4 response envelope — every endpoint
 * `domain-attach.ts`/`forms-turnstile.ts` model (zones, Workers Custom
 * Domains, Turnstile widgets) returns this shape, success or
 * failure alike. Not independently re-verified live in this pack (no
 * business Cloudflare account exists yet, `h28-*`) — the same "re-check
 * before trusting an unattended parser" discipline applies.
 */
export interface CloudflareApiEnvelope<T> {
  readonly success: boolean;
  readonly errors: readonly { readonly code: number; readonly message: string }[];
  readonly messages: readonly { readonly code: number; readonly message: string }[];
  readonly result: T | null;
  /** Only list endpoints carry it. */
  readonly result_info?: CloudflareResultInfo;
}

/**
 * One Cloudflare API call this module wants made — creating a zone,
 * attaching a Worker custom domain, or configuring Email Routing. Planning
 * functions only ever *describe* one of these, the same "plain data, no
 * side effect" discipline `CommandInvocation` uses for shell commands.
 *
 * **Unlike `CommandInvocation`, there is deliberately no runner for this
 * type anywhere in this folder.** A `CommandInvocation` can be threaded
 * through an injected `PublishCommandRunner`; no equivalent exists
 * for `CloudflareApiCall` because real execution needs a real Cloudflare
 * API token against a real account, and this pack never handles one
 * (todos/p06-08's scope boundary — no business Cloudflare account is
 * configured yet, `h28-*`, and using the wrong one is a real risk, not a
 * hypothetical one).
 */
export interface CloudflareApiCall {
  readonly method: "GET" | "POST" | "PUT";
  /** Path only, relative to `https://api.cloudflare.com/client/v4` — never
   *  a full URL, and never a token or other credential. A query string, for
   *  the calls that need one (a list's `per_page`), is part of this path. */
  readonly path: string;
  readonly body?: Record<string, unknown>;
  readonly purpose: string;
  /** Cloudflare's own documented idempotent behavior for this exact call —
   *  what a caller can expect on a safe re-run. */
  readonly idempotency: string;
}

/**
 * Fails closed on a partial list. Every "list, then create only if absent"
 * flow (the Turnstile widget here, the Cloudflare lists of `publish/http.ts`)
 * is only idempotent if the list it read is the WHOLE list:
 * an entry that lives on a page nobody read would otherwise be created a
 * second time. `expectedTotal` is whatever total the provider reports
 * (Cloudflare's `result_info.total_count`); `undefined` — the
 * provider reported none — is accepted as "no evidence of more pages".
 */
export function assertListComplete(label: string, received: number, expectedTotal: number | undefined): void {
  if (expectedTotal !== undefined && expectedTotal > received) {
    throw new Error(
      `${label}: the provider reports ${expectedTotal} entries but this response carries only ${received} — ` +
        `fetch every page (or raise the page size) and concatenate them before deciding an entry is absent; ` +
        `creating from a partial list can duplicate one that already exists`,
    );
  }
}
