/**
 * The one way a publishing module refuses (plan 35, WP0): a `SiteError` with one of `PUBLISH_ERROR_CODES`, the
 * status `PUBLISH_ERROR_STATUS` gives it, the code's Greek sentence from `LOCAL_SENTENCES` unless a more precise
 * Greek sentence is passed, and details that went through `redact()` — so `siteErrorResponse` can answer it as
 * any other local refusal and nothing secret reaches the browser or a log.
 */
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { SiteError } from "../lib/site-error";
import { redact } from "./redact";
import { PUBLISH_ERROR_STATUS, type PublishErrorCode } from "./types";

export function publishError(
  code: PublishErrorCode,
  details: Readonly<Record<string, unknown>> = {},
  message: string = LOCAL_SENTENCES[code],
): SiteError {
  return new SiteError(code, PUBLISH_ERROR_STATUS[code], redact(message), redact(details));
}
