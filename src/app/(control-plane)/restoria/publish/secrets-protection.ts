/**
 * The secrets file's protection at rest (plan 45, audit finding B-04). On Windows the file is encrypted with DPAPI
 * for the current Windows user: only that user, on that computer, can read it back — a copy of the file to another
 * PC (or a stolen disk read elsewhere) is unreadable, and the keys must be typed again there.
 *
 * - No new dependency: Windows' own PowerShell 5.1 calls `ProtectedData.Protect/Unprotect` (CurrentUser scope).
 *   The data travels on stdin as base64, never in an argument, and PowerShell's output is never logged.
 * - The encrypted file is `ENCRYPTED_MARKER`, a line break, and the base64 of the encrypted bytes.
 * - A plain JSON file (written before this change, or on Linux/macOS) still reads; the next write on Windows stores
 *   it encrypted. No backup of the plain file is kept (the writer never kept backups).
 * - Elsewhere (CI on Linux) the file stays plain JSON, protected by its 0600 mode.
 * - Under a test run the writer stays plain, so the many tests that save settings need no PowerShell;
 *   `setSecretsEncryptionForTests(true)` turns it on for the test that checks the encryption itself.
 * - PowerShell never runs synchronously: a blocking call here froze the whole editor server (every request waited
 *   behind it) when antivirus held the process start (RS-FIX-DRAFT-LOAD-HANG). It runs through `runCommand`
 *   (async, with a timeout that ends the whole process tree), and a decrypt that worked is kept for the life of
 *   the process, so the file is decrypted once. A decrypt that failed or timed out is never kept: the next read tries again.
 */
import { join } from "node:path";
import { currentRoute, timed } from "@/lib/slow-log";
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import { publishError } from "./errors";
import { EXIT_NOT_STARTED, runCommand, type PublishCommandRunner } from "./run-command";

/** The first line of an encrypted secrets file; a plain file starts with `{`. */
export const ENCRYPTED_MARKER = "restoria-dpapi-v1";
/** Mixed into the encryption, so the blob is only good for this purpose (DPAPI "optional entropy"). */
const ENTROPY_TEXT = "restoria-secrets-v1";
/** PowerShell starts in about half a second; this is generous for a slow, busy PC. */
const POWERSHELL_TIMEOUT_MS = 15_000;
const ENCRYPT_FAILED =
  "Οι ρυθμίσεις δεν αποθηκεύτηκαν: η κρυπτογράφηση του αρχείου ρυθμίσεων απέτυχε. Κλείστε και ξεκινήστε ξανά τον επεξεργαστή και δοκιμάστε πάλι.";

type DpapiMethod = "Protect" | "Unprotect";

/** `null` = the default (encrypt on Windows unless under test); set only by tests. */
let encryptionOverride: boolean | null = null;
let commandRunner: PublishCommandRunner = runCommand;

/**
 * The last encrypted text and its plain text, so the same file needs PowerShell once per process; and the decrypts
 * running now (a second reader waits for the first instead of starting another PowerShell). It lives on `globalThis`
 * because Next.js may load this module once per route, and each copy would otherwise decrypt again.
 */
interface DecryptCache {
  last: { readonly encrypted: string; readonly plain: string } | null;
  running: Map<string, Promise<string | null>>;
}
const CACHE_KEY = Symbol.for("restoria.dpapiCache");

function decryptCache(): DecryptCache {
  const holder = globalThis as typeof globalThis & { [CACHE_KEY]?: DecryptCache };
  holder[CACHE_KEY] ??= { last: null, running: new Map() };
  return holder[CACHE_KEY];
}

export function isUnderTest(): boolean {
  return process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT !== undefined;
}

/** Test seam: `true` encrypts under the test run too (the default is plain text there), `null` returns to the default. */
export function setSecretsEncryptionForTests(enabled: boolean | null): void {
  encryptionOverride = enabled;
  const cache = decryptCache();
  cache.last = null;
  cache.running.clear();
}

/** Test seam: run PowerShell through `runner` (a double that spawns nothing), so no test starts PowerShell; `null` returns to the real one. */
export function setDpapiRunnerForTests(runner: PublishCommandRunner | null): void {
  commandRunner = runner ?? runCommand;
}

function isWindows(): boolean {
  return process.platform === "win32";
}

function encryptionWanted(): boolean {
  if (!isWindows()) return false;
  return encryptionOverride ?? !isUnderTest();
}

/** Windows' own PowerShell 5.1 by full path, so no other `powershell.exe` on the PATH can stand in for it. */
function windowsPowerShellPath(): string {
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  return join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

/** The PowerShell script for `method`: base64 in on stdin, base64 out on stdout. It holds no data of its own. */
function dpapiScript(method: DpapiMethod): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "Add-Type -AssemblyName System.Security",
    "$inputBytes = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())",
    `$entropy = [Text.Encoding]::UTF8.GetBytes('${ENTROPY_TEXT}')`,
    "$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser",
    `$outputBytes = [Security.Cryptography.ProtectedData]::${method}($inputBytes, $entropy, $scope)`,
    "[Console]::Out.Write([Convert]::ToBase64String($outputBytes))",
  ].join("; ");
}

/**
 * What one PowerShell run came to: the output's base64, or `null`. `busy` tells «could not run just now» (it timed
 * out, or Windows did not start it, as an antivirus holding the start does) from «ran and could not decrypt».
 */
interface DpapiOutcome {
  readonly output: string | null;
  readonly busy: boolean;
}

/** `details.reason` of the `busy` refusal a decrypt that could not run (timed out or never started) throws (`isDecryptBusy`). */
const DECRYPT_TIMEOUT_REASON = "dpapi_timeout";

/** Whether `err` is the refusal «the settings could not be read just now, try again» (a decrypt timed out or never started). */
export function isDecryptBusy(err: unknown): boolean {
  return err instanceof SiteError && err.code === "busy" && err.details.reason === DECRYPT_TIMEOUT_REASON;
}

/**
 * Runs DPAPI `method` on `base64Input`. The data goes in on stdin (`stdinSecret`), never in an argument; the failure's
 * reason is not kept, except whether it could not run at all (`busy`).
 */
async function runDpapi(method: DpapiMethod, base64Input: string): Promise<DpapiOutcome> {
  const encodedScript = Buffer.from(dpapiScript(method), "utf16le").toString("base64");
  const args = ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encodedScript];
  const result = await timed(currentRoute(), "dpapi", () =>
    commandRunner({
      command: windowsPowerShellPath(),
      args,
      purpose: `DPAPI ${method} of the secrets file`,
      stdinSecret: base64Input,
      timeoutMs: POWERSHELL_TIMEOUT_MS,
    }),
  );
  const output = result.stdout.trim();
  const busy = result.timedOut || result.exitCode === EXIT_NOT_STARTED;
  if (busy || result.exitCode !== 0 || !output) return { output: null, busy };
  return { output, busy: false };
}

/** The text to write into the secrets file for `plainText`: encrypted on Windows, else `plainText` itself. */
export async function protectSecretsText(plainText: string): Promise<string> {
  if (!encryptionWanted()) return plainText;
  const { output: encrypted } = await runDpapi("Protect", Buffer.from(plainText, "utf8").toString("base64"));
  if (encrypted === null) throw publishError("not_configured", {}, ENCRYPT_FAILED);
  const fileText = `${ENCRYPTED_MARKER}\n${encrypted}\n`;
  decryptCache().last = { encrypted: fileText, plain: plainText };
  return fileText;
}

/**
 * The plain text of the secrets file's `fileText`: a plain file as it is; an encrypted one decrypted; `null` when it
 * cannot be decrypted here (another Windows user or PC, or not Windows at all). A decrypt that timed out or never started is neither:
 * it throws `busy` (`isDecryptBusy`), so «cannot be read now» is never taken for «cannot ever be read» (and the
 * file is never rewritten without what it holds).
 */
export async function unprotectSecretsText(fileText: string): Promise<string | null> {
  if (!fileText.startsWith(ENCRYPTED_MARKER)) return fileText;
  const cache = decryptCache();
  if (cache.last?.encrypted === fileText) return cache.last.plain;
  if (!isWindows()) return null;
  const sameFileRunning = cache.running.get(fileText);
  if (sameFileRunning) return sameFileRunning;
  const decrypting = decryptFile(fileText, cache);
  cache.running.set(fileText, decrypting);
  try {
    return await decrypting;
  } finally {
    cache.running.delete(fileText);
  }
}

/** One decrypt of `fileText`; only a success is remembered (a failure, a timeout included, is tried again next time). */
async function decryptFile(fileText: string, cache: DecryptCache): Promise<string | null> {
  const base64 = fileText.slice(ENCRYPTED_MARKER.length).trim();
  const { output: decrypted, busy } = await runDpapi("Unprotect", base64);
  if (busy) {
    throw publishError(
      "busy",
      { reason: DECRYPT_TIMEOUT_REASON },
      ui("Οι ρυθμίσεις δημοσίευσης δεν διαβάστηκαν αυτή τη στιγμή: τα Windows άργησαν να απαντήσουν. Δοκιμάστε ξανά σε λίγο."),
    );
  }
  if (decrypted === null) return null;
  const plainText = Buffer.from(decrypted, "base64").toString("utf8");
  cache.last = { encrypted: fileText, plain: plainText };
  return plainText;
}
