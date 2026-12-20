/**
 * One email message as its raw text (RFC 5322 with MIME, plan 39 task 6): the one builder behind both ways an email
 * leaves «Πελάτες» — the `.eml` draft that opens in the Owner's mail program, and the message Restoria sends itself
 * through his mailbox. Our own, small, with no package:
 *
 * - `multipart/mixed` (the attachments) around `multipart/related` (the pictures the HTML shows by `cid:`) around
 *   `multipart/alternative` (plain text, then HTML); a level with nothing in it is left out.
 * - Every body part is base64 (UTF-8 text included), in lines of 76 characters, every line ending in CRLF.
 * - A header with Greek in it is an RFC 2047 encoded word (`=?UTF-8?B?…?=`), never split inside a character; a file
 *   name is RFC 2231 (`filename*=UTF-8''…`) plus an encoded `name` for older mail programs.
 * - A line break in a header value is removed, so no value can start a header of its own.
 *
 * Pure: the date, the message id and the boundaries are parameters, so a test pins the whole message.
 */

interface MailAddress {
  readonly email: string;
  /** Shown before the address («Γιώργος Σ.»), `""` for none. */
  readonly name?: string;
}

export interface MailPart {
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/** A picture the HTML shows with `<img src="cid:<cid>">`. */
export interface InlinePart extends MailPart {
  readonly cid: string;
}

export interface MailMessage {
  readonly from: MailAddress;
  readonly to: MailAddress;
  readonly subject: string;
  readonly text: string;
  readonly html?: string;
  readonly inline?: readonly InlinePart[];
  readonly attachments?: readonly MailPart[];
  /** Extra headers, e.g. `X-Unsent: 1` (a draft the mail program opens for sending). */
  readonly headers?: Readonly<Record<string, string>>;
}

/** What only a test fixes: the clock, the message id and the boundaries. */
export interface MimeOptions {
  readonly date?: Date;
  readonly messageId?: string;
  readonly boundary?: (level: string) => string;
}

const CRLF = "\r\n";
const BASE64_LINE = 76;
/** An encoded word may be 75 characters long; 45 bytes of text are 60 characters of base64, well inside. */
const ENCODED_WORD_BYTES = 45;

function randomHex(bytes: number): string {
  const values = new Uint8Array(bytes);
  crypto.getRandomValues(values);
  return [...values].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function defaultBoundary(level: string): string {
  return `=_restoria_${level}_${randomHex(12)}`;
}

/** A header value on one line: line breaks become spaces (no value may begin a header of its own). */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function isPlainAscii(value: string): boolean {
  return /^[\x20-\x7e]*$/.test(value);
}

function base64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

/** Base64 in lines of 76 characters. */
function base64Lines(bytes: Uint8Array): string {
  const encoded = base64(bytes);
  const lines: string[] = [];
  for (let start = 0; start < encoded.length; start += BASE64_LINE) lines.push(encoded.slice(start, start + BASE64_LINE));
  return lines.join(CRLF);
}

/**
 * `value` as it may stand in a header: as it is when plain ASCII, else RFC 2047 encoded words of at most
 * `ENCODED_WORD_BYTES` bytes each, cut between characters (a Greek letter is two bytes), joined by a folded space.
 */
export function encodeHeaderWord(value: string): string {
  const text = oneLine(value);
  if (isPlainAscii(text)) return text;
  const encoder = new TextEncoder();
  const words: string[] = [];
  let chunk = "";
  for (const character of text) {
    if (encoder.encode(chunk + character).length > ENCODED_WORD_BYTES) {
      words.push(chunk);
      chunk = "";
    }
    chunk += character;
  }
  if (chunk) words.push(chunk);
  return words.map((word) => `=?UTF-8?B?${base64(encoder.encode(word))}?=`).join(`${CRLF} `);
}

/** `Name <email>` with the name encoded when needed; the address alone when there is no name. */
export function formatAddress(address: MailAddress): string {
  const email = oneLine(address.email);
  const name = oneLine(address.name ?? "");
  if (!name) return `<${email}>`;
  const shown = isPlainAscii(name) ? `"${name.replace(/["\\]/g, "\\$&")}"` : encodeHeaderWord(name);
  return `${shown} <${email}>`;
}

/** RFC 2231: `filename*=UTF-8''<percent-encoded>`, and the encoded `name=` older programs read. */
function fileParameters(filename: string): { disposition: string; type: string } {
  const name = oneLine(filename);
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  const plain = isPlainAscii(name) && !/["\\]/.test(name);
  return {
    disposition: plain ? `filename="${name}"` : `filename*=UTF-8''${encoded}`,
    type: plain ? `name="${name}"` : `name="${encodeHeaderWord(name)}"`,
  };
}

/** One leaf part: its headers, a blank line, its base64 body. */
function leafPart(headers: readonly string[], bytes: Uint8Array): string {
  return [...headers, "Content-Transfer-Encoding: base64", "", base64Lines(bytes)].join(CRLF);
}

function textPart(subtype: "plain" | "html", text: string): string {
  return leafPart([`Content-Type: text/${subtype}; charset=UTF-8`], new TextEncoder().encode(text.replace(/\r?\n/g, CRLF)));
}

function filePart(part: MailPart, disposition: "inline" | "attachment", cid?: string): string {
  const parameters = fileParameters(part.filename);
  const headers = [`Content-Type: ${oneLine(part.contentType)}; ${parameters.type}`, `Content-Disposition: ${disposition}; ${parameters.disposition}`];
  if (cid) headers.push(`Content-ID: <${oneLine(cid)}>`);
  return leafPart(headers, part.bytes);
}

/** A multipart body: each part after its boundary line, then the closing boundary. */
function multipart(subtype: string, boundary: string, parts: readonly string[]): string {
  const body = parts.map((part) => `--${boundary}${CRLF}${part}`).join(CRLF);
  return `Content-Type: multipart/${subtype}; boundary="${boundary}"${CRLF}${CRLF}${body}${CRLF}--${boundary}--`;
}

/** The body of `message`, nested only as deep as its parts need. */
function bodyOf(message: MailMessage, boundary: (level: string) => string): string {
  const texts = [textPart("plain", message.text)];
  if (message.html !== undefined) texts.push(textPart("html", message.html));
  let body = texts.length > 1 ? multipart("alternative", boundary("alt"), texts) : texts[0];
  const inline = message.inline ?? [];
  if (inline.length > 0) body = multipart("related", boundary("rel"), [body, ...inline.map((part) => filePart(part, "inline", part.cid))]);
  const attachments = message.attachments ?? [];
  if (attachments.length > 0) body = multipart("mixed", boundary("mix"), [body, ...attachments.map((part) => filePart(part, "attachment"))]);
  return body;
}

/** The whole message as raw text, CRLF line endings, ready to save as `.eml` or to hand to an SMTP transport. */
export function buildMimeMessage(message: MailMessage, options: MimeOptions = {}): string {
  const date = options.date ?? new Date();
  const domain = oneLine(message.from.email).split("@")[1] || "restoria.local";
  const messageId = options.messageId ?? `${randomHex(16)}@${domain}`;
  const headers = [
    `From: ${formatAddress(message.from)}`,
    `To: ${formatAddress(message.to)}`,
    `Subject: ${encodeHeaderWord(message.subject)}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: <${oneLine(messageId)}>`,
    "MIME-Version: 1.0",
    ...Object.entries(message.headers ?? {}).map(([name, value]) => `${name.replace(/[^A-Za-z0-9-]/g, "")}: ${encodeHeaderWord(value)}`),
  ];
  return `${headers.join(CRLF)}${CRLF}${bodyOf(message, options.boundary ?? defaultBoundary)}${CRLF}`;
}
