import { useTranslations } from "next-intl";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { LazyIframe } from "@/components/shared/lazy-iframe";
import { mapIframe } from "@/components/shared/map-frame";
import { buildMapEmbedUrl, mapOpenUrl } from "@/lib/content-resolve";
import { mapHeightClass, type MapHeight } from "@/lib/media-layouts";
import { safeEmbedSrc } from "@/lib/safe-urls";

/*
 * The FROZEN old markup of the `map-embed` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws the map from its preset, and `parts-equivalence-wave-c.test.ts` keeps comparing it with this copy of what
 * `MapEmbed` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe shows up as
 * a difference. Test code only; never change it.
 */

interface MapEmbedOracleProps {
  googleMapsUrl: string | null;
  coords: { lat: number; lng: number } | null;
  addressQuery: string;
  embedUrl?: string;
  requireConsent?: boolean;
  height?: MapHeight;
}

export function MapEmbedOracle({ googleMapsUrl, coords, addressQuery, embedUrl, requireConsent = false, height = "md" }: MapEmbedOracleProps) {
  const t = useTranslations("consent");
  const tCommon = useTranslations("common");
  const heightClass = mapHeightClass(height);
  const src = safeEmbedSrc(embedUrl) || buildMapEmbedUrl(googleMapsUrl, coords, addressQuery);
  if (!src) return null;

  return (
    <section className="mx-auto max-w-6xl px-4 section-y md:px-6">
      <div className="overflow-hidden rounded-lg border border-border">
        {requireConsent ? (
          <ConsentEmbed label={t("mapLabel")} description={t("mapDescription")} buttonLabel={t("mapButton")} className={heightClass}>
            {mapIframe({ src, title: t("mapLabel"), heightClass })}
          </ConsentEmbed>
        ) : (
          <LazyIframe src={src} title={t("mapLabel")} heightClass={heightClass} address={addressQuery || undefined} openHref={mapOpenUrl(src)} openLabel={t("mapOpen")} newTabLabel={tCommon("opensInNewTab")} />
        )}
      </div>
    </section>
  );
}
