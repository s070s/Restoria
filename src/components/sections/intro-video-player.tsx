"use client";

import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  pickVideoSource,
  posterSrcSet,
  POSTER_SIZES,
  type VideoPoster,
  type VideoSource,
  type VideoTrack,
} from "@/lib/intro-video-playback";

interface IntroVideoPlayerProps {
  /** Renditions, smallest first (`mapVideoSources`): at least one. */
  sources: VideoSource[];
  /** Poster widths, smallest first (`mapVideoPosters`); none draws the play button on a plain box. */
  posters: VideoPoster[];
  /** CSS `aspect-ratio` of the box (`videoAspectRatio`), reserved before anything loads. */
  aspectRatio: string;
  /** Accessible name of the video, e.g. «Introductory video: Dr. Example». */
  label: string;
  /** Accessible name of the play button, e.g. «Play video». */
  playLabel: string;
  /** Caption files (`<track kind="captions">`), the page's language marked default; none = no captions. */
  tracks?: VideoTrack[];
}

/** The Network Information API is not in the DOM typings, and not in every browser. */
interface NavigatorWithConnection extends Navigator {
  connection?: { saveData?: boolean; effectiveType?: string };
}

/**
 * The intro video: a poster with one big play button, then the browser's own player with the smallest
 * useful control set (play/pause, timeline, volume, fullscreen; no download, no playback speed, no
 * picture-in-picture, no casting).
 *
 * Cheap by construction: the `<video>` has `preload="none"` and no `src`, so NO video byte is fetched
 * until the visitor presses play. At that moment one rendition is chosen for the player size, the
 * screen density and the connection (`pickVideoSource`), the `src` is set and `play()` is called inside
 * the click handler (browsers only allow sound-on playback from a user gesture). The poster is a lazy
 * `<img>` with a `srcset`, not the `poster` attribute, which is always fetched and at a single size.
 * The box reserves the video's aspect ratio from the start, so the page does not shift when the
 * poster arrives.
 *
 * Client-side and prop-driven: it reads no content and no messages, the section around it
 * (`intro-video.tsx`) hands it the URLs and the two labels.
 */
export function IntroVideoPlayer({ sources, posters, aspectRatio, label, playLabel, tracks = [] }: IntroVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  // The play button that held keyboard focus is gone once playback starts: hand focus to the player.
  useEffect(() => {
    if (started) videoRef.current?.focus();
  }, [started]);

  function start() {
    const video = videoRef.current;
    if (!video) return;
    const connection = (navigator as NavigatorWithConnection).connection;
    const source = pickVideoSource(sources, {
      playerWidth: video.clientWidth,
      dpr: window.devicePixelRatio || 1,
      saveData: connection?.saveData,
      effectiveType: connection?.effectiveType,
    });
    if (!source) return;
    video.src = source.src;
    setStarted(true);
    // A blocked or failed play() leaves the controls on: the visitor can press play there.
    video.play().catch(() => {});
  }

  const fallbackPoster = posters.length > 0 ? posters[posters.length - 1].src : undefined;

  return (
    <div className="relative overflow-hidden rounded-lg bg-foreground/90 shadow-sm" style={{ aspectRatio }}>
      <video
        ref={videoRef}
        className="absolute inset-0 size-full bg-black object-contain"
        preload="none"
        playsInline
        controls={started}
        controlsList="nodownload noremoteplayback noplaybackrate"
        disablePictureInPicture
        disableRemotePlayback
        aria-label={label}
      >
        {tracks.map((track) => (
          <track key={track.locale} kind="captions" src={track.src} srcLang={track.locale} label={track.label} default={track.isDefault} />
        ))}
      </video>
      {started ? null : (
        <button
          type="button"
          onClick={start}
          aria-label={`${playLabel}: ${label}`}
          className="group absolute inset-0 flex items-center justify-center outline-none"
        >
          {fallbackPoster ? (
            // Decorative (the button names the video). A plain <img> on purpose: next/image is
            // unoptimized in this static export and cannot emit the srcset of the poster widths the
            // section lists.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={fallbackPoster}
              srcSet={posterSrcSet(posters)}
              sizes={POSTER_SIZES}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          {/* The focus indicator is two-tone (a solid white ring and a black outline just outside it), so it
              shows on a light poster and on a dark one; keyboard focus only, the resting look is the ring. */}
          <span className="relative flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-white/70 transition-transform group-hover:scale-105 group-focus-visible:ring-white group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-black motion-reduce:transition-none md:size-20">
            <Play aria-hidden className="size-7 translate-x-0.5 fill-current md:size-8" />
          </span>
        </button>
      )}
    </div>
  );
}
