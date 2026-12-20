/**
 * «Δημοσίευση στο Google…» (RS-ONBOARD-05): the guide's one action that opens a site to search engines. It checks the
 * three things C14 of the handover steps needs first (the domain is connected, the business details are done, the
 * legal pages are ticked as checked by the lawyer), then unticks «Εκτός μηχανών αναζήτησης» in the document and
 * nothing else. The publish itself is the normal one («Δημοσίευση», its plan and its confirmation) and the SEO check
 * after the build is the existing one of «Κατάσταση δημοσίευσης…»; the Search Console steps are a list for the Owner.
 * Pure, so a node test pins every refusal. Nothing here calls Google or any provider.
 */
import { ui } from "@/lib/ui-text";

/** What the three preconditions are read from (`readGoPublicFacts`): the site's files and its client's tasks. */
export interface GoPublicFacts {
  /** The custom domain attached to the Worker (`deploy.domain`). */
  readonly attachedDomain: string | null;
  /** Every required legal detail of the footer is filled in (`HandoverFacts.legalDetails`). */
  readonly legalDetails: boolean;
  /** The editor's names of the legal details still empty, for the sentence; absent = unknown. */
  readonly legalMissing?: readonly string[];
  /** The legal addresses (privacy, terms, cookies) the site does not serve as pages; empty = all three are there. */
  readonly legalPagesMissing: readonly string[];
  /** The client's «Νομικές σελίδες» task is ticked (the lawyer has checked the pages). */
  readonly legalPagesChecked: boolean;
}

/** The preconditions, in the order they are checked: the first one missing is the one named. */
export type GoPublicPrecondition = "domain" | "details" | "pages" | "legalPages";

/** The one field the action changes. */
interface GoPublicChange {
  readonly field: readonly string[];
  readonly to: false;
}

/** The document's switch «Εκτός μηχανών αναζήτησης». */
const NOINDEX_FIELD = ["identity", "noindex"] as const;

/** The part of the document the action reads and writes. */
interface HasNoindex {
  readonly identity: { readonly noindex: boolean };
}

type GoPublicResult<Content extends HasNoindex> =
  /** Refused: the document comes back as it was. */
  | { readonly ok: false; readonly missing: GoPublicPrecondition; readonly sentence: string; readonly content: Content }
  /** `changes` is empty when the site is already open to search engines. */
  | { readonly ok: true; readonly changes: readonly GoPublicChange[]; readonly content: Content };

/** What the dialog shows: the refusal or what will change, and the Search Console steps once there is a domain. */
export interface GoPublicAnswer {
  /** `clientId`: «Νομικές σελίδες» not ticked, the site's «Πελάτες» record, so the dialog opens it (UXF3-M review). */
  readonly refused: { readonly missing: GoPublicPrecondition; readonly sentence: string; readonly clientId?: number } | null;
  readonly changes: readonly GoPublicChange[];
  readonly searchConsole: { readonly sitemapUrl: string; readonly steps: readonly string[] } | null;
}

/** What the press answers: the dialog's answer and the revision the document is at afterwards (the one `undoGoPublic` needs). */
export interface GoPublicApplied extends GoPublicAnswer {
  readonly revision: number | null;
}

const REFUSAL_START = "Δεν μπορεί να ανοίξει ο ιστότοπος στο Google";

/** The missing precondition (the first in order) with the one Greek sentence that names it, or `null` when all are met. */
export function missingPrecondition(facts: GoPublicFacts): { missing: GoPublicPrecondition; sentence: string } | null {
  const start = ui(REFUSAL_START);
  if (facts.attachedDomain === null) {
    return { missing: "domain", sentence: ui("{start}: ο τομέας δεν έχει συνδεθεί ακόμη (κάντε πρώτα «Σύνδεση τομέα…»).", { start }) };
  }
  if (!facts.legalDetails) {
    const fields = (facts.legalMissing ?? []).map((label) => ui(label)).join(", ");
    const sentence =
      fields === ""
        ? ui("{start}: τα νομικά στοιχεία δεν είναι συμπληρωμένα (στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Νομικά στοιχεία»).", { start })
        : ui("{start}: λείπουν νομικά στοιχεία ({fields}) στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Νομικά στοιχεία».", { start, fields });
    return { missing: "details", sentence };
  }
  if (facts.legalPagesMissing.length > 0) {
    const pages = facts.legalPagesMissing.join(", ");
    return {
      missing: "pages",
      sentence: ui("{start}: λείπουν νομικές σελίδες ({pages}). Προσθέστε τες στις «Σελίδες» → «Νέα σελίδα» με διεύθυνση privacy, terms ή cookies.", { start, pages }),
    };
  }
  if (!facts.legalPagesChecked) {
    return { missing: "legalPages", sentence: ui("{start}: οι «Νομικές σελίδες» δεν έχουν σημειωθεί ως ελεγμένες από δικηγόρο (στους «Πελάτες» → «Εργασίες» σημειώστε «Νομικές σελίδες»).", { start }) };
  }
  return null;
}

/**
 * The action on one document: refused with the sentence naming the first missing precondition (the document comes back
 * the same object, so «Εκτός μηχανών αναζήτησης» stays as it was), or the document with that one tick off. `content`
 * is never changed in place.
 */
export function goPublic<Content extends HasNoindex>(facts: GoPublicFacts, content: Content): GoPublicResult<Content> {
  const refusal = missingPrecondition(facts);
  if (refusal) return { ok: false, ...refusal, content };
  if (!content.identity.noindex) return { ok: true, changes: [], content };
  return { ok: true, changes: [{ field: NOINDEX_FIELD, to: false }], content: { ...content, identity: { ...content.identity, noindex: false } } };
}

/**
 * The command that fixes each missing precondition (UXF3-M, C3-10): «Σύνδεση τομέα…», the first legal field in «Ρυθμίσεις
 * ιστότοπου», nothing for the missing legal pages (the sentence names the «Σελίδες» tab), and the client's record in «Πελάτες» (where «Νομικές σελίδες» is ticked).
 */
export const GO_PUBLIC_FIX_COMMAND = { domain: "domain", details: "settings", pages: "none", legalPages: "clients" } as const satisfies Record<GoPublicPrecondition, string>;

/** The guide's button and the dialog's title. */
export const GO_PUBLIC_LABEL = "Δημοσίευση στο Google…";

const SEARCH_CONSOLE_ADDRESS = "https://search.google.com/search-console";

/** What the Owner does in Google's Search Console after the publish, and the sitemap address to copy there. */
export function searchConsoleSteps(domain: string): { sitemapUrl: string; steps: string[] } {
  const sitemapUrl = `https://${domain}/sitemap.xml`;
  return {
    sitemapUrl,
    steps: [
      ui("Ανοίξτε το {address} με τον λογαριασμό Google του ιατρού.", { address: SEARCH_CONSOLE_ADDRESS }),
      ui("Add property → «Domain» → {domain}· την εγγραφή TXT (google-site-verification=…) τη βάζει στο DNS η «Σύνδεση τομέα…» → «Κωδικός Google».", { domain }),
      ui("«Verify», μετά Sitemaps → γράψτε {sitemapUrl} και πατήστε «Submit».", { sitemapUrl }),
      ui("Ο ιατρός προσθέτει το επαγγελματικό σας Gmail ως «Restricted» χρήστη (Settings → Users and permissions → Add user)."),
    ],
  };
}
