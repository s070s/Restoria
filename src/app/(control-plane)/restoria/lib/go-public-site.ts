/**
 * «Δημοσίευση στο Google…» of one site (RS-ONBOARD-05), the part that reads and writes the site's files: the facts of
 * `go-public.ts` from the site and its «Πελάτες» record, and the one save that unticks «Εκτός μηχανών αναζήτησης». It
 * publishes nothing (the Owner confirms the normal «Δημοσίευση» plan afterwards) and asks no provider. Server only.
 */
import { readSiteClientRecord, readClientDetail } from "./clients";
import { LEGAL_PAGES_TASK } from "./client-rules";
import { goPublic, missingPrecondition, searchConsoleSteps, type GoPublicAnswer, type GoPublicApplied, type GoPublicFacts, type GoPublicPrecondition } from "./go-public";
import { missingLegalDetails } from "./handover";
import { shownFullAddress } from "@/lib/address";
import { LEGAL_SLUGS, resolvedPages, routablePages } from "@/lib/page-rules";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { SiteError } from "./site-error";
import { assertWritableSite, readSite, readSiteDeploy, saveSiteContent } from "./sites";

/** Whether the site's client has ticked «Νομικές σελίδες»; `false` when the site has no «Πελάτες» record. */
function legalPagesChecked(slug: string): boolean {
  const client = readSiteClientRecord(slug);
  if (client === null) return false;
  return readClientDetail(client.id).tasks.some((task) => task.kind === "handoff" && task.title === LEGAL_PAGES_TASK && task.done);
}

/** The legal addresses the document does not serve as pages (a page that is missing, off, or without a visible section). */
function missingLegalPages(content: ReturnType<typeof readSite>["content"]): string[] {
  const served = new Set(routablePages(resolvedPages(content), SECTION_TYPE_SET).map((page) => page.slug));
  return [...LEGAL_SLUGS].filter((slug) => !served.has(slug));
}

/** The preconditions of site `slug`, read from its files (`site`, read once by the caller) and its client's tasks. */
export function readGoPublicFacts(slug: string, site: ReturnType<typeof readSite>): GoPublicFacts {
  const { content } = site;
  const legalMissing = missingLegalDetails(content.identity.legal, shownFullAddress(content.contact.address));
  const attachedDomain = readSiteDeploy(slug)?.domain ?? null;
  const legalDetails = legalMissing.length === 0;
  // The refusals come in order (domain, details, pages, legal pages ticked): the client's tasks are read only when they could decide.
  return { attachedDomain, legalDetails, legalMissing, legalPagesMissing: missingLegalPages(content), legalPagesChecked: attachedDomain !== null && legalDetails && legalPagesChecked(slug) };
}

/** The refusal; unticked «Νομικές σελίδες» also names the site's client, whose record holds the tick (UXF3-M review). */
function refusalOf(slug: string, missing: GoPublicPrecondition, sentence: string): NonNullable<GoPublicAnswer["refused"]> {
  if (missing !== "legalPages") return { missing, sentence };
  const client = readSiteClientRecord(slug);
  return client === null ? { missing, sentence } : { missing, sentence, clientId: client.id };
}

function answerOf(slug: string, facts: GoPublicFacts, result: ReturnType<typeof goPublic>): GoPublicAnswer {
  return {
    refused: result.ok ? null : refusalOf(slug, result.missing, result.sentence),
    changes: result.ok ? result.changes : [],
    searchConsole: facts.attachedDomain === null ? null : searchConsoleSteps(facts.attachedDomain),
  };
}

/** The dry run: what the action would do now. Nothing is written. */
export function planGoPublic(slug: string): GoPublicAnswer {
  const site = readSite(slug);
  const facts = readGoPublicFacts(slug, site);
  return answerOf(slug, facts, goPublic(facts, site.content));
}

/**
 * The press: the same checks again on the files as they are now (read once); refused with the sentence
 * (`invalid_request` 409, nothing written) or the one tick saved as a normal save of the document, kept in its history.
 * Answers the revision the document is at afterwards, which `undoGoPublic` needs. Never publishes.
 */
export function applyGoPublic(slug: string): GoPublicApplied {
  assertWritableSite(slug);
  const site = readSite(slug);
  const facts = readGoPublicFacts(slug, site);
  const refusal = missingPrecondition(facts);
  if (refusal) throw new SiteError("invalid_request", 409, refusal.sentence, { field: refusal.missing });
  const result = goPublic(facts, site.content);
  let revision: number | null = null;
  if (result.ok && result.changes.length > 0) {
    const ifMatch = { siteId: site.meta.siteId, revision: site.meta.revision };
    revision = saveSiteContent(slug, result.content, { ifMatch, reason: "manual" }).revision;
  }
  return { ...answerOf(slug, facts, result), revision };
}

/**
 * The undo of the press, when the publish it led to was closed, refused or failed: «Εκτός μηχανών αναζήτησης» goes back
 * on, but only while the document is still at `revision` (the press's own save) and the switch is off. Anything else
 * (another save, another tab, the Owner's own change) is left exactly as it is; a save that loses that race is the same.
 */
export function undoGoPublic(slug: string, revision: number): void {
  assertWritableSite(slug);
  const { meta, content } = readSite(slug);
  if (meta.revision !== revision || content.identity.noindex) return;
  const hidden = { ...content, identity: { ...content.identity, noindex: true } };
  try {
    saveSiteContent(slug, hidden, { ifMatch: { siteId: meta.siteId, revision }, reason: "manual" });
  } catch (error) {
    if (error instanceof SiteError && error.code === "stale") return;
    throw error;
  }
}
