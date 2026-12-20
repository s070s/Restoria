import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { PartsData } from "@/lib/parts/parts-data";
import { videoListPreset } from "@/lib/parts/presets/video-list";
import type { SectionTone } from "@/lib/tone";
import type { VideoListEntry } from "@/lib/video-list";

interface VideoListProps {
  entries: VideoListEntry[];
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  channelLabel?: string;
  /** Already checked by `channelLink`; null = no button. */
  channelHref: string | null;
  /** "h1" when this is a page's first section, else "h2"; the cards' titles go one level under it. */
  as: "h1" | "h2";
  /** `partsData(readers, locale)`: the posters' URLs and sizes. */
  data: PartsData;
}

/**
 * The «Βίντεο YouTube» section (plan 71): cards that load the YouTube player only after a click. A synchronous
 * server component; only the card's play island is client code. No usable video ⇒ nothing is drawn.
 */
export function VideoList({ entries, tone, kicker, title, intro, channelLabel, channelHref, as, data }: VideoListProps) {
  const t = useTranslations("videoList");
  const messages = {
    kicker: t("kicker"),
    title: t("title"),
    play: t("play"),
    loadNote: t("loadNote"),
    videoName: t("videoName"),
    channel: t("channel"),
  };
  return drawPreset(videoListPreset({ entries, tone, kicker, title, intro, channelLabel, channelHref, as, messages }), as, data);
}
