/**
 * «Αποστολή» of «Πελάτες» (plan 39 task 6): one message, already built by `mime.ts`, sent through the Owner's own
 * mailbox over SMTP with the `nodemailer` package. It is a dependency in `package.json` and the lock, so `npm ci`
 * brings it; it is still loaded only when a message is sent, by a name the bundler never sees (`next.config.ts` also
 * lists it in `serverExternalPackages`): the editor builds, type-checks and runs without it, and «Αποστολή» then
 * says the technician must set it up. Only the few members used are typed here (`MailerModule`). «Δοκιμή σύνδεσης»
 * (`verifyMailConnection`) logs in with `verify()` and sends nothing.
 *
 * The loader is a parameter, so a test hands in a fake transport and nothing is sent.
 */
import { redact } from "../publish/redact";
import {
  connectionProblemOf,
  connectionProblemSentence,
  mailConnectionWorks,
  mailerMissingSentence,
  mailProblemSentence,
  MAILER_PACKAGE,
  type ConnectionProblem,
  type MailProblem,
} from "./mail-send-copy";
import type { MailSettings } from "./mail-settings-rules";

export { MAILER_PACKAGE };

/** The part of nodemailer's transport «Αποστολή» uses: a raw message and its envelope. */
export interface MailTransport {
  sendMail(message: { envelope: { from: string; to: string[] }; raw: string }): Promise<{ messageId?: string }>;
  /** Connects and logs in, sends nothing; rejects with an error whose `code` says why. */
  verify(): Promise<unknown>;
}

interface SmtpOptions {
  readonly host: string;
  readonly port: number;
  /** Port 465 is TLS from the first byte; any other port must switch to TLS (`requireTLS`) before the login. */
  readonly secure: boolean;
  readonly requireTLS: boolean;
  readonly auth: { readonly user: string; readonly pass: string };
  /** Milliseconds; only «Δοκιμή σύνδεσης» sets them (nodemailer's own limits are 2 min, 30 s and 10 min). */
  readonly connectionTimeout?: number;
  readonly greetingTimeout?: number;
  readonly socketTimeout?: number;
}

/** The part of the `nodemailer` module used. */
export interface MailerModule {
  createTransport(options: SmtpOptions): MailTransport;
}

/** The package, or `null` when it is not installed. */
export type MailerLoader = () => Promise<MailerModule | null>;

/** A failure carries its code (stored on the email log) and its sentence (shown now). */
type SendResult =
  | { readonly ok: true; readonly messageId: string | null }
  | { readonly ok: false; readonly problem: MailProblem; readonly message: string };

const TLS_PORT = 465;

/** How long «Δοκιμή σύνδεσης» waits for the server to connect, to greet and between two answers, before it gives up. */
export const CONNECTION_TEST_TIMEOUT_MS = 15_000;

/** The text of a failure with the typed password hidden: `redact()` only knows the stored one. */
function withoutPassword(text: string, password: string): string {
  return password ? text.split(password).join("[redacted]") : text;
}

function failure(problem: MailProblem): SendResult {
  return { ok: false, problem, message: mailProblemSentence(problem) };
}

function isMailerModule(value: unknown): value is MailerModule {
  return typeof value === "object" && value !== null && typeof (value as { createTransport?: unknown }).createTransport === "function";
}

/** `nodemailer` when it is installed, else `null`. The name is a variable, so the build never looks for the package. */
export const loadNodemailer: MailerLoader = async () => {
  const name: string = MAILER_PACKAGE;
  try {
    const loaded: unknown = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ name);
    const mailer = (loaded as { default?: unknown }).default ?? loaded;
    return isMailerModule(mailer) ? mailer : null;
  } catch {
    return null;
  }
};

export function smtpOptions(settings: MailSettings, password: string): SmtpOptions {
  const secure = settings.port === TLS_PORT;
  return { host: settings.host, port: settings.port, secure, requireTLS: !secure, auth: { user: settings.login || settings.user, pass: password } };
}

/**
 * Send `raw` (one recipient, `to`) through the Owner's mailbox. Never throws: a missing package or setting, or a
 * refusal by the server, is the sentence to show (the server's own words only in the editor's window, redacted).
 */
export async function sendRawMail(
  settings: MailSettings | null,
  password: string | null,
  envelope: { from: string; to: string },
  raw: string,
  loader: MailerLoader = loadNodemailer,
): Promise<SendResult> {
  const mailer = await loader();
  if (!mailer) return failure("mailer_missing");
  if (!settings || !password) return failure("settings_missing");
  try {
    const transport = mailer.createTransport(smtpOptions(settings, password));
    const sent = await transport.sendMail({ envelope: { from: envelope.from, to: [envelope.to] }, raw });
    return { ok: true, messageId: typeof sent.messageId === "string" ? sent.messageId : null };
  } catch (err) {
    console.error("[restoria/clients] the email was not sent:", redact(withoutPassword(err instanceof Error ? err.message : String(err), password)));
    return failure("send_failed");
  }
}

export type ConnectionTestResult =
  | { readonly ok: true; readonly message: string }
  | { readonly ok: false; readonly problem: ConnectionProblem; readonly message: string };

function connectionFailure(problem: ConnectionProblem): ConnectionTestResult {
  return { ok: false, problem, message: connectionProblemSentence(problem) };
}

/**
 * «Δοκιμή σύνδεσης»: log in to the Owner's mailbox with `verify()` and send nothing. Never throws; the server's own
 * words stay in the log (redacted, the typed password too), the screen gets a plain sentence; it gives up after 15 s.
 */
export async function verifyMailConnection(
  settings: MailSettings,
  password: string | null,
  loader: MailerLoader = loadNodemailer,
): Promise<ConnectionTestResult> {
  const mailer = await loader();
  if (!mailer) return connectionFailure("mailer_missing");
  if (!password) return connectionFailure("settings_missing");
  try {
    const timeouts = { connectionTimeout: CONNECTION_TEST_TIMEOUT_MS, greetingTimeout: CONNECTION_TEST_TIMEOUT_MS, socketTimeout: CONNECTION_TEST_TIMEOUT_MS };
    await mailer.createTransport({ ...smtpOptions(settings, password), ...timeouts }).verify();
    return { ok: true, message: mailConnectionWorks() };
  } catch (err) {
    console.error("[restoria/clients] the mail connection test failed:", redact(withoutPassword(err instanceof Error ? err.message : String(err), password)));
    return connectionFailure(connectionProblemOf(err));
  }
}
