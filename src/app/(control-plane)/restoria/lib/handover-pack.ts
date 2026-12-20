/**
 * «Πακέτο παράδοσης» (todo p06-11, accounts in plan 62 Phase 3): the one file the Owner hands the Doctor at the
 * handover — a sheet of his site and of each of its accounts (Cloudflare, the domain's registrar, Google, Brevo): the
 * login he uses and where his 2FA and recovery codes are kept — followed by the Doctor's guide
 * (`docs/doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`). It follows `docs/developer/ACCESS-MODEL/` §0a: every account is the Doctor's and the Owner is
 * only a member of it (shared access, never a handing over of ownership); the repository stays with the Owner. No
 * password, key or token is ever written in it, and no line asks for one. Pure, so a node test pins the text.
 *
 * It comes in two forms (UXF-21) built from one content (`packContent`), so they never disagree: the printable page
 * (`handoverPackHtml`, A4, what «Εκτύπωση πακέτου παράδοσης…» prints) and the plain text file (`handoverPack`, «Λήψη ως αρχείο κειμένου (.txt)»).
 * The one line left to write by hand is the support contact of the guide.
 *
 * ui-text-keep-file: the pack is a document for the Doctor, in Greek whichever language the editor shows.
 */
import { ACCOUNT_NAMES, ACCOUNT_PURPOSES, EMPTY_ACCOUNTS, type AccountKind, type ClientAccounts } from "./client-accounts";
import { dayMonthYear } from "./clients-copy";
import { escapeHtml, markdownToHtml, PACK_PRINT_CSS } from "./pack-html";

export { PACK_PRINT_CSS };

/** What the pack names about one published site (`readHandoverPackFacts` of `handover-facts.ts`). */
export interface HandoverPackFacts {
  /** The site's name in «Οι ιστότοποί μου». */
  readonly displayName: string;
  /** The address the site answers at today: its domain, else workers.dev (`primaryAddress`). */
  readonly url: string;
  /** The custom domain attached to the Worker, `null` before «Σύνδεση τομέα…». */
  readonly domain: string | null;
  readonly accountId: string;
  readonly workerName: string | null;
  /** `<org>/<name>` of the site's repository on GitHub. */
  readonly repo: string | null;
  /** The site has a newsletter list (`integrations.brevo.listId`). */
  readonly newsletter: boolean;
  /** `YYYY-MM-DD`: the day the pack was made (printed as day/month/year). */
  readonly date: string;
  /** The client's «Λογαριασμοί» (his «Πελάτες» record, else the client file); absent = none written. */
  readonly accounts?: ClientAccounts;
}

/** What the pack says where nothing is written, and in place of the password line. */
const NOT_RECORDED = "Δεν έχει καταγραφεί ακόμη";
const PASSWORD_NOT_WRITTEN = "δεν γράφεται εδώ· τον ξέρετε μόνο εσείς";

/** The name the browser saves the pack under: plain text, so `.txt` (UXF2-B12-H). */
export function handoverPackFileName(slug: string): string {
  return `${slug}-paradosi.txt`;
}

/** Where the Doctor opens his site: his own domain once attached, else the address the Worker answers at. */
function siteAddress(facts: HandoverPackFacts): string {
  return facts.domain ? `https://${facts.domain}` : facts.url.replace(/\/+$/, "");
}

function siteLines(facts: HandoverPackFacts): string[] {
  return [
    `- **Διεύθυνση:** ${siteAddress(facts)}`,
    "- **Αλλαγές:** τις κάνουμε εμείς, όπως έχουμε συμφωνήσει· στείλτε μας με email ό,τι θέλετε να αλλάξει.",
  ];
}

/** The three lines every account has: the login, where 2FA and recovery codes are kept, and the password note. */
function loginLines(accounts: ClientAccounts, kind: AccountKind): string[] {
  const account = accounts[kind];
  return [
    `- **Στοιχεία εισόδου (email ή όνομα χρήστη):** ${account.login || NOT_RECORDED}`,
    `- **2FA και κωδικοί ανάκτησης φυλάσσονται:** ${account.recovery || NOT_RECORDED}`,
    `- **Κωδικός:** ${PASSWORD_NOT_WRITTEN}`,
  ];
}

function heading(kind: AccountKind): string {
  return `### ${ACCOUNT_NAMES[kind]} (${ACCOUNT_PURPOSES[kind]})`;
}

function cloudflareSection(facts: HandoverPackFacts, accounts: ClientAccounts): string[] {
  const worker = facts.workerName ? ` Ο ιστότοπος λέγεται «${facts.workerName}» στη σελίδα Workers του λογαριασμού.` : "";
  return [
    heading("cloudflare"),
    "",
    `Ο λογαριασμός είναι δικός σας, με το email του ιατρείου (Account ID ${facts.accountId}).${worker} Εμείς είμαστε μέλος του ως διαχειριστές, για να στήνουμε και να συντηρούμε τον ιστότοπο· βλέπετε τα μέλη στο Manage Account → Members.`,
    "",
    ...loginLines(accounts, "cloudflare"),
  ];
}

function registrarSection(facts: HandoverPackFacts, accounts: ClientAccounts): string[] {
  const domainSentence = facts.domain
    ? `Ο τομέας ${facts.domain} είναι δικός σας, στον λογαριασμό σας στον καταχωρητή (Cloudflare ή αυτόν από όπου τον αγοράσατε), και πληρώνεται με τη δική σας κάρτα. Ο καταχωρητής σάς στέλνει υπενθύμιση με e-mail πριν από κάθε ανανέωση.`
    : "Ο τομέας δεν έχει συνδεθεί ακόμη· ο ιστότοπος απαντά στη διεύθυνση παραπάνω.";
  return [heading("registrar"), "", domainSentence, "", ...loginLines(accounts, "registrar")];
}

function googleSection(accounts: ClientAccounts): string[] {
  return [
    heading("google"),
    "",
    "Ο δικός σας λογαριασμός Google: με αυτόν βλέπετε πώς σας βρίσκουν στο Google (Search Console) και διαχειρίζεστε το προφίλ του ιατρείου (Google Business Profile).",
    "",
    ...loginLines(accounts, "google"),
  ];
}

/** Brevo only when the site has a newsletter or a Brevo login is written. */
function brevoSection(facts: HandoverPackFacts, accounts: ClientAccounts): string[] {
  const written = accounts.brevo.login !== "" || accounts.brevo.recovery !== "";
  if (!facts.newsletter && !written) return [];
  return [
    heading("brevo"),
    "",
    "Ο λογαριασμός και η λίστα των συνδρομητών του ενημερωτικού δελτίου είναι δικά σας.",
    "",
    ...loginLines(accounts, "brevo"),
    "",
  ];
}

function repositoryLines(facts: HandoverPackFacts): string[] {
  if (!facts.repo) return [];
  return [
    "### Κώδικας του ιστότοπου",
    "",
    `Το αποθετήριο ${facts.repo} στο GitHub μένει στην επιχείρησή μας, που το συντηρεί. Αν το ζητήσετε, σας δίνουμε πρόσβαση ανάγνωσης.`,
    "",
  ];
}

const PACK_INTRO =
  "Αυτό το φύλλο λέει πού βρίσκεται ο ιστότοπός σας και με ποια στοιχεία μπαίνετε σε κάθε λογαριασμό του. Οι κωδικοί δεν γράφονται ποτέ εδώ: τους ξέρετε μόνο εσείς· φυλάξτε τους, μαζί με τα στοιχεία ανάκτησης, σε ασφαλές μέρος. Τα στοιχεία ανάκτησης μένουν δικά σας.";

/** The account sheet, as Markdown lines. */
function sheetLines(facts: HandoverPackFacts): string[] {
  const accounts = facts.accounts ?? EMPTY_ACCOUNTS;
  return [
    `# Παράδοση ιστότοπου: ${facts.displayName}`,
    "",
    `Ημερομηνία: ${dayMonthYear(facts.date)}`,
    "",
    PACK_INTRO,
    "",
    "## Ο ιστότοπός σας",
    "",
    ...siteLines(facts),
    "",
    "## Οι λογαριασμοί σας",
    "",
    ...cloudflareSection(facts, accounts),
    "",
    ...registrarSection(facts, accounts),
    "",
    ...googleSection(accounts),
    "",
    ...brevoSection(facts, accounts),
    ...repositoryLines(facts),
    "Ο ιστότοπος μένει δημοσιευμένος χωρίς καμία ενέργεια από εσάς, εκτός από την ανανέωση του τομέα.",
    "",
  ];
}

/** The guide's «Τελευταίος έλεγχος: …» line (a note for the repository, not for the Doctor) and the blank line after it. */
const GUIDE_CHECK_LINE = /^Τελευταίος έλεγχος:.*\n\n?/m;

/**
 * The one content of both forms: the account sheet and the guide (`guide` = the text of `docs/doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`, which
 * asks for no password either) without its check-date line. Its support-contact line stays: it is the one line left to
 * write by hand.
 */
function packContent(facts: HandoverPackFacts, guide: string): { readonly sheet: string; readonly guide: string } {
  const written = guide.replace(/\r\n/g, "\n").trimEnd();
  return { sheet: sheetLines(facts).join("\n"), guide: written.replace(GUIDE_CHECK_LINE, "") };
}

/**
 * The Markdown the pack is written in, as the plain text a Notepad reader expects (UXF2-B12-H): no `**`, `#`, backticks
 * or `[x]` marks; a link keeps its address in brackets, a list keeps its dash.
 */
function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\s][^*]*)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1 ($2)")
    .replace(/^#{1,3} /gm, "")
    .replace(/^- \[x\] /gm, "- ☑ ")
    .replace(/^- \[ \] /gm, "- ☐ ")
    .replace(/^> ?/gm, "");
}

/** The text file («Λήψη ως αρχείο κειμένου (.txt)»): the same content as the printed pack, without Markdown marks. */
export function handoverPack(facts: HandoverPackFacts, guide: string): string {
  const content = packContent(facts, guide);
  return markdownToPlainText(`${content.sheet}\n---\n\n${content.guide}\n`);
}

/**
 * The printable pack (UXF-21): one A4 page document of two parts, the account sheet with every value filled in, then
 * the Doctor's guide, each part starting on a new page. No script, no app chrome.
 */
export function handoverPackHtml(facts: HandoverPackFacts, guide: string): string {
  const content = packContent(facts, guide);
  const sheet = markdownToHtml(content.sheet);
  const guideHtml = markdownToHtml(content.guide);
  const title = escapeHtml(`Παράδοση ιστότοπου: ${facts.displayName}`);
  return `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>${title}</title><style>${PACK_PRINT_CSS}</style></head><body><section class="pack-part">${sheet}</section><section class="pack-part">${guideHtml}</section></body></html>`;
}
