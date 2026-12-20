/**
 * The work of «Συνεργάτης: ένταξη» and «Συνεργάτης: αποχώρηση» (RS-AUTO-18-a, definitions `lib/workflow-colleague.ts`):
 * the GitHub steps are those of RS-AUTO-14-d under the prefix `gh` (so the organization's owner is refused here too);
 * the copy of the editor, the email and the Doctor's Cloudflare account are the Owner's own steps and only wait.
 */
import { COLLEAGUE_ADD, COLLEAGUE_REMOVE, GITHUB_PART_PREFIX } from "../lib/workflow-colleague";
import { composeImplementation } from "./workflow-compose-impl";
import { COLLEAGUE_GITHUB_ADD_IMPL, COLLEAGUE_GITHUB_REMOVE_IMPL } from "./workflow-github-members-impl";
import type { WorkflowImplementation } from "./workflow-runner";

export const COLLEAGUE_ADD_IMPL: WorkflowImplementation = composeImplementation(COLLEAGUE_ADD, [{ prefix: GITHUB_PART_PREFIX, impl: COLLEAGUE_GITHUB_ADD_IMPL }]);

export const COLLEAGUE_REMOVE_IMPL: WorkflowImplementation = composeImplementation(COLLEAGUE_REMOVE, [{ prefix: GITHUB_PART_PREFIX, impl: COLLEAGUE_GITHUB_REMOVE_IMPL }]);
