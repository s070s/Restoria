import { useTranslations } from "next-intl";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { LazyIframe } from "@/components/shared/lazy-iframe";
import { mapIframe } from "@/components/shared/map-frame";
import { mapOpenUrl } from "@/lib/content-resolve";

/*
 * The click-to-load video and map frames that «Ελεύθερη σύνθεση» and «Σύνθεση» both draw (plan 42 §5.3-1): one
 * wording hook and one markup each, so the two keep exactly the same consent card.
 */

/** The click-to-load cards' wording (`consent.*` messages). */
export interface ConsentLabels {
  mapLabel: string;
  mapDescription: string;
  mapButton: string;
  /** The on-demand map's link to Google Maps («Άνοιγμα στους Χάρτες Google») and its new-tab notice. */
  mapOpen: string;
  newTab: string;
  videoLabel: string;
  videoDescription: string;
  videoButton: string;
  /** A video file of the site: the name of its player, and the name of its captions (the page's language). */
  videoFileLabel: string;
  captionsLabel: string;
}

/**
 * The cards' wording, read once by the section that draws them. Resolved here, never passed down as `t` itself:
 * next-intl's translator is typed against this app's exact message keys, which a plain function prop does not match.
 */
export function useConsentLabels(): ConsentLabels {
  const t = useTranslations("consent");
  // `mediaLabels` is not a client namespace (`message-namespaces.ts`): on a public page this hook runs only in server
  // components, so the two texts never reach its HTML or RSC payload. The editor's preview draws these sections in the
  // browser with the full catalogue, where it resolves too.
  const mediaLabels = useTranslations("mediaLabels");
  const tCommon = useTranslations("common");
  return {
    mapLabel: t("mapLabel"),
    mapDescription: t("mapDescription"),
    mapButton: t("mapButton"),
    mapOpen: t("mapOpen"),
    newTab: tCommon("opensInNewTab"),
    videoLabel: t("videoLabel"),
    videoDescription: t("videoDescription"),
    videoButton: t("videoButton"),
    videoFileLabel: mediaLabels("videoFileLabel"),
    captionsLabel: mediaLabels("captionsLabel"),
  };
}

/** The frame around a card and its embed. */
const FRAME_CLASS = "overflow-hidden rounded-lg border border-border";

/** A YouTube/Vimeo embed (`src` already passed `safeEmbedSrc`) behind its card: nothing loads before the visitor asks. */
export function videoConsentFrame({ src, consent, frameClassName = FRAME_CLASS }: { src: string; consent: ConsentLabels; frameClassName?: string }) {
  return (
    <div className={frameClassName}>
      <ConsentEmbed label={consent.videoLabel} description={consent.videoDescription} buttonLabel={consent.videoButton} className="aspect-video">
        <iframe src={src} title={consent.videoLabel} className="aspect-video w-full" loading="lazy" allowFullScreen />
      </ConsentEmbed>
    </div>
  );
}

/** A map part's height: 16 rem (the `map-embed` section sets its own, `mapHeightClass`). */
const MAP_HEIGHT_CLASS = "h-64";

interface MapFrameProps {
  /** Already passed `safeEmbedSrc`. */
  src: string;
  consent: ConsentLabels;
  frameClassName?: string;
  /** One class for the card, the iframe and the on-demand box, so nothing shifts when the map arrives. */
  heightClass?: string;
  /** The address the on-demand placeholder prints (the section's own, when it has one). */
  address?: string;
  /** RS-UI-C01 «Εύκολη χρήση», the click-to-load card only: the address and a link to the map above a wide button. */
  easy?: EasyMapCard;
}

/** What the easy map card shows above its button; each line only when it has something to show. */
interface EasyMapCard {
  address?: string;
  openHref: string | null;
  openLabel: string;
}

function easyMapLines({ address, openHref, openLabel }: EasyMapCard, newTabLabel: string) {
  return (
    <>
      {address ? <p className="text-base text-foreground">{address}</p> : null}
      {openHref ? (
        <a href={openHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-gold underline underline-offset-4">
          {openLabel}
          <span className="sr-only"> {newTabLabel}</span>
        </a>
      ) : null}
    </>
  );
}

/** A Google map behind its card: nothing loads before the visitor asks. */
export function mapConsentFrame({ src, consent, frameClassName = FRAME_CLASS, heightClass = MAP_HEIGHT_CLASS, easy }: MapFrameProps) {
  const easyCard = easy ? { before: easyMapLines(easy, consent.newTab) } : {};
  return (
    <div className={frameClassName}>
      <ConsentEmbed label={consent.mapLabel} description={consent.mapDescription} buttonLabel={consent.mapButton} className={heightClass} {...easyCard}>
        {mapIframe({ src, title: consent.mapLabel, heightClass })}
      </ConsentEmbed>
    </div>
  );
}

/** A Google map that loads by itself once near the screen (`LazyIframe`; the `map-embed` default since plan 41). */
export function mapOnDemandFrame({ src, consent, frameClassName = FRAME_CLASS, heightClass = MAP_HEIGHT_CLASS, address }: MapFrameProps) {
  return (
    <div className={frameClassName}>
      <LazyIframe src={src} title={consent.mapLabel} heightClass={heightClass} address={address} openHref={mapOpenUrl(src)} openLabel={consent.mapOpen} newTabLabel={consent.newTab} />
    </div>
  );
}

/** The frame classes with a part's own (where it hides) after them. */
export function consentFrameClass(extra: string): string {
  return extra ? `${FRAME_CLASS} ${extra}` : FRAME_CLASS;
}
