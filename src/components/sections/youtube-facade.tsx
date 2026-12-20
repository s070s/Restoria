"use client";

import { Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { focusEmbeddedFrame } from "@/components/shared/consent-embed";

interface YoutubeFacadeProps {
  /** The player address (`youtubeEmbedSrc`): used only after the click. */
  embedSrc: string;
  /** The video's name for screen readers. */
  title: string;
  /** e.g. «Αναπαραγωγή βίντεο». */
  playLabel: string;
  /** e.g. «Φορτώνει το YouTube»: said with the button, because pressing it contacts Google. */
  loadNote: string;
  /** The card's own poster, drawn on the server; none = a neutral surface. */
  poster?: ReactNode;
}

/**
 * A YouTube video as a card: the row's poster (or a neutral surface) with a play button. The frame does not exist,
 * and nothing is requested from Google, until the visitor presses play; then the frame replaces the card and takes
 * keyboard focus. Client-side and prop-driven: it reads no content and no messages.
 */
export function YoutubeFacade({ embedSrc, title, playLabel, loadNote, poster }: YoutubeFacadeProps) {
  const [started, setStarted] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // The button that held focus is gone once the frame loads: hand focus to the frame.
  useEffect(() => {
    if (started) focusEmbeddedFrame(boxRef.current);
  }, [started]);

  return (
    <div ref={boxRef} className="relative aspect-video overflow-hidden rounded-lg border border-border bg-muted/30">
      {started ? (
        <iframe
          src={embedSrc}
          title={title}
          className="absolute inset-0 size-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button
          type="button"
          onClick={() => setStarted(true)}
          aria-label={`${playLabel}: ${title}. ${loadNote}`}
          className="group absolute inset-0 flex items-center justify-center outline-none"
        >
          {poster}
          {/* Two-tone focus ring (white ring, black outline outside it) so it shows on a light and a dark poster. */}
          <span className="relative flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-white/70 transition-transform group-hover:scale-105 group-focus-visible:ring-white group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-black motion-reduce:transition-none">
            <Play aria-hidden className="size-6 translate-x-0.5 fill-current" />
          </span>
        </button>
      )}
    </div>
  );
}
