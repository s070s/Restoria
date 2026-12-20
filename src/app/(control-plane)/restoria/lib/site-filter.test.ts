import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SitesDashboard } from "../components/sites-dashboard";
import { UNPUBLISHED_INFO, type PublishOverview, type SitePublishInfo } from "./publish-copy";
import {
  filterRowShown,
  filterSites,
  MORE_SITES_LABEL,
  NO_SITE_IN_FILTER,
  pageLimitFor,
  parseSiteFilter,
  parseSiteSort,
  restoredSiteReveal,
  SITE_FILTER_LABELS,
  SITE_FILTER_TITLES,
  SITE_FILTER_MIN_SITES,
  SITE_PAGE_SIZE,
  SITE_SORT_LABELS,
  siteFilterCounts,
  siteFilterSentence,
  siteListGroup,
  siteListSearch,
  sitePageSentence,
  sortSites,
} from "./site-filter";
import { DASHBOARD_STYLES } from "../components/dashboard-styles";
import { setUiLanguage } from "@/lib/ui-text";
import type { SiteSummary } from "./sites";
import type { PublishBadge } from "../publish/types";

/**
 * «Οι ιστότοποί μου» as a list (plan 62 Phase 5): the filter chips «Όλοι · Δημοσιευμένοι · Σε εκκρεμότητα · Δεν φαίνονται στο κοινό», paging,
 * and each row's one primary action.
 */

const NOW = Date.parse("2026-10-04T12:00:00.000Z");

function site(slug: string, displayName: string, extra: Partial<SiteSummary> = {}): SiteSummary {
  return {
    slug,
    displayName,
    vertical: "doctor",
    source: { kind: "example", ref: "doctor" },
    createdAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-04T11:57:00.000Z",
    revision: 1,
    readOnly: false,
    broken: null,
    ...extra,
  } as SiteSummary;
}

const SITES = [
  site("dr-papadopoulos", "Ιατρείο Παπαδόπουλου"),
  site("dr-nikolaou", "Δρ. Νικολάου — Ουρολόγος"),
  site("dr-deigmatias", "Δρ Δειγμάτιας", { readOnly: true }),
  site("broken-one", "Χαλασμένος", { broken: "Ο φάκελος δεν διαβάζεται." }),
];

/** Six sites: the filter row shows from here (UXF2-B12-E, B1-12). */
const SIX_SITES = [...SITES, site("dr-extra-1", "Ιατρείο Ε1"), site("dr-extra-2", "Ιατρείο Ε2")];

const slugs = (sites: readonly SiteSummary[]) => sites.map((s) => s.slug);

test("each badge puts a site in exactly one group: online, something under way, or nothing online", () => {
  assert.equal(siteListGroup("online"), "live");
  for (const badge of ["building", "failed", "unpublished_changes", "older_version_online"] as const) assert.equal(siteListGroup(badge), "work", badge);
  for (const badge of ["local_only", "offline", null] as const) assert.equal(siteListGroup(badge), "local", String(badge));
});

test("the chips read each site's badge; «Όλοι» keeps every site in its order", () => {
  const badges: Record<string, PublishBadge | null> = { "dr-papadopoulos": "online", "dr-nikolaou": "failed", "dr-deigmatias": null, "broken-one": null };
  const badgeOf = (entry: SiteSummary) => badges[entry.slug];
  assert.deepEqual(slugs(filterSites(SITES, "all", badgeOf)), slugs(SITES));
  assert.deepEqual(slugs(filterSites(SITES, "live", badgeOf)), ["dr-papadopoulos"]);
  assert.deepEqual(slugs(filterSites(SITES, "work", badgeOf)), ["dr-nikolaou"]);
  assert.deepEqual(slugs(filterSites(SITES, "local", badgeOf)), ["dr-deigmatias", "broken-one"], "linked and broken folders are local");
});

test("the count line speaks only while a chip narrows the list, in full sentences", () => {
  assert.equal(siteFilterSentence(7, 7, false), "");
  assert.equal(siteFilterSentence(0, 7, true), NO_SITE_IN_FILTER);
  assert.equal(siteFilterSentence(1, 7, true), "Εμφανίζεται 1 από 7 ιστότοπους.");
  assert.equal(siteFilterSentence(3, 7, true), "Εμφανίζονται 3 από 7 ιστότοπους.");
});

test("the dashboard draws the chips and one row per site; every row that opens has «Άνοιγμα», an outline button", () => {
  const SITES = SIX_SITES;
  const info: SitePublishInfo = { ...UNPUBLISHED_INFO, provisioned: true, publishedRevision: 1 };
  const overview: PublishOverview = { settings: { configured: true, githubOrg: "o", expectedGithubLogin: "u", checkedAt: null, accountCount: null }, sites: { "dr-papadopoulos": info } };
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SITES, initialTrash: [], initialOverview: overview, now: NOW }));
  assert.match(markup, /<div role="group" aria-label="Φίλτρο" class="kit-chips">/, "the kit's chips");
  const chips = [...markup.matchAll(/<button type="button" aria-pressed="(true|false)"(?: title="[^"]*")?><span class="kit-segmented-text">([^<]+)<\/span><\/button>/g)].map((m) => [m[2], m[1]]);
  // Every chip carries its count and a name for what it holds (UXF-27); the three groups add up to «Όλοι».
  assert.deepEqual(
    chips.map(([name]) => name.replace(/\d+/, "N")),
    ["Όλοι (N)", "Δημοσιευμένοι (N)", "Σε εκκρεμότητα (N)", "Δεν φαίνονται στο κοινό (N)"],
  );
  assert.deepEqual(
    chips.map(([, pressed]) => pressed),
    ["true", "false", "false", "false"],
  );
  const counts = chips.map(([name]) => Number(/\d+/.exec(name)?.[0]));
  assert.equal(counts[0], SITES.length);
  assert.equal(counts[1] + counts[2] + counts[3], SITES.length, "every site is in exactly one group");
  assert.match(markup, /<p role="status" class="cp-muted cp-filter-status"><\/p>/, "silent until a chip narrows the list");
  assert.equal(markup.match(/<li class="cp-site-row"/g)?.length, SITES.length);
  // The row's «Άνοιγμα» is an outline button (the header's «Νέος πελάτης…» is the one filled button); a broken site has none.
  assert.match(markup, /<a class="cp-button" href="\/restoria\/sites\/dr-papadopoulos" aria-label="Άνοιγμα του «Ιατρείο Παπαδόπουλου»" title="Άνοιγμα στον επεξεργαστή">Άνοιγμα<\/a>/);
  assert.equal(markup.match(/class="cp-button" href="[^"]*" aria-label="Άνοιγμα του/g)?.length, 5);
  assert.equal(markup.match(/class="cp-button cp-button-primary" href=/g), null, "no row has a filled button");
  assert.doesNotMatch(markup, /href="\/restoria\/sites\/broken-one"/);
  // The name is a heading with the link into the editor (the e2e opens a restored site by it).
  assert.match(markup, /<h2 class="cp-site-title"><a href="\/restoria\/sites\/dr-papadopoulos" tabindex="-1" title="Όνομα φακέλου: dr-papadopoulos">Ιατρείο Παπαδόπουλου<\/a><\/h2>/);
});

test("paging: whole pages, enough to reach a given row, never fewer than already drawn", () => {
  assert.equal(SITE_PAGE_SIZE, 48);
  assert.equal(pageLimitFor(0, SITE_PAGE_SIZE), SITE_PAGE_SIZE);
  assert.equal(pageLimitFor(SITE_PAGE_SIZE - 1, SITE_PAGE_SIZE), SITE_PAGE_SIZE, "the last row of the first page");
  assert.equal(pageLimitFor(SITE_PAGE_SIZE, SITE_PAGE_SIZE), 2 * SITE_PAGE_SIZE, "the first row of the second page");
  assert.equal(pageLimitFor(500, SITE_PAGE_SIZE), 11 * SITE_PAGE_SIZE);
  assert.equal(pageLimitFor(3, 3 * SITE_PAGE_SIZE), 3 * SITE_PAGE_SIZE, "an early row keeps the pages already open");
});

test("paging: the line beside «Περισσότεροι ιστότοποι» speaks only while some matching sites are not drawn", () => {
  assert.equal(sitePageSentence(48, 48), "");
  assert.equal(sitePageSentence(20, 20), "");
  assert.equal(sitePageSentence(48, 500), "Εμφανίζονται οι πρώτοι 48 από 500 ιστότοπους.");
});

test("with many sites the dashboard draws one page of rows and offers the next", () => {
  const many = Array.from({ length: SITE_PAGE_SIZE + 5 }, (_, index) => site(`dr-${String(index).padStart(3, "0")}`, `Ιατρείο ${index}`));
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: many, initialTrash: [], now: NOW }));
  assert.equal(markup.match(/<li class="cp-site-row"/g)?.length, SITE_PAGE_SIZE, "one page of rows");
  assert.match(markup, /data-site="dr-047"/);
  assert.doesNotMatch(markup, /data-site="dr-048"/, "the next page waits for the button");
  const more = markup.match(/<p id="([^"]+)" class="cp-muted">([^<]+)<\/p><button type="button" class="cp-button" aria-describedby="\1">([^<]+)<\/button>/);
  assert.ok(more, "the sentence describes the button");
  assert.equal(more[2], sitePageSentence(SITE_PAGE_SIZE, many.length));
  assert.equal(more[3], MORE_SITES_LABEL);
  const one = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: many.slice(0, SITE_PAGE_SIZE), initialTrash: [], now: NOW }));
  assert.ok(!one.includes(MORE_SITES_LABEL), "a list that fits one page has no button");
});

test("CP2-05: a restored site that the chosen chip hides is shown under «Όλοι»; one that is not in the list asks for no focus", () => {
  const badges: Record<string, PublishBadge | null> = { "dr-papadopoulos": "online", "dr-nikolaou": null, "dr-deigmatias": null, "broken-one": null };
  const badgeOf = (entry: SiteSummary) => badges[entry.slug];
  // Under «Online» the never-published site is hidden: the chip goes back to «Όλοι» so its row can take the focus.
  assert.deepEqual(restoredSiteReveal(SITES, "dr-nikolaou", "live", badgeOf, SITE_PAGE_SIZE), { filter: "all", pageLimit: SITE_PAGE_SIZE });
  // Shown under the chip already: the chip stays.
  assert.deepEqual(restoredSiteReveal(SITES, "dr-papadopoulos", "live", badgeOf, SITE_PAGE_SIZE), { filter: "live", pageLimit: SITE_PAGE_SIZE });
  // A row on a later page opens the pages up to it, under the filter that finally shows it.
  const many = Array.from({ length: SITE_PAGE_SIZE + 5 }, (_, index) => site(`dr-${String(index).padStart(3, "0")}`, `Ιατρείο ${index}`));
  assert.deepEqual(restoredSiteReveal(many, "dr-050", "all", () => null, SITE_PAGE_SIZE), { filter: "all", pageLimit: 2 * SITE_PAGE_SIZE });
  assert.deepEqual(restoredSiteReveal(many, "dr-050", "live", () => null, SITE_PAGE_SIZE), { filter: "all", pageLimit: 2 * SITE_PAGE_SIZE }, "hidden by the chip and on page two");
  // Not in the list at all (the lists could not be read, or it was removed again): nothing to focus.
  assert.equal(restoredSiteReveal(SITES, "gone", "all", badgeOf, SITE_PAGE_SIZE), null);
});

const BADGES: Record<string, PublishBadge | null> = { "dr-papadopoulos": "online", "dr-nikolaou": "failed", "dr-deigmatias": null, "broken-one": null };
const badgeOfSite = (entry: SiteSummary) => BADGES[entry.slug];

test("UXF-27: each chip's count is what the chip shows; «Όλοι» counts every site", () => {
  assert.deepEqual(siteFilterCounts(SITES, badgeOfSite), { all: 4, live: 1, work: 1, local: 2 });
  assert.deepEqual(siteFilterCounts([], badgeOfSite), { all: 0, live: 0, work: 0, local: 0 });
  for (const filter of ["live", "work", "local"] as const) {
    assert.equal(siteFilterCounts(SITES, badgeOfSite)[filter], filterSites(SITES, filter, badgeOfSite).length, filter);
  }
});

test("UXF2-B8-B (B8-03): a hidden site is counted under «Δεν φαίνονται στο κοινό», no chip says «υπολογιστή», and the short names carry the badges' words as a tooltip", () => {
  assert.equal(siteListGroup("offline"), "local");
  assert.doesNotMatch(SITE_FILTER_LABELS.local, /υπολογιστή/);
  assert.match(SITE_FILTER_TITLES.work ?? "", /Μη δημοσιευμένες αλλαγές/);
  assert.match(SITE_FILTER_TITLES.local ?? "", /κρυφοί από το κοινό/);
});

test("UXF-27: the chips are named for what they hold, with {n} for the count", () => {
  assert.equal(SITE_FILTER_LABELS.work, "Σε εκκρεμότητα ({n})");
  assert.equal(SITE_FILTER_LABELS.local, "Δεν φαίνονται στο κοινό ({n})");
  assert.equal(SITE_FILTER_LABELS.live, "Δημοσιευμένοι ({n})");
  assert.equal(SITE_FILTER_LABELS.all, "Όλοι ({n})");
});

test("UXF-27: the chosen filter and sort go into the URL and come back out of it; a bad value is «Όλοι» / «Πρόσφατα»", () => {
  assert.equal(siteListSearch("", "work", "recent"), "?filter=work");
  assert.equal(siteListSearch("", "all", "name"), "?sort=name");
  assert.equal(siteListSearch("?filter=live&sort=state", "all", "recent"), "", "the defaults leave the URL plain");
  assert.equal(siteListSearch("?new=client&filter=live", "local", "state"), "?new=client&filter=local&sort=state", "other parameters stay");
  for (const filter of ["all", "live", "work", "local"] as const) {
    for (const sort of ["recent", "name", "state"] as const) {
      const params = new URLSearchParams(siteListSearch("", filter, sort));
      assert.equal(parseSiteFilter(params.get("filter")), filter);
      assert.equal(parseSiteSort(params.get("sort")), sort);
    }
  }
  assert.equal(parseSiteFilter("nonsense"), "all");
  assert.equal(parseSiteFilter(undefined), "all");
  assert.equal(parseSiteFilter(["work", "live"]), "all", "a repeated parameter is not a choice");
  assert.equal(parseSiteSort("nonsense"), "recent");
  assert.equal(parseSiteSort(null), "recent");
});

test("UXF-27: sort orders: recent is newest first, name is Greek alphabetical, state puts what waits first; ties keep their order", () => {
  const list = [
    site("c", "Βήτα", { updatedAt: "2026-10-01T00:00:00.000Z" }),
    site("a", "Άλφα", { updatedAt: "2026-10-03T00:00:00.000Z" }),
    site("b", "Γάμμα", { updatedAt: "2026-10-02T00:00:00.000Z" }),
    site("d", "άλφα", { updatedAt: "2026-10-04T00:00:00.000Z" }),
  ];
  const badges: Record<string, PublishBadge | null> = { a: "online", b: "failed", c: null, d: "online" };
  const badgeOf = (entry: SiteSummary) => badges[entry.slug];
  assert.deepEqual(slugs(sortSites(list, "recent", badgeOf)), ["d", "a", "b", "c"], "newest first");
  assert.deepEqual(slugs(sortSites(list, "name", badgeOf)), ["a", "d", "c", "b"], "Άλφα and άλφα tie and keep their order");
  assert.deepEqual(slugs(sortSites(list, "state", badgeOf)), ["b", "c", "a", "d"], "waiting, then local, then online");
  const byState = sortSites(list, "state", badgeOf);
  assert.deepEqual(slugs(sortSites(byState, "state", badgeOf)), slugs(byState), "sorting twice changes nothing");
  assert.deepEqual(slugs(list), ["c", "a", "b", "d"], "the input is not changed");
  assert.deepEqual(Object.values(SITE_SORT_LABELS), ["Πρόσφατα", "Όνομα", "Κατάσταση"]);
});

test("UXF-27: a restored site's row is found in the sorted list, so its page is the one drawn", () => {
  const many = Array.from({ length: SITE_PAGE_SIZE + 5 }, (_, index) => {
    const name = `Ιατρείο ${String(index).padStart(3, "0")}`;
    return site(`dr-${String(index).padStart(3, "0")}`, name, { updatedAt: `2026-10-01T00:${String(index).padStart(2, "0")}:00.000Z` });
  });
  // By name dr-000 is first; newest first it is the last row, on page two.
  assert.deepEqual(restoredSiteReveal(many, "dr-000", "all", () => null, SITE_PAGE_SIZE, "name"), { filter: "all", pageLimit: SITE_PAGE_SIZE });
  assert.deepEqual(restoredSiteReveal(many, "dr-000", "all", () => null, SITE_PAGE_SIZE, "recent"), { filter: "all", pageLimit: 2 * SITE_PAGE_SIZE });
});

test("UXF-27: the dashboard opens on the filter and sort the URL named, with a sort select; an empty filter says so once", () => {
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SITES, initialTrash: [], now: NOW, initialFilter: "live", initialSort: "name" }));
  assert.match(markup, /<label[^>]*>Ταξινόμηση<\/label>/);
  assert.match(markup, /<option value="name" selected="">Όνομα<\/option>/, "the chosen sort is selected");
  assert.match(markup, /aria-pressed="true"><span class="kit-segmented-text">Δημοσιευμένοι \(\d+\)/, "the chosen chip is pressed");
  // Nothing is online here: the sentence is in the status region and not repeated in a box.
  assert.equal(markup.split(NO_SITE_IN_FILTER).length - 1, 1, "said once");
  assert.match(markup, /<p role="status" class="cp-muted cp-filter-status">Κανένας ιστότοπος σε αυτό το φίλτρο\.<\/p>/);
  assert.match(markup, /Εμφάνιση όλων/, "the way out stays");
  // RS-UI-E04-b: the box under it is the kit's empty state.
  assert.ok(markup.includes('<p class="kit-empty-title">Τίποτα σε αυτό το φίλτρο</p><p class="kit-empty-text">Δείτε όλους τους ιστοτόπους με «Εμφάνιση όλων».</p><div class="kit-empty-action"><button type="button" class="cp-button">Εμφάνιση όλων</button></div>'), "the empty filter's block");
});

test("UXF-27: the chips and the sort are English in English", async () => {
  await setUiLanguage("en");
  try {
    const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SIX_SITES, initialTrash: [], now: NOW }));
    assert.match(markup, /Pending \(\d+\)/);
    assert.match(markup, /Not visible to the public \(\d+\)/);
    assert.match(markup, /<label[^>]*>Sort<\/label>/);
    for (const text of ["Recent", "Name", "Status"]) assert.ok(markup.includes(`>${text}</option>`), text);
  } finally {
    await setUiLanguage("el");
  }
});

test("UXF-27: on a phone the header keeps one order: title, search (full width, with its words), the primary button, the rest", () => {
  const phone = DASHBOARD_STYLES.slice(DASHBOARD_STYLES.lastIndexOf("@media (max-width: 767px)"));
  assert.match(phone, /\.cp-dash-header \.cp-dash-actions > \* \{ order: 3; \}/);
  assert.match(phone, /\.cp-dash-header \.cp-dash-actions > \.cp-command-field \{[^}]*order: 1;[^}]*width: 100%/);
  assert.match(phone, /\.cp-dash-header \.cp-dash-actions > \.cp-button-primary \{[^}]*order: 2;/);
  assert.doesNotMatch(phone, /\.cp-command-text, \.cp-kbd \{ display: none; \}/, "the search keeps its words on a phone");
});

test("UXF2-B12-E (B1-12): the filter and sort row shows from six sites up, or while a filter, a sort or a list narrows the view", () => {
  assert.equal(SITE_FILTER_MIN_SITES, 6);
  assert.equal(filterRowShown(5), false);
  assert.equal(filterRowShown(6), true);
  assert.equal(filterRowShown(2, true), true, "a narrowed list always keeps its way out");
  const few = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SITES, initialTrash: [], now: NOW }));
  assert.doesNotMatch(few, /class="cp-filter"/, "four sites: no chips, no sort");
  const six = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SIX_SITES, initialTrash: [], now: NOW }));
  assert.match(six, /class="cp-filter"/, "six sites: the chips and the sort");
  const narrowed = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SITES, initialTrash: [], now: NOW, initialFilter: "live" }));
  assert.match(narrowed, /class="cp-filter"/, "a filter from the address keeps the chips even with four sites");
});

test("UXF2-B12-E (B1-11): on a phone the chips are one row that scrolls inside its own box, the sort stays on the line, language and theme sit under the title", () => {
  const phone = DASHBOARD_STYLES.slice(DASHBOARD_STYLES.lastIndexOf("@media (max-width: 767px)"));
  assert.match(phone, /\.cp-filter \.kit-chips \{[^}]*flex-wrap: nowrap;[^}]*overflow-x: auto;/);
  // Review F5: the scroll box clips what overflows it, so it leaves room for a chip's focus ring (3 px, 2 px out).
  assert.match(phone, /\.cp-filter \.kit-chips \{[^}]*overflow-x: auto;[^}]*padding: 5px;/);
  assert.match(phone, /\.cp-filter \.cp-sort-field \{[^}]*flex: none;/);
  assert.match(DASHBOARD_STYLES, /\.cp-dash-prefs \{ display: flex;/);
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: SITES, initialTrash: [], now: NOW }));
  const nav = /<nav class="cp-dash-actions".*?<\/nav>/.exec(markup)?.[0] ?? "";
  assert.ok(!nav.includes('class="cp-dash-prefs"'), "the pair is outside the command toolbar");
  // Review F2: the pair is drawn under the title because it comes there in the page, so Tab and a screen reader meet it
  // where it is seen; no CSS `order` moves it or the toolbar.
  const prefs = markup.indexOf('class="cp-dash-prefs"');
  assert.ok(prefs > markup.indexOf("</h1>") && prefs < markup.indexOf('<nav class="cp-dash-actions"'), "after the title, before the toolbar");
  assert.doesNotMatch(DASHBOARD_STYLES, /\.cp-dash-prefs \{[^}]*order:/);
  assert.doesNotMatch(phone, /\.cp-dash-header \.cp-dash-actions \{[^}]*order:/);
});
