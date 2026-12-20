import type { NavGroup, NavItem, NavLink } from "@/lib/nav";

/**
 * Active-state rules, split from nav.ts so the client bundle carries three one-liners and no builder.
 * `pathname` is next-intl's locale-STRIPPED path ("/" for home, "/about", "/consultation"): the static
 * export has no trailing slash (next.config.ts sets none), so equality is exact.
 */
export const isLinkActive = (link: Pick<NavLink, "href">, pathname: string): boolean => link.href === pathname;

/** A group is active when one of its children, or the group's own page (`page`), is the current page. */
export const isGroupActive = (group: Pick<NavGroup, "children" | "page">, pathname: string): boolean =>
  (group.page !== undefined && isLinkActive(group.page, pathname)) || group.children.some((child) => isLinkActive(child, pathname));

/** The key of the group holding the current page, or null — the mobile sheet opens it by default. */
export function groupContaining(items: readonly NavItem[], pathname: string): string | null {
  for (const item of items) {
    if (item.type === "group" && isGroupActive(item, pathname)) return item.key;
  }
  return null;
}
