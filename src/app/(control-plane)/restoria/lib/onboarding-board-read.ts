/**
 * «Πίνακας παράδοσης» (RS-ONBOARD-07) from this computer's files: each client of «Πελάτες» with a readable local site and
 * his guide's facts (`readSiteGuideFacts`, disk only, the same kept read the rows of «Πελάτες» use), and the read-only «Έλεγχος ξανά» of the sites with a planned
 * domain that is not connected yet (public DNS, GET only; nothing is written and no plan is run). Server only.
 */
import type { DatabaseSync } from "node:sqlite";
import type { HttpFetch } from "../publish/http";
import { readPublicNameServers } from "../publish/public-dns";
import type { Client } from "./client-rules";
import { listClients, readSiteRecordedSteps, siteClientAccounts } from "./clients";
import { moveAllHandoffAccountsToRecords } from "./handoff-accounts";
import { BOARD_ROW_LIMIT, boardPage, buildOnboardingBoard, dnsCheckOf, inOnboarding, type BoardInput, type BoardPage, type BoardRow, type DnsCheck } from "./onboarding-board";
import { forgetSiteGuideFacts, readSiteGuideFacts } from "./site-guide-facts";

/** How many domains are asked at once: a thousand sites must not open a thousand connections together. */
const DNS_BATCH_SIZE = 8;

/** Test seam: forget the kept facts, as a restart does, so one test's reads do not answer the next one's. */
export function forgetOnboardingFacts(): void {
  forgetSiteGuideFacts();
}

/** One client's board input, `null` when he has no editable, readable local site (a linked repository has no guide). */
function inputOf(client: Client, db: DatabaseSync | undefined): BoardInput | null {
  // The same «Λογαριασμοί» the guide reads: the client record's (`readSiteAccounts` of `handover-facts.ts`).
  const accountsRecorded = (siteClientAccounts(client.siteSlug, db)?.cloudflare.login ?? "") !== "";
  const read = readSiteGuideFacts(client.siteSlug, accountsRecorded);
  if (!read) return null;
  return {
    slug: client.siteSlug,
    name: client.name || client.siteSlug,
    // The steps ticked on his record (the lawyer and mail steps) are read now: the kept facts are from the site's files only.
    facts: { ...read.facts, recorded: readSiteRecordedSteps(client.siteSlug, db) },
    since: read.changedAt ?? client.createdAt,
    handedOver: !inOnboarding(client.status),
  };
}

/** The inputs of every client with a site, one per site (the most recently changed record wins; `listClients` orders so). */
export function readOnboardingInputs(db?: DatabaseSync): BoardInput[] {
  // Older sites keep their «Λογαριασμοί» in site.json: they move into the records before the board reads them, as «Πελάτες» does.
  moveAllHandoffAccountsToRecords(db);
  const seen = new Set<string>();
  const inputs: BoardInput[] = [];
  for (const client of listClients(db)) {
    if (client.siteSlug === "" || seen.has(client.siteSlug)) continue;
    seen.add(client.siteSlug);
    const input = inputOf(client, db);
    if (input) inputs.push(input);
  }
  return inputs;
}

/** The board as this computer's files say it now. */
export function readOnboardingBoard(now: number, db?: DatabaseSync): BoardRow[] {
  return buildOnboardingBoard(readOnboardingInputs(db), now);
}

/** The board's first `limit` rows with the whole count (`limit` `null`: every row); the dashboard's server read and `GET /api/onboarding-board`. */
export function readOnboardingBoardPage(now: number, limit: number | null = BOARD_ROW_LIMIT, db?: DatabaseSync): BoardPage {
  return boardPage(readOnboardingBoard(now, db), limit);
}

/** «Έλεγχος ξανά»: for each row with a planned domain that is not connected yet, where its domain's nameservers point now (`{folder → answer}`). */
export async function checkWaitingDns(rows: readonly BoardRow[], fetch: HttpFetch): Promise<Record<string, DnsCheck>> {
  const waiting = rows.filter((row): row is BoardRow & { dnsDomain: string } => row.dnsDomain !== null);
  const results: Record<string, DnsCheck> = {};
  for (let start = 0; start < waiting.length; start += DNS_BATCH_SIZE) {
    const batch = waiting.slice(start, start + DNS_BATCH_SIZE);
    const answers = await Promise.all(batch.map((row) => readPublicNameServers(fetch, row.dnsDomain)));
    batch.forEach((row, index) => {
      results[row.slug] = dnsCheckOf(answers[index]);
    });
  }
  return results;
}
