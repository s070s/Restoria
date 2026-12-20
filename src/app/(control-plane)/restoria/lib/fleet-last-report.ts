/**
 * The last fleet-health report as one JSON file (RS-ONBOARD-02): `scripts/fleet-health.mjs` (RS-SCALE-04) writes it after
 * every run (`lastReportOf`), «Οδηγός παράδοσης…» reads it. One shared type for both. Read-only here: no network call,
 * no key. Server only.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** `<data>/fleet-health/<this file>`, next to the run log (`runs.jsonl`) of the same script. */
export const FLEET_LAST_REPORT_FILE = "last-report.json";

/** The live commit against the one the editor recorded: `building` = pushed minutes ago, `unknown` = not read. */
const FLEET_COMMIT_STATES = ["match", "mismatch", "building", "unknown"] as const;
type FleetCommitState = (typeof FLEET_COMMIT_STATES)[number];

/** The home page: answered well, answered with an error, or did not answer. */
const FLEET_HOME_STATES = ["ok", "error", "none"] as const;
type FleetHomeState = (typeof FLEET_HOME_STATES)[number];

export interface FleetLastReportSite {
  readonly slug: string;
  /** The address that was read (the domain, else workers.dev). */
  readonly address: string;
  readonly commit: FleetCommitState;
  readonly home: FleetHomeState;
  /** The commit the editor had recorded when the site was read; absent in a report from before it was kept. */
  readonly recordedSha?: string | null;
}

export interface FleetLastReport {
  /** When the sites were read (ISO time). */
  readonly at: string;
  readonly checked: number;
  /** Sites not asked: never published, offline or unreadable. */
  readonly skipped: number;
  readonly sites: readonly FleetLastReportSite[];
}

function isSiteEntry(value: unknown): value is FleetLastReportSite {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.slug === "string" &&
    typeof entry.address === "string" &&
    (FLEET_COMMIT_STATES as readonly unknown[]).includes(entry.commit) &&
    (FLEET_HOME_STATES as readonly unknown[]).includes(entry.home) &&
    (entry.recordedSha === undefined || entry.recordedSha === null || typeof entry.recordedSha === "string")
  );
}

/** Checks the shape of a parsed report; `null` when it is not one (never a half-trusted report). */
function parseFleetLastReport(value: unknown): FleetLastReport | null {
  if (typeof value !== "object" || value === null) return null;
  const report = value as Record<string, unknown>;
  if (typeof report.at !== "string" || Number.isNaN(Date.parse(report.at))) return null;
  if (typeof report.checked !== "number" || typeof report.skipped !== "number") return null;
  if (!Array.isArray(report.sites) || !report.sites.every(isSiteEntry)) return null;
  return { at: report.at, checked: report.checked, skipped: report.skipped, sites: report.sites };
}

/** The report in `<dataDir>/fleet-health/`, or `null` when there is none or it cannot be read. */
export function readFleetLastReport(dataDir: string): FleetLastReport | null {
  const file = join(dataDir, "fleet-health", FLEET_LAST_REPORT_FILE);
  if (!existsSync(file)) return null;
  try {
    return parseFleetLastReport(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}
