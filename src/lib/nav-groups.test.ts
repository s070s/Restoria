import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  buildFooterNav,
  buildHeaderNav,
  buildLegalNav,
  homeLabel,
  mobileNavItems,
  navHref,
  type NavGroupInput,
  type NavItem,
  type NavLink,
  type NavPageInput,
} from "@/lib/nav";
import { groupContaining, isGroupActive, isLinkActive } from "@/lib/nav-active";
import { createReaders } from "@/lib/readers";
import { ContentSchema, parseContent } from "@/lib/schema";
import { ROUTE_PATH, routePath } from "@/lib/seo";

// ---------------------------------------------------------------------------------------------
// 1. The pure builders — inline fixtures, so this file passes on any vertical's content.json.
// ---------------------------------------------------------------------------------------------
const L = (el: string, en = "") => ({ el, en });
const nav = (label: ReturnType<typeof L>, order: number, group: string | null = null, area: "header" | "legal" = "header") => ({
  label,
  order,
  area,
  group,
});

const groups: NavGroupInput[] = [
  { key: "about", label: L("Σχετικά με τον Ιατρό", "About the doctor"), order: 1 },
  { key: "services", label: L("Υπηρεσίες", "Services"), order: 2 },
];
const pages: NavPageInput[] = [
  { slug: "home", nav: nav(L("Αρχική", "Home"), 0) },
  { slug: "about", nav: nav(L("Ο Ιατρός", "The doctor"), 1, "about") },
  { slug: "gallery", nav: nav(L("Ο Χώρος", "The practice"), 2, "about") },
  { slug: "services", nav: nav(L("Όλες οι υπηρεσίες", "All services"), 0, "services") },
  { slug: "consultation", nav: nav(L("Ιατρική εξέταση", "Consultation"), 1, "services") },
  { slug: "cystoscopy", nav: nav(L("Κυστεοσκόπηση"), 2, "services") },
  { slug: "contact", nav: nav(L("Επικοινωνία", "Contact"), 3) },
  { slug: "privacy", nav: nav(L("Πολιτική Απορρήτου", "Privacy Policy"), 1, null, "legal") },
  { slug: "terms", nav: nav(L("Όροι Χρήσης", "Terms"), 2, null, "legal") },
];
const all = new Set(pages.map((p) => p.slug));
const labels = (items: NavItem[]) =>
  items.map((i) => (i.type === "group" ? `${i.label}[${i.children.map((c) => c.label).join("|")}]` : i.label));

test("groups and links share one order line; children sort by their own order", () => {
  assert.deepEqual(labels(buildHeaderNav(pages, groups, all, "el", { includeHome: true })), [
    "Αρχική",
    "Σχετικά με τον Ιατρό[Ο Ιατρός|Ο Χώρος]",
    "Υπηρεσίες[Όλες οι υπηρεσίες|Ιατρική εξέταση|Κυστεοσκόπηση]",
    "Επικοινωνία",
  ]);
});

test("a group's page: the label links to it, the dropdown still lists every child, and a group without one is unchanged", () => {
  const withPage: NavGroupInput[] = [groups[0], { ...groups[1], page: "services" }];
  const items = buildHeaderNav(pages, withPage, all, "el", { includeHome: false });
  const services = items.find((item) => item.type === "group" && item.key === "services");
  assert.deepEqual(services, {
    type: "group",
    key: "services",
    label: "Υπηρεσίες",
    children: [
      { label: "Όλες οι υπηρεσίες", href: "/services", slug: "services" },
      { label: "Ιατρική εξέταση", href: "/consultation", slug: "consultation" },
      { label: "Κυστεοσκόπηση", href: "/cystoscopy", slug: "cystoscopy" },
    ],
    page: { href: "/services", slug: "services" },
  });
  const about = items.find((item) => item.type === "group" && item.key === "about");
  assert.ok(about && !("page" in about), "a group without `page` carries exactly the props it always did");
});

test("a group's page fails open: a page the site does not serve leaves the label a plain dropdown button", () => {
  const withPage: NavGroupInput[] = [{ ...groups[1], page: "services" }];
  const routable = new Set([...all].filter((slug) => slug !== "services"));
  const services = buildHeaderNav(pages, withPage, routable, "el", { includeHome: false }).find((item) => item.type === "group");
  assert.ok(services && !("page" in services));
  const unknown = buildHeaderNav(pages, [{ ...groups[1], page: "nowhere" }], all, "el", { includeHome: false }).find((item) => item.type === "group");
  assert.ok(unknown && !("page" in unknown));
});

test("a group with a page but no child left becomes a plain link to its page", () => {
  const lonely: NavPageInput[] = [{ slug: "services", nav: null }];
  const items = buildHeaderNav(lonely, [{ ...groups[1], page: "services" }], new Set(["services"]), "el", { includeHome: false });
  assert.deepEqual(items, [{ type: "link", label: "Υπηρεσίες", href: "/services", slug: "services" }]);
});

test("a group is active on its own page too, so the mobile sheet opens it there", () => {
  const group = { children: [{ label: "A", href: "/a", slug: "a" }], page: { href: "/services", slug: "services" } };
  assert.equal(isGroupActive(group, "/services"), true);
  assert.equal(isGroupActive(group, "/a"), true);
  assert.equal(isGroupActive(group, "/contact"), false);
  assert.equal(isGroupActive({ children: group.children }, "/services"), false);
});

test("the schema keeps a group's page, and a document without one parses without the key (saved byte for byte)", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const plain = parseContent(raw);
  assert.ok(plain.site.header.groups.every((group) => !("page" in group)));
  raw.site.header.groups[1].page = "services";
  assert.equal(parseContent(raw).site.header.groups[1].page, "services");
  raw.site.header.groups[1].page = "";
  assert.equal(ContentSchema.safeParse(raw).success, false, "an empty page is refused: absent means none");
});

test("a tie in order keeps pages[] order, and a group loses a tie against a page", () => {
  const tied: NavPageInput[] = [
    { slug: "b", nav: nav(L("B"), 5) },
    { slug: "a", nav: nav(L("A"), 5) },
    { slug: "kid", nav: nav(L("Kid"), 1, "g") },
  ];
  const items = buildHeaderNav(tied, [{ key: "g", label: L("G"), order: 5 }], new Set(["a", "b", "kid"]), "el", { includeHome: false });
  assert.deepEqual(labels(items), ["B", "A", "G[Kid]"]);
});

test("home is left out of the header unless includeHome, and is never grouped", () => {
  assert.equal(labels(buildHeaderNav(pages, groups, all, "el", { includeHome: false }))[0], "Σχετικά με τον Ιατρό[Ο Ιατρός|Ο Χώρος]");
  const grouped = pages.map((p) => (p.slug === "home" ? { ...p, nav: nav(L("Αρχική"), 0, "about") } : p));
  const items = buildHeaderNav(grouped, groups, all, "el", { includeHome: true });
  assert.ok(items.some((i) => i.type === "link" && i.slug === "home"));
});

test("en labels fall back to el per string", () => {
  const en = buildHeaderNav(pages, groups, all, "en", { includeHome: true });
  const services = en[2];
  assert.equal(services.type, "group");
  if (services.type === "group") {
    assert.deepEqual(services.children.map((c) => c.label), ["All services", "Consultation", "Κυστεοσκόπηση"]);
  }
});

test("a non-routable child is dropped; a group left empty disappears", () => {
  const routable = new Set(all);
  routable.delete("gallery");
  assert.equal(labels(buildHeaderNav(pages, groups, routable, "el", { includeHome: true }))[1], "Σχετικά με τον Ιατρό[Ο Ιατρός]");
  routable.delete("about");
  assert.ok(!labels(buildHeaderNav(pages, groups, routable, "el", { includeHome: true })).some((l) => l.startsWith("Σχετικά")));
});

test("an unknown group key degrades to a top-level link (fail open)", () => {
  const broken = pages.map((p) => (p.slug === "about" ? { ...p, nav: nav(L("Ο Ιατρός"), 1, "no-such-group") } : p));
  const items = buildHeaderNav(broken, groups, all, "el", { includeHome: false });
  assert.ok(items.some((i) => i.type === "link" && i.slug === "about"));
});

test("an entry written before menu groups existed (no group key at all) is a top-level link", () => {
  const old: NavPageInput[] = [{ slug: "menu", nav: { label: L("Μενού"), order: 1, area: "header" } }];
  assert.deepEqual(labels(buildHeaderNav(old, [], new Set(["menu"]), "el", { includeHome: false })), ["Μενού"]);
});

test("an empty label omits its element: a link, a child and a group with no text in this locale are left out", () => {
  const blank = pages.map((p) => (p.slug === "contact" ? { ...p, nav: nav(L("  ", ""), 3) } : p));
  const blankItems = labels(buildHeaderNav(blank, groups, all, "el", { includeHome: true }));
  assert.ok(!blankItems.includes("Επικοινωνία") && !blankItems.some((l) => l.trim() === ""), "no invisible link is left behind");

  // a child with no label leaves the group's other children in place
  const noChild = pages.map((p) => (p.slug === "gallery" ? { ...p, nav: nav(L(""), 2, "about") } : p));
  assert.equal(labels(buildHeaderNav(noChild, groups, all, "el", { includeHome: true }))[1], "Σχετικά με τον Ιατρό[Ο Ιατρός]");

  // a group whose children all lack a label has nothing to show, so it goes
  const noLabels = pages.map((p) => (p.slug === "about" || p.slug === "gallery" ? { ...p, nav: nav(L(""), 1, "about") } : p));
  assert.ok(!labels(buildHeaderNav(noLabels, groups, all, "el", { includeHome: true })).some((l) => l.startsWith("Σχετικά")));

  // a group with no Greek title is dropped with its children (a button with no text is an invisible control); the
  // English title alone still counts on /en, since only the reverse falls back
  const untitled: NavGroupInput[] = [{ ...groups[0], label: L("", "About the doctor") }, groups[1]];
  assert.ok(!labels(buildHeaderNav(pages, untitled, all, "el", { includeHome: true })).some((l) => l.includes("Ο Ιατρός")));
  assert.ok(labels(buildHeaderNav(pages, untitled, all, "en", { includeHome: true })).includes("About the doctor[The doctor|The practice]"));

  const legalBlank = pages.map((p) => (p.slug === "terms" ? { ...p, nav: nav(L(" "), 2, null, "legal") } : p));
  assert.deepEqual(buildLegalNav(legalBlank, all, "el").map((l) => l.slug), ["privacy"]);
});

test("legal area is untouched by groups and sorted by order", () => {
  assert.deepEqual(buildLegalNav(pages, all, "el").map((l) => l.href), ["/privacy", "/terms"]);
});

test("mobile list: Home first unless the header already has it", () => {
  const header = buildHeaderNav(pages, groups, all, "el", { includeHome: false });
  assert.equal(mobileNavItems(header, "Αρχική", false).length, header.length + 1);
  const first = mobileNavItems(header, "Αρχική", false)[0];
  assert.ok(first.type === "link" && first.href === "/" && first.slug === "home");
  const withHome = buildHeaderNav(pages, groups, all, "el", { includeHome: true });
  assert.equal(mobileNavItems(withHome, "Αρχική", true).length, withHome.length);
  assert.equal(mobileNavItems(header, "", false).length, header.length, "no home label, no row");
  assert.equal(homeLabel(pages, "el"), "Αρχική");
  assert.equal(homeLabel([], "el"), "");
});

test("active state: exact path; a group is active when a child is; the sheet opens that group", () => {
  const header = buildHeaderNav(pages, groups, all, "el", { includeHome: true });
  assert.ok(isLinkActive({ href: "/about" }, "/about"));
  assert.ok(!isLinkActive({ href: "/about" }, "/about/"));
  const about = header[1];
  assert.ok(about.type === "group" && isGroupActive(about, "/gallery"));
  assert.equal(groupContaining(header, "/cystoscopy"), "services");
  assert.equal(groupContaining(header, "/contact"), null);
});

test("no groups: the list is a plain link list, home only when asked", () => {
  const plain: NavPageInput[] = [
    { slug: "home", nav: nav(L("Αρχική"), 0) },
    { slug: "menu", nav: nav(L("Μενού"), 1) },
    { slug: "about", nav: nav(L("Η ιστορία μας"), 2) },
  ];
  const items = buildHeaderNav(plain, [], new Set(["home", "menu", "about"]), "el", { includeHome: false });
  assert.deepEqual(items.map((i) => (i.type === "link" ? i.slug : "group")), ["menu", "about"]);
});

const service = (slug: string, label: string): NavLink => ({ label, href: `/services/${slug}`, slug: `services/${slug}` });
const generated = { services: [service("consultation", "Ιατρική εξέταση"), service("cystoscopy", "Κυστεοσκόπηση")] };
const withSource: NavGroupInput[] = [
  { key: "about", label: L("Σχετικά", "About"), order: 1 },
  { key: "services", label: L("Υπηρεσίες", "Services"), order: 2, source: "services" },
];
const hub: NavPageInput = { slug: "services", nav: nav(L("Όλες οι υπηρεσίες", "All services"), 0, "services") };

test("a group with source \"services\": its own pages first, then the generated children in the order given", () => {
  const items = buildHeaderNav([hub], withSource, new Set(["services"]), "el", { includeHome: false, dynamicChildren: generated });
  assert.deepEqual(labels(items), ["Υπηρεσίες[Όλες οι υπηρεσίες|Ιατρική εξέταση|Κυστεοσκόπηση]"]);
  const group = items[0];
  assert.ok(group.type === "group");
  if (group.type === "group") {
    assert.deepEqual(group.children.map((c) => [c.href, c.slug]), [["/services", "services"], ["/services/consultation", "services/consultation"], ["/services/cystoscopy", "services/cystoscopy"]]);
  }
});

test("a group with a source and no generated children: its own pages only, or dropped when it has none either", () => {
  const routable = new Set(["services"]);
  assert.deepEqual(labels(buildHeaderNav([hub], withSource, routable, "el", { includeHome: false })), ["Υπηρεσίες[Όλες οι υπηρεσίες]"]);
  assert.deepEqual(labels(buildHeaderNav([hub], withSource, routable, "el", { includeHome: false, dynamicChildren: { services: [] } })), ["Υπηρεσίες[Όλες οι υπηρεσίες]"]);
  // no routable own page: the generated children alone keep the group alive; without them it is dropped
  assert.deepEqual(labels(buildHeaderNav([hub], withSource, new Set(), "el", { includeHome: false, dynamicChildren: generated })), ["Υπηρεσίες[Ιατρική εξέταση|Κυστεοσκόπηση]"]);
  assert.deepEqual(buildHeaderNav([hub], withSource, new Set(), "el", { includeHome: false, dynamicChildren: {} }), []);
});

test("a group without a source ignores dynamicChildren, and so does a source the map has no entry for", () => {
  const plain: NavGroupInput[] = [{ key: "services", label: L("Υπηρεσίες"), order: 2 }];
  assert.deepEqual(labels(buildHeaderNav([hub], plain, new Set(["services"]), "el", { includeHome: false, dynamicChildren: generated })), ["Υπηρεσίες[Όλες οι υπηρεσίες]"]);
  const nulled: NavGroupInput[] = [{ key: "services", label: L("Υπηρεσίες"), order: 2, source: null }];
  assert.deepEqual(labels(buildHeaderNav([hub], nulled, new Set(["services"]), "el", { includeHome: false, dynamicChildren: generated })), ["Υπηρεσίες[Όλες οι υπηρεσίες]"]);
  assert.deepEqual(labels(buildHeaderNav([hub], withSource, new Set(["services"]), "el", { includeHome: false, dynamicChildren: { other: generated.services } })), ["Υπηρεσίες[Όλες οι υπηρεσίες]"]);
});

test("a generated child marks its group active, and the sheet opens that group", () => {
  const header = buildHeaderNav([hub], withSource, new Set(["services"]), "el", { includeHome: false, dynamicChildren: generated });
  const group = header[0];
  assert.ok(group.type === "group" && isGroupActive(group, "/services/cystoscopy") && isGroupActive(group, "/services"));
  assert.equal(groupContaining(header, "/services/consultation"), "services");
  assert.equal(groupContaining(header, "/services/unknown"), null);
});

test("navHref is routePath(slug) with the locale root spelled \"/\": home, every fixed route and any other slug", () => {
  // nav.ts inlines the rule so it has no runtime import; this keeps it from drifting from seo.ts's route table.
  for (const slug of [...Object.keys(ROUTE_PATH), "services", "services/consultation", "constructor"]) {
    assert.equal(navHref(slug), routePath(slug) || "/", slug);
  }
});

// ---------------------------------------------------------------------------------------------
// 2. The schema, through the real `ContentSchema` on top of whatever content/content.json is
//    (`site` and `pages` are core fields, so any vertical works as the base).
// ---------------------------------------------------------------------------------------------
const readJson = (rel: string): Record<string, any> => JSON.parse(readFileSync(resolve(process.cwd(), rel), "utf8"));
const base = readJson("content/content.json");
const docWith = (site: unknown, pageNavs: Array<[string, unknown]>) => {
  const doc = structuredClone(base);
  if (site === undefined) delete doc.site;
  else doc.site = site;
  // one `prose` section each: a legal page is routable only when it is section-built (page-rules.ts)
  doc.pages = pageNavs.map(([slug, navEntry]) => ({ slug, enabled: true, sections: [{ type: "prose", props: {} }], nav: navEntry }));
  return doc;
};
const entry = (group: string | null | undefined, area: "header" | "legal" = "header") => ({
  label: L("Ετικέτα", "Label"),
  order: 1,
  area,
  ...(group === undefined ? {} : { group }),
});
const g = (key: string, source?: string | null) => ({ key, label: L("Ομάδα", "Group"), order: 1, ...(source === undefined ? {} : { source }) });
const issues = (raw: unknown) => {
  const result = ContentSchema.safeParse(raw);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

test("schema: a document that predates menu groups parses with groups [], homeLink false and group null", () => {
  const parsed = parseContent(docWith(undefined, [["menu", entry(undefined)]]));
  assert.deepEqual(parsed.site.header.groups, []);
  assert.equal(parsed.site.header.homeLink, false);
  assert.equal(parsed.pages[0].nav?.group, null);
});

test("schema: a grouped document round-trips", () => {
  const site = { header: { homeLink: true, groups: [g("about"), g("services")] } };
  const parsed = parseContent(docWith(site, [["about", entry("about")], ["consultation", entry("services")], ["contact", entry(null)]]));
  assert.deepEqual(parsed.site.header.groups.map((x) => x.key), ["about", "services"]);
  assert.equal(parsed.site.header.homeLink, true);
  assert.deepEqual(parsed.pages.map((p) => p.nav?.group), ["about", "services", null]);
});

test("schema: a group's source defaults to null, accepts \"services\", and refuses anything else", () => {
  const parsed = parseContent(docWith({ header: { groups: [g("about"), g("services", "services")] } }, []));
  assert.deepEqual(parsed.site.header.groups.map((x) => x.source), [null, "services"]);
  assert.ok(issues(docWith({ header: { groups: [g("blog", "blog")] } }, [])).some((i) => i.startsWith("site.header.groups.0.source")));
});

test("schema: an unknown group, a duplicate key, a legal-area group, a grouped home and a bad key are all refused", () => {
  const site = { header: { groups: [g("about")] } };
  assert.match(issues(docWith(site, [["x", entry("nope")]])).join("\n"), /pages\.0\.nav\.group: nav\.group "nope" does not resolve/);
  assert.match(issues(docWith({ header: { groups: [g("about"), g("about")] } }, [])).join("\n"), /site\.header\.groups\.1\.key: duplicate group key "about"/);
  assert.match(issues(docWith(site, [["privacy", entry("about", "legal")]])).join("\n"), /only header menu items can be grouped/);
  assert.match(issues(docWith(site, [["home", entry("about")]])).join("\n"), /the home page cannot be grouped/);
  assert.match(issues(docWith({ header: { groups: [g("About Us")] } }, [])).join("\n"), /a group key is lowercase letters/);
  assert.match(issues(docWith(site, [["x", entry("About Us")]])).join("\n"), /a group key is lowercase letters/);
});

// ---------------------------------------------------------------------------------------------
// 3. The readers: `getNav()` over the doctor example, and over the real document when it has no groups.
// ---------------------------------------------------------------------------------------------
test("readers.getNav over the doctor example: home first, two non-empty groups, one Home row in the sheet", () => {
  const readers = createReaders(parseContent(readJson("content/examples/doctor.content.json")), { assertSample: false });
  for (const locale of ["el", "en"] as const) {
    const navigation = readers.getNav(locale);
    assert.equal(navigation.homeLink, true);
    assert.equal(navigation.header[0].type === "link" && navigation.header[0].slug, "home");
    const found = navigation.header.filter((i) => i.type === "group");
    assert.ok(found.length >= 2 && found.every((i) => i.type === "group" && i.children.length > 0));
    const sheet = mobileNavItems(navigation.header, navigation.homeLabel, navigation.homeLink);
    assert.equal(sheet.filter((i) => i.type === "link" && i.slug === "home").length, 1);
    assert.ok(navigation.legal.length > 0 && navigation.legal.every((l) => navigation.routableSlugs.has(l.slug)));
  }
});

test("readers.getNav over an inline document: groups, homeLink and the flat legal row", () => {
  const site = { header: { homeLink: true, groups: [g("about")] } };
  const at = (order: number, group: string | null, area: "header" | "legal" = "header") => ({ ...entry(group, area), order });
  const readers = createReaders(
    parseContent(docWith(site, [["contact", at(3, null)], ["home", at(0, null)], ["about", at(1, "about")], ["privacy", at(1, null, "legal")]])),
    { assertSample: false },
  );
  const navigation = readers.getNav("el");
  assert.deepEqual(navigation.header.map((i) => (i.type === "link" ? i.slug : `${i.key}[${i.children.map((c) => c.slug)}]`)), ["home", "about[about]", "contact"]);
  assert.deepEqual(navigation.legal.map((l) => l.slug), ["privacy"]);
  assert.equal(navigation.homeLink, true);
});

const real = createReaders(parseContent(base), { assertSample: false });
const realGroups = real.getSite().header.groups.length > 0;
test(
  "readers.getNav over a document without groups: the header is the flat, ordered list it always was",
  { skip: realGroups && "content/content.json defines menu groups (a doctor document)" },
  () => {
    const navigation = real.getNav("el");
    const { homeLink } = real.getSite().header;
    const expected = real
      .getContent()
      .pages.map((page, rank) => ({ page, rank }))
      .filter(({ page }) => page.nav?.area === "header" && navigation.routableSlugs.has(page.slug) && (page.slug !== "home" || homeLink))
      .sort((a, b) => a.page.nav!.order - b.page.nav!.order || a.rank - b.rank)
      .map(({ page }) => page.slug);
    assert.deepEqual(navigation.header.map((i) => (i.type === "link" ? i.slug : `group:${i.key}`)), expected);
  },
);

// ---------------------------------------------------------------------------------------------
// 4. Guards.
// ---------------------------------------------------------------------------------------------
test("nav.ts and nav-active.ts only `import type` (nav.ts also takes the dependency-free safeHref): no zod, no React, importable by a script or the client bundle", () => {
  for (const file of ["nav.ts", "nav-active.ts"]) {
    const source = readFileSync(resolve(process.cwd(), "src/lib", file), "utf8");
    const imports = source.match(/^import .*$/gm) ?? [];
    assert.ok(imports.length > 0 && imports.every((line) => line.startsWith("import type ") || line === 'import { safeHref } from "@/lib/safe-urls";'), `${file} must only use \`import type\` (and the dependency-free safeHref from safe-urls.ts, which imports nothing)`);
  }
});

test("the client navigation files never import content or the readers", () => {
  for (const file of ["navbar.tsx", "desktop-nav.tsx", "mobile-nav.tsx"]) {
    const path = resolve(process.cwd(), "src/components/layout", file);
    if (!existsSync(path)) continue; // desktop-nav.tsx / mobile-nav.tsx arrive with the desktop dropdown / the mobile sheet
    const source = readFileSync(path, "utf8");
    assert.ok(source.startsWith('"use client"'), `${file} is expected to be a client component`);
    assert.ok(!source.includes("@/lib/content") && !source.includes("@/lib/readers"), `${file} must not import content or the readers`);
  }
});

test("the footer's link row: flagged routable pages in nav.order, locale label with Greek fallback, home never", () => {
  const flagged = (label: ReturnType<typeof L>, order: number) => ({ ...nav(label, order), inFooter: true });
  const rowPages: NavPageInput[] = [
    { slug: "home", nav: flagged(L("Αρχική", "Home"), 0) },
    { slug: "media", nav: flagged(L("Πολυμέσα", "Media"), 5) },
    { slug: "press", nav: flagged(L("Δημοσιεύματα"), 4) },
    { slug: "off", nav: flagged(L("Εκτός"), 1) },
    { slug: "plain", nav: nav(L("Χωρίς σημαία"), 2) },
    { slug: "unflagged", nav: { ...nav(L("Ψευδές"), 3), inFooter: false } },
    { slug: "hidden", nav: null },
  ];
  const routable = new Set(["home", "media", "press", "plain", "unflagged", "hidden"]);
  assert.deepEqual(buildFooterNav(rowPages, routable, "el"), [
    { label: "Δημοσιεύματα", href: "/press", slug: "press" },
    { label: "Πολυμέσα", href: "/media", slug: "media" },
  ]);
  assert.deepEqual(buildFooterNav(rowPages, routable, "en").map((link) => link.label), ["Δημοσιεύματα", "Media"]);
  assert.deepEqual(buildFooterNav(pages, all, "el"), [], "no flag anywhere: no row");
});

test("the schema keeps nav.inFooter when true and parses an older document without the key", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  assert.ok(parseContent(raw).pages.every((page) => !page.nav || !("inFooter" in page.nav)));
  const withNav = raw.pages.find((page: { nav: unknown }) => page.nav);
  withNav.nav.inFooter = true;
  assert.equal(parseContent(raw).pages.find((page) => page.slug === withNav.slug)!.nav!.inFooter, true);
});
