import { Audiobook } from "@/components/sections/audiobook";
import { EpisodeList } from "@/components/sections/episode-list";
import { SocialLinksSection } from "@/components/sections/social-links";
import { VideoList } from "@/components/sections/video-list";
import { audiobookCover, audiobookHasContent } from "@/lib/audiobook";
import { episodeEntries, mediaLinks } from "@/lib/episode-list";
import { partsData } from "@/lib/parts/section-data";
import { socialLinkEntries } from "@/lib/social-links";
import { resolveTone } from "@/lib/tone";
import { channelLink, videoListEntries } from "@/lib/video-list";
import { motionProps, textProp, type DrawsNothingMap, type RegistryMap } from "./props";

/** The same emptiness rules the components apply (a video-list or episode-list without a drawable row, an empty audiobook). */
export const MEDIA_LISTS_DRAWS_NOTHING: DrawsNothingMap = {
  "video-list": ({ props, readers }) => videoListEntries(props.videos, readers).length === 0,
  "episode-list": ({ props, locale }) => episodeEntries(props.episodes, locale).length === 0,
  "social-links": ({ props, readers }) => socialLinkEntries(readers.getContact().socials, props.links).length === 0,
  audiobook: ({ props, readers }) =>
    !audiobookHasContent({
      kicker: textProp(props.kicker),
      title: textProp(props.title),
      body: textProp(props.body),
      cover: audiobookCover(props.cover, readers, props.coverFrame),
      linkCount: mediaLinks(props.links).length,
    }),
};

/**
 * The media list sections (plan 71): YouTube videos, podcast episodes, an audiobook, and the social links (DRK1112). Each entry reads every prop it
 * knows unconditionally (the editor/registry parity test watches the reads); a row without a usable link is not
 * drawn. One map per group, composed into `registry` by `../index.tsx`.
 */
export const MEDIA_LISTS_REGISTRY: RegistryMap = {
  "video-list": ({ props, locale, as, readers, section }) => (
    <VideoList
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      intro={textProp(props.intro)}
      channelLabel={textProp(props.channelLabel)}
      channelHref={channelLink(props.channelHref)}
      entries={videoListEntries(props.videos, readers)}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      data={partsData(readers, locale, section)}
    />
  ),
  "episode-list": ({ props, locale, as, readers, section }) => (
    <EpisodeList
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      intro={textProp(props.intro)}
      shows={mediaLinks(props.shows)}
      episodes={episodeEntries(props.episodes, locale)}
      playInPage={props.playInPage === true}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      {...motionProps({ readers, section })}
    />
  ),
  audiobook: ({ props, locale, as, readers, section }) => (
    <Audiobook
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      body={textProp(props.body)}
      cover={audiobookCover(props.cover, readers, props.coverFrame)}
      coverAlt={textProp(props.coverAlt)}
      links={mediaLinks(props.links)}
      playInPage={props.playInPage === true}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      data={partsData(readers, locale, section)}
    />
  ),
  // The visible `contact.socials` of the site, then the section's own links (DRK1112).
  "social-links": ({ props, as, readers, section }) => (
    <SocialLinksSection
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      intro={textProp(props.intro)}
      entries={socialLinkEntries(readers.getContact().socials, props.links)}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      {...motionProps({ readers, section })}
    />
  ),
};
