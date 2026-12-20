/**
 * Who pushes (plan 35, DESIGN §2 P0): every push to a site repository — «Πρώτη δημοσίευση…», «Δημοσίευση», «Λήψη
 * αλλαγών από τον ιστότοπο», «Αναβάθμιση μηχανής…» and every GitHub backup — goes out as the business account the
 * «Ρυθμίσεις δημοσίευσης…» name (`expectedGithubLogin`), with the token `gh` holds for that account whichever
 * account is `gh`'s default (`readGithubToken`, `github-account.ts`). A token that does not belong to that login
 * is refused before anything is sent. One `GET /user` with that token, read-only.
 */
import { auditCalls, type AuditOperation } from "./audit";
import { publishError } from "./errors";
import { githubClient, type GithubClient, type HttpFetch } from "./http";
import type { PublishCommandRunner } from "./run-command";
import { readGithubToken, requireSecrets } from "./secrets";
import { GH_LOGIN } from "../lib/technician-commands";
import { ui } from "@/lib/ui-text";

export function wrongLoginSentence(actual: string, expected: string): string {
  return ui("Ο υπολογιστής είναι συνδεδεμένος στο GitHub ως «{actual}», όχι ως «{expected}». Ζητήστε από τον τεχνικό σας να συνδεθεί ξανά ως «{expected}» και δοκιμάστε ξανά.", { actual, expected });
}

/** `GET /user` must be `expectedLogin` (case does not matter); its login, else `provider_auth` naming both. */
export async function assertGithubLogin(gh: GithubClient, expectedLogin: string): Promise<string> {
  const user = await gh.get<{ login?: string } | null>("/user");
  const login = typeof user?.login === "string" ? user.login : "";
  if (login.toLowerCase() === expectedLogin.toLowerCase()) return login;
  throw publishError("provider_auth", { provider: "github", reason: "wrong login", login, expected: expectedLogin, technician: GH_LOGIN }, wrongLoginSentence(login, expectedLogin));
}

/** Before a push of `slug`: the key `gh` holds for the settings' account really belongs to it (see the module comment). */
export async function assertPushLogin(slug: string, operation: AuditOperation, run: PublishCommandRunner, fetch: HttpFetch): Promise<void> {
  const expected = (await requireSecrets()).expectedGithubLogin;
  const token = await readGithubToken(run, expected);
  const gh = githubClient({ token, fetch, readOnly: true, onCall: auditCalls(slug, operation) });
  await assertGithubLogin(gh, expected);
}
