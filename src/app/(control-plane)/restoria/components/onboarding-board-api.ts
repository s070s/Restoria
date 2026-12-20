/**
 * The browser side of `/restoria/api/onboarding-board` (RS-ONBOARD-07): the rows and the read-only DNS check. Same rules
 * as `domain-api.ts`; imports only types from the server modules: this module ships to the browser.
 */
import type { BoardPage, BoardRow, DnsCheck } from "../lib/onboarding-board";
import { requestJson, type ApiResult } from "./site-api";

export type { BoardPage, BoardRow, DnsCheck } from "../lib/onboarding-board";

const BOARD_PATH = "/restoria/api/onboarding-board";

async function call<T>(path: string, method: string, pick: (body: Record<string, unknown>) => T): Promise<ApiResult<T>> {
  // A POST carries a JSON body, even an empty one: the routes' guard refuses any other content type (415).
  const result = await requestJson(path, method === "GET" ? { method } : { method, body: {} }, pick);
  if (result.ok) return result;
  const { body: _body, ...failure } = result;
  return failure;
}

/** The board's first rows with the whole count (`all`: every row, for «Όλα ({n})»). */
export const fetchBoard = (all = false) =>
  call(all ? `${BOARD_PATH}?all=1` : BOARD_PATH, "GET", (body): BoardPage => {
    const rows = Array.isArray(body.rows) ? (body.rows as BoardRow[]) : [];
    return { rows, total: typeof body.total === "number" ? body.total : rows.length, anyWaitingForDns: body.anyWaitingForDns === true };
  });

/** `{folder → answer}` for the sites waiting for the DNS. */
export const checkDnsRequest = () => call(`${BOARD_PATH}/dns`, "POST", (body) => (body.checks && typeof body.checks === "object" ? (body.checks as Record<string, DnsCheck>) : {}));
