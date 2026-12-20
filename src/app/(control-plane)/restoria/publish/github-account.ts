/**
 * Which GitHub account the editor acts as: always the one the «Ρυθμίσεις δημοσίευσης…» name
 * (`expectedGithubLogin`), whatever account `gh` has as its default on this PC (the Owner keeps a personal one as
 * the default for other projects). Every command that talks to GitHub — a `gh` call, or a git command that carries
 * `GH_CREDENTIAL_ARGS` — runs with `GH_TOKEN` of that account in its environment: `gh` and `gh auth git-credential`
 * both use it before any stored login. The token comes from `gh auth token --user` (`readGithubToken`), lives in
 * memory only and is registered with `redact()`; it is never in an argument, and the audit log writes arguments, not
 * the environment.
 */
import type { PublishCommand, PublishCommandRunner } from "./run-command";
import { GH_CREDENTIAL_HELPER_ARG } from "./audit-actions";
import { readGithubToken, requireSecrets } from "./secrets";

/** `gh auth token` itself: it names the account with `--user`, so it must not carry another one's token. */
function readsGithubToken(command: PublishCommand): boolean {
  return command.command === "gh" && command.args[0] === "auth" && command.args[1] === "token";
}

/** A `gh` call, or a git command that signs in through `gh auth git-credential`. */
export function needsGithubAccount(command: PublishCommand): boolean {
  if (command.command === "gh") return !readsGithubToken(command);
  return command.command === "git" && command.args.includes(GH_CREDENTIAL_HELPER_ARG);
}

/**
 * `run`, giving every command that talks to GitHub `GH_TOKEN` of the settings' account. The token is read on the
 * first such command and kept for this runner (one operation); a failed read (`provider_auth`: not signed in as
 * that account) is thrown to the caller and tried again by the next command.
 */
export function githubAccountRunner(run: PublishCommandRunner): PublishCommandRunner {
  let token: Promise<string> | null = null;
  const tokenOfSettingsAccount = async (): Promise<string> => readGithubToken(run, (await requireSecrets()).expectedGithubLogin);
  return async (command) => {
    if (!needsGithubAccount(command)) return run(command);
    token ??= tokenOfSettingsAccount();
    let GH_TOKEN: string;
    try {
      GH_TOKEN = await token;
    } catch (err) {
      token = null;
      throw err;
    }
    return run({ ...command, env: { ...command.env, GH_TOKEN } });
  };
}
