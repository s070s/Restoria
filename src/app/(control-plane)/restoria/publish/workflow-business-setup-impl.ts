/**
 * The work of «Πρώτη ρύθμιση της επιχείρησης» and «Νέος υπολογιστής» (`lib/workflow-business-setup.ts`): the parts run
 * as they do alone; the sign-up, two-step and app-password steps are a person's own clicks and only wait.
 */
import { BUSINESS_SETUP, NEW_PC } from "../lib/workflow-business-setup";
import { composeImplementation } from "./workflow-compose-impl";
import { CP_KEY_CLEANUP_IMPL } from "./workflow-cp-cleanup-impl";
import { CP_KEY_NEW_IMPL } from "./workflow-cp-new-impl";
import { GITHUB_ORG_IMPL } from "./workflow-github-org-impl";
import { GITHUB_ROLL_IMPL } from "./workflow-github-roll-impl";
import type { WorkflowImplementation } from "./workflow-runner";

// The key comes first: it saves the publishing settings the later parts read, so on a fresh PC (no settings yet) their
// plans wait for their turn instead of stopping the whole plan.
export const BUSINESS_SETUP_IMPL: WorkflowImplementation = composeImplementation(
  BUSINESS_SETUP,
  [
    { prefix: "key", impl: CP_KEY_NEW_IMPL },
    { prefix: "github", impl: GITHUB_ROLL_IMPL },
    { prefix: "org", impl: GITHUB_ORG_IMPL },
  ],
  { deferPlanErrors: true },
);

export const NEW_PC_IMPL: WorkflowImplementation = composeImplementation(
  NEW_PC,
  [
    { prefix: "key", impl: CP_KEY_NEW_IMPL },
    { prefix: "github", impl: GITHUB_ROLL_IMPL },
    { prefix: "cleanup", impl: CP_KEY_CLEANUP_IMPL },
  ],
  { deferPlanErrors: true },
);
