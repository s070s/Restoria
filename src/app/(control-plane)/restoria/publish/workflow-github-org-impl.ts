/**
 * The work of «Οργανισμός GitHub» (RS-AUTO-14-a/b/c, definition `lib/workflow-github-org.ts`).
 * - The GitHub client is the key `gh` holds for the settings' account (`workflowGithub`); the organisation is the
 *   settings' one. A sign-in without the organisation-admin scope fails with the service's sentence (the technician's
 *   command travels with it).
 * - «Αλλαγή των ρυθμίσεων που διαφέρουν» is never skipped, even when nothing differs: its output `org` fills the link of the
 *   last step's card, and it writes nothing then.
 * - Dependabot and code security (API-FACTS GH-O2) have no service function yet, so that step is planned «skipped» with a
 *   sentence and never runs.
 * - The click-only settings are read back when the Owner confirms the step; any that still differ keep it waiting.
 */
import { BACKUP_REPO_NAME, GITHUB_ORG } from "../lib/workflow-github-org";
import { ui } from "@/lib/ui-text";
import { ensureBackupRepo, orgSettingDifferences, readOrgSettings, applyOrgSettings, type ClickOnlyDifference, type OrgSettingDifference } from "./github-org";
import type { GithubClient } from "./http";
import { workflowGithub } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const SECURITY_SKIPPED_SENTENCE =
  "Το Dependabot και η ασφάλεια κώδικα του οργανισμού δεν ρυθμίζονται ακόμη από τον επεξεργαστή. Δείτε τα στο GitHub, στις ρυθμίσεις του οργανισμού, στο «Code security».";

const FIELD_NAMES: Readonly<Record<string, string>> = {
  default_repository_permission: "Βασικά δικαιώματα μελών",
  members_can_create_repositories: "Δημιουργία αποθετηρίων από μέλη",
  members_can_create_public_repositories: "Δημιουργία δημόσιων αποθετηρίων από μέλη",
  members_can_fork_private_repositories: "Fork ιδιωτικών αποθετηρίων",
  members_can_delete_repositories: "Διαγραφή ή μεταφορά αποθετηρίων από μέλη",
  members_can_change_repo_visibility: "Αλλαγή ορατότητας αποθετηρίων από μέλη",
  members_can_invite_outside_collaborators: "Πρόσκληση εξωτερικών συνεργατών από διαχειριστές αποθετηρίων",
};

// Said in the editor's language: the names are Greek keys of `ui()` (live run 2026-12-10 showed them Greek in English).
const nameOf = (field: string): string => (Object.hasOwn(FIELD_NAMES, field) ? ui(FIELD_NAMES[field]) : field);

function valueWord(value: string | boolean): string {
  if (value === true) return ui("ναι");
  if (value === false) return ui("όχι");
  return value;
}

function describe(difference: OrgSettingDifference | ClickOnlyDifference): string {
  return ui("{name} (τώρα: {current}, πρέπει: {wanted})", { name: nameOf(difference.field), current: valueWord(difference.current), wanted: valueWord(difference.wanted) });
}

async function currentDifferences(ctx: WorkflowStepContext): Promise<{ gh: GithubClient; org: string; fixable: OrgSettingDifference[]; clickOnly: ClickOnlyDifference[] }> {
  const { gh, org } = await workflowGithub(ctx);
  const { fixable, clickOnly } = orgSettingDifferences(await readOrgSettings(gh, org));
  return { gh, org, fixable: [...fixable], clickOnly: [...clickOnly] };
}

async function readStep(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { fixable, clickOnly } = await currentDifferences(ctx);
  if (fixable.length + clickOnly.length === 0) return { ok: true, detail: ui("Όλες οι ρυθμίσεις μελών του οργανισμού είναι σωστές.") };
  return { ok: true, detail: ui("Διαφέρουν {count} ρυθμίσεις: {list}.", { count: fixable.length + clickOnly.length, list: [...fixable, ...clickOnly].map(describe).join("· ") }) };
}

async function applyStep(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const { gh, org, fixable, clickOnly } = await currentDifferences(ctx);
  const applied = await applyOrgSettings(gh, org, { fixable, clickOnly });
  const outputs = { org };
  if (applied.sent.length === 0) return { detail: ui("Δεν χρειάστηκε καμία αλλαγή."), outputs };
  const done = ui("Άλλαξαν: {list}.", { list: applied.sent.filter((field) => !applied.notTaken.includes(field)).map(nameOf).join(", ") });
  if (applied.notTaken.length === 0) return { detail: done, outputs };
  // GitHub answered 200 but kept the old value (a free organisation may ignore it): said, never a failure.
  return { detail: `${done} ${ui("Το GitHub δεν δέχτηκε: {list}.", { list: applied.notTaken.map(nameOf).join(", ") })}`, outputs };
}

async function makeBackupRepo(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const { gh, org } = await workflowGithub(ctx);
  const repo = await ensureBackupRepo(gh, org, BACKUP_REPO_NAME);
  return { detail: repo.created ? ui("Το ιδιωτικό αποθετήριο «{name}» δημιουργήθηκε.", { name: repo.fullName }) : ui("Το ιδιωτικό αποθετήριο «{name}» υπήρχε ήδη.", { name: repo.fullName }) };
}

async function checkClickOnly(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { clickOnly } = await currentDifferences(ctx);
  if (clickOnly.length === 0) return { ok: true, detail: ui("Οι ρυθμίσεις που αλλάζουν με κλικ είναι σωστές.") };
  return { ok: false, detail: ui("Ακόμη διαφέρουν: {list}.", { list: clickOnly.map(describe).join("· ") }) };
}

export const GITHUB_ORG_IMPL: WorkflowImplementation = {
  definition: GITHUB_ORG,
  handlers: {
    read: {
      async plan() {
        return { state: "will_create" };
      },
      check: readStep,
    },
    apply: {
      async plan(ctx) {
        const { fixable } = await currentDifferences(ctx);
        if (fixable.length === 0) return { state: "will_create", detail: ui("Τίποτα δεν διαφέρει· δεν θα γραφτεί αλλαγή.") };
        return { state: "will_create", detail: ui("Θα αλλάξουν: {list}.", { list: fixable.map(describe).join("· ") }) };
      },
      run: applyStep,
    },
    security: {
      async plan() {
        return { state: "skipped", detail: ui(SECURITY_SKIPPED_SENTENCE) };
      },
      // Reached only when its plan is read again at its turn and still says nothing to do: it says so again.
      async run() {
        return { detail: ui(SECURITY_SKIPPED_SENTENCE) };
      },
    },
    "backup-repo": {
      async plan(ctx) {
        const { gh, org } = await workflowGithub(ctx);
        const existing = await gh.getOrNull<{ private?: unknown } | null>(`/repos/${encodeURIComponent(org)}/${encodeURIComponent(BACKUP_REPO_NAME)}`);
        return existing?.private === true ? { state: "exists", detail: `${org}/${BACKUP_REPO_NAME}` } : { state: "will_create" };
      },
      run: makeBackupRepo,
    },
    "click-only": {
      async plan(ctx) {
        const { clickOnly } = await currentDifferences(ctx);
        if (clickOnly.length === 0) return { state: "skipped", detail: ui("Οι ρυθμίσεις που αλλάζουν με κλικ είναι σωστές.") };
        return { state: "needs_you", detail: clickOnly.map(describe).join("· ") };
      },
      check: checkClickOnly,
    },
  },
};
