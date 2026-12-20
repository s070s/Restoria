import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { MobileActionBar } from "@/components/layout/mobile-action-bar";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { Navbar } from "@/components/layout/navbar";
import { MOBILE_MENUS, rowFocusIndex, splitTabItems, TAB_BAR_SLOTS, tabIcon } from "@/lib/mobile-layout";
import type { NavItem, NavLink } from "@/lib/nav";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

// The bar and the top bar sit in their own chunks (`navbar.tsx`): load them before the header is rendered.
await loadLazyComponents();

/**
 * The phone menu setting (plan 42, `site.header.mobileMenu`): the schema field, the pure rules (which pages get a
 * tab, which picture, where the arrow keys go) and the markup of each style. The side panel's header is pinned by
 * navbar-golden.test.ts and must not change; the bar's header and the tab bar are pinned here. Regenerate ONLY these
 * on purpose:
 *   WRITE_GOLDEN=1 npx tsx --test src/lib/mobile-menu.test.ts
 * Behaviour (the scroll position, the fades, the sheet) is browser-only: the live check, not a test.
 */

const GOLDEN_DIR = path.resolve("src", "components", "layout", "__golden__");
const golden = (name: string) => path.join(GOLDEN_DIR, name);
const readGolden = (name: string) => fs.readFileSync(golden(name), "utf8").replace(/\r?\n$/, "");
const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

// The providers a client component needs in node (why: see navbar-golden.test.ts).
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const render = (node: ReactNode) => {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el/services/consultation" }, createElement(NextIntlClientProvider, intl, node)),
    ),
  );
};
const count = (html: string, needle: string) => html.split(needle).length - 1;

const link = (slug: string, label: string, href = `/${slug}`): NavLink => ({ slug, label, href });
const item = (l: NavLink): NavItem => ({ type: "link", ...l });
const HOME = item(link("home", "Αρχική", "/"));
const ABOUT = item(link("about", "Ο Ιατρός"));
const ARTICLES = item(link("articles", "Άρθρα"));
const CONTACT = item(link("contact", "Επικοινωνία"));
const SERVICES: NavItem = {
  type: "group",
  key: "services",
  label: "Υπηρεσίες",
  children: [link("services/consultation", "Συμβουλευτική"), link("services/surgery", "Χειρουργική")],
  page: { href: "/services", slug: "services" },
};
const CTA = { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true };

type NavbarProps = ComponentProps<typeof Navbar>;
const navbarProps = (over: Partial<NavbarProps> = {}): NavbarProps => ({
  brand: { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "Ουρολόγος" },
  items: [ABOUT, SERVICES, ARTICLES, CONTACT],
  mobileItems: [HOME, ABOUT, SERVICES, ARTICLES, CONTACT],
  cta: CTA,
  logoUrl: "/media/logo.svg",
  showBrandLine: false,
  phone: "+30 210 7000000",
  currentPath: "/services/consultation",
  ...over,
});
const header = (over: Partial<NavbarProps> = {}) => render(createElement(Navbar, navbarProps(over)));

type TabBarProps = ComponentProps<typeof MobileTabBar>;
const tabBarProps = (over: Partial<TabBarProps> = {}): TabBarProps => ({
  items: [HOME, ABOUT, SERVICES, ARTICLES, CONTACT],
  currentPath: "/services/consultation",
  cta: CTA,
  phone: "+30 210 7000000",
  ...over,
});
const tabBar = (over: Partial<TabBarProps> = {}) => render(createElement(MobileTabBar, tabBarProps(over)));

const GOLDEN_CASES: Array<[file: string, html: () => string]> = [
  ["navbar-bar.html", () => header({ mobileMenu: "bar" })],
  ["navbar-tabs.html", () => header({ mobileMenu: "tabs" })],
  ["navbar-top.html", () => header({ mobileMenu: "top" })],
  ["navbar-top-centered.html", () => header({ mobileMenu: "top", mobileLayout: "centered", logoUrl: null, cta: null })],
  ["tab-bar.html", () => tabBar()], // a button to hold: four tabs and «Περισσότερα»
  ["tab-bar-few.html", () => tabBar({ cta: null, locales: ["el"], items: [HOME, ABOUT, CONTACT] })], // every page a tab
];

if (process.env.WRITE_GOLDEN === "1") {
  fs.mkdirSync(GOLDEN_DIR, { recursive: true });
  for (const [file, html] of GOLDEN_CASES) fs.writeFileSync(golden(file), html());
}

for (const [file, html] of GOLDEN_CASES) {
  test(`golden: ${file} is byte-identical to the pinned HTML`, () => {
    assert.equal(html(), readGolden(file));
  });
}

// --- the schema field and the pure rules -------------------------------------------------------------------

test("site.header.mobileMenu: absent by default (the side panel), takes the three styles, refuses anything else", () => {
  assert.deepEqual([...MOBILE_MENUS], ["drawer", "bar", "tabs", "top"]);
  const doc = JSON.parse(read("content", "examples", "doctor.content.json")) as { site: { header: Record<string, unknown> } };
  assert.equal(parseContent(doc).site.header.mobileMenu, undefined, "a document that never set it keeps no key");
  for (const style of MOBILE_MENUS) {
    const withStyle = structuredClone(doc);
    withStyle.site.header.mobileMenu = style;
    assert.equal(parseContent(withStyle).site.header.mobileMenu, style);
  }
  const wrong = structuredClone(doc);
  wrong.site.header.mobileMenu = "sideways";
  assert.throws(() => parseContent(wrong));
});

test("splitTabItems: every page a tab while they fit, else four and «Περισσότερα»; a button or a language to hold also needs it", () => {
  assert.equal(TAB_BAR_SLOTS, 5);
  assert.deepEqual(splitTabItems([1, 2, 3, 4, 5], false), { tabs: [1, 2, 3, 4, 5], more: null });
  assert.deepEqual(splitTabItems([1, 2, 3, 4, 5, 6], false), { tabs: [1, 2, 3, 4], more: [5, 6] });
  assert.deepEqual(splitTabItems([1, 2, 3], true), { tabs: [1, 2, 3], more: [] }, "«Περισσότερα» holds only the footer");
  assert.deepEqual(splitTabItems([], false), { tabs: [], more: null });
});

test("tabIcon: Home, known words in the address, a group's list, else a page", () => {
  assert.equal(tabIcon({ type: "link", slug: "home" }), "home");
  assert.equal(tabIcon({ type: "link", slug: "contact" }), "contact");
  assert.equal(tabIcon({ type: "link", slug: "about" }), "person");
  assert.equal(tabIcon({ type: "link", slug: "services/consultation" }), "list");
  assert.equal(tabIcon({ type: "link", slug: "blog" }), "articles");
  assert.equal(tabIcon({ type: "link", slug: "kati-allo" }), "page");
  assert.equal(tabIcon({ type: "group" }), "list");
  assert.equal(tabIcon({ type: "group", page: { slug: "about" } }), "person", "a group with a page takes its picture");
  assert.equal(tabIcon({ type: "group", page: { slug: "kati-allo" } }), "list");
});

test("rowFocusIndex: one step with the arrows, stopping at the ends; Home and End; other keys ignored", () => {
  assert.equal(rowFocusIndex("ArrowRight", 0, 3), 1);
  assert.equal(rowFocusIndex("ArrowRight", 2, 3), 2);
  assert.equal(rowFocusIndex("ArrowLeft", 0, 3), 0);
  assert.equal(rowFocusIndex("ArrowLeft", 2, 3), 1);
  assert.equal(rowFocusIndex("Home", 2, 3), 0);
  assert.equal(rowFocusIndex("End", 0, 3), 2);
  assert.equal(rowFocusIndex("Enter", 1, 3), null);
});

// --- the markup ---------------------------------------------------------------------------------------------

test("drawer: an explicit setting renders the very header an unset one does", () => {
  for (const mobileLayout of ["start", "centered"] as const) {
    assert.equal(header({ mobileLayout, mobileMenu: "drawer" }), header({ mobileLayout }), mobileLayout);
  }
  assert.ok(!header().includes("data-mobile-menu"), "no bar in the side panel's header");
});

test("bar: the pages in a row under the header, the current one marked, the group's pages in a hidden second row; no hamburger below lg", () => {
  const html = header({ mobileMenu: "bar" });
  assert.ok(html.includes('data-mobile-menu="bar"') && html.includes('aria-label="Πλοήγηση ιστότοπου"'), "a landmark of its own");
  const trigger = html.match(/<button[^>]*aria-haspopup="dialog"[^>]*>/)?.[0] ?? "";
  assert.match(trigger, /class="[^"]*\bhidden\b/, "the hamburger is hidden while the desktop row fits");
  assert.ok(/max-lg:bg-background[" ]/.test(html) && !html.includes("max-lg:bg-background/") && !html.includes("max-lg:backdrop-blur"), "the phone header is fully opaque behind the bar (no transparency, no blur)");
  const barHtml = html.slice(html.indexOf('data-mobile-menu="bar"'));
  for (const label of ["Αρχική", "Ο Ιατρός", "Υπηρεσίες", "Άρθρα", "Επικοινωνία", "Συμβουλευτική", "Χειρουργική"]) {
    assert.ok(barHtml.includes(`>${label}<`), `${label} is in the bar`);
  }
  assert.match(barHtml, /aria-current="page"[^>]*>Συμβουλευτική</, "the current page is marked");
  assert.ok(barHtml.includes('bg-accent text-gold" href="/el/services">Υπηρεσίες<'), "its group's pill is highlighted");
  assert.match(barHtml, /<li class="flex shrink-0 items-center" data-current="">/, "and the row scrolls to the group");
  assert.match(barHtml, /<ul id="[^"]+" hidden=""/, "the group's row is in the HTML, hidden until opened");
  assert.match(barHtml, /aria-expanded="false" aria-controls="[^"]+"/, "the group's button says what it opens");
  assert.ok(barHtml.includes(">Ραντεβού<span class=\"sr-only\"> (ανοίγει σε νέα καρτέλα)</span></a>") && barHtml.includes("sm:hidden"), "the header's button ends the bar below sm");
  assert.ok(html.endsWith('<div aria-hidden="true" class="h-13 lg:hidden"></div>'), "a spacer of the bar's height under the fixed header");
});

test("top: no hamburger at any width; name, tools and every page in the header; an inert copy is the spacer", () => {
  const html = header({ mobileMenu: "top" });
  const trigger = html.match(/<button[^>]*aria-haspopup="dialog"[^>]*>/)?.[0] ?? "";
  assert.match(trigger, /class="[^"]*\bhidden\b/);
  assert.ok(!trigger.includes("lg:inline-flex"), "not even for a full desktop row");
  const headerHtml = html.slice(0, html.indexOf("</header>"));
  const top = headerHtml.slice(headerHtml.indexOf('data-mobile-menu="top"'));
  assert.ok(top.length > 0, "the top bar is in the header");
  for (const label of ["Ανδρέας Δειγματιάς", "Ο Ιατρός", "Υπηρεσίες", "Άρθρα", "Επικοινωνία", ">ΕΛ<", ">Ραντεβού<span class=\"sr-only\"> (ανοίγει σε νέα καρτέλα)</span></a>", 'href="tel:'])
    assert.ok(top.includes(label), `${label} is in the top bar`);
  assert.ok(top.includes("flex flex-wrap items-center justify-center"), "the pages wrap, centred, never scroll");
  assert.ok(!top.includes("overflow-x-auto"), "nothing scrolls sideways");
  assert.ok(top.includes("min-h-11") && top.includes("text-[clamp("), "44 px targets, fluid sizes");
  assert.match(top, /<ul id="[^"]+" hidden=""/, "a group's pages are in the HTML, hidden until opened");
  assert.ok(headerHtml.includes("max-lg:hidden"), "the classic row gives way below lg");
  const spacer = html.slice(html.indexOf("</header>"));
  assert.ok(spacer.startsWith('</header><div aria-hidden="true" inert="" class="invisible -mt-16 md:-mt-20 lg:mt-0">'), "an invisible, inert copy keeps the page below the header");
  assert.equal(count(html, 'data-mobile-menu="top"'), 2);
});

test("tabs: no hamburger below lg; the tab bar draws at most five buttons, «Άλλα» (the «Περισσότερα» sheet) last when needed", () => {
  assert.match(header({ mobileMenu: "tabs" }).match(/<button[^>]*aria-haspopup="dialog"[^>]*>/)?.[0] ?? "", /class="[^"]*\bhidden\b/);
  const html = tabBar();
  assert.ok(html.includes('data-mobile-menu="tabs"') && html.includes("lg:hidden") && html.includes("pb-[env(safe-area-inset-bottom)]"));
  assert.equal(count(html, "min-h-14"), TAB_BAR_SLOTS, "five buttons");
  assert.ok(html.includes(">Άλλα</span>"), "«Άλλα» holds the rest and the header's button: «Περισσότερα» is too wide for a 320 px tab");
  assert.ok(!html.includes(">Επικοινωνία<"), "the fifth page waits in «Περισσότερα»");
  assert.match(html, /aria-haspopup="dialog" aria-expanded="false"[^>]*class="[^"]*text-gold[^"]*"><svg[^>]*>.*?<\/svg><span[^>]*>Υπηρεσίες</, "the current page's group is highlighted");
  assert.ok(html.includes("scroll-padding-bottom"), "keyboard focus scrolls clear of the bar");
  const few = tabBar({ cta: null, locales: ["el"], items: [HOME, ABOUT, CONTACT] });
  assert.equal(count(few, "min-h-14"), 3);
  assert.ok(!few.includes("Άλλα") && !few.includes("Περισσότερα"), "nothing more to hold: no «Άλλα»");
});

test("the quick-actions bar: unchanged by default, right above the tab bar when both are on", () => {
  const items = [{ kind: "call" as const, href: "tel:+302107000000", external: false, label: null }];
  const plain = render(createElement(MobileActionBar, { items }));
  assert.equal(render(createElement(MobileActionBar, { items, aboveTabBar: false })), plain);
  assert.ok(plain.includes("fixed inset-x-0 bottom-0 z-40"), "at the bottom edge, as it always was");
  const above = render(createElement(MobileActionBar, { items, aboveTabBar: true }));
  assert.ok(above.includes("bottom-[calc(3.5rem+env(safe-area-inset-bottom))]") && !above.includes("bottom-0"), "right above the tab bar");
  assert.ok(above.includes("calc(7rem + env(safe-area-inset-bottom))"), "focus scrolls clear of both bars");
});

test("SiteShell: the setting reaches the header, the tab bar only for «Καρτέλες», the quick actions above it", () => {
  const shell = read("src", "components", "layout", "site-shell.tsx");
  assert.ok(shell.includes("mobileMenu={site.header.mobileMenu}"));
  assert.ok(shell.includes('const tabBar = site.header.mobileMenu === "tabs"') && shell.includes("{tabBar ? (\n        <MobileTabBar"));
  assert.ok(shell.includes("aboveTabBar={tabBar}"));
  const tabs = read("src", "components", "layout", "mobile-tab-bar.tsx");
  assert.ok(!tabs.includes('from "@/components/ui/sheet"') && tabs.includes("loadMobileNav()"), "the sheet's dialog code is fetched on the first tap");
  for (const catalogue of [el, en]) assert.ok(catalogue.nav.more.trim() !== "");
});
