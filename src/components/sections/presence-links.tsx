import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import type { PresenceStyle } from "@/lib/media-layouts";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { presenceLinksPreset, type PresenceLinkInput } from "@/lib/parts/presets/presence-links";
import { PRESENCE_KEYS_BY_VERTICAL } from "@/lib/presence-platforms";
import { safeHref } from "@/lib/safe-urls";
import type { Content, Presence } from "@/lib/schema";

interface PresenceLinksProps extends SiteMotion {
  /** `readers.getPresence()` — never localized. */
  presence: Presence;
  /** `readers.getVertical()` — picks the platforms this vertical shows, and their order
   * (`PRESENCE_KEYS_BY_VERTICAL`, `src/lib/presence-platforms.ts`). */
  vertical: Content["vertical"];
  /** The kicker over the links. Unset or empty keeps the neutral
   * `presence.title` («Βρείτε μας σε» / «Find us on»). */
  title?: string;
  /** Per-platform label overrides, keyed by `presence` key (`google`,
   * `doctoranytime`, …). A missing or empty one keeps the neutral platform
   * name in the messages file («Google»). */
  labels?: Partial<Record<string, string>>;
  /** "classic" (the default) is the shared `section-y`; "compact" is the doctor
   * fork's tighter `py-6 md:py-8`. */
  rhythm?: "classic" | "compact";
  /** "text" (default) is today's links; "pills" draws each as a bordered rounded link; "icons" puts the
   * platform's glyph before its name (the name always stays visible). Plan 34, DESIGN §5.2. */
  style?: PresenceStyle;
}

/** The section has no heading of its own: its «Βρείτε μας σε» is a kicker. */
const NO_HEADING_LEVEL = "h2";

/**
 * "Βρείτε μας σε / Find us on" — renders a link per set `presence` key only.
 * Unset keys render nothing (plan 14 §4). The kicker and each link's label
 * are props (engine-doctor-parity §3.7); the platform names and the neutral
 * title stay in the messages file as their defaults. Drawn from its preset
 * tree (plan 42 phase 3, `presenceLinksPreset`); this component reads its
 * messages once.
 */
export function PresenceLinks({ presence, vertical, title, labels, rhythm = "classic", style = "text", components, section }: PresenceLinksProps) {
  const t = useTranslations("presence");
  // A link is drawn only through the same gate every other link uses; one it refuses (`javascript:`) draws nothing.
  const links = PRESENCE_KEYS_BY_VERTICAL[vertical].flatMap((key): PresenceLinkInput[] => {
    const url = safeHref(presence[key]);
    return url ? [{ key, url, label: labels?.[key] || t(key) }] : [];
  });
  const preset = presenceLinksPreset({ links, title: title || t("title"), rhythm, style });
  return drawPreset(preset, NO_HEADING_LEVEL, withSiteMotion(NO_SITE_DATA, { components, section }));
}
