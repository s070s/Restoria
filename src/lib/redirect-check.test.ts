import assert from "node:assert/strict";
import { test } from "node:test";
import { routing } from "@/i18n/routing";
import { redirectWarnings } from "./field-specs/site";
import { addPage, setPageEnabled } from "./page-ops";
import {
  CLEAN_ADDRESS_REDIRECT_LINES,
  EDITOR_PATHS,
  ignoredRedirectReason,
  liveSitePaths,
  localeLessRedirectLines,
  MAX_DYNAMIC_REDIRECTS,
  MAX_REDIRECT_LINE_LENGTH,
  MAX_STATIC_REDIRECTS,
  redirectCollisions,
  redirectLimits,
  redirectLimitWarnings,
  redirectPath,
  redirectPatternProblem,
  redirectProblem,
  redirectRule,
  redirectsRoot,
  ROOT_PATH,
  rootRedirectLine,
  SITE_FILES_PATH,
  SITE_LOCALES,
} from "./redirect-check";
import type { Content, DoctorContent } from "./schema";
import { DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";

/**
 * The live-address rule the build's redirect guard (`scripts/emit-redirects.mjs`, whose own runs are in
 * `service-routes.test.ts`), the editor's Publish gate and the warnings under the redirects list share (plan 34,
 * review round 1 of wave C): a redirect that starts at a live page is known before any build.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE) as DoctorContent;
const redirect = (from: string, to = "/el") => ({ from, to, permanent: true });
const withRedirects = (content: Content, ...from: string[]): Content => ({ ...content, redirects: from.map((path) => redirect(path)) });

test("the editor's locale list is the site's", () => {
  assert.deepEqual([...SITE_LOCALES], [...routing.locales]);
});

test("the live addresses: every enabled page and every service page, in both locales", () => {
  const live = liveSitePaths(DOCTOR);
  const enabled = DOCTOR.pages.filter((page) => page.enabled && page.slug !== "home");
  assert.ok(enabled.length > 2 && DOCTOR.practice.services.length > 0);
  for (const locale of ["el", "en"]) {
    assert.ok(live.has(`/${locale}`), "the home page is the locale's root");
    for (const page of enabled) assert.ok(live.has(`/${locale}/${page.slug}`), page.slug);
    for (const service of DOCTOR.practice.services) assert.ok(live.has(`/${locale}/services/${service.slug}`), service.slug);
  }
  assert.equal(live.size, 2 * (1 + enabled.length + DOCTOR.practice.services.length));

  // A page that is switched off, and the service pages of a site without services, are not live.
  const off = setPageEnabled(DOCTOR, enabled[0].slug, false);
  assert.ok(!liveSitePaths(off).has(`/el/${enabled[0].slug}`));
  const bare: Content = { ...DOCTOR, practice: { ...DOCTOR.practice, services: [] } };
  assert.ok(![...liveSitePaths(bare)].some((path) => path.includes("/services/")));
  assert.ok(![...liveSitePaths({ ...DOCTOR, vertical: "dentist" })].some((path) => path.includes("/services/")), "only a doctor's site has service pages");
  // The raw JSON the build script reads: a page without the key is enabled, a document without pages has none.
  assert.deepEqual([...liveSitePaths({ pages: [{ slug: "home" }, { slug: "palia", enabled: false }] }, ["el"])], ["/el"]);
  assert.equal(liveSitePaths({}).size, 0);
});

test("a redirect that starts at a live page is a collision, compared as the host reads the line", () => {
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const service = DOCTOR.practice.services[0];
  assert.deepEqual(redirectCollisions(withRedirects(DOCTOR)), []);
  assert.deepEqual(redirectCollisions(withRedirects(DOCTOR, "/el/palia-selida", "/el/services/kati-allo")), []);
  assert.deepEqual(
    redirectCollisions(withRedirects(DOCTOR, "/el/palia", `/el/${page.slug}`, "/en", `/en/services/${service.slug}`)).map((row) => [row.index, row.from]),
    [
      [1, `/el/${page.slug}`],
      [2, "/en"],
      [3, `/en/services/${service.slug}`],
    ],
  );
  // Review round 2 of wave C: a padded path used to pass as «a broken line, not this collision». It is neither
  // broken nor another path — Cloudflare's `_redirects` parser trims each line and splits it on white space, so
  // `/el/about ` is the rule for `/el/about` and takes the live page down. The pin is flipped for that reason.
  for (const padded of [` /el/${page.slug}`, `/el/${page.slug} `, `\t/el/${page.slug}\t`, `/el/${page.slug}\n`]) {
    const doc: Content = { ...DOCTOR, redirects: [{ from: padded, to: " /el ", permanent: true }] };
    assert.deepEqual(redirectCollisions(doc), [{ index: 0, from: `/el/${page.slug}`, to: "/el", over: "page", path: `/el/${page.slug}` }], JSON.stringify(padded));
  }
  assert.equal(redirectPath("  /el/x\t"), "/el/x");
  assert.equal(redirectPath(undefined), "", "the raw JSON the build reads may hold anything");
  assert.deepEqual(redirectCollisions(withRedirects(DOCTOR, `/el/${page.slug}`), ["en"]), [], "only the locales asked for");
});

test("the Publish gate names the first colliding redirect in one full sentence, and clears when either side changes", () => {
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  assert.equal(redirectProblem(DOCTOR), null);
  assert.equal(redirectProblem(withRedirects(DOCTOR, "/el/palia")), null, "an ordinary redirect blocks nothing");
  assert.equal(redirectProblem(withRedirects(DOCTOR, "", "el/x", "/el/pa lia")), null, "a half-typed row is a warning of the list, not a block");

  const one = withRedirects(DOCTOR, "/el/palia", `/el/${page.slug}`);
  assert.equal(
    redirectProblem(one),
    `Η ανακατεύθυνση από «/el/${page.slug}» ξεκινά από διεύθυνση σελίδας που λειτουργεί. Αλλάξτε την παλιά διαδρομή της ή απενεργοποιήστε τη σελίδα.`,
  );
  const two = redirectProblem(withRedirects(DOCTOR, "/en", `/el/${page.slug}`));
  assert.ok(two);
  assert.match(two, /^2 ανακατευθύνσεις ξεκινούν από διευθύνσεις σελίδων που λειτουργούν \(η πρώτη από «\/en»\)\. .+\.$/);

  assert.equal(redirectProblem(setPageEnabled(one, page.slug, false)), null, "the page switched off");
  assert.equal(redirectProblem(withRedirects(DOCTOR, "/el/palia", `/el/${page.slug}-palia`)), null, "the row changed");

  // The collision made from the Σελίδες tab: a page created at the address an existing redirect starts from.
  const stale = withRedirects(DOCTOR, "/el/nea-selida");
  assert.equal(redirectProblem(stale), null);
  assert.match(redirectProblem(addPage(stale, { slug: "nea-selida", title: "Νέα σελίδα" })) ?? "", /«\/el\/nea-selida»/);
});

test("the list's warning and the gate agree on what a live page is", () => {
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const refusal = (doc: Content) => redirectWarnings(doc).filter((warning) => warning.includes("η δημοσίευση δεν θα πετύχει"));
  // A path with white space around it is the same address to the host, so to the list and to the gate alike.
  // The same for a pattern over live pages, the editor's address, and a path the host completes with its slash.
  for (const from of ["/el", `/en/${page.slug}`, `/el/services/${DOCTOR.practice.services[0].slug}`, `/el/${page.slug} `, ` /el/${page.slug}`, `\t/en\t`, "/*", "/el/*", "/admin", `el/${page.slug}`]) {
    const doc = withRedirects(DOCTOR, from);
    assert.equal(refusal(doc).length, 1, JSON.stringify(from));
    assert.ok(refusal(doc)[0].includes(`«${from.trim()}»`), "the sentence names the address itself");
    assert.ok(redirectProblem(doc), JSON.stringify(from));
  }
  // And the other way round: «η δημοσίευση δεν θα πετύχει» is never said of a row the gate lets through.
  for (const from of ["/el/palia", "/el/palia ", `/el/${page.slug}-palia`, "el/palia", `/el/${page.slug} x`, "/palia/*", "/administrator", ""]) {
    const doc = withRedirects(DOCTOR, from);
    assert.deepEqual(refusal(doc), [], JSON.stringify(from));
    assert.equal(redirectProblem(doc), null, JSON.stringify(from));
  }
  // One list for both: the rows the list calls refused are the gate's collisions, row for row.
  const mixed = withRedirects(DOCTOR, "/el/palia", ` /el/${page.slug}`, "", "/en ", "/el/nea", "/admin/*", "/palia/*", "/en/:selida");
  assert.deepEqual(
    redirectWarnings(mixed).flatMap((warning) => (warning.includes("η δημοσίευση δεν θα πετύχει") ? [Number(warning.match(/^Ανακατεύθυνση (\d+):/)?.[1]) - 1] : [])),
    redirectCollisions(mixed).map((row) => row.index),
  );
});

test("a rule is matched as the host matches it: a catch-all over live pages and a redirect over the editor are refused", () => {
  // Review round 2 of wave C: `/*` and `/admin` passed — nothing warned and «Δημοσίευση» stayed enabled. The host
  // runs the redirects before it looks for a page, so `/*` takes every page and `/admin` the editor itself.
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const hit = (from: string) => redirectCollisions(withRedirects(DOCTOR, from)).map((row) => [row.over, row.path]);

  // `*` is anything, `:name` one path segment; the first live address the rule covers is named.
  assert.deepEqual(hit("/*"), [["page", "/el"]]);
  assert.deepEqual(hit("/el/*"), [["page", `/el/${page.slug}`]]);
  assert.deepEqual(hit("/en/:selida"), [["page", `/en/${page.slug}`]]);
  assert.deepEqual(hit("/:glossa/services/*")[0]?.[0], "page", "the service pages");
  assert.deepEqual(hit("/el/services/:x/:y"), [], "one segment per placeholder: no page is that deep");
  assert.deepEqual(hit("/palia/*"), [], "a pattern over no live address is an ordinary redirect");
  assert.deepEqual(hit("/el/pal*"), []);
  assert.deepEqual(hit(`/el/${page.slug}.html`), [], "a dot is a dot, not «any character»");

  // The editor: its own address, its preview, and a pattern over either.
  assert.deepEqual(hit("/admin"), [["editor", "/admin"]]);
  assert.deepEqual(hit("/admin/preview"), [["editor", "/admin/preview"]]);
  assert.deepEqual(hit("/admin/*"), [["editor", "/admin/preview"]]);
  assert.deepEqual(hit("/adm*"), [["editor", "/admin"]]);
  assert.deepEqual(hit("/administrator"), []);
  assert.deepEqual([...EDITOR_PATHS], ["/admin", "/admin/preview"]);

  // The host completes and cleans the old path before it matches: a missing slash, a query, a fragment, dot segments.
  for (const from of [`el/${page.slug}`, `/el/${page.slug}?x=1`, `/el/${page.slug}#meros`, `/el/./${page.slug}`, `/en/../el/${page.slug}`]) {
    assert.deepEqual(hit(from), [["page", `/el/${page.slug}`]], from);
  }
  assert.deepEqual(hit(`https://example.gr/el/${page.slug}`), [], "the host takes only a path of the site as the old address");

  // The sentences: what is covered, and the one way out (switching a page off does not help against a pattern).
  assert.equal(
    redirectProblem(withRedirects(DOCTOR, "/admin")),
    "Η ανακατεύθυνση από «/admin» καλύπτει τη διεύθυνση του επεξεργαστή («/admin»): αν δημοσιευτεί, ο επεξεργαστής δεν θα ανοίγει. Αλλάξτε την παλιά διαδρομή της.",
  );
  assert.equal(
    redirectProblem(withRedirects(DOCTOR, "/*")),
    "Η ανακατεύθυνση από «/*» καλύπτει και διευθύνσεις σελίδων που λειτουργούν, όπως την «/el». Αλλάξτε την παλιά διαδρομή της.",
  );
  assert.equal(
    redirectProblem(withRedirects(DOCTOR, "/admin", `/el/${page.slug}`)),
    "2 ανακατευθύνσεις καλύπτουν διευθύνσεις που λειτουργούν, σελίδων του ιστότοπου ή του επεξεργαστή (η πρώτη από «/admin»). Αλλάξτε τις παλιές διαδρομές τους.",
  );
  const warnings = redirectWarnings(withRedirects(DOCTOR, "/admin/*", "/en/*"));
  assert.deepEqual(warnings, [
    "Ανακατεύθυνση 1: η παλιά διαδρομή «/admin/*» καλύπτει τη διεύθυνση του επεξεργαστή («/admin/preview»), που δεν θα άνοιγε πια — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.",
    `Ανακατεύθυνση 2: η παλιά διαδρομή «/en/*» καλύπτει και τη σελίδα «/en/${page.slug}», που λειτουργεί — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.`,
  ]);
});

test("a path of any shape is judged at once: many `*`, many `:name`, a long slug", () => {
  // Review round 3 of wave C: the rule was matched with a backtracking RegExp (`.*` per `*`), so `/********!`
  // took seconds per call and ten `*` minutes — on every render of the editor frame (the row is stored content:
  // the site could not be opened again to remove it) and in the build's postbuild step.
  const slug = "a".repeat(40);
  const long: Content = {
    ...DOCTOR,
    pages: [...DOCTOR.pages, { ...DOCTOR.pages[0], slug }],
    redirects: [
      redirect(`/${"*".repeat(30)}!`),
      redirect(`/el/${"*a".repeat(12)}b`),
      redirect(`/el/${"abcdefghijklmnopqrstuvwxyz".split("").map((name) => `:${name}`).join("")}!`),
      redirect(`/${"*:x".repeat(200)}?`),
    ],
  };
  const started = performance.now();
  for (let run = 0; run < 20; run += 1) {
    assert.deepEqual(redirectCollisions(long), []);
    assert.equal(redirectProblem(long), null);
    assert.deepEqual(
      redirectWarnings(long).map((warning) => warning.slice(0, 17)),
      ["Ανακατεύθυνση 1: ", "Ανακατεύθυνση 2: ", "Ανακατεύθυνση 4: "],
      "the rows with more than one `*` are only told that the host does not apply them",
    );
  }
  const each = (performance.now() - started) / 20;
  assert.ok(each < 100, `one pass over the four rows took ${each.toFixed(1)} ms`);
});

test("the matcher reads a pattern exactly as the regular expression it replaces did", () => {
  // The old reading, kept here as the reference (safe on these short inputs): `*` → `.*`, `:name` → `[^/]+`.
  const reference = (from: string) => {
    const pattern = from
      .split("*")
      .map((part) => part.replace(/[-/\\^$+?.()|[\]{}]/g, "\\$&").replace(/:[A-Za-z]\w*/g, "[^/]+"))
      .join(".*");
    return new RegExp(`^${pattern}$`);
  };
  const patterns = [
    "/el", "/el/", "/el/*", "/*", "/*/", "/el*", "/e*l", "/*l", "/**", "/*/*", "/el/*/*", "/*el*", "/*/a*/*b", "/:a", "/:a/", "/:a/:b",
    "/el/:a", "/el/:a:b", "/:a*", "/*:a", "/:a/*/:b", "/el/ab:x", "/el/:x.html", "/el/a.c", "/el/a+c", "/el/(a)", "/el/:1a", "/el/:a-b", "/:", "/el/a:",
    "/el/abo*ut", "/el/:a/x", "/*/about", "/:a/about/*", "/el/about*", "/el/about/*", "/el//x", "/:a:b:c/about", "/el/*a*b*c", "/el/:a*:b",
  ];
  // Each the one live page of a site: `home` is at `/el`, any other slug at `/el/<slug>`.
  const slugs = ["home", "", "about", "about/", "abc", "a.c", "a+c", "(a)", "abxc", "services/x", "x.html", "/x", ":", "a:", "ab", "aXbXc", "abc/about"];
  for (const from of patterns) {
    for (const slug of slugs) {
      const path = slug === "home" ? "/el" : `/el/${slug}`;
      const taken = redirectCollisions({ pages: [{ slug, enabled: true }], redirects: [redirect(from)] }, ["el"]).some((row) => row.over === "page");
      assert.equal(taken, reference(from).test(path), `${from} over ${path}`);
    }
  }
});

test("a pattern the host drops is said under the list, and is still judged as what it spells", () => {
  assert.equal(redirectPatternProblem("/el/*"), null);
  assert.equal(redirectPatternProblem("/:a/:b/*"), null);
  assert.equal(redirectPatternProblem("/*/palia/*"), "stars");
  assert.equal(redirectPatternProblem(" /** "), "stars");
  assert.equal(redirectPatternProblem("/:a/:a"), "names");
  assert.equal(redirectPatternProblem("/:a/:ab"), null, "two names, one the start of the other");

  assert.deepEqual(redirectWarnings(withRedirects(DOCTOR, "/palia/*/*", "/:x/palia/:x", "/palia/*")), [
    "Ανακατεύθυνση 1: η παλιά διαδρομή μπορεί να έχει μόνο ένα «*» — με περισσότερα η ανακατεύθυνση δεν λειτουργεί.",
    "Ανακατεύθυνση 2: κάθε «:όνομα» της παλιάς διαδρομής πρέπει να υπάρχει μία φορά — με το ίδιο όνομα δύο φορές η ανακατεύθυνση δεν λειτουργεί.",
  ]);
  // Not a collision by itself; one that also covers a live page is refused like any other pattern.
  assert.equal(redirectProblem(withRedirects(DOCTOR, "/palia/*/*")), null);
  assert.deepEqual(redirectCollisions(withRedirects(DOCTOR, "/*/*")).map((row) => row.over), ["page"]);
});

test("a redirect over the folder of the site's own files is refused like one over the editor", () => {
  // Review round 3 of wave C: `/_next/*` covers no page and not `/admin`, so it passed the gate and the build —
  // and the host, which runs the redirects before it looks for a file, then served no script and no style sheet.
  const hit = (from: string) => redirectCollisions(withRedirects(DOCTOR, from)).map((row) => [row.over, row.path]);
  for (const from of ["/_next/*", "/_next", "/_next/", "_next/*", "/_next/static/*", "/_next/static/chunks/app/page.js", "/_next/:a/:b/:c", "/_nex*", "/_*", "/:a/static/*", "/*/chunks/*", "/*.js", "/*.css"]) {
    assert.deepEqual(hit(from), [["files", SITE_FILES_PATH]], from);
  }
  assert.equal(SITE_FILES_PATH, "/_next/");
  for (const from of ["/_nextjs", "/next/*", "/el/_next/*", "/static/*", "/palia/*.html"]) assert.deepEqual(hit(from), [], from);
  assert.deepEqual(hit("/*"), [["page", "/el"]], "a catch-all is named by the first page it takes");

  assert.equal(
    redirectProblem(withRedirects(DOCTOR, "/_next/*")),
    "Η ανακατεύθυνση από «/_next/*» καλύπτει τα αρχεία του ίδιου του ιστότοπου (φάκελος «/_next/»): αν δημοσιευτεί, οι σελίδες και ο επεξεργαστής δεν θα λειτουργούν. Αλλάξτε την παλιά διαδρομή της.",
  );
  assert.deepEqual(redirectWarnings(withRedirects(DOCTOR, "/_next/static/*")), [
    "Ανακατεύθυνση 1: η παλιά διαδρομή «/_next/static/*» καλύπτει τα αρχεία του ίδιου του ιστότοπου (φάκελος «/_next/»), χωρίς τα οποία οι σελίδες και ο επεξεργαστής δεν λειτουργούν — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.",
  ]);
});

test("the collision made later, from the Σελίδες tab, is caught for a padded path too", () => {
  // A padded row whose address is no page yet draws no warning and works as a redirect; the page created at
  // that address afterwards would redirect away from itself.
  const stale: Content = { ...DOCTOR, redirects: [redirect("/el/nea-selida ")] };
  assert.equal(redirectProblem(stale), null);
  assert.match(redirectProblem(addPage(stale, { slug: "nea-selida", title: "Νέα σελίδα" })) ?? "", /«\/el\/nea-selida»/);
});

test("SITE-07: a redirect to itself and a second row for the same old path are warned about, whatever the slash or case", () => {
  const rows = (...pairs: [string, string][]): Content => ({ ...DOCTOR, redirects: pairs.map(([from, to]) => redirect(from, to)) });
  assert.deepEqual(redirectWarnings(rows(["/old", "/old"], ["/old", "/el/contact"])), [
    "Ανακατεύθυνση 1: η παλιά και η νέα διαδρομή είναι η ίδια — η ανακατεύθυνση γυρίζει στον εαυτό της και δεν θα λειτουργήσει.",
    "Ανακατεύθυνση 2: η παλιά διαδρομή «/old» υπάρχει ήδη στην ανακατεύθυνση 1 — θα ισχύσει μόνο η πρώτη.",
  ]);
  const slashAndCase = redirectWarnings(rows(["/Old/", "/old"], ["/old", "/el/contact"]));
  assert.equal(slashAndCase.length, 2, "«/Old/» and «/old» are one address");
  assert.deepEqual(redirectWarnings(rows(["/old", "/el/contact"], ["/older", "/el/contact"])), [], "different paths say nothing");
  assert.deepEqual(redirectWarnings(rows(["/old", "https://example.gr/old"])), [], "a link to another site is not a loop");
});

test("A15: the bare address has one automatic rule, a temporary redirect to the default language's home", () => {
  assert.equal(ROOT_PATH, "/");
  assert.equal(rootRedirectLine(routing.defaultLocale), "/ /el 302");
  assert.equal(rootRedirectLine("en"), "/ /en 302", "the target follows the language it is given");
  // The line is itself a rule the host reads (two ends, no white space inside), so it never trips the checks above.
  const line = rootRedirectLine(routing.defaultLocale).split(" ");
  assert.deepEqual(redirectRule({ from: line[0], to: line[1] }), { from: "/", to: "/el" });
});

test("A15: only a complete row for / answers the bare address itself", () => {
  assert.equal(redirectsRoot({ from: "/", to: "/en" }), true);
  assert.equal(redirectsRoot({ from: " / ", to: "/en" }), true, "the host trims the line");
  assert.equal(redirectsRoot({ from: "/", to: "" }), false, "no new path: it is no rule, and the automatic line stays");
  assert.equal(redirectsRoot({ from: "/el", to: "/en" }), false);
  assert.equal(redirectsRoot({ from: "/*", to: "/en" }), false, "a pattern is judged by the collision check, not here");
  assert.equal(redirectsRoot({}), false);
  assert.equal(redirectsRoot({ from: 7, to: "/en" }), false, "the raw JSON the build reads may hold anything");
});

// ---- plan 40 A22: what the host drops for the list's size ------------------------------------------------------------

/** `count` rows `/old/<n>` → `/el`, optionally with a suffix in the old path (`/*`, `/:x`). */
const manyRows = (count: number, suffix = ""): { from: string; to: string; permanent: boolean }[] =>
  Array.from({ length: count }, (_, number) => ({ from: `/old/${number}${suffix}`, to: "/el", permanent: true }));
const withRows = (rows: { from: string; to: string; permanent?: boolean }[]): Content => ({ ...DOCTOR, redirects: rows.map((row) => ({ permanent: true, ...row })) });

test("A22: the limits are the host's, and a small list passes them all", () => {
  assert.deepEqual([MAX_STATIC_REDIRECTS, MAX_DYNAMIC_REDIRECTS, MAX_REDIRECT_LINE_LENGTH], [2000, 100, 1000]);
  assert.deepEqual(redirectLimits(withRedirects(DOCTOR)), { staticCount: 1, dynamicCount: 0, ignored: [] }, "only the automatic rule for /");
  assert.deepEqual(redirectLimits(withRedirects(DOCTOR, "/el/palia", "/palia/*", "/:a/b")), { staticCount: 2, dynamicCount: 2, ignored: [] });
  assert.deepEqual(redirectWarnings(withRedirects(DOCTOR, "/el/palia", "/palia/*")), []);
});

test("A22: the plain rules past 1999 of the site's own (the automatic rule for / is one of the 2000) are dropped, from the first one past", () => {
  const fits = redirectLimits(withRows(manyRows(1999)));
  assert.equal(fits.staticCount, 2000);
  assert.deepEqual(fits.ignored, []);
  const over = redirectLimits(withRows(manyRows(2001)));
  assert.equal(over.staticCount, 2002);
  assert.deepEqual(over.ignored, [{ index: 1999, why: "static-limit" }, { index: 2000, why: "static-limit" }], "rows 2000 and 2001");
  // A row of the site's own for / takes the automatic rule's place: 2000 rows fit again.
  const own = [{ from: "/", to: "/en" }, ...manyRows(1999)];
  assert.deepEqual(redirectLimits(withRows(own)), { staticCount: 2000, dynamicCount: 0, ignored: [] });
});

test("A22: the rules with `*` or `:name` are counted apart, and 100 of them fit", () => {
  assert.deepEqual(redirectLimits(withRows(manyRows(100, "/*"))).ignored, []);
  const over = redirectLimits(withRows([...manyRows(101, "/*"), ...manyRows(3)]));
  assert.deepEqual(over.ignored, [{ index: 100, why: "dynamic-limit" }]);
  assert.equal(over.dynamicCount, 101);
  assert.equal(over.staticCount, 4, "the plain rules are no part of that count");
  assert.deepEqual(redirectLimits(withRows(manyRows(101, "/:name"))).ignored, [{ index: 100, why: "dynamic-limit" }], "`:name` is a pattern too");
});

test("A22: a line over 1000 characters, and a path the host does not apply, are dropped and count for nothing", () => {
  const long = "x".repeat(MAX_REDIRECT_LINE_LENGTH - "/old".length - "/el".length - 5); // exactly 1000 characters in a line
  assert.deepEqual(redirectLimits(withRows([{ from: "/old", to: `/el${long}` }])).ignored, [], "1000 is allowed");
  assert.deepEqual(redirectLimits(withRows([{ from: "/old", to: `/el${long}x` }])).ignored, [{ index: 0, why: "too-long" }]);
  const dropped = redirectLimits(withRows([{ from: "/a/*/*", to: "/el" }, { from: "/:x/:x", to: "/el" }, { from: "/ok", to: "/el" }]));
  assert.deepEqual(dropped.ignored, [{ index: 0, why: "stars" }, { index: 1, why: "names" }]);
  assert.deepEqual([dropped.staticCount, dropped.dynamicCount], [2, 0], "the dropped ones are not counted");
  // A row that is no rule at all is left out by the build, never read by the host.
  assert.deepEqual(redirectLimits(withRows([{ from: "", to: "/el" }, { from: "/a b", to: "/el" }])).ignored, []);
});

test("A22: the list says each limit once, naming the first row past it, and a too-long row by its number", () => {
  const over = redirectWarnings(withRows([...manyRows(1999), { from: "/last", to: "/el" }, { from: "/more", to: "/el" }]));
  assert.deepEqual(over, [
    "Οι ανακατευθύνσεις χωρίς «*» ή «:όνομα» ξεπερνούν το όριο του διακομιστή (2000, μαζί με μία που προστίθεται μόνη της για την αρχική διεύθυνση). Από την ανακατεύθυνση 2000 και μετά (2) δεν θα λειτουργήσουν· διαγράψτε ή ενώστε μερικές.",
  ]);
  const patterns = redirectWarnings(withRows(manyRows(102, "/*")));
  assert.deepEqual(patterns, [
    "Οι ανακατευθύνσεις με «*» ή «:όνομα» ξεπερνούν το όριο του διακομιστή (100). Από την ανακατεύθυνση 101 και μετά (2) δεν θα λειτουργήσουν· αντικαταστήστε μερικές με απλές διαδρομές.",
  ]);
  const tooLong = redirectWarnings(withRows([{ from: "/ok", to: "/el" }, { from: "/old", to: `/${"y".repeat(MAX_REDIRECT_LINE_LENGTH)}` }]));
  assert.deepEqual(tooLong, ["Ανακατεύθυνση 2: οι δύο διαδρομές μαζί ξεπερνούν τους 1000 χαρακτήρες και ο διακομιστής την αγνοεί — κοντύνετέ τες."]);
  assert.deepEqual(redirectLimitWarnings(withRedirects(DOCTOR, "/el/palia")), []);
});

test("A22: it is a warning only — a list over the limits blocks neither the gate nor the build's check", () => {
  const huge = withRows([...manyRows(2100), ...manyRows(120, "/*")]);
  assert.equal(redirectProblem(huge), null);
  assert.deepEqual(redirectCollisions(huge), []);
  const kinds = new Set(redirectLimits(huge).ignored.map((row) => row.why));
  assert.deepEqual([...kinds].sort(), ["dynamic-limit", "static-limit"], "both limits are passed, and said");
});

test("A22: each reason has its own few words", () => {
  const reasons = (["static-limit", "dynamic-limit", "too-long", "stars", "names"] as const).map((why) => ignoredRedirectReason(why));
  assert.equal(new Set(reasons).size, 5);
  assert.deepEqual(reasons.slice(3), ["περισσότερα από ένα «*»", "το ίδιο «:όνομα» δύο φορές"]);
});

/**
 * The host's matching of a `_redirects` line, as Cloudflare's asset worker does it (workers-shared rules-engine:
 * every `*` is a `splat` that matches anything, the rest literal, the whole path anchored; the first line wins).
 */
function hostAnswer(lines: readonly string[], pathname: string): { to: string; status: number } | null {
  for (const line of lines) {
    const [from, to, status] = line.split(" ");
    const pattern = from.split("*").map((part) => part.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")).join("(?<splat>.*)");
    const match = new RegExp(`^${pattern}$`).exec(pathname);
    if (match) return { to: to.replace(":splat", match.groups?.splat ?? "").replace(/\/+/g, "/"), status: Number(status) };
  }
  return null;
}

test("SEO-22: every live page of the default language is also reached, with a permanent 301, from its address without a language; the home page and a site's own row are left alone", () => {
  const lines = localeLessRedirectLines(DOCTOR, "el", []);
  const enabled = DOCTOR.pages.filter((page) => page.enabled && page.slug !== "home");
  const expected = [
    ...enabled.map((page) => `/${page.slug} /el/${page.slug} 301`),
    ...DOCTOR.practice.services.map((service) => `/services/${service.slug} /el/services/${service.slug} 301`),
  ];
  assert.ok(enabled.length > 2 && DOCTOR.practice.services.length > 0);
  assert.deepEqual([...lines].sort(), expected.sort());
  for (const line of lines) assert.ok(line.length <= MAX_REDIRECT_LINE_LENGTH && line.split(" ").length === 3, line);

  const service = DOCTOR.practice.services[0].slug;
  assert.deepEqual(hostAnswer(lines, `/services/${service}`), { to: `/el/services/${service}`, status: 301 });
  assert.deepEqual(hostAnswer(lines, `/${enabled[0].slug}`), { to: `/el/${enabled[0].slug}`, status: 301 });
  for (const served of ["/", "/el", `/el/services/${service}`, `/en/services/${service}`, "/admin", "/_next/static/a.js", "/media/a.jpg", "/sitemap.xml"]) {
    assert.equal(hostAnswer(lines, served), null, `${served} is served as it is`);
  }

  // A page that is switched off is no page; a row of the site's own for the same address comes first and wins.
  const off = setPageEnabled(DOCTOR, enabled[0].slug, false);
  assert.ok(!localeLessRedirectLines(off, "el", []).some((line) => line.startsWith(`/${enabled[0].slug} `)));
  const own = localeLessRedirectLines(DOCTOR, "el", [`/${enabled[1].slug}`]);
  assert.ok(!own.some((line) => line.startsWith(`/${enabled[1].slug} `)));
  assert.equal(own.length, lines.length - 1);
  assert.deepEqual(localeLessRedirectLines({ ...DOCTOR, practice: { ...DOCTOR.practice, services: [] } }, "el", []).filter((line) => line.includes("/services/")), [], "no services, no service pages");

  // A page name the host would read as something else (white space, a pattern) or the editor's own folder is no rule.
  const odd = { ...DOCTOR, pages: [...DOCTOR.pages, ...["a b", "a*", "a:b", "admin", "api", "el", "en"].map((slug) => ({ ...DOCTOR.pages[1], slug }))] };
  assert.deepEqual(localeLessRedirectLines(odd, "el", []).sort(), [...lines].sort());
});

test("AUD-06-b-003: with the blog on, /blog and /blog/* go to the default language's blog; blog off gives none; a site row for /blog leaves only the wildcard", () => {
  const blogOn = { ...DOCTOR, blog: { enabled: true } };
  const base = localeLessRedirectLines(DOCTOR, "el", []);
  const withBlog = localeLessRedirectLines(blogOn, "el", []);
  assert.deepEqual(withBlog.slice(base.length), ["/blog /el/blog 301", "/blog/* /el/blog/:splat 301"]);
  assert.deepEqual(hostAnswer(withBlog, "/blog"), { to: "/el/blog", status: 301 });
  assert.deepEqual(hostAnswer(withBlog, "/blog/category/a"), { to: "/el/blog/category/a", status: 301 });
  assert.equal(hostAnswer(withBlog, "/el/blog"), null);

  assert.deepEqual(localeLessRedirectLines({ ...DOCTOR, blog: { enabled: false } }, "el", []), base);
  assert.deepEqual(base.filter((line) => line.startsWith("/blog")), []);

  assert.deepEqual(localeLessRedirectLines(blogOn, "el", ["/blog"]).slice(base.length), ["/blog/* /el/blog/:splat 301"]);
  assert.deepEqual(localeLessRedirectLines(blogOn, "el", ["/blog/*"]).slice(base.length), ["/blog /el/blog 301"]);
});

test("SITE-012: a trailing slash, .html and /index.html go to the clean address with a permanent 308; nothing else moves", () => {
  const cases: [string, string][] = [
    ["/el/", "/el"],
    ["/el/about/", "/el/about"],
    ["/en/services/rezum/", "/en/services/rezum"],
    ["/el.html", "/el"],
    ["/el/about.html", "/el/about"],
    ["/el/index.html", "/el"],
    ["/index.html", "/"],
    ["/admin/", "/admin"],
  ];
  for (const [from, to] of cases) assert.deepEqual(hostAnswer(CLEAN_ADDRESS_REDIRECT_LINES, from), { to, status: 308 }, from);
  for (const clean of ["/", "/el", "/el/about", "/admin", "/_next/static/chunks/app.js", "/media/services/a.jpg", "/el/sitemap.xml"]) {
    assert.equal(hostAnswer(CLEAN_ADDRESS_REDIRECT_LINES, clean), null, `${clean} is served as it is`);
  }
  for (const line of CLEAN_ADDRESS_REDIRECT_LINES) {
    assert.ok(line.length <= MAX_REDIRECT_LINE_LENGTH && line.split(" ").length === 3, line);
    assert.ok(!/\/index(\.html)?$/.test(line.split(" ")[1]),"never to /index: the host drops such a rule as a loop");
  }
});
