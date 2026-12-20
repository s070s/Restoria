/**
 * The publishing audit log (plan 35, DESIGN §2 «Audit log», WP1): `data/audit/<slug>.jsonl` (gitignored by
 * `/data/`; `RESTORIA_AUDIT_DIR` overrides the folder), one JSON line per external call — every Cloudflare and
 * GitHub request and every `git`/`gh` command — plus the operator's confirmations. Append-only: a line is never
 * rewritten or removed, and every line goes through `redact()` before it is written. The dashboard's
 * «Αρχείο ενεργειών…» reads it with `readAudit`.
 *
 * Wiring an operation: `cloudflareClient({…, onCall: auditCalls(slug, "publish", "P3")})` and
 * `auditedRunner(slug, "publish", runCommand)`.
 */
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ChangeSummary } from "@/lib/history";
import { renameWithRetry, validateSiteSlug } from "../lib/sites";
import { auditAction, DEFAULT_AUDIT_LINES, type AuditAction } from "./audit-actions";
import { githubAccountRunner } from "./github-account";
import { redact, redactedMessage } from "./redact";
import type { PublishCommand, PublishCommandRunner } from "./run-command";
import type { ExternalCallRecord, PublishOperation } from "./types";

/**
 * What an audit line belongs to: a site operation, a GitHub backup and its restore (WP9), «Κλειδί Brevo…», or
 * «Εκκαθάριση…» of old prospects (plan 56, `prospect-cleanup.ts`, counts only), or a step of an account workflow
 * («Λογαριασμοί και κλειδιά…», `workflow-runner.ts`). `staff` is kept for the lines older
 * logs hold from the /admin staff refresh (plan 51, retired by plan 62).
 */
export type AuditOperation = PublishOperation | "backup" | "attach" | "brevo_key" | "staff" | "clients" | "workflow";

export interface AuditEntry {
  /** ISO time the line was written. */
  readonly at: string;
  readonly operation: AuditOperation;
  /** The plan step, e.g. `"P3"`. */
  readonly step?: string;
  /** `GET /accounts/…/workers/subdomain`, `git push origin main`, or a confirmation. */
  readonly action: string;
  readonly ok: boolean;
  /** HTTP status or exit code. */
  readonly status?: number;
  /** A read answered 404 (`ExternalCallRecord.absent`): shown as «δεν υπάρχει ακόμη», not as a failure. */
  readonly absent?: boolean;
  readonly detail?: string;
  /** A confirmed test publish («Δοκιμαστική δημοσίευση»). */
  readonly test?: boolean;
  /** A publish's pushed commit (UXF-23): the rollback list ties a Worker version to its publish by it. */
  readonly sha?: string;
  /** The GitHub account that pushed it. */
  readonly by?: string;
  /** What the publish changed compared with the copy GitHub held before (`summarizeChange`). */
  readonly changed?: ChangeSummary;
}

/** A line to write: its action made by an `auditAction` builder (UXF-23), so «Αρχείο ενεργειών…» has a sentence for it. */
type AuditInput = Omit<AuditEntry, "at" | "action"> & { readonly at?: string; readonly action: AuditAction };

/** Lines `readAudit` returns at most by default (the newest); the constant lives where the dialog can import it. */
export { DEFAULT_AUDIT_LINES };
/** A log past this size is moved to `<slug>.jsonl.1` (the one older log kept) and a new one begun. */
export const MAX_AUDIT_BYTES = 5 * 1024 * 1024;
/** How much of a log's end `readAudit` reads: far more than `DEFAULT_AUDIT_LINES` lines. */
const AUDIT_TAIL_BYTES = 1024 * 1024;

/** `RESTORIA_AUDIT_DIR`, else `<cwd>/data/audit` — read per call, so a test can point it at a temp folder. */
export function auditRoot(): string {
  return resolve(process.env.RESTORIA_AUDIT_DIR || join(process.cwd(), "data", "audit"));
}

/**
 * The log of calls that belong to no one site («Επαναφορά από GitHub…» lists the organisation before any site exists
 * here): `data/audit/_workspace.jsonl`. A site's folder name never starts with `_`, so it cannot clash.
 */
export const WORKSPACE_LOG = "_workspace";

function auditFile(slug: string): string {
  if (slug !== WORKSPACE_LOG) validateSiteSlug(slug);
  return join(auditRoot(), `${slug}.jsonl`);
}

/** Append one line (redacted) to the site's log; `at` defaults to now. */
export function appendAudit(slug: string, input: AuditInput): void {
  const file = auditFile(slug);
  const entry: AuditEntry = { ...input, at: input.at ?? new Date().toISOString() };
  mkdirSync(auditRoot(), { recursive: true });
  rotateIfLarge(file);
  appendFileSync(file, `${JSON.stringify(redact(entry))}\n`, { encoding: "utf8", flag: "a" });
}

/** A log past `MAX_AUDIT_BYTES` becomes `<file>.1` (replacing the older one), so the folder never grows without end. */
function rotateIfLarge(file: string): void {
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  if (size > MAX_AUDIT_BYTES) renameWithRetry(file, `${file}.1`);
}

/** The whole lines in the last `AUDIT_TAIL_BYTES` of `file` (none when it is missing). */
function tailLines(file: string): string[] {
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  if (size === 0) return [];
  const length = Math.min(size, AUDIT_TAIL_BYTES);
  const buffer = Buffer.alloc(length);
  const handle = openSync(file, "r");
  try {
    readSync(handle, buffer, 0, length, size - length);
  } finally {
    closeSync(handle);
  }
  const lines = buffer.toString("utf8").split("\n");
  // Read from the middle of the file: its first line is cut, so it is dropped.
  if (length < size) lines.shift();
  return lines.filter((line) => line.trim() !== "");
}

/**
 * `appendAudit` for a line about something that already happened (a command ran, a call was answered): a log that
 * cannot be written (a full disk, a locked file) must never turn that result into a failure, so it is only
 * reported on the server's console.
 */
export function appendAuditSafely(slug: string, input: AuditInput): void {
  try {
    appendAudit(slug, input);
  } catch (err) {
    console.error(`[audit] a line for ${slug} was not written: ${redactedMessage(err)}`);
  }
}

/** The newest `limit` lines of the site's log, oldest first; a line that is not JSON is skipped; none for `limit` 0. */
export function readAudit(slug: string, limit: number = DEFAULT_AUDIT_LINES): AuditEntry[] {
  const file = auditFile(slug);
  // slice(-0) would be the whole log, so a limit of 0 (or less, or not a number) asks for nothing.
  if (Number.isNaN(limit) || limit <= 0) return [];
  if (!existsSync(file)) return [];
  let lines = tailLines(file);
  // Just rotated: the older log's end comes first.
  if (lines.length < limit) lines = [...tailLines(`${file}.1`), ...lines];
  const entries: AuditEntry[] = [];
  for (const line of lines.slice(-limit)) {
    try {
      entries.push(JSON.parse(line) as AuditEntry);
    } catch {
      // a torn line (the process stopped mid-write): skipped, never repaired
    }
  }
  return entries;
}

/** A log file's text; `null` when it cannot be read (held open while the log rotates, gone since it was found). */
function readTextOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch (err) {
    // The rows' summary is a courtesy: a file that cannot be read must not fail the list that asks for it.
    console.error("[restoria/audit] a log file could not be read:", redactedMessage(err));
    return null;
  }
}

/**
 * Every line of the site's whole log, the older `.1` first, that holds `marker`: for the few lines a dialog needs from
 * far back (the rollback list's publish lines, UXF-23), which `readAudit`'s tail may no longer reach. Only the lines
 * holding `marker` are parsed.
 */
export function readAuditLinesWith(slug: string, marker: string): AuditEntry[] {
  const file = auditFile(slug);
  const entries: AuditEntry[] = [];
  for (const path of [`${file}.1`, file]) {
    if (!existsSync(path)) continue;
    const text = readTextOrNull(path);
    if (text === null) continue;
    for (const line of text.split("\n")) {
      if (!line.includes(marker)) continue;
      try {
        entries.push(JSON.parse(line) as AuditEntry);
      } catch {
        // a torn line: skipped, as `readAudit` does
      }
    }
  }
  return entries;
}

/** An `onCall` hook for the HTTP clients that writes each call to the site's log. */
export function auditCalls(slug: string, operation: AuditOperation, step?: string): (record: ExternalCallRecord) => void {
  return (record) =>
    appendAuditSafely(slug, {
      operation,
      ...(step ? { step } : {}),
      action: auditAction.call(record.provider, record.method, record.path),
      ok: record.ok,
      status: record.status,
      ...(record.absent ? { absent: true } : {}),
      detail: `${record.durationMs} ms`,
    });
}

/**
 * `run`, writing each command (program, arguments and exit code — never stdin or the environment) to the site's log.
 * A command that talks to GitHub runs as the settings' account (`githubAccountRunner`). `step` may be an object whose
 * `step` changes between commands (provisioning), so one runner, and one token read, serves the whole operation.
 */
export function auditedRunner(slug: string, operation: AuditOperation, run: PublishCommandRunner, step?: string | { readonly step: string }): PublishCommandRunner {
  const asSettingsAccount = githubAccountRunner(run);
  return async (command: PublishCommand) => {
    const result = await asSettingsAccount(command);
    const stepNow = typeof step === "string" ? step : step?.step;
    appendAuditSafely(slug, {
      operation,
      ...(stepNow ? { step: stepNow } : {}),
      action: auditAction.command(command.command, command.args),
      ok: result.exitCode === 0,
      status: result.exitCode,
      detail: result.timedOut ? `${command.purpose} (timed out)` : command.purpose,
    });
    return result;
  };
}
