"use client";

import { ExternalLink, Headphones, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { focusEmbeddedFrame } from "@/components/shared/consent-embed";
import { NewTabNotice } from "@/components/shared/new-tab-notice";
import type { AudioEmbed } from "@/lib/audio-embed";
import { safeAudioEmbedSrc } from "@/lib/safe-urls";

/** The words of one facade, already in the page's language. */
export interface AudioFacadeWords {
  /** «Αναπαραγωγή»: the play button's name, with the title after it. */
  play: string;
  /** «Η αναπαραγωγή φορτώνει το {provider}.»: said before the click, because pressing play contacts the platform. */
  loadNote: string;
  /** «Άνοιγμα στο {provider}»: the plain link beside the player. Both texts are templates: a function cannot cross into this client island. */
  open: string;
  /** «Ακούστε»: the plain link's text when the recording has no title of its own. */
  plain: string;
  /** «(ανοίγει σε νέα καρτέλα)»: the hidden notice both links end with. */
  newTab: string;
}

interface AudioFacadeProps {
  /** The player of the link (`audioEmbed`); null = the link is not on the allow-list and is drawn as a plain link. */
  embed: AudioEmbed | null;
  /** The link as the editor typed it (already checked by `safeHref`): the plain link, new tab. */
  href: string;
  /** The recording's or platform's name: the card's heading and the player's name for screen readers. */
  title: string;
  /** False when the section already prints the title (an episode's own heading): the card then names the platform only. */
  showTitle?: boolean;
  words: AudioFacadeWords;
}

/**
 * What the three players need: scripts and their own origin to run, popups for their sign-in and «open in the app»
 * links, presentation for full screen, forms for SoundCloud, and top-level navigation only after a tap (Spotify on
 * phones opens its app that way, Apple Podcasts opens `itms-podcasts:`).
 */
const AUDIO_FRAME_SANDBOX =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms allow-storage-access-by-user-activation allow-top-navigation-by-user-activation";
/** The platform learns the site's address, never the page's path. */
const AUDIO_FRAME_REFERRER_POLICY = "strict-origin-when-cross-origin";

interface AudioPlayerFrameProps {
  /** Already checked by `safeAudioEmbedSrc`. */
  src: string;
  title: string;
  height: number;
}

/** The player frame, drawn only after the visitor pressed play. */
export function AudioPlayerFrame({ src, title, height }: AudioPlayerFrameProps) {
  return (
    <iframe
      src={src}
      title={title}
      height={height}
      className="block w-full rounded-lg"
      allow="autoplay; encrypted-media; clipboard-write"
      referrerPolicy={AUDIO_FRAME_REFERRER_POLICY}
      sandbox={AUDIO_FRAME_SANDBOX}
    />
  );
}

const FOCUS_RING = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
const LINK_CLASS = `inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-md px-1 text-sm underline underline-offset-4 ${FOCUS_RING}`;

/**
 * One audio link as a card (DRK1112): an icon, the title, the platform and a play button. The player frame does not
 * exist, and nothing is requested from the platform, until the visitor presses play; then the frame replaces the card
 * and takes keyboard focus. A link whose host is not on the allow-list (`audioEmbed` gave null), or whose player
 * address fails `safeAudioEmbedSrc` a second time, is only a plain link. Client-side and prop-driven: it reads no
 * content and no messages.
 */
export function AudioFacade({ embed, href, title, showTitle = true, words }: AudioFacadeProps) {
  const [started, setStarted] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const playerSrc = embed ? safeAudioEmbedSrc(embed.src) : undefined;
  const loadNote = embed ? words.loadNote.replace("{provider}", embed.providerName) : "";

  // The button that held focus is gone once the frame loads: hand focus to the frame.
  useEffect(() => {
    if (started) focusEmbeddedFrame(boxRef.current);
  }, [started]);

  if (!embed || playerSrc === undefined) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        <Headphones aria-hidden className="size-5 shrink-0" />
        <span className="min-w-0 break-words">{title || words.plain}</span>
        <NewTabNotice notice={words.newTab} />
        <ExternalLink aria-hidden className="size-4 shrink-0" />
      </a>
    );
  }
  return (
    <div ref={boxRef} data-audio-facade={embed.provider} className="min-w-0 rounded-lg border border-border bg-muted/30">
      {started ? (
        <AudioPlayerFrame src={playerSrc} title={title ? `${title} (${embed.providerName})` : embed.providerName} height={embed.height} />
      ) : (
        <div className="flex items-center gap-4 p-4">
          <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Headphones className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            {showTitle ? (
              <>
                <p className="font-display text-base break-words">{title}</p>
                <p className="text-sm text-muted-foreground">{embed.providerName}</p>
              </>
            ) : (
              <p className="font-display text-base">{embed.providerName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setStarted(true)}
            aria-label={`${words.play}: ${title || embed.providerName}. ${loadNote}`}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 motion-reduce:transition-none ${FOCUS_RING}`}
          >
            <Play aria-hidden className="size-5 translate-x-0.5 fill-current" />
          </button>
        </div>
      )}
      {started ? null : <p className="px-4 text-xs text-muted-foreground">{loadNote}</p>}
      <div className="px-3 pb-1">
        <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          {words.open.replace("{provider}", embed.providerName)}
          <NewTabNotice notice={words.newTab} />
          <ExternalLink aria-hidden className="size-4 shrink-0" />
        </a>
      </div>
    </div>
  );
}
