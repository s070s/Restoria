import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildNoteOf } from "./handover-build-note";
import { FLEET_LAST_REPORT_FILE, readFleetLastReport, type FleetLastReport, type FleetLastReportSite } from "./fleet-last-report";
import { handoverSteps, type HandoverFacts } from "./handover";

/**
 * RS-ONBOARD-02: the guide's failed-build note reads the last fleet-health report (RS-SCALE-04) for the site. Every
 * report here is a fake one built from the shared type; nothing is read from the network.
 */

const NOW = new Date("2026-11-19T12:00:00.000Z");
const HOUR_MS = 60 * 60 * 1000;

function siteEntry(overrides: Partial<FleetLastReportSite> = {}): FleetLastReportSite {
  return { slug: "dr-a", address: "https://dr-a.example.gr", commit: "match", home: "ok", ...overrides };
}

function reportOf(sites: FleetLastReportSite[], hoursAgo = 2): FleetLastReport {
  return { at: new Date(NOW.getTime() - hoursAgo * HOUR_MS).toISOString(), checked: sites.length, skipped: 0, sites };
}

test("AC-001: a matching report gives the pass note, with the time it was read and its age", () => {
  const note = buildNoteOf(reportOf([siteEntry()]), "dr-a", NOW);
  assert.equal(note.state, "pass");
  assert.match(note.text, /2026-11-19 10:00/);
  assert.match(note.text, /2 ω\./);
});

test("AC-001: a commit that is not the published one gives the failed-build note", () => {
  const note = buildNoteOf(reportOf([siteEntry({ commit: "mismatch" })]), "dr-a", NOW);
  assert.equal(note.state, "failed");
  assert.match(note.text, /Κατάσταση δημοσίευσης/);
});

test("AC-001: a home page or build-info that did not answer well gives the failed-build note", () => {
  assert.equal(buildNoteOf(reportOf([siteEntry({ home: "error" })]), "dr-a", NOW).state, "failed");
  assert.equal(buildNoteOf(reportOf([siteEntry({ home: "none", commit: "unknown" })]), "dr-a", NOW).state, "failed");
});

test("M1: a commit that was not compared (unknown) is never a pass, and the note says nothing was compared", () => {
  const note = buildNoteOf(reportOf([siteEntry({ commit: "unknown" })]), "dr-a", NOW);
  assert.notEqual(note.state, "pass");
  assert.equal(note.state, "none");
  assert.match(note.text, /δεν συγκρίθηκε/);
});

test("UXF-42 review: the notes compare what the site shows with the publish, never «δημοσιευμένη» against «δημοσιεύτηκε»", () => {
  for (const commit of ["match", "mismatch", "unknown"] as const) {
    const text = buildNoteOf(reportOf([siteEntry({ commit })]), "dr-a", NOW).text;
    assert.match(text, /ο ιστότοπος δείχνει|δείχνει ο ιστότοπος/, commit);
    assert.doesNotMatch(text, /δημοσιευμέν/, commit);
  }
});

test("H1: a matching report older than the last publish is not a pass; a newer one is", () => {
  const publishedAt = new Date(NOW.getTime() - HOUR_MS).toISOString();
  const older = buildNoteOf(reportOf([siteEntry()], 2), "dr-a", NOW, publishedAt);
  assert.equal(older.state, "old");
  const newer = buildNoteOf(reportOf([siteEntry()], 0.5), "dr-a", NOW, publishedAt);
  assert.equal(newer.state, "pass");
  assert.equal(buildNoteOf(reportOf([siteEntry({ commit: "mismatch" })], 2), "dr-a", NOW, publishedAt).state, "failed", "a failure stays a failure");
  assert.equal(buildNoteOf(reportOf([siteEntry()], 2), "dr-a", NOW, null).state, "pass", "no recorded publish time: the report is not older than it");
});

test("a report that compared against another recorded commit (an import or an attach since) is not a pass", () => {
  const compared = siteEntry({ recordedSha: "a".repeat(40) });
  assert.equal(buildNoteOf(reportOf([compared], 2), "dr-a", NOW, null, "b".repeat(40)).state, "old");
  assert.equal(buildNoteOf(reportOf([compared], 2), "dr-a", NOW, null, "a".repeat(40)).state, "pass", "the same commit: still a pass");
  assert.equal(buildNoteOf(reportOf([siteEntry()], 2), "dr-a", NOW, null, "b".repeat(40)).state, "pass", "an older report without the commit: the time check alone");
  assert.equal(buildNoteOf(reportOf([{ ...compared, commit: "mismatch" }], 2), "dr-a", NOW, null, "b".repeat(40)).state, "failed", "a failure stays a failure");
});

test("AC-001: a failed site stays failed in an old report, and the age is shown", () => {
  const note = buildNoteOf(reportOf([siteEntry({ commit: "mismatch" })], 100), "dr-a", NOW);
  assert.equal(note.state, "failed");
  assert.match(note.text, /4 ημ\./);
});

test("AC-001: a missing report says there is none and is not shown as passed", () => {
  const note = buildNoteOf(null, "dr-a", NOW);
  assert.equal(note.state, "none");
  assert.match(note.text, /αναφορά ελέγχου όλων των ιστότοπων/);
  assert.doesNotMatch(note.text, /2026/);
});

test("UXF2-B8-C B8-28: no note says «στόλου» (the Owner has no fleet)", () => {
  const notes = [
    buildNoteOf(null, "dr-a", NOW),
    buildNoteOf(reportOf([siteEntry({ slug: "dr-other" })]), "dr-a", NOW),
    buildNoteOf(reportOf([siteEntry()], 72), "dr-a", NOW),
    buildNoteOf(reportOf([siteEntry({ commit: "mismatch" })]), "dr-a", NOW),
    buildNoteOf(reportOf([siteEntry({ commit: "building" })]), "dr-a", NOW),
    buildNoteOf(reportOf([siteEntry()]), "dr-a", NOW),
  ];
  for (const note of notes) assert.doesNotMatch(note.text, /στόλου/, note.state);
});

test("a report that does not list the site is not a pass either", () => {
  const note = buildNoteOf(reportOf([siteEntry({ slug: "dr-other" })]), "dr-a", NOW);
  assert.equal(note.state, "none");
  assert.match(note.text, /2026-11-19 10:00/);
});

test("a matching report that is old is not shown as passed", () => {
  const note = buildNoteOf(reportOf([siteEntry()], 72), "dr-a", NOW);
  assert.equal(note.state, "old");
  assert.match(note.text, /3 ημ\./);
});

test("a site still building is not shown as passed or failed", () => {
  assert.equal(buildNoteOf(reportOf([siteEntry({ commit: "building" })]), "dr-a", NOW).state, "building");
});

test("the age is written in minutes, hours or days", () => {
  assert.match(buildNoteOf(reportOf([siteEntry()], 0.25), "dr-a", NOW).text, /15 λ\./);
  assert.match(buildNoteOf(reportOf([siteEntry()], 5), "dr-a", NOW).text, /5 ω\./);
});

test("readFleetLastReport: a missing, unreadable or wrongly shaped file is no report", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "restoria-last-report-"));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  assert.equal(readFleetLastReport(dataDir), null, "no folder");
  mkdirSync(join(dataDir, "fleet-health"));
  const file = join(dataDir, "fleet-health", FLEET_LAST_REPORT_FILE);
  writeFileSync(file, "{not json");
  assert.equal(readFleetLastReport(dataDir), null, "broken json");
  writeFileSync(file, JSON.stringify({ at: "yesterday", checked: 1, skipped: 0, sites: [] }));
  assert.equal(readFleetLastReport(dataDir), null, "no real time");
  writeFileSync(file, JSON.stringify({ at: NOW.toISOString(), checked: 1, skipped: 0, sites: [{ slug: "dr-a", commit: "great" }] }));
  assert.equal(readFleetLastReport(dataDir), null, "unknown state");
});

test("readFleetLastReport: a written report is read back", (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "restoria-last-report-"));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  mkdirSync(join(dataDir, "fleet-health"));
  const report = reportOf([siteEntry(), siteEntry({ slug: "dr-b", commit: "mismatch" })]);
  writeFileSync(join(dataDir, "fleet-health", FLEET_LAST_REPORT_FILE), JSON.stringify(report));
  assert.deepEqual(readFleetLastReport(dataDir), report);
});

const FACTS: HandoverFacts = {
  provisioned: true,
  accountId: "acc",
  url: "https://dr-a.example.gr",
  test: false,
  attachedDomain: null,
  plannedDomain: null,
  fromPreset: false,
  unfilled: [],
  noindex: true,
  legalDetails: true,
};

const onlineStepOf = (facts: HandoverFacts) => handoverSteps(facts, "online", null, null, NOW).find((step) => step.id === "online")!;

test("the guide's «Έλεγχος online» step carries the note, and a note never ticks the step by itself", () => {
  const withReport = onlineStepOf({ ...FACTS, fleetReport: { slug: "dr-a", report: reportOf([siteEntry()]), publishedAt: null } });
  assert.match(withReport.detail, /2026-11-19 10:00/);
  const failedBadge = handoverSteps({ ...FACTS, fleetReport: { slug: "dr-a", report: reportOf([siteEntry()]), publishedAt: null } }, "failed", null, null, NOW).find((step) => step.id === "online")!;
  assert.equal(failedBadge.state, "needs_you", "a matching report does not hide a failed build");
  const noReport = onlineStepOf({ ...FACTS, fleetReport: { slug: "dr-a", report: null, publishedAt: null } });
  assert.match(noReport.detail, /αναφορά ελέγχου όλων των ιστότοπων/);
  assert.equal(onlineStepOf(FACTS).detail.includes("ελέγχου όλων των ιστότοπων"), false, "a caller that did not read the report adds no note");
});

test("AC-002: the guide no longer asks for a per-client uptime check", () => {
  const text = handoverSteps({ ...FACTS, fleetReport: { slug: "dr-a", report: null, publishedAt: null } }, "online", null, null, NOW)
    .map((step) => `${step.title} ${step.detail}`)
    .join("\n");
  assert.doesNotMatch(text, /uptime|διαθεσιμότητας ανά πελάτη/i);
});
