import assert from "node:assert/strict";
import { test } from "node:test";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { FLOATING_HEADER_CLASS, FLOATING_SHEET_CLASS, floatingCardClass, HEADER_ROW_CLASS } from "@/components/layout/navbar-classes";
import { Navbar } from "@/components/layout/navbar";
import { SiteShell } from "@/components/layout/site-shell";
import type { NavItem, NavLink } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { MAIN_CONTENT_ID } from "@/lib/site-chrome";
import { FLOATING_HEADER_ATTRIBUTE, MENU_INSET, MENU_RADIUS_PHONE, SHAPE_VARIABLES, shapeStyleSheet } from "@/lib/theme-shape";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import messages from "@/messages/el.json";
import doctorJson from "../../content/examples/doctor.content.json";

// The bar and the top bar sit in their own chunks (`navbar.tsx`): load them before the header is rendered.
await loadLazyComponents();

/**
 * DRK1112, `theme.shape.menuBar: "floating"`: what the header draws for it (the closed header is what the static
 * export ships), and that a site without the setting gets the header it always had (its goldens are in
 * `navbar-golden.test.ts`). The look itself, in a browser at 390, 768 and 1280 px, is `scripts/e2e-steps/drk1112-shape.mjs`.
 */

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (navbar: ReactNode) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el/services" }, createElement(NextIntlClientProvider, intl, navbar)),
    ),
  );

type Props = ComponentProps<typeof Navbar>;
const links: NavLink[] = [
  { slug: "services", href: "/services", label: "Υπηρεσίες" },
  { slug: "about", href: "/about", label: "Η ιστορία μας" },
  { slug: "contact", href: "/contact", label: "Επικοινωνία" },
];
const asItems = (list: readonly NavLink[]): NavItem[] => list.map((link) => ({ type: "link" as const, ...link }));
const HOME: NavItem = { type: "link", label: "Αρχική", href: "/", slug: "home" };
const site = (over: Partial<Props> = {}): Props => ({
  brand: { wordmark: "ΑΛΦΑ", name: "Άλφα", brandLine: "Φυσικοθεραπεία" },
  items: asItems(links),
  mobileItems: [HOME, ...asItems(links)],
  cta: { label: "Κράτηση", href: "/booking", external: false },
  logoUrl: null,
  showBrandLine: true,
  phone: "+30 210 1234567",
  currentPath: "/",
  ...over,
});
/** The closed header only: `top` and `bar` also draw a spacer after it. */
const headerOf = (props: Props) => render(createElement(Navbar, props)).split("</header>")[0] + "</header>";

test("without the setting the header is the one it always had: floating false and no floating prop draw the same HTML", () => {
  assert.equal(render(createElement(Navbar, site({ floating: false }))), render(createElement(Navbar, site())));
  for (const mobileMenu of ["drawer", "bar", "top"] as const) {
    const html = headerOf(site({ mobileMenu }));
    assert.ok(!html.includes("--shape-menu"), `${mobileMenu}: no variable of the floating bar`);
    assert.ok(html.includes("fixed inset-x-0 top-0 z-40 overflow-x-clip transition-all duration-300"), mobileMenu);
  }
});

test("floating: the header only keeps its place, the card inside it is the bar, solid over the hero too, and the row is inside the card", () => {
  for (const currentPath of ["/", "/services"]) {
    const html = headerOf(site({ currentPath, floating: true }));
    assert.ok(html.startsWith(`<header class="${FLOATING_HEADER_CLASS}"`) || html.includes(`class="${FLOATING_HEADER_CLASS}"`), currentPath);
    assert.ok(!html.includes("bg-transparent") && !html.includes("border-b border-border"), `${currentPath}: no see-through or underlined full-width header`);
    assert.ok(html.includes(`<div class="${floatingCardClass(false)}"><div class="${HEADER_ROW_CLASS}"`), `${currentPath}: the row is the card's first child`);
    assert.ok(html.endsWith("</div></div></header>"), `${currentPath}: the card closes the header`);
  }
});

test("floating card: a solid background (no transparency, no blur), border, shadow, the inset and a radius that comes from the two variables; stronger shadow after a scroll", () => {
  const card = floatingCardClass(false);
  for (const part of ["border", "border-border", "bg-background", "shadow-md", "max-w-6xl", "max-lg:px-1"]) {
    assert.ok(card.split(" ").includes(part), part);
  }
  assert.ok(!card.includes("bg-background/") && !card.includes("backdrop-blur"), "the pill is fully opaque");
  assert.ok(card.includes(`mt-[var(${SHAPE_VARIABLES.menuInset})]`));
  assert.ok(card.includes(`rounded-[var(${SHAPE_VARIABLES.menuRadius})]`));
  assert.ok(card.includes(`w-[calc(100%_-_var(${SHAPE_VARIABLES.menuInset})_*_2)]`), "the full width minus the inset on both sides");
  assert.ok(!card.includes("overflow"), "nothing clipped: the menu's drop-downs hang below the card");
  assert.ok(floatingCardClass(true).split(" ").includes("shadow-lg") && !floatingCardClass(true).includes("shadow-md"));
});

test("floating with the bar and the top bar: their rows are inside the card, so the phone card is two rows; the centred header too", () => {
  const bar = headerOf(site({ floating: true, mobileMenu: "bar" }));
  assert.ok(bar.indexOf(`<div class="${floatingCardClass(false)}">`) < bar.indexOf('data-mobile-menu="bar"'), "the bar's row follows the card's opening");
  assert.ok(bar.endsWith("</nav></div></header>"), "and ends before the card's closing");
  const top = headerOf(site({ floating: true, mobileMenu: "top" }));
  assert.ok(top.indexOf(`<div class="${floatingCardClass(false)}">`) < top.indexOf('data-mobile-menu="top"'));
  assert.ok(top.endsWith("</div></div></header>"));
  const centred = headerOf(site({ floating: true, logoUrl: "/media/logo.svg", mobileLayout: "centered" }));
  assert.ok(centred.includes('data-mobile-layout="centered"') && centred.includes(floatingCardClass(false)));
});

test("floating keeps the header's names: one hamburger with its dialog, the main navigation and the skip link", () => {
  const html = headerOf(site({ floating: true }));
  assert.equal(html.match(/aria-haspopup="dialog"/g)?.length, 1);
  assert.ok(html.includes('aria-label="Κύρια πλοήγηση"') && html.includes("ΑΛΦΑ"));
  assert.ok(html.includes(`href="#${MAIN_CONTENT_ID}"`), "the skip link");
});

test("the phone menu sheet takes the card's phone corner, on the side that faces the page, and clips what scrolls inside it", () => {
  assert.equal(MENU_RADIUS_PHONE, "1.5rem");
  assert.ok(FLOATING_SHEET_CLASS.includes(`data-[side=right]:rounded-l-[${MENU_RADIUS_PHONE}]`));
  assert.ok(FLOATING_SHEET_CLASS.includes(`data-[side=left]:rounded-r-[${MENU_RADIUS_PHONE}]`));
  assert.ok(FLOATING_SHEET_CLASS.split(" ").includes("overflow-hidden"));
  assert.equal(MENU_INSET, "0.75rem", "12 px");
});

test("floating: the header's gutters let taps through; the card, the announcement bar and the skip link take them back; solid headers are untouched", () => {
  assert.ok(FLOATING_HEADER_CLASS.split(" ").includes("pointer-events-none"));
  assert.ok(floatingCardClass(false).split(" ").includes("pointer-events-auto"));
  const announcement = { message: "Κλειστά την Κυριακή", link: null, showUntil: null, tone: "info" as const };
  const html = headerOf(site({ floating: true, announcement: announcement as Props["announcement"], forceAnnouncementVisible: true }));
  assert.ok(html.includes('<div class="pointer-events-auto"><div'), "the announcement bar is wrapped in an auto-pointer box");
  assert.ok(/<a href="#main-content" class="[^"]*pointer-events-auto/.test(html), "the skip link");
  const solid = headerOf(site({ announcement: announcement as Props["announcement"], forceAnnouncementVisible: true }));
  assert.ok(!solid.split(">")[0].includes("pointer-events") && !solid.includes('<div class="pointer-events-auto">'), "a solid header has none of the floating pointer-events classes");
  assert.ok(!/<a href="#main-content" class="[^"]*pointer-events-auto/.test(solid), "nor on its skip link");
  assert.ok(!solid.includes(FLOATING_HEADER_ATTRIBUTE));
  assert.ok(html.includes(`<header ${FLOATING_HEADER_ATTRIBUTE}=""`) || html.includes(` ${FLOATING_HEADER_ATTRIBUTE}=""`), "the floating header carries the marker");
});

test("floating: the room under the bar grows by the inset plus the 2 px border (the spacers, and the page frame), only in the floating stylesheet", () => {
  const css = shapeStyleSheet({ shape: { menuBar: "floating" } });
  const extra = "calc(var(--shape-menu-inset) + 2px)";
  const header = `header[${FLOATING_HEADER_ATTRIBUTE}]`;
  assert.ok(css.includes(`${header}+[aria-hidden]{box-sizing:content-box;padding-top:${extra}}`), "the bar's and the top bar's spacer");
  assert.ok(css.includes(`${header}+#${MAIN_CONTENT_ID}>main[class]{margin-top:${extra}}`), "a section or legal page right after the header");
  assert.ok(css.includes(`${header}+[aria-hidden]:not([inert])+#${MAIN_CONTENT_ID}>main[class]{margin-top:${extra}}`), "after the bar's spacer from lg, where it is hidden");
  assert.ok(!shapeStyleSheet({ shape: { corners: "soft", buttons: "rounded" } }).includes(FLOATING_HEADER_ATTRIBUTE), "nothing without the floating bar");
  // The spacers the rules grow are the header's next sibling, and the top bar's is the inert one.
  const bar = render(createElement(Navbar, site({ floating: true, mobileMenu: "bar" })));
  assert.ok(bar.includes('</header><div aria-hidden="true" class="h-13 lg:hidden">'));
  const top = render(createElement(Navbar, site({ floating: true, mobileMenu: "top" })));
  assert.ok(/<\/header><div aria-hidden="true" inert=""/.test(top));
});

/** The Navbar element `SiteShell` draws (function components are not called). */
function shellNavbarProps(raw: unknown): Props {
  const readers = createReaders(parseContent(structuredClone(raw)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const visit = (node: ReactNode): ReactElement | null => {
    for (const child of Children.toArray(node)) {
      const element = child as ReactElement<{ children?: ReactNode }>;
      if (element.type === Navbar) return element;
      const inner = element.props && typeof element.props === "object" ? visit(element.props.children) : null;
      if (inner) return inner;
    }
    return null;
  };
  const navbar = visit(SiteShell({ readers, locale: "el", analytics: false, children: null }));
  assert.ok(navbar, "SiteShell draws the header");
  return navbar.props as Props;
}

const withShape = (shape: Record<string, string> | undefined) => {
  const doc = structuredClone(doctorJson) as { theme?: Record<string, unknown> };
  doc.theme = { ...doc.theme, ...(shape ? { shape } : {}) };
  return doc;
};

test("SiteShell: only the floating menu bar hands Navbar a new prop", () => {
  assert.equal("floating" in shellNavbarProps(withShape(undefined)), false, "no setting: the props Navbar always got");
  assert.equal("floating" in shellNavbarProps(withShape({ menuBar: "bar" })), false, "the keyword for today's bar");
  assert.equal("floating" in shellNavbarProps(withShape({ corners: "round", buttons: "rounded" })), false, "the other two choices do not touch the header");
  assert.equal(shellNavbarProps(withShape({ menuBar: "floating" })).floating, true);
});
