import { drawPreset } from "@/components/parts/parts-section";
import { audioFacadeFor, useAudioFacadeWords } from "@/components/sections/audio-player";
import { audiobookHasContent, type AudiobookCover } from "@/lib/audiobook";
import type { MediaLink } from "@/lib/episode-list";
import type { PartsData } from "@/lib/parts/parts-data";
import { audiobookPreset } from "@/lib/parts/presets/audiobook";
import type { SectionTone } from "@/lib/tone";

interface AudiobookProps {
  tone: SectionTone;
  kicker?: string;
  title?: string;
  body?: string;
  cover: AudiobookCover | null;
  coverAlt?: string;
  links: MediaLink[];
  /** «Αναπαραγωγή στη σελίδα»: each link is a click-to-load player (Spotify, Apple Podcasts, SoundCloud) or a plain link. */
  playInPage?: boolean;
  /** "h1" when this is a page's first section, else "h2". */
  as: "h1" | "h2";
  data: PartsData;
}

/**
 * The «Ηχητικό βιβλίο» section (plan 71): the cover beside the title, text and store links, or with «Αναπαραγωγή
 * στη σελίδα» the links as players that load only after a click (DRK1112). Nothing written, no cover and no link ⇒
 * nothing is drawn.
 */
export function Audiobook({ tone, kicker, title, body, cover, coverAlt, links, playInPage = false, as, data }: AudiobookProps) {
  const facadeWords = useAudioFacadeWords();
  if (!audiobookHasContent({ kicker, title, body, cover, linkCount: links.length })) return null;
  // A link names itself (its label, or the site it leads to), so its card prints that name.
  const renderAudio = playInPage ? audioFacadeFor(facadeWords, true) : undefined;
  return drawPreset(audiobookPreset({ tone, kicker, title, body, cover, coverAlt: coverAlt?.trim() ?? "", links, as, renderAudio }), as, data);
}
