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
import type { NavItem, NavLink } from "@/lib/nav";
import { pageFrameClass } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import messages from "@/messages/el.json";
import doctorJson from "../../content/examples/doctor.content.json";
import { PARTS_SPECS } from "@/lib/field-specs/parts";

/**
 * GOLDEN — the CLOSED header is what the static export ships (the sheet is a Radix portal and is not in
 * the HTML), so these pinned strings ARE the byte-parity contract for every instance that does not opt
 * into `site.header.mobileLayout: "centered"` (its exported HTML must not change). Captured from the navbar as p33-11 found it, BEFORE p33-11 changed it. Regenerate
 * ONLY on purpose (a header change that is meant to alter every instance's HTML):
 *   WRITE_GOLDEN=1 npx tsx --test src/lib/navbar-golden.test.ts
 */
const GOLDEN_DIR = path.resolve("src", "components", "layout", "__golden__");
const golden = (name: string) => path.join(GOLDEN_DIR, name);
const readGolden = (name: string) => fs.readFileSync(golden(name), "utf8").replace(/\r?\n$/, "");

// The providers a client Navbar needs in node: a stub app router (next-intl's `useRouter` reads it), the
// pathname, and the intl messages. NextIntlClientProvider types `children` as required and
// react/no-children-prop forbids the prop form, hence the cast.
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

// Literal labels on purpose: p17-39 deletes the `nav.<slug>` message keys nothing reads, and this test must
// not break when it does. (`nav.openMenu` and `common.callUs`, read by the header itself, stay.)
const links: NavLink[] = [
  { slug: "services", href: "/services", label: "Υπηρεσίες" },
  { slug: "about", href: "/about", label: "Η ιστορία μας" },
  { slug: "gallery", href: "/gallery", label: "Gallery" },
  { slug: "faq", href: "/faq", label: "Ερωτήσεις" },
  { slug: "blog", href: "/blog", label: "Άρθρα" },
  { slug: "contact", href: "/contact", label: "Επικοινωνία" },
];
type Props = ComponentProps<typeof Navbar>;
const asItems = (list: readonly NavLink[]): NavItem[] => list.map((l) => ({ type: "link" as const, ...l }));
const HOME: NavItem = { type: "link", label: "Αρχική", href: "/", slug: "home" };

// ADAPT ONLY THESE TWO FUNCTIONS to the landed prop names — the rendered HTML must not change (p33-12 did
// exactly that when it renamed the `links` prop to `items`; the pinned files stay untouched, never regenerated).
// Plan 60 swapped the fixture's words alone, in the props and the pinned files: mapping each new word back gave
// the old files byte for byte.
const plainSite = (over: Partial<Props> = {}): Props => ({
  brand: { wordmark: "ΑΛΦΑ", name: "Άλφα", brandLine: "Φυσικοθεραπεία" },
  items: asItems(links),
  mobileItems: [HOME, ...asItems(links)],
  cta: { label: "Κράτηση", href: "/booking", external: false },
  logoUrl: null,
  showBrandLine: true,
  phone: "+30 210 1234567",
  currentPath: "/services",
  ...over,
});
const doctor = (over: Partial<Props> = {}): Props => ({
  brand: { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "Ουρολόγος" },
  items: asItems(links.slice(-2)),
  mobileItems: [HOME, ...asItems(links.slice(-2))],
  cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true },
  logoUrl: "/media/logo.svg",
  showBrandLine: false,
  phone: "+30 210 7000000",
  currentPath: "/contact",
  ...over,
});

const CASES: Array<[file: string, props: Props]> = [
  ["navbar-classic.html", plainSite()], // solid header, no logo
  ["navbar-classic-home.html", plainSite({ currentPath: "/" })], // solid header over the hero too
  ["navbar-start-logo.html", doctor()], // a site WITH a logo that does not opt in: p17-28's row, unchanged
];

if (process.env.WRITE_GOLDEN === "1") {
  fs.mkdirSync(GOLDEN_DIR, { recursive: true });
  for (const [file, props] of CASES) fs.writeFileSync(golden(file), render(createElement(Navbar, props)));
}

for (const [file, props] of CASES) {
  test(`golden: the closed header for ${file} is byte-identical to the pinned HTML`, () => {
    assert.equal(render(createElement(Navbar, props)), readGolden(file));
  });
}

test("overHero (RS-UI-HDR-OVER): the header names its reach by the phone menu, never the scroll in the static page, nothing when floating", () => {
  const off = render(createElement(Navbar, plainSite()));
  const reaches = [["drawer", "all"], ["tabs", "all"], ["bar", "wide"], ["top", "wide"]] as const;
  for (const [mobileMenu, reach] of reaches) {
    const before = render(createElement(Navbar, plainSite({ mobileMenu })));
    const on = render(createElement(Navbar, plainSite({ mobileMenu, overHero: true })));
    assert.ok(on.includes(` data-over-hero="${reach}"`), mobileMenu);
    assert.ok(!on.includes("data-header-scrolled"), mobileMenu);
    assert.equal(on.replace(` data-over-hero="${reach}"`, ""), before, `${mobileMenu}: nothing else changes`);
  }
  assert.ok(!off.includes("data-over-hero"));
  assert.ok(!render(createElement(Navbar, plainSite({ floating: true, overHero: true }))).includes("data-over-hero"));
});

test("golden sanity: the pinned HTML is the real header, not an empty capture", () => {
  const html = readGolden("navbar-classic.html");
  assert.ok(html.startsWith("<header "), "starts with the header element");
  assert.ok(html.includes('aria-label="Κύρια πλοήγηση"') && html.includes("ΑΛΦΑ") && html.includes('aria-haspopup="dialog"'));
  assert.ok(html.length > 1500, `suspiciously short golden (${html.length} bytes)`);
});

test("the header's booking button: an external link says it opens a new tab, an internal one does not (UXF-37 review M1)", () => {
  const external = render(createElement(Navbar, doctor()));
  assert.ok(external.includes('Ραντεβού<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span></a>'), "the notice follows the label");
  const internal = render(createElement(Navbar, plainSite()));
  assert.ok(internal.includes("Κράτηση") && !internal.includes("ανοίγει σε νέα καρτέλα"), "an internal button stays quiet");
});

test("the header is solid on the home page too, with or without the hero", () => {
  assert.ok(!readGolden("navbar-classic-home.html").includes("bg-transparent"));
});

/** A new «Σύνθεση» section (the editor's defaults) placed first on the doctor example's home page. */
function homeOpeningWithParts(): unknown {
  const doc = structuredClone(doctorJson) as { pages: Array<{ slug: string; sections: unknown[] }> };
  const parts = { type: "parts", props: structuredClone(PARTS_SPECS.parts.defaults) };
  const home = doc.pages.find((page) => page.slug === "home");
  assert.ok(home);
  home.sections = [parts, ...home.sections];
  return doc;
}

test("a home opening with «Σύνθεση» starts its first section under the header", () => {
  const raw = homeOpeningWithParts();
  const readers = createReaders(parseContent(structuredClone(raw)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  assert.equal(pageFrameClass("home", readers.getPage("home", "el")?.sections), "pt-20 pb-4 md:pt-24", "the first section starts under the header");
});
