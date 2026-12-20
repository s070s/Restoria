/**
 * The server side of the account workflows («Λογαριασμοί και κλειδιά…», RS-AUTO-01): which `WorkflowImplementation`
 * (`workflow-runner.ts`) does the work of each catalogue workflow. Each workflow's implementation is added to
 * `IMPLEMENTATIONS` when it is built; the catalogue (`lib/workflow-catalogue.ts`) stays pure for the client.
 */
import { SiteError } from "../lib/site-error";
import { findWorkflow } from "../lib/workflow-catalogue";
import type { WorkflowDefinition } from "../lib/workflow-model";
import { BREVO_KEY_ROLL_IMPL } from "./workflow-brevo-key-roll-impl";
import { BUILD_KEYS_ROLL_IMPL } from "./workflow-build-keys-roll-impl";
import { CP_KEY_CLEANUP_IMPL } from "./workflow-cp-cleanup-impl";
import { BUILD_ALERT_IMPL } from "./workflow-build-alert-impl";
import { CLIENT_CF_ACCOUNT_IMPL } from "./workflow-client-cf-account-impl";
import { CP_KEY_NEW_IMPL } from "./workflow-cp-new-impl";
import { CP_KEY_ROLL_IMPL } from "./workflow-cp-roll-impl";
import { CP_KEY_WIDEN_IMPL } from "./workflow-cp-widen-impl";
import { GITHUB_ROLL_IMPL } from "./workflow-github-roll-impl";
import { DOMAIN_DKIM_IMPL } from "./workflow-domain-dkim-impl";
import { DOMAIN_NAMESERVERS_IMPL } from "./workflow-domain-nameservers-impl";
import { DOMAIN_PURCHASE_IMPL } from "./workflow-domain-purchase-impl";
import { DOMAIN_WWW_IMPL } from "./workflow-domain-www-impl";
import { DOMAIN_EMAIL_IMPL } from "./workflow-domain-email-impl";
import { GITHUB_ORG_IMPL } from "./workflow-github-org-impl";
import { SITE_BUILD_KEY_IMPL } from "./workflow-site-build-key-impl";
import type { WorkflowImplementation } from "./workflow-runner";
import { TURNSTILE_HOSTS_IMPL } from "./workflow-turnstile-hosts-impl";
import { ZONE_PUBLIC_IMPL } from "./workflow-zone-public-impl";
import { BREVO_NEWSLETTER_IMPL } from "./workflow-brevo-newsletter-impl";
import { ROLL_ALL_IMPL } from "./workflow-roll-all-impl";
import { BUSINESS_SETUP_IMPL, NEW_PC_IMPL } from "./workflow-business-setup-impl";
import { GOOGLE_CHECKS_IMPL } from "./workflow-google-impl";
import { SITE_HANDOVER_IMPL } from "./workflow-handover-impl";
import { COLLEAGUE_GITHUB_ADD_IMPL, COLLEAGUE_GITHUB_REMOVE_IMPL } from "./workflow-github-members-impl";
import { COLLEAGUE_ADD_IMPL, COLLEAGUE_REMOVE_IMPL } from "./workflow-colleague-impl";
import { CLIENT_OFFBOARD_IMPL } from "./workflow-offboard-impl";
import { SCHEDULED_TASKS_IMPL, SCHEDULED_TASKS_REMOVE_IMPL } from "./workflow-scheduled-tasks-impl";
import { OFFLINE_WORK_IMPL } from "./workflow-offline-impl";
import { CLINIC_LISTINGS_IMPL } from "./workflow-listings-impl";
import { TEST_SITE_REMOVE_IMPL } from "./workflow-test-site-remove-impl";
import { ACCOUNT_LEFTOVERS_IMPL } from "./workflow-leftovers-impl";
import { ui } from "@/lib/ui-text";

const IMPLEMENTATIONS: readonly WorkflowImplementation[] = [CP_KEY_NEW_IMPL, CP_KEY_ROLL_IMPL, CP_KEY_WIDEN_IMPL, CP_KEY_CLEANUP_IMPL, GITHUB_ROLL_IMPL, DOMAIN_WWW_IMPL, CLIENT_CF_ACCOUNT_IMPL, DOMAIN_EMAIL_IMPL, TURNSTILE_HOSTS_IMPL, BUILD_ALERT_IMPL, ZONE_PUBLIC_IMPL, GITHUB_ORG_IMPL, BREVO_NEWSLETTER_IMPL, SITE_BUILD_KEY_IMPL, BUILD_KEYS_ROLL_IMPL, BREVO_KEY_ROLL_IMPL, DOMAIN_DKIM_IMPL, DOMAIN_NAMESERVERS_IMPL, DOMAIN_PURCHASE_IMPL, ROLL_ALL_IMPL, BUSINESS_SETUP_IMPL, NEW_PC_IMPL, GOOGLE_CHECKS_IMPL, SITE_HANDOVER_IMPL, COLLEAGUE_GITHUB_ADD_IMPL, COLLEAGUE_GITHUB_REMOVE_IMPL, COLLEAGUE_ADD_IMPL, COLLEAGUE_REMOVE_IMPL, CLIENT_OFFBOARD_IMPL, SCHEDULED_TASKS_IMPL, SCHEDULED_TASKS_REMOVE_IMPL, OFFLINE_WORK_IMPL, CLINIC_LISTINGS_IMPL, TEST_SITE_REMOVE_IMPL, ACCOUNT_LEFTOVERS_IMPL];

/** Tests only: look implementations up in `list` instead (`null` = the real ones). */
let implementationsForTests: readonly WorkflowImplementation[] | null = null;

export function setWorkflowImplementationsForTests(list: readonly WorkflowImplementation[] | null): void {
  implementationsForTests = list;
}

function implementations(): readonly WorkflowImplementation[] {
  return implementationsForTests ?? IMPLEMENTATIONS;
}

/** The implementation of workflow `id`; `not_found` when there is none (an unknown id, or a workflow not built yet). */
export function implementationOf(id: string): WorkflowImplementation {
  const found = implementations().find((implementation) => implementation.definition.id === id);
  if (!found) throw new SiteError("not_found", 404, ui("Η ροή εργασιών «{id}» δεν υπάρχει.", { id }));
  return found;
}

/** The definition of workflow `id`: the implementation's, else the catalogue's; `not_found` when neither has it. */
export function definitionOf(id: string): WorkflowDefinition {
  return implementations().find((implementation) => implementation.definition.id === id)?.definition ?? findWorkflow(id);
}
