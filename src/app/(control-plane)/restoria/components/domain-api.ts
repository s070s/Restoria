/**
 * The browser side of `/restoria/api/domains` (plan 66, D66-5): the rows of «Τομείς», the RDAP check and the typed
 * expiry date. Same rules as `site-api.ts`: JSON bodies, the route's own Greek sentence on a refusal. Imports only
 * types from the server modules: this module ships to the browser.
 */
import type { DomainRow } from "../lib/domain-rows";
import { requestJson, type ApiResult } from "./site-api";

export type { DomainRow } from "../lib/domain-rows";

const DOMAINS_PATH = "/restoria/api/domains";

function rowsOf(body: Record<string, unknown>): DomainRow[] {
  return Array.isArray(body.domains) ? (body.domains as DomainRow[]) : [];
}

async function call(path: string, method: string, body?: unknown): Promise<ApiResult<DomainRow[]>> {
  const result = await requestJson(path, { method, body }, rowsOf);
  if (result.ok) return result;
  const { body: _body, ...failure } = result;
  return failure;
}

export const fetchDomains = () => call(DOMAINS_PATH, "GET");

/** `onlyStale`: the automatic run (domains not checked for a week); else «Έλεγχος τώρα» (all of them). */
export const checkDomainsRequest = (onlyStale: boolean) => call(`${DOMAINS_PATH}/check`, "POST", { onlyStale });

export const typeExpiryRequest = (domain: string, expires: string, autoRenew: boolean | null) =>
  call(`${DOMAINS_PATH}/expiry`, "POST", { domain, expires, autoRenew });
