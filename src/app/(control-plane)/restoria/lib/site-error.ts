/**
 * The one error type of the local sites workspace (plan 34, DESIGN §3.2/§3.3). Every refusal `lib/sites.ts`,
 * `site-seeds.ts` and `site-requests.ts` make is a `SiteError`: a stable `code` the editor translates, the HTTP
 * `status` the Route Handler answers with, and a full Greek sentence in `message` (sent to the browser — so it
 * never carries a server path the operator did not type). Anything else a handler catches is a bug or an I/O
 * failure: it is logged and answered as a bare 500 `io_error`, never with its message.
 *
 * A module of its own so the validators and the seed builder can throw it without importing the fs layer. The
 * publishing codes (plan 35, `PUBLISH_ERROR_CODES` of `publish/types.ts`) are `SiteErrorCode`s too, thrown through
 * `publishError` (`publish/errors.ts`).
 */
import type { PublishErrorCode } from "../publish/types";

export type SiteErrorCode =
  | "invalid_slug"
  | "invalid_request"
  | "exists"
  | "not_found"
  | "read_only"
  | "stale"
  | "invalid_content"
  | "dropped_keys"
  | "invalid_media"
  | "outside_root"
  | "unsafe_link"
  | "unsupported_site"
  | "incompatible_version"
  | "invalid_sha"
  | "io_error"
  | PublishErrorCode;

export class SiteError extends Error {
  /**
   * @param details extra JSON fields the response carries next to `error` and `message` (e.g. the current
   *   `revision` of a `stale` save).
   */
  constructor(
    readonly code: SiteErrorCode,
    readonly status: number,
    message: string,
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "SiteError";
  }
}
