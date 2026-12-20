/**
 * The work of «Προγραμματισμένες εργασίες» and «Κατάργηση προγραμματισμένων εργασιών» (RS-AUTO-15-b, definitions
 * `lib/workflow-scheduled-tasks.ts`). Every command comes from `publish/scheduled-tasks.ts` and goes through the run's
 * command runner (`ctx.deps.run`, `runCommand` in production). A plan only runs the read-only check command.
 */
import { SCHEDULED_TASKS_REMOVE_WORKFLOW, SCHEDULED_TASKS_WORKFLOW } from "../lib/workflow-scheduled-tasks";
import { quoted, ui } from "@/lib/ui-text";
import { checkTasks, disableTasks, removeTasks, restoriaRoot, setUpTasks, type ScheduledTaskReport, type ScheduledTaskState } from "./scheduled-tasks";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const STATE_WORDS: Readonly<Record<ScheduledTaskState, string>> = {
  ready: "Ready",
  running: "Running",
  disabled: "Disabled",
  missing: "δεν υπάρχει",
  changed: "άλλη ενέργεια από την τεκμηριωμένη",
  unknown: "άγνωστη κατάσταση",
};

const stateWord = (state: ScheduledTaskState): string => (state === "ready" || state === "running" || state === "disabled" ? STATE_WORDS[state] : ui(STATE_WORDS[state]));

function describe(reports: readonly ScheduledTaskReport[]): string {
  return reports.map((report) => `${quoted(report.name)}: ${stateWord(report.state)}`).join("· ");
}

const read = (ctx: WorkflowStepContext): Promise<ScheduledTaskReport[]> => checkTasks(ctx.deps.run, restoriaRoot());

async function stateStep(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  return { ok: true, detail: describe(await read(ctx)) };
}

async function verifyStep(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const reports = await read(ctx);
  const notReady = reports.filter((report) => report.state !== "ready" && report.state !== "running");
  if (notReady.length === 0) return { ok: true, detail: ui("Όλες οι εργασίες είναι έτοιμες: {list}.", { list: describe(reports) }) };
  return { ok: false, detail: ui("Δεν είναι έτοιμες: {list}.", { list: describe(notReady) }) };
}

const READ_PLAN = { plan: async () => ({ state: "will_create" as const }), check: stateStep };

export const SCHEDULED_TASKS_IMPL: WorkflowImplementation = {
  definition: SCHEDULED_TASKS_WORKFLOW,
  handlers: {
    check: READ_PLAN,
    setup: {
      async plan(ctx) {
        const reports = await read(ctx);
        const todo = reports.filter((report) => report.state !== "ready" && report.state !== "running");
        if (todo.length === 0) return { state: "exists", detail: ui("Όλες οι εργασίες υπάρχουν και είναι έτοιμες: {list}.", { list: describe(reports) }) };
        return { state: "will_create", detail: ui("Θα δημιουργηθούν ή θα επισκευαστούν: {list}.", { list: describe(todo) }) };
      },
      async run(ctx) {
        const touched = await setUpTasks(ctx.deps.run, restoriaRoot(), await read(ctx));
        return { detail: ui("Δημιουργήθηκαν ή επισκευάστηκαν {count} εργασίες.", { count: touched.length }) };
      },
    },
    verify: { plan: async () => ({ state: "will_create" }), check: verifyStep },
  },
};

export const SCHEDULED_TASKS_REMOVE_IMPL: WorkflowImplementation = {
  definition: SCHEDULED_TASKS_REMOVE_WORKFLOW,
  handlers: {
    check: READ_PLAN,
    disable: {
      async plan(ctx) {
        const present = (await read(ctx)).filter((report) => report.state !== "missing" && report.state !== "disabled");
        if (present.length === 0) return { state: "exists", detail: ui("Καμία εργασία δεν χρειάζεται απενεργοποίηση.") };
        return { state: "will_create", detail: ui("Θα απενεργοποιηθούν: {list}.", { list: describe(present) }) };
      },
      async run(ctx) {
        const touched = await disableTasks(ctx.deps.run, await read(ctx), restoriaRoot());
        return { detail: ui("Απενεργοποιήθηκαν {count} εργασίες.", { count: touched.length }) };
      },
    },
    remove: {
      async plan(ctx) {
        const present = (await read(ctx)).filter((report) => report.state !== "missing");
        if (present.length === 0) return { state: "exists", detail: ui("Δεν υπάρχει καμία εργασία να αφαιρεθεί.") };
        return { state: "will_create", detail: ui("Θα αφαιρεθούν: {list}.", { list: describe(present) }) };
      },
      async run(ctx) {
        const removed = await removeTasks(ctx.deps.run, await read(ctx), restoriaRoot());
        return { detail: ui("Αφαιρέθηκαν {count} εργασίες.", { count: removed.length }) };
      },
    },
  },
};
