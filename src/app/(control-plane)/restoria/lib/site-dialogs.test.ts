import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { ClientSiteSheet } from "../components/client-dialog";
import { attachSiteRequest, createSiteRequest, fetchSites, restoreSiteRequest, trashSiteRequest, type AttachedSite } from "../components/site-api";
import {
  attachedDialogActions,
  AttachSiteDialog,
  closeRequestRun,
  DuplicateSiteDialog,
  finishRequestRun,
  idleRequestRun,
  LinkSiteDialog,
  MessageDialog,
  NewSiteDialog,
  OpenSiteDialog,
  startRequestRun,
} from "../components/site-dialogs";
import { SitesDashboard } from "../components/sites-dashboard";
import {
  BLANK_OR_EXAMPLE_LABEL,
  COPYRIGHT_NOTICE,
  EMPTY_SITES,
  LINK_DESCRIPTION,
  LINK_FOLDER_LABEL,
  NEW_SITE_MENU_LABEL,
  SITE_CARD_ACTION_LABELS,
  RELOAD_PAGE_LABEL,
  SLOW_REQUEST_MS,
  SLOW_REQUEST_NOTE,
  STUCK_REQUEST_MS,
  STUCK_REQUEST_NOTE,
  siteCardActions,
  siteFormSubmitLabel,
  slowRequestStage,
} from "./dashboard-copy";
import { EMPTY_CLIENT_FORM } from "./client-form";
import { NO_CLOUDFLARE_ACCESS_SENTENCE } from "./deploy-settings";
import {
  ATTACH_DESCRIPTION,
  ATTACH_LABEL,
  ATTACH_REQUIREMENTS,
  attachedNotice,
  badgeLabel,
  editorPublishItems,
  publishActionProblem,
  publishButtonLabel,
  publishMenuActions,
  UNPUBLISHED_INFO,
} from "./publish-copy";
import type { SiteSummary, TrashEntry } from "./sites";
import { siteSummary } from "./test-kit";

/**
 * The dashboard and the site dialogs as the server renders them (plan 34, DESIGN §2.1/§4.7, package B3): the
 * empty states, what a card offers, the dialogs' fields and sentences — and the browser-side requests
 * (`site-api`) against a stubbed `fetch`. Live focus, `showModal()` and real clicks are the browser check's.
 */

const NOW = Date.parse("2026-09-30T12:00:00.000Z");
const noop = () => {};

const site = (slug: string, overrides: Partial<SiteSummary> = {}): SiteSummary => siteSummary(slug, NOW, overrides);

const LOCAL = site("dr-a", { displayName: "Ιατρείο Α" });
const COPY = site("dr-b", { displayName: "Ιατρείο Β", source: { kind: "duplicate", ref: "dr-a" } });
const LINKED = site("dr-linked", {
  displayName: "Δρ. Συνδεδεμένος",
  source: { kind: "link", ref: "C:\\repos\\dr-linked" },
  link: { path: "C:\\repos\\dr-linked" },
  readOnly: true,
  revision: 0,
});
const BROKEN = site("broken-one", {
  siteId: "",
  source: { kind: "blank", ref: null },
  broken: "Το αρχείο στοιχείων του ιστότοπου (site.json) είναι κατεστραμμένο, οπότε ο ιστότοπος δεν ανοίγει. Μπορείτε να τον μεταφέρετε στον κάδο.",
});
const TRASHED: TrashEntry = { entry: "old-site--20260930T110000000Z", slug: "old-site", displayName: "Παλιός", trashedAt: "2026-09-30T11:00:00.000Z" };

const render = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
const count = (markup: string, needle: string) => markup.split(needle).length - 1;
/** The text of `markup` without tags (entities decoded for the quotes and ampersand the copy uses). */
const text = (markup: string) => markup.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");

/**
 * One «Νέος ιστότοπος…» button with its menu (Owner decision 2026-10-07): the ways to start, each with its
 * hint read as its description; «Νέος πελάτης…» is the top-bar button, not a menu item (RS-UX-REDUNDANT RD-02); no «Αρχείο πελάτη…» or «Προβολή φακέλου…» button and no English intake link.
 */
function assertStartMenu(markup: string) {
  assert.equal(count(markup, `aria-label="${NEW_SITE_MENU_LABEL}" aria-haspopup="menu"`), 1, "one start menu");
  assert.equal(count(markup, `>${NEW_SITE_MENU_LABEL}</button>`), 1, "the start button appears once");
  for (const label of [BLANK_OR_EXAMPLE_LABEL, LINK_FOLDER_LABEL]) {
    assert.equal(count(markup, `<span class="admin-menu-label">${label}<span`), 1, label);
  }
  assert.equal(count(markup, `<span class="admin-menu-label">Νέος πελάτης…<span`), 0, "the menu has no «Νέος πελάτης…» item");
  assert.equal(count(markup, `>Νέος πελάτης…</button>`) >= 1, true, "the top-bar button is there");
  assert.match(markup, /aria-describedby="[^"]+-hint-1"/);
  assert.doesNotMatch(markup, /Αρχείο πελάτη…|Προβολή φακέλου…|Intake import/);
}

test("the first run: one heading, the empty-state sentence with both ways to start, and an empty trash", () => {
  const markup = render(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: NOW }));
  assert.equal(count(markup, "<h1"), 1);
  assert.match(markup, /<h1 tabindex="-1">Οι ιστότοποί μου<\/h1>/);
  assert.ok(text(markup).includes(EMPTY_SITES));
  assertStartMenu(markup);
  assert.ok(!text(markup).includes("Κάδος"), "UXF-26: no trash is drawn on day one");
  assert.ok(text(markup).includes(COPYRIGHT_NOTICE), "the footer names the owner of Restoria (LICENSE)");
  assert.doesNotMatch(markup, /class="cp-cards"/);
  assert.doesNotMatch(markup, /<dialog/, "no dialog is open on arrival");
});

test("a card says what the site is, and offers what can be done with it", () => {
  const markup = render(createElement(SitesDashboard, { initialSites: [LOCAL, COPY, LINKED, BROKEN], initialTrash: [TRASHED], now: NOW }));
  const plain = text(markup);
  // Names link to the editor, except the one that cannot open.
  // Changed for UXF2-B12-F (B1-27, B1-28): the name link is no keyboard stop (the row's «Άνοιγμα» is) and carries the folder as its tooltip.
  assert.match(markup, /<a href="\/restoria\/sites\/dr-a" tabindex="-1" title="Όνομα φακέλου: dr-a">Ιατρείο Α<\/a>/);
  assert.match(markup, /<a href="\/restoria\/sites\/dr-linked" tabindex="-1" title="Όνομα φακέλου: dr-linked">Δρ. Συνδεδεμένος<\/a>/);
  assert.doesNotMatch(markup, /href="\/restoria\/sites\/broken-one"/);
  assert.ok(plain.includes(BROKEN.broken!));
  // Vertical, source (a copy names its source by display name), folder, last save; read-only badge.
  assert.ok(plain.includes("Ιατρείο · Από το παράδειγμα ιατρείου"));
  assert.ok(plain.includes("Ιατρείο · Διπλότυπο του «Ιατρείο Α»"));
  assert.ok(plain.includes("Ιατρείο · Φάκελος μόνο για ανάγνωση"));
  // Changed for UXF2-B12-F (B1-28): the folder line shows only where two listed sites share a name.
  assert.ok(!plain.includes("Όνομα φακέλου: dr-b"));
  const twins = text(render(createElement(SitesDashboard, { initialSites: [LOCAL, { ...COPY, displayName: LOCAL.displayName }], initialTrash: [], now: NOW })));
  assert.ok(twins.includes("Όνομα φακέλου: dr-a") && twins.includes("Όνομα φακέλου: dr-b"), "two sites of one name show their folders");
  assert.equal(count(plain, "Τελευταία αποθήκευση: πριν από 3 λεπτά"), 2, "the local sites (the linked and broken ones have no save)");
  assert.equal(count(plain, "Μόνο για ανάγνωση"), 1);
  // One menu per card, each with its own name; a broken site offers only the trash.
  for (const s of [LOCAL, COPY, LINKED, BROKEN]) {
    assert.equal(count(markup, `aria-label="Ενέργειες για τον ιστότοπο «${s.displayName}»"`), 1, s.slug);
  }
  assert.equal(count(markup, ">Άνοιγμα</span>"), 0, "UXF-28: the row's button opens the site, the menu does not repeat it");
  assert.equal(count(markup, ">Διπλότυπο ιστότοπου…</span>"), 3);
  assert.equal(count(markup, ">Μετονομασία…</span>"), 3);
  assert.equal(count(markup, ">Μεταφορά στον κάδο…</span>"), 4);
  // Only the linked read-only folder offers to become editable (plan 36).
  assert.equal(count(markup, ">Επεξεργασία εδώ…</span>"), 1);
  // Header actions once, the trash with its restore button named after the site.
  assertStartMenu(markup);
  assert.ok(plain.includes("Παλιός"));
  assert.ok(plain.includes("Μεταφέρθηκε στον κάδο πριν από 1 ώρα"));
  assert.match(markup, /aria-label="Επαναφορά του «Παλιός»"[^>]*>Επαναφορά<\/button>/);
  assert.doesNotMatch(plain, /Ο κάδος είναι άδειος/);
});

test("New site: name, the folder name derived from it (editable), where it starts from, and «Δημιουργία»", () => {
  const closed = render(createElement(NewSiteDialog, { open: false, sites: [], onCancel: noop, onCreated: noop }));
  assert.equal(closed, "");
  const markup = render(createElement(NewSiteDialog, { open: true, sites: [LOCAL, BROKEN], onCancel: noop, onCreated: noop }));
  assert.match(markup, /<dialog[^>]*aria-labelledby="[^"]+"[^>]*aria-describedby="[^"]+"/);
  assert.match(markup, /<h2[^>]*>Νέος ιστότοπος<\/h2>/);
  assert.match(markup, /<label[^>]*>Όνομα στη λίστα<span class="required-mark" aria-hidden="true"> \*<\/span><span class="visually-hidden"> Υποχρεωτικό<\/span><\/label><input[^>]*data-autofocus=""/);
  assert.ok(text(markup).includes("Όνομα φακέλου: —"));
  assert.match(markup, /<button type="button" class="cp-link-button"[^>]*>Αλλαγή<\/button>/);
  assert.ok(text(markup).includes("Το όνομα φακέλου δεν μπορεί να αλλάξει αργότερα."));
  assert.match(markup, /<legend>Αφετηρία<\/legend>/);
  for (const label of [
    "Παράδειγμα ιατρείου (πλήρες, με δείγματα κειμένων)",
    "Έτοιμο πρότυπο (βασικές σελίδες, κείμενα προς συμπλήρωση)",
    "Κενός ιστότοπος (αρχική και νομικές σελίδες)",
    "Διπλότυπο υπάρχοντος ιστότοπου",
  ]) {
    assert.ok(markup.includes(`<span>${label}</span>`), label);
  }
  assert.match(markup, /checked="" value="starter"/);
  assert.match(markup, />Δημιουργία<\/button>/);
  assert.match(markup, />Άκυρο<\/button>/);
  // Nothing to copy (only a broken site): the copy option is not offered.
  const nothingToCopy = render(createElement(NewSiteDialog, { open: true, sites: [BROKEN], onCancel: noop, onCreated: noop }));
  assert.ok(!nothingToCopy.includes("Διπλότυπο υπάρχοντος ιστότοπου"));
});

test("while a create or open request runs, its button keeps its label and is aria-busy with a spinner (RS-UI-E06-d)", () => {
  assert.equal(siteFormSubmitLabel("Δημιουργία", false), "Δημιουργία");
  assert.equal(siteFormSubmitLabel("Δημιουργία", true), "Δημιουργία");
  assert.equal(siteFormSubmitLabel("Άνοιγμα", true), "Άνοιγμα");
  const source = (file: string) => readFileSync(resolve("src/app/(control-plane)/restoria/components", file), "utf8").replace(/\r\n/g, "\n");
  const siteDialogs = source("site-dialogs.tsx");
  assert.equal(siteDialogs.split('aria-busy={busy || undefined} aria-disabled={busy || undefined}').length - 1, 2, "the site form's and the attach dialog's submit buttons");
  assert.ok(siteDialogs.includes("<WorkingIcon working={busy} />\n          {ui(siteFormSubmitLabel(submitLabel, busy))}"));
  assert.ok(siteDialogs.includes("<WorkingIcon working={busy} />\n            {ui(ATTACH_CONFIRM_LABEL)}"));
  const clientDialog = source("client-dialog.tsx") + source("client-dialog-parts.tsx");
  assert.ok(clientDialog.includes('aria-busy={guard.busy || undefined} aria-disabled={guard.busy || undefined}>\n        <WorkingIcon working={guard.busy} />\n        {ui(CREATE_SITE_LABEL)}'));
  assert.ok(source("brevo-key-dialog.tsx").includes('<WorkingIcon working={pending === "key"} />\n      {ui(labels.save)}'));
  for (const file of ["site-dialogs.tsx", "client-dialog.tsx"]) assert.ok(!source(file).includes("Δημιουργία…"), `${file} has no «Δημιουργία…» button label`);
});

test("a long create says it is still working after 15 s and offers a reload after 60 s, each with its English (plan 70)", async () => {
  assert.equal(SLOW_REQUEST_MS, 15_000);
  assert.equal(STUCK_REQUEST_MS, 60_000);
  assert.equal(slowRequestStage(0), "none");
  assert.equal(slowRequestStage(SLOW_REQUEST_MS - 1), "none");
  assert.equal(slowRequestStage(SLOW_REQUEST_MS), "slow");
  assert.equal(slowRequestStage(STUCK_REQUEST_MS - 1), "slow");
  assert.equal(slowRequestStage(STUCK_REQUEST_MS), "stuck");
  // The stuck note offers no «Δοκιμή ξανά»: a second request could clash with the first one's folder.
  assert.ok(!STUCK_REQUEST_NOTE.includes("Ξανά"));
  // A form that is not sending shows no note.
  const markup = render(createElement(NewSiteDialog, { open: true, sites: [], onCancel: noop, onCreated: noop }));
  assert.ok(!markup.includes(SLOW_REQUEST_NOTE) && !markup.includes(RELOAD_PAGE_LABEL));
  await setUiLanguage("en");
  try {
    for (const text of [SLOW_REQUEST_NOTE, STUCK_REQUEST_NOTE, RELOAD_PAGE_LABEL]) assert.notEqual(ui(text), text);
  } finally {
    await setUiLanguage("el");
  }
});

test("Duplicate: the name and folder start from the source, and a failed last save is said up front", () => {
  const markup = render(
    createElement(DuplicateSiteDialog, { open: true, source: LOCAL, sites: [LOCAL], onCancel: noop, onCreated: noop }),
  );
  assert.match(markup, /<h2[^>]*>Διπλότυπο του «Ιατρείο Α»<\/h2>/);
  assert.ok(text(markup).includes("ΆκυροΔημιουργία διπλότυπου"), "the main button names its result, after the cancel");
  assert.match(markup, /value="Ιατρείο Α \(διπλότυπο\)"/);
  assert.ok(text(markup).includes("Όνομα φακέλου: iatreio-a-diplotypo"));
  assert.ok(text(markup).includes("το ιστορικό εκδόσεων δεν αντιγράφεται."));
  assert.ok(!markup.includes("<legend>Αφετηρία</legend>"), "the source is fixed");
  assert.ok(!markup.includes("δεν αποθηκεύτηκαν"));
  // A second copy of the same site is not pre-named like the first, and a free name has no «already exists» hint (UXF2-B12-K).
  const firstCopy = site("dr-a-copy", { displayName: "Ιατρείο Α (διπλότυπο)" });
  const second = render(
    createElement(DuplicateSiteDialog, { open: true, source: LOCAL, sites: [LOCAL, firstCopy], onCancel: noop, onCreated: noop }),
  );
  assert.match(second, /value="Ιατρείο Α \(διπλότυπο 2\)"/);
  assert.ok(!text(second).includes("Υπάρχει ήδη ιστότοπος με αυτό το όνομα· θα ξεχωρίζει"));
  // A name already in the list gets the soft hint, read with the field and not an error (UXF2-B12-K review: the
  // «Νέος πελάτης…» sheet starts from the office's name).
  const sameName = render(
    createElement(ClientSiteSheet, { open: true, sites: [LOCAL], initialValues: { ...EMPTY_CLIENT_FORM, practiceNameEl: "Ιατρείο Α" }, onCancel: noop, onCreated: noop }),
  );
  const noticeId = /<p id="([^"]+-site-name-notice)" class="admin-dialog-hint">Υπάρχει ήδη ιστότοπος με αυτό το όνομα· θα ξεχωρίζει μόνο από το όνομα φακέλου\.<\/p>/.exec(sameName)?.[1];
  assert.ok(noticeId, "the hint under the site name");
  const nameInput = /<input id="[^"]+-site-name"[^>]*>/.exec(sameName)?.[0] ?? "";
  assert.ok(nameInput.includes(noticeId) && !nameInput.includes("aria-invalid"), nameInput);
  const unsaved = render(
    createElement(DuplicateSiteDialog, {
      open: true,
      title: "Αντίγραφο ως νέος ιστότοπος",
      unsaved: true,
      source: LOCAL,
      sites: [LOCAL],
      onCancel: noop,
      onCreated: noop,
    }),
  );
  assert.match(unsaved, /<h2[^>]*>Αντίγραφο ως νέος ιστότοπος<\/h2>/);
  assert.ok(text(unsaved).includes("Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, οπότε το διπλότυπο θα έχει την τελευταία αποθηκευμένη μορφή."));
});

test("Open read-only: the path first, with DESIGN §4.7's sentence as the description", () => {
  const markup = render(createElement(LinkSiteDialog, { open: true, sites: [], onCancel: noop, onCreated: noop }));
  assert.match(markup, /<h2[^>]*>Σύνδεση φακέλου<\/h2>/);
  assert.ok(text(markup).includes(LINK_DESCRIPTION));
  assert.match(markup, /<label[^>]*>Διαδρομή φακέλου<span class="required-mark" aria-hidden="true"> \*<\/span><span class="visually-hidden"> Υποχρεωτικό<\/span><\/label><input[^>]*data-autofocus=""/);
  assert.equal(count(markup, "data-autofocus"), 1, "only the path takes the initial focus");
  assert.match(markup, />Άνοιγμα<\/button>/);
});

const OPEN_NOW = Date.parse("2026-10-14T12:00:00.000Z");

test("Open (File menu): the other sites as links; the current one and broken ones are not", () => {
  const markup = render(
    createElement(OpenSiteDialog, { open: true, sites: [LOCAL, COPY, LINKED, BROKEN], currentSlug: "dr-b", onCancel: noop }),
  );
  assert.match(markup, /<a href="\/restoria\/sites\/dr-a" class="cp-open-name" data-autofocus="">Ιατρείο Α<\/a>/);
  assert.match(markup, /<a href="\/restoria\/sites\/dr-linked"/);
  assert.doesNotMatch(markup, /href="\/restoria\/sites\/dr-b"/);
  assert.doesNotMatch(markup, /href="\/restoria\/sites\/broken-one"/);
  assert.ok(text(markup).includes("Ιατρείο · Φάκελος μόνο για ανάγνωση · Μόνο για ανάγνωση"));
  // UXF-28: two sites with one name tell apart by the folder name.
  assert.ok(text(markup).includes("Όνομα φακέλου: dr-a") && text(markup).includes("Όνομα φακέλου: dr-linked"), "the folder name is shown");
  assert.match(markup, /<a href="\/restoria" class="admin-dialog-button cp-button-link">Οι ιστότοποί μου<\/a>/);
  // UXF-28 review: each site shows its state after its folder, the dashboard row's badge; none without the overview.
  const withState = text(
    render(
      createElement(OpenSiteDialog, {
        open: true,
        sites: [LOCAL, COPY, LINKED],
        currentSlug: "dr-x",
        infoBySlug: { "dr-b": { ...UNPUBLISHED_INFO, provisioned: true, publishedRevision: COPY.revision, lastPublishedAt: new Date(OPEN_NOW - 3 * 60 * 60_000).toISOString() } },
        now: OPEN_NOW,
        onCancel: noop,
      }),
    ),
  );
  assert.ok(withState.includes(`Όνομα φακέλου: dr-a · ${badgeLabel("local_only")}`), "a site never published says it is only on this computer");
  // Changed on purpose (UXF-24): this state is the dashboard's local guess, so its «Online» says it was not checked; UXF-24 review L2: in the dashboard's words, with the time.
  assert.ok(withState.includes("Όνομα φακέλου: dr-b · Δημοσιευμένος πριν από 3 ώρες"), "a published site says it is online, as the last publish's word");
  assert.ok(!/dr-b · Δημοσιευμένος(?! (?:\(|πριν))/.test(withState), "never the bare checked «Δημοσιευμένος» for a guess");
  assert.ok(/Όνομα φακέλου: dr-linked(?! ·)/.test(withState), "a read-only folder has no state");
  assert.ok(!text(markup).includes("Όνομα φακέλου: dr-a ·"), "without the overview no state shows");
  const alone = render(createElement(OpenSiteDialog, { open: true, sites: [LOCAL], currentSlug: "dr-a", onCancel: noop }));
  assert.ok(text(alone).includes("Δεν υπάρχει άλλος ιστότοπος στον χώρο εργασίας."));
  assert.match(alone, /data-autofocus="">Κλείσιμο<\/button>/);
  const message = render(createElement(MessageDialog, { open: true, title: "Τίτλος", message: "Μια πρόταση.", onClose: noop }));
  assert.match(message, /data-autofocus="">Κλείσιμο<\/button>/);
});

// ---------------------------------------------------------------------------------------------------------
// site-api against a stubbed fetch

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(answer: (url: string, init: RequestInit) => Response | Promise<Response>): { url: string; init: RequestInit }[] {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return answer(String(input), init);
  }) as typeof fetch;
  return calls;
}

const jsonResponse = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("site-api: a JSON body goes out as JSON, and an answer comes back as its value", async () => {
  const calls = stubFetch((url) =>
    url.endsWith("/api/sites") ? jsonResponse(201, { ok: true, site: { slug: "new-site" }, url: "/restoria/sites/new-site" }) : jsonResponse(200, { ok: true, trash: TRASHED }),
  );
  const created = await createSiteRequest({ slug: "new-site", displayName: "Νέος", source: { kind: "blank", vertical: "doctor" } });
  assert.deepEqual(created, { ok: true, value: { site: { slug: "new-site" }, url: "/restoria/sites/new-site" } });
  assert.equal(calls[0].init.method, "POST");
  assert.equal((calls[0].init.headers as Record<string, string>)["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { slug: "new-site", displayName: "Νέος", source: { kind: "blank", vertical: "doctor" } });
  const trashed = await trashSiteRequest("dr a/..");
  assert.deepEqual(trashed, { ok: true, value: TRASHED });
  assert.equal(calls[1].url, "/restoria/api/sites/dr%20a%2F..", "the folder name is one path segment");
  assert.equal(calls[1].init.method, "DELETE");
  assert.equal(calls[1].init.body, undefined);
  assert.equal((calls[1].init.headers as Record<string, string>)["Content-Type"], undefined);
});

test("site-api: a refusal reads as the route's own Greek sentence, with its code", async () => {
  stubFetch(() =>
    jsonResponse(409, { error: "exists", message: "Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «old-site». Επαναφέρετέ τον με άλλο όνομα φακέλου." }),
  );
  const refused = await restoreSiteRequest(TRASHED.entry);
  assert.deepEqual(refused, {
    ok: false,
    status: 409,
    code: "exists",
    message: "Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «old-site». Επαναφέρετέ τον με άλλο όνομα φακέλου.",
  });
  stubFetch(() => jsonResponse(403, { error: "forbidden_origin" }));
  const origin = await fetchSites();
  assert.equal(origin.ok, false);
  assert.match(!origin.ok ? origin.message : "", /δεν ήρθε από τη σελίδα του επεξεργαστή/);
});

test("site-api: no answer at all says the local editor is not running", async () => {
  stubFetch(() => {
    throw new TypeError("Failed to fetch");
  });
  const result = await fetchSites();
  assert.deepEqual(result, {
    ok: false,
    status: null,
    code: null,
    message: "Ο επεξεργαστής δεν απαντά. Αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria» και δοκιμάστε ξανά.",
  });
  stubFetch(() => new Response("<html>not json</html>", { status: 500 }));
  const html = await fetchSites();
  assert.equal(html.ok, false);
  assert.equal(!html.ok && html.code, null);
});

// ---------------------------------------------------------------------------------------------------------
// «Επεξεργασία εδώ…» (plan 36)

test("attach: only a linked folder's menu offers it, and its dialog says what happens before anything does", () => {
  assert.deepEqual(siteCardActions(LINKED), ["open", "attach", "duplicate", "exportData", "rename", "delete"]);
  assert.deepEqual(siteCardActions(LOCAL), ["open", "duplicate", "exportData", "importData", "rename", "delete"]);
  assert.deepEqual(siteCardActions({ ...LINKED, broken: "x" }), ["delete"]);
  assert.equal(SITE_CARD_ACTION_LABELS.attach, ATTACH_LABEL);
  const markup = render(createElement(AttachSiteDialog, { open: true, site: LINKED, onCancel: noop, onAttached: noop, onDoneClose: noop }));
  assert.match(markup, /<h2[^>]*>Επεξεργασία εδώ: Δρ\. Συνδεδεμένος<\/h2>/);
  const plain = text(markup);
  assert.ok(plain.includes(ATTACH_DESCRIPTION));
  assert.ok(plain.includes(ATTACH_REQUIREMENTS));
  assert.match(ATTACH_DESCRIPTION, /GitHub/);
  assert.match(ATTACH_DESCRIPTION, /2–3 λεπτά/);
  assert.match(ATTACH_DESCRIPTION, /δεν αλλάζει ποτέ/);
  assert.match(markup, /<button type="submit"[^>]*data-autofocus=""[^>]*>Σύνδεση<\/button>/);
  assert.match(markup, />Άκυρο<\/button>/);
});

test("attach: on the done dialog Esc and close stay put and only «Επεξεργασία» opens the site (CP-SITES-06)", () => {
  const attached = { site: { slug: "dr-linked" }, url: "/restoria/sites/dr-linked", repo: "s070s/dr-linked", cloudflareAccess: false } as AttachedSite;
  const calls: string[] = [];
  const actions = attachedDialogActions(attached, (done) => calls.push(`open ${done.url}`), () => calls.push("close"));
  actions.close();
  assert.deepEqual(calls, ["close"]);
  actions.open();
  assert.deepEqual(calls, ["close", "open /restoria/sites/dr-linked"]);
});

test("attach: the done dialog's close is wired to onDoneClose, its button to opening the site (CP-SITES-06)", () => {
  // The done state is internal to the component (a hook), so the wiring is pinned in its source.
  const source = readFileSync("src/app/(control-plane)/restoria/components/site-dialogs.tsx", "utf8");
  assert.match(source, /attachedDialogActions\(done, onAttached, onDoneClose\)/);
  assert.match(source, /onClose=\{actions\.close\}/);
  assert.match(source, /onClick=\{actions\.open\}/);
});

test("attach: the request goes to the site's attach route; the done notice names what stays off without Cloudflare", async () => {
  const calls = stubFetch(() =>
    jsonResponse(200, { ok: true, site: { slug: "dr-linked" }, url: "/restoria/sites/dr-linked", repo: "s070s/dr-linked", cloudflareAccess: false }),
  );
  const result = await attachSiteRequest("dr-linked");
  assert.deepEqual(result, { ok: true, value: { site: { slug: "dr-linked" }, url: "/restoria/sites/dr-linked", repo: "s070s/dr-linked", cloudflareAccess: false } });
  assert.equal(calls[0].url, "/restoria/api/sites/dr-linked/attach");
  assert.equal(calls[0].init.method, "POST");
  const without = attachedNotice({ repo: "s070s/dr-linked", cloudflareAccess: false }, NO_CLOUDFLARE_ACCESS_SENTENCE);
  assert.ok(without.startsWith("Ο ιστότοπος συνδέθηκε με το αποθετήριο s070s/dr-linked"));
  assert.ok(without.endsWith(NO_CLOUDFLARE_ACCESS_SENTENCE));
  assert.ok(!attachedNotice({ repo: "s070s/dr-linked", cloudflareAccess: true }, NO_CLOUDFLARE_ACCESS_SENTENCE).includes(NO_CLOUDFLARE_ACCESS_SENTENCE));
});

// Changed for plan 56: an attached site's menu has the domain and the handover guide too, off with the reason.
test("an attached site's card: publish, status, open, handover; set-up items gone; Cloudflare items off with the reason", () => {
  const info = { ...UNPUBLISHED_INFO, provisioned: true, url: "https://dr.gsotiro.workers.dev", repoUrl: "https://github.com/s070s/dr", publishedRevision: 2, attached: true, cloudflareProblem: NO_CLOUDFLARE_ACCESS_SENTENCE, upgradeProblem: NO_CLOUDFLARE_ACCESS_SENTENCE };
  assert.deepEqual(publishMenuActions(LOCAL, info), ["status", "rollback", "offline", "upgrade", "domain", "brevoKey", "openSite", "openRepo", "handover", "audit"]);
  for (const action of ["rollback", "offline", "upgrade", "domain", "brevoKey"] as const) assert.equal(publishActionProblem(action, info), NO_CLOUDFLARE_ACCESS_SENTENCE);
  for (const action of ["status", "openSite", "openRepo", "handover", "audit"] as const) assert.equal(publishActionProblem(action, info), null);
  assert.equal(publishButtonLabel(LOCAL, info), "Δημοσίευση");
  const editor = editorPublishItems(false, info);
  assert.deepEqual(
    editor.map((item) => [item.action, item.disabled]),
    [["publish", false], ["status", false], ["rollback", true], ["offline", true]],
  );
  const markup = render(createElement(SitesDashboard, { initialSites: [LOCAL], initialTrash: [], now: NOW, initialOverview: { settings: { configured: true, githubOrg: "o", expectedGithubLogin: "s070s", checkedAt: null, accountCount: 1 }, sites: { [LOCAL.slug]: info } } }));
  assert.ok(text(markup).includes(NO_CLOUDFLARE_ACCESS_SENTENCE), "the card says why");
  assert.match(markup, /aria-disabled="true"[^>]*>(?:<span[^>]*>[^<]*<\/span>)*<span class="admin-menu-label">Επαναφορά έκδοσης…<span id="[^"]*" class="admin-menu-hint" aria-hidden="true">/);
  assert.match(markup, /aria-disabled="true"[^>]*>(?:<span[^>]*>[^<]*<\/span>)*<span class="admin-menu-label">Αναβάθμιση μηχανής…<span id="[^"]*" class="admin-menu-hint" aria-hidden="true">/);
  assert.doesNotMatch(markup, /Επισκευή δημοσίευσης…|Πρόσκληση συνεργατών…/);
  assert.doesNotMatch(markup, /Επεξεργασία ιδιοκτήτη/, "owner editing is gone (plan 62)");
  assert.match(markup, /Σύνδεση τομέα…/);
  assert.match(markup, /Οδηγός παράδοσης…/);
});

test("UXF2 E2E gate: a dialog request guard closes at once when Esc comes after the answer, before the next render", () => {
  // The quick-start import checks a picked file by itself (UXF2-B12-C): an Esc right after the answer was remembered
  // for an answer that had already come, so the dialog stayed open.
  const run = idleRequestRun();
  assert.equal(closeRequestRun(run), true, "with no request, Esc closes at once");
  startRequestRun(run);
  assert.equal(closeRequestRun(run), false, "while the request runs, the close waits");
  assert.equal(finishRequestRun(run, false), true, "the answer closes the dialog that was asked to close");
  startRequestRun(run);
  assert.equal(finishRequestRun(run, false), false, "an answer with no close asked for keeps the dialog");
  assert.equal(closeRequestRun(run), true, "an Esc after the answer closes at once, whatever the last render said");
  startRequestRun(run);
  assert.equal(finishRequestRun(run, true), false);
  assert.equal(closeRequestRun(run), false, "while the page leaves for the new site, Esc changes nothing");
  startRequestRun(run);
  assert.equal(finishRequestRun(run, false), false, "a close asked for an earlier request is forgotten");
});

test("the create, duplicate and link form announces the first refused problem, and its error lines carry no role (AUD-12-f-001)", () => {
  const source = readFileSync("src/app/(control-plane)/restoria/components/site-dialogs.tsx", "utf8").replace(/\r\n/g, "\n");
  const refused = source.slice(source.indexOf("if (problems.length > 0) {"), source.indexOf("guard.start();"));
  assert.match(refused, /announce\(problems\[0\]\.message\);/);
  assert.ok(refused.indexOf("announce(") < refused.indexOf(".focus()"), "the message is announced before the focus moves");
  assert.doesNotMatch(source, /className="admin-dialog-error"[^>]*role=/);
  assert.doesNotMatch(source, /role="alert"[^>]*id=\{ids\.(path|name|folder|from)Error\}/);
});
