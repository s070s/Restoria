import { ExternalLink, Link as LinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { NewTabNotice } from "@/components/shared/new-tab-notice";
import { SectionHeading } from "@/components/shared/section-heading";
import { motionProps } from "@/components/parts/part-motion";
import { SOCIAL_ICONS } from "@/components/shared/social-icons";
import type { SiteMotion } from "@/lib/animation/components";
import { elementMotion, hostAttributes, movesInside } from "@/lib/animation/resolve";
import { sectionContainer } from "@/lib/section-container";
import { headingText } from "@/lib/section-heading-text";
import type { SocialLinkEntry } from "@/lib/social-links";
import { toneClass, type SectionTone } from "@/lib/tone";

interface SocialLinksProps extends SiteMotion {
  /** `socialLinkEntries(readers.getContact().socials, props.links)`: the visible profiles, then the section's own links. */
  entries: SocialLinkEntry[];
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  /** "h1" when this is a page's first section, else "h2". */
  as: "h1" | "h2";
}

const GRID_CLASS = "mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
const CARD_CLASS =
  "m-card flex min-h-16 items-center gap-4 rounded-xl border border-border bg-surface p-4 text-foreground outline-none transition-colors hover:border-gold/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none";
const ICON_CIRCLE_CLASS = "flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground";

/**
 * The «Κοινωνικά δίκτυα» section (DRK1112): one card per profile the site has (`contact.socials`) and per extra link
 * the owner added, each with its platform's glyph, its name and its site, opening in a new tab. They are plain links:
 * nothing is loaded from a platform before a click. Nothing to show ⇒ nothing is drawn.
 */
export function SocialLinksSection({ entries, tone, kicker, title, intro, as, components, section }: SocialLinksProps) {
  const t = useTranslations("socialLinks");
  const tCommon = useTranslations("common");
  if (entries.length === 0) return null;
  const heading = headingText(kicker, title, { kicker: t("kicker"), title: t("title") });
  // The cards are the site's card kind and the host of their icons (4.3): the same attributes on every card, none for a site that sets no animation.
  const site: SiteMotion = { components, section };
  const card = elementMotion({ kind: "card", site, className: CARD_CLASS });
  const cardProps = { ...hostAttributes(site), ...motionProps(card) };
  const iconProps = motionProps(elementMotion({ kind: "icon", site, hosted: true, hostMoves: movesInside(card?.animation) }));
  return (
    <section className={toneClass(tone) || undefined}>
      <div className={sectionContainer("section-y")}>
        <SectionHeading kicker={heading.kicker} title={heading.title} subtitle={intro} as={as} />
        <ul className={GRID_CLASS}>
          {entries.map((entry) => {
            const Icon = entry.platform ? SOCIAL_ICONS[entry.platform] : LinkIcon;
            return (
              <li key={entry.href} className="min-w-0">
                <a href={entry.href} target="_blank" rel="noopener noreferrer" className={CARD_CLASS} {...cardProps}>
                  <span aria-hidden className={ICON_CIRCLE_CLASS}>
                    <Icon className="size-6" {...iconProps} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{entry.label}</span>
                    <span className="block text-sm break-words text-muted-foreground">{entry.host}</span>
                    <NewTabNotice notice={tCommon("opensInNewTab")} />
                  </span>
                  <ExternalLink aria-hidden className="size-4 shrink-0 text-muted-foreground" {...iconProps} />
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
