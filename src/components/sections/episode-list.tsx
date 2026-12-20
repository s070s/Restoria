import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import { audioFacadeFor, useAudioFacadeWords } from "@/components/sections/audio-player";
import type { SiteMotion } from "@/lib/animation/components";
import type { EpisodeEntry, MediaLink } from "@/lib/episode-list";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { episodeListPreset } from "@/lib/parts/presets/episode-list";
import type { SectionTone } from "@/lib/tone";

interface EpisodeListProps extends SiteMotion {
  episodes: EpisodeEntry[];
  shows: MediaLink[];
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  /** «Αναπαραγωγή στη σελίδα»: each episode's link is a click-to-load player (Spotify, Apple Podcasts, SoundCloud) or a plain link. */
  playInPage?: boolean;
  /** "h1" when this is a page's first section, else "h2". */
  as: "h1" | "h2";
}

/**
 * The «Επεισόδια podcast» section (plan 71): the show's platform buttons and a list of episodes, links that open in
 * a new tab, or with «Αναπαραγωγή στη σελίδα» a card per episode that loads the platform's player only after a click
 * (DRK1112). No drawable episode ⇒ nothing is drawn.
 */
export function EpisodeList({ episodes, shows, tone, kicker, title, intro, playInPage = false, as, components, section }: EpisodeListProps) {
  const t = useTranslations("episodeList");
  const messages = { kicker: t("kicker"), title: t("title"), listen: t("listen"), listenTo: (title: string) => t("listenTo", { title }) };
  const facadeWords = useAudioFacadeWords();
  // An episode prints its own title, so its card names only the platform.
  const renderAudio = playInPage ? audioFacadeFor(facadeWords, false) : undefined;
  return drawPreset(episodeListPreset({ episodes, shows, tone, kicker, title, intro, as, messages, renderAudio }), as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
