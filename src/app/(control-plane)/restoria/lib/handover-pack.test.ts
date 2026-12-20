/**
 * «Πακέτο παράδοσης» (todo p06-11): the pack names the Doctor's own addresses and accounts as shared access, never a
 * handing over of ownership, carries the Doctor's guide whole, leaves no placeholder, and marks the linked clients of
 * «Πελάτες» «Παραδόθηκε».
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { MANUALS } from "@/lib/docs-map";
import { GUIDE_HANDOFF_TASK, type ClientFields } from "./client-rules";
import { createClient, markSiteHandedOver, readClientDetail } from "./clients";
import { migrateControlPlaneDb } from "./db";
import { handoverPack, handoverPackFileName, handoverPackHtml, PACK_PRINT_CSS, type HandoverPackFacts } from "./handover-pack";

const GUIDE = readFileSync(join(process.cwd(), MANUALS.doctorGuide), "utf8");

/** The last lines of the guide: the pack ends with them, whatever is rewritten above. */
const GUIDE_TAIL = GUIDE.replace(/\r\n/g, "\n").trimEnd().split("\n").slice(-3).join("\n");

const FACTS: HandoverPackFacts = {
  displayName: "Δρ. Ελένη Ιωαννίδου",
  url: "https://dr-ioannidou.example-account.workers.dev/",
  domain: "dr-ioannidou.gr",
  accountId: "0123456789abcdef0123456789abcdef",
  workerName: "dr-ioannidou",
  repo: "Restoria-Sites/dr-ioannidou",
  newsletter: true,
  date: "2026-10-10",
};

/** Words the pack must never hold: a transfer of ownership, a fee, a health check, a retired mailbox, a placeholder. */
const FORBIDDEN = [/transfer/i, /μεταβίβα/i, /zoho/i, /annual fee/i, /ετήσια συνδρομή/i, /health.check/i, /\{\{/, /<client-name>/, /undefined|null/];

test("the pack names his address, who makes changes, his accounts and the guide, with nothing left to fill", () => {
  const pack = handoverPack(FACTS, GUIDE);
  for (const expected of [
    "Παράδοση ιστότοπου: Δρ. Ελένη Ιωαννίδου",
    "- Διεύθυνση: https://dr-ioannidou.gr\n",
    "τις κάνουμε εμείς",
    "Account ID 0123456789abcdef0123456789abcdef",
    "«dr-ioannidou» στη σελίδα Workers του λογαριασμού",
    "Restoria-Sites/dr-ioannidou",
    "Brevo (newsletter)",
    "Ο τομέας dr-ioannidou.gr είναι δικός σας",
    "όπως έχουμε συμφωνήσει",
    "\nΟι λογαριασμοί σας\n",
  ]) {
    assert.ok(pack.includes(expected), expected);
  }
  for (const word of FORBIDDEN) assert.doesNotMatch(pack, word);
  // Plan 62: the sheet never names /admin or the owner's own login.
  assert.doesNotMatch(pack.slice(0, pack.indexOf("\n---\n")), /\/admin/);
  // The guide follows, with LF line ends like the rest of the file (its password checklist line is rewritten above the tail).
  assert.ok(pack.endsWith(`${GUIDE_TAIL}\n`));
  assert.doesNotMatch(pack, /\r/);
});

test("without a domain or a newsletter the pack says so plainly instead", () => {
  const pack = handoverPack({ ...FACTS, domain: null, newsletter: false, repo: null, workerName: null }, GUIDE);
  assert.ok(pack.includes("- Διεύθυνση: https://dr-ioannidou.example-account.workers.dev\n"));
  assert.ok(pack.includes("τις κάνουμε εμείς"));
  assert.ok(pack.includes("δεν έχει συνδεθεί ακόμη"));
  // The guide after the sheet names Brevo itself: only the sheet is looked at here.
  const sheet = pack.slice(0, pack.indexOf("\n---\n"));
  assert.ok(!sheet.includes("/admin —"));
  assert.ok(!sheet.includes("Brevo"));
  assert.ok(!sheet.includes("GitHub"));
  for (const word of FORBIDDEN) assert.doesNotMatch(pack, word);
});

test("plan 62 Phase 3: each account shows its login and where 2FA is kept, with no password line to fill and never a password, price or deadline", () => {
  const accounts = {
    cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού · χαρτί στο συρτάρι" },
    google: { login: "", recovery: "" },
    brevo: { login: "", recovery: "" },
    registrar: { login: "papaki.gr · info@iatreio.gr", recovery: "" },
  };
  const pack = handoverPack({ ...FACTS, accounts }, GUIDE);
  const sheet = pack.slice(0, pack.indexOf("\n---\n"));
  for (const title of ["\nCloudflare (", "\nΚαταχωρητής (", "\nGoogle (", "\nBrevo ("]) assert.ok(sheet.includes(title), title);
  assert.ok(sheet.includes("- Στοιχεία εισόδου (email ή όνομα χρήστη): info@iatreio.gr\n"));
  assert.ok(sheet.includes("- 2FA και κωδικοί ανάκτησης φυλάσσονται: κινητό ιατρού · χαρτί στο συρτάρι\n"));
  assert.ok(sheet.includes("- Στοιχεία εισόδου (email ή όνομα χρήστη): papaki.gr · info@iatreio.gr\n"));
  // UXF-21 fix: no line asks for a password, in the file as in the print; each account says it is not written here.
  assert.doesNotMatch(pack, /Κωδικός:\*{0,2}\s*_{3,}/);
  assert.equal(sheet.split("- Κωδικός: δεν γράφεται εδώ").length - 1, 4);
  assert.doesNotMatch(sheet, /€|ευρώ|εντός \d|μέσα σε \d+ (ώρες|ημέρες)/);
  // Without a newsletter and no Brevo account written, Brevo is left out.
  const noNewsletter = handoverPack({ ...FACTS, newsletter: false, accounts }, GUIDE);
  assert.ok(!noNewsletter.slice(0, noNewsletter.indexOf("\n---\n")).includes("\nBrevo ("));
  // The Doctor's guide ends the pack: how to ask for a change, his accounts, the newsletter.
  for (const heading of ["## Πώς ζητάτε μια αλλαγή", "## Οι λογαριασμοί σας και η ανάκτησή τους", "## Το ενημερωτικό δελτίο (newsletter)"]) {
    assert.ok(GUIDE.includes(heading), heading);
  }
  assert.doesNotMatch(GUIDE, /\/admin|€/);
});

test("the file is named after the site", () => {
  // UXF2-B12-H (B2-16): the file is plain text, so it is named .txt, not .md.
  assert.equal(handoverPackFileName("dr-ioannidou"), "dr-ioannidou-paradosi.txt");
});

const CLIENT: ClientFields = {
  name: "Δρ. Ελένη Ιωαννίδου",
  status: "client",
  specialtyId: "",
  city: "",
  email: "",
  phone: "",
  notes: "",
  siteSlug: "dr-ioannidou",
};

test("marking hands over only the clients linked to the site, ticks their guide step, and leaves a lost one", () => {
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const linked = createClient(CLIENT, db).client.id;
  const lost = createClient({ ...CLIENT, status: "lost" }, db).client.id;
  const other = createClient({ ...CLIENT, siteSlug: "dr-allos" }, db).client.id;

  assert.equal(markSiteHandedOver("dr-ioannidou", db), 1);
  const detail = readClientDetail(linked, db);
  assert.equal(detail.client.status, "handedOver");
  const guideTask = detail.tasks.find((task) => task.title === GUIDE_HANDOFF_TASK);
  assert.equal(guideTask?.done, true);
  assert.equal(detail.tasks.filter((task) => task.done).length, 1, "only the guide step is ticked");
  assert.equal(readClientDetail(lost, db).client.status, "lost");
  assert.equal(readClientDetail(other, db).client.status, "client");
  assert.equal(markSiteHandedOver("dr-kanenas", db), 0);
});

const FILLED_ACCOUNTS = {
  cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού · χαρτί στο συρτάρι" },
  google: { login: "ioannidou@gmail.com", recovery: "κινητό ιατρού" },
  brevo: { login: "news@iatreio.gr", recovery: "χρηματοκιβώτιο" },
  registrar: { login: "papaki.gr · info@iatreio.gr", recovery: "χαρτί στο ιατρείο" },
};

test("UXF-21: the printable pack holds every filled value, the guide, and no blank line to fill", () => {
  const html = handoverPackHtml({ ...FACTS, accounts: FILLED_ACCOUNTS }, GUIDE);
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<html lang="el">/);
  for (const value of [
    "Δρ. Ελένη Ιωαννίδου",
    "10/10/2026",
    "https://dr-ioannidou.gr",
    "0123456789abcdef0123456789abcdef",
    "dr-ioannidou",
    "Restoria-Sites/dr-ioannidou",
    "info@iatreio.gr",
    "κινητό ιατρού · χαρτί στο συρτάρι",
    "ioannidou@gmail.com",
    "news@iatreio.gr",
    "χρηματοκιβώτιο",
    "papaki.gr · info@iatreio.gr",
    "χαρτί στο ιατρείο",
    "Πώς ζητάτε μια αλλαγή",
    "Οι λογαριασμοί σας και η ανάκτησή τους",
  ]) {
    assert.ok(html.includes(value), value);
  }
  assert.doesNotMatch(html, /_{3,}/, "no underscore line is printed");
  assert.doesNotMatch(html, /Κωδικός:<\/strong>\s*<span class="fill">/, "no password line to fill");
  assert.doesNotMatch(html, /\*\*|\n#|\n- \[ \]/, "no Markdown left over");
  for (const word of FORBIDDEN) assert.doesNotMatch(html, word);
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /<style>/);
});

test("UXF-21: an account with nothing written says so instead of leaving a line to fill", () => {
  const html = handoverPackHtml(FACTS, GUIDE);
  assert.match(html, /Δεν έχει καταγραφεί ακόμη/);
  assert.doesNotMatch(html, /_{3,}/);
});

test("UXF-21 fix M1: the printed pack keeps the support line, as a ruled space to write on, and its last section points to it", () => {
  const html = handoverPackHtml(FACTS, GUIDE);
  assert.ok(html.includes("Email ή τηλέφωνο υποστήριξης:"), "the support line is printed");
  assert.equal(html.split('<span class="fill"></span>').length - 1, 1, "exactly one ruled space: the support line");
  assert.ok(html.includes("στη γραμμή υποστήριξης στην αρχή"), "the last section still points to the line");
  assert.match(PACK_PRINT_CSS, /\.fill\{[^}]*display:inline-block[^}]*min-width:60mm[^}]*border-bottom:1pt solid #000/);
});

test("UXF-21 fix M2: the text file and the printed pack hold the same content, and neither asks for a password", () => {
  const facts = { ...FACTS, accounts: FILLED_ACCOUNTS };
  const text = handoverPack(facts, GUIDE);
  const html = handoverPackHtml(facts, GUIDE);
  // Letters only: the printed list numbers come from the stylesheet, not from the text.
  const words = (source: string) => (source.match(/\p{L}+/gu) ?? []).sort();
  const htmlText = html
    .replace(/<style>[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
  assert.deepEqual(words(htmlText), words(text), "the same words in both forms");
  for (const form of [text, html]) {
    assert.doesNotMatch(form, /Γράψτε τους κωδικούς/, "no advice to write passwords on the paper");
    assert.ok(form.includes("Φυλάξτε τους κωδικούς σας σε ασφαλές μέρος"), "the checklist keeps them somewhere safe");
    assert.ok(form.split("δεν γράφεται εδώ").length - 1 >= 4, "each account says the password is not written here");
  }
  assert.ok(text.includes("Email ή τηλέφωνο υποστήριξης: ____"), "the file keeps the support line too");
});

test("UXF-21 fix L8: a ticked item prints as ticked, an open one as an empty box", () => {
  const html = handoverPackHtml(FACTS, "- [x] Έγινε\n- [ ] Δεν έγινε\n");
  assert.ok(html.includes("<li>☑ Έγινε</li>"));
  assert.ok(html.includes("<li>☐ Δεν έγινε</li>"));
});

test("UXF-21: text from the facts is escaped in the printable pack", () => {
  const html = handoverPackHtml({ ...FACTS, displayName: "Δρ. <b>Α</b> & Β" }, GUIDE);
  assert.ok(html.includes("Δρ. &lt;b&gt;Α&lt;/b&gt; &amp; Β"));
  assert.ok(!html.includes("<b>Α</b>"));
});

test("UXF-21: the print stylesheet is A4, hides the app chrome, breaks pages between parts, prints readable sizes and shows links as text", () => {
  assert.match(PACK_PRINT_CSS, /@page\s*\{[^}]*size:\s*A4/);
  assert.match(PACK_PRINT_CSS, /@media print/);
  assert.match(PACK_PRINT_CSS, /\.pack-part\s*\+\s*\.pack-part\s*\{[^}]*break-before:\s*page/);
  // The page is the pack alone: no navigation, buttons, script or other app chrome around it.
  assert.doesNotMatch(handoverPackHtml(FACTS, GUIDE), /<(nav|header|footer|button|script|iframe)/);
  assert.match(PACK_PRINT_CSS, /a\[href\][^{]*::after\s*\{[^}]*content:\s*" \(" attr\(href\) "\)"/);
  assert.match(PACK_PRINT_CSS, /break-inside:\s*avoid/);
  const sizes = [...PACK_PRINT_CSS.matchAll(/font-size:\s*([\d.]+)pt/g)].map((match) => Number(match[1]));
  assert.ok(sizes.length > 0 && sizes.every((size) => size >= 11), `every print size is at least 11 pt: ${sizes.join(", ")}`);
  assert.doesNotMatch(PACK_PRINT_CSS, /font-size:\s*[\d.]+(px|rem|em)/, "print sizes are in pt");
  const html = handoverPackHtml(FACTS, GUIDE);
  assert.equal(html.split('class="pack-part"').length - 1, 2, "the account sheet and the guide are the two parts");
  assert.ok(html.includes(PACK_PRINT_CSS));
});

test("UXF-21: the printable pack shows a link as its address in the text", () => {
  const html = handoverPackHtml(FACTS, "# Οδηγός\n\nΔείτε [τη σελίδα](https://example.com/a) και **σημαντικό**.\n");
  assert.ok(html.includes("τη σελίδα (https://example.com/a)"));
  assert.ok(html.includes("<strong>σημαντικό</strong>"));
});

test("UXF2-B12-H (B2-16): the text file is plain text, with no Markdown mark and a .txt name", () => {
  const text = handoverPack({ ...FACTS, accounts: FILLED_ACCOUNTS }, GUIDE);
  assert.doesNotMatch(text, /\*\*/, "no bold marks");
  assert.doesNotMatch(text, /#/, "no heading marks");
  assert.doesNotMatch(text, /`/, "no code marks");
  assert.doesNotMatch(text, /\n- \[[ x]\]/, "no Markdown tick boxes");
  assert.ok(text.startsWith("Παράδοση ιστότοπου: Δρ. Ελένη Ιωαννίδου\n"));
  assert.ok(handoverPackFileName("dr-x").endsWith(".txt"));
});

test("UXF2-B12-H (B2-18): the date reads day/month/year, in the text and in the print", () => {
  const facts = { ...FACTS, date: "2026-11-21" };
  assert.ok(handoverPack(facts, GUIDE).includes("Ημερομηνία: 21/11/2026\n"));
  assert.ok(handoverPackHtml(facts, GUIDE).includes("Ημερομηνία: 21/11/2026"));
  assert.doesNotMatch(handoverPack(facts, GUIDE), /2026-11-21/);
});

test("UXF2-B12-H (B2-10): the pack leaves out the guide's check date and carries no editor-language paragraph, and keeps the support line", () => {
  for (const form of [handoverPack(FACTS, GUIDE), handoverPackHtml(FACTS, GUIDE)]) {
    assert.doesNotMatch(form, /Τελευταίος έλεγχος/);
    assert.doesNotMatch(form, /Ο επεξεργαστής ανοίγει/);
    assert.ok(form.includes("Email ή τηλέφωνο υποστήριξης:"), "the support line stays");
  }
  // The repository's guide keeps its check date; only the pack drops it.
  assert.match(GUIDE, /Τελευταίος έλεγχος/);
  // The guide no longer tells the Doctor to switch the editor's language, and says the bracket-name column is true only for Excel, CSV and text.
  assert.doesNotMatch(GUIDE, /Ο επεξεργαστής ανοίγει/);
  assert.ok(GUIDE.includes("Στο Word δεν φαίνεται."));
  // Review: the verifier's exact sentence (no technical key in the Doctor's page), and the sheet named by its own heading, without English.
  assert.ok(GUIDE.includes("4. Σε Excel, CSV ή αρχείο κειμένου μην αλλάξετε τη στήλη με τα ονόματα σε αγκύλες: μέσω αυτής βρίσκουμε τις απαντήσεις σας. Στο Word δεν φαίνεται."));
  assert.doesNotMatch(GUIDE, /\(Handover pack\)|doctor\.name\.el/);
  assert.ok(GUIDE.includes("Στο φύλλο «Παράδοση ιστότοπου»"));
  assert.ok(handoverPack(FACTS, GUIDE).startsWith("Παράδοση ιστότοπου:"), "the sheet the guide names is headed so");
});
