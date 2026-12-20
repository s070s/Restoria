"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ComponentProps, Fragment, type KeyboardEvent, useEffect, useId, useLayoutEffect, useReducer, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cx } from "@/lib/class-names";
import type { NavGroup, NavItem } from "@/lib/nav";
import { isGroupActive, isLinkActive } from "@/lib/nav-active";
import { CLOSE_DELAY_MS, MENU_CLOSED, menuReducer, OPEN_DELAY_MS, type MenuEvent } from "@/lib/nav-menu";

/** The look every top-level label shares. 14 px at a 16 px root (audit I30, «nav labels ≥ 14 px»); the tracking
 *  went from .18em to .12em and the gaps from 7/6 to 5 below xl so the larger labels take about the room the old
 *  ones did at 1024 px. `py-1 -my-1` makes the 20 px line a 28 px tap target (WCAG 2.5.8 asks 24 px) while the
 *  negative margin keeps the row exactly as it looks (live test 2026-10-07). */
const NAV_LABEL = "-my-1 py-1 text-sm font-medium tracking-[0.12em] case-menu transition-colors hover:text-gold";
/** `whitespace-nowrap`: a menu, flat or grouped, must never wrap a label onto two lines. A label that wraps squeezes the
 *  menu narrower instead of overflowing the header row, so `navbar.tsx` would never see that the row is too full
 *  (RS-HEADER-POLISH: «Ο / ΙΑΤΡΟΣ» at 1280 px); with no wrap the row overflows and collapses to the hamburger. */
const TOP_ITEM = `${NAV_LABEL} whitespace-nowrap`;
/**
 * The spread menu (the centred header): a spacer sits between two items, before the first and after the last, and takes an
 * equal share of the free room, from the menu's minimum gap (`w-5`, `xl:w-7` for the flat menu, as `gap-5` and `xl:gap-7`
 * were) up to `max-w-16` (4 rem). The nav fills the room between the brand and the right-hand group and centres its items,
 * so what is left once every spacer is at the cap is shared equally at both ends. A `width` counts in every engine's
 * minimum width of the nav (the row measures the menu at that gap, so spreading never hides an overflow); a `flex-basis`
 * does not (Firefox and WebKit shrink the nav to the labels and the minimums spill out), so no `basis-*` here. `shrink-0`
 * keeps the width. The two OUTER spacers are 1 rem smaller (`w-1`, `xl:w-3`, `max-w-12`): the row's own 1 rem gap
 * (`gap-4`) lies beside them, so the outer gap equals the inner one. Literals, for Tailwind's scanner.
 */
const SPREAD_SPACER_FLAT = "w-5 shrink-0 grow max-w-16 xl:w-7";
const SPREAD_SPACER_GROUPED = "w-5 shrink-0 grow max-w-16";
const SPREAD_SPACER_OUTER_FLAT = "w-1 shrink-0 grow max-w-12 xl:w-3";
const SPREAD_SPACER_OUTER_GROUPED = "w-1 shrink-0 grow max-w-12";
/** How far a group's panel keeps from the screen's edge (px): `max-w-[calc(100vw-3rem)]` leaves 24 px each side. */
const PANEL_SCREEN_MARGIN_PX = 24;
/** A group's chevron, which turns over while its list is open. */
const CHEVRON = "size-3.5 transition-transform motion-reduce:transition-none";

interface DesktopNavProps {
  items: readonly NavItem[];
  /** next-intl's locale-stripped pathname (or the preview's `currentPath`). */
  pathname: string;
  /** Localized accessible name of the `<nav>` landmark. */
  ariaLabel: string;
  /** The header's row cannot hold this menu (`navbar.tsx` measures it): hidden at every width, the sheet takes over. */
  collapsed?: boolean;
  /** The centred header: the items are spread evenly over the room between the brand and the right-hand group. */
  spread?: boolean;
}

/**
 * The header's inline menu, from `lg` up (below it the sheet takes over).
 *
 * Pattern: WAI-ARIA APG "Disclosure Navigation Menu" — each group is a `<button aria-expanded
 * aria-controls>` beside a `<ul>` of ordinary links. Not `role="menu"` (an application-menu widget: it
 * promises arrow-key roving and typeahead, and screen readers leave browse mode, which skips the links'
 * normal semantics) and not Radix NavigationMenu (+6.6 KB gz in the always-loaded layout chunk for a
 * viewport/indicator we never draw).
 *
 * A menu with NO groups renders the flat markup navbar.tsx had before groups existed — its sizes those of plan 36
 * WP2, its `aria-label` the page's language since SITE-007 — and `desktop-nav.test.ts` pins it with a golden string.
 */
export function DesktopNav({ items, pathname, ariaLabel, collapsed = false, spread = false }: DesktopNavProps) {
  const [menu, dispatch] = useReducer(menuReducer, MENU_CLOSED);
  // Close on navigation: adjust state while rendering (React's documented alternative to an effect that
  // resets state when a value changes — no frame with a stale open menu).
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    dispatch({ type: "close" });
  }
  const rootRef = useRef<HTMLElement>(null);
  const isOpen = menu.openKey !== null;

  // A press outside the whole menu closes it (also covers Safari and Firefox on macOS, where clicking a
  // button does not focus it, so the blur handler alone would miss it).
  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) dispatch({ type: "close" });
    };
    // Escape anywhere closes a card opened by mouse hover too, while focus is still outside the menu (WCAG 1.4.13:
    // content shown on hover can be dismissed without moving the pointer). Inside a group its own handler runs first.
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") dispatch({ type: "close" });
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  if (!items.some((item) => item.type === "group")) {
    return <DesktopNavFlat items={items} pathname={pathname} ariaLabel={ariaLabel} collapsed={collapsed} spread={spread} />;
  }

  return (
    <DesktopNavGrouped
      rootRef={rootRef}
      items={items}
      pathname={pathname}
      ariaLabel={ariaLabel}
      collapsed={collapsed}
      spread={spread}
      openKey={menu.openKey}
      dispatch={dispatch}
    />
  );
}

interface DesktopNavFlatProps {
  items: readonly NavItem[];
  pathname: string;
  ariaLabel: string;
  collapsed: boolean;
  spread: boolean;
}

/** The menu with no groups: plain links in the nav landmark, the legacy markup a site without groups keeps. */
function DesktopNavFlat({ items, pathname, ariaLabel, collapsed, spread }: DesktopNavFlatProps) {
  const navClass = spread ? "hidden items-center justify-center lg:flex lg:flex-1" : "hidden items-center gap-5 lg:flex xl:gap-7";
  return (
    <nav className={collapsed ? "hidden" : navClass} aria-label={ariaLabel}>
      {items.map((item, index) =>
        item.type === "link" ? (
          <Fragment key={item.slug}>
            {spread ? <span aria-hidden className={index === 0 ? SPREAD_SPACER_OUTER_FLAT : SPREAD_SPACER_FLAT} /> : null}
            <Link
              href={item.href}
              aria-current={isLinkActive(item, pathname) ? "page" : undefined}
              className={cx(TOP_ITEM, isLinkActive(item, pathname) ? "text-gold" : "text-foreground/85")}
            >
              {item.label}
            </Link>
          </Fragment>
        ) : null,
      )}
      {spread ? <span aria-hidden className={SPREAD_SPACER_OUTER_FLAT} /> : null}
    </nav>
  );
}

interface DesktopNavGroupedProps {
  rootRef: ComponentProps<"nav">["ref"];
  items: readonly NavItem[];
  pathname: string;
  ariaLabel: string;
  collapsed: boolean;
  spread: boolean;
  /** The key of the group whose list is open, or null. */
  openKey: string | null;
  dispatch: (event: MenuEvent) => void;
}

/** The menu with groups: a list of links and group disclosures, spread evenly when `spread` is set. */
function DesktopNavGrouped({ rootRef, items, pathname, ariaLabel, collapsed, spread, openKey, dispatch }: DesktopNavGroupedProps) {
  return (
    // `self-stretch` makes the nav as tall as the header row, and flex stretch (no percentage heights) carries that
    // height down to every <li>: a group's card is `top-full` of its <li>, i.e. the bottom of the header bar.
    <nav
      ref={rootRef}
      className={collapsed ? "hidden" : cx("hidden self-stretch lg:flex", spread && "lg:flex-1")}
      aria-label={ariaLabel}
    >
      {/* gap-5 at every width (the flat menu widens to gap-7 from xl): a grouped menu is the wider one, and at
          gap-7 it left a two-line brand name no room from 1280 px up. Spread: the gap is the spacers' (SPREAD_SPACER_GROUPED). */}
      <ul className={spread ? "flex flex-1 justify-center" : "flex gap-5"}>
        {items.map((item, index) => {
          const spacer = spread ? (
            <li aria-hidden role="presentation" className={index === 0 ? SPREAD_SPACER_OUTER_GROUPED : SPREAD_SPACER_GROUPED} />
          ) : null;
          return item.type === "link" ? (
            // The keys are prefixed: a page slug and a group key are unrelated namespaces and may coincide.
            <Fragment key={`link:${item.slug}`}>
              {spacer}
              <li className="flex items-center">
                <Link
                  href={item.href}
                  aria-current={isLinkActive(item, pathname) ? "page" : undefined}
                  className={cx(TOP_ITEM, isLinkActive(item, pathname) ? "text-gold" : "text-foreground/85")}
                >
                  {item.label}
                </Link>
              </li>
            </Fragment>
          ) : (
            <Fragment key={`group:${item.key}`}>
              {spacer}
              <DesktopGroup group={item} pathname={pathname} open={openKey === item.key} dispatch={dispatch} />
            </Fragment>
          );
        })}
        {spread ? <li aria-hidden role="presentation" className={SPREAD_SPACER_OUTER_GROUPED} /> : null}
      </ul>
    </nav>
  );
}

interface DesktopGroupProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  dispatch: (event: MenuEvent) => void;
}

function DesktopGroup({ group, pathname, open, dispatch }: DesktopGroupProps) {
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLUListElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const itemRef = useRef<HTMLLIElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [alignEnd, setAlignEnd] = useState(false);
  const active = isGroupActive(group, pathname);

  // A pending open/close timer must not outlive the component.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // The panel is as wide as its longest label (capped to the screen) and hangs from the group's left edge; one that would
  // pass the screen's right edge (less a margin) hangs from the group's right edge instead, when that keeps it on screen
  // (RS-HEADER-POLISH). Measured before paint, from the group's own position, so it does not depend on the current side,
  // and again while the panel is open when the window is resized. Neither side keeping the margin: the side with more room.
  // The screen's width is `clientWidth` (without a scrollbar), the edge the panel must stay clear of.
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const item = itemRef.current;
      const wrapper = wrapperRef.current;
      if (!item || !wrapper) return;
      const itemBox = item.getBoundingClientRect();
      const width = wrapper.offsetWidth;
      const overRightPx = itemBox.left + width - (document.documentElement.clientWidth - PANEL_SCREEN_MARGIN_PX);
      const overLeftPx = PANEL_SCREEN_MARGIN_PX - (itemBox.right - width);
      const passesRight = overRightPx > 0;
      const fitsLeftOfEnd = overLeftPx <= 0;
      setAlignEnd(passesRight && (fitsLeftOfEnd || overLeftPx < overRightPx));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  function toggle() {
    window.clearTimeout(timer.current);
    dispatch({ type: "toggle", key: group.key });
  }

  // ArrowDown on the button opens the list and moves to its first link.
  function openOnArrowDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    window.clearTimeout(timer.current);
    dispatch({ type: "open", key: group.key });
    window.requestAnimationFrame(() => panelRef.current?.querySelector("a")?.focus());
  }

  return (
    <li
      ref={itemRef}
      data-nav-group={group.key}
      // Stretched to the full row height (flex stretch), so the card's `top-full` is the bottom of the header bar,
      // not of the label.
      className="relative flex items-center"
      // Hover-intent for a real mouse only: touch and pen have no hover, they tap the button (a hybrid laptop's
      // touch screen reports `pointerType: "touch"`). The reducer ignores a stale timer (a group pinned or closed
      // meanwhile), so the handlers stay one-liners.
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        window.clearTimeout(timer.current);
        if (!open) timer.current = window.setTimeout(() => dispatch({ type: "hover-open", key: group.key }), OPEN_DELAY_MS);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        window.clearTimeout(timer.current);
        if (open) timer.current = window.setTimeout(() => dispatch({ type: "hover-close", key: group.key }), CLOSE_DELAY_MS);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          dispatch({ type: "close", key: group.key });
          buttonRef.current?.focus();
        }
      }}
      // Focus left the whole group (Tab past the last link, Shift+Tab back, or a click elsewhere): close.
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          dispatch({ type: "close", key: group.key });
        }
      }}
    >
      <DesktopGroupLabel
        group={group}
        pathname={pathname}
        open={open}
        active={active}
        panelId={panelId}
        buttonRef={buttonRef}
        onToggle={toggle}
        onKeyDown={openOnArrowDown}
      />
      <DesktopGroupPanel group={group} pathname={pathname} open={open} alignEnd={alignEnd} panelId={panelId} wrapperRef={wrapperRef} panelRef={panelRef} />
    </li>
  );
}

interface DesktopGroupLabelProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  active: boolean;
  panelId: string;
  buttonRef: ComponentProps<"button">["ref"];
  onToggle: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

/** What opens a group: its label as a button, or (a group with a page) a link plus a chevron button. */
function DesktopGroupLabel({ group, pathname, open, active, panelId, buttonRef, onToggle, onKeyDown }: DesktopGroupLabelProps) {
  const t = useTranslations("nav");
  return group.page ? (
    // The group has a page (`site.header.groups[].page`): APG "Disclosure Navigation Menu with Top-Level
    // Links" — the label is an ordinary link to that page, and a separate chevron button (named for screen
    // readers, 24 px target) opens the list. Same keys on the button as below.
    <>
      <Link
        href={group.page.href}
        aria-current={isLinkActive(group.page, pathname) ? "page" : undefined}
        className={cx(TOP_ITEM, active || open ? "text-gold" : "text-foreground/85")}
      >
        {group.label}
      </Link>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("submenu", { label: group.label })}
        onClick={onToggle}
        onKeyDown={onKeyDown}
        className={cx(
          "ml-0.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors hover:text-gold",
          active || open ? "text-gold" : "text-foreground/85",
        )}
      >
        <ChevronDown aria-hidden className={cx(CHEVRON, open && "rotate-180")} />
      </button>
    </>
  ) : (
    <button
      ref={buttonRef}
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      onKeyDown={onKeyDown}
      className={cx(
        TOP_ITEM,
        "inline-flex cursor-pointer items-center gap-1.5",
        active || open ? "text-gold" : "text-foreground/85",
      )}
    >
      {group.label}
      <ChevronDown aria-hidden className={cx(CHEVRON, open && "rotate-180")} />
    </button>
  );
}

interface DesktopGroupPanelProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  alignEnd: boolean;
  panelId: string;
  wrapperRef: ComponentProps<"div">["ref"];
  panelRef: ComponentProps<"ul">["ref"];
}

/** A group's card: the list of its pages, in the static HTML and hidden until the group opens. */
function DesktopGroupPanel({ group, pathname, open, alignEnd, panelId, wrapperRef, panelRef }: DesktopGroupPanelProps) {
  return (
    // Always in the static HTML (crawlable), hidden with the `hidden` attribute: display:none takes it out
    // of the accessibility tree, the tab order and next/link's viewport prefetch until it opens. `pt-2` is
    // the hover bridge between the button and the card; a press on the wrapper's padding must not blur the
    // group (a link click still navigates).
    <div
      id={panelId}
      ref={wrapperRef}
      hidden={!open}
      className={cx("absolute top-full", alignEnd ? "right-0" : "left-0", "z-50 pt-2")}
      onMouseDown={(event) => event.preventDefault()}
    >
      <ul
        ref={panelRef}
        className="max-h-[calc(100dvh-6rem)] w-max max-w-[calc(100vw-3rem)] min-w-56 overflow-y-auto rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150"
      >
        {group.children.map((child) => {
          const here = isLinkActive(child, pathname);
          return (
            <li key={child.slug}>
              <Link
                href={child.href}
                aria-current={here ? "page" : undefined}
                className={cx(
                  "block rounded-md px-3 py-2 text-[0.95rem] leading-snug whitespace-nowrap transition-colors hover:bg-accent hover:text-gold",
                  here ? "text-gold" : "text-foreground",
                )}
              >
                {child.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
