/**
 * The guide's failed-build note (RS-ONBOARD-02): what the last fleet-health report (RS-SCALE-04) says about one site.
 * Pure: the report is read elsewhere (`fleet-last-report.ts`), and nothing here asks the network. Only a report that
 * names the site, is recent and matches gives a pass; no report, a site the report does not list or an old report
 * never does.
 */
import type { FleetLastReport } from "./fleet-last-report";
import { ui } from "@/lib/ui-text";
import { FLEET_HEALTH } from "./technician-commands";

type BuildNoteState = "pass" | "failed" | "building" | "old" | "none";

interface BuildNote {
  readonly state: BuildNoteState;
  readonly text: string;
  /** The command the technician runs when the note asks for a new report (UXF-18); absent when it asks for nothing. */
  readonly technician?: string;
}

/** A report older than this does not tell the state now. The script is meant to run daily. */
const REPORT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** «2 ω.»: the age of the report, in the biggest whole unit. */
function ageText(ageMs: number): string {
  if (ageMs < HOUR_MS) return ui("{count} λ.", { count: Math.max(0, Math.floor(ageMs / MINUTE_MS)) });
  if (ageMs < DAY_MS) return ui("{count} ω.", { count: Math.floor(ageMs / HOUR_MS) });
  return ui("{count} ημ.", { count: Math.floor(ageMs / DAY_MS) });
}

/**
 * The note for site `slug` from the last report (`null` = there is none), as of `now`. `publishedAt`: when the editor
 * last pushed the site; a report read before that says nothing about the newest version. `recordedSha`: the commit the
 * editor records now; a report that compared against another one (an import, an attach) says nothing about it either.
 */
export function buildNoteOf(report: FleetLastReport | null, slug: string, now: Date, publishedAt: string | null = null, recordedSha: string | null = null): BuildNote {
  if (report === null) {
    return {
      state: "none",
      text: ui("Δεν υπάρχει αναφορά ελέγχου όλων των ιστότοπων (δεν έχει τρέξει ακόμη· ζητήστε από τον τεχνικό σας να την τρέξει): η κατασκευή δεν θεωρείται επιβεβαιωμένη."),
      technician: FLEET_HEALTH,
    };
  }
  const readAt = new Date(report.at);
  const when = `${report.at.slice(0, 10)} ${report.at.slice(11, 16)} UTC`;
  const age = ageText(now.getTime() - readAt.getTime());
  const site = report.sites.find((entry) => entry.slug === slug);
  if (!site) {
    return {
      state: "none",
      text: ui("Η τελευταία αναφορά ελέγχου όλων των ιστότοπων ({when}, πριν από {age}) δεν περιέχει αυτόν τον ιστότοπο (δεν είχε δημοσιευτεί ή ήταν κρυφός από το κοινό): η κατασκευή δεν θεωρείται επιβεβαιωμένη.", { when, age }),
    };
  }
  if (site.commit === "mismatch") {
    return {
      state: "failed",
      text: ui("Η τελευταία αναφορά ({when}, πριν από {age}) βρήκε ότι ο ιστότοπος δείχνει άλλη έκδοση από αυτήν που δημοσιεύτηκε: η κατασκευή απέτυχε ή δεν ολοκληρώθηκε. Ανοίξτε «Κατάσταση δημοσίευσης…» για τον λόγο.", { when, age }),
    };
  }
  if (site.home !== "ok") {
    return {
      state: "failed",
      text: ui("Η τελευταία αναφορά ({when}, πριν από {age}) δεν διάβασε σωστά την αρχική σελίδα του ιστότοπου: ελέγξτε τον και δείτε «Κατάσταση δημοσίευσης…».", { when, age }),
    };
  }
  const publishedTime = publishedAt === null ? Number.NaN : Date.parse(publishedAt);
  const otherCommit = Boolean(site.recordedSha && recordedSha && site.recordedSha !== recordedSha);
  if (readAt.getTime() < publishedTime || otherCommit) {
    return {
      state: "old",
      text: ui("Η τελευταία αναφορά ({when}, πριν από {age}) είναι προγενέστερη από την τελευταία δημοσίευση και δεν δείχνει τη νέα έκδοση: ζητήστε από τον τεχνικό σας νέα αναφορά ελέγχου όλων των ιστότοπων.", { when, age }),
      technician: FLEET_HEALTH,
    };
  }
  if (now.getTime() - readAt.getTime() > REPORT_MAX_AGE_MS) {
    return {
      state: "old",
      text: ui("Η τελευταία αναφορά ({when}, πριν από {age}) είναι παλιά και δεν δείχνει την κατάσταση τώρα: ζητήστε από τον τεχνικό σας νέα αναφορά ελέγχου όλων των ιστότοπων.", { when, age }),
      technician: FLEET_HEALTH,
    };
  }
  if (site.commit === "unknown") {
    return {
      state: "none",
      text: ui("Η τελευταία αναφορά ({when}, πριν από {age}) διάβασε τον ιστότοπο, αλλά η έκδοση δεν συγκρίθηκε με την τελευταία δημοσίευση (λείπει η έκδοση που δείχνει ο ιστότοπος ή η καταγεγραμμένη): η κατασκευή δεν θεωρείται επιβεβαιωμένη.", { when, age }),
    };
  }
  if (site.commit === "building") {
    return {
      state: "building",
      text: ui("Η τελευταία αναφορά ({when}, πριν από {age}) βρήκε την έκδοση να κατασκευάζεται ακόμη: ζητήστε από τον τεχνικό σας νέα αναφορά ελέγχου όλων των ιστότοπων σε λίγα λεπτά.", { when, age }),
      technician: FLEET_HEALTH,
    };
  }
  return {
    state: "pass",
    text: ui("Η τελευταία αναφορά ({when}, πριν από {age}): ο ιστότοπος δείχνει την έκδοση που δημοσιεύτηκε και η αρχική σελίδα απαντά.", { when, age }),
  };
}
