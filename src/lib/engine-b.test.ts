import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { DesktopNav } from "@/components/layout/desktop-nav";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { SiteShell } from "@/components/layout/site-shell";
import { registry, SectionRenderer } from "@/components/sections";
import { CookieConsentBanner } from "@/components/shared/cookie-consent-banner-lazy";
import { Button } from "@/components/ui/button";
import { BANNER_ABOVE_ACTION_BAR_CLASS, BANNER_CLASS } from "@/lib/cookie-banner-position";
import { localizedCta } from "@/lib/localized-href";
import { headerCta, type NavItem } from "@/lib/nav";
import { BUTTON_CLASS } from "@/lib/parts/style-classes";
import { listSourceItems } from "@/lib/parts/sources";
import { createReaders } from "@/lib/readers";
import { serviceDetailProps } from "@/lib/service-detail-props";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

await loadLazyComponents();

/**
 * RS-AUDIT-COMPONENTS batch engine-b: the site engine's broken cases (a typed locale in a link, a button label
 * longer than the phone, a first section without a heading, a site without phone, hours, address or announcement
 * text). Every test draws the real producer into the real consumer; the doctor example is the site that has all the
 * data, and it must draw as before.
 */

type Locale = "el" | "en";
type Readers = ReturnType<typeof createReaders>;

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

function intlProps(locale: Locale) {
  return { locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
}

/** A node drawn under the providers a built page has (router, pathname, messages). */
function draw(node: ReactNode, locale: Locale = "el", pathname = "/el/services"): string {
  return renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: pathname }, createElement(NextIntlClientProvider, intlProps(locale), node)),
    ),
  );
}

/** Sets `value` at a dotted path of a plain JSON tree, creating nothing: the path must exist but for its last key. */
function setAt(tree: unknown, path: string, value: unknown): void {
  const keys = path.split(".");
  const last = keys.pop() as string;
  let node = tree as Record<string, unknown>;
  for (const key of keys) node = node[key] as Record<string, unknown>;
  node[last] = value;
}

/** The doctor example with the given dotted-path values replaced, as readers. */
function readersWith(edits: Record<string, unknown> = {}): Readers {
  const raw = structuredClone(doctorExample) as unknown;
  for (const [path, value] of Object.entries(edits)) setAt(raw, path, value);
  return createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
}

function findElement(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

function footerHtml(readers: Readers, locale: Locale = "el"): string {
  const footer = findElement(SiteShell({ readers, locale, analytics: false, children: null }), Footer);
  assert.ok(footer, "SiteShell draws the footer");
  return draw(createElement(Footer, footer.props as unknown as ComponentProps<typeof Footer>), locale);
}

/** A section drawn through the registry, as the page does it. */
function sectionHtml(type: string, props: Record<string, unknown>, readers: Readers, locale: Locale = "el"): string {
  return draw(registry[type]({ props, locale, as: "h2", readers }), locale);
}

const ANNOUNCEMENT_MESSAGE = { el: "Κλειστά", en: "Closed" };

// --- ENGINE-02 ------------------------------------------------------------------------------------------------

test("ENGINE-02: the header button (as the shell hands it on) and the announcement link lose a language typed in front of a site path", () => {
  const cta = (href: string) => localizedCta(headerCta({ label: { el: "Ραντεβού", en: "Book" }, href }, "el"));
  assert.equal(cta("/el/contact")?.href, "/contact");
  assert.equal(cta("/en/contact")?.href, "/contact");
  assert.equal(cta("/el")?.href, "/");
  assert.equal(cta("/contact")?.href, "/contact", "a path without a language stays");
  assert.equal(cta("https://www.doctoranytime.gr/x")?.href, "https://www.doctoranytime.gr/x");
  assert.equal(cta("tel:+302101234567")?.href, "tel:+302101234567");

  const announce = (link: string) => readersWith({ announcement: { enabled: true, message: ANNOUNCEMENT_MESSAGE, link } }).getAnnouncement("el");
  assert.equal(announce("/el/contact")?.link, "/contact");
  assert.equal(announce("https://example.com/")?.link, "https://example.com/");
});

test("ENGINE-02: the navbar draws /el/contact once, never /el/el/contact", () => {
  const readers = readersWith({ "site.header.cta": { label: { el: "Επικοινωνία", en: "Contact" }, href: "/el/contact" } });
  // The shell resolves the button; the navbar draws what the shell hands it.
  const shellNavbar = findElement(SiteShell({ readers, locale: "el", analytics: false, children: null }), Navbar);
  const cta = shellNavbar?.props.cta as ComponentProps<typeof Navbar>["cta"];
  assert.equal(cta?.href, "/contact");
  const home: NavItem = { type: "link", label: "Αρχική", href: "/", slug: "home" };
  const html = draw(
    createElement(Navbar, {
      brand: { wordmark: "Α", name: "Α", brandLine: "" },
      items: [home],
      mobileItems: [home],
      cta,
      logoUrl: null,
      showBrandLine: false,
      phone: "+30 210 1234567",
      currentPath: "/",
    }),
  );
  assert.ok(html.includes('href="/el/contact"'), "the button goes to the contact page");
  assert.ok(!html.includes("/el/el/"), "and not to a doubled language");
});

test("ENGINE-02: the service page's booking button loses a typed language, and the English navbar keeps its own", () => {
  const readers = readersWith({ "site.header.cta": { label: { el: "Επικοινωνία", en: "Contact" }, href: "/el/contact" } });
  const slug = readers.getServicePages("el")[0]?.slug;
  assert.ok(slug, "the doctor example has a service page");
  const texts = { services: (key: string) => key, nav: (key: string) => key, servicePage: (key: string) => key, easyUse: (key: string) => key };
  assert.equal(serviceDetailProps(readers, "el", slug, texts)?.cta?.href, "/contact");

  const shellNavbar = findElement(SiteShell({ readers, locale: "en", analytics: false, children: null }), Navbar);
  const html = draw(createElement(Navbar, shellNavbar?.props as unknown as ComponentProps<typeof Navbar>), "en", "/en/services");
  assert.ok(html.includes('href="/en/contact"'), "the English button goes to /en/contact");
  assert.ok(!html.includes("/en/en/") && !html.includes("/el/contact"), "and not to a doubled or the other language");
});

// --- ENGINE-03 ------------------------------------------------------------------------------------------------

test("ENGINE-03: a part button wraps a long label instead of running off the phone", () => {
  for (const look of ["primary", "outline", "quiet", "link"] as const) {
    const html = renderToStaticMarkup(createElement(Button, { className: BUTTON_CLASS[look] }, "Μια πολύ μεγάλη ετικέτα κουμπιού"));
    const classes = html.match(/class="([^"]*)"/)?.[1].split(/\s+/) ?? [];
    assert.ok(classes.includes("whitespace-normal"), `${look}: wraps`);
    assert.ok(!classes.includes("whitespace-nowrap"), `${look}: the Button's no-wrap is merged away`);
    assert.ok(classes.includes("max-w-full"), `${look}: never wider than its box`);
  }
});

// --- ENGINE-06 ------------------------------------------------------------------------------------------------

function pageHtml(readers: Readers, entries: Array<{ type: string; props: Record<string, unknown> }>): string {
  const sections = readers.resolveSections(entries as never, "el");
  return draw(createElement(SectionRenderer, { sections, locale: "el", readers }));
}
const PROSE = { type: "prose", props: { heading: "Ο τίτλος", body: "Το κείμενο." } };

test("ENGINE-06: a page that opens with the booking calendar, a map or a form without a definition still has its h1", () => {
  const readers = readersWith({ "integrations.calcom": { username: "demo", eventType: "30min" } });
  const openers = [
    { type: "cal-booking", props: {} },
    { type: "map-embed", props: {} },
    { type: "contact-form", props: { formId: "no-such-form" } },
  ];
  for (const opener of openers) {
    const html = pageHtml(readers, [opener, PROSE]);
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, `${opener.type} first: one h1`);
    assert.match(html, /<h1[^>]*>Ο τίτλος</, `${opener.type} first: the next section's heading is the h1`);
  }
});

test("ENGINE-06: a first section with a heading keeps the h1", () => {
  const html = pageHtml(readersWith(), [PROSE, { type: "map-embed", props: {} }]);
  assert.match(html, /<h1[^>]*>Ο τίτλος</);
});

// --- ENGINE-07 ------------------------------------------------------------------------------------------------

test("ENGINE-07: contact details without a phone draw no empty tel: link and no phone title", () => {
  const html = sectionHtml("contact-details", { phoneTitle: "Τηλέφωνο" }, readersWith({ "contact.phone": "", "contact.mobile": undefined }));
  assert.ok(!html.includes("tel:"), "no tel: link");
  assert.ok(!html.includes("Τηλέφωνο"), "no phone title");
  const withPhone = sectionHtml("contact-details", { phoneTitle: "Τηλέφωνο" }, readersWith());
  assert.ok(withPhone.includes('href="tel:+302101234567"') && withPhone.includes("Τηλέφωνο"), "a site with a phone keeps both");
});

// --- ENGINE-08 ------------------------------------------------------------------------------------------------

test("ENGINE-08: no hours entered means no hours column and no hours card, not seven times «Κλειστό»", () => {
  const noHours = readersWith({ "contact.hours": [] });
  const footer = footerHtml(noHours);
  assert.ok(!footer.includes("data-footer-hours"), "no footer hours column");
  assert.ok(!footer.includes("Κλειστά"), "no «closed» in the footer");
  const card = sectionHtml("contact-details", { hoursTitle: "Ώρες λειτουργίας" }, noHours);
  assert.ok(!card.includes("data-page-hours") && !card.includes("Κλειστά"), "no hours card");
  // The footer grid follows the columns drawn: brand and contact = two.
  assert.ok(footer.includes("md:grid-cols-2") && !footer.includes("md:grid-cols-3"), "the grid has one column fewer");
});

test("ENGINE-08: hours entered, even all closed, are still shown", () => {
  const allClosed = readersWith({ "contact.hours": [{ day: "monday", open: false }] });
  assert.ok(footerHtml(allClosed).includes("data-footer-hours"));
  assert.ok(sectionHtml("contact-details", { hoursTitle: "Ώρες" }, allClosed).includes("data-page-hours"));
  assert.equal(allClosed.getContactFacts("el").hasHours, true);
  const noHours = readersWith({ "contact.hours": [] });
  assert.equal(noHours.getContactFacts("el").hasHours, false);
  assert.equal(noHours.getContactFacts("el").hours.length, 7, "the parts hours source still reads seven days");
});

// --- ENGINE-11 ------------------------------------------------------------------------------------------------

test("ENGINE-11: the parts hours source says «Κλειστό» / «Closed» for a closed day, like the footer", () => {
  const readers = readersWith();
  for (const locale of ["el", "en"] as const) {
    const rows = listSourceItems("hours", readers, locale);
    const sunday = rows.find((row) => row.day === (locale === "el" ? "Κυριακή" : "Sunday"));
    assert.equal(sunday?.closed, (locale === "el" ? el : en).common.closed);
  }
});

// --- ENGINE-12 ------------------------------------------------------------------------------------------------

test("ENGINE-12: the flat desktop menu marks the current page with aria-current", () => {
  const items: NavItem[] = [
    { type: "link", label: "Αρχική", href: "/", slug: "home" },
    { type: "link", label: "Επικοινωνία", href: "/contact", slug: "contact" },
  ];
  const html = draw(createElement(DesktopNav, { items, pathname: "/contact", ariaLabel: "Κύρια πλοήγηση" }));
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(html, /aria-current="page"[^>]*>Επικοινωνία</);
});

// --- ENGINE-13 ------------------------------------------------------------------------------------------------

// UXF2-B6-D review (R1): the B6-17 proposal to load the split map without a click by default was rejected on purpose: a Google
// map that loads by itself sends the visitor's IP address to Google before any consent, so only a literal false opts out.
test("ENGINE-13: the split layout keeps its click-to-load card by default; only a literal requireConsent false loads the map by itself", () => {
  const readers = readersWith();
  const split = { layout: "split-with-map" };
  const byDefault = sectionHtml("contact-details", split, readers);
  assert.ok(!byDefault.includes("<iframe"), "default: no iframe in the static HTML");
  assert.ok(byDefault.includes("Φόρτωση χάρτη"), "default: the click card");
  assert.equal(sectionHtml("contact-details", { ...split, requireConsent: true }, readers), byDefault, "an absent requireConsent is true");
  for (const stray of ["false", 0, null, ""]) {
    assert.equal(sectionHtml("contact-details", { ...split, requireConsent: stray }, readers), byDefault, `only a literal false opts out (${JSON.stringify(stray)})`);
  }
  const optedOut = sectionHtml("contact-details", { ...split, requireConsent: false }, readers);
  assert.ok(optedOut.includes("<noscript>") && optedOut.includes("<iframe"), "false: the on-demand map, its iframe in noscript");
  assert.ok(!optedOut.includes("Φόρτωση χάρτη"), "false: no click card");
});

// --- ENGINE-14 ------------------------------------------------------------------------------------------------

test("ENGINE-14: a complete address draws with its separators; missing parts leave no stray comma and no empty footer row", () => {
  const full = sectionHtml("contact-details", { addressTitle: "Διεύθυνση" }, readersWith());
  assert.ok(full.includes("Λεωφόρος Συγγρού 100<br/>11741 Νέος Κόσμος, Αθήνα"), "full address as before");

  const partial = readersWith({ "contact.address": { street: "Οδός 1", zip: "11741", area: "", city: "", full: "" } });
  const card = sectionHtml("contact-details", { addressTitle: "Διεύθυνση" }, partial);
  assert.ok(card.includes("Οδός 1<br/>11741</p>"), "only the zip on the second line");
  const addressText = card.match(/<p class="mt-3[^>]*>([^]*?)<\/p>/)?.[1] ?? ",";
  assert.ok(!addressText.includes(","), "no stray comma in the address");

  const none = readersWith({ "contact.address": { street: "", zip: "", area: "", city: "", full: "" } });
  assert.ok(!footerHtml(none).includes("lucide-map-pin"), "no pin row without an address");
  assert.ok(footerHtml(readersWith()).includes("lucide-map-pin"), "the full address keeps its row");
});

test("ENGINE-14: a complete address (dr-deigmatias) keeps the base markup and the base flat children", () => {
  const raw = JSON.parse(readFileSync(new URL("./test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8")) as unknown;
  const readers = createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const { street, zip, area, city } = readers.getContactFacts("el").address;
  assert.ok(street && zip && area && city, "the fixture's address is complete");
  const html = sectionHtml("contact-details", { addressTitle: "Διεύθυνση", phoneTitle: "Τηλέφωνο" }, readers);
  assert.ok(html.includes(`<p class="mt-3 text-sm leading-relaxed text-muted-foreground">${street}<br/>${zip} ${area}, ${city}</p>`), "the base address paragraph");
  assert.ok(html.includes("lucide-phone"), "the base phone card");

  // A server component's payload nests an array child as an array, so the complete branch must stay the base JSX:
  // street, <br />, then zip, area and city as separate flat children, and no fragment in the phone card.
  const source = readFileSync(new URL("../components/sections/contact-details.tsx", import.meta.url), "utf8");
  const complete = source
    .slice(source.indexOf("if (isCompleteAddress(address))"), source.indexOf("const place = placeLine(address);"))
    .replace(/\s+/g, " ");
  assert.ok(
    complete.includes("{address.street} <br /> {address.zip} {address.area}, {address.city} </p>"),
    "the complete address is the base paragraph, flat children",
  );
  assert.ok(!complete.includes("<>") && !complete.includes("placeLine"), "no fragment, no helper in the complete branch");
  const phoneCard = source.slice(source.indexOf("{hasPhone ? ("), source.indexOf("{hasHoursCard ? ("));
  assert.ok(!phoneCard.includes("<>"), "the phone card has no fragment around its children");
});

// --- ENGINE-15 ------------------------------------------------------------------------------------------------

test("ENGINE-15: the cookie banner sits above both phone bars when the tab bar and the quick actions are both on", () => {
  assert.ok(BANNER_ABOVE_ACTION_BAR_CLASS.includes("bottom-[calc(8rem+env(safe-area-inset-bottom))]"));
  assert.ok(!BANNER_CLASS.includes("bottom-[calc(8rem"), "the usual place stays");

  const analytics = { "integrations.analytics": { enabled: true, beaconToken: "token" } };
  const bannerOf = (edits: Record<string, unknown>) =>
    findElement(SiteShell({ readers: readersWith({ ...analytics, ...edits }), locale: "el", analytics: true, children: null }), CookieConsentBanner);
  const both = bannerOf({ "site.header.mobileMenu": "tabs", "site.mobileBar": { enabled: true, items: ["call", "book", "directions"] } });
  assert.equal(both?.props.aboveActionBar, true);
  const tabsOnly = bannerOf({ "site.header.mobileMenu": "tabs" });
  assert.ok(tabsOnly, "the banner is drawn with live analytics");
  assert.ok(!tabsOnly.props.aboveActionBar, "tabs alone keep the usual place");
});

// --- ENGINE-16 ------------------------------------------------------------------------------------------------

test("ENGINE-16: an announcement switched on with no message draws no bar", () => {
  const announce = (message: { el: string; en: string }) => readersWith({ announcement: { enabled: true, message } });
  assert.equal(announce({ el: "", en: "" }).getAnnouncement("el"), null);
  assert.equal(announce({ el: "  ", en: "" }).getAnnouncement("el"), null);
  assert.equal(announce(ANNOUNCEMENT_MESSAGE).getAnnouncement("el")?.message, "Κλειστά");
});
