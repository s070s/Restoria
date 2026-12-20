/**
 * «Οδηγός παράδοσης…» as a side sheet (plan 62 Phase 5, option B, D4): a ring with how many steps are done, and one
 * group of steps at a time («Τώρα», «Μετά τον τομέα», «Αργότερα»), each button with its own count. Pure, so a node
 * test pins the counts and which group opens first.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ui } from "@/lib/ui-text";
import { HANDOVER_GROUP_LABELS, HANDOVER_GROUPS, stepsOfGroup, type HandoverGroup, type HandoverStep } from "./handover";

export const GROUP_SWITCH_LABEL = "Ομάδα βημάτων";

interface GroupCount {
  readonly group: HandoverGroup;
  readonly done: number;
  readonly total: number;
}

/** Each group's done and total steps, in the guide's order (a group without steps is left out). */
export function groupCounts(steps: readonly HandoverStep[]): GroupCount[] {
  const counts = HANDOVER_GROUPS.map((group) => {
    const groupSteps = stepsOfGroup(steps, group);
    return { group, done: groupSteps.filter((step) => step.state === "done").length, total: groupSteps.length };
  });
  return counts.filter((count) => count.total > 0);
}

/** The group the sheet opens on: the first with a step not yet done; the first group when all are done. */
export function startingGroup(steps: readonly HandoverStep[]): HandoverGroup {
  const counts = groupCounts(steps);
  const open = counts.find((count) => count.done < count.total);
  return (open ?? counts[0])?.group ?? HANDOVER_GROUPS[0];
}

/** «Τώρα 4/4»: a group button's words. */
export function groupButtonLabel(count: GroupCount): string {
  return `${ui(HANDOVER_GROUP_LABELS[count.group])} ${count.done}/${count.total}`;
}

/** «Έγιναν 9 από 14»: the ring's headline. */
export function ringHeadline(steps: readonly HandoverStep[]): string {
  const done = steps.filter((step) => step.state === "done").length;
  return ui("Έγιναν {done} από {total}", { done, total: steps.length });
}

/** The ring's filled share, 0–1 (0 without steps). */
export function ringShare(steps: readonly HandoverStep[]): number {
  if (steps.length === 0) return 0;
  return steps.filter((step) => step.state === "done").length / steps.length;
}
