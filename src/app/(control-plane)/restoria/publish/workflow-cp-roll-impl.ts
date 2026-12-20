/**
 * The work of «Ανανέωση κλειδιού Cloudflare» (RS-AUTO-03-c, definition `lib/workflow-cp-roll.ts`).
 *
 * Order matters, because the old value dies the moment Cloudflare answers the roll:
 * 1. the keys file is written once with what it holds (a file that cannot be written stops the roll before it starts);
 * 2. Cloudflare rolls the key (`PUT /user/tokens/{id}/value`) and the new value is saved at once, retried twice;
 * 3. the saved key is checked the way «Αποθήκευση» checks it (verified, accounts, permissions), which also stamps
 *    `checkedAt`, so the roll reminder starts over.
 * A Cloudflare refusal of the roll leaves the old key working; the sentence names «Νέο κλειδί Cloudflare».
 */
import { keyPermissionReport, permissionClickPath } from "../lib/key-permissions";
import { SiteError } from "../lib/site-error";
import { CP_KEY_ROLL } from "../lib/workflow-cp-roll";
import { ui } from "@/lib/ui-text";
import { requireSecrets, secretsStatus, writeSecrets, type PublishSecrets } from "./secrets";
import { saveAndCheckSettings } from "./settings-check";
import { ownTokenId, readUserToken, rollTokenValue } from "./user-tokens";
import { workflowCloudflare } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

/** Saves of the new value before giving up (the old value no longer works, so a passing glitch must not lose it). */
const SAVE_ATTEMPTS = 3;
const SAVE_RETRY_MS = 1000;

const ROLL_REFUSED =
  "Το Cloudflare δεν έδωσε νέα τιμή στο κλειδί· το παλιό κλειδί λειτουργεί ακόμη. Φτιάξτε νέο κλειδί με τη ροή «Νέο κλειδί Cloudflare».";
const NEW_VALUE_NOT_SAVED =
  "Το Cloudflare έδωσε νέα τιμή, αλλά ο επεξεργαστής δεν μπόρεσε να την αποθηκεύσει, και η παλιά δεν λειτουργεί πια. Φτιάξτε νέο κλειδί με τη ροή «Νέο κλειδί Cloudflare».";

async function saveWithRetry(secrets: PublishSecrets, sleep: (ms: number) => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await writeSecrets(secrets);
      return;
    } catch (err) {
      if (attempt >= SAVE_ATTEMPTS) throw new SiteError("io_error", 500, ui(NEW_VALUE_NOT_SAVED), { reason: err instanceof Error ? err.message : String(err) });
      await sleep(SAVE_RETRY_MS);
    }
  }
}

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Tests replace the wait between save attempts. */
let sleepBetweenSaves = realSleep;
export function setSaveSleepForTests(sleep: ((ms: number) => Promise<void>) | null): void {
  sleepBetweenSaves = sleep ?? realSleep;
}

async function keyName(ctx: WorkflowStepContext): Promise<string> {
  const secrets = await requireSecrets();
  const cf = workflowCloudflare(ctx, secrets.cloudflareApiToken);
  const token = await readUserToken(cf, await ownTokenId(cf));
  return token?.name ?? "";
}

async function roll(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const secrets = await requireSecrets();
  await writeSecrets(secrets);
  const cf = workflowCloudflare(ctx, secrets.cloudflareApiToken);
  let value: string;
  try {
    value = await rollTokenValue(cf, await ownTokenId(cf));
  } catch (err) {
    if (err instanceof SiteError && (err.code === "provider_auth" || err.code === "provider_error")) {
      throw new SiteError(err.code, err.status, ui(ROLL_REFUSED), err.details);
    }
    throw err;
  }
  await saveWithRetry({ ...secrets, cloudflareApiToken: value }, sleepBetweenSaves);
  return { detail: ui("Η νέα τιμή αποθηκεύτηκε.") };
}

/** The saved key checked like «Αποθήκευση» checks it, with its permissions counted; a missing one fails the step. */
export async function proveSavedKey(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const secrets = await requireSecrets();
  await saveAndCheckSettings({ githubOrg: secrets.githubOrg, expectedGithubLogin: secrets.expectedGithubLogin }, { fetch: ctx.deps.fetch, now: ctx.deps.now });
  const status = await secretsStatus();
  const groups = (await requireSecrets()).keyPermissionGroups;
  if (!groups) return { ok: true, detail: ui("Το κλειδί επαληθεύτηκε· λογαριασμοί: {count}. Τα δικαιώματά του δεν διαβάστηκαν.", { count: status.accountCount ?? 0 }) };
  const report = keyPermissionReport(groups);
  const granted = report.ticks.filter((tick) => tick.granted).length;
  const missing = report.ticks.filter((tick) => !tick.granted).map((tick) => permissionClickPath(tick.permission));
  const detail = ui("Το κλειδί επαληθεύτηκε· λογαριασμοί: {count}· δικαιώματα {granted} από {total}.", {
    count: status.accountCount ?? 0,
    granted,
    total: report.ticks.length,
  });
  if (missing.length === 0) return { ok: true, detail };
  return { ok: false, detail: `${detail} ${ui("Λείπουν: {missing}.", { missing: missing.join(", ") })}` };
}

export const CP_KEY_ROLL_IMPL: WorkflowImplementation = {
  definition: CP_KEY_ROLL,
  handlers: {
    "check-key": {
      async plan(ctx) {
        const name = await keyName(ctx);
        return { state: "exists", detail: name ? ui("Κλειδί «{name}»", { name }) : undefined };
      },
      async check(ctx) {
        const name = await keyName(ctx);
        return { ok: true, detail: name ? ui("Κλειδί «{name}»", { name }) : ui("Το κλειδί επαληθεύτηκε.") };
      },
    },
    roll: {
      async plan() {
        return { state: "will_create", detail: ui("Η παλιά τιμή σταματά να λειτουργεί αμέσως.") };
      },
      run: roll,
    },
    proof: {
      async plan() {
        return { state: "will_create" };
      },
      check: proveSavedKey,
    },
  },
};
