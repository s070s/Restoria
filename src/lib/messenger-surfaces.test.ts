import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import doctorExample from "../../content/examples/doctor.content.json";
import { MobileNavPanel } from "@/components/layout/mobile-nav";
import { Navbar } from "@/components/layout/navbar";
import { SiteShell } from "@/components/layout/site-shell";
import { ContactDetails } from "@/components/sections/contact-details";
import { MESSENGER_ON_DARK_CLASS, MESSENGER_ON_DARK_ICON_CLASS, MessengerButtons } from "@/components/shared/messenger-buttons";
import { MESSENGER_ICONS } from "@/components/shared/social-icons";
import { SOCIAL_ICON_CLASS, SOCIAL_LINK_CLASS, SocialLinks } from "@/components/shared/social-links";
import { Sheet } from "@/components/ui/sheet";
import { messengerLinks, nameWithAppNotice } from "@/lib/messengers";
import type { NavItem } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "../messages/el.json";
import en from "../messages/en.json";

// Where the WhatsApp / Viber links appear (plan 33, p33-26): the mobile menu sheet's footer and the contact page's
// phone card. Own file, own helpers: it never appends to another todo's test file.

const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

// The providers a client component needs in node: a stub app router (next-intl's `useRouter` reads it), the pathname
// and the intl messages. NextIntlClientProvider types `children` as required and react/no-children-prop forbids the
// prop form, hence the cast and the child as createElement's third argument.
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const intl = (locale: "el" | "en") =>
  ({ locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} }) as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
const render = (node: ReactNode, locale: "el" | "en" = "el") =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el/about" }, createElement(NextIntlClientProvider, intl(locale), node)),
    ),
  );

const count = (html: string, needle: string) => html.split(needle).length - 1;
/** Every opening `<name ...>` tag, in document order (attribute ORDER is React's business: read them with `attr`). */
const tagsOf = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => m[0]);
const attr = (tag: string, name: string): string | null => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const hasAttr = (tag: string, name: string) => new RegExp(`\\s${name}(=|\\s|/|>)`).test(tag);
const textOf = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
/** The sheet's chat row: the wrapper and the anchors up to its first closing div (it holds no nested div). */
const SHEET_ROW = /<div [^>]*data-messengers="sheet"[^>]*>.*?<\/div>/;
const CONTACT_ROW = /<div [^>]*data-messengers="contact"[^>]*>.*?<\/div>/;

// The fictional placeholder number of the example (p33-21): +44 7700 900123.
const MOBILE = "+44 7700 900123";
const CHAT = messengerLinks(MOBILE);
const WA_HREF = "https://wa.me/447700900123";
const VIBER_HREF = "viber://chat?number=%2B447700900123";

// --- the mobile sheet ------------------------------------------------------------------------------------

const item = (slug: string, label: string, href = `/${slug}`): NavItem => ({ type: "link", slug, label, href });
const HOME = item("home", "Αρχική", "/");
const ABOUT = item("about", "Ο Ιατρός");
const CONTACT = item("contact", "Επικοινωνία");
const brand = { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "Ουρολόγος" };
const CTA = { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true };

type PanelProps = ComponentProps<typeof MobileNavPanel>;
const panelProps = (over: Partial<PanelProps> = {}): PanelProps => ({
  items: [HOME, ABOUT, CONTACT],
  pathname: "/about",
  brand,
  logoUrl: "/media/logo.svg", // set = the centred sheet; null = the classic one
  cta: CTA,
  ...over,
});
// Radix's Portal renders nothing on the server, but the panel inside SheetContent renders under an open Sheet root.
const panel = (over: Partial<PanelProps> = {}, locale: "el" | "en" = "el") =>
  render(createElement(Sheet, { open: true }, createElement(MobileNavPanel, panelProps(over))), locale);

for (const [layout, logoUrl] of [["centred", "/media/logo.svg"], ["classic", null]] as const) {
  test(`sheet (${layout}): WhatsApp then Viber, in the pinned footer between the list and the booking button, left of the language switch`, () => {
    const html = panel({ messengers: CHAT, logoUrl });
    assert.equal(count(html, 'data-messengers="sheet"'), 1, "exactly one chat row");
    const row = html.match(SHEET_ROW)?.[0] ?? "";
    const anchors = tagsOf(row, "a");
    assert.deepEqual(anchors.map((a) => attr(a, "data-messenger")), ["whatsapp", "viber"], "the operator's order: WhatsApp, then Viber");
    assert.deepEqual(anchors.map((a) => attr(a, "href")), [WA_HREF, VIBER_HREF]);
    const at = html.indexOf('data-messengers="sheet"');
    assert.ok(html.indexOf("</nav>") < at, "not inside the scrolling list");
    assert.ok(html.indexOf("shrink-0 space-y-4") < at, "inside the pinned footer");
    assert.ok(at < html.indexOf('role="group"'), "left of the language switch");
    assert.ok(at < html.indexOf(`href="${CTA.href}"`), "above the booking button");
    assert.equal(count(html, "data-messenger="), 2, "two circles, nothing else");
    assert.ok(!html.includes("data-booking"), "no DoctorAnytime circle in the sheet: it already ends in the booking button");
  });
}

test("sheet: the circles are the footer's 44 px circles (one class constant), decorative glyphs, a localised name and tooltip", () => {
  // UXF2-B6-D review (R4): the Viber circle's name and tooltip end in the app note (was «Συνομιλία στο Viber» alone).
  for (const [locale, names] of [
    ["el", ["Συνομιλία στο WhatsApp", "Συνομιλία στο Viber (χρειάζεται την εφαρμογή Viber)"]],
    ["en", ["Chat on WhatsApp", "Chat on Viber (needs the Viber app)"]],
  ] as const) {
    const row = panel({ messengers: CHAT }, locale).match(SHEET_ROW)?.[0] ?? "";
    const anchors = tagsOf(row, "a");
    assert.equal(anchors.length, 2);
    // the https WhatsApp link opens a new tab and says so (UXF-37); the viber:// link opens no tab
    const notice = locale === "el" ? "(ανοίγει σε νέα καρτέλα)" : "(opens in a new tab)";
    assert.deepEqual(anchors.map((a) => attr(a, "aria-label")), [`${names[0]} ${notice}`, names[1]], `${locale}: the accessible name comes from common.chatOn`);
    assert.deepEqual(anchors.map((a) => attr(a, "title")), names, `${locale}: the tooltip is the same string`);
    for (const a of anchors) {
      assert.equal(attr(a, "class"), SOCIAL_LINK_CLASS, "the class the footer's social row uses: the 44 px is set in one place");
      assert.equal(attr(a, "data-slot"), "sheet-close", "a tap closes the menu, like the booking button");
    }
    const glyphs = tagsOf(row, "svg");
    assert.equal(glyphs.length, 2);
    for (const g of glyphs) {
      assert.equal(attr(g, "class"), SOCIAL_ICON_CLASS);
      assert.equal(attr(g, "aria-hidden"), "true", "the glyph is decorative: the anchor carries the name");
    }
  }
  const glyph = (key: "whatsapp" | "viber") => renderToStaticMarkup(createElement(MESSENGER_ICONS[key], { className: SOCIAL_ICON_CLASS }));
  assert.notEqual(glyph("whatsapp"), glyph("viber"), "two different glyphs");
  const row = panel({ messengers: CHAT }).match(SHEET_ROW)?.[0] ?? "";
  assert.ok(row.includes(glyph("whatsapp")) && row.includes(glyph("viber")), "the sheet draws the MESSENGER_ICONS glyphs, WhatsApp first");
  assert.ok(row.indexOf(glyph("whatsapp")) < row.indexOf(glyph("viber")));
});

test("sheet: the https link opens in a new tab with rel=noopener noreferrer; the viber:// link has neither target nor rel", () => {
  const [wa, viber] = tagsOf(panel({ messengers: CHAT }).match(SHEET_ROW)?.[0] ?? "", "a");
  assert.equal(attr(wa, "target"), "_blank");
  assert.equal(attr(wa, "rel"), "noopener noreferrer");
  assert.ok(!hasAttr(viber, "target") && !hasAttr(viber, "rel"), `a custom scheme with target=_blank leaves a blank tab behind: ${viber}`);
});

test("sheet: a document without a usable number adds nothing: no wrapper, no trace, the p33-11 footer unchanged", () => {
  for (const logoUrl of ["/media/logo.svg", null]) {
    const base = panel({ logoUrl });
    assert.equal(panel({ logoUrl, messengers: undefined }), base);
    assert.equal(panel({ logoUrl, messengers: [] }), base, "an empty list draws no empty wrapper");
    assert.equal(panel({ logoUrl, messengers: messengerLinks(null) }), base);
    assert.equal(panel({ logoUrl, messengers: messengerLinks(MOBILE, { whatsapp: false, viber: false }) }), base, "both apps off = nothing");
    for (const trace of ["data-messengers", "data-messenger", "wa.me", "viber", "Συνομιλία"]) assert.ok(!base.includes(trace), trace);
    assert.ok(base.includes('<div class="flex items-center gap-3"></div>'), "the slot is still there, empty (p33-11)");
    // and WITH a number the only difference is the row itself
    assert.equal(panel({ logoUrl, messengers: CHAT }).replace(SHEET_ROW, ""), base, "the circles are the only addition");
  }
});

test("sheet: one app toggled off leaves one circle", () => {
  const waOnly = panel({ messengers: messengerLinks(MOBILE, { viber: false }) });
  assert.deepEqual(tagsOf(waOnly.match(SHEET_ROW)?.[0] ?? "", "a").map((a) => attr(a, "data-messenger")), ["whatsapp"]);
  assert.ok(!waOnly.includes("viber:"));
  const viberOnly = panel({ messengers: messengerLinks(MOBILE, { whatsapp: false }) });
  assert.deepEqual(tagsOf(viberOnly.match(SHEET_ROW)?.[0] ?? "", "a").map((a) => attr(a, "data-messenger")), ["viber"]);
  assert.ok(!viberOnly.includes("wa.me"));
});

test("sheet: the generic chat slot still works and comes after the circles", () => {
  const html = panel({ messengers: CHAT, chat: createElement("span", { id: "extra" }, "x") });
  assert.ok(html.indexOf('data-messengers="sheet"') < html.indexOf('<span id="extra">'));
});

test("sheet: the footer row wraps, so the circles and the language switch cannot overflow a narrow classic sheet", () => {
  // Arithmetic at the doctor's 17 px root: two circles 106.25 px + the 44 px language switch ~109.5 px + a 12.75 px
  // gap = ~228.5 px; the classic sheet's content box is 189 px at 320 and 219 px at 360, so the row must wrap.
  assert.ok(panel({ messengers: CHAT, logoUrl: null }).includes('<div class="flex flex-wrap items-center justify-between gap-3">'));
});

test("the mobile number is never printed: not in the sheet text, not as a tel: link", () => {
  const html = panel({ messengers: CHAT });
  assert.ok(!/7700|900123|447700/.test(textOf(html)), "no digit of the mobile is visible text");
  assert.ok(!/href="tel:[^"]*7700/.test(html));
});

// --- the closed header -------------------------------------------------------------------------------------

// ADAPT ONLY THIS FUNCTION to the landed Navbar props (p33-12 renamed p33-11's `links` to `items`): the assertions
// below compare two renders of the same header and do not depend on which props it takes.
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

test("closed header: byte-identical with and without messengers, classic and centred; the number is not in it", () => {
  for (const mobileLayout of ["start", "centered"] as const) {
    const base = header({ mobileLayout });
    assert.equal(header({ mobileLayout, messengers: CHAT }), base, `${mobileLayout}: the row lives only in the sheet, which is a portal`);
    assert.equal(header({ mobileLayout, messengers: [] }), base);
    for (const trace of ["data-messenger", "wa.me", "viber", "447700900123", "7700 900123", "7700900123"]) {
      assert.ok(!header({ mobileLayout, messengers: CHAT }).includes(trace), `${mobileLayout}: ${trace}`);
    }
  }
  assert.equal(header({ logoUrl: null }), header({ logoUrl: null, messengers: CHAT }), "the classic header of a site without a logo too");
});

// --- what SiteShell hands the header -----------------------------------------------------------------------

type Raw = Record<string, unknown> & { contact: Record<string, unknown> };
const readersWith = (mobile: string | null, mobileApps?: Record<string, boolean>) => {
  const raw = structuredClone(doctorExample) as unknown as Raw;
  raw.contact.mobile = mobile;
  if (mobileApps) raw.contact.mobileApps = mobileApps;
  return createReaders(parseContent(raw), { assertSample: false });
};
/** The first element of `type` in an element tree, walking `props.children` (function components are NOT called). */
const findElement = (node: ReactNode, type: unknown): ReactElement | null => {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
};
/** SiteShell is a sync, hook-free function component (see its doc comment): calling it returns the element tree
 *  without a renderer, so the props it hands the Navbar can be read directly. */
const shellNavbarProps = (readers: ReturnType<typeof readersWith>) => {
  const navbar = findElement(SiteShell({ readers, locale: "el", analytics: false, children: null }), Navbar);
  assert.ok(navbar, "SiteShell renders the Navbar");
  return navbar.props as NavbarProps;
};

test("SiteShell: the header gets the chat links only when the document has a usable mobile (no new prop otherwise)", () => {
  const withMobile = shellNavbarProps(readersWith(MOBILE));
  assert.deepEqual(withMobile.messengers?.map((l) => [l.key, l.href, l.external]), [["whatsapp", WA_HREF, true], ["viber", VIBER_HREF, false]]);
  for (const readers of [readersWith(null), readersWith(MOBILE, { whatsapp: false, viber: false })]) {
    const props = shellNavbarProps(readers);
    assert.ok(!("messengers" in props), "no `messengers` key at all: the header gets exactly the props it always got");
  }
  assert.deepEqual(shellNavbarProps(readersWith(MOBILE, { viber: false })).messengers?.map((l) => l.key), ["whatsapp"]);
});

// --- the contact page's phone card ------------------------------------------------------------------------------

test("MessengerButtons: labelled buttons, the visible text is the accessible name, the mobile is never printed", () => {
  const html = render(createElement(MessengerButtons, { links: CHAT }));
  assert.equal(count(html, 'data-messengers="contact"'), 1);
  const anchors = tagsOf(html, "a");
  assert.deepEqual(anchors.map((a) => attr(a, "data-messenger")), ["whatsapp", "viber"]);
  assert.deepEqual(anchors.map((a) => attr(a, "href")), [WA_HREF, VIBER_HREF]);
  const labels = [...html.matchAll(/<a\b[^>]*>(.*?)<\/a>/g)].map((m) => textOf(m[1]));
  assert.deepEqual(labels, ["WhatsApp", "Viber"], "the visible text: the brand names");
  for (const a of anchors) {
    assert.ok(!hasAttr(a, "aria-label") && !hasAttr(a, "title"), `the visible text is the name (WCAG 2.5.3): ${a}`);
    assert.ok((attr(a, "class") ?? "").split(" ").includes("min-h-11"), "a 44 px target");
  }
  assert.deepEqual(tagsOf(html, "svg").map((g) => attr(g, "aria-hidden")), ["true", "true"], "decorative glyphs");
  assert.ok(!/7700|900123|447700/.test(textOf(html)), "no digit of the mobile is visible text");
  assert.ok(!html.includes("tel:"), "never a tel: link: the landline stays the only number to call");
  const [wa, viber] = anchors;
  assert.equal(attr(wa, "target"), "_blank");
  assert.equal(attr(wa, "rel"), "noopener noreferrer");
  assert.ok(!hasAttr(viber, "target") && !hasAttr(viber, "rel"), viber);
});

test("UXF2-B6-D (B6-27): the Viber link says it needs the Viber app (hidden text and tooltip); the WhatsApp link, a web page, does not", () => {
  const notice = "(χρειάζεται την εφαρμογή Viber)";
  const html = render(createElement(MessengerButtons, { links: CHAT, needsViberNotice: notice, newTabLabel: "(ανοίγει σε νέα καρτέλα)" }));
  const [wa, viber] = tagsOf(html, "a");
  // UXF2-B6-D review (R3): not on the link itself, where the tooltip would be read a second time as its description.
  assert.ok(!hasAttr(viber, "title") && !hasAttr(wa, "title"), "no title on either link");
  assert.equal(html.split(notice).length - 1, 2, "the note is in the markup twice: the tooltip of the visible part and the hidden text");
  assert.ok(html.includes(`<span title="${notice}" class="inline-flex items-center gap-2">`), "the tooltip sits on the icon and the label");
  assert.ok(html.includes(`>Viber</span><span class="sr-only"> ${notice}</span></a>`), "the hidden text, once, right after the visible name");
  assert.ok(!html.slice(0, html.indexOf('data-messenger="viber"')).includes("title="), "WhatsApp keeps its markup: no tooltip span");
  assert.ok(!hasAttr(viber, "target"), "the link stays a plain viber:// link at every width");
  // The words live in the catalogues: the contact page hands them over in the page's language.
  assert.equal(el.common.needsViber, notice);
  assert.equal(en.common.needsViber, "(needs the Viber app)");
  const page = details(MOBILE);
  assert.ok(page.includes(`<span class="sr-only"> ${notice}</span>`) && page.includes(`<span title="${notice}"`), "the contact page's Viber button");
});

test("UXF2-B6-D review (R4): the footer's Viber circle carries the app note in its name and tooltip; WhatsApp's does not", () => {
  assert.equal(nameWithAppNotice("Συνομιλία στο Viber", "viber", "(χρειάζεται την εφαρμογή Viber)"), "Συνομιλία στο Viber (χρειάζεται την εφαρμογή Viber)");
  assert.equal(nameWithAppNotice("Συνομιλία στο WhatsApp", "whatsapp", "(χρειάζεται την εφαρμογή Viber)"), "Συνομιλία στο WhatsApp");
  assert.equal(nameWithAppNotice("Συνομιλία στο Viber", "viber", undefined), "Συνομιλία στο Viber", "no note handed over, no change");
  const row = render(createElement(SocialLinks, { urls: {}, messengers: CHAT }));
  const viber = tagsOf(row, "a").find((tag) => attr(tag, "data-messenger") === "viber") ?? "";
  assert.equal(attr(viber, "aria-label"), "Συνομιλία στο Viber (χρειάζεται την εφαρμογή Viber)");
  assert.equal(attr(viber, "title"), attr(viber, "aria-label"), "the same words: read once");
});

test("MessengerButtons: no links renders nothing at all (no wrapper, no margin)", () => {
  assert.equal(render(createElement(MessengerButtons, { links: [] })), "");
  assert.equal(render(createElement(MessengerButtons, { links: messengerLinks(null) })), "");
  assert.deepEqual(tagsOf(render(createElement(MessengerButtons, { links: messengerLinks(MOBILE, { viber: false }) })), "a").map((a) => attr(a, "data-messenger")), ["whatsapp"]);
});

test("MessengerButtons without a look: today's button classes and markup, the same as the named default", () => {
  const today =
    "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm text-muted-foreground outline-none transition-colors hover:border-gold hover:text-gold focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
  const html = render(createElement(MessengerButtons, { links: CHAT }));
  assert.ok(html.startsWith('<div data-messengers="contact" class="mt-4 flex flex-wrap gap-3">'), html);
  assert.deepEqual(tagsOf(html, "a").map((a) => attr(a, "class")), [today, today]);
  assert.equal(render(createElement(MessengerButtons, { links: CHAT, look: "default" })), html);
});

test("MessengerButtons on dark (RS-UI-S17): white text and border on each button, the icons keep their brand color on a white disc", () => {
  const html = render(createElement(MessengerButtons, { links: CHAT, look: "onDark" }));
  assert.deepEqual(tagsOf(html, "a").map((a) => attr(a, "class")), [MESSENGER_ON_DARK_CLASS, MESSENGER_ON_DARK_CLASS]);
  assert.ok(MESSENGER_ON_DARK_CLASS.includes("text-white") && MESSENGER_ON_DARK_CLASS.includes("border-white/50"));
  assert.equal(count(html, "text-[var(--brand-color)]"), 2);
  assert.equal(count(html, "--brand-color:"), 2);
  assert.deepEqual(tagsOf(html, "svg").map((g) => attr(g, "class")), [MESSENGER_ON_DARK_ICON_CLASS, MESSENGER_ON_DARK_ICON_CLASS]);
  assert.ok(MESSENGER_ON_DARK_ICON_CLASS.includes("bg-white"));
  assert.ok(!render(createElement(MessengerButtons, { links: CHAT })).includes("bg-white"), "the default look has no disc");
});

// ADAPT ONLY THIS FUNCTION to p17-24's landed section props (and the section's exported name, `ContactDetails` by the file-name convention).
const detailsProps = (contact: ComponentProps<typeof ContactDetails>["contact"]): ComponentProps<typeof ContactDetails> => ({
  kicker: "Επικοινωνία",
  title: "Επικοινωνήστε μαζί μας",
  intro: "Είμαστε εδώ.",
  addressTitle: "Διεύθυνση",
  phoneTitle: "Τηλέφωνο",
  hoursTitle: "Ώρες",
  parkingTitle: "Στάθμευση",
  parkingBody: "",
  contact,
  as: "h1",
});
const details = (mobile: string | null, mobileApps?: Record<string, boolean>) =>
  render(createElement(ContactDetails, detailsProps(readersWith(mobile, mobileApps).getContactFacts())));

test("contact page: the buttons sit directly under the landline inside the phone card; the landline is the only tel: link", () => {
  const html = details(MOBILE);
  assert.match(html, /<a [^>]*href="tel:[^"]+"[^>]*>[^<]*<\/a><div [^>]*data-messengers="contact"/, "the row follows the landline link");
  assert.equal(count(html, 'href="tel:'), 1);
  assert.equal(count(html, 'data-messengers="contact"'), 1);
  assert.ok(html.includes(WA_HREF) && html.includes(VIBER_HREF));
  assert.ok(!/7700|900123|447700/.test(textOf(html)), "the mobile is not printed on the page");
});

test("contact page: without a usable number the page is exactly what it was (the buttons are the only difference)", () => {
  const without = details(null);
  for (const trace of ["data-messenger", "wa.me", "viber"]) assert.ok(!without.includes(trace), trace);
  assert.equal(details(MOBILE).replace(CONTACT_ROW, ""), without, "the row is the only addition");
  assert.equal(details(MOBILE, { whatsapp: false, viber: false }), without, "both apps off = nothing");
});

// --- source guards -----------------------------------------------------------------------------------------------

test("wiring and boundaries (source): the marker, literal message keys, no content imports, never in the header bar", () => {
  const mobileNav = read("src", "components", "layout", "mobile-nav.tsx");
  assert.ok(mobileNav.startsWith('"use client"') && mobileNav.includes("data-messengers"), "the marker the port gate greps");
  assert.ok(/\bt\w*\("chatOn"/.test(mobileNav), 'a literal t("chatOn", …) call: p17-39\'s dead-key sweep is a grep');
  assert.ok(mobileNav.includes("MESSENGER_ICONS") && mobileNav.includes("SOCIAL_LINK_CLASS") && mobileNav.includes("SOCIAL_ICON_CLASS"));
  const buttons = read("src", "components", "shared", "messenger-buttons.tsx");
  const buttonsCode = buttons.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); // the doc comment may mention aria-label
  assert.ok(!buttons.startsWith('"use client"') && !buttonsCode.includes("useTranslations") && !/aria-label/.test(buttonsCode), "sync, hook-free, the visible text is the name");
  for (const [name, src] of [["mobile-nav.tsx", mobileNav], ["messenger-buttons.tsx", buttons]] as const) {
    assert.doesNotMatch(src, /from "@\/lib\/(content|readers|shop|menu|practice|env)"/, `${name} reads no content: the links arrive as props`);
  }
  const navbar = read("src", "components", "layout", "navbar.tsx");
  assert.match(navbar, /<MobileMenu[\s\S]*?messengers=\{messengers\}/, "the header hands the links to the sheet");
  assert.doesNotMatch(navbar, /MESSENGER_ICONS|messenger-buttons|data-messenger/, "no chat icons in the header bar at any width (measured: they cannot fit)");
  const shell = read("src", "components", "layout", "site-shell.tsx");
  assert.match(shell, /contact\.messengers\.length > 0 \? \{ messengers: contact\.messengers \} : \{\}/);
  const contactDetails = read("src", "components", "sections", "contact-details.tsx");
  // UXF2-B6-D (B6-27): the call also hands over the Viber notice (was `<MessengerButtons links={…} newTabLabel={…} />`).
  assert.ok(contactDetails.includes('<MessengerButtons links={contact.messengers} newTabLabel={newTabNotice} needsViberNotice={tCommon("needsViber")} />'));
  assert.ok(contactDetails.indexOf("phoneHref(") < contactDetails.indexOf("<MessengerButtons"), "under the landline");
});

test("sheet: with the footer's brand colours on, the chat circles wear them too (WhatsApp, Viber)", () => {
  const html = panel({ messengers: CHAT, logoUrl: null, brandIcons: "always" });
  const anchors = tagsOf(html.match(SHEET_ROW)?.[0] ?? "", "a");
  assert.deepEqual(anchors.map((a) => attr(a, "data-brand-icon")), ["always", "always"]);
  for (const anchor of anchors) assert.match(attr(anchor, "style") ?? "", /--brand-color:#/i);
});

test("sheet: brand colours off (the default) keeps the neutral circles exactly as before", () => {
  const html = panel({ messengers: CHAT, logoUrl: null });
  const anchors = tagsOf(html.match(SHEET_ROW)?.[0] ?? "", "a");
  for (const anchor of anchors) {
    assert.equal(attr(anchor, "class"), SOCIAL_LINK_CLASS);
    assert.equal(hasAttr(anchor, "data-brand-icon"), false);
  }
});
