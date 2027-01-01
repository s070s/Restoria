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
import { ANNOUNCEMENT_TONE_CLASSES, AnnouncementBar, isAnnouncementHidden } from "@/components/layout/announcement-bar";
import { Copyright } from "@/components/layout/copyright";
import { Footer } from "@/components/layout/footer";
import { hrefWithHash, LanguageSwitcher } from "@/components/layout/language-switcher";
import { BUTTON_BASE } from "@/components/ui/button-classes";
import {
  BAR_HIDING_TARGETS,
  BAR_SCROLL_PADDING_CSS,
  MobileActionBar,
  updateOnScreen,
} from "@/components/layout/mobile-action-bar";
import { MobileActionBar as LazyMobileActionBar } from "@/components/layout/mobile-action-bar-lazy";
import { MobileNavPanel } from "@/components/layout/mobile-nav";
import { Navbar } from "@/components/layout/navbar";
import { SiteShell } from "@/components/layout/site-shell";
import { SectionRenderer } from "@/components/sections";
import { ContactDetails } from "@/components/sections/contact-details";
import { CookieConsentBanner } from "@/components/shared/cookie-consent-banner-lazy";
import { Sheet } from "@/components/ui/sheet";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { MobileBarItem } from "@/lib/site-actions";
import {
  FOOTER_ADDRESS_ROW,
  FOOTER_GRID_WITHOUT_HOURS,
  FOOTER_HOURS_COLUMN,
  FOOTER_PHONE_ROW,
  footerContactColumnRule,
  MAIN_CONTENT_ID,
  PAGE_ADDRESS_ATTRIBUTE,
  PAGE_HOURS_ATTRIBUTE,
  PAGE_PHONE_ATTRIBUTE,
} from "@/lib/site-chrome";
import el from "../messages/el.json";
import en from "../messages/en.json";

// Site chrome of plan 34 (D6): the mobile action bar and the announcement bar's tone and start date.
// Own file, own helpers: it never appends to another package's test file.

const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

// The providers a client component needs in node: a stub app router (next-intl's `useRouter` reads it), the pathname
// and the intl messages. NextIntlClientProvider types `children` as required, hence the cast.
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
      createElement(PathnameContext.Provider, { value: `/${locale}/about` }, createElement(NextIntlClientProvider, intl(locale), node)),
    ),
  );
const textOf = (html: string) => html.replace(/<style>.*?<\/style>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const tagsOf = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => m[0]);
const attr = (tag: string, name: string): string | null => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

// --- documents ------------------------------------------------------------------------------------------------------

type Raw = Record<string, unknown> & {
  contact: Record<string, unknown>;
  identity: Record<string, unknown>;
  practice?: unknown;
  site: Record<string, unknown> & { header: Record<string, unknown> };
  presence: Record<string, unknown>;
};
/** The doctor example with `site.mobileBar` set (or left out) and a few contact fields changed. */
const readersWith = (mobileBar: unknown, change: (raw: Raw) => void = () => {}) => {
  const raw = structuredClone(doctorExample) as unknown as Raw;
  if (mobileBar !== undefined) raw.site.mobileBar = mobileBar;
  change(raw);
  return createReaders(parseContent(raw), { assertSample: false });
};
const ALL_ON = { enabled: true, items: ["call", "book", "directions"] };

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
/** SiteShell is a sync, hook-free function component: calling it returns the element tree without a renderer. */
const shellTree = (readers: ReturnType<typeof readersWith>, locale: "el" | "en" = "el") =>
  SiteShell({ readers, locale, analytics: false, children: null });
// SiteShell hands the bar over in its own chunk (`mobile-action-bar-lazy.tsx`), so its elements are of that wrapper's type.
const barItems = (readers: ReturnType<typeof readersWith>, locale: "el" | "en" = "el") =>
  (findElement(shellTree(readers, locale), LazyMobileActionBar)?.props as { items: MobileBarItem[] } | undefined)?.items ?? null;

// --- mobile action bar: when it renders ----------------------------------------------------------------------------

test("mobile bar: absent without `site.mobileBar` (the default) and when turned off", () => {
  for (const readers of [readersWith(undefined), readersWith({ enabled: false, items: ["call", "book", "directions"] })]) {
    assert.equal(findElement(shellTree(readers), LazyMobileActionBar), null);
  }
});

test("mobile bar: turned on, SiteShell renders it with the owner's items in order", () => {
  assert.deepEqual(barItems(readersWith(ALL_ON))?.map((item) => item.kind), ["call", "book", "directions"]);
  assert.deepEqual(barItems(readersWith({ enabled: true, items: ["directions", "call"] }))?.map((item) => item.kind), ["directions", "call"]);
});

test("mobile bar: an item whose data is missing is left out, and no data at all means no bar", () => {
  const noPhone = readersWith(ALL_ON, (raw) => {
    raw.contact.phone = "";
  });
  assert.deepEqual(barItems(noPhone)?.map((item) => item.kind), ["book", "directions"]);

  const nothing = readersWith(ALL_ON, (raw) => {
    raw.contact.phone = "";
    raw.site.header.cta = null;
    raw.presence.doctoranytime = null;
    raw.presence.googleMaps = null;
    // No address at all: an empty whole line follows the parts now (RS-UX-FIX-05), so the parts are empty too.
    Object.assign(raw.contact.address as Record<string, unknown>, { street: "", zip: "", area: "", city: "", full: "" });
  });
  assert.equal(findElement(shellTree(nothing), LazyMobileActionBar), null);
});

// --- mobile action bar: markup ---------------------------------------------------------------------------------------

test("mobile bar markup: a labelled fixed nav below md, call / book / map with their hrefs (never the header button's text)", () => {
  const html = render(createElement(MobileActionBar, { items: barItems(readersWith(ALL_ON)) ?? [] }));
  const [nav] = tagsOf(html, "nav");
  assert.equal(attr(nav, "aria-label"), "Γρήγορες ενέργειες");
  assert.ok(!/\shidden[\s=>]/.test(nav), "visible until a form or the calendar is on screen");
  for (const cls of ["fixed", "inset-x-0", "bottom-0", "z-40", "grid", "auto-cols-fr", "grid-flow-col", "border-t", "bg-background", "pb-[env(safe-area-inset-bottom)]", "md:hidden"]) {
    assert.ok(attr(nav, "class")?.split(" ").includes(cls), `nav class ${cls}`);
  }
  const links = tagsOf(html, "a");
  assert.deepEqual(
    links.map((tag) => [attr(tag, "href"), attr(tag, "target")]),
    [
      ["tel:+302101234567", null],
      ["https://www.doctoranytime.gr/giatros/example-papadopoulos", "_blank"],
      ["https://maps.google.com/?cid=123456789", "_blank"],
    ],
  );
  for (const tag of links) assert.ok(attr(tag, "class")?.includes("min-h-14"), "44 px+ targets");
  assert.equal(textOf(html), "Κλήση Ραντεβού (ανοίγει σε νέα καρτέλα) Χάρτης (ανοίγει σε νέα καρτέλα)");
  assert.equal(tagsOf(html, "svg").length, 3, "one icon per button");
  assert.ok(/<div aria-hidden="true" class="h-\[calc\(3\.5rem\+env\(safe-area-inset-bottom\)\)\] md:hidden"><\/div>/.test(html), "the spacer after the footer");
});

test("mobile bar markup: the DoctorAnytime fallback reads the same «Ραντεβού» (the bar never takes the header button's text); a site path goes through the locale link", () => {
  const fallback = readersWith(ALL_ON, (raw) => {
    raw.site.header.cta = null;
  });
  assert.equal(textOf(render(createElement(MobileActionBar, { items: barItems(fallback) ?? [] }))), "Κλήση Ραντεβού (ανοίγει σε νέα καρτέλα) Χάρτης (ανοίγει σε νέα καρτέλα)");
  assert.equal(textOf(render(createElement(MobileActionBar, { items: barItems(fallback, "en") ?? [] }), "en")), "Call Book (opens in a new tab) Map (opens in a new tab)");

  const sitePath = readersWith({ enabled: true, items: ["book"] }, (raw) => {
    raw.site.header.cta = { label: { el: "Επικοινωνία", en: "Contact" }, href: "/contact" };
  });
  const [link] = tagsOf(render(createElement(MobileActionBar, { items: barItems(sitePath) ?? [] })), "a");
  assert.equal(attr(link, "href"), "/el/contact");
  assert.equal(attr(link, "target"), null);
});

test("mobile bar: html gets scroll-padding-bottom below md only while the bar renders", () => {
  assert.equal(BAR_SCROLL_PADDING_CSS, "@media (width < 48rem){html{scroll-padding-bottom:calc(3.5rem + env(safe-area-inset-bottom))}}");
  const on = render(createElement(MobileActionBar, { items: barItems(readersWith(ALL_ON)) ?? [] }));
  assert.ok(on.includes(`<style>${BAR_SCROLL_PADDING_CSS}</style>`));
  // Off, SiteShell renders no MobileActionBar, and nothing else in the shell sets the padding.
  assert.equal(findElement(shellTree(readersWith(undefined)), LazyMobileActionBar), null);
  assert.equal(read("src", "components", "layout", "site-shell.tsx").includes("scroll-padding"), false);
});

test("mobile bar: hides over a page form and the inline calendar (pure on-screen bookkeeping)", () => {
  assert.equal(BAR_HIDING_TARGETS, "main form, #cal-booking-inline, [data-cal-booking]");
  const form = {} as Element;
  const calendar = {} as Element;
  const onScreen = new Set<Element>();
  assert.equal(updateOnScreen(onScreen, [{ target: form, isIntersecting: true }]), true);
  assert.equal(updateOnScreen(onScreen, [{ target: calendar, isIntersecting: true }]), true);
  assert.equal(updateOnScreen(onScreen, [{ target: form, isIntersecting: false }]), true, "the calendar is still on screen");
  assert.equal(updateOnScreen(onScreen, [{ target: calendar, isIntersecting: false }]), false);
});

// --- announcement bar ------------------------------------------------------------------------------------------------

const announcementProps = { message: "Κλειστά στις 15 Αυγούστου.", link: null, showUntil: null };

test("announcement tone: info is the bar the site always drew, warning is light amber", () => {
  assert.equal(
    ANNOUNCEMENT_TONE_CLASSES.info,
    "flex items-center justify-center gap-3 bg-gold px-4 py-2 text-center text-xs font-medium tracking-wide text-primary-foreground",
  );
  const classOf = (props: ComponentProps<typeof AnnouncementBar>) => attr(tagsOf(render(createElement(AnnouncementBar, props)), "div")[0], "class");
  assert.equal(classOf({ ...announcementProps, forceVisible: true }), ANNOUNCEMENT_TONE_CLASSES.info, "no tone = info");
  assert.equal(classOf({ ...announcementProps, tone: "info", forceVisible: true }), ANNOUNCEMENT_TONE_CLASSES.info);
  const warning = classOf({ ...announcementProps, tone: "warning", forceVisible: true })?.split(" ") ?? [];
  assert.ok(warning.includes("bg-[#fff4e0]") && warning.includes("text-[#7a4d00]"));
  assert.ok(!warning.includes("bg-gold") && !warning.includes("text-primary-foreground"));
});

test("announcement showFrom: hidden until its day, after showUntil, or once dismissed", () => {
  // Times in Greece (EEST, +03:00): the dates are days in Greece whatever the machine's own time zone (CODE-009).
  const day = (iso: string) => new Date(iso).getTime();
  assert.equal(isAnnouncementHidden(false, null, null, day("2026-10-03T12:00:00+03:00")), false);
  assert.equal(isAnnouncementHidden(false, "2026-10-05", null, day("2026-10-04T23:59:00+03:00")), true, "before its first day");
  assert.equal(isAnnouncementHidden(false, "2026-10-05", null, day("2026-10-05T00:00:00+03:00")), false, "from midnight in Greece");
  assert.equal(isAnnouncementHidden(false, "2026-10-05", "2026-10-06", day("2026-10-08T00:00:00+03:00")), true, "expired");
  assert.equal(isAnnouncementHidden(true, null, null, day("2026-10-03T12:00:00+03:00")), true, "dismissed this session");
  // The server snapshot is "hidden": nothing in the HTML until the visitor's clock decides; the preview forces it.
  assert.equal(render(createElement(AnnouncementBar, { ...announcementProps, showFrom: "2000-01-01" })), "");
  assert.ok(render(createElement(AnnouncementBar, { ...announcementProps, showFrom: "2999-01-01", forceVisible: true })).includes(announcementProps.message));
});

test("announcement: SiteShell and the navbar pass tone and showFrom through to the bar", () => {
  const readers = readersWith(undefined, (raw) => {
    raw.announcement = { enabled: true, message: { el: "Νέο ωράριο.", en: "New hours." }, link: null, showUntil: null, tone: "warning", showFrom: "2026-10-05" };
  });
  const navbar = findElement(shellTree(readers), Navbar);
  const announcement = (navbar?.props as ComponentProps<typeof Navbar>).announcement;
  assert.equal(announcement?.tone, "warning");
  assert.equal(announcement?.showFrom, "2026-10-05");

  const html = render(createElement(Navbar, { ...(navbar?.props as ComponentProps<typeof Navbar>), forceAnnouncementVisible: true }));
  assert.ok(html.includes("bg-[#fff4e0]"), "the warning bar inside the header");
});

// --- skip link (plan 36 WP2, audit I31) ----------------------------------------------------------------------------

/** The first element a Tab press reaches in `html` (links with an href, buttons, form fields). */
const firstFocusable = (html: string) => html.match(/<(?:a\b[^>]*\shref=|button\b|input\b|select\b|textarea\b)[^>]*>/)?.[0] ?? "";

test("skip link: the header's first Tab stop, localised, before even a visible announcement's link", () => {
  const readers = readersWith(undefined, (raw) => {
    raw.announcement = { enabled: true, message: { el: "Νέο ωράριο.", en: "New hours." }, link: "/contact", showUntil: null };
  });
  for (const [locale, label] of [["el", "Μετάβαση στο περιεχόμενο"], ["en", "Skip to content"]] as const) {
    const props = findElement(shellTree(readers, locale), Navbar)?.props as ComponentProps<typeof Navbar>;
    const html = render(createElement(Navbar, { ...props, forceAnnouncementVisible: true }), locale);
    assert.ok(html.includes("Νέο ωράριο.") || html.includes("New hours."), "the announcement is drawn, so the order check means something");
    const first = firstFocusable(html);
    assert.equal(attr(first, "href"), `#${MAIN_CONTENT_ID}`, locale);
    assert.ok(html.includes(`>${label}</a>`), `${locale}: «${label}»`);
    const classes = attr(first, "class")?.split(" ") ?? [];
    for (const cls of ["sr-only", "focus:not-sr-only", "focus:fixed", "focus:z-50", "focus:bg-background", "focus:text-foreground"]) {
      assert.ok(classes.includes(cls), `skip link class ${cls}`);
    }
  }
});

test("skip link target: SiteShell wraps the page in the focusable element the link names", () => {
  const wrapper = findElement(shellTree(readersWith(undefined)), "div");
  const props = wrapper?.props as { id?: string; tabIndex?: number; className?: string } | undefined;
  assert.equal(props?.id, MAIN_CONTENT_ID);
  assert.equal(props?.tabIndex, -1, "programmatically focusable, never a Tab stop of its own");
  assert.ok(props?.className?.split(" ").includes("flex-1"), "still the flex-1 page area");
});

// --- language switch (plan 36 WP2, audit I36 / I53) ----------------------------------------------------------------

test("language switch: the other locale is a real link with hreflang and lang, the current one plain text", () => {
  const el = render(createElement(LanguageSwitcher, {}));
  const [other] = tagsOf(el, "a");
  assert.equal(attr(other, "href"), "/en/about", "the same page under the other locale");
  assert.equal(attr(other, "hrefLang") ?? attr(other, "hreflang"), "en");
  assert.equal(attr(other, "lang"), "en");
  assert.match(el, /<span lang="el" aria-current="true" class="[^"]*">ΕΛ<\/span>/);
  assert.equal(tagsOf(el, "button").length, 0, "no buttons: a crawler and a visitor without JavaScript can follow it");
  assert.ok(el.includes('<span aria-hidden="true" class="text-muted-foreground/50">/</span>'), "the slash is not read out");

  const en = render(createElement(LanguageSwitcher, {}), "en");
  const [back] = tagsOf(en, "a");
  assert.equal(attr(back, "href"), "/el/about");
  assert.equal(attr(back, "lang"), "el");
});

test("language switch: 32 px targets in the header, 44 px in the sheet; the page passed in wins over the router's", () => {
  const desktop = tagsOf(render(createElement(LanguageSwitcher, {})), "a")[0];
  assert.ok(attr(desktop, "class")?.split(" ").includes("min-h-8"));
  const touch = tagsOf(render(createElement(LanguageSwitcher, { touch: true })), "a")[0];
  assert.ok(attr(touch, "class")?.split(" ").includes("min-h-11"));
  const preview = tagsOf(render(createElement(LanguageSwitcher, { pathname: "/contact" })), "a")[0];
  assert.equal(attr(preview, "href"), "/en/contact", "the live preview's page, not its frame URL");
  const source = read("src", "components", "layout", "language-switcher.tsx");
  assert.ok(source.includes("event.preventDefault();") && source.includes("onSwitch(candidate);"), "with onSwitch (the preview) the link does not navigate");
  for (const file of ["navbar.tsx", "mobile-nav.tsx"]) {
    assert.ok(read("src", "components", "layout", file).includes("pathname={pathname} onSwitch={onLocaleSwitch}"), `${file} hands the switch the page shown`);
  }
});

// --- text sizes (plan 36 WP2, audit I30) ---------------------------------------------------------------------------

/** Tailwind's named steps in rem; an arbitrary `text-[Nrem]` is read as N. Unprefixed classes only: the phone size. */
const NAMED_SIZES: Record<string, number> = { xs: 0.75, sm: 0.875, base: 1, lg: 1.125, xl: 1.25, "2xl": 1.5 };
const fontSizesRem = (html: string) =>
  [...html.matchAll(/\sclass="([^"]*)"/g)]
    .flatMap((m) => m[1].split(/\s+/))
    .map((cls) => /^text-(xs|sm|base|lg|xl|2xl)$/.exec(cls)?.[1] ?? /^text-\[([\d.]+)rem\]$/.exec(cls)?.[1])
    .filter((size): size is string => size !== undefined)
    .map((size) => NAMED_SIZES[size] ?? Number(size));
const META_MIN_REM = 13 / 16;

test("chrome text sizes: nothing in the header, the sheet or the footer is below 13 px, and the menu labels are 14 px", () => {
  // Every optional small line switched on, so the scan sees it: the legal line, the tagline under the wordmark.
  const readers = readersWith(undefined, (raw) => {
    (raw.identity as Record<string, unknown>).legal = { legalName: null, vatNumber: "123456789", doy: null, gemi: null, registeredAddress: null };
  });
  const tree = shellTree(readers);
  const shellProps = findElement(tree, Navbar)?.props as ComponentProps<typeof Navbar>;
  const navbarProps = { ...shellProps, mobileLayout: "start" as const, showBrandLine: true, brand: { ...shellProps.brand, brandLine: "Ουρολόγος" } };
  const header = render(createElement(Navbar, navbarProps));
  assert.ok(header.includes(">Ουρολόγος</span>"), "the tagline is drawn");
  const footer = render(createElement(Footer, findElement(tree, Footer)?.props as ComponentProps<typeof Footer>));
  const sheet = render(
    createElement(Sheet, { open: true }, createElement(MobileNavPanel, { items: navbarProps.mobileItems, pathname: "/about", brand: navbarProps.brand, logoUrl: null, cta: navbarProps.cta, phone: navbarProps.phone })),
  );
  assert.ok(footer.includes("123456789"), "the legal line is drawn");
  for (const [name, html] of [["header", header], ["sheet", sheet], ["footer", footer]] as const) {
    const sizes = fontSizesRem(html);
    assert.ok(sizes.length > 0, `${name}: the scan found sizes`);
    assert.deepEqual(sizes.filter((rem) => rem < META_MIN_REM), [], `${name}: a size below 13 px`);
  }
  const navLabels = [...header.matchAll(/<(?:a|button)\b[^>]*class="([^"]*\bcase-(?:menu|buttons)\b[^"]*)"/g)].map((m) => m[1]);
  assert.ok(navLabels.length >= 3, "the scan found the menu labels");
  for (const classes of navLabels) assert.ok(fontSizesRem(` class="${classes}"`).every((rem) => rem >= 0.875), classes);
});

// --- footer identity (plan 36 WP2, audit I6) -----------------------------------------------------------------------

const footerOf = (readers: ReturnType<typeof readersWith>, locale: "el" | "en" = "el") =>
  render(createElement(Footer, findElement(shellTree(readers, locale), Footer)?.props as ComponentProps<typeof Footer>), locale);
const practiceOf = (raw: Raw) => raw.practice as Record<string, unknown>;

test("footer email: a mailto row under the phone when contact.email is set, nothing when it is empty", () => {
  const html = footerOf(readersWith(undefined));
  const [mail] = tagsOf(html, "a").filter((tag) => attr(tag, "href")?.startsWith("mailto:"));
  assert.equal(attr(mail, "href"), "mailto:info@example-clinic.gr");
  assert.ok(html.includes(">info@example-clinic.gr</span>"));
  assert.ok(html.indexOf('href="tel:') < html.indexOf('href="mailto:'), "under the phone");
  for (const email of [null, "", "  "]) {
    const none = footerOf(readersWith(undefined, (raw) => (raw.contact.email = email)));
    assert.ok(!none.includes("mailto:"), `email ${JSON.stringify(email)}: no row`);
  }
  const noPhone = footerOf(readersWith(undefined, (raw) => (raw.contact.phone = "")));
  assert.ok(!noPhone.includes('href="tel:'), "an empty phone draws no dead tel: row either");
});

test("footer registry line: «Αρ. Μητρώου <number> · <association>», whichever parts exist, in the visitor's language", () => {
  const association = { el: "Ιατρικός Σύλλογος Αθηνών", en: "Athens Medical Association" };
  const both = readersWith(undefined, (raw) => (practiceOf(raw).association = association));
  const line = (html: string) => html.match(/<p data-footer-registry="">([^<]*)<\/p>/)?.[1] ?? null;
  assert.equal(line(footerOf(both)), "Αρ. Μητρώου ΠΙΣ-12345 · Ιατρικός Σύλλογος Αθηνών");
  assert.equal(line(footerOf(both, "en")), "Medical association reg. no. ΠΙΣ-12345 · Athens Medical Association");
  assert.equal(line(footerOf(readersWith(undefined))), "Αρ. Μητρώου ΠΙΣ-12345", "the example has a number and no association yet");
  const associationOnly = readersWith(undefined, (raw) => {
    practiceOf(raw).registrationNo = null;
    practiceOf(raw).association = association;
  });
  assert.equal(line(footerOf(associationOnly)), "Ιατρικός Σύλλογος Αθηνών");
  const neither = footerOf(
    readersWith(undefined, (raw) => {
      practiceOf(raw).registrationNo = "  ";
      // The example shows «Τελευταία ενημέρωση» in the same strip (plan 42): off here, to see the strip go.
      (raw.site as unknown as { footer: Record<string, unknown> }).footer.showUpdated = false;
      // The office address is emptied too, to be thorough: the strip must go whatever the contact holds.
      Object.assign(raw.contact.address as Record<string, unknown>, { street: "", zip: "", area: "", city: "", full: "" });
    }),
  );
  assert.equal(line(neither), null, "no number and no association: no line, and no empty strip");
  assert.ok(!neither.includes("space-y-1 px-4 py-4"), "the strip itself is gone when the legal line is empty too");
});

test("footer registry line: opt-in — off (the default) draws no line even with a number and an association", () => {
  const off = readersWith(undefined, (raw) => {
    practiceOf(raw).association = { el: "Ιατρικός Σύλλογος Αθηνών", en: "Athens Medical Association" };
    (raw.site as unknown as { footer: Record<string, unknown> }).footer.showRegistry = false;
  });
  assert.ok(!footerOf(off).includes("data-footer-registry"));
  const absent = readersWith(undefined, (raw) => {
    delete (raw.site as unknown as { footer: Record<string, unknown> }).footer.showRegistry;
  });
  assert.ok(!footerOf(absent).includes("data-footer-registry"), "a document that never set it gets no line");
});

test("hours shown once: the footer's hours column hides on a page whose contact section lists the hours", () => {
  // The rule is CSS (`body:has([data-page-hours])`), so the test pins its three parts: the marker, the column, the grid.
  // UXF2-B6-D review (R7): the marker counts only outside a <dialog> (a pop-up's contact section is not on the page until opened).
  for (const rule of [FOOTER_HOURS_COLUMN, FOOTER_GRID_WITHOUT_HOURS.threeColumns, FOOTER_GRID_WITHOUT_HOURS.fourColumns]) {
    assert.ok(rule.includes(`body:has([${PAGE_HOURS_ATTRIBUTE}]:not(dialog_*))_&`), rule);
  }
  const readers = readersWith(undefined);
  // React escapes the `&` of the selector in an attribute; the browser reads it back as `&`.
  const footer = footerOf(readers).replaceAll("&amp;", "&");
  const column = tagsOf(footer, "div").find((tag) => tag.includes("data-footer-hours"));
  assert.equal(attr(column ?? "", "class"), `${FOOTER_HOURS_COLUMN} min-w-0`, "the footer's hours column carries the rule");
  const grid = tagsOf(footer, "div").find((tag) => attr(tag, "class")?.includes("md:grid-cols-3"));
  assert.ok(attr(grid ?? "", "class")?.includes(FOOTER_GRID_WITHOUT_HOURS.threeColumns), "the grid drops a column too");

  const contact = readers.getContactFacts();
  const withHours = render(createElement(ContactDetails, { hoursTitle: "Ώρες", contact }));
  assert.ok(withHours.includes(`${PAGE_HOURS_ATTRIBUTE}=""`), "the contact section's hours card carries the marker");
  const noHours = render(createElement(ContactDetails, { hoursTitle: "Ώρες", contact: { ...contact, hours: [] } }));
  assert.ok(!noHours.includes(PAGE_HOURS_ATTRIBUTE), "no hours card, no marker: the footer keeps its hours");
});

test("UXF2-B6-D (B6-15): the contact cards' headings are 14 px with a 0.12em tracking, not 12 px at 0.25em", () => {
  const readers = readersWith(undefined);
  const contact = readers.getContactFacts();
  const html = render(createElement(ContactDetails, { addressTitle: "Διεύθυνση", phoneTitle: "Τηλέφωνο", hoursTitle: "Ώρες", contact }));
  const headings = tagsOf(html, "h3");
  assert.equal(headings.length, 3, "address, phone and hours");
  for (const heading of headings) {
    const classes = (attr(heading, "class") ?? "").split(" ");
    assert.ok(classes.includes("text-sm") && !classes.includes("text-xs"), heading);
    assert.ok(classes.includes("tracking-[0.12em]") && !classes.includes("tracking-[0.25em]"), heading);
  }
});

test("UXF2-B6-D (B6-16): an address and a phone the contact cards print are left out of the footer once; the e-mail and the social links stay", () => {
  const readers = readersWith(undefined);
  // The cards carry the markers, the footer's rows carry the rules that read them (as the hours column does).
  const contact = readers.getContactFacts();
  const cards = render(createElement(ContactDetails, { addressTitle: "Διεύθυνση", phoneTitle: "Τηλέφωνο", hoursTitle: "Ώρες", contact }));
  assert.ok(cards.includes(`${PAGE_ADDRESS_ATTRIBUTE}=""`) && cards.includes(`${PAGE_PHONE_ATTRIBUTE}=""`), "both cards carry their marker");
  const noPhone = render(createElement(ContactDetails, { addressTitle: "Διεύθυνση", phoneTitle: "Τηλέφωνο", contact: { ...contact, phone: "" } }));
  assert.ok(!noPhone.includes(PAGE_PHONE_ATTRIBUTE), "no phone card, no marker: the footer keeps the number");
  for (const rule of [FOOTER_ADDRESS_ROW, FOOTER_PHONE_ROW]) assert.ok(rule.startsWith("[body:has([data-page-") && rule.endsWith("]:not(dialog_*))_&]:hidden"), rule);

  const footer = footerOf(readers).replaceAll("&amp;", "&");
  const rows = tagsOf(footer, "li");
  const phone = footer.indexOf('href="tel:');
  const email = footer.indexOf('href="mailto:');
  assert.ok(phone > 0 && email > 0, "the footer has a phone row and an e-mail row");
  const rowBefore = (position: number) => rows.filter((tag) => footer.indexOf(tag) < position).at(-1) ?? "";
  assert.equal(attr(rowBefore(phone), "class"), FOOTER_PHONE_ROW, "the phone row carries its rule");
  assert.equal(attr(rowBefore(email), "class"), null, "the e-mail row is never hidden");
  const addressRow = rows.find((tag) => (attr(tag, "class") ?? "").includes(FOOTER_ADDRESS_ROW));
  assert.ok(addressRow?.includes("flex min-w-0 items-start gap-2"), "the address row keeps its own classes and adds the rule");
  const contactColumnOf = (html: string) => {
    const title = html.indexOf(`>${el.footer.contactTitle}<`);
    return tagsOf(html, "div").filter((tag) => html.indexOf(tag) < title).at(-1) ?? "";
  };
  assert.equal(attr(contactColumnOf(footer), "class"), "min-w-0", "with an e-mail and social links the column itself never hides (it only carries min-w-0)");
});

test("UXF2-B6-D review (R6): a footer contact column with no e-mail and no social links hides whole with its rows, never a title over an empty list", () => {
  const bare = readersWith(undefined, (raw) => {
    const contact = raw.contact as unknown as Record<string, unknown>;
    contact.email = null;
    contact.socials = {};
    contact.mobile = null;
    (raw as unknown as { presence: Record<string, unknown> }).presence.doctoranytime = null;
  });
  assert.equal(bare.getContact().email ?? null, null, "the fixture has no e-mail");
  const footer = footerOf(bare).replaceAll("&amp;", "&");
  assert.ok(!footer.includes("data-socials"), "the fixture has no social row");
  const title = footer.indexOf(`>${el.footer.contactTitle}<`);
  const column = tagsOf(footer, "div").filter((tag) => footer.indexOf(tag) < title).at(-1) ?? "";
  assert.equal(attr(column, "class"), `${footerContactColumnRule(true, true)} min-w-0`);
  assert.equal(footerContactColumnRule(true, true), "[body:has([data-page-phone]:not(dialog_*)):has([data-page-address]:not(dialog_*))_&]:hidden");
  assert.equal(footerContactColumnRule(true, false), FOOTER_PHONE_ROW);
  assert.equal(footerContactColumnRule(false, true), FOOTER_ADDRESS_ROW);
  assert.equal(footerContactColumnRule(false, false), "");
});

test("UXF2-B6-D (B6-16): a page with a map drawn leaves the «Google Maps» chip out of its profile links; a page without one keeps it", () => {
  const readers = readersWith(undefined);
  const draw = (types: readonly string[]) => {
    const page = readers.getPage("contact", "el");
    assert.ok(page);
    const sections = page.sections.filter((section) => types.includes(section.type));
    return render(createElement(SectionRenderer, { sections, locale: "el", readers }));
  };
  const withMap = draw(["map-embed", "presence-links"]);
  assert.ok(!withMap.includes(">Google Maps<"), "the map is on the page: its own chip is not");
  assert.ok(withMap.includes("Κριτικές Google"), "the other profile links stay");
  const withoutMap = draw(["presence-links"]);
  assert.ok(withoutMap.includes("Google Maps"), "no map on the page: the chip is the way to it");
  const contactPageWith = (mapSection: { type: string; props: Record<string, unknown> }) => {
    const pageReaders = readersWith(undefined, (raw) => {
      const contact = (raw as unknown as { pages: { slug: string; sections: { type: string; props: Record<string, unknown> }[] }[] }).pages.find((page) => page.slug === "contact");
      contact?.sections.splice(0, contact.sections.length, mapSection, { type: "presence-links", props: {} });
    });
    const sections = pageReaders.getPage("contact", "el")?.sections ?? [];
    return render(createElement(SectionRenderer, { sections, locale: "el", readers: pageReaders }));
  };
  const splitOnDemand = contactPageWith({ type: "contact-details", props: { layout: "split-with-map", requireConsent: false } });
  assert.ok(splitOnDemand.includes("<iframe") && !splitOnDemand.includes(">Google Maps<"), "a split contact section that loads its map draws it too");
  // UXF2-B6-D review (R2): a map behind its click-to-load card has no «Άνοιγμα στους Χάρτες Google» link, so the chip stays.
  const splitCard = contactPageWith({ type: "contact-details", props: { layout: "split-with-map" } });
  assert.ok(splitCard.includes(el.consent.mapButton) && !splitCard.includes(el.consent.mapOpen), "the split map waits for a click by default, without an open link");
  assert.ok(splitCard.includes(">Google Maps<"), "beside a map that waits for a click the chip stays");
  const embedCard = contactPageWith({ type: "map-embed", props: { requireConsent: true } });
  assert.ok(embedCard.includes(el.consent.mapButton) && embedCard.includes(">Google Maps<"), "a map-embed behind its card keeps the chip too");
});

test("footer registry strip: drawn in the plain muted colour, never a tint the palette does not have", () => {
  const strip = footerOf(readersWith(undefined)).match(/<div class="([^"]*space-y-1 px-4 py-4[^"]*)"/)?.[1] ?? "";
  assert.ok(/(^|\s)text-muted-foreground(\s|$)/.test(strip), strip);
  assert.ok(!strip.includes("text-muted-foreground/"), strip);
});

test("footer registry line: none is drawn when SiteShell hands the footer no registry", () => {
  const html = render(createElement(Footer, { ...(findElement(shellTree(readersWith(undefined)), Footer)?.props as ComponentProps<typeof Footer>), registry: null }));
  assert.ok(!html.includes("data-footer-registry"));
});

test("theme CSS: the built site hoists it (href + precedence); the live preview keeps a plain <style> React updates", () => {
  const readers = readersWith(undefined);
  assert.ok(readers.getThemeStyleSheet(), "the doctor example sets a theme");
  const props = (tree: ReactNode) => (findElement(tree, "style")?.props ?? {}) as { href?: string; precedence?: string };
  const built = props(SiteShell({ readers, locale: "el", analytics: false, children: null }));
  assert.equal(built.href, "theme-tokens");
  assert.equal(built.precedence, "high");
  const live = props(SiteShell({ readers, locale: "el", analytics: false, liveTheme: true, children: null }));
  assert.equal(live.href, undefined, "a hoisted style is never re-rendered, so the editor's theme edits would not show");
  assert.equal(live.precedence, undefined);
});

// --- public chrome (UXF-36) ------------------------------------------------------------------------------------------

test("announcement bar (R-091): in the static HTML, a 44 px named close button; a start date keeps it out until the visitor's clock decides", () => {
  const html = render(createElement(AnnouncementBar, announcementProps));
  assert.ok(html.includes(announcementProps.message), "the bar is in the server HTML, not inserted after hydration");
  const [close] = tagsOf(html, "button");
  assert.equal(attr(close, "aria-label"), "Κλείσιμο ανακοίνωσης");
  assert.ok(attr(close, "class")?.split(" ").includes("size-11"), "a 44 px hit area");
  assert.ok(attr(close, "class")?.includes("-my-3.5") && attr(close, "class")?.includes("-mx-[15px]"),"the bar does not grow: negative margins take the extra area back");
  const english = render(createElement(AnnouncementBar, announcementProps), "en");
  assert.equal(attr(tagsOf(english, "button")[0], "aria-label"), "Close announcement");
  assert.equal(render(createElement(AnnouncementBar, { ...announcementProps, showFrom: "2000-01-01" })), "", "a start date is only decided in the browser");
});

test("cookie banner (R-092): a named region, Accept and Decline the same weight, optional cookies said", () => {
  const source = read("src", "components", "shared", "cookie-consent-banner.tsx");
  assert.ok(source.includes('role="region"') && source.includes('aria-label={t("label")}'), "the banner has a role and a name");
  assert.ok(source.includes('smallPillButton("default")') && !source.includes('smallPillButton("outline")'), "Accept and Decline are the same variant");
  assert.equal(el.cookieBanner.label, "Cookies");
  assert.equal(en.cookieBanner.label, "Cookies");
  assert.ok(el.cookieBanner.message.includes("Τα προαιρετικά cookies ενεργοποιούνται μόνο αν τα αποδεχθείτε."));
  assert.ok(en.cookieBanner.message.includes("Optional cookies are switched on only if you accept them."));
});

test("engine words (R-155, UXF3-C5-G): «Learn more» is said the same way everywhere; the mobile bar says «Ραντεβού», in English «Book»", () => {
  assert.equal(el.mobileBar.book, "Ραντεβού");
  assert.equal(en.mobileBar.book, "Book");
  assert.equal(el.services.fullPage, el.common.learnMore);
  assert.equal(en.services.fullPage, en.common.learnMore);
  assert.equal(en.services.fullPageLabel, `${en.common.learnMore}: {name}`);
  assert.equal(el.services.fullPageLabel, `${el.common.learnMore}: {name}`);
});

test("language switch (R-158, R-157): named by language, keeps the #hash, 44 px hit area in the header", () => {
  // UXF2-B6-C (B6-24): the name is now the link text (visible label + hidden language name), not an aria-label.
  const [other] = tagsOf(render(createElement(LanguageSwitcher, {})), "a");
  assert.ok(render(createElement(LanguageSwitcher, {})).includes("English</span></a>"));
  assert.equal(attr(other, "lang"), "en");
  const [back] = tagsOf(render(createElement(LanguageSwitcher, {}), "en"), "a");
  assert.ok(render(createElement(LanguageSwitcher, {}), "en").includes("Ελληνικά</span></a>"));
  assert.equal(attr(back, "lang"), "el");
  assert.ok(attr(other, "class")?.split(" ").includes("after:-inset-1.5"), "32 + 2 x 6 = 44 px");
  assert.equal(hrefWithHash("/en/about", "#hours"), "/en/about#hours");
  assert.equal(hrefWithHash("/en/about", ""), "/en/about");
  assert.equal(hrefWithHash("/en/about#old", "#hours"), "/en/about#hours", "never two hashes");
});

test("announcement bar (UXF-36 review M2): a bar with an end date is client-only too, since nothing rebuilds the site after it", () => {
  // A `showUntil` still ahead at build time would stay in every page's HTML after that date (stale text for no-JS visitors and crawlers).
  assert.equal(render(createElement(AnnouncementBar, { ...announcementProps, showUntil: "2999-01-01" })), "", "an end date is only decided in the browser");
  assert.equal(render(createElement(AnnouncementBar, { ...announcementProps, showFrom: "2000-01-01", showUntil: "2999-01-01" })), "");
  assert.ok(render(createElement(AnnouncementBar, announcementProps)).includes(announcementProps.message), "no dates: still in the static HTML");
});

test("language switch (UXF-36 review L3): the hit-area overlay is on the link only, not on the current language's text", () => {
  const html = render(createElement(LanguageSwitcher, {}));
  const [current] = tagsOf(html, "span").filter((tag) => attr(tag, "aria-current") === "true");
  const [other] = tagsOf(html, "a");
  assert.ok(!attr(current, "class")?.includes("after:"), "the current language has no overlay");
  assert.ok(attr(other, "class")?.includes("after:-inset-1.5"), "the link has it");
});

test("contents links (UXF-36 review Med1): 24 px rows 4 px apart, as before: no growth, so no overlapping hit areas", () => {
  const source = read("src", "components", "services", "service-detail.tsx");
  assert.ok(source.includes('className="inline-flex min-h-6 items-center transition-colors hover:text-gold"'));
  assert.ok(!source.includes("-my-2.5"), "no negative margins that make neighbouring links overlap");
});

test("button focus (R-173): a solid gold outline, not the 35 % halo", () => {
  const classes = BUTTON_BASE.split(" ");
  for (const wanted of ["focus-visible:outline-2", "focus-visible:outline-offset-2", "focus-visible:outline-gold"]) {
    assert.ok(classes.includes(wanted), wanted);
  }
  assert.ok(!classes.includes("outline-none") && !classes.includes("focus-visible:ring-3") && !classes.includes("focus-visible:ring-ring/50"));
});

// --- UXF2-B6-C: public chrome (banner order, footer language link, label in name, bar text) --------------------------

/** Every element of an element tree in document order (function components are NOT called). */
const inDocumentOrder = (node: ReactNode, found: ReactElement<{ children?: ReactNode; id?: string }>[] = []) => {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode; id?: string }>;
    if (!element.props || typeof element.props !== "object") continue;
    found.push(element);
    inDocumentOrder(element.props.children, found);
  }
  return found;
};

test("UXF2-B6-C (B6-07): the cookie banner comes right after the header, before the page, so it follows the skip link in the tab order", () => {
  const readers = readersWith(undefined, (raw) => {
    (raw as Record<string, unknown>).integrations = { analytics: { enabled: true, beaconToken: "token" } };
  });
  const elements = inDocumentOrder(SiteShell({ readers, locale: "el", analytics: true, children: null }));
  const bannerIndex = elements.findIndex((element) => element.type === CookieConsentBanner);
  const mainIndex = elements.findIndex((element) => element.props.id === MAIN_CONTENT_ID);
  assert.ok(bannerIndex >= 0, "the banner is mounted while analytics is live");
  assert.ok(mainIndex >= 0, "the page wrapper is there");
  assert.ok(bannerIndex < mainIndex, "the banner precedes the page in document order");
  assert.ok(elements.findIndex((element) => element.type === Navbar) < bannerIndex, "and follows the header");
});

test("UXF2-B6-C (B6-08): the footer offers the same page in the other language at every width, also without JavaScript", () => {
  for (const [locale, other, name] of [["el", "en", "English"], ["en", "el", "Ελληνικά"]] as const) {
    const footer = findElement(shellTree(readersWith(undefined), locale), Footer);
    const html = render(createElement(Footer, footer?.props as ComponentProps<typeof Footer>), locale);
    const links = tagsOf(html, "a").filter((tag) => attr(tag, "hrefLang") === other);
    // One plain link, which works without JavaScript too; a second copy in the <noscript> row would show it twice there.
    assert.equal(links.length, 1, `${locale}: one link, after the legal links`);
    const [link] = links;
    assert.equal(attr(link, "href"), `/${other}/about`, "the same page");
    assert.equal(attr(link, "lang"), other);
    assert.ok(!(attr(link, "class") ?? "").split(" ").some((word) => word.startsWith("hidden") || word.includes(":hidden")), "no hide class");
    assert.equal([...html.matchAll(new RegExp(`>${name}</a>`, "g"))].length, 1, "named in its own language");
    assert.ok(!(html.match(/<noscript>[\s\S]*?<\/noscript>/)?.[0] ?? "").includes("hrefLang"), "no second copy without JavaScript");
  }
});

test("UXF2-B6-C (B6-08): a site in one language gets no language link in the footer", () => {
  const footer = findElement(shellTree(readersWith(undefined)), Footer);
  const props = { ...(footer?.props as ComponentProps<typeof Footer>), locales: ["el"] } as ComponentProps<typeof Footer>;
  assert.ok(!render(createElement(Footer, props)).includes('hrefLang="en"'));
});

test("UXF2-B6-C (B6-24): the switch link's name starts with its visible text (WCAG 2.5.3)", () => {
  const html = render(createElement(LanguageSwitcher, {}));
  const [other] = tagsOf(html, "a");
  assert.equal(attr(other, "aria-label"), null, "no aria-label that hides the visible EN");
  assert.ok(html.includes('>EN<span class="sr-only"> English</span></a>'), "visible EN, then the language name for a screen reader");
  assert.ok(render(createElement(LanguageSwitcher, {}), "en").includes('>ΕΛ<span class="sr-only"> Ελληνικά</span></a>'));
});

test("UXF2-B6-C (B6-14): the tab labels and the quick-action labels are at least 11 px / 12 px", () => {
  const tabBar = read("src", "components", "layout", "mobile-tab-bar.tsx");
  assert.ok(tabBar.includes("text-[clamp(0.6875rem,0.5rem+1.1vw,0.75rem)]"), "tab label 11 to 12 px");
  assert.ok(!tabBar.includes("text-[clamp(0.625rem"), "no 10 px tab label");
  const actionBar = read("src", "components", "layout", "mobile-action-bar.tsx");
  assert.ok(actionBar.includes("px-1 text-xs font-medium"), "quick-action buttons are 12 px (one centred line under the icon, Owner 2026-12-01)");
});

test("AUD-02-a-003: a footer with no phone, e-mail, address or social link has no «Επικοινωνία» title", () => {
  const bare = readersWith(undefined, (raw) => {
    const contact = raw.contact as unknown as Record<string, unknown>;
    contact.phone = "";
    contact.email = null;
    contact.socials = {};
    contact.mobile = null;
    contact.address = { ...(contact.address as Record<string, unknown>), street: "", zip: "", area: "" };
    (raw as unknown as { presence: Record<string, unknown> }).presence.doctoranytime = null;
  });
  // The footer's own page link to «Επικοινωνία» is not the column title: only text outside links counts.
  const hasTitle = (html: string) => html.replace(/<a\b[^>]*>.*?<\/a>/g, "").includes(`>${el.footer.contactTitle}<`);
  assert.ok(!hasTitle(footerOf(bare)));
  assert.ok(hasTitle(footerOf(readersWith(undefined))), "the example keeps its title");
});

test("AUD-02-a-003: the copyright line drops the name's slot when the name is empty", () => {
  // The server render shows the build's year, whatever today's year is.
  const line = (name: string, locale: "el" | "en" = "el") => textOf(render(createElement(Copyright, { name, buildYear: 2026 }), locale));
  assert.equal(line("Όνομα"), "© 2026 Όνομα. Με επιφύλαξη παντός δικαιώματος.");
  assert.equal(line(""), "© 2026. Με επιφύλαξη παντός δικαιώματος.");
  assert.equal(line("  ", "en"), "© 2026. All rights reserved.");
});
