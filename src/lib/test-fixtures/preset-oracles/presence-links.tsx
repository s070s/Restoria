import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentType, SVGProps } from "react";
import { NewTabText } from "@/components/shared/new-tab-notice";
import { Reveal } from "@/components/shared/reveal";
import { BOOKING_ICONS } from "@/components/shared/social-icons";
import type { PresenceStyle } from "@/lib/media-layouts";
import { PRESENCE_KEYS_BY_VERTICAL, type PresencePlatform } from "@/lib/presence-platforms";
import { safeHref } from "@/lib/safe-urls";
import type { Content, Presence } from "@/lib/schema";

/*
 * The FROZEN old markup of the `presence-links` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the
 * site now draws it from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what
 * `PresenceLinks` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe shows
 * up as a difference. Test code only; never change it.
 */

const PLATFORM_GLYPHS: Partial<Record<PresencePlatform, ComponentType<SVGProps<SVGSVGElement>>>> = {
  doctoranytime: BOOKING_ICONS.doctoranytime,
};

const PRESENCE_LINK_CLASS: Record<PresenceStyle, string> = {
  text: "inline-flex min-h-6 items-center gap-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:text-gold",
  pills:
    "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:border-gold hover:text-gold",
  icons: "inline-flex min-h-11 items-center gap-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:text-gold",
};

const LONG_WORD_LENGTH = 24;
const WRAP_LONG_WORD_CLASS = "max-w-full min-w-0 [overflow-wrap:anywhere]";

function hasLongWord(text: string): boolean {
  return text.split(/\s+/).some((word) => word.length > LONG_WORD_LENGTH);
}

interface PresenceLinksOracleProps {
  presence: Presence;
  vertical: Content["vertical"];
  title?: string;
  labels?: Partial<Record<string, string>>;
  rhythm?: "classic" | "compact";
  style?: PresenceStyle;
}

export function PresenceLinksOracle({ presence, vertical, title, labels, rhythm = "classic", style = "text" }: PresenceLinksOracleProps) {
  const t = useTranslations("presence");
  const keys = PRESENCE_KEYS_BY_VERTICAL[vertical];
  const links = keys.map((key) => ({ key, url: safeHref(presence[key]) })).filter(
    (l): l is { key: (typeof keys)[number]; url: string } => Boolean(l.url),
  );

  if (links.length === 0) return null;

  return (
    <section className={`mx-auto max-w-6xl px-4 ${rhythm === "compact" ? "py-6 md:py-8" : "section-y"} md:px-6`}>
      <Reveal className="text-center">
        <p className="kicker">{title || t("title")}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-6">
          {links.map(({ key, url }) => {
            const label = labels?.[key] || t(key);
            const linkClass = PRESENCE_LINK_CLASS[style];
            return (
              <a
                key={key}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={hasLongWord(label) ? `${linkClass} ${WRAP_LONG_WORD_CLASS}` : linkClass}
              >
                {style === "icons" ? <PlatformGlyph platform={key} /> : null}
                {label}
                {style === "icons" ? null : <ExternalLink className="size-3.5" />}
                <NewTabText />
              </a>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}

function PlatformGlyph({ platform }: { platform: PresencePlatform }) {
  const Glyph = PLATFORM_GLYPHS[platform] ?? ExternalLink;
  return <Glyph className="size-5 shrink-0" aria-hidden="true" />;
}
