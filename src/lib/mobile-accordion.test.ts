import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { MobileNavPanel, toggleGroup } from "@/components/layout/mobile-nav";
import { Sheet } from "@/components/ui/sheet";
import type { NavItem, NavLink } from "@/lib/nav";
import el from "@/messages/el.json";

// The same node harness as mobile-header.test.ts (kept local on purpose: every engine todo owns its own
// test file): a stub app router, the pathname and the intl messages around an OPEN <Sheet>, because Radix's
// Portal renders nothing on the server while the panel INSIDE SheetContent renders fine under a Sheet root.
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el" }, createElement(NextIntlClientProvider, intl, node)),
    ),
  );

const link = (slug: string, label: string, href = `/${slug}`): NavLink => ({ slug, label, href });
const asItem = (l: NavLink): NavItem => ({ type: "link", ...l });
const group = (key: string, label: string, children: NavLink[]): NavItem => ({ type: "group", key, label, children });

// The doctor's real shape: two groups (one with 13 children: the hub + 12 services) and two plain links.
const SERVICE_NAMES = [
  "Ιατρική Επίσκεψη",
  "Ουρολογική Εξέταση Προστάτη",
  "Κυστεοσκόπηση",
  "Εύκαμπτη Ουρηθροσκόπηση",
  "Ουροροομετρία",
  "Ηλεκτρονική Συνταγογράφηση",
  "Βιοψία Προστάτη με Τεχνολογία Fusion",
  "Θεραπεία Καλοήθους Υπερπλασίας Προστάτη με Rezum",
  "Αξιολόγηση Γονιμότητας και Ανδρικής Υπογονιμότητας",
  "Στυτική Δυσλειτουργία",
  "Θεραπεία Κονδυλωμάτων HPV",
  "Φίμωση και Βραχύς Χαλινός",
];
const SERVICE_LINKS = SERVICE_NAMES.map((name, i) => link(`service-${i + 1}`, name));
const ITEMS: NavItem[] = [
  asItem(link("home", "Αρχική", "/")),
  group("about", "Σχετικά με τον Ιατρό", [link("about", "Ο Ιατρός"), link("gallery", "Ο Χώρος")]),
  group("services", "Υπηρεσίες", [link("services", "Όλες οι υπηρεσίες"), ...SERVICE_LINKS]),
  asItem(link("contact", "Επικοινωνία")),
];

type PanelProps = ComponentProps<typeof MobileNavPanel>;
const panel = (pathname: string, over: Partial<PanelProps> = {}) =>
  render(
    createElement(
      Sheet,
      { open: true },
      createElement(MobileNavPanel, {
        items: ITEMS,
        pathname,
        brand: { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "" },
        logoUrl: "/media/logo.svg",
        cta: null,
        ...over,
      }),
    ),
  );
const count = (html: string, needle: string) => html.split(needle).length - 1;
/** Just the scrolling list: the part of the sheet the accordion owns. */
const listOf = (html: string) => html.slice(html.indexOf("<nav "), html.indexOf("</nav>") + 6);
/** `[key, open]` per group in DOM order, read from each disclosure button. */
const groupStates = (html: string) =>
  [...html.matchAll(/<li data-nav-accordion="([^"]+)"><button[^>]*aria-expanded="(true|false)"/g)].map((m) => [m[1], m[2] === "true"] as const);

test("toggleGroup: single-open — the open group closes, another group replaces it", () => {
  assert.equal(toggleGroup(null, "services"), "services");
  assert.equal(toggleGroup("services", "services"), null);
  assert.equal(toggleGroup("about", "services"), "services");
});

test("the group holding the current page starts open, the others closed, never two", () => {
  assert.deepEqual(groupStates(panel("/service-7")), [["about", false], ["services", true]]);
  assert.deepEqual(groupStates(panel("/gallery")), [["about", true], ["services", false]]);
  assert.deepEqual(groupStates(panel("/")), [["about", false], ["services", false]], "the home page opens nothing");
  assert.deepEqual(groupStates(panel("/contact")), [["about", false], ["services", false]], "a top-level link opens nothing");
  for (const path of ["/", "/about", "/services", "/service-12", "/contact"]) {
    assert.ok(count(panel(path), 'aria-expanded="true"') <= 1, `at most one group open on ${path}`);
  }
});

test("each group is a disclosure: a button that controls its own list, never a link", () => {
  const html = panel("/service-7");
  for (const [, key] of [...html.matchAll(/<li data-nav-accordion="([^"]+)">/g)]) {
    const row = html.match(new RegExp(`<li data-nav-accordion="${key}"><button([^>]*)>`));
    assert.ok(row, `group ${key} has a button`);
    const controls = row[1].match(/aria-controls="([^"]+)"/)?.[1];
    assert.ok(controls && row[1].includes('type="button"'), `group ${key}: type=button and aria-controls`);
    assert.ok(html.includes(`<ul id="${controls}"`), `group ${key}: the controlled list exists and carries that id`);
  }
  assert.equal(count(html, 'href="/el/services">Υπηρεσίες</a>'), 0, "the parent label is not a link");
  // closed list = the `hidden` attribute (display:none !important in Tailwind's preflight); open = none
  const about = html.match(/<ul id="([^"]+)"( hidden="")? class="mt-1 ml-4[^"]*">/g) ?? [];
  assert.equal(about.length, 2);
  assert.equal(about.filter((ul) => ul.includes('hidden=""')).length, 1, "exactly one of the two lists is hidden (about closed, services open)");
});

test("chevron flips only on the open group; the open group holding the current page is gold", () => {
  const onService = panel("/service-7");
  assert.equal(count(onService, "rotate-180"), 1);
  const onGallery = panel("/gallery");
  assert.equal(count(onGallery, "rotate-180"), 1);
  const buttons = [...onGallery.matchAll(/<li data-nav-accordion="([^"]+)"><button[^>]*class="([^"]*)"/g)];
  const gold = (key: string) => /(^|\s)text-gold(\s|$)/.test(buttons.find((m) => m[1] === key)?.[2] ?? "");
  assert.ok(gold("about"), "the open, active group is gold");
  assert.ok(!gold("services"), "a closed group that holds nothing current is not (hover:text-gold is not gold at rest)");
  // collapsing the group that holds the current page cannot be rendered in node (it is a click): pin the rule in source instead
  assert.ok(source().includes("active || open"), "gold when active OR open");
});

test("every row is a 44 px target and long names wrap instead of clipping", () => {
  const list = listOf(panel("/service-9"));
  const rows = [...list.matchAll(/<(a|button)\b[^>]*>/g)].map((m) => m[0]);
  assert.equal(rows.length, 1 + 1 + 2 + 1 + 13 + 1, "home, 2 group rows, 2 + 13 children, contact");
  for (const row of rows) assert.ok(row.includes("min-h-11"), `44 px minimum on ${row.slice(0, 60)}`);
  for (const row of rows) {
    assert.ok(!/whitespace-nowrap|truncate|text-ellipsis|overflow-hidden/.test(row), "nothing may clip a wrapped label");
    assert.ok(!/(^|\s)h-\d/.test(row), "no fixed height: a wrapped label must be able to grow the row");
  }
  const child = list.match(/<a[^>]*href="\/el\/service-8"[^>]*>/)?.[0] ?? "";
  assert.ok(child.includes("leading-snug"), "a two-line service name stays compact");
  assert.ok(list.includes("Θεραπεία Καλοήθους Υπερπλασίας Προστάτη με Rezum"), "the longest name is rendered whole");
});

test("children are SheetClose links: following one closes the sheet; the current one is marked", () => {
  const list = listOf(panel("/service-3"));
  assert.equal(count(list, 'data-slot="sheet-close"'), 1 + 2 + 13 + 1, "every link, child links included, closes the sheet");
  assert.equal(count(list, 'aria-current="page"'), 1);
  assert.ok(/<a aria-current="page"[^>]*href="\/el\/service-3"/.test(list));
  assert.ok(list.includes('href="/el/service-1">'), "children are locale-prefixed like every other link");
});

test("generated children (p33-14) have slugs with a slash: they render, stay unique and are marked current by href", () => {
  // A group with `source: "services"` lists links like { slug: "services/consultation", href: "/services/consultation" }.
  const generated = group("services", "Υπηρεσίες", [link("services/consultation", "Ιατρική Επίσκεψη"), link("services/cystoscopy", "Κυστεοσκόπηση")]);
  const html = panel("/services/cystoscopy", { items: [generated] });
  assert.deepEqual(groupStates(html), [["services", true]], "the group holding /services/cystoscopy starts open");
  assert.ok(/<a aria-current="page"[^>]*href="\/el\/services\/cystoscopy"/.test(html));
  assert.ok(html.includes('href="/el/services/consultation">Ιατρική Επίσκεψη</a>'));
  assert.equal(count(html, 'aria-current="page"'), 1);
});

test("the list scrolls, the top bar and footer do not (12-child group)", () => {
  const html = panel("/service-3", { cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true } });
  assert.ok(html.includes("min-h-0 flex-1 overflow-y-auto overscroll-contain"), "the nav is the only scrolling region");
  assert.ok(html.indexOf("h-16 shrink-0") < html.indexOf("<nav ") && html.indexOf("<nav ") < html.indexOf("shrink-0 space-y-4"), "top bar, list, footer in that order");
  assert.equal(count(html, "overflow-y-auto"), 1, "one scroll container, so the footer cluster stays pinned");
});

function source() {
  return fs.readFileSync(path.resolve("src", "components", "layout", "mobile-nav.tsx"), "utf8").replace(/\r\n/g, "\n");
}

test("mobile-nav.tsx carries the accordion marker and keeps its state in the panel (re-initialised on every open)", () => {
  const src = source();
  assert.ok(src.includes("data-nav-accordion"), "the marker the instance gates grep");
  assert.ok(src.includes("aria-expanded={open}") && src.includes("hidden={!open}"));
  const panelBody = src.slice(src.indexOf("export function MobileNavPanel"), src.indexOf("export const toggleGroup"));
  assert.ok(panelBody.includes("useState<string | null>(() => groupContaining(items, pathname))"), "openKey is initialised from the current page inside the panel, which Radix unmounts on close");
  const mobileNav = src.slice(src.indexOf("export function MobileNav("), src.indexOf("export function MobileNavPanel"));
  assert.ok(!mobileNav.includes("useState"), "MobileNav itself stays mounted while the sheet is closed: no accordion state there");
  assert.ok(src.includes("`link:${entry.slug}`") && src.includes("`group:${entry.key}`"), "keys are prefixed: a page slug and a group key are separate namespaces and may coincide");
});
