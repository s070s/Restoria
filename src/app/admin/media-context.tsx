"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { pickableMedia, pickableVideos, type PickableMedia, type PickableVideo } from "@/lib/media-pick";
import type { UploadFiles } from "./media-library";

/**
 * The images an editor field can pick from, shared through context so the
 * picker (`MediaPathField`, `field-kit.tsx`) can sit in any form without the
 * media list being threaded down through every panel that holds an image
 * field. The editor frame (`editor-shell.tsx`) owns the site's files
 * (`use-site-media`) and renders the provider around the whole editor; the
 * list is rebuilt only when it changes, never per keystroke.
 *
 * Outside a provider the list is empty, which the picker reports as «no
 * images» rather than failing.
 */
const NO_MEDIA: PickableMedia[] = [];
const MediaContext = createContext<PickableMedia[]>(NO_MEDIA);
/** The site's videos (RS-UI-HERO-VIDEO), apart from the images every image picker offers. */
const VideoContext = createContext<PickableVideo[]>([]);
/** Every path the site has, `null` outside a provider: a field then judges only a path's shape. */
const KnownPathsContext = createContext<ReadonlySet<string> | null>(null);

/**
 * Asks the editor's server for the blurred copy of a photo (DRK1112, `POST <base>/api/media/blur`): the copy's path, or
 * the Greek sentence of why there is none. The site's media list is refreshed with the copy in it.
 */
export type BlurPhoto = (source: string, level: "soft" | "strong") => Promise<{ path: string } | { failure: string }>;

/** The blur of the site being edited, `null` outside a local editor (a field then offers no blur). */
const BlurContext = createContext<BlurPhoto | null>(null);

/**
 * Asks the editor's server for the still of a YouTube video (RS-VIDEO-THUMB, `POST <base>/api/media/youtube-thumb`): the path
 * of the file it kept in the site's media, or the Greek sentence of why there is none. The media list is refreshed with it.
 */
export type FetchYoutubeThumb = (url: string) => Promise<{ path: string } | { failure: string }>;

/** The still of a YouTube video, `null` outside a local editor (a video row then offers no button). */
const YoutubeThumbContext = createContext<FetchYoutubeThumb | null>(null);

/** Writes new photos into the site's folder (the media card's own upload), `null` outside a local editor (the picker then offers no upload). */
const UploadContext = createContext<UploadFiles | null>(null);

export function MediaProvider({
  committed,
  known = null,
  blur = null,
  youtubeThumb = null,
  upload = null,
  children,
}: {
  committed: readonly { path: string; url: string }[];
  /** The site's paths: lets an image field say that a typed path names no file. */
  known?: ReadonlySet<string> | null;
  /** The blur of a photo (`use-site-media`); left out where the editor cannot write to the site. */
  blur?: BlurPhoto | null;
  /** The still of a YouTube video (`use-site-media`); left out where the editor cannot write to the site. */
  youtubeThumb?: FetchYoutubeThumb | null;
  /** The upload of new photos (`use-site-media`); left out where the editor cannot write to the site. */
  upload?: UploadFiles | null;
  children: ReactNode;
}) {
  const items = useMemo(() => pickableMedia(committed), [committed]);
  const videos = useMemo(() => pickableVideos(committed), [committed]);
  return (
    <MediaContext.Provider value={items}>
      <VideoContext.Provider value={videos}>
        <KnownPathsContext.Provider value={known}>
          <BlurContext.Provider value={blur}>
            <YoutubeThumbContext.Provider value={youtubeThumb}>
              <UploadContext.Provider value={upload}>{children}</UploadContext.Provider>
            </YoutubeThumbContext.Provider>
          </BlurContext.Provider>
        </KnownPathsContext.Provider>
      </VideoContext.Provider>
    </MediaContext.Provider>
  );
}

export function useBlurPhoto(): BlurPhoto | null {
  return useContext(BlurContext);
}

export function useYoutubeThumb(): FetchYoutubeThumb | null {
  return useContext(YoutubeThumbContext);
}

export function useMediaUpload(): UploadFiles | null {
  return useContext(UploadContext);
}

export function useKnownMediaPaths(): ReadonlySet<string> | null {
  return useContext(KnownPathsContext);
}

export function usePickableMedia(): PickableMedia[] {
  return useContext(MediaContext);
}

export function usePickableVideos(): PickableVideo[] {
  return useContext(VideoContext);
}
