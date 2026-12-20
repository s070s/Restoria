/**
 * The work of «Ανανέωση σύνδεσης GitHub» (RS-AUTO-04-a, definition `lib/workflow-github-roll.ts`).
 * - «Ανάκληση»: done when the key `gh` holds for the settings' account no longer answers GitHub (or `gh` holds none).
 * - The sign-in window is the launcher's (`visible-window.ts`); «Νέα σύνδεση» is done when `gh` holds a key that
 *   GitHub accepts as the settings' account.
 * - «Κύριος λογαριασμός»: `gh auth switch` to the settings' account (`gh` may hold other accounts too).
 * The key `gh` holds is read only in memory, registered as a secret (`readGithubToken`), never stored or shown.
 */
import { SiteError } from "../lib/site-error";
import { GITHUB_ROLL } from "../lib/workflow-github-roll";
import { ui } from "@/lib/ui-text";
import { publishError } from "./errors";
import { assertGithubLogin } from "./github-login";
import { githubClient } from "./http";
import { readGithubToken, requireSecrets } from "./secrets";
import { openGithubSignInWindow } from "./visible-window";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

type LoginState = "works" | "refused" | "none";

/** Whether `gh`'s key for `login` works on GitHub now. */
async function loginState(ctx: WorkflowStepContext, login: string): Promise<LoginState> {
  let token: string;
  try {
    token = await readGithubToken(ctx.deps.run, login);
  } catch (err) {
    if (err instanceof SiteError && err.code === "provider_auth") return "none";
    throw err;
  }
  try {
    await assertGithubLogin(githubClient({ token, fetch: ctx.deps.fetch, readOnly: true }), login);
    return "works";
  } catch (err) {
    if (err instanceof SiteError && err.code === "provider_auth") return "refused";
    throw err;
  }
}

async function settingsLogin(): Promise<string> {
  return (await requireSecrets()).expectedGithubLogin;
}

export const GITHUB_ROLL_IMPL: WorkflowImplementation = {
  definition: GITHUB_ROLL,
  handlers: {
    revoke: {
      async plan() {
        return { state: "needs_you" };
      },
      async check(ctx) {
        const login = await settingsLogin();
        if ((await loginState(ctx, login)) === "works") {
          return { ok: false, detail: ui("Η παλιά σύνδεση του «{login}» λειτουργεί ακόμη· πατήστε «Revoke» στο «GitHub CLI» και ξαναδοκιμάστε.", { login }) };
        }
        return { ok: true, detail: ui("Η παλιά σύνδεση ανακλήθηκε.") };
      },
    },
    "old-tokens": {
      async plan() {
        return { state: "needs_you" };
      },
    },
    "open-sign-in": {
      async plan() {
        return { state: "will_create" };
      },
      async run() {
        openGithubSignInWindow();
        return { detail: ui("Το παράθυρο σύνδεσης άνοιξε.") };
      },
    },
    "sign-in": {
      async plan() {
        return { state: "needs_you" };
      },
      async check(ctx) {
        const login = await settingsLogin();
        if ((await loginState(ctx, login)) !== "works") {
          return { ok: false, detail: ui("Το gh δεν είναι ακόμη συνδεδεμένο ως «{login}»· ολοκληρώστε τη σύνδεση στο παράθυρο και ξαναδοκιμάστε.", { login }) };
        }
        return { ok: true, detail: ui("Συνδεδεμένο ως «{login}».", { login }) };
      },
    },
    default: {
      async plan() {
        return { state: "will_create" };
      },
      async run(ctx) {
        const login = await settingsLogin();
        const result = await ctx.deps.run({ command: "gh", args: ["auth", "switch", "--hostname", "github.com", "--user", login], purpose: "make the settings' GitHub account gh's default" });
        if (result.exitCode !== 0) {
          throw publishError("provider_auth", { provider: "github", reason: "gh auth switch failed", exitCode: result.exitCode }, ui("Το gh δεν έκανε τον «{login}» κύριο λογαριασμό· ξεκινήστε τη ροή ξανά.", { login }));
        }
        return { detail: ui("Κύριος λογαριασμός: «{login}».", { login }) };
      },
    },
  },
};
