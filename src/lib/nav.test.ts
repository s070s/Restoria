import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import contentJson from "../../content/content.json";
import doctorJson from "../../content/examples/doctor.content.json";
import { buildHeaderNav, buildLegalNav, headerCta, homeLabel, topLevelLinks, type NavItem, type NavPageInput } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { Locale } from "@/lib/types";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...segments: string[]) => fs.readFileSync(path.join(repoRoot, ...segments), "utf8");
/** Source with its comments removed, so a comment that explains history is not mistaken for code. */
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

type NavArea = "header" | "legal";
const entry = (el: string, en: string, order: number, area: NavArea = "header") => ({ label: { el, en }, order, area });

// The flat link list the header was before menu groups: link items only, without the `type` tag. The group-aware
// cases (groups, `homeLink`, generated children) are in nav-groups.test.ts.
const plainLinks = (items: readonly NavItem[]) =>
  items.flatMap((item) => (item.type === "link" ? [{ label: item.label, href: item.href, slug: item.slug }] : []));
const headerLinks = (pages: readonly NavPageInput[], routable: ReadonlySet<string>, locale: Locale = "el") =>
  plainLinks(buildHeaderNav(pages, [], routable, locale, { includeHome: false }));

/** Deliberately NOT in `order` order in the document. */
const PAGES: NavPageInput[] = [
  { slug: "home", nav: entry("Αρχική", "Home", 0) },
  { slug: "contact", nav: entry("Επικοινωνία", "Contact", 30) },
  { slug: "about", nav: entry("Ο ιατρός", "The doctor", 10) },
  { slug: "services", nav: entry("Υπηρεσίες", "Services", 20) },
  { slug: "gallery", nav: null },
  { slug: "terms", nav: entry("Όροι χρήσης", "Terms of Use", 110, "legal") },
  { slug: "privacy", nav: entry("Πολιτική απορρήτου", "Privacy Policy", 100, "legal") },
];
const ALL: ReadonlySet<string> = new Set(PAGES.map((page) => page.slug));
const slugsOf = (links: readonly { slug: string }[]) => links.map((link) => link.slug);

// --- buildHeaderNav (without groups) and buildLegalNav ------------------------------

test("header links come out in nav.order, not in the document's order", () => {
  assert.deepEqual(slugsOf(headerLinks(PAGES, ALL, "el")), ["about", "services", "contact"]);
});

test("the header never lists home, though home carries a header nav entry for the mobile sheet's label", () => {
  assert.ok(PAGES.find((page) => page.slug === "home")?.nav?.area === "header");
  assert.ok(!slugsOf(headerLinks(PAGES, ALL, "el")).includes("home"));
});

test("the legal area lists only the legal pages, in nav.order, and none of them reach the header", () => {
  assert.deepEqual(slugsOf(buildLegalNav(PAGES, ALL, "el")), ["privacy", "terms"]);
  for (const slug of ["privacy", "terms"]) assert.ok(!slugsOf(headerLinks(PAGES, ALL, "el")).includes(slug), slug);
});

test("a link carries the page's label for the locale, its locale-relative href and its slug", () => {
  assert.deepEqual(headerLinks(PAGES, ALL, "el")[0], { label: "Ο ιατρός", href: "/about", slug: "about" });
  assert.deepEqual(headerLinks(PAGES, ALL, "en")[0], { label: "The doctor", href: "/about", slug: "about" });
  // A slug with no fixed route is `/<slug>`, like the page's own canonical.
  assert.deepEqual(headerLinks(PAGES, ALL, "en")[1], { label: "Services", href: "/services", slug: "services" });
});

test("a label with no English falls back to the Greek one", () => {
  const pages = [{ slug: "services", nav: entry("Υπηρεσίες", "", 1) }];
  assert.equal(headerLinks(pages, new Set(["services"]), "en")[0].label, "Υπηρεσίες");
});

test("a page that is not routable loses its link — disabled, unserved or a legal page with no section alike", () => {
  const routable = new Set(["home", "about", "contact", "privacy"]);
  assert.deepEqual(slugsOf(headerLinks(PAGES, routable, "el")), ["about", "contact"]);
  assert.deepEqual(slugsOf(buildLegalNav(PAGES, routable, "el")), ["privacy"]);
  assert.deepEqual(headerLinks(PAGES, new Set(), "el"), []);
  assert.deepEqual(buildLegalNav(PAGES, new Set(), "el"), []);
});

test("a page with no nav entry is in no list, routable or not", () => {
  assert.ok(!slugsOf(headerLinks(PAGES, ALL, "el")).includes("gallery"), "header");
  assert.ok(!slugsOf(buildLegalNav(PAGES, ALL, "el")).includes("gallery"), "legal");
});

test("links with the same order keep the document's order", () => {
  const pages = [
    { slug: "services", nav: entry("Υπηρεσίες", "Services", 5) },
    { slug: "about", nav: entry("Ο ιατρός", "The doctor", 5) },
    { slug: "contact", nav: entry("Επικοινωνία", "Contact", 5) },
  ];
  assert.deepEqual(slugsOf(headerLinks(pages, new Set(["services", "about", "contact"]), "el")), ["services", "about", "contact"]);
});

test("a link whose label is blank in this locale is left out — an empty field omits its element", () => {
  const pages = [
    { slug: "about", nav: entry("   ", "", 1) },
    { slug: "contact", nav: entry("Επικοινωνία", "", 2) },
  ];
  assert.deepEqual(slugsOf(headerLinks(pages, new Set(["about", "contact"]), "el")), ["contact"]);
});

test("the builders do not reorder or mutate the pages they are given", () => {
  const before = JSON.stringify(PAGES);
  headerLinks(PAGES, ALL, "el");
  buildLegalNav(PAGES, ALL, "el");
  assert.equal(JSON.stringify(PAGES), before);
});

test("home listed in the legal area (nothing forbids it) links to the site root, not to an empty href", () => {
  const pages = [{ slug: "home", nav: entry("Αρχική", "Home", 1, "legal") }];
  assert.deepEqual(buildLegalNav(pages, new Set(["home"]), "el"), [{ label: "Αρχική", href: "/", slug: "home" }]);
});

// --- homeLabel --------------------------------------------------------------------

test("homeLabel is home's nav.label in the locale, whatever area that entry names", () => {
  assert.equal(homeLabel(PAGES, "el"), "Αρχική");
  assert.equal(homeLabel(PAGES, "en"), "Home");
  assert.equal(homeLabel([{ slug: "home", nav: entry("Αρχική", "", 0, "legal") }], "en"), "Αρχική");
});

test("homeLabel is empty when home has no nav entry, no label or there is no home page — the navbar then shows its neutral message", () => {
  assert.equal(homeLabel([{ slug: "home", nav: null }], "el"), "");
  assert.equal(homeLabel([{ slug: "home", nav: entry("", "", 0) }], "el"), "");
  assert.equal(homeLabel([{ slug: "about", nav: entry("Ο ιατρός", "The doctor", 1) }], "el"), "");
  assert.equal(homeLabel([], "el"), "");
});

// --- headerCta --------------------------------------------------------------------

const DOCTORANYTIME = { label: { el: "Ραντεβού", en: "Book" }, href: "https://www.doctoranytime.gr/example" };

test("headerCta resolves the call-to-action for the locale", () => {
  assert.deepEqual(headerCta(DOCTORANYTIME, "el"), { label: "Ραντεβού", href: DOCTORANYTIME.href, external: true });
  assert.equal(headerCta(DOCTORANYTIME, "en")?.label, "Book");
  assert.equal(headerCta({ label: { el: "Ραντεβού", en: "" }, href: "/order" }, "en")?.label, "Ραντεβού", "no English falls back to the Greek");
});

test("headerCta: an absolute http(s) href is external and opens in a new tab; a site path, tel: and mailto: stay in the tab", () => {
  const external = (href: string) => headerCta({ label: { el: "Κουμπί", en: "" }, href }, "el")?.external;
  assert.equal(external("https://www.doctoranytime.gr/x"), true);
  assert.equal(external("http://example.test/x"), true);
  assert.equal(external("HTTPS://EXAMPLE.TEST/X"), true);
  assert.equal(external("/order"), false);
  assert.equal(external("/services#book"), false);
  assert.equal(external("tel:+302100000000"), false);
  assert.equal(external("mailto:doctor@example.test"), false);
});

test("headerCta: no cta, or one missing its label or its link, is no button — a CTA needs both", () => {
  assert.equal(headerCta(null, "el"), null);
  assert.equal(headerCta({ label: { el: "", en: "" }, href: "/order" }, "el"), null);
  assert.equal(headerCta({ label: { el: "  ", en: "Book" }, href: "/order" }, "el"), null);
  assert.equal(headerCta({ label: { el: "Ραντεβού", en: "" }, href: "" }, "el"), null);
  assert.equal(headerCta({ label: { el: "Ραντεβού", en: "" }, href: "   " }, "el"), null);
});

test("headerCta trims the label and the link", () => {
  assert.deepEqual(headerCta({ label: { el: " Ραντεβού ", en: "" }, href: " /order " }, "el"), { label: "Ραντεβού", href: "/order", external: false });
});

// --- readers.getNav ----------------------------------------------------------------

/** A doctor-shaped document whose `pages[]` is exactly `pages`, with no menu groups and no Home link in its header (the example has both; nav-groups.test.ts covers them). */
const readersOf = (pages: unknown[]) => {
  const doc = structuredClone(doctorJson);
  return createReaders(
    parseContent({ ...doc, pages, site: { ...doc.site, header: { ...doc.site.header, groups: [], homeLink: false } } }),
    { assertSample: false },
  );
};

const prose = [{ type: "prose", props: {} }];
const page = (slug: string, sections: unknown[], nav: unknown, enabled = true) => ({ slug, enabled, sections, nav });

test("getNav builds the header, the legal row and the home label from pages[].nav, and drops every page the site does not serve", () => {
  const readers = readersOf([
    page("home", [{ type: "doctor-hero", props: {} }], entry("Αρχική", "Home", 0)),
    page("services", prose, entry("Υπηρεσίες", "Services", 20)),
    page("about", prose, entry("Ο ιατρός", "The doctor", 10)),
    page("team", prose, entry("Ομάδα", "Team", 40), false), // disabled
    page("extra", [{ type: "no-such-type", props: {} }], entry("Έξτρα", "Extra", 50)), // a type the registry lacks
    page("privacy", [{ type: "legal", props: {} }], entry("Πολιτική απορρήτου", "Privacy Policy", 100, "legal")),
    page("terms", [], entry("Όροι χρήσης", "Terms of Use", 110, "legal")), // a legal page with no section is a 404
    page("cookies", [{ type: "legal", props: {} }], entry("Cookies", "Cookies", 120, "legal"), false),
  ]);
  const el = readers.getNav("el");
  assert.deepEqual(plainLinks(el.header), [
    { label: "Ο ιατρός", href: "/about", slug: "about" },
    { label: "Υπηρεσίες", href: "/services", slug: "services" },
  ]);
  assert.ok(el.header.every((item) => item.type === "link"), "no groups here, so every header item is a link");
  assert.equal(el.homeLink, false);
  assert.deepEqual(el.legal, [{ label: "Πολιτική απορρήτου", href: "/privacy", slug: "privacy" }]);
  assert.equal(el.homeLabel, "Αρχική");
  assert.deepEqual([...el.routableSlugs].sort(), ["about", "home", "privacy", "services"]);

  const en = readers.getNav("en");
  assert.deepEqual(en.header.map((link) => link.label), ["The doctor", "Services"]);
  assert.deepEqual(en.legal.map((link) => link.label), ["Privacy Policy"]);
  assert.equal(en.homeLabel, "Home");
});

test("getNav of a document that sets no nav: an empty header and legal row, no home label — nothing falls back to built-in text", () => {
  const nav = readersOf([page("home", [{ type: "doctor-hero", props: {} }], null), page("about", prose, null)]).getNav("el");
  assert.deepEqual(nav.header, []);
  assert.deepEqual(nav.legal, []);
  assert.equal(nav.homeLabel, "");
  assert.deepEqual([...nav.routableSlugs].sort(), ["about", "home"]);
});

test("getNav().routableSlugs answers whether a page is served, which isPageEnabled cannot: a legal page with no section is enabled but not routable", () => {
  const readers = readersOf([page("home", [{ type: "doctor-hero", props: {} }], null), page("privacy", [], null)]);
  assert.equal(readers.isPageEnabled("privacy"), true);
  assert.equal(readers.getNav("el").routableSlugs.has("privacy"), false);
});

test("getNav follows a $ref: a page made of a shared block is routable and linked", () => {
  const readers = createReaders(
    parseContent({
      ...structuredClone(doctorJson),
      blocks: { body: { type: "prose", props: {} } },
      pages: [
        page("home", [{ type: "doctor-hero", props: {} }], null),
        page("about", [{ $ref: "body", mode: "synced", props: null }], entry("Ο ιατρός", "The doctor", 1)),
      ],
    }),
    { assertSample: false },
  );
  assert.deepEqual(plainLinks(readers.getNav("el").header), [{ label: "Ο ιατρός", href: "/about", slug: "about" }]);
});

test("every link of content/content.json's navigation points at a page the site serves, and the header lists home only when site.header.homeLink says so", () => {
  const readers = createReaders(parseContent(contentJson), { assertSample: false });
  // A generated child of a `source: "services"` group carries the slug `services/<slug>`: not a `pages[]` entry (so not in
  // `routableSlugs`) but a page the site serves, `readers.getServiceRoutes()` lists it.
  const servicePages = new Set(readers.getServiceRoutes().map((route) => route.slug));
  for (const locale of ["el", "en"] as Locale[]) {
    const nav = readers.getNav(locale);
    const inHeader = nav.header.flatMap((item) => (item.type === "group" ? item.children : [item]));
    for (const link of [...inHeader, ...nav.legal]) {
      assert.ok(
        nav.routableSlugs.has(link.slug) || servicePages.has(link.slug),
        `${locale}: "${link.slug}" is linked but not served (not routable, not a service page)`,
      );
      assert.ok(link.label.length > 0, `${locale}: "${link.slug}" has an empty label`);
    }
    if (!readers.getSite().header.homeLink) assert.ok(!slugsOf(inHeader).includes("home"), `${locale}: home is in the header without site.header.homeLink`);
  }
});

// --- structure --------------------------------------------------------------------

test("nav.ts holds no page list of its own, and nothing still imports the deleted constants", () => {
  // The navigation is `pages[].nav`; a hard-coded slug list is what made a doctor's
  // /services unlinkable and a client's wording unchangeable.
  for (const file of [
    ["src", "lib", "nav.ts"],
    ["src", "lib", "readers.ts"],
    ["src", "components", "layout", "site-shell.tsx"],
    ["src", "components", "layout", "navbar.tsx"],
    ["src", "components", "layout", "footer.tsx"],
  ]) {
    const source = withoutComments(read(...file));
    for (const name of ["NAV_LINKS", "LEGAL_LINKS", "enabledLinks"]) {
      assert.ok(!source.includes(name), `${file.join("/")} still uses ${name}`);
    }
  }
});

test("the navbar is a client component that takes resolved links as props and never imports content", () => {
  // navbar.tsx is "use client", so it cannot read content.json to filter itself —
  // importing it there would ship the whole document to the browser. The server
  // resolves the links (`readers.getNav`) and hands them down.
  const navbar = read("src", "components", "layout", "navbar.tsx");
  assert.ok(navbar.startsWith('"use client"'), "navbar is expected to be a client component");
  assert.ok(!navbar.includes("@/lib/content"), "navbar must not import content.json");
  assert.ok(navbar.includes("items: readonly NavItem[]"), "navbar takes its items as props");
});

test("UXF-33 (UX-009): an empty header button link follows the DoctorAnytime link; a link of its own wins; no link anywhere is no button", () => {
  const empty = { label: { el: "Ραντεβού", en: "Book" }, href: "" };
  const profile = "https://www.doctoranytime.gr/example";
  assert.deepEqual(headerCta(empty, "el", profile), { label: "Ραντεβού", href: profile, external: true });
  assert.deepEqual(headerCta({ ...empty, href: "  " }, "en", profile), { label: "Book", href: profile, external: true }, "blank is empty");
  assert.equal(headerCta({ ...empty, href: "/order" }, "el", profile)?.href, "/order", "a set link wins");
  assert.equal(headerCta(empty, "el", null), null, "nothing to follow");
  assert.equal(headerCta(empty, "el"), null, "callers that pass no profile keep the old rule");
  assert.equal(headerCta({ label: { el: "", en: "" }, href: "" }, "el", profile), null, "a button still needs its label");
  assert.equal(headerCta(empty, "el", "javascript:alert(1)"), null, "the followed link is checked like any other");
});

test("topLevelLinks (plan 42, the footer's no-JavaScript row): links, a group's own page, a page-less group's pages", () => {
  const items: NavItem[] = [
    { type: "link", label: "Αρχική", href: "/", slug: "home" },
    { type: "group", key: "about", label: "Ιατρείο", page: { href: "/about", slug: "about" }, children: [{ label: "Ο Χώρος", href: "/space", slug: "space" }] },
    { type: "group", key: "services", label: "Υπηρεσίες", children: [{ label: "Κυστεοσκόπηση", href: "/services/a", slug: "services/a" }] },
  ];
  assert.deepEqual(
    topLevelLinks(items).map((link) => link.href),
    ["/", "/about", "/services/a"],
  );
});
