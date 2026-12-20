/**
 * «Πίνακας παράδοσης» (RS-ONBOARD-07, `docs/ONBOARDING-EVALUATION.md` §5 rank 6; «Πίνακας ένταξης» until UXF2-B12-A):
 * every client still in onboarding with the first open step of his handover guide (`handover.ts`), who holds it (the
 * Owner, the Doctor, the lawyer or the DNS) and since when it waits, the longest wait first. It lets the Owner see whom
 * to nudge without opening each guide. The rows of «Πελάτες» name the same step (`boardStep`, UXF2-B12-A).
 *
 * Built from facts the editor has on disk (`readOnboardingBoard` in `onboarding-board-read.ts`): no provider is asked,
 * so a step that only a live check can tick (HTTPS, workers.dev, Search Console, «Έλεγχος παράδοσης») stays open here
 * until the Owner's «Σήμανση ως παραδομένο» marks the client «Παραδόθηκε». Pure, so a node test pins it and the dashboard
 * (a client component) may import it.
 */
import { ui } from "@/lib/ui-text";
import type { PublicNameServers } from "../publish/public-dns";
import type { ClientStatus } from "./client-rules";
import { handoverComplete, handoverSteps, type HandoverActor, type HandoverFacts, type HandoverStep } from "./handover";

/** Who a step waits for: the Owner (the editor's own commands count as his), the Doctor or the lawyer. */
type BoardHolder = "owner" | "doctor" | "lawyer";

/** Who holds the step, as the row's line says it (the verb agrees with «εσείς», UXF2-B12-A review). */
export const BOARD_HOLDER_PHRASES: Readonly<Record<BoardHolder, string>> = {
  owner: "το κρατάτε εσείς",
  doctor: "το κρατά ο ιατρός",
  lawyer: "το κρατά ο δικηγόρος",
};

/** The statuses after onboarding: «Παραδόθηκε» and «Χαμένος». */
const FINISHED_STATUSES: readonly ClientStatus[] = ["handedOver", "lost"];

/** Whether a client of this status is still in onboarding (the board lists him). */
export function inOnboarding(status: ClientStatus): boolean {
  return !FINISHED_STATUSES.includes(status);
}

/** What the board needs of one client's site. */
export interface BoardInput {
  readonly slug: string;
  readonly name: string;
  readonly facts: HandoverFacts;
  /** When the client's last step moved (the site's last deploy change, else the client's creation): the wait counts from it. */
  readonly since: string;
  /** The client's status is «Παραδόθηκε» or «Χαμένος»: no longer in onboarding. */
  readonly handedOver: boolean;
}

export interface BoardRow {
  readonly slug: string;
  readonly name: string;
  readonly stepId: string;
  readonly stepTitle: string;
  readonly holder: BoardHolder;
  /** Whole days waited, never below 0. */
  readonly days: number;
  /** The planned domain of a published site whose domain is not connected yet (`«Έλεγχος ξανά»` asks about it); `null` otherwise. */
  readonly dnsDomain: string | null;
  /** The id of the client's «Πελάτες» record: «Ροές: N/M» counts that client's workflow runs. Absent or `null` = no record. */
  readonly clientId?: number | null;
}

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
const ACTOR_HOLDERS: Readonly<Record<HandoverActor, BoardHolder>> = { editor: "owner", you: "owner", doctor: "doctor", lawyer: "lawyer" };
const DOMAIN_STEP_ID = "domain";

/** The first step still waiting for a person (an «αυτόματα» step needs nobody). */
function firstOpenStep(steps: readonly HandoverStep[]): HandoverStep | null {
  return steps.find((step) => step.state === "needs_you") ?? null;
}

/**
 * The domain «Έλεγχος ξανά» asks the public DNS about: the domain step is open, the site is published and a domain is
 * planned. The step stays the Doctor's (he buys the domain); the answer says whether it is bought, at the registrar or
 * already pointed to Cloudflare.
 */
function dnsDomainOf(step: HandoverStep, facts: HandoverFacts): string | null {
  if (step.id !== DOMAIN_STEP_ID || !facts.provisioned) return null;
  return facts.plannedDomain;
}

function daysSince(since: string, now: number): number {
  const started = Date.parse(since);
  if (Number.isNaN(started)) return 0;
  return Math.max(0, Math.floor((now - started) / DAY_MILLISECONDS));
}

/**
 * The step the board names for a site with these facts: the guide's first step that waits for a person, `null` when the
 * handover is complete (no row). The one choice of the board and of the rows of «Πελάτες» (UXF2-B12-A).
 */
export function boardStep(facts: HandoverFacts): HandoverStep | null {
  const steps = handoverSteps(facts);
  if (handoverComplete(steps)) return null;
  return firstOpenStep(steps);
}

function rowOf(entry: BoardInput, now: number): BoardRow | null {
  if (entry.handedOver) return null;
  const step = boardStep(entry.facts);
  if (!step) return null;
  return {
    slug: entry.slug,
    name: entry.name,
    stepId: step.id,
    stepTitle: step.title,
    holder: ACTOR_HOLDERS[step.actor],
    days: daysSince(entry.since, now),
    dnsDomain: dnsDomainOf(step, entry.facts),
    clientId: entry.facts.clientId ?? null,
  };
}

/** Every client still in onboarding, the longest wait first (then by name, then folder, so the order is stable). */
export function buildOnboardingBoard(inputs: readonly BoardInput[], now: number): BoardRow[] {
  const rows: BoardRow[] = [];
  for (const entry of inputs) {
    const row = rowOf(entry, now);
    if (row) rows.push(row);
  }
  return rows.sort((first, second) => second.days - first.days || first.name.localeCompare(second.name, "el") || first.slug.localeCompare(second.slug));
}

/** How many rows the dashboard draws before «Όλα ({n})» (UXF-26): a long board must not push the site list down. */
export const BOARD_ROW_LIMIT = 5;

/** The board's rows to draw, how many clients wait in all, and whether any domain waits for «Έλεγχος ξανά» (counted over every row). */
export interface BoardPage {
  readonly rows: BoardRow[];
  readonly total: number;
  readonly anyWaitingForDns: boolean;
}

/** The first `limit` rows (all of them when `limit` is `null`) with the whole board's count. */
export function boardPage(rows: readonly BoardRow[], limit: number | null): BoardPage {
  const drawn = limit === null ? rows : rows.slice(0, limit);
  return { rows: [...drawn], total: rows.length, anyWaitingForDns: rows.some((row) => row.dnsDomain !== null) };
}

/** «Όλα (12)»: shows every client of the board; «Λιγότερα» goes back to the first rows. */
export function boardAllLabel(total: number): string {
  return ui("Όλα ({total})", { total });
}
export const BOARD_FEWER_LABEL = "Λιγότερα";

/** «από σήμερα», «από χθες», «εδώ και 12 ημέρες»: since when the step waits (UXF2-B12-A). */
export function waitSentence(days: number): string {
  if (days === 0) return ui("από σήμερα");
  if (days === 1) return ui("από χθες");
  return ui("εδώ και {days} ημέρες", { days });
}

/** «Επόμενο βήμα: Λογαριασμός Cloudflare · το κρατά ο ιατρός · από σήμερα»: a row's one line under the client's name. */
export function boardRowLine(row: BoardRow): string {
  return ui("Επόμενο βήμα: {step} · {holder} · {wait}", {
    step: row.stepTitle,
    holder: ui(BOARD_HOLDER_PHRASES[row.holder]),
    wait: waitSentence(row.days),
  });
}

/** What the read-only «Έλεγχος ξανά» found for a domain's nameservers. */
export type DnsCheck = "notBought" | "registrar" | "pointed" | "unreadable";

const CLOUDFLARE_NAME_SERVER_SUFFIX = ".ns.cloudflare.com";

/** The DNS answer code of a name that is not registered. */
const NXDOMAIN = 3;

/** The public NS answer of a domain (`null` = the resolver could not be asked) as one of the four findings. */
export function dnsCheckOf(answer: PublicNameServers | null): DnsCheck {
  if (answer === null) return "unreadable";
  if (answer.status === NXDOMAIN) return "notBought";
  const pointed = answer.servers.some((server) => server.toLowerCase().endsWith(CLOUDFLARE_NAME_SERVER_SUFFIX));
  return pointed ? "pointed" : "registrar";
}

export function dnsCheckSentence(check: DnsCheck): string {
  if (check === "pointed") return ui("Το DNS δείχνει πια στο Cloudflare: ανοίξτε τον οδηγό και επιλέξτε «Σύνδεση τομέα…».");
  if (check === "notBought") return ui("Ο τομέας δεν έχει αγοραστεί ακόμη: τον αγοράζει ο ιατρός.");
  if (check === "registrar") return ui("Ο τομέας υπάρχει, αλλά οι διευθύνσεις του (nameservers) δεν δείχνουν ακόμη στο Cloudflare· περιμένουμε την αλλαγή στον καταχωρητή (έως 48 ώρες).");
  return ui("Το DNS δεν διαβάστηκε· δοκιμάστε ξανά.");
}

export const BOARD_TITLE = "Πίνακας παράδοσης";
export const BOARD_OPEN_GUIDE = "Άνοιγμα οδηγού";
export const BOARD_CHECK_AGAIN = "Έλεγχος ξανά";
export const BOARD_CHECKING = "Έλεγχος του DNS…";
export const BOARD_LOAD_FAILED = "Ο πίνακας παράδοσης δεν φορτώθηκε. Οι πελάτες σας δεν επηρεάζονται.";
export const BOARD_RETRY_LABEL = "Δοκιμή ξανά";
/** «Δοκιμή ξανά» while its read runs: a read that fails again visibly ran. */
export const BOARD_RETRYING_LABEL = "Γίνεται…";

/** «3 πελάτες σε παράδοση.»: the whole board's count, also when only its first rows are drawn (the card's own word, UXF2-B12-A review). */
export function boardSummary(total: number): string {
  return total === 1 ? ui("1 πελάτης σε παράδοση.") : ui("{count} πελάτες σε παράδοση.", { count: total });
}
