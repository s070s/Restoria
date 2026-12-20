"use client";

import { Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useId, useRef, useState } from "react";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { CtaChip, GroupChip, GroupRow, moveFocusAlongRow, PageChip } from "@/components/layout/mobile-menu-bar";
import { Link } from "@/i18n/navigation";
import type { Brand } from "@/lib/brand";
import type { HeaderCta, NavItem } from "@/lib/nav";
import { isLinkActive } from "@/lib/nav-active";
import { OVERFLOW_TOLERANCE_PX, shouldReopen } from "@/lib/header-fit";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Sizes that follow the screen's width (`clamp(smallest, fluid, largest)`): at 320 px everything is at its smallest,
 * and it grows smoothly to the desktop sizes, so the rows fit without cutting or overlapping anything.
 */
const ROW_PADDING = "px-[clamp(0.5rem,2.5vw,1.5rem)]";
const NAME_SIZE = "text-[clamp(0.95rem,0.45rem+2.3vw,1.7rem)]";
const LOGO_SIZE = "h-[clamp(1.75rem,1.25rem+2vw,2.5rem)]";
const LINK_SIZE = "text-[clamp(0.6875rem,0.52rem+0.85vw,0.875rem)]";
const GAP = "gap-x-[clamp(0.125rem,1.5vw,1rem)]";

/** A page's link: 44 px tall, its words never wrap (RS-HEADER-POLISH: a link that does not fit beside the others moves to the next row). */
const TOP_LINK = `inline-flex min-h-11 max-w-full items-center justify-center gap-1 rounded-full px-[clamp(0.375rem,1.6vw,0.875rem)] text-center whitespace-nowrap ${LINK_SIZE} leading-tight font-medium tracking-[0.08em] case-menu transition-colors hover:text-gold`;
/** The pages' rows: centred, the same gap between every link, a new row only when the links do not fit. */
const LINK_ROWS = `flex flex-wrap items-center justify-center ${GAP} ${ROW_PADDING} py-0.5`;

interface MobileTopNavProps {
  /** The header's items (`buildHeaderNav`), as the desktop menu shows them; the name links to Home. */
  items: readonly NavItem[];
  pathname: string;
  brand: Brand;
  logoUrl: string | null;
  logoSize?: { width: number; height: number } | null;
  cta: HeaderCta | null;
  /** The raw `contact.phone`; empty = no call icon. */
  phone: string;
  /** The desktop row cannot hold its menu (`navbar.tsx` measures it): the pages' rows show from `lg` too. */
  collapsed: boolean;
  /** `site.header.nameBesideLogo: "never"` with a logo: the name is screen-reader text at every width, nothing to fit. */
  nameNever?: boolean;
  /** The visitor is scrolling down (`navbar.tsx`): only the first row shows, the pages' rows are folded away. */
  rowsHidden?: boolean;
  /** The pages' rows have been folded away at least once: from then on they fade back in when they return. */
  rowsReturn?: boolean;
  onLocaleSwitch?: (locale: Locale) => void;
  locales?: readonly Locale[];
}

/**
 * The phone menu as a top bar (`site.header.mobileMenu: "top"`, plan 42): no hamburger and nothing that scrolls.
 * The first row holds the name (with the logo) and the header's tools — language, call, the header's button; the
 * tools move under the name only when the name's longest word and they do not fit side by side. Every page follows
 * on the next row, centred with equal gaps, wrapping onto another row only when it must. A menu group's button
 * opens a row with its pages (Esc or a press elsewhere closes it). Below `lg`, where the desktop row takes over.
 *
 * `navbar.tsx` renders it twice: in the fixed header, and once more invisible and inert under it as the spacer that
 * keeps the page from starting under the header — the copy is as tall as the real one at every width, without
 * measuring anything.
 */
export function MobileTopNav({
  items,
  pathname,
  brand,
  logoUrl,
  logoSize,
  cta,
  phone,
  collapsed,
  nameNever = false,
  rowsHidden = false,
  rowsReturn = false,
  onLocaleSwitch,
  locales,
}: MobileTopNavProps) {
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const firstRowRef = useRef<HTMLDivElement>(null);
  const brandLinkRef = useRef<HTMLAnchorElement>(null);
  // A name that does not fit the row on its own line is left out (the logo stays, the name stays as screen-reader text):
  // it never wraps and never runs the row out of the screen (RS-HEADER-POLISH). Opens again once the row is as wide as it
  // needed. Only with a logo: a header with nothing but the name keeps it, at its fluid `NAME_SIZE`.
  const [nameHidden, setNameHidden] = useState(false);
  const neededRowWidth = useRef(0);
  const measuredWordmark = useRef(brand.wordmark);
  const hasLogo = logoUrl !== null;
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Close the open group on navigation: adjust state while rendering, as the desktop menu does.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpenKey(null);
  }

  useEffect(() => {
    const row = firstRowRef.current;
    const link = brandLinkRef.current;
    if (!row || !link || !hasLogo || nameNever) return;
    // An edited name: what the old name needed no longer applies, so the name is tried again.
    if (measuredWordmark.current !== brand.wordmark) {
      measuredWordmark.current = brand.wordmark;
      neededRowWidth.current = 0;
    }
    const check = () => {
      if (row.clientWidth === 0) return; // from lg the row is `display: none`: nothing to measure
      const paddingRight = parseFloat(getComputedStyle(row).paddingRight) || 0;
      const overflow = link.getBoundingClientRect().right - (row.getBoundingClientRect().right - paddingRight);
      if (!nameHidden && overflow > OVERFLOW_TOLERANCE_PX) {
        neededRowWidth.current = row.clientWidth + overflow;
        setNameHidden(true);
      } else if (nameHidden && shouldReopen(row.clientWidth, neededRowWidth.current)) {
        setNameHidden(false);
      }
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(row);
    observer.observe(link);
    return () => observer.disconnect();
  }, [nameHidden, hasLogo, nameNever, brand.wordmark]);

  // A press outside the menu closes an open group.
  useEffect(() => {
    if (openKey === null) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenKey(null);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [openKey]);

  const panelId = (key: string) => `${baseId}-${key}`;
  const callable = phone.trim() !== "";
  const pagesClass = cn("border-t border-border", !collapsed && "lg:hidden", rowsHidden && "hidden", rowsReturn && "top-rows-return");

  return (
    <div ref={rootRef} data-mobile-menu="top">
      <MobileTopNavFirstRow
        firstRowRef={firstRowRef}
        brandLinkRef={brandLinkRef}
        brand={brand}
        logoUrl={logoUrl}
        logoSize={logoSize}
        nameHidden={nameHidden}
        nameNever={nameNever}
        pathname={pathname}
        locales={locales}
        onLocaleSwitch={onLocaleSwitch}
        callable={callable}
        phone={phone}
        cta={cta}
      />
      <MobileTopNavPages
        items={items}
        pathname={pathname}
        pagesClass={pagesClass}
        openKey={openKey}
        panelId={panelId}
        onClose={() => setOpenKey(null)}
        onToggle={(key) => setOpenKey((current) => (current === key ? null : key))}
      />
    </div>
  );
}

interface MobileTopNavFirstRowProps {
  firstRowRef: ComponentProps<"div">["ref"];
  brandLinkRef: ComponentProps<typeof Link>["ref"];
  brand: Brand;
  logoUrl: string | null;
  logoSize?: { width: number; height: number } | null;
  nameHidden: boolean;
  nameNever: boolean;
  pathname: string;
  locales?: readonly Locale[];
  onLocaleSwitch?: (locale: Locale) => void;
  callable: boolean;
  phone: string;
  cta: HeaderCta | null;
}

/** The first row: the name (with the logo) and the header's tools. */
function MobileTopNavFirstRow({
  firstRowRef,
  brandLinkRef,
  brand,
  logoUrl,
  logoSize,
  nameHidden,
  nameNever,
  pathname,
  locales,
  onLocaleSwitch,
  callable,
  phone,
  cta,
}: MobileTopNavFirstRowProps) {
  const logoBox = logoSize ? { width: logoSize.width, height: logoSize.height } : {};
  return (
    <div ref={firstRowRef} className={cn("flex flex-wrap items-center gap-x-1.5 py-1 lg:hidden", ROW_PADDING)}>
      {/* Grows into the free room, but never narrower than the whole name: the tools wrap below before the name
          would break. */}
      <Link ref={brandLinkRef} href="/" prefetch={false} className="group flex min-h-11 min-w-min grow basis-0 items-center gap-2 leading-tight">
        {logoUrl ? (
          // `max-w-none`: with the base style's `max-width: 100%` the row counts the logo as 0 px wide when it decides
          // whether the tools fit beside the name, and the name then overflowed at 360 px.
          // eslint-disable-next-line @next/next/no-img-element -- a small logo mark; next/image is overkill
          <img src={logoUrl} alt="" {...logoBox} className={cn(LOGO_SIZE, "w-auto max-w-none shrink-0")} />
        ) : null}
        {/* `whitespace-nowrap`: the name never breaks over two lines (RS-HEADER-POLISH); the link's `min-w-min` is now
            the whole name, so the tools move under it first, and NAME_SIZE keeps it inside a 320 px row. */}
        <span className={cn("font-display tracking-wide text-foreground transition-colors group-hover:text-gold", NAME_SIZE, nameHidden || nameNever ? "sr-only" : "whitespace-nowrap")}>
          {brand.wordmark}
        </span>
      </Link>
      <MobileTopNavTools pathname={pathname} locales={locales} onLocaleSwitch={onLocaleSwitch} callable={callable} phone={phone} cta={cta} />
    </div>
  );
}

interface MobileTopNavToolsProps {
  pathname: string;
  locales?: readonly Locale[];
  onLocaleSwitch?: (locale: Locale) => void;
  callable: boolean;
  phone: string;
  cta: HeaderCta | null;
}

/** The header's tools beside the name: the language switch, the call icon and the header's button. */
function MobileTopNavTools({ pathname, locales, onLocaleSwitch, callable, phone, cta }: MobileTopNavToolsProps) {
  const tCommon = useTranslations("common");
  return (
    <div className="ml-auto flex shrink-0 items-center gap-[clamp(0.125rem,1vw,0.5rem)]">
      {locales === undefined || locales.length > 1 ? (
        <LanguageSwitcher touch narrow pathname={pathname} onSwitch={onLocaleSwitch} locales={locales} />
      ) : null}
      {callable ? (
        <a
          href={phoneHref({ phone })}
          aria-label={tCommon("callUs")}
          title={phoneDisplay({ phone })}
          className="flex h-11 w-11 items-center justify-center rounded-md text-foreground/85 transition-colors hover:text-gold"
        >
          <Phone aria-hidden className="size-[clamp(1.125rem,1rem+0.6vw,1.25rem)]" />
        </a>
      ) : null}
      {cta ? <CtaChip cta={cta} chipClassName={cn(TOP_LINK, "px-[clamp(0.5rem,2vw,1.25rem)] tracking-[0.04em]")} /> : null}
    </div>
  );
}

interface MobileTopNavPagesProps {
  items: readonly NavItem[];
  pathname: string;
  pagesClass: string;
  /** The key of the group whose row is open, or null. */
  openKey: string | null;
  panelId: (key: string) => string;
  onClose: () => void;
  onToggle: (key: string) => void;
}

/** The pages' rows: a chip for every page and group, then the open group's row of pages. */
function MobileTopNavPages({ items, pathname, pagesClass, openKey, panelId, onClose, onToggle }: MobileTopNavPagesProps) {
  const t = useTranslations("nav");
  const groups = items.filter((item): item is Extract<NavItem, { type: "group" }> => item.type === "group");
  return (
    <nav aria-label={t("mobileNav")} className={pagesClass}>
      <ul className={LINK_ROWS} onKeyDown={(event) => (event.key === "Escape" ? onClose() : moveFocusAlongRow(event))}>
        {items.map((item) =>
          item.type === "link" ? (
            // The keys are prefixed: a page slug and a group key are unrelated namespaces and may coincide.
            <li key={`link:${item.slug}`} className="max-w-full">
              <PageChip href={item.href} label={item.label} active={isLinkActive(item, pathname)} chipClassName={TOP_LINK} />
            </li>
          ) : (
            <li key={`group:${item.key}`} className="flex max-w-full items-center">
              <GroupChip
                group={item}
                pathname={pathname}
                open={openKey === item.key}
                panelId={panelId(item.key)}
                onToggle={() => onToggle(item.key)}
                chipClassName={TOP_LINK}
              />
            </li>
          ),
        )}
      </ul>
      {groups.map((group) => (
        <GroupRow
          key={group.key}
          group={group}
          pathname={pathname}
          open={openKey === group.key}
          id={panelId(group.key)}
          onClose={onClose}
          chipClassName={TOP_LINK}
          rowClassName={LINK_ROWS}
        />
      ))}
    </nav>
  );
}
