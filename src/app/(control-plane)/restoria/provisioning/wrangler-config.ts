/**
 * The per-site `wrangler.jsonc` patch of «Πρώτη δημοσίευση…» and «Αναβάθμιση μηχανής…».
 *
 * The seeded client repo's `wrangler.jsonc` starts as a byte-for-byte copy of this engine's own reference file
 * (`repo-seed.ts`'s `git read-tree` brings it over untouched, like every other tracked file). A new site replaces
 * exactly one value in that copy — `name` — never anything else in the file: `ratelimits`, `assets`, `main` and
 * `send_email`'s binding name all stay exactly as the engine committed them. Two optional exceptions:
 * - `send_email[0].destination_address` (plan 23 §5's "Verified destination address" row): the client's verified
 *   destination address, the same one Email Routing forwards to, set only when `sendEmailDestinationAddress` is
 *   supplied (the reference placeholder stays otherwise); `vars.FORM_EMAIL_TO` (the inbox the Worker mails `to`,
 *   Cloudflare refuses any other) is written with it and always equals it, when the file has that variable;
 * - `"workers_dev": false` and `"preview_urls": false` (plan 62, item 17), when `workersDevOff` is set.
 *
 * The retired `/admin` editor's settings (its drafts namespace and its Access and App vars) went with it (plan 62
 * Phase 2): the engine's file has none, and an engine upgrade names a site's old ones as retired
 * (`publish/retired-settings.ts`).
 *
 * `patchWranglerConfig` does the patch textually, preserving every comment — there is no JSONC parser in this
 * repo's dependencies to round-trip the file losslessly otherwise (`jsonc-parser` ships only as wrangler's own
 * transitive dependency, not a declared one — depending on it un-declared would be fragile), so this module uses
 * narrow, uniquely-anchored regexes instead, each one verified against this engine's own real `wrangler.jsonc` in
 * `wrangler-config.test.ts`.
 */
import { PLAIN_ADDRESS_PATTERN } from "@/lib/form-recipient";
import { assertValidClientSlug } from "./slug";

interface WranglerPatchParams {
  readonly slug: string;
  /**
   * OPTIONAL — plan 23 §5's "Verified destination address" row: the value for
   * `send_email[0].destination_address`, the address the form Worker's `FORM_EMAIL` binding may send to (the singular
   * form is what unlocks the 25 MiB attachment cap, plan 23 §7). It is the client's verified address —
   * `intake.contact.email`, the same one Email Routing forwards to — and is passed only for a real domain. **Set
   * only when supplied:** left `undefined`, the reference placeholder stays exactly as committed.
   */
  readonly sendEmailDestinationAddress?: string;
  /**
   * OPTIONAL — plan 62 (item 17): the site answers at its own domain only, so `"workers_dev": false` and
   * `"preview_urls": false` are written (every deploy would otherwise switch the workers.dev address back on).
   * Left `undefined` or `false`, the source's own values (or their absence) stay exactly as they are.
   */
  readonly workersDevOff?: boolean;
}

/** The two settings that keep a deploy from switching the workers.dev and preview addresses back on. */
const WORKERS_DEV_SETTINGS: ReadonlyArray<readonly [key: string, pattern: RegExp]> = [
  ["workers_dev", /("workers_dev"\s*:\s*)(true|false)/],
  ["preview_urls", /("preview_urls"\s*:\s*)(true|false)/],
];
/** The `compatibility_date` line: the missing settings go right under it, with its indentation and line ending. */
const COMPATIBILITY_DATE_LINE = /^([ \t]*)"compatibility_date"\s*:\s*"[^"]*"\s*,[^\r\n]*(\r?\n)/m;
/** The comment line `withWorkersDevOff` adds above the two settings. */
const WORKERS_DEV_COMMENT = "// The site answers at its own domain only (plan 62): no workers.dev or preview address.";

/** Whether a `wrangler.jsonc` text keeps both the workers.dev and the preview addresses off. */
export function hasWorkersDevOff(jsonc: string | null): boolean {
  if (jsonc === null) return false;
  return WORKERS_DEV_SETTINGS.every(([key]) => new RegExp(`"${key}"\\s*:\\s*false`).test(jsonc));
}

/**
 * `"workers_dev": false` and `"preview_urls": false` in a `wrangler.jsonc` text: an existing value is set to false
 * where it stands, a missing one is added under `compatibility_date` (with one comment line); everything else stays.
 */
export function withWorkersDevOff(sourceJsonc: string): string {
  let patched = sourceJsonc;
  const missing: string[] = [];
  for (const [key, pattern] of WORKERS_DEV_SETTINGS) {
    if (pattern.test(patched)) patched = patched.replace(pattern, "$1false");
    else missing.push(key);
  }
  if (missing.length === 0) return patched;
  const anchor = COMPATIBILITY_DATE_LINE.exec(patched);
  if (!anchor) throw new Error("patchWranglerConfig: could not find compatibility_date in the source wrangler.jsonc to add workers_dev after it");
  const [line, indent, lineEnd] = anchor;
  const added = [WORKERS_DEV_COMMENT, ...missing.map((key) => `"${key}": false,`)].map((text) => `${indent}${text}${lineEnd}`).join("");
  const insertAt = anchor.index + line.length;
  return `${patched.slice(0, insertAt)}${added}${patched.slice(insertAt)}`;
}

const NAME_PATTERN = /("name"\s*:\s*")[^"]*("\s*,\s*\r?\n\s*"compatibility_date")/;
/**
 * What makes a file this engine's `wrangler.jsonc` (the sanity check before patching): the Worker script and the
 * static-assets binding every engine-made copy has. A file without them is never patched.
 */
const ENGINE_MARKERS: ReadonlyArray<readonly [label: string, pattern: RegExp]> = [
  ['"main": "src/worker/index.ts"', /"main"\s*:\s*"src\/worker\/index\.ts"/],
  ['the "ASSETS" binding', /"binding"\s*:\s*"ASSETS"/],
];
/** Anchored on the binding's own name so it can only ever match the `FORM_EMAIL` entry's `destination_address`. */
const SEND_EMAIL_DESTINATION_PATTERN = /("name"\s*:\s*"FORM_EMAIL"\s*,\s*"destination_address"\s*:\s*")[^"]*(")/;

/** `vars.FORM_EMAIL_TO`: the inbox the Worker sends `to`; it must equal the `FORM_EMAIL` destination (AUD-05-a-002). */
const FORM_EMAIL_TO_PATTERN = /("FORM_EMAIL_TO"\s*:\s*")[^"]*(")/;

/** The reference file's `FORM_EMAIL` destination: any address here is the engine's placeholder, not a client's. */
const PLACEHOLDER_DESTINATION_DOMAIN = "@example-client-domain.gr";
const SEND_EMAIL_DESTINATION_READ = /"name"\s*:\s*"FORM_EMAIL"\s*,\s*"destination_address"\s*:\s*"([^"]*)"/;

/** The `FORM_EMAIL` destination a `wrangler.jsonc` text holds; `null` when it has none. */
export function readFormDestination(jsonc: string | null): string | null {
  return jsonc?.match(SEND_EMAIL_DESTINATION_READ)?.[1] ?? null;
}

/** Whether a destination is the engine's placeholder (or empty), not an address somebody set. */
export function isPlaceholderDestination(address: string | null): boolean {
  return address === null || address.trim() === "" || address.toLowerCase().endsWith(PLACEHOLDER_DESTINATION_DOMAIN);
}

/** The two addresses a site's document can give the contact form (`integrations.formDelivery.recipient`, `contact.email`). */
export interface FormAddresses {
  readonly recipient?: string;
  readonly contactEmail?: string;
}

/**
 * The address a publish writes as the `FORM_EMAIL` destination, or `null` to leave the file as it is (RS-UX-FIX-06), in order:
 * the site's «Παραλήπτης φόρμας»; else the real destination the file already has (a site set by hand keeps it); else the
 * contact e-mail; else the file stays. A destination equal to `writtenBefore` (what this editor wrote last, recorded in
 * the site's record) is not «set by hand»: it is replaceable like the placeholder, so clearing the recipient or changing
 * the contact e-mail takes effect. A recipient that is not a plain address is returned as it is, so that
 * `withFormDestination` refuses it loudly; an unusable contact e-mail is skipped (it was never asked for).
 */
export function chooseFormDestination(currentDestination: string | null, addresses: FormAddresses, writtenBefore?: string | null): string | null {
  const recipient = addresses.recipient?.trim();
  if (recipient) return recipient;
  // A file without the binding has nothing to fill from the contact e-mail.
  if (currentDestination === null) return null;
  const writtenByUs = Boolean(writtenBefore) && currentDestination.toLowerCase() === writtenBefore?.toLowerCase();
  if (!isPlaceholderDestination(currentDestination) && !writtenByUs) return null;
  const contactEmail = addresses.contactEmail?.trim();
  return contactEmail && PLAIN_ADDRESS_PATTERN.test(contactEmail) ? contactEmail : null;
}

/**
 * `vars.FORM_EMAIL_TO` set to `address` where the text has it; the text as it is otherwise (an older site's file has no
 * variable, and its engine's Worker does not read one).
 */
function withInboxVar(text: string, address: string): string {
  if (!FORM_EMAIL_TO_PATTERN.test(text)) return text;
  return text.replace(FORM_EMAIL_TO_PATTERN, `$1${escapeReplacement(address)}$2`);
}

/** The text with `vars.FORM_EMAIL_TO` equal to the destination it holds (a destination edited by hand is copied); no destination, no change. */
export function withInboxInStep(text: string): string {
  const destination = readFormDestination(text);
  if (destination === null) return text;
  return withInboxVar(text, destination);
}

/** A `wrangler.jsonc` text with its `FORM_EMAIL` destination (and `vars.FORM_EMAIL_TO`) set to `address` (a plain address, else an error). */
export function withFormDestination(sourceJsonc: string, address: string): string {
  if (!PLAIN_ADDRESS_PATTERN.test(address)) {
    throw new Error(`withFormDestination: "${address}" is not a plain e-mail address — refusing to write it into wrangler.jsonc`);
  }
  const withDestination = replaceOnce(sourceJsonc, SEND_EMAIL_DESTINATION_PATTERN, `$1${escapeReplacement(address)}$2`, "the send_email FORM_EMAIL destination_address");
  return withInboxVar(withDestination, address);
}

/** `String.prototype.replace`'s *replacement* argument treats a bare `$` specially (`$&`, `$1`, …) — escape any
 *  accidental `$` in a substituted value so it is always inserted literally. */
function escapeReplacement(value: string): string {
  return value.replace(/\$/g, "$$$$");
}

function replaceOnce(text: string, pattern: RegExp, replacement: string, label: string): string {
  if (!pattern.test(text)) {
    throw new Error(
      `patchWranglerConfig: could not find ${label} in the source wrangler.jsonc — is this the engine's reference file (or a client copy already patched differently)?`,
    );
  }
  return text.replace(pattern, replacement);
}

/** A cheap sanity check that `sourceJsonc` is really an engine-made `wrangler.jsonc` (`ENGINE_MARKERS`). */
function assertEngineWrangler(sourceJsonc: string): void {
  const missing = ENGINE_MARKERS.filter(([, pattern]) => !pattern.test(sourceJsonc)).map(([label]) => label);
  if (missing.length === 0) return;
  throw new Error(
    `patchWranglerConfig: the source has no ${missing.join(" and no ")} — refusing to patch a wrangler.jsonc that doesn't look like this engine's reference copy`,
  );
}

/**
 * Patches a copy of this engine's `wrangler.jsonc` text for one client site: its `name`, and the optional
 * destination address and workers.dev switch. Refuses a file that doesn't look engine-made (`assertEngineWrangler`),
 * and refuses — loudly, naming which value — rather than silently no-op-ing if an anchor it needs isn't found.
 */
export function patchWranglerConfig(sourceJsonc: string, params: WranglerPatchParams): string {
  assertValidClientSlug(params.slug);
  if (params.sendEmailDestinationAddress !== undefined && !PLAIN_ADDRESS_PATTERN.test(params.sendEmailDestinationAddress)) {
    throw new Error(
      `patchWranglerConfig: sendEmailDestinationAddress "${params.sendEmailDestinationAddress}" is not a plain ` +
        `e-mail address — refusing to write it into wrangler.jsonc`,
    );
  }
  assertEngineWrangler(sourceJsonc);

  let patched = replaceOnce(sourceJsonc, NAME_PATTERN, `$1${escapeReplacement(params.slug)}$2`, '"name"');
  if (params.sendEmailDestinationAddress !== undefined) {
    patched = replaceOnce(
      patched,
      SEND_EMAIL_DESTINATION_PATTERN,
      `$1${escapeReplacement(params.sendEmailDestinationAddress)}$2`,
      "the send_email FORM_EMAIL destination_address",
    );
    patched = withInboxVar(patched, params.sendEmailDestinationAddress);
  }
  if (params.workersDevOff) patched = withWorkersDevOff(patched);
  return patched;
}
