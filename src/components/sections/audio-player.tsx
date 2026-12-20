import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { AudioFacadeWords } from "@/components/sections/audio-facade";
import { AudioFacade } from "@/components/sections/audio-facade-lazy";
import { audioEmbed } from "@/lib/audio-embed";

/** The facade's words for the page's language. The two texts keep `{provider}`, which the facade fills per link. */
export function useAudioFacadeWords(): AudioFacadeWords {
  const t = useTranslations("audioPlayer");
  const tCommon = useTranslations("common");
  return {
    play: t("play"),
    loadNote: t("loadNote", { provider: "{provider}" }),
    open: t("open", { provider: "{provider}" }),
    plain: t("listen"),
    newTab: tCommon("opensInNewTab"),
  };
}

/**
 * The «Αναπαραγωγή στη σελίδα» draw of one audio link: the facade for the link's platform, or a plain link when the
 * host is not on the allow-list. `showTitle` false when the section already prints the recording's title.
 */
export function audioFacadeFor(words: AudioFacadeWords, showTitle: boolean): (href: string, title: string) => ReactNode {
  function drawFacade(href: string, title: string): ReactNode {
    return <AudioFacade embed={audioEmbed(href)} href={href} title={title} showTitle={showTitle} words={words} />;
  }
  return drawFacade;
}
