"use client";

import { ChevronDown, Phone, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type CSSProperties, type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { FLOATING_SHEET_CLASS } from "@/components/layout/navbar-classes";
import { BRAND_MARKS } from "@/components/shared/brand-marks";
import { NewTabNotice, nameWithNewTab, useNewTabNotice } from "@/components/shared/new-tab-notice";
import { MESSENGER_ICONS } from "@/components/shared/social-icons";
import { BRAND_LINK_CLASS, BRAND_MARK_CLASS, SOCIAL_ICON_CLASS, SOCIAL_LINK_CLASS } from "@/components/shared/social-links";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import type { Brand } from "@/lib/brand";
import { BRAND_COLORS, type BrandIconMode } from "@/lib/brand-colors";
import { nameWithAppNotice, type MessengerLink } from "@/lib/messengers";
import type { HeaderCta, NavGroup, NavItem } from "@/lib/nav";
import { groupContaining, isGroupActive, isLinkActive } from "@/lib/nav-active";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import { META_TEXT } from "@/lib/site-chrome";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface MobileNavProps {
  /** Sheet items, Home first (`mobileNavItems`). A list with no Home row at all (the document sets no
   *  Home label, and `mobileNavItems` cannot read the messages) gets the neutral «Home» message as its
   *  first row, so the sheet always has a way back. */
  items: readonly NavItem[];
  /** next-intl's locale-stripped pathname (or the preview's `currentPath`). */
  pathname: string;
  brand: Brand;
  /** The mark for the CENTRED layout: set = hamburger and × on the LEFT, the mark in the sheet's
   *  top bar, the name only for screen readers; null = the classic sheet (wordmark title, × top
   *  right) — any site whose `site.header.mobileLayout` is "start". `navbar.tsx`
   *  passes `centeredLogoUrl(mobileLayout, logoUrl)`, so this is never set by accident. */
  logoUrl: string | null;
  cta: HeaderCta | null;
  /** The raw `contact.phone` for the call row at the top of the pinned footer (audit I10); null or empty = no row.
   *  `navbar.tsx` passes it only when the document has a number. */
  phone?: string | null;
  /** Any other node for the footer slot (after the chat circles, left of the language switch); undefined =
   *  nothing. The WhatsApp / Viber circles do NOT come through here: they arrive as data in `messengers`. */
  chat?: ReactNode;
  /** `getContactFacts().messengers` (p33-21): the WhatsApp / Viber links derived from `contact.mobile`,
   *  drawn as two 44 px circles in the footer slot, above the booking button (p33-26). DATA, not a node:
   *  Navbar is a client component, so plain objects cross the server-to-client boundary and the row
   *  (glyphs, the `common.chatOn` names) is built here, in the sheet's own chunk. Undefined or empty =
   *  no wrapper at all. */
  messengers?: readonly MessengerLink[];
  /** `site.footer.brandIcons`: the chat circles in their apps' colours, the same as the footer's row; unset = "off". */
  brandIcons?: BrandIconMode;
  onLocaleSwitch?: (locale: Locale) => void;
  /** The languages the site is built in (`siteLocales()`), for the language switch; default: every locale. */
  locales?: readonly Locale[];
  /** Where the keyboard focus goes when the sheet closes (`MobileMenu` passes the hamburger). Unset: Radix's own
   *  choice, the dialog's trigger. */
  onCloseAutoFocus?: (event: Event) => void;
  /** The header is the floating bar (`theme.shape.menuBar`): the side panel takes its rounded corner (`FLOATING_SHEET_CLASS`).
   *  Unset = today's flat panel. */
  floating?: boolean;
}

interface MobileMenuProps extends Omit<MobileNavProps, "onCloseAutoFocus"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The hamburger: it opened the sheet, so the focus goes back to it when the sheet closes. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}

/**
 * The whole mobile menu — the dialog (`<Sheet>`) and its content — which `navbar.tsx` fetches on the first tap of
 * its hamburger (plan 36 PERF §5.3): the dialog code (focus trap, scroll lock, portal) is then no part of a page's
 * first load. The hamburger is a plain button outside this file, so it hands the focus back itself: Radix returns
 * it to a `<SheetTrigger>`, and there is none.
 */
export function MobileMenu({ open, onOpenChange, returnFocusTo, ...nav }: MobileMenuProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <MobileNav
        {...nav}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      />
    </Sheet>
  );
}

const ROW =
  "flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm font-medium tracking-[0.15em] case-menu transition-colors hover:bg-accent hover:text-gold";
// Under 34rem tall the sheet scrolls as one (see `MobileNav`). Literal classes, not built from a shared
// constant: Tailwind finds a class only as one whole string in the source.
export const SHORT_SCREEN_SHEET_CLASS = "[@media(max-height:34rem)]:overflow-y-auto";
export const SHORT_SCREEN_LIST_CLASS = "[@media(max-height:34rem)]:flex-none [@media(max-height:34rem)]:overflow-visible";
/** A group's chevron, which turns over while its list is open. */
const MOBILE_CHEVRON = "size-4 shrink-0 transition-transform motion-reduce:transition-none";

/**
 * The mobile navigation sheet's CONTENT — `navbar.tsx` keeps `<Sheet>` and its own hamburger `<button>`, so
 * Radix still returns focus to the hamburger on close and p30-07 can lazy-load this file whole.
 *
 * Layout: a top bar (× / mark / spacer, exactly the header row's height so the × lands where the
 * hamburger was), a scrolling list (`min-h-0 flex-1 overflow-y-auto`) and a pinned footer (chat
 * icons, language, CTA) — a long list scrolls, the footer never does. On a screen under 34rem tall
 * (a phone on its side, 200% zoom) the pinned footer would squeeze the list to nothing, so there the
 * sheet scrolls as one: the list takes its full height and the footer follows it (AUD-10-a-007).
 */

export function MobileNav(props: MobileNavProps) {
  const t = useTranslations("nav");
  const centered = props.logoUrl !== null;

  return (
    <SheetContent
      side={centered ? "left" : "right"}
      showCloseButton={!centered}
      closeLabel={t("closeMenu")}
      // No <SheetDescription>: opt out of Radix's missing-description warning explicitly.
      aria-describedby={undefined}
      onCloseAutoFocus={props.onCloseAutoFocus}
      // 88% (not the primitive's 75%): «ΣΧΕΤΙΚΑ ΜΕ ΤΟΝ ΙΑΤΡΟ» + its chevron needs ~227 px (measured
      // 202.7 px of label at 14.875 px / .15em) and 75% of 360 leaves 209. Classic sheet: untouched.
      className={cn("border-border bg-background", SHORT_SCREEN_SHEET_CLASS, centered && "gap-0 p-0 data-[side=left]:w-[88%]", props.floating && FLOATING_SHEET_CLASS)}
    >
      <MobileNavPanel {...props} />
    </SheetContent>
  );
}

/**
 * Everything INSIDE the sheet, split from `SheetContent` so a node test can render it: Radix's
 * Portal renders nothing on the server, but `<Sheet open>` + this component gives the tests the
 * whole list, top bar and footer (see src/lib/mobile-header.test.ts). Not used elsewhere.
 */
export function MobileNavPanel({ items, pathname, brand, logoUrl, cta, phone, chat, messengers, brandIcons, onLocaleSwitch, locales }: MobileNavProps) {
  const t = useTranslations("nav");
  const centered = logoUrl !== null;
  // The sheet always has a way back: with no Home row in the list (the document sets no Home label)
  // the neutral "Home" message stands in, as it always did (docs/developer/CONTENT-SCHEMA/, "Navigation from
  // content").
  const hasHome = items.some((item) => item.type === "link" && item.slug === "home");
  const listed: readonly NavItem[] = hasHome
    ? items
    : [{ type: "link", label: t("home"), href: "/", slug: "home" }, ...items];

  return (
    <>
      {centered ? (
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-2 md:h-20 md:px-6">
          <SheetClose asChild>
            <Button variant="ghost" size="icon" className="size-11" aria-label={t("closeMenu")}>
              <X aria-hidden className="size-5" />
            </Button>
          </SheetClose>
          <SheetClose asChild>
            <Link href="/" prefetch={false} className="flex items-center" aria-label={brand.name}>
              {/* eslint-disable-next-line @next/next/no-img-element -- static SVG/PNG mark, same as the header */}
              <img src={logoUrl} alt="" className="h-9 w-auto md:h-10" />
            </Link>
          </SheetClose>
          <span aria-hidden className="size-11" />
          <SheetTitle className="sr-only">{brand.name}</SheetTitle>
        </div>
      ) : (
        <SheetHeader>
          {/* sheet.tsx bakes `font-medium` into the title, out of reach of any heading rule, so it takes the
              site's heading weight (`theme.textStyles.heading1`, published as `--heading-weight`) itself;
              500 is what `font-medium` is, so a site that sets none keeps what it had. */}
          <SheetTitle
            className="font-display text-xl tracking-wide"
            style={{ fontWeight: "var(--heading-weight, 500)" }}
          >
            {brand.wordmark}
          </SheetTitle>
        </SheetHeader>
      )}

      <SheetNavList
        items={listed}
        pathname={pathname}
        className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4", SHORT_SCREEN_LIST_CLASS, centered && "py-3")}
      />

      <SheetFooterBlock
        className={centered ? "p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" : "p-6"}
        pathname={pathname}
        cta={cta}
        phone={phone}
        chat={chat}
        messengers={messengers}
        brandIcons={brandIcons}
        onLocaleSwitch={onLocaleSwitch}
        locales={locales}
      />
    </>
  );
}

/**
 * The sheet's list of pages: links and menu groups (one open at a time; the group holding the current page starts
 * open). The open group lives HERE: Radix unmounts `SheetContent` on close, so the initialiser runs again on every
 * open and the current page's group is the open one even after the visitor navigated elsewhere.
 */
function SheetNavList({ items, pathname, className }: { items: readonly NavItem[]; pathname: string; className: string }) {
  const t = useTranslations("nav");
  const [openKey, setOpenKey] = useState<string | null>(() => groupContaining(items, pathname));

  return (
    <nav aria-label={t("mobileNav")} className={className}>
      <ul className="flex flex-col gap-1">
        {items.map((entry) =>
          entry.type === "link" ? (
            // The keys are prefixed: a page slug and a group key are unrelated namespaces and may coincide.
            <li key={`link:${entry.slug}`}>
              <SheetClose asChild>
                <Link
                  href={entry.href}
                  aria-current={isLinkActive(entry, pathname) ? "page" : undefined}
                  className={cn(ROW, "min-w-0 [overflow-wrap:anywhere]", isLinkActive(entry, pathname) ? "text-gold" : "text-foreground")}
                >
                  {entry.label}
                </Link>
              </SheetClose>
            </li>
          ) : (
            <MobileGroup
              key={`group:${entry.key}`}
              group={entry}
              pathname={pathname}
              open={openKey === entry.key}
              onToggle={() => setOpenKey((current) => toggleGroup(current, entry.key))}
            />
          ),
        )}
      </ul>
    </nav>
  );
}

type SheetFooterProps = Pick<MobileNavProps, "pathname" | "cta" | "phone" | "chat" | "messengers" | "brandIcons" | "onLocaleSwitch" | "locales"> & {
  /** The padding, which differs between the sheets. */
  className: string;
};

/** The sheet's pinned footer: the call row, the chat circles, the language switch and the header's button. */
function SheetFooterBlock({ className, pathname, cta, phone, chat, messengers, brandIcons, onLocaleSwitch, locales }: SheetFooterProps) {
  const newTabNotice = useNewTabNotice();
  return (
    <div className={cn("shrink-0 space-y-4 border-t border-border", className)}>
      {phone ? <CallRow phone={phone} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {messengers ? <MessengerCircles links={messengers} brandIcons={brandIcons} /> : null}
          {chat}
        </div>
        <LanguageSwitcher touch pathname={pathname} onSwitch={onLocaleSwitch} locales={locales} />
      </div>
      {cta ? (
        <SheetClose asChild>
          <Button asChild className="mx-auto flex h-auto min-h-11 w-fit max-w-full rounded-full px-8 py-2 text-center tracking-widest whitespace-normal case-buttons">
            {cta.external ? (
              <a href={cta.href} target="_blank" rel="noopener noreferrer">
                {cta.label}
                <NewTabNotice notice={newTabNotice} />
              </a>
            ) : (
              <Link href={cta.href}>{cta.label}</Link>
            )}
          </Button>
        </SheetClose>
      ) : null}
    </div>
  );
}

interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The tab that opened the sheet: the focus goes back to it when the sheet closes. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  /** The sheet's title: «Περισσότερα», or the menu group's name. */
  title: string;
  items: readonly NavItem[];
  pathname: string;
  /** The footer of the side panel (call row, chat circles, language, button); absent = no footer. */
  footer?: Omit<SheetFooterProps, "className" | "pathname">;
}

/**
 * The bottom tab bar's sheet (`site.header.mobileMenu: "tabs"`, plan 42): it slides up from the bottom with the
 * pages that have no tab of their own (and the side panel's footer), or with one menu group's pages. Fetched with
 * this file on the first tap, like the side panel. At most 85% of the screen tall: the rest scrolls inside it.
 */
export function MoreSheet({ open, onOpenChange, returnFocusTo, title, items, pathname, footer }: MoreSheetProps) {
  const t = useTranslations("nav");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        closeLabel={t("closeMenu")}
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
        className="max-h-[85dvh] gap-0 rounded-t-xl border-border bg-background"
      >
        <SheetHeader>
          <SheetTitle className="font-display text-xl tracking-wide" style={{ fontWeight: "var(--heading-weight, 500)" }}>
            {title}
          </SheetTitle>
        </SheetHeader>
        <SheetNavList items={items} pathname={pathname} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4" />
        {footer ? (
          <SheetFooterBlock {...footer} pathname={pathname} className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" />
        ) : (
          <div aria-hidden className="h-[env(safe-area-inset-bottom)] shrink-0" />
        )}
      </SheetContent>
    </Sheet>
  );
}

/**
 * The sheet's call row (audit I10): a 44 px `tel:` link pinned at the top of the footer, so the phone stays in reach
 * however long the list is. Two short lines (the label, then the number) instead of one: «Καλέστε μας» and a full
 * number side by side would not fit the classic sheet's 192 px at 320 px.
 */
function CallRow({ phone }: { phone: string }) {
  const tCommon = useTranslations("common");
  return (
    <a
      href={phoneHref({ phone })}
      data-call-row=""
      className="flex min-h-11 w-fit max-w-full items-center gap-3 rounded-md border border-border px-3 py-1.5 text-foreground transition-colors hover:bg-accent hover:text-gold"
    >
      <Phone aria-hidden className="size-4 shrink-0" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-sm font-medium">{tCommon("callUs")}</span>
        <span className={cn(META_TEXT, "text-muted-foreground")}>{phoneDisplay({ phone })}</span>
      </span>
    </a>
  );
}

/** Single-open accordion: tapping the open group closes it, tapping another opens that one instead. */
export const toggleGroup = (current: string | null, key: string): string | null => (current === key ? null : key);

interface MobileGroupProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  onToggle: () => void;
}

/**
 * A disclosure row: a `<button aria-expanded aria-controls>` that reveals an indented list of links
 * inline. A group with its own page (`page`) is a link row plus a separate 44 px expand button instead. The children are ordinary `SheetClose` links, so
 * following one closes the sheet. Rows are `min-h-11`, not a fixed height: a long service name
 * wraps inside the sheet instead of being clipped (~270 px at 360 px wide, ~317 px in the centred
 * layout's 88%). `hidden` (Tailwind's preflight makes it `display: none !important`) keeps closed
 * groups out of the accessibility tree and the tab order.
 */
function MobileGroup({ group, pathname, open, onToggle }: MobileGroupProps) {
  const panelId = useId();
  const groupRef = useRef<HTMLLIElement>(null);
  const active = isGroupActive(group, pathname);
  const tone = active || open ? "text-gold" : "text-foreground";

  function toggle() {
    onToggle();
    // Opening a group near the footer pushes its children below the fold: bring it into view
    // (after the re-render, so the children are laid out). `nearest` = no jump if it already fits.
    if (!open) window.requestAnimationFrame(() => groupRef.current?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <li ref={groupRef} data-nav-accordion={group.key}>
      <MobileGroupHeader group={group} pathname={pathname} open={open} tone={tone} panelId={panelId} onToggle={toggle} />
      <MobileGroupList group={group} pathname={pathname} open={open} panelId={panelId} />
    </li>
  );
}

interface MobileGroupHeaderProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  /** The text colour of the row, from whether the group is the current one or open. */
  tone: string;
  panelId: string;
  onToggle: () => void;
}

/** The row that expands a group: one full-width button, or (a group with a page) a link row plus a 44 px button. */
function MobileGroupHeader({ group, pathname, open, tone, panelId, onToggle }: MobileGroupHeaderProps) {
  const t = useTranslations("nav");
  const chevron = <ChevronDown aria-hidden className={cn(MOBILE_CHEVRON, open && "rotate-180")} />;
  return group.page ? (
    // The group has a page (`site.header.groups[].page`): its label is a link that closes the sheet like
    // every other row, and a separate 44 px button beside it expands the list.
    <div className="flex items-center gap-1">
      <SheetClose asChild>
        <Link
          href={group.page.href}
          aria-current={isLinkActive(group.page, pathname) ? "page" : undefined}
          className={cn(ROW, "min-w-0 flex-1 [overflow-wrap:anywhere]", tone)}
        >
          {group.label}
        </Link>
      </SheetClose>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("submenu", { label: group.label })}
        onClick={onToggle}
        className={cn(
          "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-gold",
          tone,
        )}
      >
        {chevron}
      </button>
    </div>
  ) : (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      className={cn(ROW, "cursor-pointer justify-between gap-3", tone)}
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{group.label}</span>
      {chevron}
    </button>
  );
}

interface MobileGroupListProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  panelId: string;
}

/** A group's pages as an indented list, `hidden` while the group is closed. */
function MobileGroupList({ group, pathname, open, panelId }: MobileGroupListProps) {
  return (
    <ul
      id={panelId}
      hidden={!open}
      className="mt-1 ml-4 flex flex-col gap-0.5 border-l border-border pl-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150"
    >
      {group.children.map((child) => {
        const here = isLinkActive(child, pathname);
        return (
          <li key={child.slug}>
            <SheetClose asChild>
              <Link
                href={child.href}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "flex min-h-11 min-w-0 items-center rounded-md px-3 text-[0.95rem] leading-snug [overflow-wrap:anywhere] transition-colors hover:bg-accent hover:text-gold",
                  here ? "text-gold" : "text-foreground",
                )}
              >
                {child.label}
              </Link>
            </SheetClose>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The WhatsApp / Viber circles of the sheet footer (p33-26): the SAME 44 px circles as the footer's social row
 * (`SOCIAL_LINK_CLASS` / `SOCIAL_ICON_CLASS`, glyphs from `MESSENGER_ICONS`), in the order `messengerLinks` returns
 * (WhatsApp, then Viber). Not DoctorAnytime: the sheet already ends in the booking button. Each circle is a
 * `SheetClose`, so a tap closes the menu like the booking button does. An https link opens in a new tab; the
 * `viber://` link carries no `target` (a custom scheme with `_blank` leaves a blank tab behind on desktop). The
 * accessible name is `common.chatOn`, read with a literal `t()` call (p17-39's dead-key sweep is a grep).
 * Renders NOTHING, no wrapper, when there are no links. With `brandIcons` set ("hover" / "always") the circles take
 * the footer's brand colours (`BRAND_LINK_CLASS`, `BRAND_MARKS`), so the sheet and the footer look the same.
 */
function MessengerCircles({ links, brandIcons = "off" }: { links: readonly MessengerLink[]; brandIcons?: BrandIconMode }) {
  const tCommon = useTranslations("common");
  if (links.length === 0) return null;
  return (
    <div data-messengers="sheet" className="flex items-center gap-3">
      {links.map(({ key, label, href, external }) => {
        // The Viber circle also says it needs the app (UXF2-B6-D review), in its name and its tooltip alike.
        const name = nameWithAppNotice(tCommon("chatOn", { app: label }), key, tCommon("needsViber"));
        const accessibleName = external ? nameWithNewTab(name, tCommon("opensInNewTab")) : name;
        const link = { href, ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}), "data-messenger": key, "aria-label": accessibleName, title: name };
        if (brandIcons === "off") {
          const Icon = MESSENGER_ICONS[key];
          return (
            <SheetClose asChild key={key}>
              <a {...link} className={SOCIAL_LINK_CLASS}>
                <Icon className={SOCIAL_ICON_CLASS} />
              </a>
            </SheetClose>
          );
        }
        const Mark = BRAND_MARKS[key];
        // A custom property, so one class string serves every app (as in the footer's row).
        const brandStyle = { "--brand-color": BRAND_COLORS[key] } as CSSProperties;
        return (
          <SheetClose asChild key={key}>
            <a {...link} data-brand-icon={brandIcons} className={BRAND_LINK_CLASS[brandIcons]} style={brandStyle}>
              <Mark className={BRAND_MARK_CLASS} />
            </a>
          </SheetClose>
        );
      })}
    </div>
  );
}
