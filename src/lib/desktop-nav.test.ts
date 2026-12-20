import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { type ComponentProps, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { DesktopNav } from "@/components/layout/desktop-nav";
import { Navbar } from "@/components/layout/navbar";
import type { NavItem } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast (the recipe of src/lib/cv.test.ts).
const intl = { locale: "el", messages: {}, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (items: NavItem[], pathname: string, ariaLabel = "Κύρια πλοήγηση", spread = false) =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(DesktopNav, { items, pathname, ariaLabel, spread })));
const count = (haystack: string, needle: RegExp) => (haystack.match(needle) ?? []).length;
/** "text-gold" as a class of its own: every top-level item also carries `hover:text-gold`, which is not the colour at rest. */
const isGold = (classes: string | undefined) => /(^|\s)text-gold(\s|$)/.test(classes ?? "");

const link = (label: string, slug: string): NavItem => ({ type: "link", label, href: slug === "home" ? "/" : `/${slug}`, slug });
const group = (key: string, label: string, slugs: string[]): NavItem => ({
  type: "group",
  key,
  label,
  children: slugs.map((slug) => ({ label: `«${slug}»`, href: `/${slug}`, slug })),
});
const grouped: NavItem[] = [
  link("Αρχική", "home"),
  group("about", "Σχετικά με τον Ιατρό", ["about", "gallery"]),
  group("services", "Υπηρεσίες", ["services", "consultation", "cystoscopy"]),
  link("Επικοινωνία", "contact"),
];

// Captured from the Navbar as it stood before groups existed (a differential render of navbar.tsx, three links, current
// page /menu): the markup a document WITHOUT groups must keep producing, byte for byte — such a site's static HTML.
// Plan 36 WP2 changed it on purpose: 14 px labels at .12em tracking (audit I30) and gap-5 below xl. Plan 41 added
// `-my-1 py-1`: a 28 px tap target that leaves the row's look as it was. SITE-007 named it in the page's language.
// RS-AUDIT-COMPONENTS ENGINE-12 added `aria-current="page"` on the current link, as the grouped menu has it: nothing visible.
// RS-HEADER-POLISH added `whitespace-nowrap` on the links, as the grouped menu has it: only a label that used to wrap changes.
const GOLDEN_FLAT_NAV =
  '<nav class="hidden items-center gap-5 lg:flex xl:gap-7" aria-label="Κύρια πλοήγηση">' +
  '<a aria-current="page" class="-my-1 py-1 text-sm font-medium tracking-[0.12em] case-menu transition-colors hover:text-gold whitespace-nowrap text-gold" href="/el/menu">Μενού</a>' +
  '<a class="-my-1 py-1 text-sm font-medium tracking-[0.12em] case-menu transition-colors hover:text-gold whitespace-nowrap text-foreground/85" href="/el/about">Η ιστορία μας</a>' +
  '<a class="-my-1 py-1 text-sm font-medium tracking-[0.12em] case-menu transition-colors hover:text-gold whitespace-nowrap text-foreground/85" href="/el/contact">Επικοινωνία</a>' +
  "</nav>";

test("no groups: the legacy markup, byte for byte (a site without groups keeps its static HTML)", () => {
  const items = [link("Μενού", "menu"), link("Η ιστορία μας", "about"), link("Επικοινωνία", "contact")];
  assert.equal(render(items, "/menu"), GOLDEN_FLAT_NAV);
});

test("no groups, with Home listed (homeLink): Home is one more plain link, still no list and no button", () => {
  const html = render([link("Αρχική", "home"), link("Μενού", "menu")], "/");
  assert.ok(html.startsWith('<nav class="hidden items-center gap-5 lg:flex xl:gap-7" aria-label="Κύρια πλοήγηση"><a aria-current="page" class="'));
  assert.ok(html.includes('href="/el"') && !html.includes("<ul") && !html.includes("<button"));
  assert.equal(count(html, /aria-current="page"/g), 1, "only the current page (Home) is marked");
});

test("spread (the centred header): a spacer between two items grows from the minimum gap to 4 rem, the rest is shared by both ends; the minimum is the old gap", () => {
  const flat = render([link("Μενού", "menu"), link("Η ιστορία μας", "about"), link("Επικοινωνία", "contact")], "/menu", "Κύρια πλοήγηση", true);
  assert.ok(flat.startsWith('<nav class="hidden items-center justify-center lg:flex lg:flex-1" aria-label="Κύρια πλοήγηση">'), "the nav fills the room and centres what the cap leaves");
  assert.ok(!flat.includes("gap-5"), "no fixed gap: the spacers are the gap");
  const spacers = [...flat.matchAll(/<span aria-hidden="true" class="([^"]*)"><\/span>/g)].map((m) => m[1]);
  assert.equal(spacers.length, 4, "a spacer before every item and one after the last: the outer gaps equal the inner ones");
  assert.ok(flat.indexOf("<span aria-hidden") < flat.indexOf("<a "), "the first spacer comes before the first item");
  assert.ok(flat.endsWith('</span></nav>'), "the last spacer closes the menu");
  spacers.forEach((classes, index) => {
    const outer = index === 0 || index === spacers.length - 1;
    assert.match(classes, /(^|\s)grow(\s|$)/);
    assert.match(classes, /(^|\s)shrink-0(\s|$)/, "never below the minimum, so the row's measurement still sees the menu's real width");
    assert.ok(!/basis-/.test(classes), "a width counts in every engine's minimum width, a flex-basis does not (Firefox, WebKit)");
    // The outer spacers are 1 rem smaller: the row's own gap-4 lies beside them, so outer gap = inner gap.
    assert.match(classes, outer ? /(^|\s)w-1(\s|$)/ : /(^|\s)w-5(\s|$)/, outer ? "outer minimum w-1 (+ the row's gap-4 = gap-5)" : "the minimum is the former gap-5 ...");
    assert.match(classes, outer ? /(^|\s)xl:w-3(\s|$)/ : /(^|\s)xl:w-7(\s|$)/, outer ? "outer xl:w-3 (+ gap-4 = gap-7 from xl)" : "... and gap-7 from xl");
    assert.match(classes, outer ? /(^|\s)max-w-12(\s|$)/ : /(^|\s)max-w-16(\s|$)/, outer ? "outer cap 3 rem (+ gap-4 = 4 rem)" : "the cap is 4 rem");
  });
  const groupedHtml = render(grouped, "/", "Κύρια πλοήγηση", true);
  assert.match(groupedHtml, /^<nav class="hidden self-stretch lg:flex lg:flex-1" aria-label="Κύρια πλοήγηση"><ul class="flex flex-1 justify-center">/);
  assert.equal(count(groupedHtml, /<li aria-hidden="true" role="presentation" class="w-5 shrink-0 grow max-w-16"><\/li>/g), 3, "between four items: three inner spacers");
  assert.equal(count(groupedHtml, /<li aria-hidden="true" role="presentation" class="w-1 shrink-0 grow max-w-12"><\/li>/g), 2, "and one outer spacer at each end, as <li role=presentation> so the list stays ul > li");
  assert.ok(!render(grouped, "/").includes("max-w-16"), "without `spread` (the classic header) the menu has no spacers");
});

test("RS-HEADER-POLISH: no top-level label wraps, flat or grouped, so a full row overflows (and collapses) instead of squeezing", () => {
  const flat = render([link("Ο Ιατρός", "about"), link("Ο Χώρος", "gallery")], "/");
  const labelClasses = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag} [^>]*class="([^"]*)"`, "g"))].map((m) => m[1]);
  const flatLinks = labelClasses(flat, "a");
  assert.equal(flatLinks.length, 2);
  for (const classes of flatLinks) assert.match(classes, /(^|\s)whitespace-nowrap(\s|$)/);
  const groupedHtml = render(grouped, "/");
  // The group buttons and the top-level links, not the links inside a panel (those may wrap in their card).
  const topLevel = [...groupedHtml.matchAll(/<li data-nav-group|<li class="flex items-center"><a [^>]*class="([^"]*)"|<button [^>]*class="([^"]*)"/g)];
  const nowrap = topLevel.map((m) => m[1] ?? m[2]).filter(Boolean);
  assert.ok(nowrap.length >= 3);
  for (const classes of nowrap) assert.match(classes, /(^|\s)whitespace-nowrap(\s|$)/);
});

test("RS-HEADER-POLISH: a drop-down panel hangs from the group's right edge when it would pass the screen's right edge", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/layout/desktop-nav.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.match(source, /cx\("absolute top-full", alignEnd \? "right-0" : "left-0", "z-50 pt-2"\)/);
  assert.match(source, /const overRightPx = itemBox\.left \+ width - \(document\.documentElement\.clientWidth - PANEL_SCREEN_MARGIN_PX\);/);
  assert.ok(!source.includes("window.innerWidth"), "the screen's width is clientWidth: a scrollbar is not room");
  assert.match(source, /const overLeftPx = PANEL_SCREEN_MARGIN_PX - \(itemBox\.right - width\);/);
  assert.match(source, /setAlignEnd\(passesRight && \(fitsLeftOfEnd \|\| overLeftPx < overRightPx\)\);/, "neither side keeps the margin: the side with more room");
  // Measured again on a resize while the panel is open, and the listener is removed with the panel.
  assert.match(source, /window\.addEventListener\("resize", measure\);\s+return \(\) => window\.removeEventListener\("resize", measure\);/);
  // The row does not clip (that cut the panels): the header does, at the screen's edge.
  const classes = readFileSync(resolve(process.cwd(), "src/components/layout/navbar-classes.ts"), "utf8");
  assert.ok(!/HEADER_ROW(_CENTERED)?_CLASS =[^;]*overflow-x-clip/.test(classes.replace(/\n\s+/g, " ")), "no overflow clip on the row");
  assert.ok(classes.includes('FLOATING_HEADER_CLASS = "pointer-events-none fixed inset-x-0 top-0 z-40 overflow-x-clip"'));
});

test("navbar.tsx: the row is measured anew once the fonts are in, unless the header unmounted first", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/layout/navbar.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.match(source, /document\.fonts\.ready\.then\(\(\) => \{\s+if \(!unmounted\) reopen\(\);/);
  assert.match(source, /unmounted = true;/);
});

test("groups, closed: a button per group, its panel in the HTML but hidden, links crawlable", () => {
  const html = render(grouped, "/contact");
  assert.match(html, /^<nav class="hidden self-stretch lg:flex" aria-label="Κύρια πλοήγηση"><ul class="flex gap-5">/, "gap-5 at every width: a wider gap from xl crowded a two-line brand name");
  assert.equal(count(html, /<button /g), 2);
  assert.equal(count(html, /aria-expanded="false"/g), 2);
  assert.equal(count(html, /<button type="button" aria-expanded="false" aria-controls="/g), 2, "a group button never submits a form: type=button");
  assert.deepEqual([...html.matchAll(/<li data-nav-group="([^"]+)"/g)].map((m) => m[1]), ["about", "services"], "every group <li> carries data-nav-group (also the instance gate's marker)");
  assert.equal(count(html, /<div id="[^"]+" hidden="" class="absolute top-full left-0 z-50 pt-2"/g), 2);
  for (const href of ["/el/about", "/el/gallery", "/el/services", "/el/consultation", "/el/cystoscopy"]) {
    assert.ok(html.includes(`href="${href}"`), `${href} is a real link in the static HTML`);
  }
  assert.ok(!html.includes("aria-haspopup"), "the hamburger stays the only header button with aria-haspopup=dialog");
  assert.ok(!html.includes('role="menu"'), "disclosure navigation, not an application menu");
});

test("groups: aria-controls points at the panel, and two groups never share an id", () => {
  const html = render(grouped, "/");
  const controls = [...html.matchAll(/aria-controls="([^"]+)"/g)].map((m) => m[1]);
  const panels = [...html.matchAll(/<div id="([^"]+)" hidden=""/g)].map((m) => m[1]);
  assert.equal(controls.length, 2);
  assert.deepEqual(controls, panels);
  assert.notEqual(controls[0], controls[1]);
});

test("groups: the current child carries aria-current and colours its group; the group's chevron and the plain items follow the same rule", () => {
  const html = render(grouped, "/gallery");
  assert.ok(isGold(html.match(/<a aria-current="page" class="([^"]*)" href="\/el\/gallery">/)?.[1]), "the current child is gold and marked");
  const buttons = [...html.matchAll(/<button [^>]*class="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(isGold(buttons[0]), "«Σχετικά με τον Ιατρό» holds the current page");
  assert.ok(!isGold(buttons[1]) && /text-foreground\/85/.test(buttons[1]), "«Υπηρεσίες» does not");
  assert.equal(count(html, /aria-current="page"/g), 1);
  const home = render(grouped, "/");
  assert.ok(isGold(home.match(/<a aria-current="page" class="([^"]*)" href="\/el">/)?.[1]), "a plain top-level link is marked too");
  assert.ok(!isGold(html.match(/<a class="([^"]*)" href="\/el">/)?.[1]), "and only while it is the current page");
});

test("a group with its own page: the label is a real link, a separate named chevron button opens the list (APG top-level links)", () => {
  const withPage: NavItem[] = grouped.map((item) =>
    item.type === "group" && item.key === "services" ? { ...item, page: { href: "/services", slug: "services" } } : item,
  );
  const html = render(withPage, "/");
  const li = html.match(/<li data-nav-group="services"[^>]*>([\s\S]*?)<\/li><li/)?.[1] ?? "";
  assert.match(li, /^<a class="[^"]*" href="\/el\/services">Υπηρεσίες<\/a><button type="button" aria-expanded="false" aria-controls="[^"]+" aria-label="nav.submenu"/, li);
  assert.ok(/<button [^>]*class="[^"]*\bsize-6\b/.test(li), "the chevron button is a 24 px target");
  assert.equal(count(li, /<svg /g), 1, "the chevron is the button's only content");
  assert.equal(count(html, /<button /g), 2, "still one button per group");
  assert.ok(html.includes('href="/el/consultation"'), "the dropdown keeps each service's own page");
  const here = render(withPage, "/services");
  assert.ok(isGold(here.match(/<a aria-current="page" class="([^"]*)" href="\/el\/services">Υπηρεσίες<\/a>/)?.[1]), "on its page the label is marked and gold");
  // The group without a page keeps its markup: a button that is the label.
  assert.match(html, /<li data-nav-group="about"[^>]*><button type="button" aria-expanded="false" aria-controls="[^"]+" class="[^"]*">Σχετικά με τον Ιατρό<svg/);
});

test("groups: 12 children are 12 links in one scrollable card that can never outgrow the viewport", () => {
  const slugs = Array.from({ length: 12 }, (_, i) => `service-${i + 1}`);
  const html = render([group("services", "Υπηρεσίες", slugs)], "/");
  assert.equal(count(html, /<li><a /g), 12);
  assert.match(html, /<ul class="max-h-\[calc\(100dvh-6rem\)\][^"]*overflow-y-auto[^"]*">/);
});

test("Navbar with menu groups: the landmark takes the localized nav.mainNav, the group buttons are in the header, and the hamburger is still the ONLY aria-haspopup=dialog", () => {
  // The whole closed header (the providers a client Navbar needs in node: see navbar-golden.test.ts).
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const full = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const navbar = createElement(Navbar, {
    brand: { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "" },
    items: grouped,
    mobileItems: grouped,
    cta: null,
    logoUrl: "/media/logo.svg",
    mobileLayout: "centered",
    showBrandLine: false,
    phone: "+30 210 7000000",
    currentPath: "/gallery",
  });
  const html = renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el/gallery" }, createElement(NextIntlClientProvider, full, navbar)),
    ),
  );
  assert.ok(html.includes(`aria-label="${el.nav.mainNav}"`), "the grouped landmark is named in the visitor's language");
  assert.ok(!html.includes(`aria-label="Main navigation"`), "and not by the legacy English literal");
  assert.equal(count(html, /<li data-nav-group=/g), 2);
  assert.equal(count(html, /aria-haspopup="dialog"/g), 1, "the group buttons carry no aria-haspopup: the hamburger is the only one (the live probes select on it)");
  assert.equal(count(html, /<img /g), 1, "and the mark is still the only <img>");
});

test("the doctor example's menu draws as Αρχική · Γνωρίστε μας ▾ · Υπηρεσίες ▾ · Επικοινωνία, and Home is a plain link", () => {
  // The example is read straight from content/examples/, so this holds whichever document content.json currently is.
  const readers = createReaders(parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"))), { assertSample: false });
  for (const [locale, top] of [
    ["el", ["Αρχική", "Γνωρίστε μας", "Υπηρεσίες", "Επικοινωνία"]],
    ["en", ["Home", "About us", "Services", "Contact"]],
  ] as const) {
    const html = render(readers.getNav(locale).header, "/services");
    const found = [...html.matchAll(/<(?:a|button)\b[^>]*>(?:<span[^>]*>)?([^<]+)<\/(?:a|button|span)>/g)].map((m) => m[1]);
    assert.deepEqual(found.slice(0, 1), [top[0]], `${locale}: Home is the first, plain link`);
    for (const label of top.slice(1, 3)) assert.ok(html.includes(`>${label}<svg`), `${locale}: «${label}» is a disclosure button with its chevron`);
    assert.ok(html.includes(`>${top[3]}</a>`), `${locale}: ${top[3]} is a plain link`);
    assert.deepEqual([...html.matchAll(/<li data-nav-group="([^"]+)"/g)].map((m) => m[1]), ["about", "services"], locale);
    assert.equal(count(html, /aria-current="page"/g), 1, `${locale}: /services is the current page, once`);
  }
});

test("desktop-nav.tsx: a client component that imports neither content, the readers nor Radix (bundle budget)", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/layout/desktop-nav.tsx"), "utf8");
  assert.ok(source.startsWith('"use client"'));
  assert.ok(!source.includes("@/lib/content") && !source.includes("@/lib/readers"));
  assert.ok(!/from "(radix-ui|@radix-ui\/[^"]+)"/.test(source), "hand-rolled disclosure: Radix NavigationMenu would add ~6.6 KB gz to every page");
  assert.ok(source.includes("data-nav-group"), "the marker the instance gates grep");
  assert.ok(source.includes("`link:${item.slug}`") && source.includes("`group:${item.key}`"), "keys are prefixed: a page slug and a group key are separate namespaces and may coincide");
});

test("a collapsed menu (the header row cannot hold it) is hidden at every width, flat or grouped", () => {
  // Live test 2026-10-04: five top-level pages pushed «ΡΑΝΤΕΒΟΥ» off the screen at 1024–1440 px; navbar.tsx now
  // measures its row and collapses the menu to the hamburger.
  const collapsedHtml = (items: NavItem[]) =>
    renderToStaticMarkup(
      createElement(NextIntlClientProvider, intl, createElement(DesktopNav, { items, pathname: "/", ariaLabel: "Κύρια πλοήγηση", collapsed: true })),
    );
  assert.match(collapsedHtml([link("Μενού", "menu"), link("Επικοινωνία", "contact")]), /^<nav class="hidden" aria-label="Κύρια πλοήγηση">/);
  assert.match(collapsedHtml(grouped), /^<nav class="hidden" aria-label="Κύρια πλοήγηση">/);
  // The header measures after mount (server HTML = the full row), reopens when the row is wide enough or the
  // xl breakpoint is crossed, and shows its hamburger at every width while collapsed.
  const navbar = readFileSync(resolve(process.cwd(), "src/components/layout/navbar.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.match(navbar, /const \[navCollapsed, setNavCollapsed\] = useState\(false\);/);
  assert.match(navbar, /new ResizeObserver\(check\)/);
  // RS-HEADER-POLISH: crossing sm, md, lg or xl measures again even when the row was open (the floating card's box is the
  // same at 1279 and 1280 px, so the observer alone never saw the name appear there), and forgets what the old classes needed.
  assert.match(navbar, /const \[breakpointCrossings, setBreakpointCrossings\] = useState\(0\);/);
  assert.match(navbar, /setBreakpointCrossings\(\(count\) => count \+ 1\);/);
  assert.match(navbar, /const BREAKPOINT_MEDIA = \["\(min-width: 640px\)", "\(min-width: 768px\)", "\(min-width: 1024px\)", XL_QUERY\];/);
  assert.match(navbar, /for \(const query of queries\) query\.addEventListener\("change", reopen\);/);
  assert.match(navbar, /needed\.current = \{ \.\.\.NOTHING_NEEDED \};\n\s+setNavCollapsed\(false\);\n\s+setNameHidden\(false\);/);
  // The fit check runs before the browser paints.
  assert.match(navbar, /useLayoutEffect\(\(\) => \{\n\s+const row = rowRef\.current;/);
  // RS-HEADER-POLISH: every item of the row is observed too (a font or name change resizes an item, not the row).
  assert.match(navbar, /observer\.observe\(child\)/);
  // The side panel's hamburger hides from lg unless the row collapsed; with the bar or the tab bar (plan 42) it only
  // shows for a collapsed desktop row; with the top bar never.
  assert.match(navbar, /const hamburgerWidths = drawer \? !navCollapsed && "lg:hidden" : navCollapsed && !top \? "hidden lg:inline-flex" : "hidden";/);
  assert.match(navbar, /\{\.\.\.menuButton\(hamburgerWidths, centered\)\}/);
  assert.match(navbar, /collapsed=\{navCollapsed\}/);
});
