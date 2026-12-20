/**
 * The work of «Αφαίρεση δοκιμαστικού ιστότοπου» (RS-AUTO-17-a, definition `lib/workflow-test-site-remove.ts`; the reads
 * and deletes are in `remove-test-site.ts`). The first step reads the test site's facts and refuses a site that is not a
 * test site, in the plan already, so nothing is shown as doable and nothing is deleted. The plan only reads. The order of the
 * run is: domain off the Worker, the site's own deploy key, the Worker with its build triggers, the repository (the
 * Owner, checked gone), and last the folder to the editor's trash. Every api step reads the facts again before it
 * deletes, so a site that stopped being a test site meanwhile stops the run.
 */
import { TEST_SITE_REMOVE } from "../lib/workflow-test-site-remove";
import { ui } from "@/lib/ui-text";
import {
  deleteOwnDeployKey,
  deleteTestWorker,
  deployKeyName,
  attachedDomains,
  detachAll,
  ownDeployKeyId,
  readTestSite,
  repoExists,
  repoParts,
  trashTestSite,
  workerExists,
  type TestSiteFacts,
} from "./remove-test-site";
import { workflowControlPlaneCloudflare } from "./workflow-clients";
import { siteSlugOf } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NO_DETAIL = "—";

function factsOf(ctx: WorkflowStepContext): TestSiteFacts {
  return readTestSite(siteSlugOf(ctx.accountKey));
}

function inventoryLine(facts: TestSiteFacts): string {
  return ui("Worker: {worker} · αποθετήριο: {repo} · κλειδί deploy: {key}", {
    worker: facts.workerName ?? NO_DETAIL,
    repo: facts.repo ?? NO_DETAIL,
    key: facts.deployTokenId ? deployKeyName(facts.slug) : NO_DETAIL,
  });
}

function inventoryOutputs(facts: TestSiteFacts): Record<string, string> {
  const parts = repoParts(facts);
  return { worker: facts.workerName ?? NO_DETAIL, org: parts?.org ?? NO_DETAIL, owner: parts?.org ?? NO_DETAIL, repo: parts?.name ?? NO_DETAIL };
}

export const TEST_SITE_REMOVE_IMPL: WorkflowImplementation = {
  definition: TEST_SITE_REMOVE,
  handlers: {
    inventory: {
      async plan(ctx) {
        return { state: "will_create", detail: inventoryLine(factsOf(ctx)) };
      },
      async run(ctx) {
        const facts = factsOf(ctx);
        return { detail: inventoryLine(facts), outputs: inventoryOutputs(facts) };
      },
    },
    domain: {
      async plan(ctx) {
        const domains = await attachedDomains(await workflowControlPlaneCloudflare(ctx), factsOf(ctx));
        if (domains.length === 0) return { state: "skipped", detail: ui("Δεν υπάρχει τομέας συνδεδεμένος με τον Worker.") };
        return { state: "will_create", detail: ui("Θα αποσυνδεθεί: {names}.", { names: domains.map((domain) => domain.hostname).join(", ") }) };
      },
      async run(ctx) {
        const names = await detachAll(await workflowControlPlaneCloudflare(ctx), factsOf(ctx));
        return { detail: names.length === 0 ? ui("Δεν υπήρχε τομέας συνδεδεμένος με τον Worker.") : ui("Αποσυνδέθηκε: {names}.", { names: names.join(", ") }) };
      },
    },
    token: {
      async plan(ctx) {
        const facts = factsOf(ctx);
        if ((await ownDeployKeyId(await workflowControlPlaneCloudflare(ctx), facts)) === null) {
          return { state: "skipped", detail: ui("Κανένα κλειδί του ιστότοπου δεν διαγράφεται από εδώ· ένα κλειδί του γιατρού μένει στον λογαριασμό του.") };
        }
        return { state: "will_create", detail: ui("Θα διαγραφεί το κλειδί «{name}».", { name: deployKeyName(facts.slug) }) };
      },
      async run(ctx) {
        const facts = factsOf(ctx);
        const deleted = await deleteOwnDeployKey(await workflowControlPlaneCloudflare(ctx), facts);
        return { detail: deleted ? ui("Διαγράφηκε το κλειδί «{name}».", { name: deployKeyName(facts.slug) }) : ui("Δεν υπήρχε κλειδί του ιστότοπου για διαγραφή.") };
      },
    },
    worker: {
      async plan(ctx) {
        const facts = factsOf(ctx);
        if (!(await workerExists(await workflowControlPlaneCloudflare(ctx), facts))) return { state: "skipped", detail: ui("Ο Worker δεν υπάρχει πια.") };
        return { state: "will_create", detail: ui("Ο ιστότοπος «{name}» στο Cloudflare διαγράφεται, μαζί με τη σύνδεση build.", { name: facts.workerName ?? NO_DETAIL }) };
      },
      async run(ctx) {
        const facts = factsOf(ctx);
        const deleted = await deleteTestWorker(await workflowControlPlaneCloudflare(ctx), facts);
        return { detail: deleted ? ui("Ο ιστότοπος «{name}» διαγράφηκε από το Cloudflare, μαζί με τη σύνδεση build.", { name: facts.workerName ?? NO_DETAIL }) : ui("Ο Worker δεν υπάρχει πια.") };
      },
    },
    repo: {
      async plan(ctx) {
        const facts = factsOf(ctx);
        if (!(await repoExists(ctx, facts))) return { state: "skipped", detail: ui("Το αποθετήριο δεν υπάρχει πια στο GitHub.") };
        return { state: "needs_you", detail: ui("Το αποθετήριο «{repo}» διαγράφεται στο GitHub.", { repo: facts.repo ?? NO_DETAIL }) };
      },
      async check(ctx) {
        if (await repoExists(ctx, factsOf(ctx))) {
          return { ok: false, detail: ui("Το αποθετήριο υπάρχει ακόμη στο GitHub. Διαγράψτε το και ξαναπατήστε «Έλεγχος».") };
        }
        return { ok: true, detail: ui("Το αποθετήριο δεν υπάρχει πια.") };
      },
    },
    folder: {
      async plan(ctx) {
        return { state: "will_create", detail: ui("Ο φάκελος «{slug}» πηγαίνει στον κάδο του επεξεργαστή· δεν σβήνεται.", { slug: factsOf(ctx).slug }) };
      },
      async run(ctx) {
        const entry = await trashTestSite(factsOf(ctx).slug);
        return { detail: ui("Ο φάκελος πήγε στον κάδο ως «{entry}».", { entry: entry.entry }) };
      },
    },
  },
};
