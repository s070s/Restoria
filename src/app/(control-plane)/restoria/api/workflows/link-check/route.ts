import { deepLink, type DeepLinkParams } from "../../../lib/deep-links";
import { isRecord } from "../../../lib/is-record";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { SiteError } from "../../../lib/site-error";
import { checkLink, type LinkFetch } from "../../../publish/link-check";
import { ui } from "@/lib/ui-text";

/**
 * «Έλεγχος συνδέσμου» (RS-AUTO-01-g): `POST {id, params}` builds the deep link of `lib/deep-links.ts` and asks that
 * page whether it exists (`publish/link-check.ts`); answers `{ok, url, state: "present" | "missing" | "unknown"}`.
 * The address is never taken from the browser, only an id and its parameters.
 */
export const dynamic = "force-dynamic";

/** The `fetch` the check asks with: the global one, on purpose (the page at a fixed https address, no secret sent). */
const fetchPage: LinkFetch = (url, init) => fetch(url, init);

function invalidRequest(): SiteError {
  return new SiteError("invalid_request", 400, ui("Ο σύνδεσμος που ζητήθηκε δεν είναι σωστός."));
}

function parseRequest(body: unknown): { id: string; params: DeepLinkParams } {
  if (!isRecord(body) || typeof body.id !== "string") throw invalidRequest();
  const params = body.params ?? {};
  if (!isRecord(params) || !Object.values(params).every((value) => typeof value === "string")) throw invalidRequest();
  return { id: body.id, params: params as DeepLinkParams };
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { id, params } = parseRequest(read.body);
    let url: string;
    try {
      url = deepLink(id, params);
    } catch {
      throw invalidRequest();
    }
    return json({ ok: true, url, state: await checkLink(url, fetchPage) });
  });
}
