import { Fragment, type ReactNode } from "react";
import { IntroVideoPlayer } from "@/components/sections/intro-video-player-lazy";
import { YoutubeFacade } from "@/components/sections/youtube-facade";
import { consentFrameClass, mapConsentFrame, mapOnDemandFrame, videoConsentFrame } from "@/components/shared/consent-frames";
import { withImageMotion } from "@/components/shared/image-motion";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { easyMapOpenHref } from "@/lib/easy-use";
import { imageClassName, outerClasses } from "@/lib/parts/part-classes";
import { VIDEO_LIST_POSTER_SIZES, type YoutubeRecipe } from "@/lib/parts/recipes";
import type { ImagePart, MapPart, VideoPart } from "@/lib/parts/schema";
import { joinClasses, ROW_ITEM_CLASS } from "@/lib/parts/style-classes";
import { isMediaFilePath, isVideoEmbedUrl, safeEmbedSrc } from "@/lib/safe-urls";
import { videoEmbedSrc } from "@/lib/video-embed";
import { youtubeEmbedSrc } from "@/lib/video-list";
import { recipeDetailOf, textOf, type RenderContext } from "./context";
import { partMotion } from "./part-motion";
import { pictogramPicture } from "./preset-markup";
import { plainPicture, plainVideo, presetPicture } from "./preset-media";

/** Picture widths: the full screen on a phone, at most half of today's section width from a tablet up. */
const IMAGE_SIZES = "(min-width: 640px) 50vw, 100vw";

/** «Εικόνα»: always `ResponsiveImage` (AVIF/WebP variants); a decorative picture has an empty description. */
export function renderImage(part: ImagePart, context: RenderContext): ReactNode {
  // A preset's picture as its old section drew it: from the URL it was handed, or as a plain `<img>` (wave D).
  const recipe = recipeDetailOf(context, part.id);
  if (recipe?.picture) return presetPicture(part, recipe, recipe.picture, context);
  if (recipe?.plainPicture) return plainPicture(part, recipe, recipe.plainPicture, context);
  const path = typeof part.props.src === "string" ? part.props.src : null;
  const url = context.data.mediaUrl(path);
  if (!path || !url) return null;
  const size = context.data.mediaDimensions(path);
  const alt = part.props.decorative ? "" : textOf(part.props.alt);
  // A preset's pictogram as its old section drew it (the services' SVG icons).
  if (recipe?.plainSize) return pictogramPicture(part.id, url, alt, recipe.plainSize, recipe.className);
  // The image's own animation and the site's image kind (4.3): the old hover class, or the attributes on the `<img>` itself.
  const motion = partMotion(part, context.data, { owner: "image", kind: "image", hosted: context.host !== undefined, hostMoves: context.host?.moves });
  const image = (
    <ResponsiveImage
      key={part.id}
      src={path}
      url={url}
      alt={alt}
      width={size?.width}
      height={size?.height}
      sizes={recipe?.sizes ?? IMAGE_SIZES}
      fill={recipe?.fill}
      className={recipe ? recipe.className : joinClasses(imageClassName(part, motion.hover, Boolean(size?.width && size?.height)), context.inRow && ROW_ITEM_CLASS)}
    />
  );
  return withImageMotion(image, motion.output);
}

/** A video file of the site with its poster and, when given, its captions in the page's language. */
function videoFile(part: VideoPart, url: string, context: RenderContext): ReactNode {
  const src = context.data.mediaUrl(url);
  if (!src) return null;
  const poster = context.data.mediaUrl(part.props.poster) ?? undefined;
  const captions = context.data.mediaUrl(part.props.captions);
  return (
    <video key={part.id} controls preload="none" poster={poster} src={src} aria-label={context.consent.videoFileLabel || undefined} className={joinClasses("w-full rounded-lg", outerClasses(part, "block"))}>
      {captions ? <track kind="captions" src={captions} srcLang={context.data.locale} label={context.consent.captionsLabel || undefined} default /> : null}
    </video>
  );
}

/** A `video-list` card: the row's poster (server-drawn) inside the click-to-load island. */
function youtubeCard(id: string, youtube: YoutubeRecipe): ReactNode {
  const { poster } = youtube;
  const posterImage = poster.url ? (
    <ResponsiveImage src={poster.src} url={poster.url} alt="" width={poster.width} height={poster.height} sizes={VIDEO_LIST_POSTER_SIZES} fill className="object-cover" />
  ) : null;
  return <YoutubeFacade key={id} embedSrc={youtubeEmbedSrc(youtube.videoId)} title={youtube.title} playLabel={youtube.playLabel} loadNote={youtube.loadNote} poster={posterImage} />;
}

/**
 * «Βίντεο»: YouTube/Vimeo behind the consent card (nothing loads before the visitor asks), or a file of the site. A
 * preset's video (`intro-video`) is today's intro player island, which fetches nothing before the visitor presses play.
 */
export function renderVideo(part: VideoPart, context: RenderContext): ReactNode {
  const player = recipeDetailOf(context, part.id)?.player;
  if (player) return <IntroVideoPlayer key={part.id} {...player} />;
  const youtube = recipeDetailOf(context, part.id)?.youtube;
  if (youtube) return youtubeCard(part.id, youtube);
  const url = typeof part.props.url === "string" ? part.props.url : "";
  // A preset's video file as its old section drew it: a plain `<video>` (freeform's).
  const recipe = recipeDetailOf(context, part.id);
  if (recipe?.plainVideo) return plainVideo(part, recipe, recipe.plainVideo);
  if (!isVideoEmbedUrl(url)) return isMediaFilePath(url) ? videoFile(part, url, context) : null;
  const embed = videoEmbedSrc(url);
  if (!embed) return null;
  const frameClassName = consentFrameClass(outerClasses(part, "block"));
  return <Fragment key={part.id}>{videoConsentFrame({ src: embed, consent: context.consent, frameClassName })}</Fragment>;
}

/**
 * «Χάρτης»: the site's own map, or a pasted Google embed, behind the consent card. A preset's map (`map-embed`)
 * keeps its own height, and loads by itself near the screen when the section does not ask for consent.
 */
export function renderMap(part: MapPart, context: RenderContext): ReactNode {
  const src = safeEmbedSrc(part.props?.embedUrl) ?? context.data.siteMapUrl;
  if (!src) return null;
  const frameClassName = consentFrameClass(outerClasses(part, "block"));
  const map = recipeDetailOf(context, part.id)?.map;
  const frameProps = { src, consent: context.consent, frameClassName, heightClass: map?.heightClass, address: map?.address };
  const easy = map?.easy ? { address: map.address, openHref: easyMapOpenHref(src, map.address), openLabel: context.consent.mapOpen } : undefined;
  return <Fragment key={part.id}>{map?.onDemand ? mapOnDemandFrame(frameProps) : mapConsentFrame({ ...frameProps, easy })}</Fragment>;
}
