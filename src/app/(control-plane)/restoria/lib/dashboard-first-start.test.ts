import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { CLIENT_BUTTON_LABEL } from "../components/client-dialog";
import { DashboardHelpDialog } from "../components/dashboard-help-dialog";
import { OnboardingBoardSection } from "../components/onboarding-board-section";
import { SitesDashboard } from "../components/sites-dashboard";
import { AttentionSection } from "../components/attention-section";
import { DASHBOARD_STYLES } from "../components/dashboard-styles";
import { TEMPLATE_DIALOG_DESCRIPTION, TEMPLATE_DIALOG_TITLE } from "../components/quickstart-dialogs";
import { ATTENTION_HEADING_ID, dashboardAttentionLine, SEE_ATTENTION_LABEL, type AttentionRow } from "./attention-copy";
import { TEMPLATE_COMMAND_LABEL } from "./quickstart-copy";
import { TOAST_SUCCESS_MS } from "@/lib/toast-rules";
import { EMPTY_SITES, NOTICE_FADE_MS, noticeFadeDelay } from "./dashboard-copy";
import { HELP_LABEL, HELP_MENU_LABEL, HELP_ROUTE, HELP_SHORTCUTS, HELP_STEPS } from "./dashboard-help";
import { BOARD_ROW_LIMIT, boardPage, type BoardRow } from "./onboarding-board";
import type { PublishOverview } from "./publish-copy";
import { FIRST_PUBLISH_LABEL, PUBLISH_LABEL, publishButtonLabel, SETTINGS_LABEL, UNPUBLISHED_INFO } from "./publish-copy";
import type { SiteSummary, TrashEntry } from "./sites";

/**
 * UXF-26 «Dashboard: the site list first, a real first start, help»: the list comes before the standing cards, the
 * empty box names a button it has, the board is limited and read on the server, notices close, «Βοήθεια» tells the
 * route, and the dashboard and «Πελάτες» have a skip link and landmarks.
 */

const ROOT = "src/app/(control-plane)/restoria";
const NOW = Date.parse("2026-11-20T12:00:00.000Z");
const dashboardSource = readFileSync(`${ROOT}/components/sites-dashboard.tsx`, "utf8") + readFileSync(`${ROOT}/components/sites-dashboard-parts.tsx`, "utf8");
const clientsSource = readFileSync(`${ROOT}/components/clients-screen-parts.tsx`, "utf8") + readFileSync(`${ROOT}/components/clients-screen.tsx`, "utf8");

afterEach(async () => {
  await setUiLanguage("el");
});

function site(slug: string): SiteSummary {
  return {
    slug,
    siteId: `id-${slug}`,
    displayName: slug,
    vertical: "doctor",
    source: { kind: "example", ref: "doctor" },
    createdAt: new Date(NOW - 60 * 60_000).toISOString(),
    updatedAt: new Date(NOW - 3 * 60_000).toISOString(),
    revision: 2,
    link: null,
    readOnly: false,
    broken: null,
  };
}

const ONE_TRASHED: TrashEntry = { entry: "dr-a--20261007T110000000Z", slug: "dr-a", displayName: "Ιατρείο Α", trashedAt: "2026-10-07T11:00:00.000Z", published: false };

function boardRow(index: number, dnsDomain: string | null = null): BoardRow {
  return { slug: `c${index}`, name: `Πελάτης ${index}`, stepId: "domain", stepTitle: "Τομέας", holder: "doctor", days: index, dnsDomain };
}

function render(props: { sites: SiteSummary[]; trash?: TrashEntry[]; overview?: PublishOverview }): string {
  return renderToStaticMarkup(createElement(SitesDashboard, { initialSites: props.sites, initialTrash: props.trash ?? [], now: NOW, ...(props.overview ? { initialOverview: props.overview } : {}) }));
}

test("R-019: the empty sentence names «Νέος πελάτης…», a button the empty box really has, and no longer promises a read-only folder", () => {
  assert.equal(EMPTY_SITES, "Δεν υπάρχει ακόμη ιστότοπος. Ξεκινήστε με «Νέος πελάτης…».");
  assert.ok(EMPTY_SITES.includes(`«${CLIENT_BUTTON_LABEL}»`), "the sentence names the client button by its label");
  const markup = render({ sites: [] });
  assert.match(markup, new RegExp(`data-start-button="client"[^>]*>${CLIENT_BUTTON_LABEL}</button>`), "the box has that button");
  assert.ok(markup.includes(`data-start-button="help"`) && markup.includes(`>${HELP_MENU_LABEL}</button>`), "«Βοήθεια…» is in the box too");
});

test("R-019: the trash is not drawn on day one; with an entry it is", () => {
  assert.doesNotMatch(render({ sites: [] }), /<section class="cp-trash"|Κάδος \(0\)/);
  assert.match(render({ sites: [], trash: [ONE_TRASHED] }), /Κάδος \(1\)/);
  assert.match(dashboardSource, /\.\.\.\(trash\.length > 0 \? \[\{ id: "trash"/, "«Περισσότερα» → «Κάδος» exists only while the trash holds something");
});

// Changed for RS-UX-REDUNDANT (RD-01): with a key saved the ⋯ menu is the one standing place of «Ρυθμίσεις δημοσίευσης…».
test("R-019: with a key saved the publish-settings line has no «Ρυθμίσεις δημοσίευσης…» button; the ⋯ menu keeps it", () => {
  const overview: PublishOverview = { settings: { configured: true, githubOrg: "org", expectedGithubLogin: null, checkedAt: null, accountCount: 1 }, sites: {} };
  const markup = render({ sites: [site("dr-a")], overview });
  const title = markup.slice(markup.indexOf('class="cp-dash-title"'), markup.indexOf("</header>"));
  assert.ok(title.includes("Κλειδί Cloudflare:"), "the status line is there");
  assert.ok(!title.includes(`>${SETTINGS_LABEL}</button>`), "and offers no button of its own");
  assert.match(dashboardSource, /{ id: "settings", label: SETTINGS_LABEL,/, "the ⋯ menu still has it");
});

// Changed for UXF3-C14-R (C1-07): the header owns the «no key» sentence, so no card repeats it under the list.
test("R-019 (review M1): with no publishing key saved the header still offers «Ρυθμίσεις δημοσίευσης…», and no card repeats the warning", () => {
  const overview: PublishOverview = { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: 0 }, sites: {} };
  const markup = render({ sites: [site("dr-a")], overview });
  const header = markup.slice(markup.indexOf('class="cp-dash-title"'), markup.indexOf("</header>"));
  assert.ok(header.includes(`>${SETTINGS_LABEL}</button>`), "the header holds the settings button");
  assert.ok(!markup.includes('class="cp-attention"'), "the header's sentence is the only one; no «Χρειάζονται προσοχή» card says it again");
});

test("R-018: the site list comes before the standing cards; the cards sit under it", () => {
  // A key that lacks permissions is a card row (UXF3-C14-R: the unsaved key is the header's sentence, not a card).
  const overview: PublishOverview = { settings: { configured: true, githubOrg: "org", expectedGithubLogin: null, checkedAt: null, accountCount: 1, keyPermissionGroups: [] }, sites: {} };
  const markup = render({ sites: [site("dr-a")], overview });
  const list = markup.indexOf('class="cp-site-list"');
  const attention = markup.indexOf('class="cp-attention"');
  assert.ok(list > 0, "the list is drawn");
  assert.ok(attention > list, "«Χρειάζονται προσοχή» (a key that lacks permissions) comes under the list");
  const header = markup.indexOf("</header>");
  assert.ok(list > header && markup.slice(header, list).indexOf("cp-attention") === -1, "nothing standing sits between the header and the list");
  assert.ok(dashboardSource.indexOf("<OnboardingBoardSection") > dashboardSource.indexOf('className="cp-site-list"'), "the board is under the list");
  assert.ok(dashboardSource.indexOf("<DomainsSection") > dashboardSource.indexOf('className="cp-site-list"'), "«Τομείς» is under the list");
});

test("R-018: the board shows at most 5 rows with the whole count; every row when asked for", () => {
  assert.equal(BOARD_ROW_LIMIT, 5);
  const rows = Array.from({ length: 7 }, (_, index) => boardRow(index, index === 6 ? "x.gr" : null));
  const limited = boardPage(rows, BOARD_ROW_LIMIT);
  assert.equal(limited.rows.length, 5);
  assert.equal(limited.total, 7);
  assert.deepEqual(
    limited.rows.map((row) => row.slug),
    ["c0", "c1", "c2", "c3", "c4"],
    "the first rows, in the board's own order",
  );
  assert.equal(limited.anyWaitingForDns, true, "a domain waiting in a row that is not drawn still offers «Έλεγχος ξανά»");
  const all = boardPage(rows, null);
  assert.equal(all.rows.length, 7);
  assert.equal(boardPage(rows.slice(0, 3), BOARD_ROW_LIMIT).rows.length, 3);
});

test("R-018 (review M4): the board section draws only the handed-over rows, says the whole count and offers «Όλα (7)»", () => {
  const rows = Array.from({ length: 7 }, (_, index) => boardRow(index));
  const markup = renderToStaticMarkup(createElement(OnboardingBoardSection, { initialBoard: boardPage(rows, BOARD_ROW_LIMIT), onOpenGuide: () => undefined }));
  assert.equal((markup.match(/data-board-slug=/g) ?? []).length, 5, "five rows are drawn");
  assert.ok(markup.includes("7 πελάτες σε παράδοση."), "the summary counts all seven");
  assert.match(markup, /<button type="button" class="cp-button cp-button-small" aria-expanded="false">Όλα \(7\)<\/button>/);
  // Nothing to expand when every row is drawn.
  const few = renderToStaticMarkup(createElement(OnboardingBoardSection, { initialBoard: boardPage(rows.slice(0, 3), BOARD_ROW_LIMIT), onOpenGuide: () => undefined }));
  assert.equal((few.match(/data-board-slug=/g) ?? []).length, 3);
  assert.ok(!few.includes("aria-expanded"), "no «Όλα» button for a board that fits");
});

test("R-018: the page hands the server-read board over, and the route answers the same page", () => {
  const page = readFileSync(`${ROOT}/page.tsx`, "utf8");
  assert.match(page, /readOnboardingBoardPage\(/);
  assert.match(page, /initialBoard=\{board\}/);
  const route = readFileSync(`${ROOT}/api/onboarding-board/route.ts`, "utf8");
  assert.match(route, /readOnboardingBoardPage\(/);
  assert.match(route, /searchParams\.get\("all"\)/);
});

test("R-117: a done action's notice goes after 6 s (the toast's time); an offer with «Επαναφορά», a running check and every refusal stay", () => {
  assert.equal(NOTICE_FADE_MS, TOAST_SUCCESS_MS);
  assert.equal(NOTICE_FADE_MS, 6000);
  assert.equal(noticeFadeDelay({ }, false), 6000);
  assert.equal(noticeFadeDelay({ undo: ONE_TRASHED }, false), null, "«Επαναφορά» must not vanish under the Owner's hand");
  assert.equal(noticeFadeDelay({}, true), null, "the key check's progress line is replaced by its next one");
  // Both the notice and the refusal have a close button; the refusal has no timer.
  assert.equal((dashboardSource.match(/className="cp-button cp-notice-close"/g) ?? []).length, 2, "a close button on the notice and on the refusal");
  assert.match(dashboardSource, /noticeFadeDelay\(notice, keyChecking\)/);
});

test("RS-UI-E01-c: a done action's notice is a toast in <main>; a refusal stands over it, and both live regions are always in the page", () => {
  const withoutStyles = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, "");
  const quiet = withoutStyles(render({ sites: [site("dr-a")] }));
  const main = (html: string) => html.slice(html.indexOf("<main "), html.indexOf("</main>"));
  assert.ok(main(quiet).includes('<div class="cp-toast-place">'), "one fixed place inside <main>");
  assert.ok(main(quiet).includes('<div role="status"></div>') && main(quiet).includes('<div role="alert"></div>'), "the empty live regions");
  assert.ok(!main(quiet).includes("kit-toast-title") && !main(quiet).includes("cp-notice kit-toast"), "no toast without a message");
  const notice = withoutStyles(renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [site("dr-a")], initialTrash: [ONE_TRASHED], now: NOW, justTrashed: ONE_TRASHED })));
  assert.match(main(notice), /<div class="cp-notice kit-toast" data-tone="ok"><svg [^>]*kit-toast-icon[^>]*>[\s\S]*?<\/svg><div class="kit-toast-body"><strong class="kit-toast-title">Έγινε<\/strong><div role="status"><span id="[^"]+">[^<]+<\/span><\/div><\/div>/);
  assert.ok(main(notice).includes('<div role="alert"></div>'), "the refusal's region waits beside it");
  // The refusal is drawn the same way and hides the notice's box while it stands over it (the server render draws no refusal, so the wiring is read).
  assert.ok(dashboardSource.includes('className={problem ? "cp-notice cp-notice-error kit-toast" : undefined} data-tone={problem ? "error" : undefined}'));
  assert.ok(dashboardSource.includes("hidden={problem !== null && notice !== null}"));
  assert.ok(dashboardSource.includes('{problem ? <strong className="kit-toast-title">{ui(TOAST_TITLES.error)}</strong> : null}'));
  assert.ok(DASHBOARD_STYLES.includes(".cp-toast-place [hidden] { display: none; }"), "the toast's display rule does not undo hidden");
  assert.match(DASHBOARD_STYLES, /\.cp-toast-place \{ position: fixed; z-index: 56;/, "above the docked trays");
});

test("RS-UI-E01: on a phone the toast stands in the page's flow, so it covers no control, and a new message is brought into view", () => {
  const phoneRules = /@media \(max-width: 767px\) \{\s*\.cp-toast-place \{ position: static;[^}]*\}[\s\S]*?\n\}/.exec(DASHBOARD_STYLES)?.[0] ?? "";
  assert.ok(phoneRules, "the phone's toast rules");
  assert.ok(DASHBOARD_STYLES.indexOf(phoneRules) > DASHBOARD_STYLES.indexOf(".cp-toast-place { position: fixed;"), "after the fixed rule, so it wins");
  // As wide as the page, the buttons under the words; no room is taken while there is no message.
  assert.ok(phoneRules.includes("gap: 0;") && phoneRules.includes("flex-wrap: wrap; width: auto; min-width: 0;"));
  assert.ok(phoneRules.includes(".cp-toast-place .kit-toast-body { flex: 1 1 calc(100% - 40px); }"));
  assert.ok(dashboardSource.includes('toastPlace.current?.scrollIntoView({ block: "nearest" });'));
  assert.ok(dashboardSource.includes('const arrivedMessage = problem ?? (notice?.checking ? "checking" : (notice?.text ?? null));'), "a running check scrolls once");
});

test("R-023: «Βοήθεια» tells the route client → site → publish → handover and the keys, in the menu, the search and the empty box", () => {
  assert.equal(HELP_ROUTE, "Πελάτης → Ιστότοπος → Δημοσίευση → Παράδοση");
  assert.deepEqual(HELP_STEPS.map((step) => step.name), ["Πελάτης", "Ιστότοπος", "Δημοσίευση", "Παράδοση"]);
  assert.ok(HELP_SHORTCUTS.some((shortcut) => shortcut.keys === "Ctrl+K"));
  assert.match(dashboardSource, /\{ id: "help", label: HELP_MENU_LABEL, separatorBefore: true, onSelect: openHelp \}/, "one entry feeds the ⋯ menu and the command search");
  // B8-26: the item opens a dialog, so it carries «…»; the dialog's own title stays «Βοήθεια».
  assert.equal(HELP_MENU_LABEL, "Βοήθεια…");
  assert.equal(HELP_LABEL, "Βοήθεια");
  const markup = renderToStaticMarkup(createElement(DashboardHelpDialog, { onClose: () => undefined }));
  for (const step of HELP_STEPS) assert.ok(markup.includes(step.name), step.name);
  assert.match(markup, /<span class="kit-keycaps cp-kbd" aria-hidden="true"><kbd class="kit-keycap">Ctrl<\/kbd><kbd class="kit-keycap">K<\/kbd><\/span>/, "the keys are drawn as key caps");
  assert.ok(markup.includes('<span class="kit-visually-hidden">Ctrl+K</span>'), "and read from the hidden text");
});

test("R-023 (review M2): the help names the button a new site has, «Πρώτη δημοσίευση…», then «Δημοσίευση»", () => {
  const publishStep = HELP_STEPS.find((step) => step.name === "Δημοσίευση");
  assert.ok(publishStep, "the publish step");
  assert.ok(publishStep.text.includes(`«${FIRST_PUBLISH_LABEL}»`), "a site not set up yet shows this label on its row");
  assert.ok(publishStep.text.includes(`«${PUBLISH_LABEL}»`), "and «Δημοσίευση» after that");
  assert.ok(publishStep.text.includes(`«${SETTINGS_LABEL}»`));
  const unpublished = { readOnly: false, broken: null };
  assert.equal(publishButtonLabel(unpublished, UNPUBLISHED_INFO), FIRST_PUBLISH_LABEL, "the row really shows it");
});

test("R-023: the help dialog and the empty box have no Greek in English", async () => {
  await setUiLanguage("en");
  assert.equal(ui(HELP_ROUTE), "Client → Site → Publish → Handover");
  const greek = /[Ͱ-Ͽἀ-῿]/;
  const strip = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ").replace(/>ΕΛ</g, "><").replace(/aria-label="ΕΛ — /g, 'aria-label="'); // the language's own letters, shown and in the name «ΕΛ — Greek» (UXF2-B7-14)
  const dialog = strip(renderToStaticMarkup(createElement(DashboardHelpDialog, { onClose: () => undefined })));
  assert.doesNotMatch(dialog, greek, "the help dialog");
  const empty = strip(render({ sites: [] }));
  assert.doesNotMatch(empty, greek, "the empty dashboard");
  assert.ok(empty.includes("No site yet. Start with “New client…”."));
});

test("R-171: the dashboard has a skip link first, a banner, a toolbar nav and a main that the link reaches", () => {
  const markup = render({ sites: [site("dr-a")] });
  const skip = markup.indexOf('class="cp-skip-link" href="#cp-content"');
  assert.ok(skip > -1, "the skip link");
  assert.ok(markup.includes(">Μετάβαση στο περιεχόμενο</a>"));
  assert.ok(skip < markup.indexOf("<header"), "the first stop of Tab");
  assert.match(markup, /<header class="cp-dash-header">/);
  assert.match(markup, /<nav class="cp-dash-actions" aria-label="Εντολές">/);
  assert.match(markup, /<main id="cp-content" tabindex="-1"/);
  assert.ok(markup.indexOf("<main") > markup.indexOf("</header>"), "the header is the page's banner, not inside the main");
  assert.ok(markup.indexOf("</main>") < markup.indexOf("<footer"), "the footer is the page's contentinfo");
});

test("R-171: «Πελάτες» has the same skip link, banner, nav and main", () => {
  assert.match(clientsSource, /<SkipLink \/>/);
  assert.match(clientsSource, /<nav className="cp-dash-actions" aria-label=\{ui\(TOOLBAR_LABEL\)\}>/);
  assert.match(clientsSource, /<main id=\{CONTENT_ID\} tabIndex=\{-1\}/);
  assert.ok(clientsSource.indexOf("</header>") < clientsSource.indexOf("<main id="), "the header is outside the main");
  assert.doesNotMatch(clientsSource, /<main className="cp-dashboard/, "the page's container is not the main any more");
});

test("UXF-24 re-review N2, N3, N5, N6: the dashboard wires the backup wait, the bulk end, the check-now line and the key check's stop", () => {
  assert.match(dashboardSource, /attentionRows\([^)]*factsReadAt\)/, "N2: the wait counts from the facts' time, not the page clock");
  assert.match(dashboardSource, /nextBackupDueAt\(/, "N2: the facts are read again when the wait ends");
  assert.match(dashboardSource, /setOverview\(nextOverview\.value\);\s*setFactsReadAt\(/, "N2: a reload moves the facts' time");
  assert.match(dashboardSource, /slug === BULK_SLUG\) setLiveBadges\(\{\}\)/, "N3: the bulk upgrade's end clears the live badges");
  assert.match(dashboardSource, /noticeAfterCheckNow\(/, "N5/N6: checkNow decides through the tested function");
  assert.match(dashboardSource, /kit-visually-hidden" role="status">\s*\{checkedSaid\}/, "N5: the answer is said by a polite hidden line");
  assert.match(dashboardSource, /stopping=\{keyStopping\}[^/]*onStop=\{stopKeyCheck\}/, "N6: the stop button gets the dashboard's keyStopping and stop");
  assert.match(dashboardSource, /setKeyStopping\(true\);\s*keyCheck\.stop\(\)/, "N6: pressing it stops the check");
  assert.match(dashboardSource, /finally \{[^}]*setKeyStopping\(false\)/, "N6: the button is ready again once the check ends");
});

// Changed for UXF3-C14-O (C1-10): the blank file has the glossary's name, «Κενό αρχείο γρήγορης έναρξης…», everywhere.
test("UXF2-B12-E (B1-04): the empty dashboard offers «Κενό αρχείο γρήγορης έναρξης…» as a fourth start, with its hint", () => {
  assert.equal(TEMPLATE_COMMAND_LABEL, "Κενό αρχείο γρήγορης έναρξης…");
  const markup = render({ sites: [] });
  const option = /<button[^>]*data-start-button="template"[^>]*>([^<]*)<\/button>/.exec(markup);
  assert.ok(option, "the empty state has a start option with id template");
  assert.equal(option[1], TEMPLATE_COMMAND_LABEL);
  assert.ok(markup.includes("Κατεβάστε το κενό αρχείο γρήγορης έναρξης που συμπληρώνει ο ιατρός."), "the hint says what it does");
  assert.match(dashboardSource, /data-start-button="template" onClick=\{\(\) => openQuickstart\("quickstartTemplate"\)\}/, "it opens the template dialog");
});

test("UXF2-B12-E review F3: the window «Κενό αρχείο γρήγορης έναρξης…» opens has the command's name and says the doctor fills it in", async () => {
  assert.equal(`${TEMPLATE_DIALOG_TITLE}…`, TEMPLATE_COMMAND_LABEL);
  // UXF3-C14-O review: the description under the title uses the blank file's name too.
  assert.equal(TEMPLATE_DIALOG_DESCRIPTION, "Κατεβάζει το κενό αρχείο, με οδηγίες, που συμπληρώνει ο ιατρός.");
  assert.match(readFileSync(`${ROOT}/components/quickstart-dialogs.tsx`, "utf8"), /title=\{TEMPLATE_DIALOG_TITLE\} description=\{TEMPLATE_DIALOG_DESCRIPTION\}/);
  await setUiLanguage("en");
  assert.equal(ui(TEMPLATE_DIALOG_TITLE), "Blank quickstart file");
  assert.equal(`${ui(TEMPLATE_DIALOG_TITLE)}…`, ui(TEMPLATE_COMMAND_LABEL));
  assert.equal(ui(TEMPLATE_DIALOG_DESCRIPTION), "Downloads the blank file, with instructions, that the doctor fills in.");
});

test("UXF2-B12-E (B1-09, B1-10): the header's key line is never a bare button; other attention rows get a count link", () => {
  const overview: PublishOverview = { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null }, sites: {} };
  const markup = render({ sites: [site("dr-a")], overview });
  const title = markup.slice(markup.indexOf('class="cp-dash-title"'), markup.indexOf("</header>"));
  assert.ok(title.includes("Κλειδί Cloudflare: δεν έχει αποθηκευτεί· χωρίς αυτό δεν γίνεται δημοσίευση ούτε αντίγραφο ασφαλείας στο GitHub."), "key missing: the sentence stays in the header (UXF3-C14-R: it names the GitHub backup too)");
  assert.ok(title.includes(`>${SETTINGS_LABEL}</button>`), "with its button");
  assert.equal(dashboardAttentionLine([]), null, "no row, no count line: the unsaved key is the sentence above, not a row");
  const twoRows: AttentionRow[] = [{ kind: "keyPermissions", missing: 1 }, { kind: "build", slug: "a", displayName: "A", problem: "failed" }];
  assert.equal(dashboardAttentionLine(twoRows), "2 θέματα χρειάζονται προσοχή:");
  assert.equal(dashboardAttentionLine([{ kind: "keyPermissions", missing: 1 }]), "1 θέμα χρειάζεται προσοχή:");
  assert.equal(SEE_ATTENTION_LABEL, "Δείτε");
  assert.match(dashboardSource, /href=\{`#\$\{ATTENTION_HEADING_ID\}`\}/, "the link goes to the card's heading");
  assert.match(dashboardSource, /getElementById\(ATTENTION_HEADING_ID\)\?\.focus\(\)/, "and moves the focus there");
  // Review F4: the heading shows where the focus landed, also after a click (`:focus`, not only `:focus-visible`).
  assert.match(DASHBOARD_STYLES, /\.cp-attention h2\[tabindex="-1"\]:focus \{ outline: 3px solid [^;]+; outline-offset: 2px; \}/);
  const card = renderToStaticMarkup(createElement(AttentionSection, { rows: [{ kind: "keyPermissions", missing: 1 }], onOpenSettings: () => {}, onRetryBuild: () => {} }));
  assert.match(card, new RegExp(`aria-labelledby="${ATTENTION_HEADING_ID}"><h2 id="${ATTENTION_HEADING_ID}" tabindex="-1">`), "the link's target is the card's own heading");
});

test("UXF2-B12-E (B2-11): «Βοήθεια» names the blank file and «Πελάτες», in both languages", async () => {
  const text = HELP_STEPS.map((step) => step.text).join(" ");
  // UXF3-C14-O review: the item's name is said once, not twice in a row.
  assert.ok(text.includes("«Κενό αρχείο γρήγορης έναρξης…» κατεβάζει το αρχείο που συμπληρώνει ο ιατρός."));
  assert.ok(text.includes("Οι επαφές και οι εργασίες κάθε πελάτη είναι στους «Πελάτες»."));
  await setUiLanguage("en");
  const english = HELP_STEPS.map((step) => ui(step.text)).join(" ");
  assert.ok(english.includes("“Blank quickstart file…” downloads the file the doctor fills in."), english);
  assert.ok(english.includes("Each client's contacts and tasks are under “Clients”."), english);
  assert.doesNotMatch(english, /\b[Cc]lick/, "the English says «Press», as the Greek says «Πατήστε»");
});

test("UXF3-C14-P (C1-17): the help names the test publish and the trash, in both languages; the «Tab» line stays", async () => {
  const text = HELP_STEPS.map((step) => step.text).join(" ");
  assert.ok(text.includes("Για δοκιμή: φτιάξτε έναν ιστότοπο από το «Παράδειγμα ιατρείου» και πατήστε «Δοκιμαστική δημοσίευση…»· μένει κρυφός από το Google."));
  assert.ok(text.includes("Ένας ιστότοπος που διαγράφετε πηγαίνει στον «Κάδο» και επανέρχεται με «Επαναφορά»."));
  assert.ok(HELP_SHORTCUTS.some((shortcut) => shortcut.keys === "Tab"));
  assert.doesNotMatch(text, /πρακτικ|practice/i);
  await setUiLanguage("en");
  const english = HELP_STEPS.map((step) => ui(step.text)).join(" ");
  assert.ok(english.includes("To try it out: make a site from the “Office example” and press “Test publish…”; it stays hidden from Google."), english);
  assert.ok(english.includes("A site you delete goes to the “Trash” and comes back with “Restore”."), english);
});

test("UXF3-C14-M (C1-06): the empty dashboard has exactly one primary «Νέος πελάτης…», the box's; the toolbar's is secondary", () => {
  const markup = render({ sites: [] }).replace(/<style[\s\S]*?<\/style>/g, "");
  assert.equal((markup.match(/cp-button-primary/g) ?? []).length, 1, "one primary button");
  // RS-UI-E04-b: the box is the kit's empty state, the other ways to start under it.
  assert.ok(markup.includes(`<div class="kit-empty"><p class="kit-empty-title">Έτοιμοι για τον πρώτο ιστότοπο</p><p class="kit-empty-text">${EMPTY_SITES}</p><div class="kit-empty-action">`), "its title and sentence");
  assert.ok(markup.indexOf('data-start-button="client"') < markup.indexOf('data-start-button="fromFile"'), "the other start options follow");
  assert.match(markup, new RegExp(`cp-button-primary"[^>]*data-start-button="client"[^>]*>${CLIENT_BUTTON_LABEL}</button>`), "it is the box's button");
  assert.match(dashboardSource, /className=\{sites\.length === 0 \? "cp-button" : "cp-button cp-button-primary"\} onClick=\{openClientForm\}/, "the toolbar's one is plain while the list is empty");
  assert.match(render({ sites: [site("dr-a")] }), /<button type="button" class="cp-button cp-button-primary">Νέος πελάτης…<\/button>/, "with a site it is the primary again");
});

test("RS-UI-E06-b: with sites listed the page has one filled button, the header's «Νέος πελάτης…»; the row's «⋯» is quiet", () => {
  const markup = render({ sites: [site("dr-a"), site("dr-b")] }).replace(/<style[\s\S]*?<\/style>/g, "");
  assert.equal((markup.match(/cp-button-primary/g) ?? []).length, 1, "one filled button");
  assert.match(markup, /<button type="button" class="cp-button cp-button-primary">Νέος πελάτης…<\/button>/);
  assert.ok(DASHBOARD_STYLES.includes(".cp-site-actions .cp-row-menu { border-color: transparent; background: transparent; }"));
});

test("UXF3-C14-M (C1-01): the site row's pill wraps inside its column instead of painting into the next one", () => {
  assert.match(DASHBOARD_STYLES, /\.cp-site-cell \.kit-pill \{[^}]*white-space: normal;[^}]*text-align: start;/);
  assert.doesNotMatch(DASHBOARD_STYLES, /minmax\(0, 0\.9fr\)/);
  // RS-UI-FIT and AUD-09-a-003: the first column keeps 16rem and the largest share, so the name, its details and the folder line never break inside a word.
  assert.match(DASHBOARD_STYLES, /\.cp-site-row \{[^}]*grid-template-columns: minmax\(16rem, 2fr\) minmax\(10rem, 1fr\) minmax\(10rem, 1fr\) auto;/);
});

test("UXF3-C14-M (C1-08): the toolbar keeps its own row above 767 px", () => {
  assert.match(DASHBOARD_STYLES, /@media \(min-width: 768px\) \{[^}]*\.cp-dash-header > \.cp-dash-actions \{ flex: 1 1 100%; \}/);
});

test("RS-UI-FIT-e: the toolbar's boxes share one height token, the search field fills the free width, and the phone and touch rules stay", () => {
  assert.match(DASHBOARD_STYLES, /\.cp-dash-header \{ --cp-bar-h: 40px;/);
  assert.match(DASHBOARD_STYLES, /\.cp-dash-header \.cp-dash-actions > :not\(dialog\) \{[^}]*height: var\(--cp-bar-h\); min-height: var\(--cp-bar-h\);/, "a dialog the toolbar holds (the Clients page's cleanup) is not made a bar tall");
  assert.doesNotMatch(DASHBOARD_STYLES, /\.cp-dash-header \.cp-dash-actions > \* \{[^}]*--cp-bar-h/);
  assert.match(DASHBOARD_STYLES, /\.cp-dash-header \.cp-dash-actions > \.admin-menu-button :is\(\.cp-button, \.admin-menu-trigger\) \{ min-height: var\(--cp-bar-h\); \}/, "a menu button's own button fills its wrapper");
  assert.match(DASHBOARD_STYLES, /\.cp-dash-header \.cp-dash-actions > \.cp-command-field \{ flex: 1 1 18rem; width: auto; min-width: 12rem; \}/);
  assert.match(DASHBOARD_STYLES, /\.cp-command-field \{[^}]*min-height: var\(--cp-bar-h, 42px\);/);
  assert.match(DASHBOARD_STYLES, /\.cp-dash-actions \{ display: flex; flex-wrap: wrap; align-items: center; gap: var\(--rs-space-2\); \}/, "the gap stays, a phone still wraps");
  // The phone rules come after the toolbar rule, so they win at equal weight.
  assert.ok(DASHBOARD_STYLES.indexOf("@media (max-width: 767px)") > DASHBOARD_STYLES.indexOf("> .cp-command-field { flex: 1 1 18rem;"));
  assert.match(DASHBOARD_STYLES, /@media \(max-width: 767px\) \{[\s\S]*\.cp-dash-header \.cp-dash-actions > \.cp-command-field \{ order: 1; flex: 1 1 100%; width: 100%; \}/);
  assert.match(DASHBOARD_STYLES, /@media \(pointer: coarse\) \{\s*\.cp-dash-header \{ --cp-bar-h: 44px; \}\s*\.cp-button, \.cp-input, \.cp-icon-button, \.cp-site-actions \.cp-row-menu \{ min-height: 44px; min-width: 44px; \}/);
});

test("RS-UI-E06-a: the dashboard has the borderless quiet weight, and a working button is not dimmed", () => {
  const busy = '[aria-busy="true"] { cursor: progress; opacity: 1; }';
  assert.ok(DASHBOARD_STYLES.includes(".cp-button-quiet { border-color: transparent; background: transparent; }"));
  assert.match(DASHBOARD_STYLES, /\.cp-button-quiet:hover \{ background: [^;]+; border-color: transparent; \}/);
  assert.ok(DASHBOARD_STYLES.includes(`.cp-button${busy}`));
  // Placed after the dimming rules, so the working button keeps full opacity.
  assert.ok(DASHBOARD_STYLES.indexOf(`.cp-button${busy}`) > DASHBOARD_STYLES.indexOf('.cp-button[aria-disabled="true"]'));
});
