/**
 * Every account workflow of «Λογαριασμοί και κλειδιά…» (RS-AUTO): one list, in the order the dialog shows it.
 * Each workflow's definition lives in its own `workflow-<name>.ts` and is added here once it is built.
 * Pure, so client components may import it.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "./site-error";
import { BREVO_KEY_ROLL } from "./workflow-brevo-key-roll";
import { BUILD_KEYS_ROLL } from "./workflow-build-keys-roll";
import { CP_KEY_CLEANUP } from "./workflow-cp-cleanup";
import { BUILD_ALERT } from "./workflow-build-alert";
import { CLIENT_CF_ACCOUNT } from "./workflow-client-cf-account";
import { CP_KEY_NEW } from "./workflow-cp-new";
import { CP_KEY_ROLL } from "./workflow-cp-roll";
import { CP_KEY_WIDEN } from "./workflow-cp-widen";
import { GITHUB_ROLL } from "./workflow-github-roll";
import { DOMAIN_DKIM } from "./workflow-domain-dkim";
import { DOMAIN_NAMESERVERS } from "./workflow-domain-nameservers";
import { DOMAIN_PURCHASE } from "./workflow-domain-purchase";
import { DOMAIN_WWW } from "./workflow-domain-www";
import { DOMAIN_EMAIL } from "./workflow-domain-email";
import { GITHUB_ORG } from "./workflow-github-org";
import { SITE_BUILD_KEY } from "./workflow-site-build-key";
import type { WorkflowDefinition } from "./workflow-model";
import { TURNSTILE_HOSTS } from "./workflow-turnstile-hosts";
import { ZONE_PUBLIC } from "./workflow-zone-public";
import { BREVO_NEWSLETTER } from "./workflow-brevo-newsletter";
import { ROLL_ALL } from "./workflow-roll-all";
import { BUSINESS_SETUP, NEW_PC } from "./workflow-business-setup";
import { GOOGLE_CHECKS } from "./workflow-google";
import { SITE_HANDOVER } from "./workflow-handover";
import { COLLEAGUE_GITHUB_ADD, COLLEAGUE_GITHUB_REMOVE } from "./workflow-github-members";
import { COLLEAGUE_ADD, COLLEAGUE_REMOVE } from "./workflow-colleague";
import { CLIENT_OFFBOARD } from "./workflow-offboard";
import { SCHEDULED_TASKS_WORKFLOW, SCHEDULED_TASKS_REMOVE_WORKFLOW } from "./workflow-scheduled-tasks";
import { OFFLINE_WORK } from "./workflow-offline";
import { CLINIC_LISTINGS } from "./workflow-listings";
import { TEST_SITE_REMOVE } from "./workflow-test-site-remove";
import { ACCOUNT_LEFTOVERS } from "./workflow-leftovers";

export const WORKFLOWS: readonly WorkflowDefinition[] = [CP_KEY_NEW, CP_KEY_ROLL, CP_KEY_WIDEN, CP_KEY_CLEANUP, GITHUB_ROLL, DOMAIN_WWW, CLIENT_CF_ACCOUNT, DOMAIN_EMAIL, TURNSTILE_HOSTS, BUILD_ALERT, ZONE_PUBLIC, GITHUB_ORG, BREVO_NEWSLETTER, SITE_BUILD_KEY, BUILD_KEYS_ROLL, BREVO_KEY_ROLL, DOMAIN_DKIM, DOMAIN_NAMESERVERS, DOMAIN_PURCHASE, ROLL_ALL, BUSINESS_SETUP, NEW_PC, GOOGLE_CHECKS, SITE_HANDOVER, COLLEAGUE_GITHUB_ADD, COLLEAGUE_GITHUB_REMOVE, COLLEAGUE_ADD, COLLEAGUE_REMOVE, CLIENT_OFFBOARD, SCHEDULED_TASKS_WORKFLOW, SCHEDULED_TASKS_REMOVE_WORKFLOW, OFFLINE_WORK, CLINIC_LISTINGS, TEST_SITE_REMOVE, ACCOUNT_LEFTOVERS];

/** The workflow with this id; an unknown id is a `not_found` refusal (a stale page or a typed address). */
export function findWorkflow(id: string, catalogue: readonly WorkflowDefinition[] = WORKFLOWS): WorkflowDefinition {
  const found = catalogue.find((workflow) => workflow.id === id);
  if (!found) throw new SiteError("not_found", 404, ui("Η ροή εργασιών «{id}» δεν υπάρχει.", { id }));
  return found;
}
