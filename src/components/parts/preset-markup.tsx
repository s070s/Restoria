import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

/*
 * The little more of the old sections' markup a preset's recipe asks for (plan 42 phase 3, wave D1): a link to a
 * page of this site drawn exactly as the services section drew it, and a pictogram as a plain lazy picture. Plain functions, so a preset's tree keeps the depth of the old markup.
 */

/** What a link to a page of this site carries besides its address. */
interface PageLinkAttributes {
  className?: string;
  tabIndex?: number;
  ariaHidden?: boolean;
  ariaLabel?: string;
}

/**
 * A link to a page of this site as the services section always drew it: next-intl's `Link` (it adds the locale),
 * with `prefetch={false}` (no service page is fetched before the visitor follows its link). `motion`: the `data-ra-*` attributes
 * and `style` the animation setting writes onto the link (`motionProps`; none for a site that sets nothing).
 */
export function pageLink(href: string, attributes: PageLinkAttributes, children: ReactNode, key?: string, motion: Record<string, unknown> = {}): ReactNode {
  return (
    <Link key={key} href={href} prefetch={false} {...linkAttributes(attributes)} {...motion}>
      {children}
    </Link>
  );
}

/**
 * Only the attributes a link really has, in the old markup's order: a key left unset must not exist at all, or a
 * button around the link (`Button asChild`) would place its own attributes after it.
 */
function linkAttributes({ className, tabIndex, ariaHidden, ariaLabel }: PageLinkAttributes): Record<string, string | number> {
  const attributes: Record<string, string | number> = {};
  if (tabIndex !== undefined) attributes.tabIndex = tabIndex;
  if (ariaHidden) attributes["aria-hidden"] = "true";
  if (ariaLabel !== undefined) attributes["aria-label"] = ariaLabel;
  if (className !== undefined) attributes.className = className;
  return attributes;
}

/**
 * A small pictogram as a plain lazy `<img>` drawn `size` pixels a side, so the card does not shift when it arrives
 * (an SVG has no size variants, so `ResponsiveImage` has nothing to add).
 */
export function pictogramPicture(key: string, url: string, alt: string, size: number, className: string): ReactNode {
  // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG pictogram, next/image is overkill
  return <img key={key} src={url} alt={alt} width={size} height={size} loading="lazy" decoding="async" className={className} />;
}
