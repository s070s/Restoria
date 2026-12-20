import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/*
 * Where each manual lives, named once. The code, the tests and the scripts read the docs through this table,
 * so moving a manual changes one value here. A manual is one file or a folder of .md files; the readers below
 * do not care which. Uses node:fs: components never import this module (only tests, scripts and the control plane do).
 */
export const MANUALS = {
  developerGuide: "docs/developer/DEVELOPER-GUIDE",
  developerManual: "docs/developer/DEVELOPER-MANUAL",
  takeover: "docs/developer/TAKEOVER",
  contentSchema: "docs/developer/CONTENT-SCHEMA",
  sectionProps: "docs/developer/SECTION-PROPS.md",
  accessModel: "docs/developer/ACCESS-MODEL",
  runbook: "docs/developer/RUNBOOK",
  auditExceptions: "docs/developer/audit-exceptions.md",
  editorGuide: "docs/owner/EDITOR-GUIDE",
  greekGuide: "docs/owner/ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ",
  doctorGuide: "docs/doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md",
  playbook: "docs/owner/CLIENT-DELIVERY-PLAYBOOK",
  motionAudit: "docs/owner/MOTION-AUDIT",
  editorQuickstart: "docs/owner/EDITOR-QUICKSTART",
  clientStartToEnd: "docs/owner/CLIENT-START-TO-END",
  humanSteps: "docs/owner/HUMAN-AND-HANDOVER-STEPS",
  ownerAccounts: "docs/owner/OWNER-ACCOUNTS",
  ownerPcBackup: "docs/owner/OWNER-PC-BACKUP.md",
  warmStandby: "docs/owner/WARM-STANDBY.md",
} as const;

export type ManualId = keyof typeof MANUALS;

/** The manuals written in Greek (the rest are English). */
export const GREEK_MANUALS: readonly ManualId[] = ["greekGuide", "doctorGuide"];

const DOCTOR_FOLDER = "docs/doctor/";

/** One folder's .md files: its README.md first, then the rest by plain string order of the name. */
function folderDocFiles(root: string, folder: string): string[] {
  const entries = readdirSync(join(root, folder), { withFileTypes: true });
  const readme = entries.filter((entry) => entry.isFile() && entry.name === "README.md");
  const rest = entries.filter((entry) => entry.name !== "README.md").sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const found = readme.map((entry) => `${folder}/${entry.name}`);
  for (const entry of rest) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) found.push(...folderDocFiles(root, path));
    else if (entry.name.endsWith(".md")) found.push(path);
  }
  return found;
}

/** Repo-relative forward-slash paths of a manual: the file itself, or every .md below a folder. */
export function docFilesAt(root: string, relPath: string): string[] {
  if (statSync(join(root, relPath)).isFile()) return [relPath];
  return folderDocFiles(root, relPath.replace(/\/+$/, ""));
}

/**
 * Test seam: the doc tests read manuals through `src/lib/test-fixtures/docs-check.ts` and `docs-map.test.ts`.
 * The text of a file or folder manual, line endings normalised (the docs are CRLF in the working tree).
 */
export function readDocsAt(root: string, relPath: string): string {
  return docFilesAt(root, relPath)
    .map((path) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n"))
    .join("\n");
}

/**
 * Test seam: `docs-sweep.test.ts` and `docs-map.test.ts` sort docs into Greek and English with it.
 * True for a path inside a Greek manual (or the Doctor's folder).
 */
export function isGreekDoc(path: string): boolean {
  if (path.startsWith(DOCTOR_FOLDER)) return true;
  return GREEK_MANUALS.some((id) => path === MANUALS[id] || path.startsWith(`${MANUALS[id]}/`));
}
