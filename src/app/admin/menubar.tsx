"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { closedMenu, isMenuOpen, menuKey, openMenu, type MenuItemKind, type MenuModel, type MenuState } from "@/lib/menu-nav";
import { menuShift } from "@/lib/menu-placement";
import { ui } from "@/lib/ui-text";
import { KeyCaps } from "./ui-kit/key-caps";
import { Tooltip } from "./ui-kit/tooltip";

// The pure horizontal placement lives in `lib/menu-placement.ts`; re-exported for the menu tests.
export { menuShift };

/**
 * The editor's menus (plan 34, DESIGN §4.2): the `MenuButton` — «Περισσότερα» (⋯) in the task bar and on the
 * dashboard (plan 62 Phase 5: the old menubar Αρχείο · Επεξεργασία · Προβολή · Βοήθεια is gone), an outline row's ⋮⋮
 * handle — drawn from plain data and following the WAI-ARIA APG «Menu Button» pattern. The keyboard is
 * `menu-nav.ts`'s pure state machine; this file only renders its state, moves focus where it says and runs the
 * chosen command.
 *
 * - Roles: the button (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls`) → `menu` →
 *   `menuitem` / `menuitemradio` / `menuitemcheckbox` (`aria-checked`), `separator`, and a named `group`
 *   around the items of one set (`MenuCommand.group`), so each radio set is announced as a set.
 * - A disabled item carries `aria-disabled="true"`: it stays focusable (a keyboard user can still read it) and
 *   activating it does nothing.
 * - A shortcut is shown as text («Ctrl+S», hidden from assistive technology) and announced through
 *   `aria-keyshortcuts` in ARIA key names («Control+S») — see `ariaKeyShortcuts()` in `editor-shortcuts.ts`.
 * - Menus are always in the DOM (`hidden` while closed), so `aria-controls` always points at something.
 * - The menu button is a real button, so Enter and Space open it through the native click
 *   (as a pointer or a screen reader's activation does) and focus lands on the first item. Menu items are
 *   `<li>`s with no native activation: keys go through `menuKey`, pointers and assistive technology through
 *   `click`, so nothing runs twice.
 * - Running a command first closes the menu and puts focus back on the menu button, then
 *   calls it — so a dialog it opens remembers that element and returns focus to it when it closes.
 * - Keys a menu consumed do not bubble on: Esc in a row's menu must not also deselect the section.
 */

/** A shortcut as the menu shows it («Ctrl+S» / «⌘S») and as `aria-keyshortcuts` names it («Control+S» / «Meta+S»). */
export interface MenuShortcut {
  text: string;
  aria: string;
}

export interface MenuCommand {
  label: string;
  onSelect: () => void;
  /** `item` (default) → `menuitem`; `radio` → `menuitemradio`; `checkbox` → `menuitemcheckbox`. */
  kind?: MenuItemKind;
  /** Radio and checkbox items: whether it is on (`aria-checked`). */
  checked?: boolean;
  /** `aria-disabled="true"`: focusable, not runnable. */
  disabled?: boolean;
  /** A command that deletes: drawn in the danger colour (UXF-28). */
  danger?: boolean;
  shortcut?: MenuShortcut;
  /** A short line under the label (what the item does); read as the item's description, not as part of its name. */
  hint?: string;
  /** Draws a separator above this item (between groups, e.g. before a radio group). */
  separatorBefore?: boolean;
  /**
   * The accessible name of the set this item belongs to (e.g. «Συσκευή προεπισκόπησης» for Υπολογιστής / Tablet /
   * Κινητό): consecutive items with the same `group` are wrapped in one `role="group"`, so a screen reader
   * announces a menu's radio items as a set of their own rather than one list with every other item.
   */
  group?: string;
  /** React key when two items could share a label; defaults to the label. */
  id?: string;
  /** A visible heading drawn above this item (the first of a group, e.g. «Ιστότοπος»); it replaces the separator. */
  heading?: string;
  /** Left out of a menu that is drawn, still listed by the command search (Ctrl K) — the command has a control of its own. */
  paletteOnly?: boolean;
}

export interface MenuDef {
  label: string;
  items: readonly MenuCommand[];
}

/**
 * The box (viewport px) an open menu can be seen in: the viewport, cut down by every scroll container around it
 * — the sidebar that scrolls the outline clips a row's ⋮⋮ menu at its own edges, not at the window's
 * (`visibleBox`). A number stands for a whole viewport that wide (`menuShift`) or tall (`menuPlacement`).
 */
interface MenuBounds {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** The gap (px) between a menu and its trigger (`.admin-menu`'s `calc(100% + 4px)`). */
const MENU_GAP = 4;

/** The gap (px) kept between a menu and the window's edge (`menuShift`, `menuPlacement`'s default `margin`). */
const VIEWPORT_MARGIN = 8;

/** How far (px) a menu put on the window may be from where it was put before an ancestor is blamed (`placeEscaped`). */
const LANDING_TOLERANCE = 1;

/**
 * Where a menu opens vertically. `up` when it would run past the bottom of `bounds` (`margin` px inside a
 * viewport `bounds` px tall, or inside the box the menu can be seen in) opening below its trigger and there is
 * more room above the trigger than below it — an outline row's ⋮⋮ menu near the bottom of the sidebar.
 * `maxHeight` (px) when even the chosen side is too short, so the menu scrolls instead of being cut off; else
 * `null`. `menu` is the menu's box when opened below, `trigger` the box it hangs from.
 */
export function menuPlacement(
  menu: { bottom: number; height: number },
  trigger: { top: number; bottom: number },
  bounds: number | Pick<MenuBounds, "top" | "bottom">,
  margin = 8,
): { up: boolean; maxHeight: number | null } {
  const { top, bottom } = typeof bounds === "number" ? { top: 0, bottom: bounds } : bounds;
  const below = bottom - margin - trigger.bottom - MENU_GAP;
  const above = trigger.top - (top + margin) - MENU_GAP;
  const up = menu.bottom > bottom - margin && above > below;
  const room = Math.max(0, up ? above : below);
  return { up, maxHeight: menu.height > room ? room : null };
}

/**
 * The part of the viewport `menu` can be seen in: the viewport, cut to the inner box (inside borders and
 * scrollbars) of every ancestor that clips its overflow — `overflow: auto | scroll | hidden | clip` on either
 * axis clips both.
 */
function visibleBox(menu: HTMLElement): MenuBounds {
  const box = { top: 0, bottom: document.documentElement.clientHeight, left: 0, right: document.documentElement.clientWidth };
  for (let node = menu.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const rect = node.getBoundingClientRect();
    const top = rect.top + node.clientTop;
    const left = rect.left + node.clientLeft;
    box.top = Math.max(box.top, top);
    box.bottom = Math.min(box.bottom, top + node.clientHeight);
    box.left = Math.max(box.left, left);
    box.right = Math.min(box.right, left + node.clientWidth);
  }
  return box;
}

/**
 * The least height (px) of a menu a clipping ancestor may leave visible before the menu leaves it: about five rows.
 * A sidebar that scrolls the outline leaves a row's menu plenty; the page tabs' strip is one row high and leaves none.
 */
const MIN_CLIPPED_MENU = 160;

/**
 * Whether a menu of `menuHeight` px that a clipping ancestor cuts down to `shownHeight` (`menuPlacement`'s
 * `maxHeight`, `null` = not cut) shows too little to use, so it must escape the clip (`placeEscaped`).
 */
export function menuNeedsEscape(menuHeight: number, shownHeight: number | null): boolean {
  return shownHeight !== null && shownHeight < Math.min(menuHeight, MIN_CLIPPED_MENU);
}

/** Undoes everything `placeMenu` set, so the menu is measured where the stylesheet puts it. */
function resetPlacement(menu: HTMLElement) {
  menu.style.translate = "";
  menu.style.maxHeight = "";
  menu.style.position = "";
  menu.style.top = "";
  menu.style.bottom = "";
  menu.style.left = "";
  menu.style.right = "";
  menu.removeAttribute("data-placement");
}

/**
 * Puts a menu that a clipping ancestor would cut off on the window instead (`position: fixed` ignores the
 * ancestor's overflow), hanging from its trigger: under it, or above it when there is more room above, with the
 * menu's own left edge (so a right-aligned menu stays right-aligned), kept inside the window. `rect` is the
 * menu's box at its natural place. Returns whether the menu landed where it was put: an ancestor with a
 * transform, filter or containment makes `fixed` relative to itself, not the window, and then the menu goes
 * back to its old place (`false`), cut off there as before rather than somewhere unrelated.
 */
function placeEscaped(menu: HTMLElement, rect: DOMRect, trigger: DOMRect): boolean {
  const viewport: MenuBounds = { top: 0, bottom: document.documentElement.clientHeight, left: 0, right: document.documentElement.clientWidth };
  const { up, maxHeight } = menuPlacement(rect, trigger, viewport);
  const left = Math.max(VIEWPORT_MARGIN, rect.left + menuShift(rect, viewport));
  menu.style.position = "fixed";
  menu.style.left = `${left}px`;
  menu.style.right = "auto";
  // Placed from the top either way: on a phone the layout height (`clientHeight`) and the window's can differ while the
  // address bar hides, so a `bottom` offset could land elsewhere and send the menu back to the cut-off place.
  const height = maxHeight !== null ? Math.min(rect.height, maxHeight) : rect.height;
  menu.style.top = `${up ? trigger.top - MENU_GAP - height : trigger.bottom + MENU_GAP}px`;
  menu.style.bottom = "auto";
  if (up) menu.setAttribute("data-placement", "up");
  if (maxHeight !== null) menu.style.maxHeight = `${maxHeight}px`;
  const landed = menu.getBoundingClientRect();
  const verticalMiss = up ? landed.bottom - (trigger.top - MENU_GAP) : landed.top - (trigger.bottom + MENU_GAP);
  if (Math.abs(landed.left - left) <= LANDING_TOLERANCE && Math.abs(verticalMiss) <= LANDING_TOLERANCE) return true;
  resetPlacement(menu);
  return false;
}

/** Whether the menu's button is wholly out of sight: scrolled out of the window or out of its scrolling strip. */
function triggerOutOfSight(menu: HTMLElement): boolean {
  const trigger = menu.parentElement?.getBoundingClientRect();
  if (!trigger) return false;
  const visible = visibleBox(menu);
  return trigger.bottom <= visible.top || trigger.top >= visible.bottom || trigger.right <= visible.left || trigger.left >= visible.right;
}

/**
 * Places an open menu: opens upward or scrolls inside when it is too tall, shifts sideways to stay inside both
 * edges, all inside the box it can be seen in (`visibleBox`) — or, when that box leaves too little of it
 * (`menuNeedsEscape`), on the window (`placeEscaped`). Returns whether it left its clipping ancestor.
 */
function placeMenu(menu: HTMLElement): boolean {
  resetPlacement(menu);
  const rect = menu.getBoundingClientRect();
  const trigger = menu.parentElement?.getBoundingClientRect();
  const bounds = visibleBox(menu);
  if (trigger) {
    const { up, maxHeight } = menuPlacement(rect, trigger, bounds);
    if (menuNeedsEscape(rect.height, maxHeight) && placeEscaped(menu, rect, trigger)) return true;
    if (up) menu.setAttribute("data-placement", "up");
    if (maxHeight !== null) menu.style.maxHeight = `${maxHeight}px`;
  }
  const shift = menuShift(rect, bounds);
  if (shift) menu.style.translate = `${shift}px 0`;
  return false;
}

function itemRole(kind: MenuItemKind | undefined): "menuitem" | "menuitemradio" | "menuitemcheckbox" {
  return kind === "radio" ? "menuitemradio" : kind === "checkbox" ? "menuitemcheckbox" : "menuitem";
}

/**
 * A command as it is shown: its label and its set's name in the interface language (`ui()`, plan 39 W3). Every
 * menu passes through here, so a menu's Greek labels need only their English entries, not a `ui()` of their own.
 */
function shownCommand(command: MenuCommand): MenuCommand {
  return {
    ...command,
    label: ui(command.label),
    hint: command.hint === undefined ? undefined : ui(command.hint),
    heading: command.heading === undefined ? undefined : ui(command.heading),
    group: command.group === undefined ? undefined : ui(command.group),
  };
}

/** The keyboard's model of one menu button: its one menu, never a bar. */
function menuModel(label: string, items: readonly MenuCommand[]): MenuModel {
  return { tops: [label], bar: false, menus: [items.map(({ label: itemLabel, disabled, kind }) => ({ label: itemLabel, disabled, kind }))] };
}

/** The menu state plus where focus should go after the next render (`item` needs the menu shown first). */
interface Nav {
  menu: MenuState;
  focus: "item" | "none";
}

const CLOSED: Nav = { menu: closedMenu(0), focus: "none" };

/** What a closed lazy menu button draws (`MenuButton`). */
const NO_ITEMS: readonly MenuCommand[] = [];

/** The menu button's state, the item focus after render, closing on an outside press, keeping the open menu on screen. */
function useMenuNav(root: React.RefObject<HTMLElement | null>) {
  const [nav, setNav] = useState<Nav>(CLOSED);
  const open = isMenuOpen(nav.menu);

  useEffect(() => {
    if (nav.focus !== "item") return;
    root.current?.querySelector<HTMLElement>(`[data-menu="${nav.menu.top}"] [data-menu-item="${nav.menu.item}"]`)?.focus();
  }, [nav, root]);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = root.current?.querySelector<HTMLElement>(`[data-menu="${nav.menu.top}"]`);
    if (!menu) return;
    if (!placeMenu(menu)) return;
    // A menu on the window does not move with its trigger: place it again when anything scrolls or the window
    // resizes (a scroll inside the menu itself, through its own items, is not one). Once the trigger is out of
    // sight the menu would hang in the air: it closes, the focus (if it was in the menu) going back to the trigger.
    const follow = (event: Event) => {
      if (event.target instanceof Node && menu.contains(event.target)) return;
      if (!triggerOutOfSight(menu)) {
        placeMenu(menu);
        return;
      }
      if (menu.contains(document.activeElement)) root.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
      setNav((current) => ({ menu: closedMenu(current.menu.top), focus: "none" }));
    };
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open, nav.menu.top, root]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setNav((current) => ({ menu: closedMenu(current.menu.top), focus: "none" }));
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, root]);

  return { nav, setNav, open };
}

/** One group of radio or checkbox commands: the list item that holds its labelled group list. */
function MenuListGroup({ name, items }: { name: string; items: ReactNode[] }) {
  return (
    <li role="none">
      <ul role="group" aria-label={name} className="admin-menu-group">
        {items}
      </ul>
    </li>
  );
}

/** One command row of a menu: the check mark column, the label with its hint, and the shortcut keys. */
function MenuListItem({
  item,
  kind,
  index,
  hintId,
  toggles,
  active,
  onActivate,
  onHover,
}: {
  item: MenuCommand;
  kind: MenuItemKind;
  index: number;
  hintId: string | undefined;
  toggles: boolean;
  active: boolean;
  onActivate: (item: number) => void;
  onHover: (item: number) => void;
}) {
  return (
    <li
      role={itemRole(kind)}
      tabIndex={-1}
      className="admin-menu-item"
      aria-checked={kind === "item" ? undefined : item.checked === true}
      aria-disabled={item.disabled ? "true" : undefined}
      data-danger={item.danger ? "true" : undefined}
      aria-keyshortcuts={item.shortcut?.aria}
      aria-describedby={hintId}
      data-menu-item={index}
      data-active={active ? "true" : undefined}
      onClick={() => onActivate(index)}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") onHover(index);
      }}
    >
      {toggles ? (
        <span className="admin-menu-check" aria-hidden="true">
          {item.checked ? "✓" : ""}
        </span>
      ) : null}
      <span className="admin-menu-label">
        {item.label}
        {/* Hidden from the name (it would be read twice), still read through `aria-describedby`. */}
        {item.hint ? (
          <span id={hintId} className="admin-menu-hint" aria-hidden="true">
            {item.hint}
          </span>
        ) : null}
      </span>
      {item.shortcut ? <KeyCaps shortcut={item.shortcut.text} className="kit-keycaps-menu" /> : null}
    </li>
  );
}

function MenuList({
  id,
  labelledBy,
  index,
  items,
  open,
  activeItem,
  onActivate,
  onHover,
  menuClassName,
}: {
  id: string;
  labelledBy: string;
  menuClassName?: string;
  index: number;
  items: readonly MenuCommand[];
  open: boolean;
  activeItem: number;
  onActivate: (item: number) => void;
  onHover: (item: number) => void;
}) {
  const toggles = items.some((item) => item.kind === "radio" || item.kind === "checkbox");
  const rows: ReactNode[] = [];
  // The open `role="group"` (APG: `<li role="none"><ul role="group" aria-label>`), filled while items share it.
  let set: { name: string; key: string; items: ReactNode[] } | null = null;
  const closeSet = () => {
    if (!set) return;
    rows.push(<MenuListGroup key={set.key} name={set.name} items={set.items} />);
    set = null;
  };
  items.forEach((item, i) => {
    const key = item.id ?? item.label;
    if ((set && set.name !== item.group) || (item.separatorBefore && i > 0) || item.heading) closeSet();
    // A heading marks the start of a group by itself, so it takes the separator's place.
    if (item.heading) rows.push(<li key={`${key}-heading`} role="presentation" aria-hidden="true" className="admin-menu-heading">{item.heading}</li>);
    else if (item.separatorBefore && i > 0) rows.push(<li key={`${key}-separator`} role="separator" className="admin-menu-separator" />);
    if (item.group && !set) set = { name: item.group, key: `${key}-group`, items: [] };
    const kind = item.kind ?? "item";
    const hintId = item.hint ? `${id}-hint-${i}` : undefined;
    (set ? set.items : rows).push(
      <MenuListItem
        key={key}
        item={item}
        kind={kind}
        index={i}
        hintId={hintId}
        toggles={toggles}
        active={open && activeItem === i}
        onActivate={onActivate}
        onHover={onHover}
      />,
    );
  });
  closeSet();
  return (
    // Pressing inside the menu must not move focus to <body> (which would close it): focus is managed here.
    <ul id={id} role="menu" aria-labelledby={labelledBy} className={menuClassName ? `admin-menu ${menuClassName}` : "admin-menu"} hidden={!open} data-menu={index} onMouseDown={(event) => event.preventDefault()}>
      {rows}
    </ul>
  );
}

/**
 * The runs `menuKey` would do for `event`, applied: state, focus, the command. Enter and Space on a closed
 * top item or menu button are left to the native click. `focusTop` focuses top item `top` right away (it is
 * always rendered), before a command runs.
 */
function handleMenuKey(
  event: KeyboardEvent,
  nav: Nav,
  model: MenuModel,
  setNav: (next: Nav) => void,
  focusTop: (top: number) => void,
  run: (top: number, item: number) => void,
) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (!isMenuOpen(nav.menu) && (event.key === "Enter" || event.key === " ")) return;
  const result = menuKey(nav.menu, event.key, model);
  if (result.handled) {
    event.preventDefault();
    event.stopPropagation();
  }
  const changed = result.state.top !== nav.menu.top || result.state.item !== nav.menu.item;
  if (!changed && !result.handled && result.focus !== "none") return;
  if (result.focus === "top") focusTop(result.state.top);
  setNav({ menu: result.state, focus: result.focus === "item" ? "item" : "none" });
  if (result.activate) run(result.activate.top, result.activate.item);
}

/** Attributes the caller may put on a menu button's `<button>` — e.g. `usePointerReorder`'s handle props, a `data-*` key. */
type MenuTriggerProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "type" | "id" | "className" | "aria-haspopup" | "aria-expanded" | "aria-controls" | "aria-label" | "children"
> & { [data: `data-${string}`]: string | number | undefined };

/** The button element of a menu button: its accessible name, and the menu it opens and controls. */
function MenuButtonTrigger({
  label,
  tooltip,
  triggerProps,
  triggerId,
  menuId,
  className,
  open,
  onClick,
  children,
}: {
  label: string;
  tooltip: boolean;
  triggerProps?: MenuTriggerProps;
  triggerId: string;
  menuId: string;
  className: string;
  open: boolean;
  onClick: NonNullable<ButtonHTMLAttributes<HTMLButtonElement>["onClick"]>;
  children?: ReactNode;
}) {
  return (
    <button
      title={tooltip ? undefined : label}
      {...triggerProps}
      type="button"
      id={triggerId}
      className={className}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={menuId}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * A button that opens a menu (APG «Menu Button»): `label` is its accessible name (and the menu's), `children`
 * what it shows (e.g. «⋮⋮»). `triggerProps` go on the button; their `onClick`, `onKeyDown` and
 * `onPointerDown` run first, and a `preventDefault()` in them keeps the menu shut (a drag that just ended).
 *
 * `items` may be a function: it is then asked for the commands only when they are needed — a press or a key on
 * the button, and each render while the menu is open — and the closed menu is an empty, hidden list. A page
 * with one menu button per row (the outline) so builds no menu on a render, only the one that is opened.
 */
export function MenuButton({
  label: givenLabel,
  items,
  children,
  className = "admin-menu-trigger",
  triggerProps,
  menuClassName,
  rootClassName,
  tooltip = false,
}: {
  label: string;
  items: readonly MenuCommand[] | (() => readonly MenuCommand[]);
  children?: ReactNode;
  className?: string;
  triggerProps?: MenuTriggerProps;
  /** For an icon-only trigger («⋯»): its name is drawn by the kit `Tooltip` instead of the browser's `title`. */
  tooltip?: boolean;
  /** Extra class of the open menu itself (`admin-menu-compact`: at most 300 px wide, right-aligned under its button). */
  menuClassName?: string;
  /** Extra class of the wrapper around the button and its menu. */
  rootClassName?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const base = useId();
  const { nav, setNav, open } = useMenuNav(root);
  const label = ui(givenLabel);
  const lazy = typeof items === "function";
  // The commands as of this render: a lazy menu's only while it is open.
  const shown = (lazy ? (open ? items() : NO_ITEMS) : items).map(shownCommand);
  // What the keys and a press move through: asked for when one arrives, so a closed lazy menu can open.
  const model = () => menuModel(label, lazy && !open ? items().map(shownCommand) : shown);
  const triggerId = `${base}-button`;
  const menuId = `${base}-menu`;

  const focusTrigger = () => document.getElementById(triggerId)?.focus();
  const run = (_top: number, item: number) => {
    const command = shown[item];
    if (command && !command.disabled) command.onSelect();
  };
  const activate = (item: number) => {
    const command = shown[item];
    if (!command || command.disabled) return;
    focusTrigger();
    setNav({ menu: closedMenu(0), focus: "none" });
    command.onSelect();
  };

  const trigger = (
    <MenuButtonTrigger
      label={label}
      tooltip={tooltip}
      triggerProps={triggerProps}
      triggerId={triggerId}
      menuId={menuId}
      className={className}
      open={open}
      onClick={(event) => {
        triggerProps?.onClick?.(event);
        if (event.defaultPrevented) return;
        if (open) {
          setNav({ menu: closedMenu(0), focus: "none" });
          return;
        }
        const opened = openMenu(model(), 0, "first");
        setNav({ menu: opened, focus: isMenuOpen(opened) ? "item" : "none" });
      }}
    >
      {children}
    </MenuButtonTrigger>
  );

  return (
    <div
      ref={root}
      className={rootClassName ? `admin-menu-button ${rootClassName}` : "admin-menu-button"}
      onKeyDown={(event) => handleMenuKey(event, nav, model(), setNav, focusTrigger, run)}
      onBlur={(event) => {
        if (open && !root.current?.contains(event.relatedTarget as Node | null)) setNav({ menu: closedMenu(0), focus: "none" });
      }}
    >
      <style href="admin-menus" precedence="default">
        {MENU_STYLES}
      </style>
      {tooltip ? <Tooltip label={label}>{trigger}</Tooltip> : trigger}
      <MenuList
        id={menuId}
        labelledBy={triggerId}
        menuClassName={menuClassName}
        index={0}
        items={shown}
        open={open}
        activeItem={nav.menu.item}
        onActivate={activate}
        onHover={(item) => {
          if (nav.menu.item !== item) setNav({ menu: { top: 0, item }, focus: "item" });
        }}
      />
    </div>
  );
}

export const MENU_STYLES = `
.admin-menu-button { position: relative; display: inline-flex; }
.admin-menu-trigger { font: inherit; min-width: 24px; min-height: 24px; padding: 0 0.3rem; border: 1px solid ${P.control}; border-radius: 4px; background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.admin-menu { position: absolute; top: calc(100% + 4px); left: 0; z-index: 30; box-sizing: border-box; width: max-content; min-width: 14rem; max-width: min(24rem, calc(100vw - 16px)); overflow-y: auto; margin: 0; padding: 4px; list-style: none; background: ${P.surface}; border: 1px solid ${P.border}; border-radius: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16); font-family: system-ui, -apple-system, sans-serif; text-align: left; }
.admin-menu[data-placement="up"] { top: auto; bottom: calc(100% + 4px); }
.admin-menu[hidden] { display: none; }
.admin-menu-item { display: flex; align-items: center; gap: 0.6rem; min-height: 32px; padding: 0.3rem 0.6rem; border-radius: 4px; font-size: 0.875rem; line-height: 1.3; color: ${P.ink}; cursor: pointer; user-select: none; }
.admin-menu-item[data-active="true"] { background: ${P.surfaceAlt}; }
.admin-menu-item:focus-visible { outline: 3px solid ${P.focus}; outline-offset: -3px; }
.admin-menu-item[aria-disabled="true"] { color: ${P.muted}; cursor: default; }
.admin-menu-item[data-danger="true"]:not([aria-disabled="true"]) { color: ${P.danger}; }
.admin-menu-item[data-danger="true"][data-active="true"]:not([aria-disabled="true"]) { background: ${P.dangerBg}; }
.admin-menu-check { flex: none; width: 1rem; text-align: center; }
.admin-menu-label { flex: 1; }
.admin-menu-hint { display: block; font-size: 0.75rem; color: ${P.muted}; white-space: normal; }
.admin-menu-separator { height: 1px; margin: 4px 2px; background: ${P.hairline}; }
.admin-menu-heading { margin-top: 4px; padding: 0.4rem 0.6rem 0.15rem; border-top: 1px solid ${P.hairline}; font-size: var(--rs-text-xs); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${P.muted}; user-select: none; }
.admin-menu > .admin-menu-heading:first-child { margin-top: 0; border-top: 0; }
/* The editor's menus: at most 300 px wide, under the button's right edge, never taller than the window (they scroll inside). */
.admin-menu-compact { left: auto; right: 0; width: max-content; min-width: 13rem; max-width: min(300px, calc(100vw - 16px)); max-height: calc(100dvh - 72px); }
.admin-menu-compact .admin-menu-label { min-width: 0; overflow-wrap: anywhere; }
.admin-menu-compact .admin-menu-item { min-height: 28px; padding-block: 0.15rem; }
.admin-menu-group { list-style: none; margin: 0; padding: 0; }
.admin-menu-trigger:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
@media (pointer: coarse) {
  .admin-menu-item, .admin-menu-compact .admin-menu-item { min-height: 44px; }
  .admin-menu-trigger { min-width: 44px; min-height: 44px; }
}
`;
