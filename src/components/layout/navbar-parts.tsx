import { Phone } from "lucide-react";
import type { ReactNode, Ref } from "react";
import {
  BRAND_LINK_TARGET,
  BRAND_NAME_FLUID_SIZE,
  BRAND_NAME_NOWRAP_CENTERED,
  BRAND_NAME_NOWRAP_CLASSIC,
  BRAND_NEVER_SHRINKS,
  HEADER_CTA_BUTTON,
  HEADER_ROW_CENTERED_CLASS,
  HEADER_ROW_CLASS,
} from "@/components/layout/navbar-classes";
import { NewTabNotice } from "@/components/shared/new-tab-notice";
import { Link } from "@/i18n/navigation";
import type { Brand } from "@/lib/brand";
import { cx } from "@/lib/class-names";
import { HEADER_NAME_ATTRIBUTE, HEADER_ROW_ATTRIBUTE } from "@/lib/header-fit-script";
import type { HeaderCta } from "@/lib/nav";
import { phoneDisplay } from "@/lib/shop-pure";
import { META_TEXT } from "@/lib/site-chrome";

/** The brand link's `aria-label`: empty when the wordmark names the link. */
type BrandLinkName = { "aria-label"?: string };

/**
 * The CTA's link element — an absolute http(s) link opens in a new tab, anything
 * else is a site path. A plain function, not a component. It wears what `<Button asChild>` gave it (`HEADER_CTA_BUTTON`):
 * `Button` would put `tailwind-merge` and the `Slot` into every page.
 */
export function ctaLink(cta: HeaderCta, newTab: string) {
  return cta.external ? (
    <a href={cta.href} target="_blank" rel="noopener noreferrer" {...HEADER_CTA_BUTTON}>
      {cta.label}
      <NewTabNotice notice={newTab} />
    </a>
  ) : (
    <Link href={cta.href} {...HEADER_CTA_BUTTON}>
      {cta.label}
    </Link>
  );
}

interface NavbarWordmarkProps {
  brand: Brand;
  hasLogo: boolean;
  showBrandLine: boolean;
  /** False while the name is left out (screen-reader text only, no tagline). */
  nameShown: boolean;
}

/** The wordmark and, when the client has one and wants it, the tagline under it. */
export function NavbarWordmark({ brand, hasLogo, showBrandLine, nameShown }: NavbarWordmarkProps) {
  return (
    <>
      <span
        className={cx(
          "font-display tracking-wide text-foreground transition-colors group-hover:text-gold md:text-[1.7rem]",
          // No logo to fall back to: the size follows a small phone's width, so the name still fits on one line.
          hasLogo ? "text-2xl" : BRAND_NAME_FLUID_SIZE,
          nameShown ? BRAND_NAME_NOWRAP_CLASSIC : "sr-only",
        )}
      >
        {brand.wordmark}
      </span>
      {showBrandLine && brand.brandLine && nameShown ? (
        <span className={cx("mt-1 tracking-[0.2em] whitespace-nowrap text-gold case-labels", META_TEXT)}>
          {brand.brandLine}
        </span>
      ) : null}
    </>
  );
}

interface NavbarCenteredBrandProps {
  brand: Brand;
  /** The logo image, drawn by the parent. */
  mark: ReactNode;
  brandLinkName: BrandLinkName;
  nameShown: boolean;
}

/** The centred header's brand link: the mark, and the name drawn from xl only. */
export function NavbarCenteredBrand({ brand, mark, brandLinkName, nameShown }: NavbarCenteredBrandProps) {
  return (
    <Link
      href="/"
      prefetch={false}
      {...brandLinkName}
      className={cx("group flex items-center justify-center gap-3 justify-self-center leading-none lg:justify-self-auto", BRAND_NEVER_SHRINKS, BRAND_LINK_TARGET)}
    >
      {mark}
      {/* The name is the link's accessible name at every width, but only DRAWN from xl: below it
          the header has no room for mark + name + the full menu. Drawn at 1.5rem, not the classic
          header's 1.7rem: the row is the same 1152 px from 1280 px up, and a two-line name at 1.7rem
          beside a full grouped menu ran into its first item (UPGRADE.md issue 3). It never wraps and never
          shrinks (`BRAND_NEVER_SHRINKS`); a row that cannot hold it leaves it out (`nameHidden`) before the
          menu collapses, and the name stays in the link as screen-reader text. The server HTML is always the full
          row; the script after the header (`header-fit-script.ts`) leaves the name out before the first paint when
          the row cannot hold it. */}
      <span
        className={cx(
          "sr-only font-display text-2xl tracking-wide text-foreground transition-colors group-hover:text-gold",
          nameShown && "xl:not-sr-only",
          nameShown && BRAND_NAME_NOWRAP_CENTERED,
        )}
        {...{ [HEADER_NAME_ATTRIBUTE]: "" }}
      >
        {brand.wordmark}
      </span>
    </Link>
  );
}

interface NavbarBrandProps {
  brand: Brand;
  /** The logo image drawn by the parent, or `null` for a wordmark-only header. */
  mark: ReactNode;
  /** A logo is set (also when its URL is empty): the wordmark size follows it. */
  hasLogo: boolean;
  brandLinkName: BrandLinkName;
  showBrandLine: boolean;
  nameShown: boolean;
}

/** The classic header's brand link: the logo beside the wordmark, or the wordmark alone. */
export function NavbarBrand({ brand, mark, hasLogo, brandLinkName, showBrandLine, nameShown }: NavbarBrandProps) {
  const wordmark = <NavbarWordmark brand={brand} hasLogo={hasLogo} showBrandLine={showBrandLine} nameShown={nameShown} />;
  return mark ? (
    <Link href="/" prefetch={false} {...brandLinkName} className={cx("group flex items-center gap-3", BRAND_NEVER_SHRINKS, BRAND_LINK_TARGET)}>
      {mark}
      <span className="flex flex-col leading-none">{wordmark}</span>
    </Link>
  ) : (
    <Link href="/" prefetch={false} {...brandLinkName} className={cx("group flex flex-col justify-center leading-none", BRAND_NEVER_SHRINKS, BRAND_LINK_TARGET)}>
      {wordmark}
    </Link>
  );
}

interface NavbarRowProps {
  rowRef: Ref<HTMLDivElement>;
  centered: boolean;
  nameNever: boolean;
  /** The top bar draws its own first row below lg. */
  top: boolean;
  children: ReactNode;
}

/** The header's row: the frame of the brand, the menu and the actions (measured by the parent's layout effect). */
export function NavbarRow({ rowRef, centered, nameNever, top, children }: NavbarRowProps) {
  return (
    <div
      ref={rowRef}
      {...(centered && !nameNever ? { [HEADER_ROW_ATTRIBUTE]: "" } : {})}
      className={cx(
        centered ? HEADER_ROW_CENTERED_CLASS : HEADER_ROW_CLASS,
        // The top bar draws its own first row below lg.
        top && "max-lg:hidden",
      )}
    >
      {children}
    </div>
  );
}

interface NavbarActionsProps {
  centered: boolean;
  children: ReactNode;
}

/** The right cluster of the row: language switch, call icon, call-to-action and (classic header) the hamburger. */
export function NavbarActions({ centered, children }: NavbarActionsProps) {
  return <div className={cx("flex items-center gap-3 md:gap-4", centered && "justify-end")}>{children}</div>;
}

interface NavbarLanguageSlotProps {
  centered: boolean;
  children: ReactNode;
}

/** Language switcher: from md in the classic header, from lg when centred (below it, it lives in the sheet). */
export function NavbarLanguageSlot({ centered, children }: NavbarLanguageSlotProps) {
  return <div className={centered ? "hidden lg:block" : "hidden md:block"}>{children}</div>;
}

interface NavbarCallLinkProps {
  centered: boolean;
  /** The `tel:` href. */
  href: string;
  /** The raw `contact.phone`, shown as the icon's title. */
  phone: string;
  label: string;
}

/**
 * The phone is one tap away at every width (audit I10): a 44 px target at every width. Once the desktop row
 * takes over (I53) the row still holds the 32 px it held (`-mx-1.5` hands back the 6 px each side of the
 * larger box, the way the menu labels' `py-1 -my-1` does), so the row's width and look are unchanged
 * (RS-HEADER-POLISH).
 */
export function NavbarCallLink({ centered, href, phone, label }: NavbarCallLinkProps) {
  return (
    <a
      href={href}
      className={cx(
        "flex size-11 items-center justify-center rounded-md text-foreground/85 transition-colors hover:text-gold",
        centered ? "lg:-mx-1.5" : "md:-mx-1.5",
      )}
      aria-label={label}
      title={phoneDisplay({ phone })}
    >
      <Phone className={cx("size-5", centered ? "lg:size-4" : "md:size-4")} />
    </a>
  );
}
