/**
 * Which answer of «Πελάτες» may still change the screen (CP-SITES-02, CP-SITES-09). A request answers some time after the
 * click that sent it, and by then the Owner may have chosen another client: an answer for a client who is no longer the
 * one shown must never replace the panel's detail (the form would show one client's fields under another's id and
 * «Αποθήκευση» would overwrite him). Pure, so a node test pins it; the screen only calls these.
 */
import type { ClientPageData } from "../components/client-api";

/** What a part of the panel (a task, a sample, an email) changed in one client's detail. */
export type DetailPatch = Partial<ClientPageData>;

interface RequestGate {
  /** A new request starts: every earlier one is stale from now on. Returns this request's ticket. */
  begin(): number;
  /** Whether `ticket` is still the latest request (no click, new client or delete since). */
  isLatest(ticket: number): boolean;
}

/** One gate per screen: the latest request wins, whatever order the answers arrive in. */
export function createRequestGate(): RequestGate {
  let latest = 0;
  return {
    begin: () => (latest += 1),
    isLatest: (ticket) => ticket === latest,
  };
}

/** An answer that was still the latest when it arrived (`current`), or one that a later choice has replaced. */
type LatestAnswer<T> = { current: true; value: T } | { current: false };

/** Waits for `pending` and says whether its `ticket` is still the latest: a late answer is then dropped by the caller. */
export async function answerIfLatest<T>(gate: RequestGate, ticket: number, pending: Promise<T>): Promise<LatestAnswer<T>> {
  const value = await pending;
  return gate.isLatest(ticket) ? { current: true, value } : { current: false };
}

/** The list after a save: the saved client's row moves to the top. */
export function clientsAfterSave<C extends { id: number }>(clients: readonly C[], saved: C): C[] {
  return [saved, ...clients.filter((client) => client.id !== saved.id)];
}

/** The panel after a save answered: only the panel that sent it (`ticket`) takes the answer; `null` leaves the panel alone. */
export function panelAfterSave(gate: RequestGate, ticket: number, next: ClientPageData): { detail: ClientPageData; selected: number } | null {
  return gate.isLatest(ticket) ? { detail: next, selected: next.client.id } : null;
}

/**
 * Whether the panel closes after a delete answered: only when it is still the panel that sent it (`ticket`). Closing is
 * itself a choice, so answers still on their way for the closed client are stale from now on.
 */
export function closePanelAfterDelete(gate: RequestGate, ticket: number): boolean {
  if (!gate.isLatest(ticket)) return false;
  gate.begin();
  return true;
}

/** Whether the panel closes after «Εκκαθάριση…» removed `ids`: when it showed one of them (same rule as a delete). */
export function closePanelAfterCleanup(gate: RequestGate, selected: number | "new" | null, ids: readonly number[]): boolean {
  if (typeof selected !== "number" || !ids.includes(selected)) return false;
  gate.begin();
  return true;
}

/**
 * `current` with `patch` applied, when `current` is the detail of client `clientId`. Any other detail (another client
 * chosen meanwhile, or none) is returned as it is: a late answer of a sample or an email run is dropped from the panel,
 * and a patch is applied to the detail as it is now, so a task added meanwhile is kept.
 */
export function patchDetail(current: ClientPageData | null, clientId: number, patch: DetailPatch): ClientPageData | null {
  if (!current || current.client.id !== clientId) return current;
  return { ...current, ...patch };
}
