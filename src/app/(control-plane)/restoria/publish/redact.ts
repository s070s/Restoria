/**
 * The one redaction of the publishing pipeline (plan 35, DESIGN §2 «one `redact()`»). Everything that leaves a
 * publishing module for a person or a file — an error's details, an audit line, a plan's step text, a log line —
 * goes through `redact()` first. It hides:
 *
 * - every secret registered in this process (`registerSecret`): the control-plane Cloudflare token when
 *   `secrets.ts` reads it, the `gh auth token` when it is read, a deploy token Cloudflare just created
 *   (`http.ts`), a value piped to a command's stdin (`run-command.ts`);
 * - anything shaped like a credential even if nobody registered it: `Bearer …`, GitHub tokens, Brevo keys, private keys,
 *   `user:password@` in a URL, and the value of any object key named like a secret (`…token`, `…secret`,
 *   `password`, `authorization`, `privateKey`; an `…Id` such as `deployTokenId` is an id and stays).
 *
 * Re-exported by `http.ts`; a module of its own so `secrets.ts`, `run-command.ts` and `audit.ts` need not load
 * the HTTP clients.
 */

/** What a hidden value is replaced with. */
export const REDACTED = "***";

/** Shorter values are never registered: they would hide ordinary words and ids. */
const MIN_SECRET_LENGTH = 8;

const registeredSecrets = new Set<string>();

/** Credential shapes hidden even when unregistered (the GitHub ones per GitHub's documented token prefixes). */
const SECRET_PATTERNS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  // A Brevo API key («Κλειδί Brevo…», plan 39), by Brevo's documented prefix.
  /\bxkeysib-[A-Za-z0-9-]{8,}/g,
];

/** Keys whose string value is a secret by name. */
const SECRET_KEY = /(token|secret|password|authorization|private_?key)$/i;

/** Remember `value` as a secret for every later `redact()` of this process. Empty or short values are ignored. */
export function registerSecret(value: string | null | undefined): void {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length < MIN_SECRET_LENGTH) return;
  registeredSecrets.add(trimmed);
}

function redactText(text: string): string {
  let out = text;
  // Longest first, so a secret that contains another is hidden whole.
  const secrets = [...registeredSecrets].sort((a, b) => b.length - a.length);
  for (const secret of secrets) out = out.split(secret).join(REDACTED);
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, REDACTED);
  out = out.replace(/\bBearer\s+[^\s"',;]+/gi, `Bearer ${REDACTED}`);
  out = out.replace(/([?&](?:access_)?token=)[^&\s"']+/gi, `$1${REDACTED}`);
  out = out.replace(/(\bhttps?:\/\/)[^/\s:@]+:[^/\s@]+@/gi, `$1${REDACTED}@`);
  return out;
}

/**
 * `value` with every secret hidden: a string as text, an array or a plain object deep (a copy; the input is not
 * changed), anything else as it is. The one redaction every publishing module uses.
 */
export function redact(value: string): string;
export function redact<T>(value: T): T;
export function redact(value: unknown): unknown {
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value === null || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = typeof item === "string" && SECRET_KEY.test(key) ? REDACTED : redact(item);
  }
  return out;
}

/** What a log line says about a caught error: its message (or the value as text), with every secret hidden. */
export function redactedMessage(err: unknown): string {
  return redactText(err instanceof Error ? err.message : String(err));
}

/** Whether `value` (as JSON) holds anything `redact()` would hide: what must never be written to `site.json`. */
export function containsSecret(value: unknown): boolean {
  const json = JSON.stringify(value) ?? "";
  return JSON.stringify(redact(value)) !== json || redactText(json) !== json;
}
