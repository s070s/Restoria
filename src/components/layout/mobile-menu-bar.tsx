"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NewTabNotice } from "@/components/shared/new-tab-notice";
import { Link } from "@/i18n/navigation";
import { BAR_ROW_HEIGHT, rowFocusIndex } from "@/lib/mobile-layout";
import type { HeaderCta, NavGroup, NavItem } from "@/lib/nav";
import { isGroupActive, isLinkActive } from "@/lib/nav-active";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

/** One row that scrolls sideways: no scrollbar drawn (the edge fades say there is more), smooth only with motion. */
const ROW = `relative flex ${BAR_ROW_HEIGHT} items-center gap-1 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden`;
/** A page's button on the bar: a 44 px pill, never wrapped. */
const CHIP =
  "inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-[0.8125rem] font-medium tracking-[0.12em] whitespace-nowrap case-menu transition-colors hover:text-gold";
const CHEVRON = "size-3.5 transition-transform motion-reduce:transition-none";
/** The current page (or its group) is drawn in the brand's accent colour on a soft background. */
const chipTone = (active: boolean) => (active ? "bg-accent text-gold" : "text-foreground/85");
/** The fade at each end while the row scrolls further that way. */
const FADE = "pointer-events-none absolute inset-y-0 w-8 from-background to-transparent transition-opacity motion-reduce:transition-none";

interface MobileMenuBarProps {
  /** The phone menu's items, Home first (`mobileNavItems`). */
  items: readonly NavItem[];
  /** next-intl's locale-stripped pathname (or the preview's `currentPath`). */
  pathname: string;
  /** The header's button: the header shows it from `sm`, the bar's end below it. */
  cta: HeaderCta | null;
  /** Hides the bar's language switch where the header already shows one ("md:hidden" for the classic header). */
  languageClassName: string;
  onLocaleSwitch?: (locale: Locale) => void;
  locales?: readonly Locale[];
}

/**
 * The phone menu as a bar (`site.header.mobileMenu: "bar"`, plan 42): the menu's pages in one row under the header
 * that scrolls sideways (a swipe, a trackpad, or the arrow keys once a page in it has the focus). It sits inside the
 * fixed header, so it stays on screen with it. The current page is highlighted and scrolled to the middle. A menu
 * group opens a second row with its pages under the first (a dropdown would be cut off by the scrolling row); Esc
 * closes it. Below `lg` only: from there the desktop menu is in the header.
 */
export function MobileMenuBar({ items, pathname, cta, languageClassName, onLocaleSwitch, locales }: MobileMenuBarProps) {
  const t = useTranslations("nav");
  const baseId = useId();
  const rowRef = useRef<HTMLUListElement>(null);
  const edges = useScrollEdges(rowRef);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Close the open group on navigation: adjust state while rendering, as the desktop menu does.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpenKey(null);
  }

  // The current page's button in the middle of the row, at once (no animation): a long menu would otherwise hide it.
  useEffect(() => {
    const row = rowRef.current;
    const current = row?.querySelector<HTMLElement>("[data-current]");
    if (!row || !current) return;
    row.scrollLeft = current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);

  const groups = items.filter((item): item is Extract<NavItem, { type: "group" }> => item.type === "group");
  const panelId = (group: NavGroup) => `${baseId}-${group.key}`;
  const toggle = (key: string) => setOpenKey((current) => (current === key ? null : key));

  return (
    <nav aria-label={t("mobileNav")} data-mobile-menu="bar" className="border-t border-border lg:hidden">
      <div className="relative">
        <ul
          ref={rowRef}
          className={ROW}
          onKeyDown={(event) => (event.key === "Escape" ? setOpenKey(null) : moveFocusAlongRow(event))}
        >
          {items.map((item) =>
            item.type === "link" ? (
              // The keys are prefixed: a page slug and a group key are unrelated namespaces and may coincide.
              <li key={`link:${item.slug}`} className="shrink-0">
                <PageChip href={item.href} label={item.label} active={isLinkActive(item, pathname)} />
              </li>
            ) : (
              <li key={`group:${item.key}`} className="flex shrink-0 items-center" data-current={isGroupActive(item, pathname) ? "" : undefined}>
                <GroupChip group={item} pathname={pathname} open={openKey === item.key} panelId={panelId(item)} onToggle={() => toggle(item.key)} />
              </li>
            ),
          )}
          {cta ? (
            <li className="shrink-0 sm:hidden">
              <CtaChip cta={cta} />
            </li>
          ) : null}
          {locales === undefined || locales.length > 1 ? (
            <li className={cn("shrink-0", languageClassName)}>
              <LanguageSwitcher touch pathname={pathname} onSwitch={onLocaleSwitch} locales={locales} />
            </li>
          ) : null}
        </ul>
        <span aria-hidden className={cn(FADE, "left-0 bg-linear-to-r", edges.atStart ? "opacity-0" : "opacity-100")} />
        <span aria-hidden className={cn(FADE, "right-0 bg-linear-to-l", edges.atEnd ? "opacity-0" : "opacity-100")} />
      </div>
      {groups.map((group) => (
        <GroupRow key={group.key} group={group} pathname={pathname} open={openKey === group.key} id={panelId(group)} onClose={() => setOpenKey(null)} />
      ))}
    </nav>
  );
}

interface PageChipProps {
  href: string;
  label: string;
  /** The page being shown: marked for screen readers, and the one the row scrolls to (`data-current`). */
  active: boolean;
  /** Drawn highlighted; default `active`. A group's own page is also highlighted while one of its pages is shown. */
  highlighted?: boolean;
  /** The pill's size and shape; default the bar's (`CHIP`). */
  chipClassName?: string;
}

/** A page's pill. */
export function PageChip({ href, label, active, highlighted = active, chipClassName = CHIP }: PageChipProps) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} data-current={active ? "" : undefined} className={cn(chipClassName, chipTone(highlighted))}>
      {label}
    </Link>
  );
}

interface GroupChipProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  panelId: string;
  onToggle: () => void;
  chipClassName?: string;
}

/**
 * A menu group's pill: a button that opens its row of pages. A group with a page of its own (`page`) is that page's
 * pill plus a separate 44 px chevron button, as in the desktop menu.
 */
export function GroupChip({ group, pathname, open, panelId, onToggle, chipClassName = CHIP }: GroupChipProps) {
  const t = useTranslations("nav");
  const highlighted = isGroupActive(group, pathname) || open;
  const tone = chipTone(highlighted);
  const chevron = <ChevronDown aria-hidden className={cn(CHEVRON, open && "rotate-180")} />;
  const disclosure = { type: "button" as const, "aria-expanded": open, "aria-controls": panelId, "data-group-button": group.key, onClick: onToggle };

  if (!group.page) {
    return (
      <button {...disclosure} className={cn(chipClassName, "cursor-pointer", tone)}>
        {group.label}
        {chevron}
      </button>
    );
  }
  return (
    <>
      <PageChip href={group.page.href} label={group.label} active={isLinkActive(group.page, pathname)} highlighted={highlighted} chipClassName={chipClassName} />
      <button {...disclosure} aria-label={t("submenu", { label: group.label })} className={cn("inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full", tone)}>
        {chevron}
      </button>
    </>
  );
}

interface GroupRowProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  id: string;
  onClose: () => void;
  chipClassName?: string;
  /** The row's layout; default the bar's scrolling row. */
  rowClassName?: string;
}

/**
 * A group's pages in a second row under the bar. Always in the HTML (crawlable) and hidden with the `hidden`
 * attribute while closed, like the desktop menu's lists. Esc closes it and puts the focus back on the group's button.
 */
export function GroupRow({ group, pathname, open, id, onClose, chipClassName = CHIP, rowClassName = ROW }: GroupRowProps) {
  function closeOnEscape(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "Escape") {
      moveFocusAlongRow(event);
      return;
    }
    onClose();
    document.querySelector<HTMLElement>(`[data-group-button="${CSS.escape(group.key)}"]`)?.focus();
  }

  return (
    <ul
      id={id}
      hidden={!open}
      onKeyDown={closeOnEscape}
      className={cn(rowClassName, "border-t border-border motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150")}
    >
      {group.children.map((child) => (
        <li key={child.slug} className="shrink-0">
          <PageChip href={child.href} label={child.label} active={isLinkActive(child, pathname)} chipClassName={chipClassName} />
        </li>
      ))}
    </ul>
  );
}

/** The header's button at the end of the bar, in the brand's button colours. An external link opens in a new tab. */
export function CtaChip({ cta, chipClassName = CHIP }: { cta: HeaderCta; chipClassName?: string }) {
  const className = cn(chipClassName, "bg-primary text-primary-foreground hover:bg-primary/80 hover:text-primary-foreground");
  const tCommon = useTranslations("common");
  if (cta.external) {
    return (
      <a href={cta.href} target="_blank" rel="noopener noreferrer" className={className}>
        {cta.label}
        <NewTabNotice notice={tCommon("opensInNewTab")} />
      </a>
    );
  }
  return (
    <Link href={cta.href} className={className}>
      {cta.label}
    </Link>
  );
}

/** The arrow keys, Home and End move the focus along the row's links and buttons (the browser scrolls to it). */
export function moveFocusAlongRow(event: KeyboardEvent<HTMLElement>) {
  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>("a, button")];
  const index = controls.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  const next = rowFocusIndex(event.key, index, controls.length);
  if (next === null) return;
  event.preventDefault();
  controls[next].focus();
}

/**
 * Whether the row is scrolled to its start and to its end, for the fades. Both true on the server and until the
 * row is measured, so the HTML draws no fade.
 */
function useScrollEdges(rowRef: RefObject<HTMLElement | null>): { atStart: boolean; atEnd: boolean } {
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      // 1 px of slack: a zoomed page reports fractional scroll positions.
      const atStart = row.scrollLeft <= 1;
      const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges((before) => (before.atStart === atStart && before.atEnd === atEnd ? before : { atStart, atEnd }));
    };
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => {
      row.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [rowRef]);

  return edges;
}
