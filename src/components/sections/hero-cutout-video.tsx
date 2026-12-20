"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { HeroVideoFile, HeroVideoFiles } from "@/lib/hero-video";
import { prefersStill } from "@/lib/intro-video-playback";

/**
 * The first screen's cut-out video over its still photo (RS-UI-HERO-VIDEO). The server draws an empty box, so the page
 * waits for the photo only; the browser puts the video in once the box is on screen, unless the visitor asks for less
 * motion or less data, or no stored file plays there. The loop runs past 5 seconds, so a pause button is always with
 * it (WCAG 2.2.2). Client-side and prop-driven: it reads no content and no messages. Its look is the site's video
 * stylesheet (`heroVideoStyleSheet`), which finds these parts by their data attributes.
 */

/** The part of the box that has to be on screen before the video starts or goes on. */
const VISIBLE_SHARE = 0.25;

/** The Network Information API is not in the DOM typings, and not in every browser. */
interface NavigatorWithConnection extends Navigator {
  connection?: { saveData?: boolean; effectiveType?: string };
}

interface HeroCutoutVideoProps {
  files: HeroVideoFiles;
  /** Accessible names of the button, in the page's language. */
  pauseLabel: string;
  playLabel: string;
}

/** The file for this browser, or `null` where none plays. `apple`: Safari and every iPhone browser. */
export function chooseHeroVideoSource(files: HeroVideoFiles, apple: boolean): HeroVideoFile | null {
  if (files.form === "flat") return files.flat;
  return (apple ? files.hevc : files.webm) ?? null;
}

/** The video and its button, drawn once a file is chosen. */
export function HeroVideoPlayer({
  flat,
  source,
  paused,
  toggleLabel,
  videoRef,
  onToggle,
  onPlaying,
  onError,
}: {
  flat: boolean;
  source: HeroVideoFile;
  paused: boolean;
  toggleLabel: string;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onToggle: () => void;
  onPlaying?: () => void;
  onError: () => void;
}) {
  return (
    <>
      <video
        ref={videoRef}
        data-hero-video=""
        {...(flat ? { "data-hero-video-flat": "" } : {})}
        src={source.src}
        muted
        loop
        playsInline
        autoPlay
        preload="none"
        aria-hidden="true"
        onPlaying={onPlaying}
        onError={onError}
      />
      <button type="button" data-hero-video-toggle="" aria-label={toggleLabel} onClick={onToggle}>
        {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
      </button>
    </>
  );
}

/** Other stored files start afresh (the editor's preview changes them in place): nothing of the old video stays. */
export function HeroCutoutVideo(props: HeroCutoutVideoProps) {
  return <CutoutVideoBox key={JSON.stringify(props.files)} {...props} />;
}

function CutoutVideoBox({ files, pauseLabel, playLabel }: HeroCutoutVideoProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // The visitor's own pause: scrolling back to the box must not start the video again.
  const pausedRef = useRef(false);
  const [source, setSource] = useState<HeroVideoFile | null>(null);
  const [paused, setPaused] = useState(false);
  // From the first picture on, the video stands in the photo's place: the stylesheet then makes the photo clear.
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const connection = (navigator as NavigatorWithConnection).connection;
    if (prefersStill({ saveData: connection?.saveData, effectiveType: connection?.effectiveType })) return;
    const chosen = chooseHeroVideoSource(files, navigator.vendor.startsWith("Apple"));
    if (!chosen) return;
    // The file is set once: a video that failed and was removed does not come back.
    let started = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) videoRef.current?.pause();
        else if (!started) {
          started = true;
          setSource(chosen);
        } else if (!pausedRef.current) {
          // A browser that refuses to play leaves the still photo behind; there is nothing else to do.
          videoRef.current?.play().catch(() => {});
        }
      },
      { threshold: VISIBLE_SHARE },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, [files]);

  function toggle() {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (next) videoRef.current?.pause();
    else videoRef.current?.play().catch(() => {});
  }

  return (
    <div data-hero-video-box="" ref={boxRef} {...(source && playing ? { "data-hero-video-playing": "" } : {})}>
      {source ? (
        <HeroVideoPlayer
          flat={files.form === "flat"}
          source={source}
          paused={paused}
          toggleLabel={paused ? playLabel : pauseLabel}
          videoRef={videoRef}
          onToggle={toggle}
          onPlaying={() => setPlaying(true)}
          onError={() => setSource(null)}
        />
      ) : null}
    </div>
  );
}
