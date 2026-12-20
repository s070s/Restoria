"use client";

import {
  CalendarDays,
  CircleQuestionMark,
  Ellipsis,
  FileText,
  House,
  Images,
  LayoutGrid,
  type LucideIcon,
  Mail,
  MapPin,
  Newspaper,
  Tag,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type ComponentProps, useRef, useState } from "react";
import { loadMobileNav, type MobileNavModule, prefetchMobileNav } from "@/components/layout/mobile-nav-load";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { BrandIconMode } from "@/lib/brand-colors";
import { TAILWIND_BREAKPOINTS } from "@/lib/layout-breakpoints";
import type { MessengerLink } from "@/lib/messengers";
import { splitTabItems, type TabIcon, tabIcon } from "@/lib/mobile-layout";
import type { HeaderCta, NavGroup, NavItem } from "@/lib/nav";
import { isGroupActive, isLinkActive } from "@/lib/nav-active";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Below `lg` only (Tailwind's `lg` is 64rem, where the desktop menu takes over): keyboard focus scrolls a link or
 * field clear of the tab bar instead of under it (WCAG 2.4.11). Emitted only while the tab bar renders.
 */
const TAB_BAR_SCROLL_PADDING_CSS = `@media (width < ${TAILWIND_BREAKPOINTS.lg.rem}rem){html{scroll-padding-bottom:calc(3.5rem + env(safe-area-inset-bottom))}}`;

/** The picture of each tab (`tabIcon`, `mobile-layout.ts`, picks one from the page's address). */
const TAB_GLYPHS: Record<TabIcon, LucideIcon> = {
  home: House,
  person: UserRound,
  contact: Mail,
  list: LayoutGrid,
  articles: Newspaper,
  gallery: Images,
  calendar: CalendarDays,
  help: CircleQuestionMark,
  price: Tag,
  place: MapPin,
  page: FileText,
};

/**
 * One tab: a 56 px button with the picture over a short label. The label shrinks with the screen (about 11.5 px at 320 px,
 * 12 px from about 365 px, never under 11 px) and wraps onto two lines only between words or at a hyphen the browser knows for the
 * page's language (`hyphens-auto` reads `<html lang>`); it never splits a word without one («Υπηρεσίε / ς»).
 */
const TAB =
  "flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 text-[clamp(0.6875rem,0.5rem+1.1vw,0.75rem)] leading-tight font-medium transition-colors hover:text-gold";
const LABEL = "line-clamp-2 max-w-full text-center hyphens-auto";
const tabTone = (active: boolean) => (active ? "text-gold" : "text-foreground/85");

type MoreSheetComponent = MobileNavModule["MoreSheet"];

/** What the sheet shows: «Περισσότερα» (the other pages and the footer) or one menu group's pages. */
interface SheetContents {
  key: string;
  title: string;
  items: readonly NavItem[];
  withFooter: boolean;
}

/** The key of the «Περισσότερα» sheet; a menu group's sheet uses the group's key, which never starts with «:». */
const MORE_KEY = ":more";

interface MobileTabBarProps {
  /** The phone menu's items, Home first (`mobileNavItems`). */
  items: readonly NavItem[];
  /** The locale-stripped path being shown; default the router's (the preview passes the edited page's). */
  currentPath?: string;
  /** The header's button: below `sm` the header has no room for it, so it lives in «Περισσότερα». */
  cta: HeaderCta | null;
  /** The raw `contact.phone` for the call row of «Περισσότερα»; empty = no row. */
  phone: string;
  messengers?: readonly MessengerLink[];
  brandIcons?: BrandIconMode;
  onLocaleSwitch?: (locale: Locale) => void;
  locales?: readonly Locale[];
}

interface SheetTabProps {
  contents: SheetContents;
  /** The tab's text when it differs from the sheet's title (the «Περισσότερα» sheet's tab says «Άλλα»). */
  label?: string;
  glyph: LucideIcon;
  /** The page being shown is in the sheet: the tab is highlighted. */
  active: boolean;
  /** Its sheet is open. */
  expanded: boolean;
  onOpen: (contents: SheetContents, button: HTMLButtonElement) => void;
}

/** A tab that opens the sheet (a menu group, or «Περισσότερα»); the sheet's file starts loading on approach. */
function SheetTab({ contents, label, glyph: Glyph, active, expanded, onOpen }: SheetTabProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={(event) => onOpen(contents, event.currentTarget)}
      onPointerEnter={prefetchMobileNav}
      onTouchStart={prefetchMobileNav}
      onFocus={prefetchMobileNav}
      className={cn(TAB, tabTone(active))}
    >
      <Glyph aria-hidden className="size-5" />
      <span className={LABEL}>{label ?? contents.title}</span>
    </button>
  );
}

/** A group's pages as the sheet's list: the group's own page first (under the group's name), then its children. */
function groupSheetItems(group: NavGroup): NavItem[] {
  const own: NavItem[] = group.page ? [{ type: "link", label: group.label, ...group.page }] : [];
  return [...own, ...group.children.map((child): NavItem => ({ type: "link", ...child }))];
}

/**
 * The phone menu as a bottom tab bar (`site.header.mobileMenu: "tabs"`, plan 42): up to `TAB_BAR_SLOTS` buttons with
 * a picture and the page's menu label. A menu group's tab, and «Περισσότερα» when the pages do not all fit or the
 * header's button and the language switch need a place, open a sheet from the bottom (`MoreSheet`, fetched on the
 * first tap like the side panel). Below `lg` only, above the bottom safe area. The spacer comes first, after the
 * footer, so the end of the page stays reachable. With the quick-actions bar (`site.mobileBar`) on as well, that bar
 * sits right above this one (`MobileActionBar`'s `aboveTabBar`), so neither covers the other.
 */
export function MobileTabBar({ items, currentPath, cta, phone, messengers, brandIcons, onLocaleSwitch, locales }: MobileTabBarProps) {
  const t = useTranslations("nav");
  const routerPath = usePathname();
  const pathname = currentPath ?? routerPath;
  const [contents, setContents] = useState<SheetContents | null>(null);
  const [open, setOpen] = useState(false);
  const [MoreSheet, setMoreSheet] = useState<MoreSheetComponent | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const multipleLanguages = (locales ?? routing.locales).length > 1;
  const { tabs, more } = splitTabItems(items, cta !== null || multipleLanguages);

  function openSheet(next: SheetContents, button: HTMLButtonElement) {
    openerRef.current = button;
    setContents(next);
    setOpen(true);
    if (MoreSheet !== null) return;
    // Wrapped in a function: React would call a component passed to setState as an updater.
    loadMobileNav()
      .then((module) => setMoreSheet(() => module.MoreSheet))
      .catch(() => setOpen(false)); // offline: nothing opens, the next tap tries again
  }
  const isOpen = (key: string) => open && contents?.key === key;
  const moreContents: SheetContents | null = more ? { key: MORE_KEY, title: t("more"), items: more, withFooter: true } : null;
  // The tab says «Άλλα»: «Περισσότερα» does not fit a fifth of a 320 px screen; the sheet keeps the full title.
  const moreLabel = t("moreShort");

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: TAB_BAR_SCROLL_PADDING_CSS }} />
      <div aria-hidden="true" className="h-[calc(3.5rem+env(safe-area-inset-bottom))] lg:hidden" />
      <MobileTabBarTabs
        tabs={tabs}
        moreContents={moreContents}
        moreLabel={moreLabel}
        pathname={pathname}
        isOpen={isOpen}
        onOpen={openSheet}
      />
      {MoreSheet !== null && contents !== null ? (
        <MobileTabBarSheet
          MoreSheet={MoreSheet}
          open={open}
          onOpenChange={setOpen}
          returnFocusTo={openerRef}
          contents={contents}
          pathname={pathname}
          cta={cta}
          phone={phone}
          messengers={messengers}
          brandIcons={brandIcons}
          onLocaleSwitch={onLocaleSwitch}
          locales={locales}
        />
      ) : null}
    </>
  );
}

interface MobileTabBarTabsProps {
  tabs: readonly NavItem[];
  /** The «Περισσότερα» tab's sheet; null = every page has a tab of its own. */
  moreContents: SheetContents | null;
  moreLabel: string;
  pathname: string;
  isOpen: (key: string) => boolean;
  onOpen: (contents: SheetContents, button: HTMLButtonElement) => void;
}

/** The nav landmark of tabs: a link for a page, a sheet button for a menu group, and the «Περισσότερα» button last. */
function MobileTabBarTabs({ tabs, moreContents, moreLabel, pathname, isOpen, onOpen }: MobileTabBarTabsProps) {
  const t = useTranslations("nav");
  return (
    <nav
      aria-label={t("mobileNav")}
      data-mobile-menu="tabs"
      className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {tabs.map((item) => {
        if (item.type === "group") {
          const groupContents = { key: item.key, title: item.label, items: groupSheetItems(item), withFooter: false };
          return (
            <SheetTab
              key={`group:${item.key}`}
              contents={groupContents}
              glyph={TAB_GLYPHS[tabIcon(item)]}
              active={isGroupActive(item, pathname)}
              expanded={isOpen(item.key)}
              onOpen={onOpen}
            />
          );
        }
        const Glyph = TAB_GLYPHS[tabIcon(item)];
        const active = isLinkActive(item, pathname);
        return (
          <Link key={`link:${item.slug}`} href={item.href} aria-current={active ? "page" : undefined} className={cn(TAB, tabTone(active))}>
            <Glyph aria-hidden className="size-5" />
            <span className={LABEL}>{item.label}</span>
          </Link>
        );
      })}
      {moreContents ? (
        <SheetTab
          contents={moreContents}
          label={moreLabel}
          glyph={Ellipsis}
          active={moreContents.items.some((item) => (item.type === "link" ? isLinkActive(item, pathname) : isGroupActive(item, pathname)))}
          expanded={isOpen(MORE_KEY)}
          onOpen={onOpen}
        />
      ) : null}
    </nav>
  );
}

interface MobileTabBarSheetProps {
  /** The sheet's component, fetched on the first tap. */
  MoreSheet: MoreSheetComponent;
  open: boolean;
  onOpenChange: ComponentProps<MoreSheetComponent>["onOpenChange"];
  returnFocusTo: ComponentProps<MoreSheetComponent>["returnFocusTo"];
  contents: SheetContents;
  pathname: string;
  cta: HeaderCta | null;
  phone: string;
  messengers?: readonly MessengerLink[];
  brandIcons?: BrandIconMode;
  onLocaleSwitch?: (locale: Locale) => void;
  locales?: readonly Locale[];
}

/** The bottom sheet of the open tab, with the footer (call row, the header's button, language switch) for «Περισσότερα». */
function MobileTabBarSheet({
  MoreSheet,
  open,
  onOpenChange,
  returnFocusTo,
  contents,
  pathname,
  cta,
  phone,
  messengers,
  brandIcons,
  onLocaleSwitch,
  locales,
}: MobileTabBarSheetProps) {
  return (
    <MoreSheet
      open={open}
      onOpenChange={onOpenChange}
      returnFocusTo={returnFocusTo}
      title={contents.title}
      items={contents.items}
      pathname={pathname}
      footer={
        contents.withFooter
          ? { cta, phone: phone.trim() === "" ? null : phone, messengers, brandIcons, onLocaleSwitch, locales }
          : undefined
      }
    />
  );
}
