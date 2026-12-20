"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { DesktopNav } from "@/components/layout/desktop-nav";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { loadMobileNav, type MobileNavModule, prefetchMobileNav } from "@/components/layout/mobile-nav-load";
import {
  FLOATING_ANNOUNCEMENT_CLASS,
  FLOATING_HEADER_CLASS,
  FLOATING_SKIP_LINK_CLASS,
  floatingCardClass,
  menuButton,
} from "@/components/layout/navbar-classes";
import {
  ctaLink,
  NavbarActions,
  NavbarBrand,
  NavbarCallLink,
  NavbarCenteredBrand,
  NavbarLanguageSlot,
  NavbarRow,
} from "@/components/layout/navbar-parts";
import { usePathname } from "@/i18n/navigation";
import type { AnnouncementTone } from "@/lib/announcement";
import type { Brand } from "@/lib/brand";
import type { BrandIconMode } from "@/lib/brand-colors";
import { cx } from "@/lib/class-names";
import {
  DRAWN_MIN_WIDTH_PX,
  fitKey,
  nameAlwaysHidden,
  nameHiddenAfterOpen,
  type NameBesideLogo,
  nextFitStep,
  NOTHING_NEEDED,
  type NeededWidths,
  rowOverflowPx,
  XL_QUERY,
} from "@/lib/header-fit";
import { HEADER_FITTED_ATTRIBUTE, HEADER_FIT_STYLE_ID } from "@/lib/header-fit-script";
import { HEADER_OVER_HERO_ATTRIBUTE, HEADER_SCROLLED_ATTRIBUTE, overHeroReach } from "@/lib/header-over-hero";
import type { MessengerLink } from "@/lib/messengers";
import { BAR_ROW_HEIGHT, centeredLogoUrl, DEFAULT_MOBILE_MENU, type MobileLayout, type MobileMenuStyle } from "@/lib/mobile-layout";
import type { HeaderCta, NavItem } from "@/lib/nav";
import { phoneHref } from "@/lib/shop-pure";
import { CONTACT_SKIP_ID, MAIN_CONTENT_ID } from "@/lib/site-chrome";
import { SITE_HEADER_HEIGHT_VARIABLE } from "@/lib/site-header-height";
import { FLOATING_HEADER_ATTRIBUTE } from "@/lib/theme-shape";
import type { Locale } from "@/lib/types";

/**
 * The scrolling bar and the top bar (`site.header.mobileMenu`: "bar", "top"), each in its own chunk (plan 42 audit item 7).
 * A site draws at most one of them and the default side panel neither, so the code of both stayed out of the page it
 * was not for. Still server-rendered, exactly as before: only a page whose site chose one fetches its code.
 */
const MobileMenuBar = dynamic(() => import("@/components/layout/mobile-menu-bar").then((module) => module.MobileMenuBar));
const MobileTopNav = dynamic(() => import("@/components/layout/mobile-top-nav").then((module) => module.MobileTopNav));

/** The mobile menu (dialog and content), once its file has been fetched (`loadMobileNav`). */
type MobileMenuComponent = MobileNavModule["MobileMenu"];

/** The widths where the header row's classes change (Tailwind's sm, md, lg and xl): what a row shape needs differs across them. */
const BREAKPOINT_MEDIA = ["(min-width: 640px)", "(min-width: 768px)", "(min-width: 1024px)", XL_QUERY];

/** An element the row draws: not `display: none` (the closed menu) and not the 1 px screen-reader text. */
function isDrawn(element: Element): boolean {
  return element.getBoundingClientRect().width > DRAWN_MIN_WIDTH_PX;
}

/** How far the brand link's content runs out of its own box, in px: a name drawn wider than the link. */
function brandSlack(row: HTMLElement): number {
  const brand = row.querySelector("a[href]");
  if (!brand) return 0;
  return Math.max(0, brand.scrollWidth - brand.clientWidth);
}

/** The widest overlap of a drawn row item with the next drawn one, in px (0 when none touches the next). */
function widestOverlap(row: HTMLElement): number {
  const boxes = [...row.children].filter(isDrawn).map((child) => child.getBoundingClientRect());
  let widest = 0;
  for (let index = 1; index < boxes.length; index += 1) widest = Math.max(widest, boxes[index - 1].right - boxes[index].left);
  return widest;
}

/**
 * How many px the header row needs beyond what it has (0 when it fits; `rowOverflowPx`). The brand link never shrinks and
 * no label wraps, so a row that is too full runs out at its last item, runs the brand's content out of its box, or draws
 * two items over each other.
 */
function rowOverflow(row: HTMLElement): number {
  const last = row.lastElementChild;
  if (!last) return 0;
  const paddingRight = parseFloat(getComputedStyle(row).paddingRight) || 0;
  return rowOverflowPx({
    lastRight: last.getBoundingClientRect().right,
    contentRight: row.getBoundingClientRect().right - paddingRight,
    brandSlack: brandSlack(row),
    overlap: widestOverlap(row),
  });
}

/**
 * The top bar's page rows (`mobileMenu: "top"`) fold away once the visitor has scrolled this far down, and always
 * show above it: near the top of the page the whole header is there.
 */
const TOP_ROWS_ALWAYS_SHOWN_PX = 80;
/** How far the page must move in one direction before the rows fold or return: a finger's jitter changes nothing. */
const SCROLL_DIRECTION_PX = 8;

/**
 * The top bar's rows on scroll (live test 2026-10-08: the header was 155 px tall at 390 px, about 200 at 320):
 * scrolling down leaves only the first row (name, call, button), scrolling up or reaching the top brings the
 * pages back. `everHidden` lets the rows fade back in only after they have once been folded away.
 */
function useTopRowsOnScroll(active: boolean) {
  const [hidden, setHidden] = useState(false);
  const [everHidden, setEverHidden] = useState(false);
  useEffect(() => {
    if (!active) return;
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y <= TOP_ROWS_ALWAYS_SHOWN_PX) {
        setHidden(false);
      } else if (y > lastY + SCROLL_DIRECTION_PX) {
        setHidden(true);
        setEverHidden(true);
      } else if (y < lastY - SCROLL_DIRECTION_PX) {
        setHidden(false);
      } else {
        return; // a small move: keep measuring from the same point, so small moves add up
      }
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [active]);
  // Keyboard focus in the header brings the rows back, so every page stays reachable with Tab.
  const show = () => setHidden(false);
  return { hidden: active && hidden, everHidden: active && everHidden, show };
}

/**
 * Keeps `SITE_HEADER_HEIGHT_VARIABLE` (`--site-header-height`; `globals.css` reads it for `html`'s `scroll-padding-top`, the section
 * focus for its view range) on `<html>` equal to the fixed header's height (announcement, top bar and bar included,
 * and as they fold or wrap), so the browser scrolls a focused element below the header, never under it
 * (WCAG 2.4.11, audit SITE-001). Set after mount only: the server HTML is unchanged and CSS falls back to the row.
 */
function useHeaderHeightVariable(headerRef: { current: HTMLElement | null }) {
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const write = () => root.style.setProperty(SITE_HEADER_HEIGHT_VARIABLE, `${header.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty(SITE_HEADER_HEIGHT_VARIABLE);
    };
  }, [headerRef]);
}

/** Off screen until it takes keyboard focus, then a pill in the top-left corner (existing colour tokens only). */
const SKIP_LINK_CLASS =
  "sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg";

interface NavbarProps {
  /** Resolved by the caller (`SiteShell`) from a `Readers` instance: this is
   *  a client component, so it must not import content.json itself. */
  brand: Brand;
  /** `identity.logo` as a URL, or `null` for a wordmark-only header. Set, the
   *  image sits beside the wordmark. */
  logoUrl: string | null;
  /** The logo's intrinsic size (an SVG's from its `viewBox`, `mediaDimensions()`): the `<img>` gets it as `width` and
   *  `height`, so the browser reserves its box before the file loads and the header does not jump (plan 39 A16).
   *  Absent when no build recorded it. */
  logoSize?: { width: number; height: number } | null;
  /** `site.header.showBrandLine` — whether the tagline prints under the
   *  wordmark (a client whose header has none sets it false). */
  showBrandLine: boolean;
  /** `site.header.mobileLayout`; default "start" = today's header (p33-11).
   *  "centered" only takes effect when `logoUrl` is set. */
  mobileLayout?: MobileLayout;
  /** `site.header.mobileMenu` (plan 42); default "drawer" = the hamburger and side panel, byte for byte. "bar" adds
   *  the scrolling row of pages under the header; "bar" and "tabs" (the tab bar `SiteShell` draws) draw no hamburger
   *  below `lg`. */
  mobileMenu?: MobileMenuStyle;
  /** `site.header.nameBesideLogo`; default "auto" (also absent) = the name is drawn where the row has room, byte for byte.
   *  "never" with a logo: the name is screen-reader text at every width. */
  nameBesideLogo?: NameBesideLogo;
  /** Header items, links and groups, in order (`buildHeaderNav`; Home included
   *  only when `site.header.homeLink`), resolved by the caller from
   *  `pages[].nav` and already filtered to the pages the site serves — that
   *  needs the content document, which must not reach the browser. */
  items: readonly NavItem[];
  /** The mobile sheet's list — Home first (`mobileNavItems`); replaces
   *  `homeLabel` (p33-11). With no Home row in it (the document sets no Home
   *  label) the sheet shows the neutral "Home" message, so it always has a way
   *  back. */
  mobileItems: readonly NavItem[];
  /** `site.header.cta`, resolved for the locale; `null` renders no button. An
   *  `external` one opens in a new tab. */
  cta: HeaderCta | null;
  /** The raw `contact.phone`. The `tel:` href and the human-readable title
   *  are both derived here (`@/lib/shop-pure`) — the title used to be a
   *  hard-coded "+30 210 1234567", one client's number on every site. Empty = no
   *  call icon in the header and no call row in the sheet. */
  phone: string;
  /** Any other node for the sheet's footer slot (see `MobileNavProps.chat`); the WhatsApp / Viber circles come as data in `messengers`. */
  chat?: ReactNode;
  /** `getContactFacts().messengers` (p33-21) for the sheet's chat circles (p33-26): plain data, so it crosses the
   *  server-to-client boundary; undefined = no row. */
  messengers?: readonly MessengerLink[];
  /** `site.footer.brandIcons` for the sheet's chat circles (the footer's brand colours); unset = "off". */
  brandIcons?: BrandIconMode;
  announcement?: {
    message: string;
    link: string | null;
    showUntil: string | null;
    /** Passed through to `AnnouncementBar` (plan 34); omitted = "info". */
    tone?: AnnouncementTone;
    /** Passed through to `AnnouncementBar` (plan 34); omitted = shown already. */
    showFrom?: string | null;
  } | null;
  /**
   * The locale-stripped path being shown ("/" for home). Defaults to the
   * router's `usePathname()`; the live preview passes the edited page's path
   * because its own URL is always /admin/preview.
   */
  currentPath?: string;
  /** Passed through to `AnnouncementBar` — see its `forceVisible`. */
  forceAnnouncementVisible?: boolean;
  /** Passed through to both `LanguageSwitcher`s — see its `onSwitch`. */
  onLocaleSwitch?: (locale: Locale) => void;
  /** The languages the site is built in (`siteLocales()`); one language = no language switch. Default: every locale. */
  locales?: readonly Locale[];
  /** `theme.shape.menuBar` is "floating" (`isFloatingMenuBar`): the header is a rounded bar inset from the screen edges
   *  (`floatingCardClass`) and the phone menu sheet takes its corner. Unset = the full-width header, byte for byte. */
  floating?: boolean;
  /** `site.header.overHero` (RS-UI-HDR-OVER): the header is see-through over a full-width first screen until a scroll
   *  (`header-over-hero-css.ts`). Unset = today's header, byte for byte. Ignored with the floating bar. */
  overHero?: boolean;
  /** RS-UI-C12: the second skip link, «Μετάβαση στην επικοινωνία», on these pages (`contactSkipPaths`). Unset = none. */
  contactSkip?: { label: ReactNode; paths: readonly string[] };
}

export function Navbar({
  brand,
  logoUrl,
  logoSize,
  showBrandLine,
  mobileLayout = "start",
  mobileMenu = DEFAULT_MOBILE_MENU,
  nameBesideLogo,
  items,
  mobileItems,
  cta,
  phone,
  chat,
  messengers,
  brandIcons,
  announcement,
  currentPath,
  forceAnnouncementVisible,
  onLocaleSwitch,
  locales,
  floating = false,
  overHero = false,
  contactSkip,
}: NavbarProps) {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const tChrome = useTranslations("chrome");
  const routerPath = usePathname();
  const pathname = currentPath ?? routerPath;
  const skipLink = (target: string, label: ReactNode) => (
    <a key={target} href={`#${target}`} className={floating ? cx(SKIP_LINK_CLASS, FLOATING_SKIP_LINK_CLASS) : SKIP_LINK_CLASS}>
      {label}
    </a>
  );
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [MobileMenu, setMobileMenu] = useState<MobileMenuComponent | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  useHeaderHeightVariable(headerRef);
  // More menu items than the desktop row can hold (live test 2026-10-04: five top-level pages pushed «ΡΑΝΤΕΒΟΥ» off
  // the screen at 1024–1440 px): the row collapses to the hamburger at every width, and opens again once it is as
  // wide as it needed. Measured after mount, so the server HTML is the full row.
  const [navCollapsed, setNavCollapsed] = useState(false);
  // The name is left out (the logo stays, the name stays as screen-reader text) before the menu is given up: the row
  // is first tried with the logo alone (`header-fit.ts`). Each part opens again once the row is as wide as the shape it
  // opens into needed (`needed`), also the name beside the hamburger.
  const [nameHidden, setNameHidden] = useState(false);
  const needed = useRef<NeededWidths>({ ...NOTHING_NEEDED });
  const [breakpointCrossings, setBreakpointCrossings] = useState(0);
  // The centred mobile header needs a mark to centre: `centeredLogo` is null for layout "start"
  // and for "centered" without a logo — both render the classic header, byte for byte.
  const centeredLogo = centeredLogoUrl(mobileLayout, logoUrl);
  const centered = centeredLogo !== null;
  const hasLogo = logoUrl !== null;
  // The site chose never to draw the name beside the logo: it is screen-reader text from the server HTML on, so there
  // is nothing to fit and nothing to leave out later.
  const nameNever = nameAlwaysHidden(nameBesideLogo, hasLogo);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // A text of the items and the name, not the arrays: the preview hands over a new array with every message. The header's
  // shape is part of it: the preview switches it in place, and what the other shape needed no longer applies.
  const itemsSignature = JSON.stringify([items, brand.wordmark, centered, nameNever]);
  const measuredSignature = useRef(itemsSignature);

  // A layout effect: the row is measured and settled before the browser paints, so no in-between shape is ever shown.
  // The server HTML is the full row, and the script after it may have left the name out already (`header-fit-script.ts`);
  // its style goes first, so the check below measures the row as React draws it and decides in this same pre-paint pass.
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    document.getElementById(HEADER_FIT_STYLE_ID)?.remove();
    // Set on the DOM only (never rendered): the script's late re-measure, after the fonts arrive, stands down from here on.
    row.setAttribute(HEADER_FITTED_ATTRIBUTE, "");
    // The menu's words or links, or the name, changed (a page renamed, added or hidden): what the old row needed no
    // longer applies. With nothing needed, every part opens again and the row is measured anew (audit 38 PAGES-01).
    if (measuredSignature.current !== itemsSignature) {
      measuredSignature.current = itemsSignature;
      needed.current = { ...NOTHING_NEEDED };
    }
    const check = () => {
      const state = {
        overflow: rowOverflow(row),
        rowWidth: row.clientWidth,
        collapsed: navCollapsed,
        nameHidden,
        // The centred header draws its name from xl, the classic header at every width.
        nameDrawn: nameNever ? false : centered ? window.matchMedia(XL_QUERY).matches : true,
        hasLogo,
        needed: needed.current,
      };
      const step = nextFitStep(state);
      if (step === "hide-name" || step === "collapse") needed.current[fitKey(state)] = state.rowWidth + state.overflow;
      if (step === "hide-name") setNameHidden(true);
      if (step === "collapse") {
        // The name is tried beside the hamburger first; the next check leaves it out again if it does not fit there.
        setNavCollapsed(true);
        setNameHidden(false);
      }
      if (step === "show-name") setNameHidden(false);
      if (step === "open-menu") {
        setNavCollapsed(false);
        setNameHidden(nameHiddenAfterOpen(state));
      }
    };
    check();
    // The row and every item in it: a font that arrives after mount, or a name edited in the preview, changes what the
    // row needs without changing the row's own size.
    const observer = new ResizeObserver(check);
    observer.observe(row);
    for (const child of Array.from(row.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [navCollapsed, nameHidden, items, itemsSignature, breakpointCrossings, centered, hasLogo, nameNever]);

  // At each width where the row's own classes change (sm, md and lg: the call-to-action, the language switch and the
  // menu appear; xl: larger gaps, the centred header draws its name) what a shape needs changes too, so what was
  // recorded under the old classes no longer applies: crossing one opens everything again and the check above measures
  // anew. `breakpointCrossings` makes it measure even when the row was open already: the floating card is as wide at
  // 1279 px as at 1280 px, so the observer stays silent, and the name that appears at xl ran the menu 105 px out of the
  // card; and a name left out at 1100 px must not stay out at 1100 px after a detour through 390 px (RS-HEADER-POLISH).
  useEffect(() => {
    const queries = BREAKPOINT_MEDIA.map((query) => window.matchMedia(query));
    const reopen = () => {
      needed.current = { ...NOTHING_NEEDED };
      setNavCollapsed(false);
      setNameHidden(false);
      setBreakpointCrossings((count) => count + 1);
    };
    for (const query of queries) query.addEventListener("change", reopen);
    // Once the fonts are in, the labels have their real widths: what was measured with the fallback font no longer applies.
    let unmounted = false;
    void document.fonts.ready.then(() => {
      if (!unmounted) reopen();
    });
    return () => {
      unmounted = true;
      for (const query of queries) query.removeEventListener("change", reopen);
    };
  }, []);

  const tel = phoneHref({ phone });
  // An empty `contact.phone` draws no call icon and no call row: a `tel:` link with no number dials nothing.
  const callable = phone.trim() !== "";
  // `h-9 w-auto` still sizes the logo; width and height only tell the browser its proportions up front.
  const logoBox = logoSize ? { width: logoSize.width, height: logoSize.height } : {};
  // The bar and the tab bar replace the hamburger below `lg`; it stays only for a desktop row too full for its menu.
  // The top bar never has one: there its pages' rows take over for a full desktop row too.
  const drawer = mobileMenu === "drawer";
  const bar = mobileMenu === "bar";
  const top = mobileMenu === "top";
  const topRows = useTopRowsOnScroll(top);
  const hamburgerWidths = drawer ? !navCollapsed && "lg:hidden" : navCollapsed && !top ? "hidden lg:inline-flex" : "hidden";
  // The top bar's rows, drawn in the header and once more, always whole, as the spacer under it (see `MobileTopNav`):
  // the page starts under the full header, and folding the header's rows away on scroll moves nothing on the page.
  const topNavFor = (place: "header" | "spacer") => (
    <MobileTopNav
      items={items}
      pathname={pathname}
      brand={brand}
      logoUrl={logoUrl}
      logoSize={logoSize}
      cta={cta}
      phone={phone}
      collapsed={navCollapsed}
      nameNever={nameNever}
      rowsHidden={place === "header" && topRows.hidden}
      rowsReturn={place === "header" && topRows.everHidden}
      onLocaleSwitch={onLocaleSwitch}
      locales={locales}
    />
  );

  function openMobileMenu() {
    setMobileOpen(true);
    if (MobileMenu !== null) return;
    // Wrapped in a function: React would call a component passed to setState as an updater.
    loadMobileNav()
      .then((module) => setMobileMenu(() => module.MobileMenu))
      .catch(() => setMobileOpen(false)); // offline: nothing opens, the next tap tries again
  }

  // ONE hamburger — the only `aria-haspopup="dialog"` button in the header. A plain button with the attributes
  // Radix's trigger gave it (the same markup), so the dialog itself can load on the first tap (`loadMobileNav`).
  // It sits left of the mark in the centred header, at the end of the right cluster otherwise; below `lg` only
  // (`lg:hidden`).
  const sheet = (
    <>
      <button
        ref={menuButtonRef}
        {...menuButton(hamburgerWidths, centered)}
        data-slot="sheet-trigger"
        aria-label={t("openMenu")}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={mobileOpen}
        data-state={mobileOpen ? "open" : "closed"}
        onClick={openMobileMenu}
        onPointerEnter={prefetchMobileNav}
        onTouchStart={prefetchMobileNav}
        onFocus={prefetchMobileNav}
      >
        <Menu className="size-5" />
      </button>
      {MobileMenu === null ? null : (
        <MobileMenu
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          returnFocusTo={menuButtonRef}
          items={mobileItems}
          pathname={pathname}
          brand={brand}
          logoUrl={centeredLogo}
          cta={cta}
          phone={callable ? phone : null}
          chat={chat}
          messengers={messengers}
          brandIcons={brandIcons}
          onLocaleSwitch={onLocaleSwitch}
          locales={locales}
          floating={floating}
        />
      )}
    </>
  );
  // A link whose only text is an empty wordmark has no name for a screen reader: it is named «Αρχική» then.
  const brandLinkName = brand.wordmark.trim() ? {} : { "aria-label": t("home") };
  // Left out (screen-reader text only, no tagline) when the row cannot hold the name and a logo stands in for it (`nameHidden`).
  const nameShown = !nameHidden && !nameNever;
  const centeredMark =
    centeredLogo === null ? null : (
      // eslint-disable-next-line @next/next/no-img-element -- a small logo mark; next/image is overkill
      <img src={centeredLogo} alt="" {...logoBox} className="h-9 w-auto md:h-10" />
    );
  const logoMark = logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small logo mark beside the wordmark; next/image is overkill
    <img src={logoUrl} alt="" {...logoBox} className="h-9 w-auto md:h-10" />
  ) : null;

  // The header's rows, drawn once and placed either directly in the header or, for the floating bar, inside its card.
  // The logo links home on every page: `prefetch={false}` keeps each page from fetching the home page's data up
  // front (plan 45, C7); the menu's own links still prefetch.
  const row = (
    <NavbarRow rowRef={rowRef} centered={centered} nameNever={nameNever} top={top}>
      {centered ? <div className={cx("flex items-center", !navCollapsed && "lg:hidden")}>{sheet}</div> : null}
      {centered ? (
        <NavbarCenteredBrand brand={brand} mark={centeredMark} brandLinkName={brandLinkName} nameShown={nameShown} />
      ) : (
        <NavbarBrand
          brand={brand}
          mark={logoMark}
          hasLogo={hasLogo}
          brandLinkName={brandLinkName}
          showBrandLine={showBrandLine}
          nameShown={nameShown}
        />
      )}

      <DesktopNav items={items} pathname={pathname} ariaLabel={t("mainNav")} collapsed={navCollapsed} spread={centered} />

      <NavbarActions centered={centered}>
        {locales === undefined || locales.length > 1 ? (
          <NavbarLanguageSlot centered={centered}>
            <LanguageSwitcher pathname={pathname} onSwitch={onLocaleSwitch} locales={locales} />
          </NavbarLanguageSlot>
        ) : null}
        {/* An empty `contact.phone` draws no icon. */}
        {callable ? <NavbarCallLink centered={centered} href={tel} phone={phone} label={tCommon("callUs")} /> : null}
        {cta ? (
          ctaLink(cta, tCommon("opensInNewTab"))
        ) : null}
        {centered ? null : sheet}
      </NavbarActions>
    </NavbarRow>
  );
  const barElement = bar ? (
    <MobileMenuBar
      items={mobileItems}
      pathname={pathname}
      cta={cta}
      languageClassName={centered ? "" : "md:hidden"}
      onLocaleSwitch={onLocaleSwitch}
      locales={locales}
    />
  ) : null;
  const topElement = top ? topNavFor("header") : null;

  const announcementElement = announcement ? (
    <AnnouncementBar
      message={announcement.message}
      link={announcement.link}
      showUntil={announcement.showUntil}
      tone={announcement.tone}
      showFrom={announcement.showFrom}
      forceVisible={forceAnnouncementVisible}
    />
  ) : null;

  const header = (
    <header
      ref={headerRef}
      data-mobile-layout={centered ? "centered" : undefined}
      {...(floating ? { [FLOATING_HEADER_ATTRIBUTE]: "" } : {})}
      {...(overHero && !floating
        ? { [HEADER_OVER_HERO_ATTRIBUTE]: overHeroReach(mobileMenu), ...(scrolled ? { [HEADER_SCROLLED_ATTRIBUTE]: "" } : {}) }
        : {})}
      onFocus={top ? topRows.show : undefined}
      className={
        floating
          ? FLOATING_HEADER_CLASS
          : cx(
              // `overflow-x-clip`: before the script has measured the row, the server HTML's menu may run past the screen's
              // edge; the clip is the screen edge, so the drop-down panels (which hang below, not beside) are never cut.
              "fixed inset-x-0 top-0 z-40 overflow-x-clip transition-all duration-300",
              // Solid on every page and device (the content fades under it).
              "border-b border-border bg-background",
              // With the bar or the top bar the phone header is the same solid one: the pages must stay readable.
              (bar || top) && "max-lg:border-b max-lg:border-border max-lg:bg-background",
            )
      }
    >
      {/* The first stop of the Tab order on every page (audit I31): it jumps over the header to the page itself. */}
      {/* One list in the one place the first link had, so every other part of the header keeps the ids React gives it.
          The second stop only on a page with a booking or contact part to jump to (RS-UI-C12). */}
      {[skipLink(MAIN_CONTENT_ID, tChrome("skipToContent")), contactSkip?.paths.includes(pathname) && skipLink(CONTACT_SKIP_ID, contactSkip.label)]}
      {announcementElement && floating ? <div className={FLOATING_ANNOUNCEMENT_CLASS}>{announcementElement}</div> : announcementElement}
      {floating ? (
        <div className={floatingCardClass(scrolled)}>
          {row}
          {barElement}
          {topElement}
        </div>
      ) : (
        row
      )}
      {floating ? null : barElement}
      {floating ? null : topElement}
    </header>
  );

  // The bar is part of the fixed header: a spacer of its height keeps the page's start from sliding under it.
  if (bar) {
    return (
      <>
        {header}
        <div aria-hidden className={cx(BAR_ROW_HEIGHT, "lg:hidden")} />
      </>
    );
  }
  // The top bar's spacer is an invisible, inert copy of its rows, so it is exactly as tall at every width. The pages
  // already leave room for the classic row (4rem, 5rem from md), which the copy's negative margin gives back.
  if (top) {
    return (
      <>
        {header}
        <div aria-hidden inert className="invisible -mt-16 md:-mt-20 lg:mt-0">
          {topNavFor("spacer")}
        </div>
      </>
    );
  }
  return header;
}
