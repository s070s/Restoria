import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { MobileNavPanel } from "@/components/layout/mobile-nav";
import { Navbar } from "@/components/layout/navbar";
import { BRAND_LINK_TARGET, menuButton } from "@/components/layout/navbar-classes";
import { Sheet } from "@/components/ui/sheet";
import { centeredLogoUrl, MOBILE_LAYOUTS } from "@/lib/mobile-layout";
import { mobileNavItems, type NavItem, type NavLink } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * The mobile header and the menu sheet's chrome (p33-11): the `site.header.mobileLayout` setting, the closed
 * header in both layouts, the sheet's inside (`MobileNavPanel`, rendered under an open `<Sheet>` because
 * Radix's Portal renders nothing on the server) and the guards on the sources. The classic header's HTML is
 * pinned byte for byte by navbar-golden.test.ts; this file covers what the centred layout ADDS.
 * Behaviour (focus return, the geometry at 320-393 px) is browser-only: the live check, not a test.
 */

const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

// The providers a client component needs in node (why: see navbar-golden.test.ts): a stub app router, the
// pathname and the intl messages. NextIntlClientProvider types `children` as required and
// react/no-children-prop forbids the prop form, hence the cast.
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const render = (node: ReactNode, locale: "el" | "en" = "el") => {
  const intl = {
    locale,
    messages: locale === "el" ? el : en,
    timeZone: "Europe/Athens",
    onError() {},
  } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: `/${locale}/about` }, createElement(NextIntlClientProvider, intl, node)),
    ),
  );
};
const count = (html: string, needle: string) => html.split(needle).length - 1;
/** The first tag matching `pattern` (attribute ORDER is React's business, so assert on substrings). */
const openTag = (html: string, pattern: RegExp): string => {
  const tag = html.match(pattern)?.[0];
  assert.ok(tag, `no tag matching ${pattern}`);
  return tag;
};

const link = (slug: string, label: string, href = `/${slug}`): NavLink => ({ slug, label, href });
const item = (l: NavLink): NavItem => ({ type: "link", ...l });
const HOME = item(link("home", "Αρχική", "/"));
const ABOUT = item(link("about", "Ο Ιατρός"));
const CONTACT = item(link("contact", "Επικοινωνία"));
const brand = { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "Ουρολόγος" };
const CTA = { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true };

// --- the pure rule ------------------------------------------------------------------------------

test("centeredLogoUrl: the centred header needs BOTH the setting and a mark", () => {
  assert.deepEqual([...MOBILE_LAYOUTS], ["start", "centered"]);
  assert.equal(centeredLogoUrl("centered", "/media/logo.svg"), "/media/logo.svg");
  assert.equal(centeredLogoUrl("centered", null), null, "centred without a logo falls back to the classic header");
  assert.equal(centeredLogoUrl("centered", ""), null, "an empty url is no logo");
  assert.equal(centeredLogoUrl("start", "/media/logo.svg"), null, "start = today's header even with a logo");
  assert.equal(centeredLogoUrl(undefined, "/media/logo.svg"), null, "the default is start");
});

// --- the schema field -----------------------------------------------------------------------------

test("site.header.mobileLayout: defaults to start, accepts centered, rejects anything else; the doctor example sets centered", () => {
  // `content/content.json` is whichever document the working tree holds (the doctor example, or another one
  // after `npm run use-example`), and `site` / `pages` are core fields on both — so the checks below keep the
  // document's own `site.header` (a doctor document's menu groups included: a page's `nav.group` must resolve).
  type Doc = { site?: { header?: Record<string, unknown> }; pages?: Array<{ nav?: { group?: unknown } | null }> } & Record<string, unknown>;
  const base = JSON.parse(read("content", "content.json")) as Doc;
  const withLayout = (mobileLayout: unknown) => ({
    ...structuredClone(base),
    site: { ...structuredClone(base.site ?? {}), header: { ...structuredClone(base.site?.header ?? {}), mobileLayout } },
  });
  // A document that predates `site` predates menu groups too, so the pages' `nav.group` goes with it.
  const bare = structuredClone(base);
  delete bare.site;
  for (const page of bare.pages ?? []) if (page.nav) delete page.nav.group;
  assert.equal(parseContent(bare).site.header.mobileLayout, "start", "an older document keeps today's header");
  assert.equal(parseContent(withLayout("centered")).site.header.mobileLayout, "centered");
  assert.equal(parseContent(withLayout(undefined)).site.header.mobileLayout, "start");
  assert.throws(() => parseContent(withLayout("middle")), "an unknown layout is a schema error, not a silent fallback");
  const example = parseContent(JSON.parse(read("content", "examples", "doctor.content.json")));
  assert.equal(example.site.header.mobileLayout, "centered");
  assert.ok(example.identity.logo, "the example has a logo, so the centred header is effective there");
});

// --- the closed header ------------------------------------------------------------------------------

type NavbarProps = ComponentProps<typeof Navbar>;
const navbarProps = (over: Partial<NavbarProps> = {}): NavbarProps => ({
  brand,
  items: [ABOUT, CONTACT],
  mobileItems: [HOME, ABOUT, CONTACT],
  cta: CTA,
  logoUrl: "/media/logo.svg",
  showBrandLine: false,
  phone: "+30 210 7000000",
  currentPath: "/about",
  ...over,
});
const header = (over: Partial<NavbarProps> = {}) => render(createElement(Navbar, navbarProps(over)));

test("centred header: hamburger LEFT, mark centred, name sr-only until xl, the pill from sm, only the call icon beside it below sm", () => {
  const html = header({ mobileLayout: "centered" });
  assert.ok(html.includes('<header data-mobile-layout="centered" class="'), "the marker attribute lives on the header");
  assert.ok(html.includes("grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 px-2 lg:flex lg:gap-4"), "three tracks below lg, the flex row from lg");
  assert.ok(html.indexOf('aria-haspopup="dialog"') < html.indexOf("<img"), "the hamburger precedes the mark in DOM order");
  const trigger = openTag(html, /<button[^>]*aria-haspopup="dialog"[^>]*>/);
  assert.ok(/\bsize-11\b/.test(trigger) && !/\bsize-8\b/.test(trigger), "the hamburger is 44 px (size-11 replaces size-8)");
  assert.ok(trigger.includes('aria-label="Άνοιγμα μενού πλοήγησης"') && trigger.includes("lg:hidden"));
  // `data-header-name` marks the name for the pre-paint fit script (`header-fit-script.ts`).
  assert.match(html, /<span class="sr-only [^"]*xl:not-sr-only[^"]*" data-header-name="">Ανδρέας Δειγματιάς<\/span>/, "the name is the link's accessible name, drawn from xl");
  // UPGRADE.md issue 3: at 1.7rem a two-line name ran into a grouped menu's first item from 1280 px up.
  const name = html.match(/<span class="(sr-only [^"]*xl:not-sr-only[^"]*)" data-header-name="">/)?.[1] ?? "";
  assert.ok(/\btext-2xl\b/.test(name) && !name.includes("1.7rem"), "the drawn name is 1.5rem, not the classic 1.7rem");
  assert.ok(openTag(html, /<a [^>]*justify-self-center[^>]*>/).includes("shrink-0"), "the brand never shrinks, so a name too wide for the row makes the row overflow and the header leaves it out (RS-HEADER-POLISH)");
  assert.ok(html.includes("justify-self-center"), "the mark sits on the middle track");
  assert.ok(html.includes('<div class="hidden lg:block">'), "the language switcher leaves the bar below lg");
  const call = openTag(html, /<a [^>]*href="tel:[^"]*"[^>]*>/);
  assert.ok(/\bsize-11\b/.test(call) && /\blg:-mx-1\.5\b/.test(call) && !/\blg:size-8\b/.test(call) && !/\bhidden\b/.test(call), "the phone icon stays in the bar at every width: a 44 px target that holds 32 px of the row from lg (plan 36 WP2, RS-HEADER-POLISH)");
  assert.ok(html.includes("hidden rounded-full px-5 tracking-widest case-buttons whitespace-nowrap sm:inline-flex"), "the booking pill keeps its sm threshold (p33-06/p33-07)");
  assert.equal(count(html, 'aria-haspopup="dialog"'), 1, "the hamburger is the ONLY aria-haspopup=dialog in the header (p33-03 probes it)");
  assert.equal(count(html, "<img"), 1, "the mark is the ONLY <img> in the header (p33-03 probes it)");
  assert.ok(!header({ mobileLayout: "centered", showBrandLine: true }).includes("Ουρολόγος"), "the brand line is not drawn in the centred header, even when it is switched on");
  assert.ok(header({ showBrandLine: true }).includes("Ουρολόγος"), "control: the same switch prints it in the classic header");
});

test("centred header: 'centered' without a logo, and layout 'start', render the classic header exactly", () => {
  const classic = header({ logoUrl: null });
  assert.equal(header({ logoUrl: null, mobileLayout: "centered" }), classic, "no mark to centre: identical to the classic header");
  assert.ok(!classic.includes("data-mobile-layout"), "the classic header carries no new attribute (a site's static HTML stays as it was)");
  const start = header();
  assert.equal(header({ mobileLayout: "start" }), start, "explicit start = the default");
  assert.ok(!start.includes("data-mobile-layout") && !start.includes("grid-cols-"), "start with a logo is p17-28's row, unchanged");
});

test("the doctor example renders the centred header end to end: readers -> SiteShell's props -> Navbar", () => {
  const readers = createReaders(parseContent(JSON.parse(read("content", "examples", "doctor.content.json"))), { assertSample: false });
  const site = readers.getSite();
  const logoUrl = readers.mediaUrl(readers.getIdentity().logo);
  assert.ok(logoUrl, "the example's logo resolves to a url");
  const html = header({ mobileLayout: site.header.mobileLayout, logoUrl });
  assert.ok(html.includes('<header data-mobile-layout="centered" class="'));
  assert.ok(html.includes(`<img src="${logoUrl}"`), "the mark is the example's logo");
  const nav = readers.getNav("el");
  const sheet = mobileNavItems(nav.header, nav.homeLabel, site.header.homeLink);
  assert.equal(sheet.filter((entry) => entry.type === "link" && entry.slug === "home").length, 1, "exactly one Home row reaches the sheet");
});

// --- the sheet's content ------------------------------------------------------------------------------

type PanelProps = ComponentProps<typeof MobileNavPanel>;
const panelProps = (over: Partial<PanelProps> = {}): PanelProps => ({
  items: [HOME, ABOUT, CONTACT],
  pathname: "/about",
  brand,
  logoUrl: "/media/logo.svg",
  cta: CTA,
  ...over,
});
// Radix's Portal renders nothing on the server, so SheetContent cannot be string-rendered; the panel
// inside it can, under an open <Sheet> root (all SheetClose and SheetTitle need).
const panel = (over: Partial<PanelProps> = {}, locale: "el" | "en" = "el") =>
  render(createElement(Sheet, { open: true }, createElement(MobileNavPanel, panelProps(over))), locale);

test("centred sheet: top bar with the × on the LEFT, the mark in the middle, an sr-only title, a scrolling list, a pinned footer", () => {
  const html = panel();
  const start = html.indexOf('<div class="flex h-16 shrink-0 items-center justify-between border-b border-border px-2 md:h-20 md:px-6">');
  assert.ok(start >= 0, "the top bar is as tall as the header row (and has its md gutter), so the × lands where the hamburger was");
  const bar = html.slice(start, html.indexOf("</h2></div>", start) + 11);
  const close = openTag(bar, /<button[^>]*>/);
  assert.ok(close.includes('data-slot="sheet-close"') && close.includes('aria-label="Κλείσιμο μενού"') && /\bsize-11\b/.test(close), "a 44 px, localised close button");
  assert.ok(bar.indexOf("<button") < bar.indexOf("<img"), "× first (LEFT), then the mark");
  const home = openTag(bar, /<a [^>]*>/);
  assert.ok(home.includes('aria-label="Ανδρέας Δειγματιάς"') && home.includes('href="/el"'), "the mark links home; the name is its accessible name");
  assert.ok(bar.includes('<span aria-hidden="true" class="size-11"></span>'), "an empty spacer keeps the mark centred");
  assert.match(bar, /<h2[^>]*class="[^"]*\bsr-only\b[^"]*"[^>]*>Ανδρέας Δειγματιάς<\/h2>/, "Radix requires a title; it is screen-reader only here");
  assert.ok(html.includes('<nav aria-label="Πλοήγηση ιστότοπου" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 [@media(max-height:34rem)]:flex-none [@media(max-height:34rem)]:overflow-visible py-3">'), "the list is the only scrolling region, except under 34rem tall, where the sheet scrolls as one (AUD-10-a-007)");
  assert.ok(html.includes("shrink-0 space-y-4 border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"), "the footer is pinned and safe-area aware");
  assert.ok(!html.includes('data-slot="sheet-header"'), "no title strip in the centred sheet");
});

test("classic sheet: the wordmark title keeps p17-35's heading weight, no top bar, no mark", () => {
  const html = panel({ logoUrl: null });
  const title = openTag(html, /<h2[^>]*>/);
  assert.ok(title.includes("font-display text-xl tracking-wide") && title.includes('style="font-weight:var(--heading-weight, 500)"'), "the VISIBLE title follows theme.textStyles' heading weight");
  assert.ok(html.includes('data-slot="sheet-header" class="flex flex-col gap-0.5 p-4 pr-16"'), "the header reserves the corner the primitive's × occupies");
  assert.ok(!html.includes("<img") && !html.includes("h-16 shrink-0"), "no mark and no top bar in the classic sheet");
  assert.ok(html.includes('shrink-0 space-y-4 border-t border-border p-6"'), "today's p-6 footer");
});

test("sheet rows: 44 px, the current page is marked, home is the locale root, and a group's children stay reachable", () => {
  const flat = panel({ items: [HOME, ABOUT, CONTACT], pathname: "/about" });
  assert.equal(count(flat, "min-h-11 w-full items-center"), 3, "every row is a 44 px target");
  assert.equal(count(flat, 'aria-current="page"'), 1);
  assert.ok(/<a aria-current="page"[^>]*href="\/el\/about"/.test(flat));
  assert.ok(flat.includes('href="/el">Αρχική</a>'), "home is the locale root");
  const services: NavItem = {
    type: "group",
    key: "services",
    label: "Υπηρεσίες",
    children: [link("consultation", "Ιατρική Επίσκεψη"), link("cystoscopy", "Κυστεοσκόπηση")],
  };
  // p33-11 lists a group's children as plain rows and p33-27 moves them into a disclosure: either way
  // every child is reachable from the sheet (nothing here pins which of the two renders).
  const grouped = panel({ items: [HOME, services], pathname: "/cystoscopy" });
  assert.ok(grouped.includes('href="/el/consultation">Ιατρική Επίσκεψη</a>') && grouped.includes('href="/el/cystoscopy">Κυστεοσκόπηση</a>'));
});

test("sheet group with its own page: the label is a link row, a separate 44 px named button expands the list of each service's page", () => {
  const services: NavItem = {
    type: "group",
    key: "services",
    label: "Υπηρεσίες",
    children: [link("consultation", "Ιατρική Επίσκεψη"), link("cystoscopy", "Κυστεοσκόπηση")],
    page: { href: "/services", slug: "services" },
  };
  const html = panel({ items: [HOME, services], pathname: "/contact" });
  const row = html.match(/<li data-nav-accordion="services">([\s\S]*?)<\/li><\/ul><\/li>/)?.[1] ?? "";
  assert.match(row, /<a [^>]*href="\/el\/services">Υπηρεσίες<\/a>/, "the label opens the group's page");
  const button = openTag(row, /<button[^>]*>/);
  assert.ok(button.includes('aria-expanded="false"') && button.includes('aria-label="Περισσότερες σελίδες: Υπηρεσίες"') && /\bsize-11\b/.test(button), button);
  assert.ok(row.includes('href="/el/consultation">Ιατρική Επίσκεψη</a>'), "the list keeps each service's own page");
  const onPage = panel({ items: [HOME, services], pathname: "/services" });
  assert.ok(/<a aria-current="page"[^>]*href="\/el\/services">Υπηρεσίες<\/a>/.test(onPage), "on its page the label is the current row");
  assert.ok(openTag(onPage.slice(onPage.indexOf('data-nav-accordion="services"')), /<button[^>]*>/).includes('aria-expanded="true"'), "and the group starts open there");
});

test("sheet Home fallback: a list with no Home row (no Home label in the document) gets the neutral message first; one that has Home gets no second", () => {
  const without = panel({ items: [ABOUT, CONTACT] });
  const rows = [...without.matchAll(/<a [^>]*href="(\/[a-z]{2}[^"]*)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows.slice(0, 3), [["/el", "Αρχική"], ["/el/about", "Ο Ιατρός"], ["/el/contact", "Επικοινωνία"]], "the messages' «Αρχική» stands in, first");
  const english = panel({ items: [ABOUT, CONTACT] }, "en");
  assert.ok(english.includes('href="/en">Home</a>'), "and in English it reads Home");
  const withHome = panel({ items: [HOME, ABOUT, CONTACT] });
  assert.equal(count(withHome, 'href="/el">'), 2, "the home link of the top bar plus ONE Home row, never two rows");
  // A label the document DID set wins over the message, and a header that lists Home in its own position keeps it there.
  const custom = panel({ items: [ABOUT, item(link("home", "Ιατρείο", "/")), CONTACT] });
  assert.ok(custom.includes('href="/el">Ιατρείο</a>') && !custom.includes('href="/el">Αρχική</a>'));
  assert.ok(custom.indexOf("Ο Ιατρός") < custom.indexOf("Ιατρείο"), "Home keeps its own position when the header already lists it");
});

test("sheet footer: the generic chat slot is empty unless a caller fills it (the WhatsApp / Viber circles come as `messengers`, p33-26); language buttons are 44 px; the CTA is a centred pill as wide as its text", () => {
  const empty = panel();
  assert.ok(empty.includes('<div class="flex flex-wrap items-center justify-between gap-3"><div class="flex items-center gap-3"></div>'), "an empty slot, not a placeholder");
  const filled = panel({ chat: createElement("a", { href: "https://wa.me/1", "aria-label": "WhatsApp" }, "w") });
  assert.ok(filled.includes('<div class="flex items-center gap-3"><a href="https://wa.me/1" aria-label="WhatsApp">w</a></div>'), "the slot sits left of the language switcher");
  assert.ok(empty.includes("inline-flex min-h-11 min-w-11 items-center justify-center"), "language buttons are 44 px in the sheet");
  const cta = openTag(empty, /<a [^>]*href="https:\/\/www\.doctoranytime\.gr\/x"[^>]*>/);
  assert.ok(cta.includes('target="_blank"') && cta.includes('rel="noopener noreferrer"'), "an external CTA opens in a new tab (p17-28)");
  assert.ok(/\bh-11\b/.test(cta) && /\bw-fit\b/.test(cta) && /\bmx-auto\b/.test(cta) && /\bpx-8\b/.test(cta) && !/ w-full /.test(cta), "a centred 44 px pill as wide as its text (RS-COMPACT-WIDTHS)");
  const internal = panel({ cta: { label: "Παραγγελία", href: "/order", external: false } });
  assert.ok(internal.includes('href="/el/order"') && !internal.includes("_blank"), "an internal CTA stays in the tab");
  assert.ok(!panel({ cta: null }).includes("rounded-full"), "no CTA, no pill");
});

test("the hamburger keeps its 44 px: no max-w-full to cap it at a bare cluster's 34 px (AUD-10-d-002)", () => {
  for (const className of [menuButton("lg:hidden", false).className, menuButton(false, true).className]) {
    assert.ok(!/\bmax-w-full\b/.test(className), `no max-w-full in "${className}"`);
    assert.ok(/\bsize-11\b/.test(className), `size-11 in "${className}"`);
  }
});

test("the brand link is a 44 px target in every header variant, and the centred one stays on the true centre (AUD-10-a-004)", () => {
  assert.equal(BRAND_LINK_TARGET, "min-h-11 min-w-11");
  const variants = {
    centred: openTag(header({ mobileLayout: "centered" }), /<a [^>]*justify-self-center[^>]*>/),
    "classic with logo": openTag(header(), /<a [^>]*group flex items-center gap-3[^>]*>/),
    "classic wordmark only": openTag(header({ logoUrl: null }), /<a [^>]*group flex flex-col[^>]*>/),
  };
  for (const [name, tag] of Object.entries(variants)) {
    assert.ok(/\bmin-h-11\b/.test(tag) && /\bmin-w-11\b/.test(tag), `${name}: min-h-11 and min-w-11 in ${tag}`);
  }
  assert.ok(/\bjustify-center\b/.test(variants.centred), "a logo narrower than 44 px stays on the true centre");
  assert.ok(/\bjustify-center\b/.test(variants["classic wordmark only"]), "the wordmark stays vertically centred");
});

// --- the phone, one tap away (plan 36 WP2, audit I10 / I53) ----------------------------------------------

test("the call icon: in the bar at every width in both layouts, 44 px on phones and 32 px on the desktop row; none without a number", () => {
  for (const mobileLayout of MOBILE_LAYOUTS) {
    const html = header({ mobileLayout });
    const call = openTag(html, /<a [^>]*href="tel:\+302107000000"[^>]*>/);
    assert.ok(/\bsize-11\b/.test(call) && !/\bhidden\b/.test(call), `${mobileLayout}: 44 px and never hidden`);
    assert.ok(/\b(md|lg):-mx-1\.5\b/.test(call) && !/\b(md|lg):size-8\b/.test(call), `${mobileLayout}: still 44 px, holding 32 px of the row once the desktop row takes over (RS-HEADER-POLISH)`);
    assert.ok(call.includes('aria-label="Καλέστε μας"') && call.includes('title="+30 210 7000000"'));
    for (const phone of ["", "   "]) {
      assert.ok(!header({ mobileLayout, phone }).includes('href="tel:'), `${mobileLayout}: no number, no call icon`);
    }
  }
});

test("the sheet's call row: a 44 px tel: link (label, then number) at the top of the pinned footer; none without a number", () => {
  const html = panel({ phone: "+30 210 7000000" });
  const row = openTag(html, /<a [^>]*data-call-row[^>]*>/);
  assert.ok(row.includes('href="tel:+302107000000"') && /\bmin-h-11\b/.test(row));
  assert.ok(/\bw-fit\b/.test(row) && !/ w-full /.test(row), "the card is as wide as its icon, label and number, left-aligned (RS-COMPACT-WIDTHS)");
  assert.ok(html.includes(">Καλέστε μας</span>") && html.includes(">+30 210 7000000</span>"), "the label and the readable number");
  assert.ok(panel({ phone: "+30 210 7000000" }, "en").includes(">Call us</span>"), "and in English");
  const footer = html.indexOf("shrink-0 space-y-4 border-t border-border");
  assert.ok(footer >= 0 && footer < html.indexOf("data-call-row") && html.indexOf("data-call-row") < html.indexOf('role="group"'), "inside the pinned footer, above the language switch");
  for (const phone of [undefined, null, ""]) assert.ok(!panel({ phone }).includes("data-call-row"), `phone ${String(phone)}: no row`);
  // The sheet is a Radix portal: what Navbar hands it is pinned in the source.
  assert.ok(read("src", "components", "layout", "navbar.tsx").includes("phone={callable ? phone : null}"));
});

// --- source guards -------------------------------------------------------------------------------------

test("mobile-nav.tsx is a client component that never imports content, and reads its messages with literal keys", () => {
  const src = read("src", "components", "layout", "mobile-nav.tsx");
  assert.ok(src.startsWith('"use client"'), "mobile-nav.tsx must be a client component");
  assert.ok(!/from "@\/lib\/(content|readers)"/.test(src), "mobile-nav.tsx must not import content or readers");
  assert.ok(src.includes('t("closeMenu")') && src.includes('t("mobileNav")') && src.includes('t("home")'), "literal t() calls: p17-39 deletes keys nothing greps");
  for (const catalogue of [el, en]) {
    assert.ok(catalogue.nav.closeMenu.trim() !== "" && catalogue.nav.mobileNav.trim() !== "");
  }
});

test("SiteShell hands the navbar the sheet's list and the layout setting; navbar.tsx keeps ONE hamburger and the marker attribute", () => {
  const shell = read("src", "components", "layout", "site-shell.tsx");
  assert.ok(shell.includes("const mobileItems = mobileNavItems(nav.header, nav.homeLabel, site.header.homeLink)") && shell.includes("mobileItems={mobileItems}"));
  assert.ok(shell.includes("mobileLayout={site.header.mobileLayout}"));
  assert.ok(shell.includes("items={nav.header}") && !shell.includes(".flatMap("), "the desktop menu gets the header as it is, groups included (no flat adaptor)");
  const navbar = read("src", "components", "layout", "navbar.tsx");
  assert.ok(navbar.includes("data-mobile-layout"), "the marker instance gates grep");
  assert.equal(navbar.match(/<MobileMenu\s/g)?.length, 1, "one sheet element, fetched on the first tap (plan 36 PERF §5.3)");
  assert.ok(
    !navbar.includes("<Sheet") && !navbar.includes('from "@/components/ui/sheet"') && !navbar.includes('from "@/components/layout/mobile-nav"'),
    "no dialog code in the header's first load: the dialog and its content live in mobile-nav.tsx",
  );
  // The loader is shared with the tab bar's sheet (plan 42), so it lives in its own small file.
  const loader = read("src", "components", "layout", "mobile-nav-load.ts");
  assert.ok(loader.includes('import("./mobile-nav")') && navbar.includes("loadMobileNav()"), "the menu file is loaded with import() on demand");
  assert.ok(navbar.includes("returnFocusTo={menuButtonRef}") && navbar.includes("ref={menuButtonRef}"), "the focus goes back to the hamburger on close");
  const nav = read("src", "components", "layout", "mobile-nav.tsx");
  assert.ok(nav.includes("<Sheet open={open} onOpenChange={onOpenChange}>") && nav.includes("returnFocusTo.current?.focus()"), "MobileMenu owns the dialog and hands the focus back");
  // The sheet is a Radix portal, so what Navbar hands it cannot be seen in a node render: pin the wiring in source.
  assert.ok(navbar.includes("logoUrl={centeredLogo}"), "the sheet is centred only when the HEADER is (a logo with layout start keeps the classic sheet)");
});

test("MobileNav's SheetContent (a portal, not renderable in node): from the left at 88% when centred, from the right otherwise, the primitive's × only in the classic sheet", () => {
  const src = read("src", "components", "layout", "mobile-nav.tsx");
  const content = src.slice(src.indexOf("<SheetContent"), src.indexOf("</SheetContent>"));
  assert.ok(content.includes('side={centered ? "left" : "right"}'));
  assert.ok(content.includes("showCloseButton={!centered}"), "the centred sheet draws its own × in the top bar; the classic one uses the primitive's");
  assert.ok(content.includes('closeLabel={t("closeMenu")}'), "the primitive's × is named in the visitor's language");
  assert.ok(content.includes("aria-describedby={undefined}"), "no SheetDescription: Radix's missing-description warning is opted out of explicitly");
  assert.ok(content.includes('centered && "gap-0 p-0 data-[side=left]:w-[88%]"'), "88% wide, no padding or gap: the top bar, list and footer own their spacing");
  assert.ok(content.includes('"border-border bg-background"'), "the classic sheet keeps the classes it always had");
});

test("sheet.tsx primitive: 44 px close button, a header that reserves its corner, a localisable label", () => {
  const src = read("src", "components", "ui", "sheet.tsx");
  assert.ok(src.includes('className="absolute top-1.5 right-1.5 size-11"'), "the built-in × is 44 px");
  assert.ok(src.includes('"flex flex-col gap-0.5 p-4 pr-16"'), "SheetHeader keeps a title out from under the ×");
  assert.ok(src.includes('closeLabel = "Close"') && src.includes("{closeLabel}"), "the sr-only label is a prop");
  assert.ok(!src.includes('<span className="sr-only">Close</span>'), "the English literal is gone");
});
