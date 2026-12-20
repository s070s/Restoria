/**
 * The rows of «Λογαριασμοί και κλειδιά…» in the control-plane SQLite (`db.ts`, table `workflow_runs`, RS-AUTO-01): one
 * row per run of an account workflow, with each step's state (`WorkflowStepRun[]`, `workflow-model.ts`), whether the
 * Owner parked it and the non-secret values it carries between steps. Plain reads and writes; what they mean is
 * `publish/workflow-runner.ts`. Every function takes the database, so a test can hand in `new DatabaseSync(":memory:")`.
 *
 * Nothing secret is ever saved: a write whose JSON holds anything `redact()` would hide is refused before it touches
 * the database (a developer error, never a user one — the runner keeps pasted keys in memory only).
 */
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { containsSecret } from "../publish/redact";
import type { WorkflowStepRun } from "./workflow-model";

export interface WorkflowRunRow {
  readonly id: number;
  readonly workflowId: string;
  /** Whose accounts the run works on: `"business"`, `"client:<id>"` or `"site:<slug>"`. */
  readonly accountKey: string;
  readonly steps: readonly WorkflowStepRun[];
  readonly parked: boolean;
  /** Non-secret values a run carries from one step to the next (an account id, a site name). */
  readonly inputs: Readonly<Record<string, string>>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type WorkflowRunPatch = Partial<Pick<WorkflowRunRow, "steps" | "parked" | "inputs">>;

/** The column of each field a patch may change: a fixed list, so no text from outside ever becomes SQL. */
const RUN_COLUMNS: Readonly<Record<keyof WorkflowRunPatch, string>> = {
  steps: "steps",
  parked: "parked",
  inputs: "inputs",
};

interface RunRecord {
  id: number;
  workflow_id: string;
  account_key: string;
  steps: string;
  parked: number;
  inputs: string;
  created_at: string;
  updated_at: string;
}

function toRow(record: RunRecord): WorkflowRunRow {
  return {
    id: record.id,
    workflowId: record.workflow_id,
    accountKey: record.account_key,
    steps: JSON.parse(record.steps) as WorkflowStepRun[],
    parked: record.parked === 1,
    inputs: JSON.parse(record.inputs) as Record<string, string>,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

/** Refuse a write that would save a secret: nothing is written. */
function refuseSecret(value: unknown): void {
  if (containsSecret(value)) throw new Error("workflow-runs: a secret may never be saved in a workflow run");
}

/** The SQL value of a patch field: JSON text for steps and inputs, 0 or 1 for the flag. */
function sqlValue(value: unknown): SQLInputValue {
  return typeof value === "boolean" ? Number(value) : JSON.stringify(value);
}

/** A new run of `workflowId` for `accountKey`; its id. */
export function createWorkflowRun(
  database: DatabaseSync,
  workflowId: string,
  accountKey: string,
  steps: readonly WorkflowStepRun[],
  now: string,
  inputs: Readonly<Record<string, string>> = {},
): number {
  refuseSecret({ steps, inputs });
  const created = database
    .prepare(`INSERT INTO workflow_runs (workflow_id, account_key, steps, inputs, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(workflowId, accountKey, JSON.stringify(steps), JSON.stringify(inputs), now, now);
  return Number(created.lastInsertRowid);
}

/** The run with this id, or `null`. */
export function runById(database: DatabaseSync, id: number): WorkflowRunRow | null {
  const record = database.prepare(`SELECT * FROM workflow_runs WHERE id = ?`).get(id) as RunRecord | undefined;
  return record ? toRow(record) : null;
}

/** The newest run of the workflow for the account, or `null` when it never ran. */
export function latestWorkflowRun(database: DatabaseSync, workflowId: string, accountKey: string): WorkflowRunRow | null {
  const record = database
    .prepare(`SELECT * FROM workflow_runs WHERE workflow_id = ? AND account_key = ? ORDER BY id DESC LIMIT 1`)
    .get(workflowId, accountKey) as RunRecord | undefined;
  return record ? toRow(record) : null;
}

/** The newest run of every workflow and account pair, for the list (the oldest pair first). */
export function latestRunsByWorkflow(database: DatabaseSync): WorkflowRunRow[] {
  const records = database
    .prepare(`SELECT * FROM workflow_runs WHERE id IN (SELECT MAX(id) FROM workflow_runs GROUP BY workflow_id, account_key) ORDER BY id`)
    .all() as unknown as RunRecord[];
  return records.map(toRow);
}

/** Change the run's fields `patch` names; `updated_at` is always set (the run moved). */
export function updateWorkflowRun(database: DatabaseSync, id: number, patch: WorkflowRunPatch, now: string): void {
  refuseSecret(patch);
  const named = (Object.keys(patch) as (keyof WorkflowRunPatch)[]).filter((key) => patch[key] !== undefined);
  const sets = [...named.map((key) => `${RUN_COLUMNS[key]} = ?`), "updated_at = ?"];
  const values = named.map((key) => sqlValue(patch[key]));
  database.prepare(`UPDATE workflow_runs SET ${sets.join(", ")} WHERE id = ?`).run(...values, now, id);
}
