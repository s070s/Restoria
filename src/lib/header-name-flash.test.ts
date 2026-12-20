import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Navbar } from "@/components/layout/navbar";
import { PopupDialog } from "@/components/shared/popup-dialog";
import { DEFAULT_NAME_BESIDE_LOGO, nameAlwaysHidden, NAME_BESIDE_LOGO_SETTINGS, nextFitStep, NOTHING_NEEDED, type FitState } from "@/lib/header-fit";
import { DRAWN_MIN_WIDTH_PX, XL_QUERY } from "@/lib/header-fit";
import { HEADER_FIT_SCRIPT, HEADER_FIT_STYLE_ID, HEADER_FITTED_ATTRIBUTE } from "@/lib/header-fit-script";
import type { NavItem } from "@/lib/nav";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";

// The top bar sits in its own chunk (`navbar.tsx`): load it before the header is rendered.
await loadLazyComponents();

/**
 * The header name that must never flash (live test 2026-11-19) and the `site.header.nameBesideLogo` setting: the pure
 * rule, the pre-paint script run against a stand-in browser, the rendered header and the schema key. Also the pop-up's
 * close row: it stays above the scrolling body (the editor's sheet: `editor-dialog-shell.test.ts`).
 */

const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

// --- the pure rule --------------------------------------------------------------------------------------

test("nameAlwaysHidden: only 'never' with a logo leaves the name out for good", () => {
  assert.deepEqual([...NAME_BESIDE_LOGO_SETTINGS], ["auto", "never"]);
  assert.equal(DEFAULT_NAME_BESIDE_LOGO, "auto");
  assert.equal(nameAlwaysHidden("never", true), true);
  assert.equal(nameAlwaysHidden("never", false), false, "no logo stands in for the name: it stays");
  assert.equal(nameAlwaysHidden("auto", true), false);
  assert.equal(nameAlwaysHidden(undefined, true), false, "absent = automatic");
});

test("nextFitStep: with the name never drawn, a row that is too full collapses the menu at once (no name step)", () => {
  const state: FitState = { overflow: 50, rowWidth: 1200, collapsed: false, nameHidden: false, nameDrawn: false, hasLogo: true, needed: NOTHING_NEEDED };
  assert.equal(nextFitStep(state), "collapse");
});

// --- the pre-paint script ------------------------------------------------------------------------------------

interface Box {
  left: number;
  right: number;
  width: number;
}
const box = (left: number, right: number): Box => ({ left, right, width: right - left });

/** A stand-in page: a row of items with the given boxes, the brand link first, and a `<head>` that collects styles. */
function runScript(options: {
  wide?: boolean;
  row?: boolean;
  items: readonly Box[];
  rowRight?: number;
  paddingRight?: string;
  brandSlack?: number;
  existingStyle?: boolean;
  fonts?: "loaded" | "loading";
  fitted?: boolean;
  /** Called once the fonts are ready, to let the test change the page first; the script's late measure follows. */
  afterFontsReady?: () => void;
}) {
  const added: { id: string; textContent: string }[] = [];
  const children = options.items.map((item) => ({ getBoundingClientRect: () => item }));
  const brand = { scrollWidth: 100 + (options.brandSlack ?? 0), clientWidth: 100 };
  const rowElement = {
    children,
    lastElementChild: children[children.length - 1] ?? null,
    getBoundingClientRect: () => box(0, options.rowRight ?? 1000),
    querySelector: (selector: string) => (selector === "a[href]" ? brand : null),
    hasAttribute: (name: string) => name === HEADER_FITTED_ATTRIBUTE && options.fitted === true,
  };
  const document = {
    querySelector: (selector: string) => (selector === "[data-header-row]" && options.row !== false ? rowElement : null),
    getElementById: (id: string) => ((options.existingStyle || added.length > 0) && id === HEADER_FIT_STYLE_ID ? {} : null),
    createElement: () => ({ id: "", textContent: "" }),
    head: { appendChild: (element: { id: string; textContent: string }) => added.push(element) },
    // Without `fonts` option the stand-in has no font API at all (an old browser).
    fonts:
      options.fonts === undefined
        ? undefined
        : { status: options.fonts, ready: { then: (callback: () => void) => readyCallbacks.push(callback) } },
  };
  const readyCallbacks: (() => void)[] = [];
  const matchMedia = () => ({ matches: options.wide !== false });
  const getComputedStyle = () => ({ paddingRight: options.paddingRight ?? "0px" });
  new Function("document", "matchMedia", "getComputedStyle", HEADER_FIT_SCRIPT)(document, matchMedia, getComputedStyle);
  options.afterFontsReady?.();
  for (const callback of readyCallbacks) callback();
  return added;
}

test("header-fit script: a row that fits adds nothing", () => {
  assert.deepEqual(runScript({ items: [box(0, 300), box(310, 800), box(810, 1000)] }), []);
});

test("header-fit script: tolerates sub-pixel overflow, and the row's right padding counts as outside the content", () => {
  assert.deepEqual(runScript({ items: [box(0, 300), box(310, 1001)] }), [], "1 px past the edge is rounding");
  assert.equal(runScript({ items: [box(0, 300), box(310, 990)], paddingRight: "24px" }).length, 1, "past the content edge, inside the padding");
});

test("header-fit script: a last item past the edge, a brand running out of its box, or two items overlapping adds the style", () => {
  for (const [label, options] of [
    ["last item past the edge", { items: [box(0, 300), box(310, 1105)] }],
    ["brand slack", { items: [box(0, 300), box(310, 900)], brandSlack: 40 }],
    ["overlap", { items: [box(0, 320), box(310, 900)] }],
  ] as const) {
    const added = runScript(options);
    assert.equal(added.length, 1, label);
    assert.equal(added[0].id, HEADER_FIT_STYLE_ID, label);
  }
});

test("header-fit script: the style draws the name as screen-reader text under a selector that beats xl:not-sr-only", () => {
  const [style] = runScript({ items: [box(0, 300), box(310, 1105)] });
  assert.match(style.textContent, /^\[data-header-row\] \[data-header-name\]\{/, "two attribute selectors outrank the one class of xl:not-sr-only");
  for (const declaration of ["position:absolute", "width:1px", "height:1px", "overflow:hidden", "clip-path:inset(50%)", "white-space:nowrap"]) {
    assert.ok(style.textContent.includes(declaration), declaration);
  }
});

test("header-fit script: does nothing below xl, without the centred row, with no items, or when its style exists already", () => {
  const overflowing = [box(0, 300), box(310, 1105)];
  assert.deepEqual(runScript({ items: overflowing, wide: false }), [], "below xl the name is not drawn");
  assert.deepEqual(runScript({ items: overflowing, row: false }), [], "the classic header carries no row marker");
  assert.deepEqual(runScript({ items: [] }), []);
  assert.deepEqual(runScript({ items: overflowing, existingStyle: true }), []);
});

test("header-fit script: measures again when the fonts arrive, unless the navbar has fitted the row by then", () => {
  const widerWithRealFont = (items: Box[]) => () => Object.assign(items[1], box(310, 1105));
  const fresh = () => [box(0, 300), box(310, 900)];
  let items = fresh();
  assert.equal(runScript({ items, fonts: "loading", afterFontsReady: widerWithRealFont(items) }).length, 1, "fallback font fitted, real font does not");
  items = fresh();
  assert.deepEqual(runScript({ items, fonts: "loading", fitted: true, afterFontsReady: widerWithRealFont(items) }), [], "the navbar has run its own fit: stand down");
  items = fresh();
  assert.deepEqual(runScript({ items, fonts: "loaded", afterFontsReady: widerWithRealFont(items) }), [], "fonts were loaded at parse time: one measure only");
  assert.deepEqual(runScript({ items: fresh(), fonts: undefined }), [], "no font API: one measure, no error");
  assert.equal(runScript({ items: [box(0, 300), box(310, 1105)], fonts: "loading" }).length, 1, "the style from the first measure is not added twice");
});

test("header-fit script and navbar share one xl query and one drawn-width threshold, and the navbar marks its row client-side", () => {
  assert.equal(XL_QUERY, "(min-width: 1280px)");
  assert.equal(DRAWN_MIN_WIDTH_PX, 2);
  assert.ok(HEADER_FIT_SCRIPT.includes(`matchMedia("${XL_QUERY}")`) && HEADER_FIT_SCRIPT.includes(`width>${DRAWN_MIN_WIDTH_PX}`));
  const navbar = read("src", "components", "layout", "navbar.tsx");
  assert.ok(navbar.includes("XL_QUERY") && navbar.includes("> DRAWN_MIN_WIDTH_PX") && !navbar.includes("XL_MEDIA"));
  assert.match(navbar, /row\.setAttribute\(HEADER_FITTED_ATTRIBUTE, ""\);/);
  assert.ok(!header({ mobileLayout: "centered" }).includes(HEADER_FITTED_ATTRIBUTE), "never rendered by the server: the pinned HTML is unchanged");
});

test("layout: the script is rendered inside SiteShell, before the children (after the header, never in <head>)", () => {
  const layout = read("src", "app", "[locale]", "layout.tsx");
  const shellStart = layout.indexOf("<SiteShell");
  const script = layout.indexOf("<script dangerouslySetInnerHTML={{ __html: HEADER_FIT_SCRIPT }} />");
  const children = layout.indexOf("{children}");
  const shellEnd = layout.indexOf("</SiteShell>");
  assert.ok(shellStart > -1 && script > shellStart && children > script && shellEnd > children);
  assert.ok(!layout.includes("<head"), "not moved into <head>, where no header exists yet");
});

test("header-fit script: one line, closes its own try, never throws on a page without a row", () => {
  assert.ok(!HEADER_FIT_SCRIPT.includes("\n") && !HEADER_FIT_SCRIPT.includes("</script"));
  assert.doesNotThrow(() => new Function("document", "matchMedia", "getComputedStyle", HEADER_FIT_SCRIPT)(undefined, undefined, undefined));
});

// --- the rendered header ------------------------------------------------------------------------------------------

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const render = (node: ReactNode) => {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: router as never }, createElement(PathnameContext.Provider, { value: "/el/about" }, createElement(NextIntlClientProvider, intl, node))),
  );
};
const ABOUT: NavItem = { type: "link", slug: "about", label: "Ο Ιατρός", href: "/about" };
type NavbarProps = ComponentProps<typeof Navbar>;
const header = (over: Partial<NavbarProps> = {}) =>
  render(
    createElement(Navbar, {
      brand: { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "Ουρολόγος" },
      items: [ABOUT],
      mobileItems: [ABOUT],
      cta: null,
      logoUrl: "/media/logo.svg",
      showBrandLine: true,
      phone: "",
      currentPath: "/about",
      ...over,
    }),
  );

test("centred header: the row and the name carry the markers the script and the navbar use", () => {
  const html = header({ mobileLayout: "centered" });
  assert.match(html, /<div data-header-row="" class="[^"]*grid grid-cols-/);
  assert.match(html, /<span class="sr-only [^"]*xl:not-sr-only[^"]*" data-header-name="">Ανδρέας Δειγματιάς<\/span>/);
});

test("classic header: no marker, and automatic (absent or explicit) is byte-identical", () => {
  const classic = header();
  assert.ok(!classic.includes("data-header-row") && !classic.includes("data-header-name"));
  assert.equal(header({ nameBesideLogo: "auto" }), classic);
  const centred = header({ mobileLayout: "centered" });
  assert.equal(header({ mobileLayout: "centered", nameBesideLogo: "auto" }), centred);
});

test("nameBesideLogo never: the centred header's name is screen-reader text at every width and the script has no row to measure", () => {
  const html = header({ mobileLayout: "centered", nameBesideLogo: "never" });
  assert.ok(!html.includes("xl:not-sr-only") && !html.includes("data-header-row"));
  assert.match(html, /<span class="sr-only [^"]*" data-header-name="">Ανδρέας Δειγματιάς<\/span>/, "the name stays for screen readers");
});

test("nameBesideLogo never: the classic header with a logo keeps the name as screen-reader text and draws no tagline", () => {
  const html = header({ nameBesideLogo: "never" });
  assert.match(html, /<span class="[^"]*\bsr-only\b[^"]*">Ανδρέας Δειγματιάς<\/span>/);
  assert.ok(!html.includes("Ουρολόγος"), "the tagline hangs on the drawn name");
  assert.ok(header().includes("Ουρολόγος"), "control: automatic draws it");
});

test("nameBesideLogo never: the top bar (mobileMenu top) with a logo keeps the name as screen-reader text; absent stays unchanged", () => {
  const topBar = (over: Partial<NavbarProps>) => {
    const html = header({ mobileMenu: "top", ...over });
    const headerHtml = html.slice(0, html.indexOf("</header>"));
    return headerHtml.slice(headerHtml.indexOf('data-mobile-menu="top"'));
  };
  const nameSpan = /<span class="([^"]*)">Ανδρέας Δειγματιάς<\/span>/;
  const never = topBar({ nameBesideLogo: "never" });
  assert.match(never.match(nameSpan)?.[1] ?? "", /\bsr-only\b/, "only the logo at every width");
  assert.ok(!(never.match(nameSpan)?.[1] ?? "").includes("whitespace-nowrap"));
  const automatic = topBar({});
  assert.match(automatic.match(nameSpan)?.[1] ?? "", /whitespace-nowrap/);
  assert.ok(!(automatic.match(nameSpan)?.[1] ?? "").includes("sr-only"));
  assert.equal(topBar({ nameBesideLogo: "auto" }), automatic, "absent and automatic are byte-identical");
  const noLogo = topBar({ logoUrl: null, nameBesideLogo: "never" });
  assert.equal(noLogo, topBar({ logoUrl: null }), "no logo: the name stays");
});

test("nameBesideLogo never without a logo changes nothing: the name is the only brand", () => {
  assert.equal(header({ logoUrl: null, nameBesideLogo: "never" }), header({ logoUrl: null }));
});

// --- the schema key --------------------------------------------------------------------------------------------------

test("site.header.nameBesideLogo: absent by default, takes auto and never, refuses anything else", () => {
  const doc = () => JSON.parse(read("content", "examples", "doctor.content.json")) as { site: { header: Record<string, unknown> } };
  assert.equal(parseContent(doc()).site.header.nameBesideLogo, undefined, "a document that never set it keeps no key");
  for (const value of NAME_BESIDE_LOGO_SETTINGS) {
    const withValue = doc();
    withValue.site.header.nameBesideLogo = value;
    assert.equal(parseContent(withValue).site.header.nameBesideLogo, value);
  }
  const wrong = doc();
  wrong.site.header.nameBesideLogo = "sometimes";
  assert.throws(() => parseContent(wrong));
});

// --- the dialogs' close row --------------------------------------------------------------------------------------------

test("pop-up dialog: the close button sits in a sticky, opaque row above the content", () => {
  const html = renderToStaticMarkup(createElement(PopupDialog, { blockId: "promo", closeLabel: "Κλείσιμο" } as ComponentProps<typeof PopupDialog>, createElement("p", null, "Κείμενο")));
  assert.match(html, /<div class="sticky top-0 z-10 [^"]*bg-background[^"]*"><button type="button" data-popup-close=""/);
  assert.ok(!html.includes("absolute"), "the button no longer floats over the scrolling content");
});
