import type { ClientNextStep } from "./client-rules";

/**
 * The order of «Πελάτες» rows (UXF-03): the stored order (the most recently changed first), by name, or by the next
 * open step. Pure: the screen sorts what it shows with it.
 */
export const CLIENT_SORTS = ["recent", "name", "nextStep"] as const;
export type ClientSort = (typeof CLIENT_SORTS)[number];

export const CLIENT_SORT_LABELS: Readonly<Record<ClientSort, string>> = {
  recent: "Πρόσφατα",
  name: "Όνομα",
  nextStep: "Επόμενο βήμα",
};

interface Sortable {
  readonly name: string;
  readonly nextStep?: ClientNextStep | null;
}

/** Dated steps first (the earliest date first), then steps without a date, then clients with nothing open. */
function nextStepRank(client: Sortable): number {
  if (!client.nextStep) return 2;
  return client.nextStep.dueDate ? 0 : 1;
}

function compareNextStep(a: Sortable, b: Sortable): number {
  const byRank = nextStepRank(a) - nextStepRank(b);
  if (byRank !== 0) return byRank;
  // ISO dates compare as text; two undated steps (or none) tie.
  return (a.nextStep?.dueDate ?? "").localeCompare(b.nextStep?.dueDate ?? "");
}

/** `clients` in the order `sort` names; ties keep their stored order (a stable sort). A new array. */
export function sortClients<T extends Sortable>(clients: readonly T[], sort: ClientSort): T[] {
  const ordered = [...clients];
  if (sort === "name") return ordered.sort((a, b) => a.name.localeCompare(b.name, "el", { sensitivity: "base" }));
  if (sort === "nextStep") return ordered.sort(compareNextStep);
  return ordered;
}
