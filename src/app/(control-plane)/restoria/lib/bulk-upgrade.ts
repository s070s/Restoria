/**
 * «Αναβάθμιση όλων…» as the dialog shows it (plan 40): the shapes a run answers in — the run itself lives in the
 * control-plane database and moves on the server (`publish/upgrade-queue.ts`) — and the Greek line of each site,
 * the sentence of what the run does now and its tally.
 *
 * Imported by a client component, so it imports **types only** from server modules (`control-plane-gate.test.ts`).
 */
import { ui } from "@/lib/ui-text";

/** How often a dialog or a tray box asks the editor for news of a run that moves on. */
export const UPGRADE_ALL_POLL_MS = 3_000;

/** A site as the bulk upgrade names it. */
export interface BulkSite {
  readonly slug: string;
  readonly displayName: string;
}

const MINUTE_MS = 60_000;

/** The first wave: these sites must be online with the new engine before the rest are upgraded. */
export const FIRST_WAVE_SITES = 3;

/** «Έλεγχος» of every site → the Owner reads the plans → the upgrades → the end. */
export type BulkPhase = "checking" | "ready" | "upgrading" | "done";

/**
 * One site's progress: `pending` (not checked yet); after its check `ready` (it has an upgrade), `up_to_date`,
 * `needs_you` or `needs_typed` (upgraded from its own menu) or `refused`; after its upgrade `building`, then `live`
 * or `not_live`. A refused upgrade is `refused` too: nothing changed online. A sample site whose pages differ before
 * the push is `differs` (nothing sent); one whose live pages differ is `live_differs` (RS-UPG-SAFE). Both stop the run.
 */
export const BULK_SITE_STATES = ["pending", "ready", "up_to_date", "needs_you", "needs_typed", "refused", "differs", "building", "live", "live_differs", "not_live"] as const;
export type BulkSiteState = (typeof BULK_SITE_STATES)[number];

export interface BulkSiteView {
  readonly slug: string;
  readonly displayName: string;
  readonly state: BulkSiteState;
  /** The plan's summary (`ready`) or the Greek reason or note of its state; else empty. */
  readonly detail: string;
  /** In the sample whose pages are compared (RS-UPG-SAFE); absent until the check has chosen it. */
  readonly compared?: boolean;
}

/** The detail of a `building` site that is online while its live compare has not finished. */
export const COMPARING_LIVE_DETAIL = "comparing_live";

/**
 * Why a running run waits: the pause between two sites, the first wave's builds, too many builds at once, or GitHub
 * asking it to slow down (a rate limit, plan 45 A-08), or the compare of a site's live pages.
 */
export type BulkWaitReason = "pause" | "first_wave" | "builds" | "rate_limit" | "live_compare";

/** What a running run does next: check or upgrade a site now, or wait `ms` (with the number of sites waited for). */
export type BulkNext =
  | { readonly kind: "check" | "upgrade"; readonly name: string }
  | { readonly kind: "wait"; readonly reason: BulkWaitReason; readonly ms: number; readonly count: number }
  | { readonly kind: "none" };

export interface BulkRunView {
  readonly phase: BulkPhase;
  /** Not moving on: «Διακοπή», a stop by itself (`stopReason`), or a closed window or editor. «Συνέχεια» goes on. */
  readonly paused: boolean;
  /** Why it stopped by itself (a Greek sentence), else empty. */
  readonly stopReason: string;
  /** The technician's command for that stop (`TechnicianFold`), when only the technician can fix it. */
  readonly stopTechnician?: string;
  /** How many sites the first wave holds (0 until the upgrades start). */
  readonly firstWave: number;
  /** The editor works on a site right now (a stopped run still finishes that one). */
  readonly working: boolean;
  readonly sites: readonly BulkSiteView[];
  readonly next: BulkNext;
}

/** What every request of the dialog answers: the run (`null`: none yet) and when to ask it to go on (`null`: never). */
export interface UpgradeAllAnswer {
  readonly run: BulkRunView | null;
  readonly nextInMs: number | null;
}

/** The dialog's requests (`POST /restoria/api/upgrade-all`). */
export const UPGRADE_ALL_ACTIONS = ["start", "advance", "upgrade", "stop", "resume"] as const;
export type UpgradeAllAction = (typeof UPGRADE_ALL_ACTIONS)[number];

/**
 * What a site's line adds about the page compare, for a site with an upgrade: whether it will be, or was, compared.
 * `live` says so itself (`liveCompareNote`).
 */
function compareNote(site: BulkSiteView): string {
  if (site.compared === undefined) return "";
  const hasUpgrade = site.state === "ready" || site.state === "building" || site.state === "live" || site.state === "not_live";
  if (!hasUpgrade) return "";
  if (!site.compared) return ui("Χωρίς σύγκριση σελίδων.");
  if (site.state === "ready") return ui("Θα συγκριθούν οι σελίδες του.");
  if (site.state === "live") return liveCompareNote(site.detail);
  return ui("Οι σελίδες του συγκρίθηκαν πριν από την αποστολή.");
}

/** A compared site that is online: both compares passed, or the server's note that the live one did not run. */
function liveCompareNote(detail: string): string {
  return detail ? ui(detail) : ui("Οι σελίδες του συγκρίθηκαν πριν από την αποστολή και στον δημοσιευμένο ιστότοπο.");
}

/** One site's line in the dialog. A server sentence (`detail`) is translated when it is a known one. */
export function bulkSiteLine(site: BulkSiteView): string {
  if (site.state === "building" && site.detail === COMPARING_LIVE_DETAIL) {
    return ui("«{name}»: δημοσιεύτηκε· η σύγκριση των δημοσιευμένων σελίδων του δεν έχει τελειώσει ακόμη.", { name: site.displayName });
  }
  return [bulkStateLine(site), compareNote(site)].filter(Boolean).join(" ");
}

function bulkStateLine(site: BulkSiteView): string {
  const name = site.displayName;
  switch (site.state) {
    case "pending":
      return ui("«{name}»: δεν ελέγχθηκε ακόμη.", { name });
    case "ready":
      return ui("«{name}»: θα αναβαθμιστεί. {upgradeSummary}", { name, upgradeSummary: site.detail }).trim();
    case "up_to_date":
      return ui("«{name}»: είναι ήδη ενημερωμένος.", { name });
    case "needs_you":
      return ui("«{name}»: χρειάζεται πρώτα κάτι από εσάς· αναβαθμίστε τον από το δικό του μενού.", { name });
    case "needs_typed":
      return ui("«{name}»: χρειάζεται επιβεβαίωση· αναβαθμίστε τον από το δικό του μενού.", { name });
    case "refused":
      return ui("«{name}»: απέτυχε. {message}", { name, message: ui(site.detail) });
    case "differs":
      return ui("«{name}»: διαφέρει. {message}", { name, message: ui(site.detail) });
    case "live_differs":
      return ui("«{name}»: διαφέρει ο δημοσιευμένος ιστότοπος. {message}", { name, message: ui(site.detail) });
    case "building":
      return ui("«{name}»: αναβαθμίστηκε· κατασκευάζεται στο Cloudflare…", { name });
    case "live":
      return ui("«{name}»: αναβαθμίστηκε και είναι δημοσιευμένος.", { name });
    case "not_live":
      return ui("«{name}»: η νέα έκδοση δεν δημοσιεύτηκε. {message}", { name, message: ui(site.detail) });
  }
}

/** How many sites are in each part of the run. */
interface BulkCounts {
  readonly total: number;
  readonly checked: number;
  /** Checked, with an upgrade still to run. */
  readonly ready: number;
  readonly building: number;
  readonly live: number;
  /** Refused, or not online after their upgrade. */
  readonly failed: number;
  /** Stopped on page differences, before the push or live. */
  readonly differ: number;
}

/** How many of the sites with an upgrade still to run will be compared. */
export function comparedReadyCount(sites: readonly BulkSiteView[]): number {
  return sites.filter((site) => site.state === "ready" && site.compared !== false).length;
}

export function bulkCounts(sites: readonly BulkSiteView[]): BulkCounts {
  const count = (...states: BulkSiteState[]) => sites.filter((site) => states.includes(site.state)).length;
  return {
    total: sites.length,
    checked: sites.length - count("pending"),
    ready: count("ready"),
    building: count("building"),
    live: count("live"),
    failed: count("refused", "not_live"),
    differ: count("differs", "live_differs"),
  };
}

/** What a running run does now, said while it does it. */
export function bulkActivity(next: BulkNext): string {
  if (next.kind === "none") return ui("Γίνεται η αναβάθμιση…");
  if (next.kind !== "wait") {
    const name = next.name;
    return next.kind === "check" ? ui("Έλεγχος του «{name}»· τίποτα δεν αλλάζει ακόμη…", { name }) : ui("Αναβαθμίζεται ο «{name}»…", { name });
  }
  if (next.reason === "pause") return ui("Μικρή παύση πριν από τον επόμενο ιστότοπο…");
  if (next.reason === "rate_limit") {
    const minutes = Math.ceil(next.ms / MINUTE_MS);
    if (minutes <= 1) return ui("Το GitHub ζήτησε να περιμένουμε (όριο αιτημάτων). Η αναβάθμιση συνεχίζει μόνη της σε λιγότερο από ένα λεπτό…");
    return ui("Το GitHub ζήτησε να περιμένουμε (όριο αιτημάτων). Η αναβάθμιση συνεχίζει μόνη της σε περίπου {minutes} λεπτά…", { minutes });
  }
  if (next.reason === "live_compare") return ui("Συγκρίνονται οι δημοσιευμένες σελίδες ενός ιστότοπου· παίρνει αρκετά λεπτά…");
  if (next.reason === "first_wave") {
    return ui("Η πρώτη ομάδα ({count} ιστότοποι) κατασκευάζεται στο Cloudflare· οι υπόλοιποι αναβαθμίζονται μόλις δημοσιευτεί…", { count: next.count });
  }
  return ui("Αναμονή: {count} ιστότοποι κατασκευάζονται στο Cloudflare…", { count: next.count });
}

/**
 * After the check ends the focus stays on «Κλείσιμο» (UXF-22), so the dialog names the upgrade button to press
 * (not part of `bulkStatusLine`: the activity tray shows that as its title and has no such button).
 */
export function bulkUpgradeButtonHint(readyCount: number): string {
  return readyCount === 1
    ? ui("Για να προχωρήσετε, πατήστε «Αναβάθμιση 1 ιστότοπου».")
    : ui("Για να προχωρήσετε, πατήστε «Αναβάθμιση {count} ιστότοπων».", { count: readyCount });
}

/** What the dialog says once the run does not move on by itself: it ended, its check ended, or it stopped. */
export function bulkStatusLine(run: BulkRunView): string {
  if (run.phase === "done") return run.sites.length === 0 ? ui("Δεν υπάρχει δημοσιευμένος ιστότοπος για αναβάθμιση.") : ui("Η αναβάθμιση ολοκληρώθηκε.");
  if (run.phase === "ready") {
    return ui("Ο έλεγχος ολοκληρώθηκε· τίποτα δεν άλλαξε ακόμη.");
  }
  return ui("Η αναβάθμιση σταμάτησε. Με τη «Συνέχεια» προχωρά από εκεί που έμεινε.");
}

/** The run's tally: how far the check got, or where the upgrades stand. */
export function bulkTally(run: BulkRunView): string {
  const counts = bulkCounts(run.sites);
  if (run.phase === "checking") return ui("Ελέγχθηκαν {checked} από {total}.", { checked: counts.checked, total: counts.total });
  const tally = ui("Δημοσιευμένοι: {live} · Κατασκευάζονται: {building} · Σε αναμονή: {ready} · Απέτυχαν: {failed}", {
    live: counts.live,
    building: counts.building,
    ready: counts.ready,
    failed: counts.failed,
  });
  return counts.differ > 0 ? `${tally} · ${ui("Διαφέρουν: {differ}", { differ: counts.differ })}` : tally;
}
