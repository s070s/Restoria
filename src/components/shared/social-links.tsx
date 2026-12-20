import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { BRAND_MARKS } from "@/components/shared/brand-marks";
import { nameWithNewTab } from "@/components/shared/new-tab-notice";
import { BOOKING_ICONS, MESSENGER_ICONS, SOCIAL_ICONS } from "@/components/shared/social-icons";
import { BRAND_COLORS, type BrandIconMode } from "@/lib/brand-colors";
import { nameWithAppNotice, type MessengerLink } from "@/lib/messengers";
import { socialLinkItems, type SocialKey } from "@/lib/socials";
import { cn } from "@/lib/utils";

/**
 * One class string for every link: the tap-target size is changed here and nowhere else. Each link is
 * a visible 44 px circle (`size-11`; the border makes the tap area visible, a bare transparent box
 * would still look small): WCAG 2.5.5's 44 x 44 px target, well over 2.5.8 AA's 24 px minimum. The
 * size is rem-based, so it follows `theme.baseFontSize` (106.25% on the doctor site is about 46.75 px):
 * the floor is 44 px, and wrapping absorbs the rest. The focus classes are `Button`'s (button.tsx).
 * Exported so the chat and booking circles the footer row grows later share it.
 */
export const SOCIAL_LINK_CLASS =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground outline-none transition-colors hover:border-gold hover:text-gold focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
/** The glyph inside a link: 24 px, next to 14-16 px body text. */
export const SOCIAL_ICON_CLASS = "size-6";

/**
 * The brand-coloured circles (`site.footer.brandIcons`): the same 44 px circle and focus ring, the app's colour
 * coming from the link's own `--brand-color` (`BRAND_COLORS`), and a WHITE mark on it (at least 3:1, see
 * brand-colors.ts). "hover": today's neutral circle until pointed at or focused, then filled. "always": filled,
 * keeping the neutral border (a black app circle stays visible on a dark site), with a soft halo in the app's colour
 * on hover and, only under `motion-safe:`, a 2 px lift.
 */
export const BRAND_LINK_CLASS: Record<Exclude<BrandIconMode, "off">, string> = {
  hover:
    "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground outline-none transition-colors hover:border-(--brand-color) hover:bg-(--brand-color) hover:text-white focus-visible:border-(--brand-color) focus-visible:bg-(--brand-color) focus-visible:text-white focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
  always:
    "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-(--brand-color) text-white outline-none transition-[box-shadow,translate] hover:ring-3 hover:ring-(--brand-color)/35 focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none",
};
/** A solid app mark fills its box, so it is drawn a little smaller than the outline glyphs: 20 px. */
export const BRAND_MARK_CLASS = "size-5";

/**
 * One circle per link, all in ONE `data-socials` wrapper, in this order: the practice's DoctorAnytime
 * profile (`doctorAnytimeUrl`, only when it is an https URL), the chat apps of `contact.mobile`
 * (`messengers`), then the social profiles whose URL is set (SOCIAL_PLATFORMS order). Renders NOTHING
 * when there are none, no wrapper, so the caller's margin never leaves a gap. A wrapping flex row, so
 * any count stays inside its column at 320 px: `gap-3` (12 px) keeps neighbouring 44 px targets from
 * being mis-tapped, and five fit in a 288 px column.
 *
 * Sync and hook-using (`useTranslations`, like Footer), so it runs under RSC and under the preview's
 * client React. Data comes in through props (the footer gets the DoctorAnytime URL from SiteShell): this
 * file never reads content. `target="_blank"` only when the link is `external`: a `viber://` link leaves
 * a blank tab behind on desktop.
 */
export function SocialLinks({
  urls,
  messengers = [],
  doctorAnytimeUrl = null,
  brandIcons = "off",
  className,
}: {
  urls: Partial<Record<SocialKey, string | null | undefined>>;
  messengers?: readonly MessengerLink[];
  doctorAnytimeUrl?: string | null;
  /** `site.footer.brandIcons`: "off" (default) draws today's neutral circles, byte for byte. */
  brandIcons?: BrandIconMode;
  className?: string;
}) {
  const t = useTranslations("common");
  const items = socialLinkItems(urls, messengers, doctorAnytimeUrl);
  if (items.length === 0) return null;
  return (
    <div data-socials className={cn("flex flex-wrap gap-3", className)}>
      {items.map((item) => {
        const Icon =
          item.kind === "booking"
            ? BOOKING_ICONS[item.key]
            : item.kind === "messenger"
              ? MESSENGER_ICONS[item.key]
              : SOCIAL_ICONS[item.key];
        // Literal t() calls, so a grep-based message-key cleanup keeps these keys.
        const name =
          item.kind === "booking"
            ? t("bookOnDoctorAnytime")
            : item.kind === "messenger"
              ? // The Viber circle also says it needs the app (UXF2-B6-D review), in its name and its tooltip alike.
                nameWithAppNotice(t("chatOn", { app: item.label }), item.key, t("needsViber"))
              : item.label;
        const extra =
          item.kind === "booking"
            ? { "data-booking": item.key, title: name }
            : item.kind === "messenger"
              ? { "data-messenger": item.key, title: name }
              : {};
        const link = { href: item.href, ...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {}), ...extra };
        // The circle's name is its `aria-label`; a link that opens a new tab says so in it (UXF-37). `title` stays the plain name.
        const linkName = item.external ? nameWithNewTab(name, t("opensInNewTab")) : name;
        if (brandIcons === "off") {
          return (
            <a key={`${item.kind}:${item.key}`} {...link} aria-label={linkName} className={SOCIAL_LINK_CLASS}>
              <Icon className={SOCIAL_ICON_CLASS} />
            </a>
          );
        }
        const Mark = BRAND_MARKS[item.key];
        // A custom property, so one class string serves every app.
        const brandStyle = { "--brand-color": BRAND_COLORS[item.key] } as CSSProperties;
        return (
          <a
            key={`${item.kind}:${item.key}`}
            {...link}
            data-brand-icon={brandIcons}
            aria-label={linkName}
            className={BRAND_LINK_CLASS[brandIcons]}
            style={brandStyle}
          >
            <Mark className={BRAND_MARK_CLASS} />
          </a>
        );
      })}
    </div>
  );
}
